import { describe, it, expect, beforeEach } from "vitest";
import type { Response } from "supertest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-001 (specs/001-goals/spec.md, section 6, API criteria 1-8).

type Goal = { id: string; habitId: string; period: string; targetCount: number };

const UNKNOWN_ID = "does-not-exist";

const postGoal = (body: object) => api().post("/api/goals").set(auth()).send(body);
const putGoal = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const deleteGoal = (id: string) => api().delete(`/api/goals/${id}`).set(auth());

function expectError(res: Response, status: number, code?: string) {
  expect(res.status).toBe(status);
  expect(res.body.data).toBeNull();
  expect(res.body.error).toEqual({ code: code ?? expect.any(String), message: expect.any(String) });
}

async function listGoals(): Promise<Goal[]> {
  const res = await api().get("/api/goals").set(auth());
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  return res.body.data;
}

/** Creates a habit with a goal and returns the goal. */
async function createGoal(period: string, targetCount: number, habitName = "Run"): Promise<Goal> {
  const habit = await createHabit(habitName);
  const res = await postGoal({ habitId: habit.id, period, targetCount });
  expect(res.status).toBe(201);
  return res.body.data;
}

describe("SPEC-001 Habit Goals API", () => {
  beforeEach(resetDb);

  describe("AC1: create and list", () => {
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

  describe("AC2: target validation", () => {
    it.each([
      { period: "WEEKLY", targetCount: 0 },
      { period: "WEEKLY", targetCount: 8 },
      { period: "WEEKLY", targetCount: 2.5 },
      { period: "WEEKLY", targetCount: 31 },
      { period: "MONTHLY", targetCount: 0 },
      { period: "MONTHLY", targetCount: 32 },
    ])("AC2: rejects $period target $targetCount with 400", async (goal) => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, ...goal }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });

    it("AC2: rejects a missing WEEKLY target with 400", async () => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, period: "WEEKLY" }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });

    it.each([
      { period: "WEEKLY", targetCount: 1 },
      { period: "WEEKLY", targetCount: 7 },
      { period: "MONTHLY", targetCount: 1 },
      { period: "MONTHLY", targetCount: 31 },
    ])("AC2: accepts $period boundary target $targetCount with 201", async (goal) => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, ...goal });
      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ habitId: habit.id, ...goal });
    });
  });

  describe("AC3: period validation", () => {
    it("AC3: rejects an invalid period with 400", async () => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, period: "DAILY", targetCount: 3 }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });

    it("AC3: rejects a missing period with 400", async () => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, targetCount: 3 }), 400, "VALIDATION_ERROR");
      expect(await listGoals()).toEqual([]);
    });
  });

  describe("AC4: habit checks on create", () => {
    it("AC4: POST for a non-existent habit returns 404 HABIT_NOT_FOUND", async () => {
      const res = await postGoal({ habitId: UNKNOWN_ID, period: "WEEKLY", targetCount: 3 });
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
      { name: "period only", body: { period: "MONTHLY" }, expected: { period: "MONTHLY", targetCount: 3 } },
      { name: "target only", body: { targetCount: 5 }, expected: { period: "WEEKLY", targetCount: 5 } },
      {
        name: "period and target",
        body: { period: "MONTHLY", targetCount: 12 },
        expected: { period: "MONTHLY", targetCount: 12 },
      },
    ])("AC5: PUT changes $name and returns 200", async ({ body, expected }) => {
      const goal = await createGoal("WEEKLY", 3);
      const res = await putGoal(goal.id, body);
      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, habitId: goal.habitId, ...expected });

      const goals = await listGoals();
      expect(goals).toHaveLength(1);
      expect(goals[0]).toMatchObject({ id: goal.id, habitId: goal.habitId, ...expected });
    });

    it("AC5: PUT { period: WEEKLY } on MONTHLY 20 returns 400 and leaves the goal unchanged", async () => {
      const goal = await createGoal("MONTHLY", 20);
      expectError(await putGoal(goal.id, { period: "WEEKLY" }), 400, "VALIDATION_ERROR");
      expect((await listGoals())[0]).toMatchObject({ id: goal.id, period: "MONTHLY", targetCount: 20 });
    });
  });

  describe("AC6: delete and unknown ids", () => {
    it("AC6: DELETE returns 200 { success: true } and removes only that goal", async () => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 10, "Read");

      const res = await deleteGoal(goal.id);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { success: true }, error: null });
      expect((await listGoals()).map((g) => g.id)).toEqual([other.id]);
    });

    it("AC6: PUT an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      expectError(await putGoal(UNKNOWN_ID, { period: "WEEKLY", targetCount: 3 }), 404, "GOAL_NOT_FOUND");
    });

    it("AC6: DELETE an unknown id returns 404 GOAL_NOT_FOUND", async () => {
      expectError(await deleteGoal(UNKNOWN_ID), 404, "GOAL_NOT_FOUND");
    });
  });

  describe("AC7: habit deletion", () => {
    it("AC7: deleting a habit removes its goal and keeps other goals", async () => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 10, "Read");

      const res = await api().delete(`/api/habits/${goal.habitId}`).set(auth());
      expect(res.status).toBe(200);

      expect((await listGoals()).map((g) => g.id)).toEqual([other.id]);
      // The goal itself is gone, not just hidden from the list.
      expectError(await deleteGoal(goal.id), 404, "GOAL_NOT_FOUND");
    });
  });

  describe("AC8: authentication", () => {
    it("AC8: GET without a token returns 401", async () => {
      expectError(await api().get("/api/goals"), 401);
    });

    it("AC8: POST without a token returns 401 and creates nothing", async () => {
      const habit = await createHabit("Run");
      const body = { habitId: habit.id, period: "WEEKLY", targetCount: 3 };
      expectError(await api().post("/api/goals").send(body), 401);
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
