import type { ValorantApi } from "..";
import type { GameContent } from "../types";

export async function getGameContent(this: ValorantApi): Promise<GameContent> {
  // v2 crashes on a remote call without `data` (it strips URL params from it).
  const { data } = await this.remote.getFetchContent<GameContent>({ data: {} });
  return data;
}
