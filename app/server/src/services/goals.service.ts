import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

/** Expected failure that the controller turns into an `{ data: null, error }` response. */
export class GoalError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

function assertValidTarget(period: string, targetCount: number) {
  const max = period === "WEEKLY" ? 7 : 31;
  if (!Number.isInteger(targetCount) || targetCount < 1 || targetCount > max) {
    const label = period === "WEEKLY" ? "Weekly" : "Monthly";
    throw new GoalError(400, "VALIDATION_ERROR", `${label} goal must be between 1 and ${max}`);
  }
}

function isPrismaError(err: unknown, code: string) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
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
    // Unique constraint on habitId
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
    // Record to delete does not exist
    if (isPrismaError(err, "P2025")) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");
    throw err;
  }
}
