import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-001 (Habit Goals). "ACn" is criterion n in section 6 of the spec.

type Period = "WEEKLY" | "MONTHLY";
type Goal = { id: string; habitId: string; period: Period; targetCount: number };
type ApiResponse = { status: number; body: { data: unknown; error: unknown } };

const listGoals = () => api().get("/api/goals").set(auth());
const postGoal = (body: object) => api().post("/api/goals").set(auth()).send(body);
const putGoal = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const deleteGoal = (id: string) => api().delete(`/api/goals/${id}`).set(auth());

/** Setup step: creates a goal and fails clearly if that is not possible. */
async function createGoal(habitId: string, period: Period, targetCount: number): Promise<Goal> {
  const res = await postGoal({ habitId, period, targetCount });
  expect(res.status, "setup: POST /api/goals").toBe(201);
  return res.body.data as Goal;
}

function expectError(res: ApiResponse, status: number, code?: string) {
  expect(res.status).toBe(status);
  expect(res.body).toMatchObject({
    data: null,
    error: { code: code ?? expect.any(String), message: expect.any(String) },
  });
}

/** Checks that GET returns exactly these goals (the spec defines no order). */
async function expectStoredGoals(expected: Goal[]) {
  const res = await listGoals();
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  expect(res.body.data).toHaveLength(expected.length);
  for (const { id, habitId, period, targetCount } of expected) {
    expect(res.body.data).toContainEqual(expect.objectContaining({ id, habitId, period, targetCount }));
  }
}

describe("SPEC-001 goals API", () => {
  beforeEach(resetDb);

  describe("AC1: create and list", () => {
    it("AC1: GET returns an empty list when there are no goals", async () => {
      await expectStoredGoals([]);
    });

    it("AC1: creates a valid weekly goal with 201 and GET returns it", async () => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({
        id: expect.any(String),
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
      });
      await expectStoredGoals([res.body.data]);
    });
  });

  describe("AC2: target validation", () => {
    it.each<[Period, string, number | undefined]>([
      ["WEEKLY", "0", 0],
      ["WEEKLY", "8", 8],
      ["WEEKLY", "2.5", 2.5],
      ["WEEKLY", "missing", undefined],
      ["MONTHLY", "0", 0],
      ["MONTHLY", "32", 32],
    ])("AC2: rejects %s target %s with 400", async (period, _label, targetCount) => {
      const habit = await createHabit("Run");
      // JSON drops undefined, so "missing" sends no targetCount at all.
      const res = await postGoal({ habitId: habit.id, period, targetCount });

      expectError(res, 400, "VALIDATION_ERROR");
      await expectStoredGoals([]);
    });

    it.each<[Period, number]>([
      ["WEEKLY", 1],
      ["WEEKLY", 7],
      ["MONTHLY", 1],
      ["MONTHLY", 31],
    ])("AC2: accepts boundary %s target %d with 201", async (period, targetCount) => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, period, targetCount });

      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ habitId: habit.id, period, targetCount });
    });
  });

  describe("AC3: period validation", () => {
    it.each<[string, string | undefined]>([
      ["invalid", "DAILY"],
      ["missing", undefined],
    ])("AC3: rejects %s period with 400", async (_label, period) => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, period, targetCount: 3 });

      expectError(res, 400, "VALIDATION_ERROR");
      await expectStoredGoals([]);
    });
  });

  describe("AC4: habit errors", () => {
    it("AC4: rejects a non-existent habit with 404 HABIT_NOT_FOUND", async () => {
      const res = await postGoal({ habitId: "does-not-exist", period: "WEEKLY", targetCount: 3 });

      expectError(res, 404, "HABIT_NOT_FOUND");
      await expectStoredGoals([]);
    });

    it("AC4: rejects a second goal for a habit with 409 GOAL_EXISTS and keeps the first", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      const res = await postGoal({ habitId: habit.id, period: "MONTHLY", targetCount: 12 });

      expectError(res, 409, "GOAL_EXISTS");
      await expectStoredGoals([goal]);
    });
  });

  describe("AC5: update", () => {
    it.each<[string, Partial<Goal>, Pick<Goal, "period" | "targetCount">]>([
      ["only the period", { period: "MONTHLY" }, { period: "MONTHLY", targetCount: 3 }],
      ["only the target", { targetCount: 5 }, { period: "WEEKLY", targetCount: 5 }],
      ["period and target", { period: "MONTHLY", targetCount: 20 }, { period: "MONTHLY", targetCount: 20 }],
    ])("AC5: changes %s with 200", async (_label, body, expected) => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      const res = await putGoal(goal.id, body);

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, habitId: habit.id, ...expected });
      await expectStoredGoals([{ ...goal, ...expected }]);
    });

    it.each<[string, Period, number, Partial<Goal>]>([
      ["period WEEKLY on MONTHLY 20", "MONTHLY", 20, { period: "WEEKLY" }],
      ["target 8 on WEEKLY 3", "WEEKLY", 3, { targetCount: 8 }],
    ])("AC5: rejects %s with 400 and keeps the goal", async (_label, period, targetCount, body) => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, period, targetCount);
      const res = await putGoal(goal.id, body);

      expectError(res, 400, "VALIDATION_ERROR");
      await expectStoredGoals([goal]);
    });
  });

  describe("AC6: delete and unknown ids", () => {
    it("AC6: deletes a goal with 200 and only that goal is gone", async () => {
      const run = await createHabit("Run");
      const read = await createHabit("Read");
      const runGoal = await createGoal(run.id, "WEEKLY", 3);
      const readGoal = await createGoal(read.id, "MONTHLY", 12);
      const res = await deleteGoal(runGoal.id);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { success: true }, error: null });
      await expectStoredGoals([readGoal]);
    });

    it("AC6: PUT with an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      const res = await putGoal("does-not-exist", { period: "WEEKLY", targetCount: 3 });
      expectError(res, 404, "GOAL_NOT_FOUND");
    });

    it("AC6: DELETE with an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      const res = await deleteGoal("does-not-exist");
      expectError(res, 404, "GOAL_NOT_FOUND");
    });
  });

  describe("AC7: habit lifecycle", () => {
    it("AC7: deleting a habit removes only its goal", async () => {
      const run = await createHabit("Run");
      const read = await createHabit("Read");
      await createGoal(run.id, "WEEKLY", 3);
      const readGoal = await createGoal(read.id, "MONTHLY", 12);

      const res = await api().delete(`/api/habits/${run.id}`).set(auth());
      expect(res.status).toBe(200);
      await expectStoredGoals([readGoal]);
    });

    it("AC7: archiving a habit keeps its goal and GET still returns it", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: true });
      expect(res.status).toBe(200);
      expect(res.body.data.archived).toBe(true);
      await expectStoredGoals([goal]);
    });
  });

  describe("AC8: authentication", () => {
    it("AC8: GET without a token returns 401", async () => {
      expectError(await api().get("/api/goals"), 401);
    });

    it("AC8: POST without a token returns 401 and creates nothing", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").send({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      expectError(res, 401);
      await expectStoredGoals([]);
    });

    it("AC8: PUT without a token returns 401 and changes nothing", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      const res = await api().put(`/api/goals/${goal.id}`).send({ targetCount: 5 });

      expectError(res, 401);
      await expectStoredGoals([goal]);
    });

    it("AC8: DELETE without a token returns 401 and deletes nothing", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      const res = await api().delete(`/api/goals/${goal.id}`);

      expectError(res, 401);
      await expectStoredGoals([goal]);
    });
  });
});
