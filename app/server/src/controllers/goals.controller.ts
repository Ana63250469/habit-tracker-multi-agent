import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as goalsService from "../services/goals.service";

const periodSchema = z.enum(["WEEKLY", "MONTHLY"], {
  errorMap: () => ({ message: "Period must be WEEKLY or MONTHLY" }),
});

const targetCountSchema = z
  .number({
    invalid_type_error: goalsService.ENTER_WHOLE_NUMBER,
    required_error: goalsService.ENTER_WHOLE_NUMBER,
  })
  .int(goalsService.ENTER_WHOLE_NUMBER);

const createSchema = z.object({
  habitId: z.string().min(1),
  period: periodSchema,
  targetCount: targetCountSchema,
});

const updateSchema = z.object({
  period: periodSchema.optional(),
  targetCount: targetCountSchema.optional(),
});

function sendValidationError(res: Response, message: string) {
  res.status(400).json({ data: null, error: { code: "VALIDATION_ERROR", message } });
}

export async function list(req: Request, res: Response, next: NextFunction) {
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
    if (err instanceof z.ZodError) {
      sendValidationError(res, err.issues[0]?.message ?? "Invalid input");
      return;
    }
    if (err instanceof goalsService.ValidationError) {
      sendValidationError(res, err.message);
      return;
    }
    if (err instanceof goalsService.HabitNotFoundError) {
      res.status(404).json({ data: null, error: { code: "HABIT_NOT_FOUND", message: err.message } });
      return;
    }
    if (err instanceof goalsService.GoalExistsError) {
      res.status(409).json({ data: null, error: { code: "GOAL_EXISTS", message: err.message } });
      return;
    }
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = updateSchema.parse(req.body ?? {});
    const goal = await goalsService.updateGoal(req.params.id, data);
    res.json({ data: goal, error: null });
  } catch (err) {
    if (err instanceof z.ZodError) {
      sendValidationError(res, err.issues[0]?.message ?? "Invalid input");
      return;
    }
    if (err instanceof goalsService.ValidationError) {
      sendValidationError(res, err.message);
      return;
    }
    if (err instanceof goalsService.GoalNotFoundError) {
      res.status(404).json({ data: null, error: { code: "GOAL_NOT_FOUND", message: err.message } });
      return;
    }
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    await goalsService.deleteGoal(req.params.id);
    res.json({ data: { success: true }, error: null });
  } catch (err) {
    if (err instanceof goalsService.GoalNotFoundError) {
      res.status(404).json({ data: null, error: { code: "GOAL_NOT_FOUND", message: err.message } });
      return;
    }
    next(err);
  }
}
