# 팀 브리핑 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 픽창과 경기 중 표에 "주 역할"·"맵 승률" 열, 팀 역할 비율 줄, 팀 평균 요약 바를 추가하고, HS%를 최근 경쟁전 3판 기준으로 바꾼다.

**Architecture:** 계산은 순수 함수 파일(`src/table/briefing/stats.ts`)에, 데이터 받기와 메모는 `BriefingStore`(`src/table/briefing/store.ts`)에 둔다. `team-briefing` 플러그인 하나가 메모에 있는 것만으로 바로 그리고, 없는 것은 백그라운드로 받은 뒤 `Table.requestRedraw()`로 표를 한 번 더 그린다(두 번 그리기).

**Tech Stack:** TypeScript 5.8, Node 26, tsx, vitest 4, chalk, change-case, `@tqman/valorant-api-client` 2.0.2

**Spec:** `docs/superpowers/specs/2026-11-30-team-briefing-design.md`

## Global Constraints

- 경쟁전 기록만 쓴다: `getCompetitiveUpdates(puuid, { queue: "competitive", startIndex, endIndex })`
- 한 페이지 20판, 맵 승률은 3페이지(startIndex 0/20/40) = 최근 60판
- 주 역할과 HS%는 최근 경쟁전 3판
- 원격 속도 제한(`src/connection/helpers.ts`, 0.5초에 2번)은 바꾸지 않는다
- 플러그인 id `team-briefing`, 열 id `team-briefing@1`(주 역할), `team-briefing@2`(맵 승률)
- 역할 이름: Duelist→타격대, Initiator→척후대, Controller→전략가, Sentinel→감시자
- 화면 문자열은 한국어. 랭크 이름만 기존 표처럼 `capitalCase(tierName)`(예: `Gold 3`)
- 메뉴 화면에서는 아무것도 그리지 않는다. 팀이 없는 경기(데스매치, The Range)에서는 역할 줄과 요약 바를 그리지 않는다
- `MatchStore` 캐시: 메모리 30, 디스크 60
- 표시 규칙: 받는 중 `…`, 데이터 없음 `-`, 승패 `2승 1패`(무승부가 있으면 ` 1무` 추가)

## Review Focus

1. 경쟁전 기록이 전혀 없는 사람(새 계정·언랭크) → 두 열 `-`, 요약 평균에서 제외, 오류 없음. → Task 1·2 테스트
2. 요원 콘텐츠에 없는 새 요원 UUID(`getAgent`가 throw) → 그 판의 역할만 빠지고 나머지는 계산. → Task 2 테스트
3. 경쟁전 기록 2·3페이지 요청 실패(429 등) → 받은 페이지만으로 맵 승률 계산. → Task 2 테스트
4. 브리핑을 받는 도중 상태가 바뀌거나 Ctrl+R → 낡은 데이터로 다시 그리지 않음. → Task 3 테스트
5. 이번 맵을 한 판도 안 한 사람 → `0승 0패`가 아니라 `-`. → Task 1 테스트

---

## File Structure

| 파일 | 역할 |
|---|---|
| Create `src/table/briefing/stats.ts` | 순수 계산: 주 역할, 맵 승패, HS 합산, 평균, 역할 집계, 표시 문자열 |
| Create `src/table/briefing/store.ts` | 플레이어별 브리핑 데이터 받기·메모(5분), 중복 요청 방지 |
| Create `src/table/plugins/team-briefing.plugin.ts` | 열·역할 줄·요약 바 그리기, 백그라운드 받기와 다시 그리기 요청 |
| Modify `src/api/helpers/match.ts` | `getHeadshotRatio` 대신 `getShotCounts` |
| Modify `src/entities/definitions/headshot-ratio.entity.ts` | 3판 합산 |
| Modify `src/shared/constants.ts` | `COMPETITIVE_PAGE_SIZE = 20` |
| Modify `src/table/index.ts` | `summary` 줄, `hasTeams()`, 세대 번호, 표시 직렬화, `requestRedraw()` |
| Modify `src/table/plugin.manager.ts` | `INBUILT_PLUGINS`에 추가 |
| Modify `src/api/store/match.store.ts` | 캐시 30/60 |
| Modify `src/shared/files/config.file.ts`, `scripts/configure.ts` | 기본 설정과 설정 메뉴에 추가 |
| Create `tests/briefing-stats.test.ts`, `tests/briefing-store.test.ts`, `tests/table-redraw.test.ts` | 테스트 |

