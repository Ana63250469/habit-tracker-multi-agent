import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-001 (specs/001-goals/spec.md, section 6, API criteria 1-8).

type Goal = { id: string; habitId: string; period: string; targetCount: number };
type ApiResponse = { status: number; body: { data: unknown; error: unknown } };

const UNKNOWN_ID = "does-not-exist";

const listGoals = () => api().get("/api/goals").set(auth());
const postGoal = (body: object) => api().post("/api/goals").set(auth()).send(body);
const putGoal = (id: string, body: object) => api().put(`/api/goals/${id}`).set(auth()).send(body);
const deleteGoal = (id: string) => api().delete(`/api/goals/${id}`).set(auth());

function expectError(res: ApiResponse, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body).toMatchObject({ data: null, error: { code, message: expect.any(String) } });
}

/** Asserts that GET returns exactly the given goals. */
async function expectGoals(expected: Partial<Goal>[]) {
  const res = await listGoals();
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  expect(res.body.data).toHaveLength(expected.length);
  expect(res.body.data).toEqual(expect.arrayContaining(expected.map((g) => expect.objectContaining(g))));
}

async function createGoal(habitId: string, period: string, targetCount: number): Promise<Goal> {
  const res = await postGoal({ habitId, period, targetCount });
  expect(res.status).toBe(201);
  return res.body.data as Goal;
}

describe("SPEC-001 goals API", () => {
  beforeEach(resetDb);

  describe("AC1: create and list", () => {
    it("AC1: GET returns an empty list when there are no goals", async () => {
      await createHabit("Run");
      await expectGoals([]);
    });

    it("AC1: creates a weekly goal with 201 and GET returns it", async () => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({
        id: expect.any(String),
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      await expectGoals([{ id: res.body.data.id, habitId: habit.id, period: "WEEKLY", targetCount: 3 }]);
    });

    it("AC1: GET returns the goals of all habits", async () => {
      const run = await createHabit("Run");
      const read = await createHabit("Read");
      await createGoal(run.id, "WEEKLY", 3);
      await createGoal(read.id, "MONTHLY", 12);
      await expectGoals([
        { habitId: run.id, period: "WEEKLY", targetCount: 3 },
        { habitId: read.id, period: "MONTHLY", targetCount: 12 },
      ]);
    });
  });

  describe("AC2: target validation", () => {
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
      await expectGoals([]);
    });

    it.each([
      ["WEEKLY", 1],
      ["WEEKLY", 7],
      ["MONTHLY", 1],
      ["MONTHLY", 31],
    ])("AC2: accepts %s boundary target %s with 201", async (period, targetCount) => {
      const habit = await createHabit("Run");
      const res = await postGoal({ habitId: habit.id, period, targetCount });
      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ habitId: habit.id, period, targetCount });
    });
  });

  describe("AC3: period validation", () => {
    it.each([["DAILY"], ["weekly"], [""], [undefined]])("AC3: rejects period %j with 400", async (period) => {
      const habit = await createHabit("Run");
      expectError(await postGoal({ habitId: habit.id, period, targetCount: 3 }), 400, "VALIDATION_ERROR");
      await expectGoals([]);
    });
  });

  describe("AC4: habit checks", () => {
    it("AC4: rejects a non-existent habit with 404", async () => {
      expectError(
        await postGoal({ habitId: UNKNOWN_ID, period: "WEEKLY", targetCount: 3 }),
        404,
        "HABIT_NOT_FOUND"
      );
    });

    it("AC4: rejects a second goal for the same habit with 409 and keeps the first", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      expectError(await postGoal({ habitId: habit.id, period: "MONTHLY", targetCount: 10 }), 409, "GOAL_EXISTS");
      await expectGoals([{ id: goal.id, period: "WEEKLY", targetCount: 3 }]);
    });
  });

  describe("AC5: update", () => {
    it.each([
      ["target only", { targetCount: 5 }, { period: "WEEKLY", targetCount: 5 }],
      ["period only", { period: "MONTHLY" }, { period: "MONTHLY", targetCount: 3 }],
      ["period and target", { period: "MONTHLY", targetCount: 20 }, { period: "MONTHLY", targetCount: 20 }],
    ])("AC5: PUT changes %s with 200", async (_name, body, expected) => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      const res = await putGoal(goal.id, body);

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, habitId: habit.id, ...expected });
      await expectGoals([{ id: goal.id, habitId: habit.id, ...expected }]);
    });

    it.each([
      ["period WEEKLY on MONTHLY 20", "MONTHLY", 20, { period: "WEEKLY" }],
      ["target 8 on WEEKLY 3", "WEEKLY", 3, { targetCount: 8 }],
      ["target 2.5 on WEEKLY 3", "WEEKLY", 3, { targetCount: 2.5 }],
      ["target 32 on MONTHLY 20", "MONTHLY", 20, { targetCount: 32 }],
      ["an invalid period", "WEEKLY", 3, { period: "DAILY" }],
    ])("AC5: PUT rejects %s with 400 and keeps the goal", async (_name, period, targetCount, body) => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, period, targetCount);
      expectError(await putGoal(goal.id, body), 400, "VALIDATION_ERROR");
      await expectGoals([{ id: goal.id, period, targetCount }]);
    });
  });

  describe("AC6: delete and unknown ids", () => {
    it("AC6: DELETE returns 200 and removes only that goal", async () => {
      const run = await createHabit("Run");
      const read = await createHabit("Read");
      const goal = await createGoal(run.id, "WEEKLY", 3);
      const other = await createGoal(read.id, "MONTHLY", 12);

      const res = await deleteGoal(goal.id);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: { success: true }, error: null });
      await expectGoals([{ id: other.id }]);
    });

    it("AC6: PUT with an unknown id returns 404", async () => {
      expectError(await putGoal(UNKNOWN_ID, { targetCount: 3 }), 404, "GOAL_NOT_FOUND");
    });

    it("AC6: DELETE with an unknown id returns 404", async () => {
      expectError(await deleteGoal(UNKNOWN_ID), 404, "GOAL_NOT_FOUND");
    });
  });

  describe("AC7: habit lifecycle", () => {
    it("AC7: deleting a habit removes its goal", async () => {
      const habit = await createHabit("Run");
      await createGoal(habit.id, "WEEKLY", 3);
      const res = await api().delete(`/api/habits/${habit.id}`).set(auth());
      expect(res.status).toBe(200);
      await expectGoals([]);
    });

    it("AC7: archiving a habit keeps its goal", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);
      const res = await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: true });
      expect(res.status).toBe(200);
      await expectGoals([{ id: goal.id, habitId: habit.id, period: "WEEKLY", targetCount: 3 }]);
    });
  });

  describe("AC8: authentication", () => {
    it("AC8: GET without a token returns 401", async () => {
      expectError(await api().get("/api/goals"), 401, "UNAUTHORIZED");
    });

    it("AC8: POST without a token returns 401", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").send({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
      expectError(res, 401, "UNAUTHORIZED");
    });

    it("AC8: PUT without a token returns 401", async () => {
      expectError(await api().put(`/api/goals/${UNKNOWN_ID}`).send({ targetCount: 3 }), 401, "UNAUTHORIZED");
    });

    it("AC8: DELETE without a token returns 401", async () => {
      expectError(await api().delete(`/api/goals/${UNKNOWN_ID}`), 401, "UNAUTHORIZED");
    });
  });
});
