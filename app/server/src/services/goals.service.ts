import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";

const WHOLE_NUMBER_MESSAGE = "Enter a whole number";

export const periodSchema = z.enum(["WEEKLY", "MONTHLY"]);
export const targetCountSchema = z
  .number({ required_error: WHOLE_NUMBER_MESSAGE, invalid_type_error: WHOLE_NUMBER_MESSAGE })
  .int(WHOLE_NUMBER_MESSAGE);

/** Rules for a complete goal: the allowed target range depends on the period. */
const goalSchema = z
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

export class GoalError extends Error {
  constructor(
    public readonly status: 404 | 409,
    public readonly code: "HABIT_NOT_FOUND" | "GOAL_NOT_FOUND" | "GOAL_EXISTS",
    message: string
  ) {
    super(message);
  }
}

const habitNotFound = () => new GoalError(404, "HABIT_NOT_FOUND", "Habit not found");
const goalNotFound = () => new GoalError(404, "GOAL_NOT_FOUND", "Goal not found");
const goalExists = () => new GoalError(409, "GOAL_EXISTS", "This habit already has a goal");

function hasPrismaCode(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

export async function listGoals() {
  return prisma.goal.findMany({ orderBy: { createdAt: "asc" } });
}

export async function createGoal({ habitId, ...input }: GoalInput & { habitId: string }) {
  const data = goalSchema.parse(input);

  const habit = await prisma.habit.findUnique({ where: { id: habitId }, include: { goal: true } });
  if (!habit) throw habitNotFound();
  if (habit.goal) throw goalExists();

  try {
    return await prisma.goal.create({ data: { habitId, ...data } });
  } catch (err) {
    // A concurrent request may have created the goal or deleted the habit after the check above
    if (hasPrismaCode(err, "P2002")) throw goalExists();
    if (hasPrismaCode(err, "P2003")) throw habitNotFound();
    throw err;
  }
}

export async function updateGoal(id: string, changes: Partial<GoalInput>) {
  const current = await prisma.goal.findUnique({ where: { id } });
  if (!current) throw goalNotFound();

  // Validate the resulting goal, not only the changed fields
  const data = goalSchema.parse({
    period: changes.period ?? current.period,
    targetCount: changes.targetCount ?? current.targetCount,
  });

  try {
    return await prisma.goal.update({ where: { id }, data });
  } catch (err) {
    if (hasPrismaCode(err, "P2025")) throw goalNotFound();
    throw err;
  }
}

export async function deleteGoal(id: string) {
  try {
    await prisma.goal.delete({ where: { id } });
  } catch (err) {
    if (hasPrismaCode(err, "P2025")) throw goalNotFound();
    throw err;
  }
}
