import { isAxiosError } from "axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { ApiError, Goal, Habit } from "../../types";

// The target stays a string in the form, so an empty input is not confused with 0
const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    targetCount: z.string(),
  })
  .superRefine(({ period, targetCount }, ctx) => {
    const target = Number(targetCount);
    let message: string | undefined;
    if (targetCount.trim() === "" || !Number.isInteger(target)) {
      message = "Enter a whole number";
    } else if (period === "WEEKLY" && target < 1) {
      message = "Weekly goal must be at least 1";
    } else if (period === "MONTHLY" && (target < 1 || target > 31)) {
      message = "Monthly goal must be between 1 and 31";
    }
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["targetCount"], message });
  });

type FormData = z.infer<typeof schema>;

interface GoalFormProps {
  habit: Habit;
  goal?: Goal;
  onClose: () => void;
}

/** Mount this only while the modal is open: the fields are initialised from `goal` on mount. */
export function GoalForm({ habit, goal, onClose }: GoalFormProps) {
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();

  const {
    register,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { period: goal?.period ?? "WEEKLY", targetCount: String(goal?.targetCount ?? 1) },
  });

  const onSubmit = async (form: FormData) => {
    const data = { period: form.period, targetCount: Number(form.targetCount) };
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...data });
      }
      onClose();
    } catch (err) {
      const message = isAxiosError<ApiError>(err) ? err.response?.data?.error?.message : undefined;
      setError("targetCount", { message: message ?? "Could not save the goal" });
    }
  };

  const error = errors.targetCount?.message;

  return (
    <Modal open onClose={onClose} title={`${goal ? "Edit goal" : "Set goal"}: ${habit.name}`}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
            {...register("period", {
              // The target's limits depend on the period, so refresh a visible error
              onChange: () => {
                if (isSubmitted) void trigger("targetCount");
              },
            })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500"
          >
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <Input
            id="goal-target"
            data-testid="goal-target"
            label="Target"
            type="number"
            min={1}
            aria-invalid={!!error}
            aria-describedby={error ? "goal-error" : undefined}
            className={error && "border-red-500 dark:border-red-500"}
            {...register("targetCount")}
          />
          {error && (
            <p id="goal-error" data-testid="goal-error" role="alert" className="text-xs text-red-500">
              {error}
            </p>
          )}
        </div>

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
