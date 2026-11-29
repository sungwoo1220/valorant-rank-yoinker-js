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

  it("stops the spinner and rejects when a redraw throws", async () => {
    const spinner = {
      isSpinning: false,
      start: vi.fn(() => void (spinner.isSpinning = true)),
      stop: vi.fn(() => void (spinner.isSpinning = false)),
    };
    register("GLOBAL_SPINNER", spinner as any);
    const t = makeTable();
    await t.display(menuData);
    t.pluginManager.exec = vi.fn(async () => {
      throw new Error("boom");
    });
    await expect(t.requestRedraw(t.generation)).rejects.toThrow("boom");
    expect(spinner.isSpinning).toBe(false);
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
  it("does not redraw a newer display with an older generation", async () => {
    const t = makeTable();
    let release!: () => void;
    const gate = new Promise<void>(r => (release = r));
    let captured = -1;
    let calls = 0;
    t.pluginManager.exec = vi.fn(async () => {
      if (calls++ === 0) {
        captured = t.generation;
        await gate;
      }
    });
    const a = t.display(menuData);
    const b = t.display(menuData2);
    release();
    await Promise.all([a, b]);
    await t.requestRedraw(captured);
    expect(t.pluginManager.exec).toHaveBeenCalledTimes(2);
  });
  it("redraws at most once per generation", async () => {
    const t = makeTable();
    await t.display(menuData);
    const gen = t.generation;
    await Promise.all([t.requestRedraw(gen), t.requestRedraw(gen)]);
    expect(t.pluginManager.exec).toHaveBeenCalledTimes(2);
  });
  it("ignores a redraw requested from inside the redraw", async () => {
    const t = makeTable();
    await t.display(menuData);
    const gen = t.generation;
    let inner: Promise<void> | undefined;
    t.pluginManager.exec = vi.fn(async () => {
      inner = t.requestRedraw(gen);
    });
    await t.requestRedraw(gen);
    await inner;
    expect(t.pluginManager.exec).toHaveBeenCalledTimes(1);
  });
});
