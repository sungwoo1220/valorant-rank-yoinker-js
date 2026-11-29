import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import YAML, { type Document, isMap, isScalar } from "yaml";

import { CONFIG_FILE_PATH } from "~/shared/constants";
import { CONFIG_FILE_CONTENT } from "~/shared/files/config.file";

// Terminal menu for editing config.yaml (run from the repo root).

const DEFAULTS: Record<string, unknown> =
  YAML.parse(CONFIG_FILE_CONTENT).plugins;

const PLUGINS: [id: string, label: string][] = [
  ["player-party", "파티 표시"],
  ["player-agent", "에이전트"],
  ["player-name", "이름"],
  ["player-skins", "스킨"],
  ["player-rank", "랭크"],
  ["player-rr", "RR"],
  ["player-level", "레벨"],
  ["player-winrate", "승률"],
  ["player-peak-rank", "최고 랭크"],
  ["player-delta-rr", "RR 변화(ΔRR)"],
  ["player-headshot", "헤드샷 비율"],
  ["team-briefing", "팀 브리핑"],
  ["player-matches", "지난 경기"],
  ["player-notes", "메모"],
  ["player-sorter", "정렬"],
  ["team-spacer", "팀 구분선"],
];

const SORTERS = ["tier", "rr", "level"];

/** Same rule as PluginManager.loadConfig: any non-empty object counts as on. */
export function isOn(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  return !!value && typeof value === "object" && Object.keys(value).length > 0;
}

function plugin(doc: Document, id: string): unknown {
  return doc.toJS()?.plugins?.[id];
}

/** Off writes `false` (an `enabled: false` key would still count as on). */
export function togglePlugin(doc: Document, id: string) {
  const fallback = isOn(DEFAULTS[id]) ? DEFAULTS[id] : true;
  const next = isOn(plugin(doc, id)) ? false : fallback;
  const plugins = doc.get("plugins", true);
  const at = isMap(plugins)
    ? plugins.items.findIndex(
        p => isScalar(p.key) && p.key.value === "player-headshot",
      )
    : -1;
  // column order follows key order: a new key goes next to its neighbour, not last
  if (isMap(plugins) && at >= 0 && !plugins.has(id)) {
    plugins.items.splice(at + 1, 0, doc.createPair(id, next));
  } else {
    doc.setIn(["plugins", id], doc.createNode(next));
  }
}

/** Setting an option on a disabled plugin turns it on with its defaults. */
export function setPluginOption(
  doc: Document,
  id: string,
  key: string,
  value: unknown,
) {
  const current = plugin(doc, id);
  if (!current || typeof current !== "object") {
    const base = typeof DEFAULTS[id] === "object" ? DEFAULTS[id] : {};
    doc.setIn(["plugins", id], doc.createNode(base));
  }
  doc.setIn(["plugins", id, key], doc.createNode(value));
}

function option(doc: Document, id: string, key: string): unknown {
  const value = plugin(doc, id);
  if (value && typeof value === "object") return (value as any)[key];
  return (DEFAULTS[id] as any)?.[key];
}

type Item = {
  label: (doc: Document) => string;
  edit: (doc: Document, ask: (q: string) => Promise<string>) => Promise<void>;
};

const onOff = (on: boolean) => (on ? "[켜짐]" : "[꺼짐]");
const list = (v: unknown) => (Array.isArray(v) ? v.join(", ") : String(v));
const flipStyle = (doc: Document, id: string) =>
  setPluginOption(
    doc,
    id,
    "style",
    option(doc, id, "style") === "short" ? "long" : "short",
  );

const ITEMS: Item[] = [
  ...PLUGINS.map(
    ([id, label]): Item => ({
      label: doc => `${onOff(isOn(plugin(doc, id)))} ${label}`,
      edit: async doc => togglePlugin(doc, id),
    }),
  ),
  {
    label: doc =>
      `스킨에 보여 줄 무기: ${list(option(doc, "player-skins", "weapons"))}`,
    edit: async (doc, ask) => {
      const answer = await ask("무기 이름을 쉼표로 (예: Vandal, Phantom): ");
      const weapons = answer
        .split(",")
        .map(w => w.trim())
        .filter(Boolean);
      if (weapons.length)
        setPluginOption(doc, "player-skins", "weapons", weapons);
    },
  },
  {
    label: doc =>
      `랭크 표시 방식: ${option(doc, "player-rank", "style")} (long/short)`,
    edit: async doc => flipStyle(doc, "player-rank"),
  },
  {
    label: doc =>
      `최고 랭크 표시 방식: ${option(doc, "player-peak-rank", "style")} (long/short)`,
    edit: async doc => flipStyle(doc, "player-peak-rank"),
  },
  {
    label: doc =>
      `지난 경기 수: ${option(doc, "player-matches", "count")} (2 넘으면 느려요)`,
    edit: async (doc, ask) => {
      const count = Number(await ask("몇 경기를 보여 줄까요? (1~5): "));
      if (Number.isInteger(count) && count >= 1 && count <= 5) {
        setPluginOption(doc, "player-matches", "count", count);
      }
    },
  },
  {
    label: doc =>
      `정렬 기준: ${list(option(doc, "player-sorter", "sorters"))} (앞쪽이 우선)`,
    edit: async (doc, ask) => {
      const answer = await ask(`쉼표로 입력 (${SORTERS.join(", ")} 중에서): `);
      const sorters = answer
        .split(",")
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
      if (sorters.length && sorters.every(s => SORTERS.includes(s))) {
        setPluginOption(doc, "player-sorter", "sorters", sorters);
      }
    },
  },
  {
    label: doc =>
      `${onOff(doc.toJS()?.features?.["auto-start-valorant"] === true)} Valorant 자동 실행`,
    edit: async doc => {
      const on = doc.toJS()?.features?.["auto-start-valorant"] === true;
      doc.setIn(["features", "auto-start-valorant"], !on);
    },
  },
];

async function main() {
  let doc = YAML.parseDocument(
    existsSync(CONFIG_FILE_PATH)
      ? readFileSync(CONFIG_FILE_PATH, "utf-8")
      : CONFIG_FILE_CONTENT,
  );
  let notice = "";
  if (doc.errors.length) {
    doc = YAML.parseDocument(CONFIG_FILE_CONTENT);
    notice =
      "config.yaml을 읽을 수 없어서 기본 설정에서 시작해요. 저장하면 덮어써요.";
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q: string) => rl.question(q);

  while (true) {
    console.clear();
    console.log("=== VRY JS 설정 ===\n");
    ITEMS.forEach((item, i) =>
      console.log(`${String(i + 1).padStart(2)}. ${item.label(doc)}`),
    );
    console.log("\n s. 저장하고 끝내기   q. 저장하지 않고 끝내기");
    if (notice) console.log(`\n${notice}`);
    notice = "";

    const choice = (await ask("\n번호를 입력하세요: ")).trim().toLowerCase();
    if (choice === "q") break;
    if (choice === "s") {
      writeFileSync(CONFIG_FILE_PATH, doc.toString(), "utf-8");
      console.log("\n저장했어요. 다음에 실행할 때부터 적용돼요.");
      break;
    }
    const item = ITEMS[Number(choice) - 1];
    if (item) await item.edit(doc, ask);
    else notice = "목록에 있는 번호나 s, q를 입력하세요.";
  }
  rl.close();
}

if (!process.env.VITEST) {
  await main();
}
