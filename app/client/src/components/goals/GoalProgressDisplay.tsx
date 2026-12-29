import { cn } from "../../utils/cn";
import type { GoalProgress, Habit } from "../../types";

interface GoalProgressDisplayProps {
  habit: Habit;
  progress: GoalProgress;
}

export function GoalProgressDisplay({ habit, progress }: GoalProgressDisplayProps) {
  const { completedCount, targetCount, period, periodStart, periodEnd, percentage, achieved, streakCount } = progress;
  const unit = period === "WEEKLY" ? "week" : "month";

  return (
    <div className="mt-3 flex flex-col gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p data-testid={`goal-progress-${habit.id}`} className="text-zinc-700 dark:text-zinc-300">
          {`${completedCount} of ${targetCount} completed this ${unit}`}
        </p>
        {achieved && (
          <p data-testid={`goal-achieved-${habit.id}`} className="font-medium text-green-700 dark:text-green-400">
            Goal reached
          </p>
        )}
      </div>
      <div
        role="progressbar"
        aria-label={`Progress for ${habit.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        data-testid={`goal-progress-bar-${habit.id}`}
        className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
      >
        <div
          className={cn("h-full rounded-full", achieved ? "bg-green-500" : "bg-zinc-700 dark:bg-zinc-300")}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p data-testid={`goal-progress-period-${habit.id}`}>{`${periodStart} – ${periodEnd}`}</p>
        <p data-testid={`goal-streak-${habit.id}`}>{`Streak: ${streakCount} ${unit}${streakCount === 1 ? "" : "s"}`}</p>
      </div>
    </div>
  );
}
