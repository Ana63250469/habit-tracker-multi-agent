import { useQuery, type QueryClient } from "@tanstack/react-query";
import * as goalsApi from "../api/goals";
import { queryKeys } from "../api/queryKeys";

export function useGoalProgress(date: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.goalProgress.byDate(date),
    queryFn: () => goalsApi.getGoalProgress(date),
    enabled,
    // Fail (and offer Retry) when offline instead of silently pausing the request
    networkMode: "always",
  });
}

/** Call after any change that affects progress. */
export async function refreshGoalProgress(qc: QueryClient) {
  // Invalidation alone would reuse a first request that started before the change
  await qc.cancelQueries({ queryKey: queryKeys.goalProgress.all });
  await qc.invalidateQueries({ queryKey: queryKeys.goalProgress.all });
}
