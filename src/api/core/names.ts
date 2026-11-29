import type { ValorantApi } from "..";
import type { PlayerNames } from "../types";

export async function getPlayerNames(
  this: ValorantApi,
  playerUUIDs: string[],
): Promise<PlayerNames> {
  const { data } = await this.remote.axios.put<PlayerNames>(
    `${this.remote.getServerUrl("pd")}/name-service/v2/players`,
    playerUUIDs,
  );

  return data;
}
