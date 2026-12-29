import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { CalendarPeriods, DateRange } from "../lib/calendar";
import { prisma } from "../lib/prisma";

export const goalPeriodSchema = z.enum(["WEEKLY", "MONTHLY"]);
export const goalTargetSchema = z.number().int("Enter a whole number");

/** A complete goal: the allowed target range depends on the period. */
export const goalValuesSchema = z
  .object({ period: goalPeriodSchema, targetCount: goalTargetSchema })
  .superRefine(({ period, targetCount }, ctx) => {
    const max = period === "WEEKLY" ? 7 : 31;
    if (targetCount < 1 || targetCount > max) {
      const label = period === "WEEKLY" ? "Weekly" : "Monthly";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetCount"],
        message: `${label} goal must be between 1 and ${max}`,
      });
    }
  });

type GoalPeriod = z.infer<typeof goalPeriodSchema>;
type GoalValues = z.infer<typeof goalValuesSchema>;

function isPrismaError(err: unknown, code: string) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

/** Number of entries per habit in one period, for active habits whose goal uses that period. */
async function countEntries(period: GoalPeriod, { start, end }: DateRange) {
  const groups = await prisma.habitEntry.groupBy({
    by: ["habitId"],
    // Dates are stored as YYYY-MM-DD strings, so comparing strings compares calendar dates
    where: { date: { gte: start, lte: end }, habit: { archived: false, goal: { period } } },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.habitId, group._count._all]));
}

export async function getProgress(periods: CalendarPeriods) {
  const goals = await prisma.goal.findMany({
    where: { habit: { archived: false } },
    orderBy: [{ habit: { sortOrder: "asc" } }, { habit: { createdAt: "asc" } }, { habit: { id: "asc" } }],
  });
  const counts = {
    WEEKLY: await countEntries("WEEKLY", periods.WEEKLY),
    MONTHLY: await countEntries("MONTHLY", periods.MONTHLY),
  };

  return goals.map((goal) => {
    const period = goalPeriodSchema.parse(goal.period);
    const { targetCount } = goal;
    const completedCount = counts[period].get(goal.habitId) ?? 0;
    return {
      goalId: goal.id,
      habitId: goal.habitId,
      period,
      targetCount,
      periodStart: periods[period].start,
      periodEnd: periods[period].end,
      completedCount,
      remainingCount: Math.max(targetCount - completedCount, 0),
      // Multiply first, so floating-point division cannot push a whole percentage below its value
      percentage: Math.min(100, Math.floor((completedCount * 100) / targetCount)),
      achieved: completedCount >= targetCount,
    };
  });
}

export async function createGoal(data: { habitId: string } & GoalValues) {
  const habit = await prisma.habit.findUnique({ where: { id: data.habitId } });
  if (!habit) throw new Error("Habit not found");

  try {
    return await prisma.goal.create({ data });
  } catch (err) {
    // The unique constraint on habitId guarantees at most one goal per habit
    if (isPrismaError(err, "P2002")) throw new Error("Habit already has a goal");
    throw err;
  }
}

export async function updateGoal(id: string, data: Partial<GoalValues>) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new Error("Goal not found");

  // Validate the resulting goal, not only the changed fields
  const values = goalValuesSchema.parse({
    period: data.period ?? goal.period,
    targetCount: data.targetCount ?? goal.targetCount,
  });
  return prisma.goal.update({ where: { id }, data: values });
}

export async function deleteGoal(id: string) {
  try {
    await prisma.goal.delete({ where: { id } });
  } catch (err) {
    if (isPrismaError(err, "P2025")) throw new Error("Goal not found");
    throw err;
  }
}
