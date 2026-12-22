import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";

const period = z.enum(["WEEKLY", "MONTHLY"]);
const targetCount = z
  .number({ required_error: "Enter a whole number", invalid_type_error: "Enter a whole number" })
  .int("Enter a whole number");

const createSchema = z.object({
  habitId: z.string().min(1),
  period,
  targetCount,
});

const updateSchema = z.object({
  period: period.optional(),
  targetCount: targetCount.optional(),
});

const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  HABIT_NOT_FOUND: 404,
  GOAL_NOT_FOUND: 404,
  GOAL_EXISTS: 409,
} as const;

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof z.ZodError) {
    res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message: err.issues[0].message } });
    return;
  }
  if (err instanceof goalsService.GoalError) {
    res.status(ERROR_STATUS[err.code]).json({ data: null, error: { code: err.code, message: err.message } });
    return;
  }
  next(err);
}

export async function list(_req: Request, res: Response, next: NextFunction) {
  try {
    const goals = await goalsService.listGoals();
    res.json({ data: goals, error: null });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createSchema.parse(req.body);
    const goal = await goalsService.createGoal(data);
    res.status(201).json({ data: goal, error: null });
  } catch (err) {
    handleError(err, res, next);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = updateSchema.parse(req.body);
    const goal = await goalsService.updateGoal(req.params.id, data);
    res.json({ data: goal, error: null });
  } catch (err) {
    handleError(err, res, next);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await goalsService.deleteGoal(req.params.id);
    res.json({ data: { success: true }, error: null });
  } catch (err) {
    handleError(err, res, next);
  }
}
