import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { HabitDot } from "../components/habits/HabitDot";
import { GoalForm } from "../components/goals/GoalForm";
import { useHabits } from "../hooks/useHabits";
import { useGoals, useDeleteGoal } from "../hooks/useGoals";
import type { Goal, Habit } from "../types";

function goalText(goal?: Goal): string {
  if (!goal) return "No goal";
  const times = goal.targetCount === 1 ? "time" : "times";
  const period = goal.period === "WEEKLY" ? "week" : "month";
  return `${goal.targetCount} ${times} per ${period}`;
}

export function GoalsPage() {
  const habitsQuery = useHabits();
  const goalsQuery = useGoals();
  const deleteGoal = useDeleteGoal();

  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<{ habit: Habit; goal?: Goal } | undefined>();

  const habits = habitsQuery.data;
  const goals = goalsQuery.data;

  const openForm = (habit: Habit, goal?: Goal) => {
    setSelected({ habit, goal });
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setSelected(undefined);
  };

  const handleRemove = (habit: Habit, goal: Goal) => {
    if (window.confirm(`Remove goal for "${habit.name}"?`)) {
      deleteGoal.mutate(goal.id);
    }
  };

  const renderContent = () => {
    if (!habits || !goals) {
      if (habitsQuery.isError || goalsQuery.isError) {
        return <p className="text-center py-12 text-sm text-red-500">Could not load goals.</p>;
      }
      return <Spinner className="w-6 h-6 mx-auto my-12" />;
    }

    if (habits.length === 0) {
      return (
        <div className="text-center py-12 text-zinc-400">
          <p className="mb-4">No habits yet.</p>
          <Link to="/habits" className="text-sm underline hover:text-zinc-600 dark:hover:text-zinc-200">
            Go to Habits
          </Link>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-2">
        {habits.map((habit) => {
          const goal = goals.find((g) => g.habitId === habit.id);
          return (
            <div
              key={habit.id}
              data-testid={`goal-row-${habit.id}`}
              className="flex items-center gap-3 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-3"
            >
              <HabitDot habit={habit} />

              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
                  {habit.name}
                </p>
                <p data-testid={`goal-text-${habit.id}`} className="text-xs text-zinc-500 dark:text-zinc-400">
                  {goalText(goal)}
                </p>
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => openForm(habit, goal)}
                data-testid={`goal-edit-${habit.id}`}
              >
                {goal ? "Edit" : "Set goal"}
              </Button>
              {goal && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemove(habit, goal)}
                  className="text-red-400 hover:text-red-600"
                  data-testid={`goal-remove-${habit.id}`}
                >
                  Remove
                </Button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Goals</h1>
      </div>

      {renderContent()}

      <GoalForm open={formOpen} onClose={closeForm} habit={selected?.habit} goal={selected?.goal} />
    </div>
  );
}
