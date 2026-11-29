export type RoleKo = "타격대" | "척후대" | "전략가" | "감시자";

export const ROLE_KO: Record<string, RoleKo> = {
  Duelist: "타격대",
  Initiator: "척후대",
  Controller: "전략가",
  Sentinel: "감시자",
};

export const ROLE_ORDER: RoleKo[] = ["타격대", "척후대", "전략가", "감시자"];

export type ShotCount = { headshots: number; total: number };
export type CompMatch = { MapID: string; RankedRatingEarned: number };

/** `roles` is newest first; ties go to the role whose latest match is most recent. */
export function mainRole(
  roles: RoleKo[],
): { role: RoleKo; count: number; total: number } | undefined {
  let best: { role: RoleKo; count: number } | undefined;
  for (const role of roles) {
    const count = roles.filter(r => r === role).length;
    if (!best || count > best.count) best = { role, count };
  }
  return best && { ...best, total: roles.length };
}

export function mapRecord(
  matches: CompMatch[],
  mapId: string,
): { wins: number; losses: number; draws: number } {
  const id = mapId.toLowerCase();
  const rec = { wins: 0, losses: 0, draws: 0 };
  for (const m of matches) {
    if (m.MapID.toLowerCase() !== id) continue;
    if (m.RankedRatingEarned > 0) rec.wins++;
    else if (m.RankedRatingEarned < 0) rec.losses++;
    else rec.draws++;
  }
  return rec;
}

export function pooledHeadshotRatio(shots: ShotCount[]): number | undefined {
  const total = shots.reduce((s, x) => s + x.total, 0);
  if (total === 0) return undefined;
  return shots.reduce((s, x) => s + x.headshots, 0) / total;
}

export function average(values: (number | undefined)[]): number | undefined {
  const nums = values.filter((v): v is number => v !== undefined);
  return nums.length
    ? nums.reduce((a, b) => a + b, 0) / nums.length
    : undefined;
}

export function averageTier(tiers: number[]): number | undefined {
  const avg = average(tiers.filter(t => t !== 0));
  return avg === undefined ? undefined : Math.round(avg);
}

export function roleCounts(mains: (RoleKo | undefined)[]): {
  counts: Record<RoleKo, number>;
  missing: number;
} {
  const counts: Record<RoleKo, number> = {
    타격대: 0,
    척후대: 0,
    전략가: 0,
    감시자: 0,
  };
  let missing = 0;
  for (const m of mains) {
    if (m) counts[m]++;
    else missing++;
  }
  return { counts, missing };
}

export function formatMainRole(m: ReturnType<typeof mainRole>): string {
  return m ? `${m.role} (${m.count}/${m.total})` : "-";
}

export function formatMapRecord(r: ReturnType<typeof mapRecord>): string {
  if (r.wins + r.losses + r.draws === 0) return "-";
  return `${r.wins}승 ${r.losses}패${r.draws ? ` ${r.draws}무` : ""}`;
}
