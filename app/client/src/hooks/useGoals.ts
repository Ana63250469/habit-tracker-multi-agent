import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import * as goalsApi from "../api/goals";
import { queryKeys } from "../api/queryKeys";
import { refreshGoalProgress } from "./useGoalProgress";

function refreshGoals(qc: QueryClient) {
  // Not awaited: a slow or failing progress request must not keep the goal form open
  void refreshGoalProgress(qc);
  return qc.invalidateQueries({ queryKey: queryKeys.goals.all });
}

export function useGoals() {
  return useQuery({
    queryKey: queryKeys.goals.all,
    queryFn: goalsApi.listGoals,
  });
}

export function useCreateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: goalsApi.createGoal,
    onSuccess: () => refreshGoals(qc),
  });
}

export function useUpdateGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof goalsApi.updateGoal>[1] }) =>
      goalsApi.updateGoal(id, data),
    onSuccess: () => refreshGoals(qc),
  });
}

export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: goalsApi.deleteGoal,
    onSuccess: () => refreshGoals(qc),
  });
}
