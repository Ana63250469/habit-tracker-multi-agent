import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

// Largest value Prisma's Int type can store
const MAX_INT = 2_147_483_647;

export class GoalError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: "VALIDATION_ERROR" | "HABIT_NOT_FOUND" | "GOAL_NOT_FOUND" | "GOAL_EXISTS",
    message: string
  ) {
    super(message);
  }
}

const goalNotFound = () => new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");
const habitNotFound = () => new GoalError(404, "HABIT_NOT_FOUND", "Habit not found");

function hasPrismaCode(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

function assertTargetInRange(period: string, targetCount: number): void {
  if (period === "MONTHLY" && (targetCount < 1 || targetCount > 31)) {
    throw new GoalError(400, "VALIDATION_ERROR", "Monthly goal must be between 1 and 31");
  }
  if (targetCount < 1) {
    throw new GoalError(400, "VALIDATION_ERROR", "Weekly goal must be at least 1");
  }
  if (targetCount > MAX_INT) {
    throw new GoalError(400, "VALIDATION_ERROR", "Target is too large");
  }
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  assertTargetInRange(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw habitNotFound();

  try {
    return await prisma.goal.create({ data });
  } catch (err) {
    // The unique index on habitId guarantees at most one goal per habit
    if (hasPrismaCode(err, "P2002")) throw new GoalError(409, "GOAL_EXISTS", "This habit already has a goal");
    if (hasPrismaCode(err, "P2003")) throw habitNotFound();
    throw err;
  }
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw goalNotFound();

  // Validate the resulting goal, not only the changed fields
  assertTargetInRange(data.period ?? goal.period, data.targetCount ?? goal.targetCount);

  try {
    return await prisma.goal.update({ where: { id }, data });
  } catch (err) {
    if (hasPrismaCode(err, "P2025")) throw goalNotFound();
    throw err;
  }
}

export async function deleteGoal(id: string) {
  const { count } = await prisma.goal.deleteMany({ where: { id } });
  if (count === 0) throw goalNotFound();
}
