import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { register, unregister } from "../src/shared/dependencies";
import { Table } from "../src/table";
import { sleep } from "../src/utils/promise";

const NAMES = [
  "ValorantApi",
  "PresenceService",
  "EntityManager",
  "GLOBAL_SPINNER",
  "ConfigService",
];

const menuData = { _state: "MENUS", hash: "a" } as any;
const menuData2 = { _state: "MENUS", hash: "b" } as any;

function makeTable() {
  const t = new Table();
  t.pluginManager.exec = vi.fn(async () => {});
  return t;
}

describe("Table redraw", () => {
  beforeEach(() => {
    register("ValorantApi", {} as any);
    register("PresenceService", {} as any);
    register("EntityManager", {} as any);
    register("GLOBAL_SPINNER", {
      start: vi.fn(),
      stop: vi.fn(),
      isSpinning: false,
    } as any);
    register("ConfigService", { config: { plugins: {} } } as any);
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterEach(() => {
    NAMES.forEach(n => unregister(n));
    vi.restoreAllMocks();
  });

  it("redraws once with the same data when generation matches", async () => {
    const t = makeTable();
    await t.display(menuData);
    const gen = t.generation;
    await t.requestRedraw(gen);
    expect(t.pluginManager.exec).toHaveBeenCalledTimes(2);
  });
  it("skips a stale redraw after new data arrived", async () => {
    const t = makeTable();
    await t.display(menuData);
    const gen = t.generation;
    await t.display(menuData2);
    await t.requestRedraw(gen);
    expect(t.pluginManager.exec).toHaveBeenCalledTimes(2);
  });
  it("serializes overlapping displays", async () => {
    const t = makeTable();
    const order: string[] = [];
    t.pluginManager.exec = vi.fn(async () => {
      order.push("start");
      await sleep(10);
      order.push("end");
    });
    await Promise.all([t.display(menuData), t.display(menuData2)]);
    expect(order).toEqual(["start", "end", "start", "end"]);
  });
  it("runs afterPrint callbacks once after printing", async () => {
    const t = makeTable();
    const cb = vi.fn();
    t.pluginManager.exec = vi.fn(async () => {
      t.afterPrint(cb);
    });
    await t.display(menuData);
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it("clears summary lines between displays", async () => {
    const t = makeTable();
    t.pluginManager.exec = vi.fn(async () => {
      t.summary.push("x");
    });
    await t.display(menuData);
    await t.display(menuData);
    expect(t.summary).toEqual(["x"]);
  });
});
