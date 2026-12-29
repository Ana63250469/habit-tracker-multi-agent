import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as habitsApi from "../api/habits";
import { queryKeys } from "../api/queryKeys";
import { refreshGoalProgress } from "./useGoalProgress";

export function useHabits(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.habits.list(includeArchived),
    queryFn: () => habitsApi.listHabits(includeArchived),
  });
}

export function useCreateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: habitsApi.createHabit,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.habits.all }),
  });
}

export function useUpdateHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof habitsApi.updateHabit>[1] }) =>
      habitsApi.updateHabit(id, data),
    onSuccess: () => {
      // Archiving or restoring a habit changes which goals have progress
      void refreshGoalProgress(qc);
      return qc.invalidateQueries({ queryKey: queryKeys.habits.all });
    },
  });
}

export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: habitsApi.deleteHabit,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.habits.all });
      qc.invalidateQueries({ queryKey: queryKeys.entries.all });
      qc.invalidateQueries({ queryKey: queryKeys.goals.all });
      void refreshGoalProgress(qc);
    },
  });
}

export function useReorderHabits() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: habitsApi.reorderHabits,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.habits.all }),
  });
}
