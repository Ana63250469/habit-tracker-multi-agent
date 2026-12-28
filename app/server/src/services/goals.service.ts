import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

// Prisma stores Int as a signed 32-bit number; larger values would fail in the database layer
const MAX_INT = 2_147_483_647;

export class GoalError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: "VALIDATION_ERROR" | "HABIT_NOT_FOUND" | "GOAL_EXISTS" | "GOAL_NOT_FOUND",
    message: string
  ) {
    super(message);
  }
}

function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

function assertValidTarget(period: string, targetCount: number) {
  if (period === "MONTHLY" && (targetCount < 1 || targetCount > 31)) {
    throw new GoalError(400, "VALIDATION_ERROR", "Monthly goal must be between 1 and 31");
  }
  if (targetCount < 1) {
    throw new GoalError(400, "VALIDATION_ERROR", "Weekly goal must be at least 1");
  }
  if (targetCount > MAX_INT) {
    throw new GoalError(400, "VALIDATION_ERROR", "Goal is too large");
  }
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  assertValidTarget(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw new GoalError(404, "HABIT_NOT_FOUND", "Habit not found");

  try {
    return await prisma.goal.create({ data });
  } catch (err) {
    // habitId is unique, so the database guarantees at most one goal per habit
    if (isPrismaError(err, "P2002")) throw new GoalError(409, "GOAL_EXISTS", "This habit already has a goal");
    throw err;
  }
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");

  // Validate the resulting goal, not just the changed fields
  assertValidTarget(data.period ?? goal.period, data.targetCount ?? goal.targetCount);

  return prisma.goal.update({ where: { id }, data });
}

export async function deleteGoal(id: string) {
  try {
    await prisma.goal.delete({ where: { id } });
  } catch (err) {
    if (isPrismaError(err, "P2025")) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");
    throw err;
  }
}