---

### Task 1: 순수 계산 함수 (`stats.ts`)

**Files:**
- Create: `src/table/briefing/stats.ts`
- Test: `tests/briefing-stats.test.ts`

**Interfaces:**
- Produces:
  - `type RoleKo = "타격대" | "척후대" | "전략가" | "감시자"`
  - `ROLE_KO: Record<string, RoleKo>` — 키는 영어 `role.displayName`
  - `ROLE_ORDER: RoleKo[] = ["타격대", "척후대", "전략가", "감시자"]`
  - `type ShotCount = { headshots: number; total: number }`
  - `type CompMatch = { MapID: string; RankedRatingEarned: number }`
  - `mainRole(roles: RoleKo[]): { role: RoleKo; count: number; total: number } | undefined` — `roles`는 최신 판이 앞
  - `mapRecord(matches: CompMatch[], mapId: string): { wins: number; losses: number; draws: number }` — MapID 비교는 대소문자 무시
  - `pooledHeadshotRatio(shots: ShotCount[]): number | undefined` — 명중 합이 0이면 `undefined`
  - `averageTier(tiers: number[]): number | undefined` — 0 제외, 반올림
  - `average(values: (number | undefined)[]): number | undefined` — `undefined` 제외
  - `roleCounts(mains: (RoleKo | undefined)[]): { counts: Record<RoleKo, number>; missing: number }`
  - `formatMainRole(m: ReturnType<typeof mainRole>): string` → `타격대 (2/3)` 또는 `-`
  - `formatMapRecord(r: ReturnType<typeof mapRecord>): string` → `2승 1패`, `2승 1패 1무`, 합이 0이면 `-`

- [ ] **Step 1: 실패하는 테스트 쓰기** (`tests/briefing-stats.test.ts`)

```ts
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
      counts: { 타격대: 2, 척후대: 0, 전략가: 0, 감시자: 1 }, missing: 1,
    });
  });
  it("formatMainRole", () => {
    expect(formatMainRole({ role: "타격대", count: 2, total: 3 })).toBe("타격대 (2/3)");
    expect(formatMainRole(undefined)).toBe("-");
  });
});
```

- [ ] **Step 2: 실패 확인**
Run: `node node_modules/vitest/vitest.mjs run tests/briefing-stats.test.ts`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: `src/table/briefing/stats.ts`에 위 Interfaces의 함수와 상수 구현**

- [ ] **Step 4: 통과 확인** — 같은 명령, Expected: 9 passed

- [ ] **Step 5: Commit**
```bash
git add src/table/briefing/stats.ts tests/briefing-stats.test.ts
git commit -m "feat(briefing): add role, map record and headshot stats"
```

---

### Task 2: 데이터 받기 (`BriefingStore`) + HS%를 3판으로

**Files:**
- Create: `src/table/briefing/store.ts`
- Modify: `src/api/helpers/match.ts` (`getHeadshotRatio` 삭제, `getShotCounts` 추가)
- Modify: `src/entities/definitions/headshot-ratio.entity.ts`
- Modify: `src/shared/constants.ts`
- Modify: `src/api/store/match.store.ts:16-17` (`MEM_CACHE_LIMIT = 30`, `FILE_CACHE_LIMIT = 60`)
- Test: `tests/briefing-store.test.ts`

**Interfaces:**
- Consumes: Task 1의 `RoleKo`, `ROLE_KO`, `ShotCount`, `CompMatch`, `pooledHeadshotRatio`
- Produces:
  - `src/shared/constants.ts`: `export const COMPETITIVE_PAGE_SIZE = 20;`
  - `src/api/helpers/match.ts`: `getShotCounts(this: ValorantApi, details: MatchDetails, puuid: string): ShotCount` (기존 `getHeadshotRatio`의 합산 부분)
  - `src/table/briefing/store.ts`:
    - `type PlayerBriefing = { roles: RoleKo[]; matches: CompMatch[]; shots: ShotCount[] }`
    - `type BriefingSource = { getCompetitiveUpdates(puuid: string, params: { queue: string; startIndex: number; endIndex: number }): Promise<{ Matches: (CompMatch & { MatchID: string })[] }>; getMatchDetails(matchId: string): Promise<MatchDetails>; getShotCounts(details: MatchDetails, puuid: string): ShotCount; getAgentRole(agentId: string): string | undefined }`
    - `class BriefingStore { constructor(source: BriefingSource, ttlMs = 5 * 60_000); get(puuid: string): PlayerBriefing | undefined; fetch(puuids: string[]): Promise<void> }`
    - `export function getBriefingStore(): BriefingStore` — 처음 부를 때 `inject(ValorantApi)`로 `BriefingSource`를 만들어 하나만 둔다(모듈을 불러올 때 `inject`하면 `ValorantApi` 등록 전이라 실패하므로 지연 생성). `getAgentRole`은 `api.helpers.getAgent(id).role.displayName`을 try/catch로 감싸 실패 시 `undefined`.
  - `HeadshotRatioEntity` 반환값: `number | undefined` (3판 `pooledHeadshotRatio`). 경쟁전 기록 요청은 `{ queue: "competitive", startIndex: 0, endIndex: COMPETITIVE_PAGE_SIZE }`.

