import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";

const createSchema = z.object({ habitId: z.string().min(1) }).and(goalsService.goalSchema);

const updateSchema = z.object({
  period: goalsService.periodSchema.optional(),
  targetCount: goalsService.targetCountSchema.optional(),
});

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof z.ZodError) {
    res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message: err.message } });
    return;
  }
  if (err instanceof Error && err.message === "Habit not found") {
    res.status(404).json({ data: null, error: { code: "HABIT_NOT_FOUND", message: err.message } });
    return;
  }
  if (err instanceof Error && err.message === "Goal not found") {
    res.status(404).json({ data: null, error: { code: "GOAL_NOT_FOUND", message: err.message } });
    return;
  }
  if (err instanceof Error && err.message === "Habit already has a goal") {
    res.status(409).json({ data: null, error: { code: "GOAL_EXISTS", message: err.message } });
    return;
  }
  next(err);
}

export async function list(_req: Request, res: Response, next: NextFunction) {
  try {
    const goals = await goalsService.listGoals();
    res.json({ data: goals, error: null });
  } catch (err) {
    handleError(err, res, next);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const { habitId, period, targetCount } = createSchema.parse(req.body);
    const goal = await goalsService.createGoal(habitId, { period, targetCount });
    res.status(201).json({ data: goal, error: null });
  } catch (err) {
    handleError(err, res, next);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const changes = updateSchema.parse(req.body);
    const goal = await goalsService.updateGoal(req.params.id, changes);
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
