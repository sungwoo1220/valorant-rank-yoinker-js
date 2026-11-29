import type { nameServiceEndpoint } from "@tqman/valorant-api-types";
import type { z } from "zod";

export type PlayerNames = z.input<
  (typeof nameServiceEndpoint.responses)["200"]
>;
export type PlayerName = PlayerNames[number];