`fetch` 동작: 플레이어마다 페이지 3개를 받는다(하나라도 실패하면 그 페이지만 빼고 계속, 첫 페이지 실패 시 그 플레이어는 빈 `PlayerBriefing`으로 메모). 첫 3개 `MatchID`의 매치 상세에서 그 플레이어의 `characterId`로 역할(`ROLE_KO[getAgentRole(id)]`, 없으면 건너뜀)과 `getShotCounts`를 얻는다. 같은 puuid를 이미 받는 중이면 그 Promise를 재사용한다. 메모는 `ttlMs`가 지나면 `get`이 `undefined`를 돌려준다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`tests/briefing-store.test.ts`, 가짜 `BriefingSource` 사용)

```ts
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
it("skips a match whose agent is unknown", async () => {
  const store = new BriefingStore(fakeSource({ pages: 1, unknownAgentInMatch: 0 }));
  await store.fetch(["P1"]);
  expect(store.get("P1")!.roles).toHaveLength(2);
});
it("stores an empty briefing for a player with no history", async () => {
  const store = new BriefingStore(fakeSource({ pages: 0 }));
  await store.fetch(["P1"]);
  expect(store.get("P1")).toEqual({ roles: [], matches: [], shots: [] });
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
```
`fakeSource`는 테스트 파일 안에 둔다: 페이지마다 20개 `{ MatchID, MapID, RankedRatingEarned }`, `pages` 이후 페이지는 `Matches: []`, `failPage` 번째 페이지는 reject, 매치 상세는 `players: [{ subject: "P1", characterId: "A" }]`, `unknownAgentInMatch` 번째 매치는 `getAgentRole`이 `undefined`.

- [ ] **Step 2: 실패 확인**
Run: `node node_modules/vitest/vitest.mjs run tests/briefing-store.test.ts`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: `COMPETITIVE_PAGE_SIZE`, `getShotCounts`, `BriefingStore`, `getBriefingStore` 구현. `HeadshotRatioEntity`를 3판 합산으로 바꾸고 `getHeadshotRatio`를 지운다(다른 사용처 없음: `grep -rn getHeadshotRatio src`로 확인). `MatchStore` 한도를 30/60으로.**

- [ ] **Step 4: 통과 확인**
Run: `node node_modules/vitest/vitest.mjs run && node node_modules/typescript/bin/tsc --noEmit`
Expected: 테스트 전부 통과. tsc는 기존 `content.store.ts(8,1)` 오류 1개만.

- [ ] **Step 5: Commit**
```bash
git add src/table/briefing/store.ts src/api/helpers/match.ts src/entities/definitions/headshot-ratio.entity.ts src/shared/constants.ts src/api/store/match.store.ts tests/briefing-store.test.ts
git commit -m "feat(briefing): fetch recent competitive data; headshot ratio over 3 matches"
```

---

### Task 3: 표 두 번 그리기 장치 (`Table`)

**Files:**
- Modify: `src/table/index.ts`
- Test: `tests/table-redraw.test.ts`

