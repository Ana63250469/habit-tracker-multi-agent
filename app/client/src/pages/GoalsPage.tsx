import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { Input } from "../components/ui/Input";
import { GoalForm } from "../components/goals/GoalForm";
import { GoalProgressDisplay } from "../components/goals/GoalProgressDisplay";
import { HabitDot } from "../components/habits/HabitDot";
import { useHabits } from "../hooks/useHabits";
import { useGoals, useGoalProgress, useDeleteGoal } from "../hooks/useGoals";
import { MAX_PROGRESS_DATE, MIN_PROGRESS_DATE, isValidProgressDate, toISODate } from "../utils/dates";
import type { Goal, Habit } from "../types";

function goalText(goal?: Goal): string {
  if (!goal) return "No goal";
  const times = goal.targetCount === 1 ? "time" : "times";
  const period = goal.period === "WEEKLY" ? "week" : "month";
  return `${goal.targetCount} ${times} per ${period}`;
}

export function GoalsPage() {
  const { data: habits, isError: habitsError } = useHabits();
  const { data: goals, isError: goalsError } = useGoals();
  const deleteGoal = useDeleteGoal();

  const [editing, setEditing] = useState<{ habit: Habit; goal?: Goal } | null>(null);

  const [progressDate, setProgressDate] = useState(() => toISODate(new Date()));
  const isDateValid = isValidProgressDate(progressDate);
  const progress = useGoalProgress(progressDate);
  // Cached values stay in `data` during a refetch or after an error, so hide them explicitly
  const progressItems = isDateValid && !progress.isFetching && !progress.isError ? progress.data : undefined;

  const handleRemove = (habit: Habit, goal: Goal) => {
    if (window.confirm(`Remove goal for "${habit.name}"?`)) {
      deleteGoal.mutate(goal.id);
    }
  };

  const renderProgressStatus = () => {
    if (!isDateValid) {
      return (
        <p
          id="goal-progress-date-error"
          data-testid="goal-progress-date-error"
          role="alert"
          className="text-xs text-red-500"
        >
          Enter a valid date in YYYY-MM-DD format
        </p>
      );
    }
    if (progress.isFetching) {
      return (
        <p data-testid="goal-progress-loading" role="status" className="text-xs text-zinc-500 dark:text-zinc-400">
          Loading progress...
        </p>
      );
    }
    if (progress.isError) {
      return (
        <>
          <p data-testid="goal-progress-error" role="alert" className="text-xs text-red-500">
            Could not load progress.
          </p>
          <Button variant="secondary" size="sm" data-testid="goal-progress-retry" onClick={() => progress.refetch()}>
            Retry
          </Button>
        </>
      );
    }
    return null;
  };

  const renderContent = () => {
    // Wait for both lists, so a habit with a goal never shows "No goal" while loading
    if (!habits || !goals) {
      return habitsError || goalsError ? (
        <p className="text-center py-12 text-sm text-red-500">Could not load goals.</p>
      ) : (
        <Spinner className="w-6 h-6 mx-auto my-12" />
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
        <div className="max-w-xs">
          <Input
            label="Progress date"
            id="goal-progress-date"
            type="date"
            min={MIN_PROGRESS_DATE}
            max={MAX_PROGRESS_DATE}
            data-testid="goal-progress-date"
            aria-invalid={!isDateValid}
            aria-describedby={isDateValid ? undefined : "goal-progress-date-error"}
            value={progressDate}
            onChange={(e) => setProgressDate(e.target.value)}
            className="dark:[color-scheme:dark]"
          />
        </div>
        {/* The minimum height keeps the list from jumping when the status appears and disappears */}
        <div className="min-h-8 flex items-center gap-2">{renderProgressStatus()}</div>

        {habits.map((habit) => {
          const goal = goals.find((g) => g.habitId === habit.id);
          const goalProgress = goal && progressItems?.find((p) => p.goalId === goal.id);
          return (
            <div
              key={habit.id}
              data-testid={`goal-row-${habit.id}`}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-3"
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
                data-testid={`goal-edit-${habit.id}`}
                onClick={() => setEditing({ habit, goal })}
              >
                {goal ? "Edit" : "Set goal"}
              </Button>
              {goal && (
                <Button
                  variant="ghost"
                  size="sm"
                  data-testid={`goal-remove-${habit.id}`}
                  onClick={() => handleRemove(habit, goal)}
                  className="text-red-400 hover:text-red-600"
                >
                  Remove
                </Button>
              )}
              {goalProgress && <GoalProgressDisplay habit={habit} progress={goalProgress} />}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-6">Goals</h1>

      {deleteGoal.isError && (
        <p role="alert" className="mb-4 text-sm text-red-500">
          Could not remove the goal. Please try again.
        </p>
      )}

      {renderContent()}

      <GoalForm open={!!editing} onClose={() => setEditing(null)} habit={editing?.habit} goal={editing?.goal} />
    </div>
  );
}
