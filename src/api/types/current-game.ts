import type {
  currentGameLoadoutsEndpoint,
  currentGameMatchEndpoint,
} from "@tqman/valorant-api-types";
import type { z } from "zod";

export type CurrentGameMatchData = z.input<
  (typeof currentGameMatchEndpoint.responses)["200"]
>;
export type CurrentGameLoadouts = z.input<
  (typeof currentGameLoadoutsEndpoint.responses)["200"]
>;
export type CurrentGamePlayerLoadout =
  CurrentGameLoadouts["Loadouts"][number]["Loadout"];
