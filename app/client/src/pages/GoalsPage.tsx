import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { GoalForm } from "../components/goals/GoalForm";
import { useHabits } from "../hooks/useHabits";
import { useGoals, useDeleteGoal } from "../hooks/useGoals";
import { goalText } from "../utils/goalValidation";
import type { Goal, Habit } from "../types";

interface OpenModal {
  habit: Habit;
  goal?: Goal;
}

export function GoalsPage() {
  const { data: habits = [], isLoading } = useHabits(); // active habits, same order as Habits page
  const { data: goals = [] } = useGoals();
  const deleteGoal = useDeleteGoal();

  const [modal, setModal] = useState<OpenModal | null>(null);

  const goalByHabit = new Map(goals.map((g) => [g.habitId, g]));

  const handleRemove = async (habit: Habit, goal: Goal) => {
    if (window.confirm(`Remove goal for "${habit.name}"?`)) {
      await deleteGoal.mutateAsync(goal.id);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Goals</h1>
      </div>

      {!isLoading && habits.length === 0 ? (
        <div className="text-center py-12 text-zinc-400">
          <p className="mb-4">No habits yet.</p>
          <Link to="/habits" className="text-sm text-zinc-600 dark:text-zinc-300 underline hover:text-zinc-900 dark:hover:text-zinc-100">
            Add a habit
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {habits.map((habit) => {
            const goal = goalByHabit.get(habit.id);
            return (
              <div
                key={habit.id}
                data-testid={`goal-row-${habit.id}`}
                className="flex items-center gap-3 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-3"
              >
                {/* Color dot */}
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: habit.color }} />

                {/* Emoji + name */}
                <span className="flex-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
                  {habit.name}
                </span>

                {/* Goal text */}
                <span className="text-sm text-zinc-500 dark:text-zinc-400" data-testid={`goal-text-${habit.id}`}>
                  {goalText(goal)}
                </span>

                {/* Actions */}
                {goal ? (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-testid={`goal-edit-${habit.id}`}
                      onClick={() => setModal({ habit, goal })}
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
                    onClick={() => setModal({ habit })}
                  >
                    Set goal
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <GoalForm
          open={true}
          onClose={() => setModal(null)}
          habit={modal.habit}
          goal={modal.goal}
        />
      )}
    </div>
  );
}