**Interfaces:**
- Produces (모두 `Table`):
  - `summary: string[]` — 제목 줄과 표 사이에 한 줄씩 출력. `clear()`에서 비운다.
  - `get generation(): number` — `display()`가 시작될 때마다 1 증가
  - `requestRedraw(generation: number): Promise<void>` — `generation`이 현재와 같을 때만 같은 데이터로 `display()`를 다시 부른다. 다르면 아무것도 안 한다.
  - `afterPrint(fn: () => void): void` — 이번 `print()`가 끝난 직후 한 번 부를 함수를 등록한다. `clear()`에서 비운다.
  - `hasTeams(): boolean` — 지금 `title`의 `TEAM_QUEUE_EXCLUSIONS`/`TEAM_MAP_EXCLUSIONS` 판단을 이 메서드로 옮기고 `title`도 이것을 쓴다. 메뉴에서는 `false`.
  - `display()`는 직렬화한다: 앞선 `display()`(또는 다시 그리기)가 끝난 뒤에 시작한다(내부 Promise 체인). `vryjs.ts`의 `switchMap`과 다시 그리기가 겹쳐도 그리드가 섞이지 않게 하려는 것.
  - 다시 그리기 뒤에도 `vryjs.ts`가 찍는 안내 줄(`Press Ctrl+C to exit or Ctrl+R to refresh`)이 보이도록, 그 출력을 `Table.print()` 끝으로 옮긴다(`vryjs.ts`의 `tap.next`에서는 raw mode·커서 처리만 남긴다).

테스트는 `Table` 생성에 필요한 의존성을 `register()`로 가짜 등록하고, `pluginManager.exec`를 가짜 함수로 바꿔서 한다(`src/shared/dependencies.ts`의 `register`/`unregister` 사용).

- [ ] **Step 1: 실패하는 테스트 쓰기** (`tests/table-redraw.test.ts`)

```ts
it("redraws once with the same data when generation matches", async () => {
  const t = makeTable(); await t.display(menuData);
  const gen = t.generation;
  await t.requestRedraw(gen);
  expect(t.pluginManager.exec).toHaveBeenCalledTimes(2);
});
it("skips a stale redraw after new data arrived", async () => {
  const t = makeTable(); await t.display(menuData);
  const gen = t.generation;
  await t.display(menuData2);
  await t.requestRedraw(gen);
  expect(t.pluginManager.exec).toHaveBeenCalledTimes(2);
});
it("serializes overlapping displays", async () => {
  const t = makeTable(); const order: string[] = [];
  t.pluginManager.exec = vi.fn(async () => { order.push("start"); await sleep(10); order.push("end"); });
  await Promise.all([t.display(menuData), t.display(menuData2)]);
  expect(order).toEqual(["start", "end", "start", "end"]);
});
it("runs afterPrint callbacks once after printing", async () => {
  const t = makeTable(); const cb = vi.fn();
  t.pluginManager.exec = vi.fn(async () => { t.afterPrint(cb); });
  await t.display(menuData);
  expect(cb).toHaveBeenCalledTimes(1);
});
it("clears summary lines between displays", async () => {
  const t = makeTable();
  t.pluginManager.exec = vi.fn(async () => { t.summary.push("x"); });
  await t.display(menuData); await t.display(menuData);
  expect(t.summary).toEqual(["x"]);
});
```
`makeTable`과 가짜 `menuData`/`menuData2`(`_state: "MENUS"`, 서로 다른 `hash`)는 테스트 파일 안에 둔다. `print()`는 `console.log`를 `vi.spyOn`으로 막는다.

- [ ] **Step 2: 실패 확인**
Run: `node node_modules/vitest/vitest.mjs run tests/table-redraw.test.ts`
Expected: FAIL (`generation`/`requestRedraw` 없음)

- [ ] **Step 3: 위 Interfaces대로 `Table`과 `vryjs.ts` 수정**

- [ ] **Step 4: 통과 확인**
Run: `node node_modules/vitest/vitest.mjs run && node node_modules/typescript/bin/tsc --noEmit`
Expected: 전부 통과, tsc는 기존 오류 1개만

- [ ] **Step 5: Commit**
```bash
git add src/table/index.ts src/vryjs.ts tests/table-redraw.test.ts
git commit -m "feat(table): summary lines and guarded redraw"
```

---

### Task 4: `team-briefing` 플러그인 + 설정 연결

**Files:**
- Create: `src/table/plugins/team-briefing.plugin.ts`
- Modify: `src/table/plugin.manager.ts` (`INBUILT_PLUGINS`에 `TeamBriefingPlugin`, `PlayerHeadshotPlugin` 다음)
- Modify: `src/shared/files/config.file.ts` (`player-headshot: false` 다음 줄에 `team-briefing: true`)
- Modify: `scripts/configure.ts` (`PLUGINS`의 `player-headshot` 다음에 `["team-briefing", "팀 브리핑"]`)
- Test: `tests/configure.test.ts`에 한 줄 추가

