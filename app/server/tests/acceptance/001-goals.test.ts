import { describe, it, expect, beforeEach } from "vitest";
import type { Response } from "supertest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-001 (specs/001-goals/spec.md), section 6, API criteria 1-8.

type Period = "WEEKLY" | "MONTHLY";
interface Goal {
  id: string;
  habitId: string;
  period: Period;
  targetCount: number;
}

const UNKNOWN_ID = "does-not-exist";

const postGoal = (body: object) => api().post("/api/goals").set(auth()).send(body);
const putGoal = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const deleteGoal = (id: string) => api().delete(`/api/goals/${id}`).set(auth());

async function listGoals(): Promise<Goal[]> {
  const res = await api().get("/api/goals").set(auth());
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  return res.body.data;
}

/** Creates a habit with a goal; fails the test if the goal is not created. */
async function createGoal(period: Period, targetCount: number, habitName = "Run"): Promise<Goal> {
  const habit = await createHabit(habitName);
  const res = await postGoal({ habitId: habit.id, period, targetCount });
  expect(res.status).toBe(201);
  return res.body.data;
}

function expectError(res: Response, status: number, code?: string) {
  expect(res.status).toBe(status);
  expect(res.body.data).toBeNull();
  expect(res.body.error).toEqual({ code: code ?? expect.any(String), message: expect.any(String) });
}

describe("SPEC-001 Habit Goals API", () => {
  beforeEach(resetDb);

  describe("AC1: create and read", () => {
    it("AC1: GET returns an empty list when there are no goals", async () => {
      expect(await listGoals()).toEqual([]);
    });

    it("AC1: creates a valid weekly goal with 201 and GET returns it", async () => {
      const habit = await createHabit("Run");
      const expected = { habitId: habit.id, period: "WEEKLY", targetCount: 3 };

      const res = await postGoal(expected);
      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: expect.any(String), ...expected });

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: res.body.data.id, ...expected });
    });

    it("AC1: GET returns the goals of all habits", async () => {
      const run = await createGoal("WEEKLY", 3, "Run");
      const read = await createGoal("MONTHLY", 12, "Read");

      const goals = await listGoals();
      expect(goals.map((g) => g.id).sort()).toEqual([run.id, read.id].sort());
    });
  });

  describe("AC2: target validation", () => {
    it.each([
      { label: "weekly target 0", body: { period: "WEEKLY", targetCount: 0 } },
      { label: "weekly target 2.5", body: { period: "WEEKLY", targetCount: 2.5 } },
      { label: "weekly missing target", body: { period: "WEEKLY" } },
      { label: "monthly target 0", body: { period: "MONTHLY", targetCount: 0 } },
      { label: "monthly target 32", body: { period: "MONTHLY", targetCount: 32 } },
    ])("AC2: rejects $label with 400", async ({ body }) => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, ...body }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });

    it.each([
      { period: "WEEKLY", targetCount: 1 },
      { period: "MONTHLY", targetCount: 1 },
      { period: "MONTHLY", targetCount: 31 },
    ])("AC2: accepts boundary $period $targetCount with 201", async (body) => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, ...body });
      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ habitId: habit.id, ...body });
    });
  });

  describe("AC3: period validation", () => {
    it.each([
      { label: "invalid period", body: { period: "DAILY", targetCount: 3 } },
      { label: "missing period", body: { targetCount: 3 } },
    ])("AC3: rejects $label with 400", async ({ body }) => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, ...body }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });
  });

  describe("AC4: habit errors", () => {
    it("AC4: rejects a non-existent habit with 404 HABIT_NOT_FOUND", async () => {
      const res = await postGoal({ habitId: UNKNOWN_ID, period: "WEEKLY", targetCount: 3 });
      expectError(res, 404, "HABIT_NOT_FOUND");
    });

    it("AC4: rejects a second goal for the same habit with 409 GOAL_EXISTS and keeps the first", async () => {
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
      {
        label: "period and target",
        body: { period: "MONTHLY", targetCount: 12 },
        expected: { period: "MONTHLY", targetCount: 12 },
      },
      { label: "only target", body: { targetCount: 5 }, expected: { period: "WEEKLY", targetCount: 5 } },
      { label: "only period", body: { period: "MONTHLY" }, expected: { period: "MONTHLY", targetCount: 3 } },
    ])("AC5: PUT changes $label with 200", async ({ body, expected }) => {
      const goal = await createGoal("WEEKLY", 3);

      const res = await putGoal(goal.id, body);
      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, habitId: goal.habitId, ...expected });

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: goal.id, habitId: goal.habitId, ...expected });
    });

    it.each<{ from: [Period, number]; body: object; label: string }>([
      { label: "target 40 on MONTHLY 20", from: ["MONTHLY", 20], body: { targetCount: 40 } },
      { label: "period MONTHLY on WEEKLY 40", from: ["WEEKLY", 40], body: { period: "MONTHLY" } },
      { label: "target 0", from: ["WEEKLY", 3], body: { targetCount: 0 } },
      { label: "target 2.5", from: ["WEEKLY", 3], body: { targetCount: 2.5 } },
      { label: "invalid period", from: ["WEEKLY", 3], body: { period: "DAILY" } },
    ])("AC5: PUT rejects $label with 400 and leaves the goal unchanged", async ({ from, body }) => {
      const [period, targetCount] = from;
      const goal = await createGoal(period, targetCount);

      expectError(await putGoal(goal.id, body), 400, "VALIDATION_ERROR");
      expect((await listGoals())[0]).toMatchObject({ id: goal.id, period, targetCount });
    });
  });

  describe("AC6: delete and unknown ids", () => {
    it("AC6: DELETE returns 200 { success: true } and removes only that goal", async () => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 12, "Read");

      const res = await deleteGoal(goal.id);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { success: true }, error: null });

      expect((await listGoals()).map((g) => g.id)).toEqual([other.id]);
    });

    it("AC6: PUT with an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      expectError(await putGoal(UNKNOWN_ID, { period: "WEEKLY", targetCount: 3 }), 404, "GOAL_NOT_FOUND");
    });

    it("AC6: DELETE with an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      expectError(await deleteGoal(UNKNOWN_ID), 404, "GOAL_NOT_FOUND");
    });
  });

  describe("AC7: habit lifecycle", () => {
    it("AC7: deleting a habit removes its goal and keeps other goals", async () => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 12, "Read");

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
    it("AC8: GET without a token returns 401", async () => {
      expectError(await api().get("/api/goals"), 401);
    });

    it("AC8: POST without a token returns 401 and creates nothing", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").send({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
      expectError(res, 401);
      expect(await listGoals()).toEqual([]);
    });

    it("AC8: PUT without a token returns 401 and changes nothing", async () => {
      const goal = await createGoal("WEEKLY", 3);
      expectError(await api().put(`/api/goals/${goal.id}`).send({ targetCount: 5 }), 401);
      expect((await listGoals())[0]).toMatchObject({ id: goal.id, targetCount: 3 });
    });

    it("AC8: DELETE without a token returns 401 and deletes nothing", async () => {
      const goal = await createGoal("WEEKLY", 3);
      expectError(await api().delete(`/api/goals/${goal.id}`), 401);
      expect((await listGoals()).map((g) => g.id)).toEqual([goal.id]);
    });
  });
});
