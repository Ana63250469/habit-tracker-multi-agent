import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { isAxiosError } from "axios";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { ApiError, Goal, Habit } from "../../types";

// The target stays a string in the form, so an empty field is not read as 0
const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    target: z.string(),
  })
  .superRefine(({ period, target }, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target"], message });
    const value = Number(target);

    if (target.trim() === "" || !Number.isInteger(value)) {
      fail("Enter a whole number");
    } else if (period === "WEEKLY" && value < 1) {
      fail("Weekly goal must be at least 1");
    } else if (period === "MONTHLY" && (value < 1 || value > 31)) {
      fail("Monthly goal must be between 1 and 31");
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

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { period: "WEEKLY", target: "1" },
  });

  useEffect(() => {
    if (open) {
      reset({
        period: goal?.period ?? "WEEKLY",
        target: String(goal?.targetCount ?? 1),
      });
    }
  }, [open, goal, reset]);

  const onSubmit = async ({ period, target }: FormData) => {
    if (!habit) return;
    const data = { period, targetCount: Number(target) };
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...data });
      }
      onClose();
    } catch (err) {
      const apiMessage = isAxiosError<ApiError>(err) ? err.response?.data?.error?.message : undefined;
      setError("root", { message: apiMessage ?? "Could not save the goal" });
    }
  };

  const error = errors.target?.message ?? errors.root?.message;

  return (
    <Modal open={open} onClose={onClose} title={`${goal ? "Edit goal" : "Set goal"}: ${habit?.name ?? ""}`}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
            {...register("period", { deps: ["target"] })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500"
          >
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>

        <Input
          id="goal-target"
          data-testid="goal-target"
          label="Target"
          type="number"
          min={1}
          step={1}
          aria-invalid={!!errors.target}
          aria-describedby={error ? "goal-error" : undefined}
          {...register("target")}
        />

        {error && (
          <p id="goal-error" data-testid="goal-error" role="alert" className="text-xs text-red-500">
            {error}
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
