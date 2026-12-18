import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import axios from "axios";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import { PERIOD_MAX, RANGE_MESSAGE, WHOLE_NUMBER_MESSAGE } from "../../utils/goals";
import type { Goal, Habit } from "../../types";

const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    targetCount: z
      .number({ required_error: WHOLE_NUMBER_MESSAGE, invalid_type_error: WHOLE_NUMBER_MESSAGE })
      .int(WHOLE_NUMBER_MESSAGE),
  })
  .superRefine((values, ctx) => {
    if (values.targetCount < 1 || values.targetCount > PERIOD_MAX[values.period]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetCount"],
        message: RANGE_MESSAGE[values.period],
      });
    }
  });

type FormData = z.infer<typeof schema>;

interface GoalFormProps {
  open: boolean;
  onClose: () => void;
  habit?: Habit;
  goal?: Goal;
}

export function GoalForm({ open, onClose, habit, goal }: GoalFormProps) {
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { period: "WEEKLY", targetCount: 1 },
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      reset({
        period: goal?.period ?? "WEEKLY",
        targetCount: goal?.targetCount ?? 1,
      });
    }
  }, [open, goal, reset]);

  const onSubmit = async (data: FormData) => {
    if (!habit) return;
    setServerError(null);
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...data });
      }
      onClose();
    } catch (err) {
      // The modal stays open and nothing is saved; show the server's message.
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: { message?: string } } | undefined)?.error?.message
        : undefined;
      setServerError(message ?? "Could not save the goal. Please try again.");
    }
  };

  const error = errors.targetCount?.message ?? errors.period?.message ?? serverError;

  return (
    <Modal open={open} onClose={onClose} title={goal ? "Edit goal" : "Set goal"}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        {habit && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
            {habit.name}
          </p>
        )}

        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
            {...register("period")}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500"
          >
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="goal-target" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Target
          </label>
          <input
            id="goal-target"
            data-testid="goal-target"
            type="number"
            autoFocus
            {...register("targetCount", { valueAsNumber: true })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 caret-zinc-900 dark:caret-white focus:outline-none focus:ring-2 focus:ring-zinc-500"
          />
        </div>

        {error && (
          <p data-testid="goal-error" className="text-xs text-red-500">
            {error}
          </p>
        )}

        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            data-testid="goal-cancel"
            onClick={onClose}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button type="submit" data-testid="goal-save" className="flex-1" disabled={isSubmitting}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
