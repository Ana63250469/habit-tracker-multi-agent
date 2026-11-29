import { prisma } from "../lib/prisma";

export const GOAL_PERIODS = ["WEEKLY", "MONTHLY"] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];

/** Highest allowed targetCount per period (SPEC-001 section 3). */
export const PERIOD_MAX: Record<GoalPeriod, number> = { WEEKLY: 7, MONTHLY: 31 };

/** Error with an HTTP status and an API error code, mapped to a response by the controller. */
export class GoalError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "GoalError";
  }
}

/**
 * Validates the resulting goal. The messages are the ones the UI shows,
 * so client and server stay in sync (SPEC-001 section 3).
 */
export function validateGoal(period: GoalPeriod, targetCount: number): void {
  if (!Number.isInteger(targetCount)) {
    throw new GoalError(400, "VALIDATION_ERROR", "Enter a whole number");
  }
  if (targetCount < 1 || targetCount > PERIOD_MAX[period]) {
    throw new GoalError(
      400,
      "VALIDATION_ERROR",
      period === "WEEKLY" ? "Weekly goal must be between 1 and 7" : "Monthly goal must be between 1 and 31"
    );
  }
}

/** All goals, including goals of archived habits. */
export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  validateGoal(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw new GoalError(404, "HABIT_NOT_FOUND", "Habit not found");

  const existing = await prisma.goal.findUnique({ where: { habitId: data.habitId } });
  if (existing) throw new GoalError(409, "GOAL_EXISTS", "This habit already has a goal");

  return prisma.goal.create({ data });
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const existing = await prisma.goal.findUnique({ where: { id } });
  if (!existing) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");

  // Validation applies to the resulting goal, not only to the submitted fields.
  const period = data.period ?? (existing.period as GoalPeriod);
  const targetCount = data.targetCount ?? existing.targetCount;
  validateGoal(period, targetCount);

  return prisma.goal.update({ where: { id }, data: { period, targetCount } });
}

export async function deleteGoal(id: string) {
  const existing = await prisma.goal.findUnique({ where: { id } });
  if (!existing) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");

  await prisma.goal.delete({ where: { id } });
}
