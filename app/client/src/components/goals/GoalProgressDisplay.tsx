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
    <div data-testid={`goal-progress-${habit.id}`} className="basis-full min-w-0 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
        <p className="text-zinc-700 dark:text-zinc-300">
          {`${completedCount} of ${targetCount} completed this ${unit}`}
        </p>
        <p data-testid={`goal-progress-period-${habit.id}`} className="text-zinc-500 dark:text-zinc-400">
          {`${periodStart} – ${periodEnd}`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={`Progress for ${habit.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        data-testid={`goal-progress-bar-${habit.id}`}
        className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden"
      >
        <div
          className={cn("h-full rounded-full", achieved ? "bg-green-500" : "bg-zinc-600 dark:bg-zinc-400")}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p data-testid={`goal-streak-${habit.id}`} className="text-xs text-zinc-700 dark:text-zinc-300">
        {`Streak: ${streakCount} ${streakCount === 1 ? unit : `${unit}s`}`}
      </p>
      {achieved && (
        <p data-testid={`goal-achieved-${habit.id}`} className="text-xs font-medium text-green-700 dark:text-green-400">
          Goal reached
        </p>
      )}
    </div>
  );
}
