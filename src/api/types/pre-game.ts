import type {
  pregameLoadoutsEndpoint,
  pregameMatchEndpoint,
} from "@tqman/valorant-api-types";
import type { z } from "zod";

export type PreGameMatchData = z.input<
  (typeof pregameMatchEndpoint.responses)["200"]
>;
export type PreGameLoadouts = z.input<
  (typeof pregameLoadoutsEndpoint.responses)["200"]
>;
