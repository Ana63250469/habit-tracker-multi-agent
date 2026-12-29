import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as goalsApi from "../api/goals";
import { queryKeys } from "../api/queryKeys";
import { isValidProgressDate } from "../utils/dates";

export function useGoals() {
  return useQuery({
    queryKey: queryKeys.goals.all,
    queryFn: goalsApi.listGoals,
  });
}

export function useGoalProgress(date: string) {
  return useQuery({
    queryKey: queryKeys.goalProgress.date(date),
    // Passing the signal cancels the request on leaving the page, so a response from before
    // an entry change cannot be cached as current
    queryFn: ({ signal }) => goalsApi.getGoalProgress(date, signal),
    enabled: isValidProgressDate(date),
    // Offline requests should fail and show the error with Retry, instead of being paused
    networkMode: "always",
  });
}

function invalidateGoals(qc: QueryClient) {
  // Not returned: saving a goal should not wait for (or depend on) the progress request
  qc.invalidateQueries({ queryKey: queryKeys.goalProgress.all });
  return qc.invalidateQueries({ queryKey: queryKeys.goals.all });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: goalsApi.createGoal,
    onSuccess: () => invalidateGoals(qc),
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof goalsApi.updateGoal>[1] }) =>
      goalsApi.updateGoal(id, data),
    onSuccess: () => invalidateGoals(qc),
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: goalsApi.deleteGoal,
    onSuccess: () => invalidateGoals(qc),
  });
}