**Interfaces:**
- Consumes: Task 1 전부, Task 2 `getBriefingStore()`·`PlayerBriefing`, Task 3 `table.summary`·`table.generation`·`table.requestRedraw`·`table.afterPrint`·`table.hasTeams()`, 기존 `RemarksEntity`(경기 중 `isAlly`), `api.helpers.getTierInfo`, `getPlayerCompetitiveInfo`, `getPlayerCompetitiveWinInfo`, `data.prefetched.mmrs`, `data.match.data.MapID`
- Produces: `TeamBriefingPlugin = definePlugin({ id: "team-briefing", hooks: { onPreGame, onInGame } })`

동작:
1. 시작할 때 `const gen = table.generation`.
2. 표의 모든 플레이어(`getPlayersData(data)`)에 대해 `getBriefingStore().get(puuid)`.
3. 열 쓰기: 있으면 `formatMainRole(mainRole(b.roles))`, `formatMapRecord(mapRecord(b.matches, MapID))`. 없으면 `…`. 헤더 `team-briefing@1` = `주 역할`, `team-briefing@2` = `${맵 이름} 승률`(`api.helpers.getMap(MapID).displayName`).
4. 팀 나누기: 픽창은 모두 아군, 경기 중은 `RemarksEntity.isAlly`.
5. `table.hasTeams()`일 때만:
   - 노트: `아군 역할`(경기 중이면 `적군 역할`도) → `타격대 2 · 척후대 1 · 전략가 0 · 감시자 1`, 0은 `chalk.yellow`, `missing > 0`이면 ` (기록 없음 N명)`. 받는 중인 사람이 있으면 그 팀 줄은 `…`.
   - 요약 바 한 줄을 `table.summary`에: `아군 ${tier} · 승률 ${wr} · HS ${hs}` (+ 경기 중 `  vs  적군 …`). tier = `averageTier` → `capitalCase(getTierInfo(n).tierName)` 또는 `-`. 승률 = 경기 수 0인 사람을 뺀 `average(ratio)` → `52%`. HS = `average(pooledHeadshotRatio(b.shots))`, 받는 중이면 `…`, 없으면 `-`.
6. 하나라도 `undefined`면 `table.afterPrint(() => void getBriefingStore().fetch(missing).then(() => table.requestRedraw(gen)))`. 첫 표가 출력된 **뒤에** 받기 시작해서, 다른 열의 요청이 먼저 처리되게 한다. `fetch`는 플레이어별로 실패를 잡아 빈 데이터로 메모하므로 거부되지 않는다. 그래서 다시 그리기는 항상 한 번 일어나고, 못 받은 사람은 `…` 대신 `-`가 된다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`tests/configure.test.ts`에 추가)

```ts
it("default config enables team-briefing", () => {
  expect(YAML.parse(CONFIG_FILE_CONTENT).plugins["team-briefing"]).toBe(true);
});
```

- [ ] **Step 2: 실패 확인**
Run: `node node_modules/vitest/vitest.mjs run tests/configure.test.ts`
Expected: FAIL

- [ ] **Step 3: 플러그인 구현, `INBUILT_PLUGINS`·기본 설정·설정 메뉴에 추가**

- [ ] **Step 4: 통과와 빌드 확인**
Run: `node node_modules/vitest/vitest.mjs run && node node_modules/typescript/bin/tsc --noEmit && node node_modules/tsx/dist/cli.mjs scripts/build.ts`
Expected: 테스트 전부 통과, tsc 기존 오류 1개만, `✅ Bundle`

- [ ] **Step 5: 실제 게임 확인 (수동)** — `config.yaml`에 `team-briefing: true` 추가(또는 `VRYJS 설정.bat`에서 켜기) 후 실행:
  - 경쟁전/일반전 픽창: 표가 바로 뜨고 브리핑 칸이 `…` → 몇 초 뒤 표가 한 번 더 출력되며 채워짐
  - 경기 중: 요약 바에 `vs 적군`, 역할 줄 두 개
  - 데스매치: 두 열만, 역할 줄·요약 바 없음
  - 로그(`logs/`)에 error 없음

- [ ] **Step 6: Commit**
```bash
git add src/table/plugins/team-briefing.plugin.ts src/table/plugin.manager.ts src/shared/files/config.file.ts scripts/configure.ts tests/configure.test.ts
git commit -m "feat: add team-briefing plugin (main role, map record, team summary)"
```
