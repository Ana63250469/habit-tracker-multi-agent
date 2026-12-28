import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { Goal, Habit } from "../../types";

// The target stays a string in the form, so an empty input is not read as 0.
const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    target: z.string(),
  })
  .superRefine(({ period, target }, ctx) => {
    const addError = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["target"], message });

    const value = Number(target);
    if (target.trim() === "" || !Number.isInteger(value)) {
      addError("Enter a whole number");
    } else if (period === "WEEKLY" && (value < 1 || value > 7)) {
      addError("Weekly goal must be between 1 and 7");
    } else if (period === "MONTHLY" && (value < 1 || value > 31)) {
      addError("Monthly goal must be between 1 and 31");
    }
  });

type FormData = z.infer<typeof schema>;

interface GoalFormProps {
  habit: Habit;
  goal?: Goal;
  onClose: () => void;
}

/** Mounted only while the modal is open, so the default values always match the current goal. */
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
    defaultValues: { period: goal?.period ?? "WEEKLY", target: String(goal?.targetCount ?? 1) },
  });

  const onSubmit = async ({ period, target }: FormData) => {
    const data = { period, targetCount: Number(target) };
    try {
      if (goal) {
        await updateGoal.mutateAsync({ id: goal.id, data });
      } else {
        await createGoal.mutateAsync({ habitId: habit.id, ...data });
      }
      onClose();
    } catch {
      setError("root", { message: "Could not save the goal" });
    }
  };

  const error = errors.target?.message ?? errors.root?.message;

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
          aria-invalid={!!errors.target}
          aria-describedby={error ? "goal-error" : undefined}
          className={errors.target && "border-red-500 dark:border-red-500"}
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
