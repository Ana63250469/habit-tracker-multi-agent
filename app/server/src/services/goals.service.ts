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

const habitNotFound = () => new GoalError("HABIT_NOT_FOUND", "Habit not found");
const goalNotFound = () => new GoalError("GOAL_NOT_FOUND", "Goal not found");
const goalExists = () => new GoalError("GOAL_EXISTS", "Habit already has a goal");

function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

function assertTargetInRange(period: string, targetCount: number) {
  const [label, max] = period === "WEEKLY" ? ["Weekly", 7] : ["Monthly", 31];
  if (targetCount < 1 || targetCount > max) {
    throw new GoalError("VALIDATION_ERROR", `${label} goal must be between 1 and ${max}`);
  }
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  assertTargetInRange(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId }, include: { goal: true } });
  if (!habit) throw habitNotFound();
  if (habit.goal) throw goalExists();

  try {
    return await prisma.goal.create({ data });
  } catch (err) {
    // A concurrent request may have created the goal or deleted the habit after the checks above
    if (isPrismaError(err, "P2002")) throw goalExists();
    if (isPrismaError(err, "P2003")) throw habitNotFound();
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
    if (isPrismaError(err, "P2025")) throw goalNotFound();
    throw err;
  }
}

export async function deleteGoal(id: string) {
  try {
    await prisma.goal.delete({ where: { id } });
  } catch (err) {
    if (isPrismaError(err, "P2025")) throw goalNotFound();
    throw err;
  }
}
