import type { fetchContentEndpoint } from "@tqman/valorant-api-types";
import type { z } from "zod";

export type GameContent = z.input<
  (typeof fetchContentEndpoint.responses)["200"]
>;
export type Seasons = GameContent["Seasons"];
export type Season = Seasons[number];

export type Act = Season & { Type: "act" };
export type Episode = Season & { Type: "episode" };
