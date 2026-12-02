import { describe, expect, it, vi } from "vitest";

import { getMatchDetails } from "../src/api/core/match";

function makeApi(get: (url: string) => Promise<{ data: unknown }>) {
  const store = new Map<string, unknown>();
  return {
    matches: { get: (id: string) => store.get(id), set: (id: string, d: unknown) => store.set(id, d) },
    remote: { axios: { get }, getServerUrl: () => "https://pd" },
  } as any;
}

describe("getMatchDetails", () => {
  it("concurrent calls for one match hit the network once", async () => {
    const get = vi.fn(async () => ({ data: { id: "m1" } }));
    const api = makeApi(get);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => getMatchDetails.call(api, "m1")),
    );
    expect(get).toHaveBeenCalledTimes(1);
    expect(results.every(r => (r as any).id === "m1")).toBe(true);
  });

  it("a failure reaches every waiter but is not remembered", async () => {
    let fail = true;
    const get = vi.fn(async () => {
      if (fail) throw new Error("boom");
      return { data: { id: "m2" } };
    });
    const api = makeApi(get);

    const settled = await Promise.allSettled([
      getMatchDetails.call(api, "m2"),
      getMatchDetails.call(api, "m2"),
    ]);
    expect(settled.map(s => s.status)).toEqual(["rejected", "rejected"]);
    expect(get).toHaveBeenCalledTimes(1);

    fail = false;
    await expect(getMatchDetails.call(api, "m2")).resolves.toEqual({ id: "m2" });
    expect(get).toHaveBeenCalledTimes(2);
  });
});
