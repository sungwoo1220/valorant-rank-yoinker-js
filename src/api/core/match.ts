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

// Concurrent callers share one request; cache:false below disables axios' own dedupe.
const inflight = new WeakMap<object, Map<string, Promise<MatchDetails>>>();

export async function getMatchDetails(
  this: ValorantApi,
  matchId: string,
): Promise<MatchDetails> {
  const cached = this.matches.get(matchId);
  if (cached) {
    return cached;
  }

  let pending = inflight.get(this.matches);
  if (!pending) inflight.set(this.matches, (pending = new Map()));

  let request = pending.get(matchId);
  if (!request) {
    const map = pending;
    request = this.remote.axios
      .get<MatchDetails>(
        `${this.remote.getServerUrl("pd")}/match-details/v1/matches/${matchId}`,
        { cache: false } as AxiosCacheRequestConfig,
      )
      .then(({ data }) => {
        this.matches.set(matchId, data);
        return data;
      })
      // Settled either way: a failure is passed on but never remembered.
      .finally(() => map.delete(matchId));
    map.set(matchId, request);
  }

  return request;
}
