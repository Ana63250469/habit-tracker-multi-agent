import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { isAxiosError } from "axios";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import { MAX_TARGET, TARGET_RANGE_ERROR, WHOLE_NUMBER_ERROR } from "../../utils/goals";
import type { Goal, Habit } from "../../types";

const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    targetCount: z
      .number({ invalid_type_error: WHOLE_NUMBER_ERROR, required_error: WHOLE_NUMBER_ERROR })
      .int(WHOLE_NUMBER_ERROR),
  })
  .superRefine((values, ctx) => {
    if (values.targetCount < 1 || values.targetCount > MAX_TARGET[values.period]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetCount"],
        message: TARGET_RANGE_ERROR[values.period],
      });
    }
  });

type FormData = z.infer<typeof schema>;

interface GoalFormProps {
  open: boolean;
  onClose: () => void;
  habit: Habit;
  goal?: Goal;
}

function serverErrorMessage(err: unknown): string {
  if (isAxiosError(err)) {
    const message = err.response?.data?.error?.message;
    if (typeof message === "string" && message.length > 0 && !message.startsWith("[")) return message;
  }
  return "Could not save the goal. Please try again.";
}

export function GoalForm({ open, onClose, habit, goal }: GoalFormProps) {
  const isEdit = !!goal;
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
      reset({ period: goal?.period ?? "WEEKLY", targetCount: goal?.targetCount ?? 1 });
    }
  }, [open, goal, reset]);

  const onSubmit = async (data: FormData) => {
    setServerError(null);
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...data });
      }
      onClose();
    } catch (err) {
      // The modal stays open so the user can correct the input.
      setServerError(serverErrorMessage(err));
    }
  };

  const errorMessage = errors.targetCount?.message ?? errors.period?.message ?? serverError;

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? "Edit goal" : "Set goal"}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
          {habit.name}
        </p>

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

        {errorMessage && (
          <p data-testid="goal-error" className="text-xs text-red-500">
            {errorMessage}
          </p>
        )}

        <div className="flex gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            data-testid="goal-cancel"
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
