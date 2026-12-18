import type { GoalPeriod } from "../types";

// Validation messages from SPEC-001 section 3.
export const ENTER_WHOLE_NUMBER = "Enter a whole number";
export const WEEKLY_RANGE_MESSAGE = "Weekly goal must be between 1 and 7";
export const MONTHLY_RANGE_MESSAGE = "Monthly goal must be between 1 and 31";

export function targetMax(period: GoalPeriod): number {
  return period === "WEEKLY" ? 7 : 31;
}

export function rangeMessage(period: GoalPeriod): string {
  return period === "WEEKLY" ? WEEKLY_RANGE_MESSAGE : MONTHLY_RANGE_MESSAGE;
}

/**
 * Validates raw target input (string from the number input or a number).
 * Returns null when valid, otherwise the section-3 error message.
 */
export function validateTarget(period: GoalPeriod, raw: string | number): string | null {
  let value: number;
  if (typeof raw === "number") {
    value = raw;
  } else {
    const trimmed = raw.trim();
    if (trimmed === "" || !/^-?\d+$/.test(trimmed)) return ENTER_WHOLE_NUMBER;
    value = Number(trimmed);
  }
  if (!Number.isInteger(value)) return ENTER_WHOLE_NUMBER;
  if (value < 1 || value > targetMax(period)) return rangeMessage(period);
  return null;
}

export function goalText(goal: { period: GoalPeriod; targetCount: number } | undefined): string {
  if (!goal) return "No goal";
  const unit = goal.period === "WEEKLY" ? "week" : "month";
  return `${goal.targetCount} ${goal.targetCount === 1 ? "time" : "times"} per ${unit}`;
}
