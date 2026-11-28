import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

/**
 * Acceptance tests for SPEC-001 (Habit Goals), section 6 "Acceptance criteria / API".
 * Written test-first: the feature does not exist yet, so every test here must fail
 * until /api/goals is implemented.
 *
 * Black box only: everything goes through the HTTP API via api(); nothing is imported
 * from src/.
 */

/** An id that is syntactically fine but belongs to no record. */
const UNKNOWN_ID = "ckxxxxxxxxxxxxxxxxxxxxxx";

type GoalBody = { habitId?: string; period?: unknown; targetCount?: unknown };

const postGoal = (body: GoalBody) => api().post("/api/goals").set(auth()).send(body);
const putGoal = (id: string, body: Record<string, unknown>) =>
  api().put(`/api/goals/${id}`).set(auth()).send(body);
const getGoals = () => api().get("/api/goals").set(auth());

/** Creates a habit plus a goal for it through the API and returns both. */
async function createHabitWithGoal(name: string, period: "WEEKLY" | "MONTHLY", targetCount: number) {
  const habit = await createHabit(name);
  const res = await postGoal({ habitId: habit.id, period, targetCount });
  if (res.status !== 201) {
    throw new Error(`goal setup failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { habit, goal: res.body.data as { id: string; habitId: string; period: string; targetCount: number } };
}

describe("SPEC-001 goals API", () => {
  beforeEach(resetDb);

  // ---------------------------------------------------------------- AC1
  describe("AC1: create and read a goal", () => {
    it("AC1: POST a valid weekly goal returns 201 and the created goal", async () => {
      const habit = await createHabit("Run");

      const res = await postGoal({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
      });
      expect(typeof res.body.data.id).toBe("string");
      expect(res.body.data.id.length).toBeGreaterThan(0);
    });

    it("AC1: GET /api/goals returns the goal that was created", async () => {
      const { habit, goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await getGoals();

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        id: goal.id,
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
      });
    });
  });

  // ---------------------------------------------------------------- AC2
  describe("AC2: target validation on POST", () => {
    const invalid: Array<{ label: string; period: "WEEKLY" | "MONTHLY"; targetCount: unknown }> = [
      { label: "weekly target 0", period: "WEEKLY", targetCount: 0 },
      { label: "weekly target 8", period: "WEEKLY", targetCount: 8 },
      { label: "weekly target 2.5", period: "WEEKLY", targetCount: 2.5 },
      { label: "monthly target 0", period: "MONTHLY", targetCount: 0 },
      { label: "monthly target 32", period: "MONTHLY", targetCount: 32 },
    ];

    for (const c of invalid) {
      it(`AC2: rejects ${c.label} with 400 VALIDATION_ERROR`, async () => {
        const habit = await createHabit("Run");

        const res = await postGoal({ habitId: habit.id, period: c.period, targetCount: c.targetCount });

        expect(res.status).toBe(400);
        expect(res.body.data).toBeNull();
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
      });
    }

    it("AC2: rejects a missing target (weekly) with 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");

      const res = await postGoal({ habitId: habit.id, period: "WEEKLY" });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC2: rejects an invalid target without saving anything", async () => {
      const habit = await createHabit("Run");

      await postGoal({ habitId: habit.id, period: "WEEKLY", targetCount: 8 });
      const res = await getGoals();

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    const boundaries: Array<{ period: "WEEKLY" | "MONTHLY"; targetCount: number }> = [
      { period: "WEEKLY", targetCount: 1 },
      { period: "WEEKLY", targetCount: 7 },
      { period: "MONTHLY", targetCount: 1 },
      { period: "MONTHLY", targetCount: 31 },
    ];

    for (const c of boundaries) {
      it(`AC2: accepts boundary ${c.period.toLowerCase()} target ${c.targetCount} with 201`, async () => {
        const habit = await createHabit("Run");

        const res = await postGoal({ habitId: habit.id, period: c.period, targetCount: c.targetCount });

        expect(res.status).toBe(201);
        expect(res.body.error).toBeNull();
        expect(res.body.data).toMatchObject({
          habitId: habit.id,
          period: c.period,
          targetCount: c.targetCount,
        });
      });
    }
  });

  // ---------------------------------------------------------------- AC3
  describe("AC3: period validation on POST", () => {
    it("AC3: rejects an invalid period with 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");

      const res = await postGoal({ habitId: habit.id, period: "DAILY", targetCount: 3 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC3: rejects a missing period with 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");

      const res = await postGoal({ habitId: habit.id, targetCount: 3 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  // ---------------------------------------------------------------- AC4
  describe("AC4: unknown habit and duplicate goal", () => {
    it("AC4: POST for a non-existent habit returns 404 HABIT_NOT_FOUND", async () => {
      const res = await postGoal({ habitId: UNKNOWN_ID, period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("HABIT_NOT_FOUND");
    });

    it("AC4: POST for a habit that already has a goal returns 409 GOAL_EXISTS", async () => {
      const { habit } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await postGoal({ habitId: habit.id, period: "MONTHLY", targetCount: 10 });

      expect(res.status).toBe(409);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("GOAL_EXISTS");
    });

    it("AC4: a rejected duplicate leaves the existing goal unchanged", async () => {
      const { habit } = await createHabitWithGoal("Run", "WEEKLY", 3);

      await postGoal({ habitId: habit.id, period: "MONTHLY", targetCount: 10 });
      const res = await getGoals();

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
    });
  });

  // ---------------------------------------------------------------- AC5
  describe("AC5: updating a goal", () => {
    it("AC5: PUT changing only the target returns 200 with the new target", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await putGoal(goal.id, { targetCount: 5 });

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, period: "WEEKLY", targetCount: 5 });
    });

    it("AC5: PUT changing only the period returns 200 with the new period", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await putGoal(goal.id, { period: "MONTHLY" });

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, period: "MONTHLY", targetCount: 3 });
    });

    it("AC5: PUT changing period and target returns 200 and is persisted", async () => {
      const { habit, goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await putGoal(goal.id, { period: "MONTHLY", targetCount: 12 });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: goal.id, period: "MONTHLY", targetCount: 12 });

      const after = await getGoals();
      expect(after.body.data).toHaveLength(1);
      expect(after.body.data[0]).toMatchObject({ habitId: habit.id, period: "MONTHLY", targetCount: 12 });
    });

    it('AC5: PUT {period: "WEEKLY"} on a MONTHLY 20 goal returns 400 VALIDATION_ERROR', async () => {
      const { goal } = await createHabitWithGoal("Run", "MONTHLY", 20);

      const res = await putGoal(goal.id, { period: "WEEKLY" });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it('AC5: a rejected PUT {period: "WEEKLY"} leaves the MONTHLY 20 goal unchanged', async () => {
      const { goal } = await createHabitWithGoal("Run", "MONTHLY", 20);

      await putGoal(goal.id, { period: "WEEKLY" });
      const res = await getGoals();

      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ id: goal.id, period: "MONTHLY", targetCount: 20 });
    });

    it("AC5: PUT with an out-of-range target for the resulting period returns 400 VALIDATION_ERROR", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await putGoal(goal.id, { targetCount: 8 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC5: PUT with an invalid period returns 400 VALIDATION_ERROR", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await putGoal(goal.id, { period: "DAILY" });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC5: PUT MONTHLY 20 together with a valid weekly target returns 200", async () => {
      const { goal } = await createHabitWithGoal("Run", "MONTHLY", 20);

      const res = await putGoal(goal.id, { period: "WEEKLY", targetCount: 5 });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: goal.id, period: "WEEKLY", targetCount: 5 });
    });
  });

  // ---------------------------------------------------------------- AC6
  describe("AC6: deleting a goal and unknown ids", () => {
    it("AC6: DELETE returns 200 { success: true } and the goal is gone", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await api().delete(`/api/goals/${goal.id}`).set(auth());

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toEqual({ success: true });

      const after = await getGoals();
      expect(after.status).toBe(200);
      expect(after.body.data).toEqual([]);
    });

    it("AC6: DELETE only removes the goal, not the habit", async () => {
      const { habit, goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      await api().delete(`/api/goals/${goal.id}`).set(auth());
      const habits = await api().get("/api/habits").set(auth());

      expect(habits.status).toBe(200);
      expect(habits.body.data.map((h: { id: string }) => h.id)).toContain(habit.id);
    });

    it("AC6: PUT an unknown goal id returns 404 GOAL_NOT_FOUND", async () => {
      const res = await putGoal(UNKNOWN_ID, { targetCount: 4 });

      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("GOAL_NOT_FOUND");
    });

    it("AC6: DELETE an unknown goal id returns 404 GOAL_NOT_FOUND", async () => {
      const res = await api().delete(`/api/goals/${UNKNOWN_ID}`).set(auth());

      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("GOAL_NOT_FOUND");
    });

    it("AC6: DELETE an already deleted goal returns 404 GOAL_NOT_FOUND", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);
      await api().delete(`/api/goals/${goal.id}`).set(auth());

      const res = await api().delete(`/api/goals/${goal.id}`).set(auth());

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("GOAL_NOT_FOUND");
    });
  });

  // ---------------------------------------------------------------- AC7
  describe("AC7: habit lifecycle", () => {
    it("AC7: deleting a habit removes its goal", async () => {
      const { habit } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const del = await api().delete(`/api/habits/${habit.id}`).set(auth());
      expect(del.status).toBe(200);

      const res = await getGoals();
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it("AC7: deleting one habit keeps the goals of other habits", async () => {
      const first = await createHabitWithGoal("Run", "WEEKLY", 3);
      const second = await createHabitWithGoal("Read", "MONTHLY", 10);

      await api().delete(`/api/habits/${first.habit.id}`).set(auth());

      const res = await getGoals();
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        habitId: second.habit.id,
        period: "MONTHLY",
        targetCount: 10,
      });
    });

    it("AC7: archiving a habit keeps its goal and GET still returns it", async () => {
      const { habit, goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const archived = await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: true });
      expect(archived.status).toBe(200);

      const res = await getGoals();
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        id: goal.id,
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
      });
    });

    it("AC7: the goal is still there after unarchiving the habit", async () => {
      const { habit, goal } = await createHabitWithGoal("Run", "WEEKLY", 3);
      await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: true });

      await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: false });

      const res = await getGoals();
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({ id: goal.id, targetCount: 3 });
    });
  });

  // ---------------------------------------------------------------- AC8
  describe("AC8: authentication", () => {
    it("AC8: GET /api/goals without a token returns 401", async () => {
      const res = await api().get("/api/goals");

      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error).not.toBeNull();
    });

    it("AC8: POST /api/goals without a token returns 401", async () => {
      const habit = await createHabit("Run");

      const res = await api()
        .post("/api/goals")
        .send({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error).not.toBeNull();
    });

    it("AC8: PUT /api/goals/:id without a token returns 401", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await api().put(`/api/goals/${goal.id}`).send({ targetCount: 5 });

      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error).not.toBeNull();
    });

    it("AC8: DELETE /api/goals/:id without a token returns 401", async () => {
      const { goal } = await createHabitWithGoal("Run", "WEEKLY", 3);

      const res = await api().delete(`/api/goals/${goal.id}`);

      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error).not.toBeNull();
    });

    it("AC8: POST /api/goals with an invalid token returns 401", async () => {
      const habit = await createHabit("Run");

      const res = await api()
        .post("/api/goals")
        .set({ Authorization: "Bearer not-a-valid-token" })
        .send({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error).not.toBeNull();
    });
  });
});
