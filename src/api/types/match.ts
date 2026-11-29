import type {
  matchDetailsEndpoint,
  matchHistoryEndpoint,
} from "@tqman/valorant-api-types";
import type { z } from "zod";

export type MatchDetails = z.input<
  (typeof matchDetailsEndpoint.responses)["200"]
>;
export type MatchHistory = z.input<
  (typeof matchHistoryEndpoint.responses)["200"]
>;
