import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { Goal, Habit } from "../../types";

// targetCount stays a string in the form, so an empty input is not read as 0
const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    targetCount: z.string(),
  })
  .superRefine(({ period, targetCount }, ctx) => {
    const target = Number(targetCount);
    if (targetCount.trim() === "" || !Number.isInteger(target)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetCount"], message: "Enter a whole number" });
      return;
    }
    const max = period === "WEEKLY" ? 7 : 31;
    if (target < 1 || target > max) {
      const label = period === "WEEKLY" ? "Weekly" : "Monthly";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetCount"],
        message: `${label} goal must be between 1 and ${max}`,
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

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { period: "WEEKLY", targetCount: "1" },
  });

  useEffect(() => {
    if (open) {
      reset({
        period: goal?.period ?? "WEEKLY",
        targetCount: String(goal?.targetCount ?? 1),
      });
    }
  }, [open, goal, reset]);

  const onSubmit = async (data: FormData) => {
    const values = { period: data.period, targetCount: Number(data.targetCount) };
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data: values });
      } else {
        await createGoal.mutateAsync({ habitId: habit!.id, ...values });
      }
      onClose();
    } catch {
      setError("root", { message: "Could not save the goal. Please try again." });
    }
  };

  const errorMessage = errors.targetCount?.message ?? errors.root?.message;

  return (
    <Modal open={open} onClose={onClose} title={`${goal ? "Edit goal" : "Set goal"}: ${habit?.name}`}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
            // Re-check the target when the period changes, because its range depends on the period
            {...register("period", { deps: ["targetCount"] })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500"
          >
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>

        <Input
          label="Target"
          id="goal-target"
          type="number"
          data-testid="goal-target"
          aria-invalid={!!errors.targetCount}
          aria-describedby={errorMessage ? "goal-error" : undefined}
          {...register("targetCount")}
        />

        {errorMessage && (
          <p id="goal-error" data-testid="goal-error" role="alert" className="text-xs text-red-500">
            {errorMessage}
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
