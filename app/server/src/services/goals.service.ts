import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

/** Largest allowed target per period (SPEC-001 section 3). */
export const MAX_TARGET: Record<GoalPeriod, number> = { WEEKLY: 7, MONTHLY: 31 };

/** An error that maps directly onto an HTTP status and an error code of the API contract. */
export class GoalServiceError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "GoalServiceError";
  }
}

/**
 * Checks the target against the period of the resulting goal and returns the error message,
 * or null when the combination is valid. On PUT the period and the target may come from
 * different sources (request body or stored goal), so this always runs on the merged values.
 */
export function targetError(period: GoalPeriod, targetCount: number): string | null {
  if (!Number.isInteger(targetCount)) return "Enter a whole number";
  const max = MAX_TARGET[period];
  if (targetCount < 1 || targetCount > max) {
    return period === "WEEKLY" ? `Weekly goal must be between 1 and ${max}` : `Monthly goal must be between 1 and ${max}`;
  }
  return null;
}

function assertValidTarget(period: GoalPeriod, targetCount: number): void {
  const message = targetError(period, targetCount);
  if (message) throw new GoalServiceError(400, "VALIDATION_ERROR", message);
}

/** All goals, including goals of archived habits. */
export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  assertValidTarget(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw new GoalServiceError(404, "HABIT_NOT_FOUND", "Habit not found");

  const existing = await prisma.goal.findUnique({ where: { habitId: data.habitId } });
  if (existing) throw new GoalServiceError(409, "GOAL_EXISTS", "This habit already has a goal");

  return prisma.goal.create({ data });
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalServiceError(404, "GOAL_NOT_FOUND", "Goal not found");

  const period = data.period ?? (goal.period as GoalPeriod);
  const targetCount = data.targetCount ?? goal.targetCount;
  assertValidTarget(period, targetCount);

  return prisma.goal.update({ where: { id }, data: { period, targetCount } });
}

export async function deleteGoal(id: string) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalServiceError(404, "GOAL_NOT_FOUND", "Goal not found");

  await prisma.goal.delete({ where: { id } });
}
