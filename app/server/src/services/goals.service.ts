import { prisma } from "../lib/prisma";

export type GoalPeriod = "WEEKLY" | "MONTHLY";

export const GOAL_PERIODS: GoalPeriod[] = ["WEEKLY", "MONTHLY"];

// UI messages from SPEC-001 section 3.
export const ENTER_WHOLE_NUMBER = "Enter a whole number";
export const WEEKLY_RANGE_MESSAGE = "Weekly goal must be between 1 and 7";
export const MONTHLY_RANGE_MESSAGE = "Monthly goal must be between 1 and 31";

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class HabitNotFoundError extends Error {
  constructor(message = "Habit not found") {
    super(message);
    this.name = "HabitNotFoundError";
  }
}

export class GoalNotFoundError extends Error {
  constructor(message = "Goal not found") {
    super(message);
    this.name = "GoalNotFoundError";
  }
}

export class GoalExistsError extends Error {
  constructor(message = "Goal already exists for this habit") {
    super(message);
    this.name = "GoalExistsError";
  }
}

export function targetRangeMessage(period: GoalPeriod): string {
  return period === "WEEKLY" ? WEEKLY_RANGE_MESSAGE : MONTHLY_RANGE_MESSAGE;
}

export function targetMax(period: GoalPeriod): number {
  return period === "WEEKLY" ? 7 : 31;
}

/** Validates that targetCount is a whole number in range for the period. Throws ValidationError. */
export function assertValidTarget(period: GoalPeriod, targetCount: number): void {
  if (!Number.isInteger(targetCount) || targetCount < 1 || targetCount > targetMax(period)) {
    throw new ValidationError(targetRangeMessage(period));
  }
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(data: { habitId: string; period: GoalPeriod; targetCount: number }) {
  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw new HabitNotFoundError();

  const existing = await prisma.goal.findUnique({ where: { habitId: data.habitId } });
  if (existing) throw new GoalExistsError();

  assertValidTarget(data.period, data.targetCount);

  return prisma.goal.create({ data });
}

export async function updateGoal(id: string, data: { period?: GoalPeriod; targetCount?: number }) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalNotFoundError();

  const period = (data.period ?? goal.period) as GoalPeriod;
  const targetCount = data.targetCount ?? goal.targetCount;

  // Validation applies to the resulting goal (SPEC-001 section 5).
  assertValidTarget(period, targetCount);

  return prisma.goal.update({ where: { id }, data: { period, targetCount } });
}

export async function deleteGoal(id: string): Promise<void> {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new GoalNotFoundError();
  await prisma.goal.delete({ where: { id } });
}
