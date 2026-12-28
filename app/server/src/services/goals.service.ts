import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";

export const periodSchema = z.enum(["WEEKLY", "MONTHLY"]);
export const targetCountSchema = z.number().int("Enter a whole number");

/** Rules for a complete goal: the allowed target range depends on the period. */
export const goalSchema = z
  .object({ period: periodSchema, targetCount: targetCountSchema })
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

type GoalInput = z.infer<typeof goalSchema>;

function isPrismaError(err: unknown, code: string) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal(habitId: string, data: GoalInput) {
  const habit = await prisma.habit.findUnique({ where: { id: habitId } });
  if (!habit) throw new Error("Habit not found");

  try {
    return await prisma.goal.create({ data: { habitId, ...data } });
  } catch (err) {
    // The unique constraint on habitId guarantees at most one goal per habit
    if (isPrismaError(err, "P2002")) throw new Error("Habit already has a goal");
    throw err;
  }
}

export async function updateGoal(id: string, changes: Partial<GoalInput>) {
  const goal = await prisma.goal.findUnique({ where: { id } });
  if (!goal) throw new Error("Goal not found");

  // Validate the resulting goal, not only the changed fields
  const data = goalSchema.parse({
    period: changes.period ?? goal.period,
    targetCount: changes.targetCount ?? goal.targetCount,
  });
  return prisma.goal.update({ where: { id }, data });
}

export async function deleteGoal(id: string) {
  try {
    await prisma.goal.delete({ where: { id } });
  } catch (err) {
    if (isPrismaError(err, "P2025")) throw new Error("Goal not found");
    throw err;
  }
}
