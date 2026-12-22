import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { useCreateGoal, useUpdateGoal } from "../../hooks/useGoals";
import type { Goal, Habit } from "../../types";

// The target stays a string in the form, so an empty input is not mistaken for 0.
const schema = z
  .object({
    period: z.enum(["WEEKLY", "MONTHLY"]),
    targetCount: z.string(),
  })
  .superRefine(({ period, targetCount }, ctx) => {
    const target = Number(targetCount);
    const fail = (message: string) => ctx.addIssue({ code: "custom", path: ["targetCount"], message });

    if (targetCount.trim() === "" || !Number.isInteger(target)) {
      fail("Enter a whole number");
    } else if (period === "WEEKLY" && (target < 1 || target > 7)) {
      fail("Weekly goal must be between 1 and 7");
    } else if (period === "MONTHLY" && (target < 1 || target > 31)) {
      fail("Monthly goal must be between 1 and 31");
    }
  });

type FormData = z.infer<typeof schema>;

interface GoalFormProps {
  onClose: () => void;
  habit: Habit;
  goal?: Goal;
}

/** Mount this only while the modal is open: the initial values are read once, on mount. */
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

  const onSubmit = async (values: FormData) => {
    const data = { period: values.period, targetCount: Number(values.targetCount) };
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

  const error = errors.targetCount?.message ?? errors.root?.message;

  return (
    <Modal open onClose={onClose} title={`Goal: ${habit.name}`}>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="goal-period" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Period
          </label>
          <select
            id="goal-period"
            data-testid="goal-period"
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
          data-testid="goal-target"
          type="number"
          aria-invalid={!!errors.targetCount}
          aria-describedby={error ? "goal-error" : undefined}
          {...register("targetCount")}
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
