import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-001 (specs/001-goals/spec.md, section 6, API criteria 1-8).

type Goal = { id: string; habitId: string; period: string; targetCount: number };
type ApiResponse = { status: number; body: { data?: unknown; error?: unknown } };

const postGoal = (body: object) => api().post("/api/goals").set(auth()).send(body);
const putGoal = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const deleteGoal = (id: string) => api().delete(`/api/goals/${id}`).set(auth());

/** Lists goals through the API and checks the success format. */
async function listGoals(): Promise<Goal[]> {
  const res = await api().get("/api/goals").set(auth());
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  expect(Array.isArray(res.body.data)).toBe(true);
  return res.body.data;
}

/** Creates a habit with a goal and returns the goal. */
async function createGoal(period: string, targetCount: number, habitName = "Run"): Promise<Goal> {
  const habit = await createHabit(habitName);
  const res = await postGoal({ habitId: habit.id, period, targetCount });
  expect(res.status).toBe(201);
  return res.body.data;
}

function expectError(res: ApiResponse, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body).toMatchObject({ data: null, error: { code, message: expect.any(String) } });
}

describe("SPEC-001 goals API", () => {
  beforeEach(resetDb);

  describe("AC1: create and list", () => {
    it("AC1: GET returns an empty list when there are no goals", async () => {
      expect(await listGoals()).toEqual([]);
    });

    it("AC1: POST a valid weekly goal returns 201 and GET returns it", async () => {
      const habit = await createHabit("Run");
      const expected = { habitId: habit.id, period: "WEEKLY", targetCount: 3 };

      const res = await postGoal(expected);
      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ ...expected, id: expect.any(String) });

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ ...expected, id: res.body.data.id });
    });
  });

  describe("AC2: target limits", () => {
    it.each([
      ["WEEKLY", 0],
      ["WEEKLY", 8],
      ["WEEKLY", 2.5],
      ["WEEKLY", undefined],
      ["MONTHLY", 0],
      ["MONTHLY", 32],
    ])("AC2: rejects %s target %s with 400", async (period, targetCount) => {
      const habit = await createHabit("Run");
      // An undefined targetCount is dropped from the JSON body, i.e. the field is missing.
      expectError(await postGoal({ habitId: habit.id, period, targetCount }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });

    it.each([
      ["WEEKLY", 1],
      ["WEEKLY", 7],
      ["MONTHLY", 1],
      ["MONTHLY", 31],
    ])("AC2: accepts %s target %s with 201", async (period, targetCount) => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, period, targetCount });
      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ habitId: habit.id, period, targetCount });
    });
  });

  describe("AC3: period", () => {
    it.each([["DAILY"], [undefined]])("AC3: rejects period %s with 400", async (period) => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, period, targetCount: 3 }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });
  });

  describe("AC4: create conflicts", () => {
    it("AC4: POST for a non-existent habit returns 404 HABIT_NOT_FOUND", async () => {
      const res = await postGoal({ habitId: "does-not-exist", period: "WEEKLY", targetCount: 3 });
      expectError(res, 404, "HABIT_NOT_FOUND");
    });

    it("AC4: POST for a habit that already has a goal returns 409 GOAL_EXISTS and keeps the first goal", async () => {
      const goal = await createGoal("WEEKLY", 3);
      const res = await postGoal({ habitId: goal.habitId, period: "MONTHLY", targetCount: 10 });
      expectError(res, 409, "GOAL_EXISTS");

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: goal.id, period: "WEEKLY", targetCount: 3 });
    });
  });

  describe("AC5: update", () => {
    it.each([
      ["only the target", { targetCount: 5 }, { period: "WEEKLY", targetCount: 5 }],
      ["only the period", { period: "MONTHLY" }, { period: "MONTHLY", targetCount: 3 }],
      ["period and target", { period: "MONTHLY", targetCount: 20 }, { period: "MONTHLY", targetCount: 20 }],
    ])("AC5: PUT changes %s and returns 200", async (_label, body, expected) => {
      const goal = await createGoal("WEEKLY", 3);
      const res = await putGoal(goal.id, body);
      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, habitId: goal.habitId, ...expected });

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: goal.id, habitId: goal.habitId, ...expected });
    });

    it.each([
      ["{ period: WEEKLY } on MONTHLY 20", "MONTHLY", 20, { period: "WEEKLY" }],
      ["{ targetCount: 8 } on WEEKLY 3", "WEEKLY", 3, { targetCount: 8 }],
      ["{ targetCount: 2.5 } on WEEKLY 3", "WEEKLY", 3, { targetCount: 2.5 }],
      ["{ period: DAILY } on WEEKLY 3", "WEEKLY", 3, { period: "DAILY" }],
    ])("AC5: PUT %s returns 400 and does not change the goal", async (_label, period, targetCount, body) => {
      const goal = await createGoal(period, targetCount);
      expectError(await putGoal(goal.id, body), 400, "VALIDATION_ERROR");

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: goal.id, period, targetCount });
    });
  });

  describe("AC6: delete and unknown ids", () => {
    it("AC6: DELETE returns 200 and removes only that goal", async () => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 10, "Read");

      const res = await deleteGoal(goal.id);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { success: true }, error: null });
      expect((await listGoals()).map((g) => g.id)).toEqual([other.id]);
    });

    it("AC6: PUT with an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      expectError(await putGoal("does-not-exist", { targetCount: 3 }), 404, "GOAL_NOT_FOUND");
    });

    it("AC6: DELETE with an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      expectError(await deleteGoal("does-not-exist"), 404, "GOAL_NOT_FOUND");
    });
  });

  describe("AC7: habit lifecycle", () => {
    it("AC7: deleting a habit removes its goal and keeps other goals", async () => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 10, "Read");

      const res = await api().delete(`/api/habits/${goal.habitId}`).set(auth());
      expect(res.status).toBe(200);
      expect((await listGoals()).map((g) => g.id)).toEqual([other.id]);
    });

    it("AC7: archiving a habit keeps its goal and GET still returns it", async () => {
      const goal = await createGoal("WEEKLY", 3);

      const res = await api().put(`/api/habits/${goal.habitId}`).set(auth()).send({ archived: true });
      expect(res.status).toBe(200);
      expect(res.body.data.archived).toBe(true);

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: goal.id, habitId: goal.habitId, period: "WEEKLY", targetCount: 3 });
    });
  });

  describe("AC8: authentication", () => {
    it("AC8: GET /api/goals without a token returns 401", async () => {
      expectError(await api().get("/api/goals"), 401, "UNAUTHORIZED");
    });

    it("AC8: POST /api/goals without a token returns 401 and creates nothing", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").send({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
      expectError(res, 401, "UNAUTHORIZED");
      expect(await listGoals()).toEqual([]);
    });

    it("AC8: PUT /api/goals/:id without a token returns 401 and changes nothing", async () => {
      const goal = await createGoal("WEEKLY", 3);
      const res = await api().put(`/api/goals/${goal.id}`).send({ targetCount: 5 });
      expectError(res, 401, "UNAUTHORIZED");
      expect((await listGoals())[0]).toMatchObject({ id: goal.id, targetCount: 3 });
    });

    it("AC8: DELETE /api/goals/:id without a token returns 401 and deletes nothing", async () => {
      const goal = await createGoal("WEEKLY", 3);
      expectError(await api().delete(`/api/goals/${goal.id}`), 401, "UNAUTHORIZED");
      expect((await listGoals()).map((g) => g.id)).toEqual([goal.id]);
    });
  });
});
