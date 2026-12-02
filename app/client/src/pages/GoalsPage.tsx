import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { GoalForm } from "../components/goals/GoalForm";
import { useHabits } from "../hooks/useHabits";
import { useGoals, useDeleteGoal } from "../hooks/useGoals";
import { formatGoal } from "../utils/goals";
import type { Goal, Habit } from "../types";

export function GoalsPage() {
  const { data: habits = [], isLoading: habitsLoading } = useHabits();
  const { data: goals = [], isLoading: goalsLoading } = useGoals();
  const deleteGoal = useDeleteGoal();

  const [formTarget, setFormTarget] = useState<{ habit: Habit; goal?: Goal } | null>(null);

  const goalByHabitId = new Map(goals.map((goal) => [goal.habitId, goal]));

  const handleRemove = async (habit: Habit, goal: Goal) => {
    if (window.confirm(`Remove goal for "${habit.name}"?`)) {
      await deleteGoal.mutateAsync(goal.id);
    }
  };

  if (habitsLoading || goalsLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner className="w-6 h-6" />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Goals</h1>
      </div>

      {habits.length === 0 ? (
        <div className="text-center py-12 text-zinc-400">
          <p className="mb-4">No habits yet.</p>
          <Link to="/habits" className="text-sm underline hover:text-zinc-600 dark:hover:text-zinc-200">
            Go to Habits
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {habits.map((habit) => {
            const goal = goalByHabitId.get(habit.id);
            return (
              <div
                key={habit.id}
                data-testid={`goal-row-${habit.id}`}
                className="flex items-center gap-3 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-3"
              >
                {/* Color dot */}
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: habit.color }} />

                {/* Name */}
                <span className="flex-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
                  {habit.name}
                </span>

                {/* Goal text */}
                <span
                  data-testid={`goal-text-${habit.id}`}
                  className="text-sm text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  {formatGoal(goal)}
                </span>

                {/* Actions */}
                {goal ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-testid={`goal-edit-${habit.id}`}
                      onClick={() => setFormTarget({ habit, goal })}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-testid={`goal-remove-${habit.id}`}
                      className="text-red-400 hover:text-red-600"
                      onClick={() => handleRemove(habit, goal)}
                    >
                      Remove
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    data-testid={`goal-edit-${habit.id}`}
                    onClick={() => setFormTarget({ habit })}
                  >
                    Set goal
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {formTarget && (
        <GoalForm
          open
          onClose={() => setFormTarget(null)}
          habit={formTarget.habit}
          goal={formTarget.goal}
        />
      )}
    </div>
  );
}
