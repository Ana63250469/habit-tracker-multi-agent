import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { isAxiosError } from "axios";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { ApiError, Goal, Habit } from "../../types";

const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    // Kept as the raw input text so an empty field is not read as 0
    targetCount: z.string(),
  })
  .superRefine(({ period, targetCount }, ctx) => {
    const target = Number(targetCount);
    let message: string | undefined;
    if (targetCount.trim() === "" || !Number.isInteger(target)) message = "Enter a whole number";
    else if (period === "WEEKLY" && (target < 1 || target > 7)) message = "Weekly goal must be between 1 and 7";
    else if (period === "MONTHLY" && (target < 1 || target > 31)) message = "Monthly goal must be between 1 and 31";

    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetCount"], message });
  });

type FormData = z.infer<typeof schema>;

interface GoalFormProps {
  onClose: () => void;
  habit: Habit;
  goal?: Goal;
}

/** Mount only while open: the current goal is read once, as the initial form values. */
export function GoalForm({ onClose, habit, goal }: GoalFormProps) {
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { period: goal?.period ?? "WEEKLY", targetCount: String(goal?.targetCount ?? 1) },
  });

  const onSubmit = async (data: FormData) => {
    const values = { period: data.period, targetCount: Number(data.targetCount) };
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data: values });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...values });
      }
      onClose();
    } catch (err) {
      const message = isAxiosError<ApiError>(err) ? err.response?.data?.error?.message : undefined;
      setError("root", { message: message ?? "Could not save the goal" });
    }
  };

  const errorMessage = errors.targetCount?.message ?? errors.root?.message;

  return (
    <Modal open onClose={onClose} title={`${goal ? "Edit goal" : "Set goal"}: ${habit.name}`}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
            // The allowed target depends on the period, so re-check it when the period changes
            {...register("period", { deps: ["targetCount"] })}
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
          aria-invalid={!!errors.targetCount}
          aria-describedby={errorMessage ? "goal-error" : undefined}
          className={errors.targetCount && "border-red-500 dark:border-red-500"}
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
