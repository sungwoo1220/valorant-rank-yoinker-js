import { Subject } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { register, unregister } from "../src/shared/dependencies";
import { GameStateService } from "../src/shared/services/game-state.service";

const NAMES = ["ValorantApi", "PresenceService", "GLOBAL_SPINNER"];

describe("GameStateService", () => {
  const presence$ = new Subject<string>();

  beforeEach(() => {
    vi.useFakeTimers();
    register("ValorantApi", { helpers: { getGameState: (p: string) => p } } as any);
    register("PresenceService", { selfPresence$: presence$ } as any);
    register("GLOBAL_SPINNER", {
      start: vi.fn(),
      stop: vi.fn(),
      isSpinning: false,
    } as any);
  });
  afterEach(() => {
    NAMES.forEach(n => unregister(n));
    vi.useRealTimers();
  });

  it("emits each new state once", () => {
    const service = new GameStateService();
    const seen: string[] = [];
    service.gameState$.subscribe(s => seen.push(s));

    presence$.next("INGAME");

    expect(seen.filter(s => s === "INGAME")).toHaveLength(1);
  });
});
