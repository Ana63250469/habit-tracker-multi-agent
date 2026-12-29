import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Spinner } from "../components/ui/Spinner";
import { HabitDot } from "../components/habits/HabitDot";
import { Input } from "../components/ui/Input";
import { GoalForm } from "../components/goals/GoalForm";
import { GoalProgressDisplay } from "../components/goals/GoalProgressDisplay";
import { useHabits } from "../hooks/useHabits";
import { useGoals, useDeleteGoal } from "../hooks/useGoals";
import { useGoalProgress } from "../hooks/useGoalProgress";
import { cn } from "../utils/cn";
import { MAX_PROGRESS_DATE, isValidProgressDate, toISODate } from "../utils/dates";
import type { Goal, Habit } from "../types";

function formatGoal(goal?: Goal): string {
  if (!goal) return "No goal";
  const times = goal.targetCount === 1 ? "time" : "times";
  const period = goal.period === "WEEKLY" ? "week" : "month";
  return `${goal.targetCount} ${times} per ${period}`;
}

export function GoalsPage() {
  const { data: habits, isError: habitsFailed } = useHabits();
  const { data: goals, isError: goalsFailed } = useGoals();
  const deleteGoal = useDeleteGoal();

  const [editing, setEditing] = useState<{ habit: Habit; goal?: Goal } | null>(null);

  const [progressDate, setProgressDate] = useState(() => toISODate(new Date()));
  const dateValid = isValidProgressDate(progressDate);
  const progress = useGoalProgress(progressDate, dateValid);
  const progressFailed = dateValid && !progress.isFetching && progress.isError;
  // Never show earlier values while they are being refreshed or after a failed refresh
  const visibleProgress = dateValid && !progress.isFetching && !progress.isError ? progress.data : undefined;

  const handleRemove = (habit: Habit, goal: Goal) => {
    if (window.confirm(`Remove goal for "${habit.name}"?`)) {
      deleteGoal.mutate(goal.id);
    }
  };

  const renderProgressControls = () => (
    <div className="mb-4 flex flex-col gap-2 text-sm">
      <div className="w-44">
        <Input
          label="Progress date"
          id="goal-progress-date"
          data-testid="goal-progress-date"
          type="date"
          max={MAX_PROGRESS_DATE}
          value={progressDate}
          onChange={(e) => setProgressDate(e.target.value)}
          aria-invalid={!dateValid}
          aria-describedby={dateValid ? undefined : "goal-progress-date-error"}
          className={cn("dark:[color-scheme:dark]", !dateValid && "border-red-500 dark:border-red-500")}
        />
      </div>
      {!dateValid && (
        <p
          id="goal-progress-date-error"
          data-testid="goal-progress-date-error"
          role="alert"
          className="text-xs text-red-500"
        >
          Enter a valid date in YYYY-MM-DD format
        </p>
      )}
      {dateValid && progress.isFetching && (
        <p data-testid="goal-progress-loading" role="status" className="text-zinc-500 dark:text-zinc-400">
          Loading progress...
        </p>
      )}
      {progressFailed && (
        <div className="flex items-center gap-2">
          <p data-testid="goal-progress-error" role="alert" className="text-red-500">
            Could not load progress.
          </p>
          <Button variant="secondary" size="sm" data-testid="goal-progress-retry" onClick={() => progress.refetch()}>
            Retry
          </Button>
        </div>
      )}
    </div>
  );

  const renderContent = () => {
    if (!habits || !goals) {
      if (habitsFailed || goalsFailed) {
        return <p className="text-center py-12 text-sm text-red-500">Could not load goals.</p>;
      }
      return <Spinner className="w-6 h-6 mx-auto my-12" />;
    }

    if (habits.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-zinc-400 mb-4">No habits yet.</p>
          <Link to="/habits" className="text-sm text-zinc-600 dark:text-zinc-400 underline underline-offset-2">
            Create your first habit →
          </Link>
        </div>
      );
    }

    return (
      <>
        {renderProgressControls()}
        <div className="flex flex-col gap-2">
          {habits.map((habit) => {
            const goal = goals.find((g) => g.habitId === habit.id);
            const habitProgress = goal && visibleProgress?.find((p) => p.goalId === goal.id);
            return (
              <div
                key={habit.id}
                data-testid={`goal-row-${habit.id}`}
                className="bg-white dark:bg-zinc-900 rounded-md border border-zinc-200 dark:border-zinc-800 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <HabitDot habit={habit} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {habit.emoji && <span className="mr-1">{habit.emoji}</span>}
                      {habit.name}
                    </p>
                    <p data-testid={`goal-text-${habit.id}`} className="text-xs text-zinc-500 dark:text-zinc-400">
                      {formatGoal(goal)}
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
                </div>
                {habitProgress && <GoalProgressDisplay habit={habit} progress={habitProgress} />}
              </div>
            );
          })}
        </div>
      </>
    );
  };

  return (
    <div>
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 mb-6">Goals</h1>
      {renderContent()}
      {editing && <GoalForm habit={editing.habit} goal={editing.goal} onClose={() => setEditing(null)} />}
    </div>
  );
}
