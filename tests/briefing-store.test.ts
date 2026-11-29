import { describe, expect, it, vi } from "vitest";

import { BriefingStore, type BriefingSource } from "../src/table/briefing/store";

function fakeSource(opts: {
  pages: number;
  failPage?: number;
  agentRole?: string;
  unknownAgentInMatch?: number;
}) {
  const calls = { pages: 0, details: 0 };
  const src: BriefingSource & { calls: typeof calls } = {
    calls,
    async getCompetitiveUpdates(_puuid, params) {
      const page = params.startIndex / 20;
      calls.pages++;
      if (page + 1 === opts.failPage) throw new Error("fail");
      if (page >= opts.pages) return { Matches: [] };
      return {
        Matches: Array.from({ length: 20 }, (_, i) => ({
          MatchID: `M${page}-${i}`,
          MapID: "/Game/Maps/Ascent/Ascent",
          RankedRatingEarned: 10,
        })),
      };
    },
    async getMatchDetails(id) {
      calls.details++;
      return {
        id,
        players: [{ subject: "P1", characterId: "A" }],
      } as never;
    },
    getShotCounts: () => ({ headshots: 1, total: 4 }),
    getAgentRole: () => {
      // details are fetched in order, so the nth call is the nth match
      return calls.details - 1 === opts.unknownAgentInMatch
        ? undefined
        : (opts.agentRole ?? "Duelist");
    },
  };
  return src;
}

describe("BriefingStore", () => {
  it("collects roles, shots and 60 matches across 3 pages", async () => {
    const src = fakeSource({ pages: 3, agentRole: "Duelist" });
    const store = new BriefingStore(src);
    await store.fetch(["P1"]);
    const b = store.get("P1")!;
    expect(b.matches).toHaveLength(60);
    expect(b.roles).toEqual(["타격대", "타격대", "타격대"]);
    expect(b.shots).toHaveLength(3);
    expect(src.calls.details).toBe(3);
  });
  it("keeps going when a later page fails", async () => {
    const store = new BriefingStore(fakeSource({ pages: 3, failPage: 2 }));
    await store.fetch(["P1"]);
    expect(store.get("P1")!.matches).toHaveLength(40);
  });
  it("stores an empty briefing when the first page fails", async () => {
    const src = fakeSource({ pages: 3, failPage: 1 });
    const store = new BriefingStore(src);
    await store.fetch(["P1"]);
    expect(store.get("P1")).toEqual({ roles: [], matches: [], shots: [] });
    expect(src.calls.details).toBe(0);
  });
  it("skips a match whose agent is unknown", async () => {
    const store = new BriefingStore(
      fakeSource({ pages: 1, unknownAgentInMatch: 0 }),
    );
    await store.fetch(["P1"]);
    expect(store.get("P1")!.roles).toHaveLength(2);
  });
  it("stores an empty briefing for a player with no history", async () => {
    const store = new BriefingStore(fakeSource({ pages: 0 }));
    await store.fetch(["P1"]);
    expect(store.get("P1")).toEqual({ roles: [], matches: [], shots: [] });
  });
  describe("failure ttl", () => {
    const FAIL_MS = 30_000;
    const alive = async (src: BriefingSource, at: number) => {
      vi.useFakeTimers();
      const store = new BriefingStore(src);
      await store.fetch(["P1"]);
      vi.advanceTimersByTime(at);
      const got = store.get("P1");
      vi.useRealTimers();
      return got;
    };
    it("expires a failed first page after the short ttl", async () => {
      const src = fakeSource({ pages: 3, failPage: 1 });
      expect(await alive(src, FAIL_MS - 1)).toBeDefined();
      expect(await alive(src, FAIL_MS + 1)).toBeUndefined();
    });
    it("expires when every match detail fails", async () => {
      const src = fakeSource({ pages: 1 });
      src.getMatchDetails = async () => {
        throw new Error("fail");
      };
      expect(await alive(src, FAIL_MS + 1)).toBeUndefined();
    });
    it("keeps a successful entry for the normal ttl", async () => {
      expect(
        await alive(fakeSource({ pages: 1 }), FAIL_MS + 1),
      ).toBeDefined();
    });
    it("keeps an empty-history entry for the normal ttl", async () => {
      expect(
        await alive(fakeSource({ pages: 0 }), FAIL_MS + 1),
      ).toBeDefined();
    });
  });
  it("does not fetch the same player twice at once", async () => {
    const src = fakeSource({ pages: 1 });
    const store = new BriefingStore(src);
    await Promise.all([store.fetch(["P1"]), store.fetch(["P1"])]);
    expect(src.calls.pages).toBe(3);
  });
  it("expires entries after ttl", async () => {
    vi.useFakeTimers();
    const store = new BriefingStore(fakeSource({ pages: 1 }), 1000);
    await store.fetch(["P1"]);
    vi.advanceTimersByTime(1001);
    expect(store.get("P1")).toBeUndefined();
    vi.useRealTimers();
  });
});
