import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import axios from "axios";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import { validateTarget } from "../../utils/goalValidation";
import type { Goal, GoalPeriod, Habit } from "../../types";

interface GoalFormData {
  period: GoalPeriod;
  target: string;
}

interface GoalFormProps {
  open: boolean;
  onClose: () => void;
  habit: Habit;
  goal?: Goal;
}

function apiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const message = err.response?.data?.error?.message;
    if (typeof message === "string" && message) return message;
  }
  return "Something went wrong. Please try again.";
}

export function GoalForm({ open, onClose, habit, goal }: GoalFormProps) {
  const isEdit = !!goal;
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<GoalFormData>({
    defaultValues: { period: "WEEKLY", target: "1" },
  });

  useEffect(() => {
    if (open) {
      reset({
        period: goal?.period ?? "WEEKLY",
        target: String(goal?.targetCount ?? 1),
      });
      setFormError(null);
    }
  }, [open, goal, reset]);

  const onSubmit = async (data: GoalFormData) => {
    setFormError(null);
    clearErrors("target");

    const period = data.period;
    const targetError = validateTarget(period, data.target);
    if (targetError) {
      setError("target", { message: targetError });
      return;
    }

    const targetCount = Number(String(data.target).trim());

    try {
      if (isEdit && goal) {
        await updateGoal.mutateAsync({ id: goal.id, data: { period, targetCount } });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, period, targetCount });
      }
      onClose();
    } catch (err) {
      // Keep the modal open and save nothing on failure.
      setFormError(apiErrorMessage(err));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? "Edit goal" : "Set goal"}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500"
            {...register("period")}
          >
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>

        <Input
          label="Target"
          type="number"
          step={1}
          data-testid="goal-target"
          {...register("target", { onChange: () => clearErrors("target") })}
        />

        {(errors.target?.message || formError) && (
          <p data-testid="goal-error" className="text-xs text-red-500">
            {errors.target?.message ?? formError}
          </p>
        )}

        <div className="flex gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} className="flex-1" data-testid="goal-cancel">
            Cancel
          </Button>
          <Button type="submit" className="flex-1" disabled={isSubmitting} data-testid="goal-save">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
