import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";
import { GOAL_PERIODS, GoalError } from "../services/goals.service";

const wholeNumber = "Enter a whole number";

const period = z.enum(GOAL_PERIODS, {
  required_error: "Choose Weekly or Monthly",
  invalid_type_error: "Choose Weekly or Monthly",
});

const targetCount = z
  .number({ required_error: wholeNumber, invalid_type_error: wholeNumber })
  .int(wholeNumber);

const createSchema = z.object({
  habitId: z.string().min(1, "habitId is required"),
  period,
  targetCount,
});

const updateSchema = z.object({
  period: period.optional(),
  targetCount: targetCount.optional(),
});

/** Turns any thrown error into the `{ data, error }` response shape, or passes it on. */
function handle(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof z.ZodError) {
    const message = err.issues[0]?.message ?? "Invalid request body";
    res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message } });
    return;
  }
  if (err instanceof GoalError) {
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
    handle(err, res, next);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createSchema.parse(req.body);
    const goal = await goalsService.createGoal(data);
    res.status(201).json({ data: goal, error: null });
  } catch (err) {
    handle(err, res, next);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = updateSchema.parse(req.body);
    const goal = await goalsService.updateGoal(req.params.id, data);
    res.json({ data: goal, error: null });
  } catch (err) {
    handle(err, res, next);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await goalsService.deleteGoal(req.params.id);
    res.json({ data: { success: true }, error: null });
  } catch (err) {
    handle(err, res, next);
  }
}
