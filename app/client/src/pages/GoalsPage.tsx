import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { GoalForm } from "../components/goals/GoalForm";
import { useHabits } from "../hooks/useHabits";
import { useGoals, useDeleteGoal } from "../hooks/useGoals";
import type { Goal, Habit } from "../types";

function formatGoal(goal?: Goal): string {
  if (!goal) return "No goal";
  const times = goal.targetCount === 1 ? "time" : "times";
  const period = goal.period === "WEEKLY" ? "week" : "month";
  return `${goal.targetCount} ${times} per ${period}`;
}

function GoalRow({
  habit,
  goal,
  onEdit,
  onRemove,
}: {
  habit: Habit;
  goal?: Goal;
  onEdit: (habit: Habit, goal?: Goal) => void;
  onRemove: (habit: Habit, goal: Goal) => void;
}) {
  return (
    <div
      data-testid={`goal-row-${habit.id}`}
      className="flex items-center gap-3 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-3"
    >
      {/* Color dot */}
      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: habit.color }} />

      {/* Name and goal */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
          {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
          {habit.name}
        </p>
        <p data-testid={`goal-text-${habit.id}`} className="text-xs text-zinc-500 dark:text-zinc-400">
          {formatGoal(goal)}
        </p>
      </div>

      {/* Actions */}
      <Button variant="ghost" size="sm" onClick={() => onEdit(habit, goal)} data-testid={`goal-edit-${habit.id}`}>
        {goal ? "Edit" : "Set goal"}
      </Button>
      {goal && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onRemove(habit, goal)}
          className="text-red-400 hover:text-red-600"
          data-testid={`goal-remove-${habit.id}`}
        >
          Remove
        </Button>
      )}
    </div>
  );
}

export function GoalsPage() {
  const { data: habits, isError: habitsFailed } = useHabits();
  const { data: goals, isError: goalsFailed } = useGoals();
  const deleteGoal = useDeleteGoal();

  const [formTarget, setFormTarget] = useState<{ habit: Habit; goal?: Goal } | null>(null);

  const handleRemove = (habit: Habit, goal: Goal) => {
    if (window.confirm(`Remove goal for "${habit.name}"?`)) {
      deleteGoal.mutate(goal.id);
    }
  };

  const renderContent = () => {
    // Wait for both lists, so a habit with a goal never shows "No goal" while loading
    if (!habits || !goals) {
      return habitsFailed || goalsFailed ? (
        <p className="text-center py-12 text-zinc-400">Could not load goals.</p>
      ) : (
        <div className="flex justify-center py-12">
          <Spinner className="w-6 h-6" />
        </div>
      );
    }

    if (habits.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-zinc-400 mb-4">No habits yet.</p>
          <Link to="/habits" className="text-sm text-zinc-600 dark:text-zinc-400 underline underline-offset-2">
            Go to Habits
          </Link>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-2">
        {habits.map((habit) => (
          <GoalRow
            key={habit.id}
            habit={habit}
            goal={goals.find((g) => g.habitId === habit.id)}
            onEdit={(h, goal) => setFormTarget({ habit: h, goal })}
            onRemove={handleRemove}
          />
        ))}
      </div>
    );
  };

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Goals</h1>
      </div>

      {renderContent()}

      <GoalForm
        open={!!formTarget}
        onClose={() => setFormTarget(null)}
        habit={formTarget?.habit}
        goal={formTarget?.goal}
      />
    </div>
  );
}
