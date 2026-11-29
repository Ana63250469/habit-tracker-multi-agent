import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// SPEC-001: Habit Goals — API acceptance criteria (section 6, API).
// Black-box only: everything goes through the HTTP API via api().

type Period = "WEEKLY" | "MONTHLY";

interface GoalBody {
  habitId: string;
  period: Period;
  targetCount: number;
}

// Creates a goal through the API and asserts it succeeded.
async function createGoal(habitId: string, period: Period, targetCount: number) {
  const res = await api().post("/api/goals").set(auth()).send({ habitId, period, targetCount });
  expect(res.status).toBe(201);
  expect(res.body.error).toBeNull();
  return res.body.data as { id: string; habitId: string; period: Period; targetCount: number };
}

describe("SPEC-001 habit goals API", () => {
  beforeEach(resetDb);

  // -------------------------------------------------------------------------
  // Criterion 1: POST a valid weekly goal → 201; GET returns it.
  // -------------------------------------------------------------------------
  describe("AC1: POST a valid weekly goal", () => {
    it("AC1: POST /api/goals with valid weekly goal returns 201 and the created Goal", async () => {
      const habit = await createHabit("Run");
      const body: GoalBody = { habitId: habit.id, period: "WEEKLY", targetCount: 3 };

      const res = await api().post("/api/goals").set(auth()).send(body);

      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
      });
      expect(res.body.data.id).toBeTruthy();
    });

    it("AC1: GET /api/goals returns the created weekly goal", async () => {
      const habit = await createHabit("Run");
      const created = await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().get("/api/goals").set(auth());

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        id: created.id,
        habitId: habit.id,
        period: "WEEKLY",
        targetCount: 3,
      });
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 2: target validation.
  //   target 0, 8, 2.5 or missing (weekly) → 400
  //   target 0 or 32 (monthly) → 400
  //   target empty or not a whole number → 400
  //   boundaries 1, 7 (weekly) and 1, 31 (monthly) → 201
  // -------------------------------------------------------------------------
  describe("AC2: targetCount validation", () => {
    const weeklyInvalidTargets: Array<{ label: string; body: Record<string, unknown> }> = [
      { label: "target 0 (weekly)", body: { period: "WEEKLY", targetCount: 0 } },
      { label: "target 8 (weekly)", body: { period: "WEEKLY", targetCount: 8 } },
      { label: "target 2.5 (weekly)", body: { period: "WEEKLY", targetCount: 2.5 } },
      { label: "target missing (weekly)", body: { period: "WEEKLY" } },
      { label: "target empty string (weekly)", body: { period: "WEEKLY", targetCount: "" } },
      { label: "target not a number (weekly)", body: { period: "WEEKLY", targetCount: "abc" } },
      { label: "target null (weekly)", body: { period: "WEEKLY", targetCount: null } },
    ];

    it.each(weeklyInvalidTargets)("AC2: POST with $label returns 400 VALIDATION_ERROR", async ({ body }) => {
      const habit = await createHabit("Run");
      const res = await api()
        .post("/api/goals")
        .set(auth())
        .send({ habitId: habit.id, ...body });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    const monthlyInvalidTargets: Array<{ label: string; body: Record<string, unknown> }> = [
      { label: "target 0 (monthly)", body: { period: "MONTHLY", targetCount: 0 } },
      { label: "target 32 (monthly)", body: { period: "MONTHLY", targetCount: 32 } },
    ];

    it.each(monthlyInvalidTargets)("AC2: POST with $label returns 400 VALIDATION_ERROR", async ({ body }) => {
      const habit = await createHabit("Run");
      const res = await api()
        .post("/api/goals")
        .set(auth())
        .send({ habitId: habit.id, ...body });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC2: POST with target 2.5 on monthly returns 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");
      const res = await api()
        .post("/api/goals")
        .set(auth())
        .send({ habitId: habit.id, period: "MONTHLY", targetCount: 2.5 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    const validBoundaries: Array<{ label: string; period: Period; targetCount: number }> = [
      { label: "weekly boundary 1", period: "WEEKLY", targetCount: 1 },
      { label: "weekly boundary 7", period: "WEEKLY", targetCount: 7 },
      { label: "monthly boundary 1", period: "MONTHLY", targetCount: 1 },
      { label: "monthly boundary 31", period: "MONTHLY", targetCount: 31 },
    ];

    it.each(validBoundaries)("AC2: POST with $label returns 201", async ({ period, targetCount }) => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period, targetCount });

      expect(res.status).toBe(201);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ habitId: habit.id, period, targetCount });
    });

    it("AC2: invalid POST saves nothing", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period: "WEEKLY", targetCount: 8 });
      expect(res.status).toBe(400);

      const goals = await api().get("/api/goals").set(auth());
      expect(goals.body.data).toHaveLength(0);
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 3: POST with invalid or missing period → 400.
  // -------------------------------------------------------------------------
  describe("AC3: period validation", () => {
    it("AC3: POST with invalid period returns 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period: "DAILY", targetCount: 3 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC3: POST with empty-string period returns 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period: "", targetCount: 3 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC3: POST with missing period returns 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, targetCount: 3 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("AC3: POST with non-string period returns 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");
      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period: 7, targetCount: 3 });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 4: POST for non-existent habit → 404 HABIT_NOT_FOUND;
  //              POST for habit that already has a goal → 409 GOAL_EXISTS.
  // -------------------------------------------------------------------------
  describe("AC4: habit existence and one goal per habit", () => {
    it("AC4: POST for a non-existent habit returns 404 HABIT_NOT_FOUND", async () => {
      const res = await api()
        .post("/api/goals")
        .set(auth())
        .send({ habitId: "nonexistent-habit-id", period: "WEEKLY", targetCount: 3 });

      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("HABIT_NOT_FOUND");
    });

    it("AC4: POST for a habit that already has a goal returns 409 GOAL_EXISTS", async () => {
      const habit = await createHabit("Run");
      await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period: "MONTHLY", targetCount: 5 });

      expect(res.status).toBe(409);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("GOAL_EXISTS");

      // original goal is untouched
      const goals = await api().get("/api/goals").set(auth());
      expect(goals.body.data).toHaveLength(1);
      expect(goals.body.data[0]).toMatchObject({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
    });

    it("AC4: one habit has at most one goal; two habits can each have a goal", async () => {
      const run = await createHabit("Run");
      const read = await createHabit("Read");
      await createGoal(run.id, "WEEKLY", 3);

      const duplicate = await api().post("/api/goals").set(auth()).send({ habitId: run.id, period: "WEEKLY", targetCount: 1 });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.error.code).toBe("GOAL_EXISTS");

      const other = await api().post("/api/goals").set(auth()).send({ habitId: read.id, period: "MONTHLY", targetCount: 10 });
      expect(other.status).toBe(201);

      const goals = await api().get("/api/goals").set(auth());
      expect(goals.body.data).toHaveLength(2);
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 5: PUT changes period and/or target → 200;
  //              validation applies to the resulting goal.
  // -------------------------------------------------------------------------
  describe("AC5: PUT /api/goals/:id", () => {
    it("AC5: PUT changes targetCount only → 200, period unchanged", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ targetCount: 5 });

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, habitId: habit.id, period: "WEEKLY", targetCount: 5 });
    });

    it("AC5: PUT changes period only → 200, targetCount unchanged", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "MONTHLY" });

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toMatchObject({ id: goal.id, period: "MONTHLY", targetCount: 3 });
    });

    it("AC5: PUT changes period and targetCount together → 200", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "MONTHLY", targetCount: 12 });

      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: goal.id, period: "MONTHLY", targetCount: 12 });

      const fetched = await api().get("/api/goals").set(auth());
      expect(fetched.body.data[0]).toMatchObject({ period: "MONTHLY", targetCount: 12 });
    });

    it("AC5: PUT {period:'WEEKLY'} on MONTHLY 20 returns 400 VALIDATION_ERROR", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "MONTHLY", 20);

      const res = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "WEEKLY" });

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");

      // nothing changed
      const fetched = await api().get("/api/goals").set(auth());
      expect(fetched.body.data[0]).toMatchObject({ period: "MONTHLY", targetCount: 20 });
    });

    it("AC5: PUT validation applies to the resulting goal (period change makes target invalid)", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "MONTHLY", 20);

      // MONTHLY 20 alone is valid, but WEEKLY 20 is not; combined change must fail.
      const res = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "WEEKLY" });
      expect(res.status).toBe(400);

      // target out of range for resulting period
      const res2 = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "WEEKLY", targetCount: 8 });
      expect(res2.status).toBe(400);
      expect(res2.body.error.code).toBe("VALIDATION_ERROR");
    });

    it.each([
      { label: "targetCount 0", body: { targetCount: 0 } },
      { label: "targetCount above range", body: { targetCount: 32 } },
      { label: "targetCount 2.5", body: { targetCount: 2.5 } },
      { label: "targetCount not a number", body: { targetCount: "abc" } },
      { label: "invalid period", body: { period: "DAILY" } },
    ])("AC5: PUT with $label returns 400 VALIDATION_ERROR", async ({ body }) => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "MONTHLY", 20);

      const res = await api().put(`/api/goals/${goal.id}`).set(auth()).send(body);

      expect(res.status).toBe(400);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 6: DELETE → 200 {success:true} and goal is gone;
  //              PUT or DELETE an unknown id → 404 GOAL_NOT_FOUND.
  // -------------------------------------------------------------------------
  describe("AC6: DELETE /api/goals/:id", () => {
    it("AC6: DELETE returns 200 {success:true} and the goal is gone", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      const res = await api().delete(`/api/goals/${goal.id}`).set(auth());

      expect(res.status).toBe(200);
      expect(res.body.error).toBeNull();
      expect(res.body.data).toEqual({ success: true });

      const goals = await api().get("/api/goals").set(auth());
      expect(goals.body.data).toHaveLength(0);

      // a habit without a goal can get a new goal again
      const recreated = await api().post("/api/goals").set(auth()).send({ habitId: habit.id, period: "MONTHLY", targetCount: 10 });
      expect(recreated.status).toBe(201);
    });

    it("AC6: DELETE unknown id returns 404 GOAL_NOT_FOUND", async () => {
      const res = await api().delete("/api/goals/nonexistent-goal-id").set(auth());

      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("GOAL_NOT_FOUND");
    });

    it("AC6: PUT unknown id returns 404 GOAL_NOT_FOUND", async () => {
      const res = await api().put("/api/goals/nonexistent-goal-id").set(auth()).send({ targetCount: 2 });

      expect(res.status).toBe(404);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBe("GOAL_NOT_FOUND");
    });

    it("AC6: DELETE twice → second call returns 404 GOAL_NOT_FOUND", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      const first = await api().delete(`/api/goals/${goal.id}`).set(auth());
      expect(first.status).toBe(200);

      const second = await api().delete(`/api/goals/${goal.id}`).set(auth());
      expect(second.status).toBe(404);
      expect(second.body.error.code).toBe("GOAL_NOT_FOUND");
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 7: deleting a habit removes its goal; archiving keeps it.
  // -------------------------------------------------------------------------
  describe("AC7: habit deletion and archiving", () => {
    it("AC7: deleting a habit removes its goal", async () => {
      const habit = await createHabit("Run");
      await createGoal(habit.id, "WEEKLY", 3);

      const before = await api().get("/api/goals").set(auth());
      expect(before.body.data).toHaveLength(1);

      const del = await api().delete(`/api/habits/${habit.id}`).set(auth());
      expect(del.status).toBe(200);

      const after = await api().get("/api/goals").set(auth());
      expect(after.status).toBe(200);
      expect(after.body.data).toHaveLength(0);
    });

    it("AC7: archiving a habit keeps its goal; it reappears after unarchiving", async () => {
      const habit = await createHabit("Run");
      const goal = await createGoal(habit.id, "WEEKLY", 3);

      // archive
      const archive = await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: true });
      expect(archive.status).toBe(200);

      const whileArchived = await api().get("/api/goals").set(auth());
      expect(whileArchived.status).toBe(200);
      expect(whileArchived.body.data).toHaveLength(1);
      expect(whileArchived.body.data[0]).toMatchObject({ id: goal.id, habitId: habit.id, period: "WEEKLY", targetCount: 3 });

      // unarchive
      const unarchive = await api().put(`/api/habits/${habit.id}`).set(auth()).send({ archived: false });
      expect(unarchive.status).toBe(200);

      const afterUnarchive = await api().get("/api/goals").set(auth());
      expect(afterUnarchive.body.data).toHaveLength(1);
      expect(afterUnarchive.body.data[0]).toMatchObject({ id: goal.id, habitId: habit.id, period: "WEEKLY", targetCount: 3 });
    });

    it("AC7: GET /api/goals includes goals of archived habits", async () => {
      const run = await createHabit("Run");
      const old = await createHabit("Old");
      await createGoal(run.id, "WEEKLY", 3);
      await createGoal(old.id, "MONTHLY", 10);
      // archive after the goal exists
      const archive = await api().put(`/api/habits/${old.id}`).set(auth()).send({ archived: true });
      expect(archive.status).toBe(200);

      const res = await api().get("/api/goals").set(auth());

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      const habitIds = res.body.data.map((g: { habitId: string }) => g.habitId).sort();
      expect(habitIds).toEqual([run.id, old.id].sort());
    });
  });

  // -------------------------------------------------------------------------
  // Criterion 8: any goals endpoint without a token → 401.
  // -------------------------------------------------------------------------
  describe("AC8: authentication required", () => {
    it("AC8: GET /api/goals without token returns 401", async () => {
      const res = await api().get("/api/goals");
      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBeTruthy();
    });

    it("AC8: POST /api/goals without token returns 401", async () => {
      const res = await api().post("/api/goals").send({ habitId: "x", period: "WEEKLY", targetCount: 1 });
      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBeTruthy();
    });

    it("AC8: PUT /api/goals/:id without token returns 401", async () => {
      const res = await api().put("/api/goals/whatever").send({ targetCount: 1 });
      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBeTruthy();
    });

    it("AC8: DELETE /api/goals/:id without token returns 401", async () => {
      const res = await api().delete("/api/goals/whatever");
      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
      expect(res.body.error.code).toBeTruthy();
    });

    it("AC8: goals endpoints with invalid token return 401", async () => {
      const res = await api().get("/api/goals").set({ Authorization: "Bearer not-a-real-token" });
      expect(res.status).toBe(401);
      expect(res.body.data).toBeNull();
    });
  });
});
