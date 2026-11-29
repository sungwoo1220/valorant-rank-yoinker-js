import chalk from "chalk";
import { capitalCase } from "change-case";

import { ValorantApi } from "~/api";
import { RemarksEntity } from "~/entities/definitions/remarks.entity";
import { LOGGER } from "~/logger";
import { inject } from "~/shared/dependencies";
import type { GameData } from "~/shared/services/helpers/game-data";
import { getPlayersData } from "~/shared/services/helpers/player-data";

import type { Table } from "..";
import {
  ROLE_ORDER,
  type RoleKo,
  average,
  averageTier,
  formatMainRole,
  formatMapRecord,
  mainRole,
  mapRecord,
  pooledHeadshotRatio,
  roleCounts,
} from "../briefing/stats";
import { getBriefingStore } from "../briefing/store";
import type { PlayerBriefing } from "../briefing/store";
import { definePlugin } from "../types/plugin.interface";

const PLUGIN_ID = "team-briefing";
const ROLE_COL = `${PLUGIN_ID}@1`;
const MAP_COL = `${PLUGIN_ID}@2`;
const PENDING = "…";
const logger = LOGGER.forModule("TeamBriefing");

type Member = {
  puuid: string;
  tier: number;
  ratio: number;
  games: number;
  briefing?: PlayerBriefing;
};

async function render(
  data: GameData & { _state: "PREGAME" | "INGAME" },
  table: Table,
) {
  const gen = table.generation;
  const api = inject(ValorantApi);
  const store = getBriefingStore();
  const inGame = data._state === "INGAME";
  const mapId = (data.match.data as { MapID: string }).MapID;

  let mapName = "맵";
  try {
    mapName = api.helpers.getMap(mapId).displayName;
  } catch {
    // unknown map: plain header
  }

  const players = getPlayersData(data) as { Subject: string }[];
  const remarks = inGame
    ? await table.entityManager.getEntityForPlayers(data, RemarksEntity)
    : {};

  const members: (Member & { isAlly: boolean })[] = players.map(p => {
    const mmr = data.prefetched.mmrs.find(m => m.Subject === p.Subject);
    const win = mmr && api.helpers.getPlayerCompetitiveWinInfo(mmr);
    return {
      puuid: p.Subject,
      tier: mmr ? api.helpers.getPlayerCompetitiveInfo(mmr).tier : 0,
      ratio: win?.ratio ?? 0,
      games: win?.totalGames ?? 0,
      briefing: store.get(p.Subject),
      isAlly: inGame
        ? ((remarks as Record<string, any>)[p.Subject]?.isAlly ?? false)
        : true,
    };
  });

  for (const m of members) {
    const b = m.briefing;
    table.grid.setCell({
      rowId: m.puuid,
      colId: ROLE_COL,
      value: b ? formatMainRole(mainRole(b.roles)) : PENDING,
    });
    table.grid.setCell({
      rowId: m.puuid,
      colId: MAP_COL,
      value: b ? formatMapRecord(mapRecord(b.matches, mapId)) : PENDING,
    });
  }
  table.headers.set(ROLE_COL, "주 역할");
  table.headers.set(MAP_COL, `${mapName} 승률`);

  if (table.hasTeams()) {
    const teams = [
      { label: "아군", list: members.filter(m => m.isAlly) },
      ...(inGame
        ? [{ label: "적군", list: members.filter(m => !m.isAlly) }]
        : []),
    ];
    for (const { label, list } of teams) {
      table.notes.set(`${label} 역할`, roleLine(list));
    }
    table.summary.push(
      teams.map(t => `${t.label} ${summaryText(t.list, api)}`).join("  vs  "),
    );
  }

  const missing = members.filter(m => !m.briefing).map(m => m.puuid);
  if (missing.length) {
    table.afterPrint(() => {
      store
        .fetch(missing)
        .then(() => table.requestRedraw(gen))
        .catch(e => logger.error(e));
    });
  }
}

function roleLine(list: Member[]): string {
  const pending = list.some(m => !m.briefing);
  if (pending) return PENDING;
  const { counts, missing } = roleCounts(
    list.map(m => mainRole(m.briefing!.roles)?.role),
  );
  const text = ROLE_ORDER.map((r: RoleKo) => {
    const s = `${r} ${counts[r]}`;
    return counts[r] === 0 ? chalk.yellow(s) : s;
  }).join(" · ");
  return missing > 0 ? `${text} (기록 없음 ${missing}명)` : text;
}

function summaryText(list: Member[], api: ValorantApi): string {
  const tier = averageTier(list.map(m => m.tier));
  const tierName =
    tier === undefined
      ? "-"
      : capitalCase(api.helpers.getTierInfo(tier)?.tierName ?? "-");
  const wr = average(list.filter(m => m.games > 0).map(m => m.ratio));
  const wrText = wr === undefined ? "-" : `${Math.round(wr * 100)}%`;
  const hs = list.some(m => !m.briefing)
    ? PENDING
    : fmtPct(average(list.map(m => pooledHeadshotRatio(m.briefing!.shots))));
  return `${tierName} · 승률 ${wrText} · HS ${hs}`;
}

function fmtPct(v: number | undefined): string {
  return v === undefined ? "-" : `${Math.round(v * 100)}%`;
}

export const TeamBriefingPlugin = definePlugin({
  id: PLUGIN_ID,
  hooks: {
    onPreGame: ({ data, table }) => render(data, table),
    onInGame: ({ data, table }) => render(data, table),
  },
});
