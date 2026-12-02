import { describe, expect, it } from "vitest";

import { getPresenceQueueId } from "../src/api/helpers/presences";
import { getQueueName } from "../src/shared/luts/queue.lut";

describe("presence queue id", () => {
  it("reads the new matchPresenceData location", () => {
    expect(
      getPresenceQueueId({ matchPresenceData: { queueId: "deathmatch" } } as any),
    ).toBe("deathmatch");
  });
  it("still reads the old top-level location", () => {
    expect(getPresenceQueueId({ queueId: "competitive" } as any)).toBe("competitive");
  });
  it("returns undefined when missing", () => {
    expect(getPresenceQueueId(undefined)).toBeUndefined();
    expect(getPresenceQueueId({ queueId: "" } as any)).toBeUndefined();
  });
  it("getQueueName does not crash on a missing queue", () => {
    expect(getQueueName(undefined)).toBe("");
    expect(getQueueName("deathmatch")).toBe("Deathmatch");
  });
});
