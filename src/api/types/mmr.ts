import type {
  competitiveUpdatesEndpoint,
  playerMMREndpoint,
} from "@tqman/valorant-api-types";
import type { z } from "zod";

export type PlayerMMR = z.input<(typeof playerMMREndpoint.responses)["200"]>;
export type PlayerCompetitiveUpdates = z.input<
  (typeof competitiveUpdatesEndpoint.responses)["200"]
>;
