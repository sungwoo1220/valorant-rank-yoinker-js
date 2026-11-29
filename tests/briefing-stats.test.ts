import { describe, expect, it } from "vitest";

import {
  averageTier,
  formatMainRole,
  formatMapRecord,
  mainRole,
  mapRecord,
  pooledHeadshotRatio,
  roleCounts,
} from "../src/table/briefing/stats";

describe("briefing stats", () => {
  it("mainRole picks the most frequent role", () => {
    expect(mainRole(["감시자", "타격대", "감시자"])).toEqual({ role: "감시자", count: 2, total: 3 });
  });
  it("mainRole breaks ties with the most recent match", () => {
    expect(mainRole(["척후대", "타격대"])?.role).toBe("척후대");
  });
  it("mainRole handles fewer than 3 and none", () => {
    expect(mainRole(["전략가"])).toEqual({ role: "전략가", count: 1, total: 1 });
    expect(mainRole([])).toBeUndefined();
  });
  it("mapRecord counts only this map by RR sign", () => {
    const ms = [
      { MapID: "/Game/Maps/Infinity/Infinity", RankedRatingEarned: 18 },
      { MapID: "/game/maps/infinity/infinity", RankedRatingEarned: -15 },
      { MapID: "/Game/Maps/Infinity/Infinity", RankedRatingEarned: 0 },
      { MapID: "/Game/Maps/Ascent/Ascent", RankedRatingEarned: 20 },
    ];
    expect(mapRecord(ms, "/Game/Maps/Infinity/Infinity")).toEqual({ wins: 1, losses: 1, draws: 1 });
  });
  it("formatMapRecord shows - for no games and draws only when present", () => {
    expect(formatMapRecord({ wins: 0, losses: 0, draws: 0 })).toBe("-");
    expect(formatMapRecord({ wins: 2, losses: 1, draws: 0 })).toBe("2승 1패");
    expect(formatMapRecord({ wins: 2, losses: 1, draws: 1 })).toBe("2승 1패 1무");
  });
  it("pooledHeadshotRatio sums shots and returns undefined for zero shots", () => {
    expect(pooledHeadshotRatio([{ headshots: 1, total: 4 }, { headshots: 3, total: 4 }])).toBe(0.5);
    expect(pooledHeadshotRatio([{ headshots: 0, total: 0 }])).toBeUndefined();
    expect(pooledHeadshotRatio([])).toBeUndefined();
  });
  it("averageTier excludes unranked and rounds", () => {
    expect(averageTier([12, 0, 15])).toBe(14);
    expect(averageTier([0, 0])).toBeUndefined();
  });
  it("roleCounts counts main roles and missing players", () => {
    expect(roleCounts(["타격대", "타격대", undefined, "감시자"])).toEqual({
      counts: { 타격대: 2, 척후대: 0, 전략가: 0, 감시자: 1 },
      missing: 1,
    });
  });
  it("formatMainRole", () => {
    expect(formatMainRole({ role: "타격대", count: 2, total: 3 })).toBe("타격대 (2/3)");
    expect(formatMainRole(undefined)).toBe("-");
  });
});
