import { ValorantApi } from "~/api";
import { definePlayerEntity } from "~/entities/types/player-entity.interface";
import { COMPETITIVE_PAGE_SIZE } from "~/shared/constants";
import { inject } from "~/shared/dependencies";
import { pooledHeadshotRatio } from "~/table/briefing/stats";

/** @RequestFactor 3 */
export const HeadshotRatioEntity = definePlayerEntity({
  id: "headshot-ratio",
  hooks: {
    onState: async ({ player }) => {
      const api = inject(ValorantApi);

      const history = await api.core.getCompetitiveUpdates(player.Subject, {
        queue: "competitive",
        startIndex: 0,
        endIndex: COMPETITIVE_PAGE_SIZE,
      });

      const shots = [];
      for (const { MatchID } of history.Matches.slice(0, 3)) {
        try {
          const details = await api.core.getMatchDetails(MatchID);
          shots.push(api.helpers.getShotCounts(details, player.Subject));
        } catch (e) {
          // skip unreadable match
        }
      }

      return pooledHeadshotRatio(shots);
    },
  },
});
