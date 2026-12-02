import type { Goal, GoalPeriod } from "../types";

/** Largest allowed target per period (SPEC-001 section 3). Mirrors the server rules. */
export const MAX_TARGET: Record<GoalPeriod, number> = { WEEKLY: 7, MONTHLY: 31 };

/** Error messages for invalid targets (SPEC-001 section 3). */
export const TARGET_RANGE_ERROR: Record<GoalPeriod, string> = {
  WEEKLY: "Weekly goal must be between 1 and 7",
  MONTHLY: "Monthly goal must be between 1 and 31",
};

export const WHOLE_NUMBER_ERROR = "Enter a whole number";

/** `No goal`, `1 time per week` or `{n} times per month`. */
export function formatGoal(goal?: Goal): string {
  if (!goal) return "No goal";
  const unit = goal.targetCount === 1 ? "time" : "times";
  const period = goal.period === "WEEKLY" ? "week" : "month";
  return `${goal.targetCount} ${unit} per ${period}`;
}
