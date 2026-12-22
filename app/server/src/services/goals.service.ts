import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

/** An expected failure that the controller maps to an HTTP response. */
export class GoalError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

/** Returns an error message if the target is not allowed for the period, otherwise null. */
export function validateTarget(period: GoalPeriod, targetCount: number): string | null {
  if (!Number.isInteger(targetCount)) return "Enter a whole number";
  if (period === "WEEKLY" && (targetCount < 1 || targetCount > 7)) return "Weekly goal must be between 1 and 7";
  if (period === "MONTHLY" && (targetCount < 1 || targetCount > 31)) return "Monthly goal must be between 1 and 31";
  return null;
}

function assertValidTarget(period: GoalPeriod, targetCount: number) {
  const message = validateTarget(period, targetCount);
  if (message) throw new GoalError(400, "VALIDATION_ERROR", message);
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  assertValidTarget(data.period, data.targetCount);

  const habit = await prisma.habit.findUnique({ where: { id: data.habitId }, include: { goal: true } });
  if (!habit) throw new GoalError(404, "HABIT_NOT_FOUND", "Habit not found");
  if (habit.goal) throw new GoalError(409, "GOAL_EXISTS", "Habit already has a goal");

  try {
    return await prisma.goal.create({ data });
  } catch (err) {
    // Another request created the goal after the check above.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new GoalError(409, "GOAL_EXISTS", "Habit already has a goal");
    }
    throw err;
  }
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");

  // Validate the resulting goal, because the allowed range depends on the period.
  assertValidTarget(data.period ?? (goal.period as GoalPeriod), data.targetCount ?? goal.targetCount);

  return prisma.goal.update({ where: { id }, data });
}

export async function deleteGoal(id: string) {
  const { count } = await prisma.goal.deleteMany({ where: { id } });
  if (count === 0) throw new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");
}
