import type { Goal, GoalPeriod } from "../types";

/** Highest allowed target per period (SPEC-001 section 3). */
export const PERIOD_MAX: Record<GoalPeriod, number> = { WEEKLY: 7, MONTHLY: 31 };

export const RANGE_MESSAGE: Record<GoalPeriod, string> = {
  WEEKLY: "Weekly goal must be between 1 and 7",
  MONTHLY: "Monthly goal must be between 1 and 31",
};

export const WHOLE_NUMBER_MESSAGE = "Enter a whole number";

/** `No goal`, `1 time per week`, `3 times per week`, `12 times per month`. */
export function formatGoal(goal?: Goal): string {
  if (!goal) return "No goal";
  const times = goal.targetCount === 1 ? "1 time" : `${goal.targetCount} times`;
  return `${times} per ${goal.period === "WEEKLY" ? "week" : "month"}`;
}
