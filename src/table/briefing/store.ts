import { ValorantApi } from "~/api";
import type { MatchDetails } from "~/api/types";
import { COMPETITIVE_PAGE0, COMPETITIVE_PAGE_SIZE } from "~/shared/constants";
import { inject } from "~/shared/dependencies";

import { type CompMatch, ROLE_KO, type RoleKo, type ShotCount } from "./stats";

const PAGES = 3;
const DETAIL_MATCHES = 3;
// failed loads (shown as "-") are retried sooner than good ones
const FAILED_TTL_MS = 30_000;

export type PlayerBriefing = {
  roles: RoleKo[];
  matches: CompMatch[];
  shots: ShotCount[];
};

export type BriefingSource = {
  getCompetitiveUpdates(
    puuid: string,
    params: { queue: string; startIndex: number; endIndex: number },
  ): Promise<{ Matches: (CompMatch & { MatchID: string })[] }>;
  getMatchDetails(matchId: string): Promise<MatchDetails>;
  getShotCounts(details: MatchDetails, puuid: string): ShotCount;
  getAgentRole(agentId: string): string | undefined;
};

export class BriefingStore {
  #memo = new Map<
    string,
    { at: number; value: PlayerBriefing; failed: boolean }
  >();
  #inflight = new Map<string, Promise<void>>();

  constructor(
    private source: BriefingSource,
    private ttlMs = 5 * 60_000,
  ) {}

  get(puuid: string): PlayerBriefing | undefined {
    const entry = this.#memo.get(puuid);
    if (!entry) return undefined;
    if (Date.now() - entry.at > (entry.failed ? FAILED_TTL_MS : this.ttlMs)) {
      this.#memo.delete(puuid);
      return undefined;
    }
    return entry.value;
  }

  async fetch(puuids: string[]): Promise<void> {
    await Promise.all(puuids.map(p => this.#fetchOne(p)));
  }

  #fetchOne(puuid: string): Promise<void> {
    let p = this.#inflight.get(puuid);
    if (!p) {
      p = this.#load(puuid)
        .then(({ value, failed }) => {
          this.#memo.set(puuid, { at: Date.now(), value, failed });
        })
        .finally(() => this.#inflight.delete(puuid));
      this.#inflight.set(puuid, p);
    }
    return p;
  }

  async #load(
    puuid: string,
  ): Promise<{ value: PlayerBriefing; failed: boolean }> {
    const pages = await Promise.all(
      Array.from({ length: PAGES }, (_, i) =>
        this.source
          .getCompetitiveUpdates(
            puuid,
            i === 0
              ? COMPETITIVE_PAGE0
              : {
                  queue: "competitive",
                  startIndex: i * COMPETITIVE_PAGE_SIZE,
                  endIndex: (i + 1) * COMPETITIVE_PAGE_SIZE,
                },
          )
          .then(r => r.Matches)
          .catch(() => undefined),
      ),
    );
    // first page failed: later pages would skew "recent 3" and leave a gap
    if (!pages[0])
      return { value: { roles: [], matches: [], shots: [] }, failed: true };
    const all = pages.flatMap(p => p ?? []);
    const result: PlayerBriefing = {
      roles: [],
      // MapID guard: mapRecord lowercases it
      matches: all
        .filter(m => typeof m.MapID === "string" && m.MapID !== "")
        .map(m => ({
          MapID: m.MapID,
          RankedRatingEarned: m.RankedRatingEarned,
        })),
      shots: [],
    };

    const recent = all.slice(0, DETAIL_MATCHES);
    let detailFailures = 0;
    for (const { MatchID } of recent) {
      try {
        const details = await this.source.getMatchDetails(MatchID);
        result.shots.push(this.source.getShotCounts(details, puuid));
        const agentId = details.players.find(
          p => p.subject === puuid,
        )?.characterId;
        const role = agentId
          ? ROLE_KO[this.source.getAgentRole(agentId) ?? ""]
          : undefined;
        if (role) result.roles.push(role);
      } catch {
        // skip a match whose details cannot be loaded
        detailFailures++;
      }
    }
    return {
      value: result,
      failed: recent.length > 0 && detailFailures === recent.length,
    };
  }
}

let store: BriefingStore | undefined;

export function getBriefingStore(): BriefingStore {
  if (!store) {
    const api = inject(ValorantApi);
    store = new BriefingStore({
      getCompetitiveUpdates: (puuid, params) =>
        api.core.getCompetitiveUpdates(puuid, params),
      getMatchDetails: id => api.core.getMatchDetails(id),
      getShotCounts: (d, puuid) => api.helpers.getShotCounts(d, puuid),
      getAgentRole: id => {
        try {
          return api.helpers.getAgent(id).role.displayName;
        } catch {
          return undefined;
        }
      },
    });
  }
  return store;
}
