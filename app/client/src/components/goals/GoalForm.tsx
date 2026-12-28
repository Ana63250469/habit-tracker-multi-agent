import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { Goal, Habit } from "../../types";

const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    targetCount: z.number({ invalid_type_error: "Enter a whole number" }).int("Enter a whole number"),
  })
  .superRefine(({ period, targetCount }, ctx) => {
    const max = period === "WEEKLY" ? 7 : 31;
    if (targetCount < 1 || targetCount > max) {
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
  habit: Habit;
  goal?: Goal;
  onClose: () => void;
}

/** Mount this component to open the modal; the fields are initialised from `goal` on mount. */
export function GoalForm({ habit, goal, onClose }: GoalFormProps) {
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { period: goal?.period ?? "WEEKLY", targetCount: goal?.targetCount ?? 1 },
  });

  const onSubmit = async (data: FormData) => {
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...data });
      }
      onClose();
    } catch {
      setError("root", { message: "Could not save the goal. Please try again." });
    }
  };

  const errorMessage = errors.targetCount?.message ?? errors.root?.message;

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
            // The allowed range depends on the period, so re-check the target when it changes
            {...register("period", { deps: ["targetCount"] })}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-500"
          >
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <Input
            label="Target"
            id="goal-target"
            data-testid="goal-target"
            type="number"
            aria-invalid={!!errors.targetCount}
            aria-describedby={errorMessage ? "goal-error" : undefined}
            className={errors.targetCount && "border-red-500 dark:border-red-500"}
            {...register("targetCount", { valueAsNumber: true })}
          />
          {errorMessage && (
            <p id="goal-error" data-testid="goal-error" role="alert" className="text-xs text-red-500">
              {errorMessage}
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
