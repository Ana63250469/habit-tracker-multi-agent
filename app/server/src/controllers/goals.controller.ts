import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";
import * as goalProgressService from "../services/goalProgress.service";

const createSchema = z.object({
  habitId: z.string().min(1),
  period: goalsService.periodSchema,
  targetCount: goalsService.targetCountSchema,
});

const updateSchema = z.object({
  period: goalsService.periodSchema.optional(),
  targetCount: goalsService.targetCountSchema.optional(),
});

const progressQuerySchema = z.object({ date: goalProgressService.progressDateSchema });

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof z.ZodError) {
    res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message: err.issues[0].message } });
    return;
  }
  if (err instanceof goalsService.GoalError) {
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

export async function progress(req: Request, res: Response, next: NextFunction) {
  try {
    const { date } = progressQuerySchema.parse(req.query);
    const data = await goalProgressService.getGoalProgress(date);
    res.json({ data, error: null });
  } catch (err) {
    handleError(err, res, next);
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
