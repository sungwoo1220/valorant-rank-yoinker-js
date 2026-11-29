import type { AxiosCacheRequestConfig } from "@tqman/axios-interceptor-suite";

import type { ValorantApi } from "..";
import type { MatchDetails, MatchHistory } from "../types";

export async function getMatchHistory(
  this: ValorantApi,
): Promise<MatchHistory> {
  const { data } = await this.remote.axios.get<MatchHistory>(
    `${this.remote.getServerUrl("pd")}/match-history/v1/history/${this.puuid}`,
  );

  return data;
}

export async function getMatchDetails(
  this: ValorantApi,
  matchId: string,
): Promise<MatchDetails> {
  const cached = this.matches.get(matchId);
  if (cached) {
    return cached;
  }

  const { data } = await this.remote.axios.get<MatchDetails>(
    `${this.remote.getServerUrl("pd")}/match-details/v1/matches/${matchId}`,
    { cache: false } as AxiosCacheRequestConfig,
  );

  this.matches.set(matchId, data);

  return data;
}
