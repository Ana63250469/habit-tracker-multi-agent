import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

type GoalErrorCode = "VALIDATION_ERROR" | "HABIT_NOT_FOUND" | "GOAL_NOT_FOUND" | "GOAL_EXISTS";

export class GoalError extends Error {
  constructor(
    public readonly code: GoalErrorCode,
    message: string
  ) {
    super(message);
  }
}

/** Returns the error message when the target is out of range for the period, otherwise null. */
export function getTargetRangeError(period: GoalPeriod, targetCount: number): string | null {
  if (period === "WEEKLY" && (targetCount < 1 || targetCount > 7)) return "Weekly goal must be between 1 and 7";
  if (period === "MONTHLY" && (targetCount < 1 || targetCount > 31)) return "Monthly goal must be between 1 and 31";
  return null;
}

function assertTargetInRange(period: GoalPeriod, targetCount: number) {
  const message = getTargetRangeError(period, targetCount);
  if (message) throw new GoalError("VALIDATION_ERROR", message);
}

function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  assertTargetInRange(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw new GoalError("HABIT_NOT_FOUND", "Habit not found");

  try {
    return await prisma.goal.create({ data });
  } catch (err) {
    // Unique constraint on habitId: one habit has at most one goal
    if (isPrismaError(err, "P2002")) throw new GoalError("GOAL_EXISTS", "This habit already has a goal");
    throw err;
  }
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalError("GOAL_NOT_FOUND", "Goal not found");

  // Validate the resulting goal, not just the changed fields
  assertTargetInRange(data.period ?? (goal.period as GoalPeriod), data.targetCount ?? goal.targetCount);

  return prisma.goal.update({ where: { id }, data });
}

export async function deleteGoal(id: string) {
  try {
    await prisma.goal.delete({ where: { id } });
  } catch (err) {
    if (isPrismaError(err, "P2025")) throw new GoalError("GOAL_NOT_FOUND", "Goal not found");
    throw err;
  }
}
