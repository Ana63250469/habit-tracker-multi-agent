import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";
import { GoalServiceError } from "../services/goals.service";

const periodSchema = z.enum(["WEEKLY", "MONTHLY"], {
  errorMap: () => ({ message: 'Period must be "WEEKLY" or "MONTHLY"' }),
});

const targetSchema = z
  .number({ invalid_type_error: "Enter a whole number", required_error: "Enter a whole number" })
  .int("Enter a whole number");

const createSchema = z.object({
  habitId: z.string().min(1),
  period: periodSchema,
  targetCount: targetSchema,
});

const updateSchema = z.object({
  period: periodSchema.optional(),
  targetCount: targetSchema.optional(),
});

/** Sends the error response for a zod error or a service error, or hands over to the error handler. */
function handleError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof z.ZodError) {
    res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message: err.message } });
    return;
  }
  if (err instanceof GoalServiceError) {
    res.status(err.status).json({ data: null, error: { code: err.code, message: err.message } });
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
