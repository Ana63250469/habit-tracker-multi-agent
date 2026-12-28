import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";

const WHOLE_NUMBER_MESSAGE = "Enter a whole number";

const period = z.enum(["WEEKLY", "MONTHLY"]);
const targetCount = z
  .number({ required_error: WHOLE_NUMBER_MESSAGE, invalid_type_error: WHOLE_NUMBER_MESSAGE })
  .int(WHOLE_NUMBER_MESSAGE);

// The range of targetCount depends on the period, so the service checks it on the resulting goal
const createSchema = z.object({
  habitId: z.string().min(1),
  period,
  targetCount,
});

const updateSchema = z.object({
  period: period.optional(),
  targetCount: targetCount.optional(),
});

const errorStatus: Record<goalsService.GoalError["code"], number> = {
  VALIDATION_ERROR: 400,
  HABIT_NOT_FOUND: 404,
  GOAL_NOT_FOUND: 404,
  GOAL_EXISTS: 409,
};

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof z.ZodError) {
    res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message: err.issues[0].message } });
    return;
  }
  if (err instanceof goalsService.GoalError) {
    res.status(errorStatus[err.code]).json({ data: null, error: { code: err.code, message: err.message } });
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
