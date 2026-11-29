import type { AxiosCacheRequestConfig } from "@tqman/axios-interceptor-suite";

import type { ValorantApi } from "..";
import type { PreGameLoadouts, PreGameMatchData } from "../types";

export async function getPreGameMatchId(this: ValorantApi): Promise<string> {
  const { data } = await this.remote.getPreGamePlayer({
    data: {
      puuid: this.puuid,
    },
  });

  return data.MatchID;
}

export async function getPreGameMatchData(
  this: ValorantApi,
  preGameMatchId?: string,
): Promise<PreGameMatchData> {
  const { data } = await this.remote.getPreGameMatch<PreGameMatchData>({
    data: {
      pregameMatchId: preGameMatchId ?? (await getPreGameMatchId.call(this)),
    },
    cache: false, // Don't cache because agent status changes
  } as AxiosCacheRequestConfig);

  return data;
}

export async function getPreGameLoadouts(
  this: ValorantApi,
  preGameMatchId?: string,
): Promise<PreGameLoadouts> {
  const { data } = await this.remote.getPreGameLoadouts({
    data: {
      pregameMatchId: preGameMatchId ?? (await getPreGameMatchId.call(this)),
    },
  });

  return data;
}
