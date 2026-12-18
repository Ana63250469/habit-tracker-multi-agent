// Self-check written by the BASELINE agent for SPEC-001 (API acceptance criteria, section 6).
// This is NOT the protected acceptance suite (tests/acceptance/, written by the tester agent):
// the baseline run has no tester, so it verifies its own work here.
// Keep this in mind when comparing `tests_passed` in runs/metrics.csv between runs.
// (The file kept its working name because the baseline role may not delete or move files.)
import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit, prisma } from "./support/helpers";

const post = (body: unknown) => api().post("/api/goals").set(auth()).send(body as object);

describe("SPEC-001 goals API (baseline self-check)", () => {
  beforeEach(resetDb);

  it("1. POST a valid weekly goal -> 201; GET returns it", async () => {
    const habit = await createHabit("Run");
    const res = await post({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ habitId: habit.id, period: "WEEKLY", targetCount: 3 });
    expect(res.body.error).toBeNull();

    const list = await api().get("/api/goals").set(auth());
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(res.body.data.id);
  });

  it("2. target validation and boundaries", async () => {
    for (const [period, bad] of [
      ["WEEKLY", [0, 8, 2.5, undefined]],
      ["MONTHLY", [0, 32]],
    ] as const) {
      for (const targetCount of bad) {
        const habit = await createHabit(`h-${period}-${targetCount}`);
        const res = await post({ habitId: habit.id, period, targetCount });
        expect([period, targetCount, res.status]).toEqual([period, targetCount, 400]);
        expect(res.body.error.code).toBe("VALIDATION_ERROR");
      }
    }
    for (const [period, good] of [
      ["WEEKLY", [1, 7]],
      ["MONTHLY", [1, 31]],
    ] as const) {
      for (const targetCount of good) {
        const habit = await createHabit(`ok-${period}-${targetCount}`);
        const res = await post({ habitId: habit.id, period, targetCount });
        expect([period, targetCount, res.status]).toEqual([period, targetCount, 201]);
      }
    }
  });

  it("2b. validation messages match the spec", async () => {
    const a = await createHabit("a");
    expect((await post({ habitId: a.id, period: "WEEKLY", targetCount: 2.5 })).body.error.message).toBe(
      "Enter a whole number"
    );
    expect((await post({ habitId: a.id, period: "WEEKLY", targetCount: 8 })).body.error.message).toBe(
      "Weekly goal must be between 1 and 7"
    );
    expect((await post({ habitId: a.id, period: "MONTHLY", targetCount: 32 })).body.error.message).toBe(
      "Monthly goal must be between 1 and 31"
    );
  });

  it("3. invalid or missing period -> 400", async () => {
    const habit = await createHabit("Run");
    expect((await post({ habitId: habit.id, period: "DAILY", targetCount: 3 })).status).toBe(400);
    expect((await post({ habitId: habit.id, targetCount: 3 })).status).toBe(400);
  });

  it("4. unknown habit -> 404; habit with a goal -> 409", async () => {
    const missing = await post({ habitId: "does-not-exist", period: "WEEKLY", targetCount: 3 });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("HABIT_NOT_FOUND");

    const habit = await createHabit("Run");
    expect((await post({ habitId: habit.id, period: "WEEKLY", targetCount: 3 })).status).toBe(201);
    const dup = await post({ habitId: habit.id, period: "MONTHLY", targetCount: 5 });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("GOAL_EXISTS");
  });

  it("5. PUT updates; PUT validates the resulting goal", async () => {
    const habit = await createHabit("Run");
    const goal = (await post({ habitId: habit.id, period: "MONTHLY", targetCount: 20 })).body.data;

    const ok = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ targetCount: 12 });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ period: "MONTHLY", targetCount: 12 });

    const both = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "WEEKLY", targetCount: 3 });
    expect(both.status).toBe(200);
    expect(both.body.data).toMatchObject({ period: "WEEKLY", targetCount: 3 });

    const back = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "MONTHLY", targetCount: 20 });
    expect(back.status).toBe(200);
    const bad = await api().put(`/api/goals/${goal.id}`).set(auth()).send({ period: "WEEKLY" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toBe("Weekly goal must be between 1 and 7");
    // nothing was saved
    expect((await api().get("/api/goals").set(auth())).body.data[0]).toMatchObject({
      period: "MONTHLY",
      targetCount: 20,
    });
  });

  it("6. DELETE removes the goal; unknown id -> 404", async () => {
    const habit = await createHabit("Run");
    const goal = (await post({ habitId: habit.id, period: "WEEKLY", targetCount: 3 })).body.data;

    const del = await api().delete(`/api/goals/${goal.id}`).set(auth());
    expect(del.status).toBe(200);
    expect(del.body.data).toEqual({ success: true });
    expect((await api().get("/api/goals").set(auth())).body.data).toEqual([]);

    const delAgain = await api().delete(`/api/goals/${goal.id}`).set(auth());
    expect(delAgain.status).toBe(404);
    expect(delAgain.body.error.code).toBe("GOAL_NOT_FOUND");
    const putMissing = await api().put("/api/goals/nope").set(auth()).send({ targetCount: 2 });
    expect(putMissing.status).toBe(404);
    expect(putMissing.body.error.code).toBe("GOAL_NOT_FOUND");
  });

  it("7. deleting a habit removes its goal; archiving keeps it", async () => {
    const run = await createHabit("Run");
    const read = await createHabit("Read");
    await post({ habitId: run.id, period: "WEEKLY", targetCount: 3 });
    await post({ habitId: read.id, period: "MONTHLY", targetCount: 10 });

    await api().delete(`/api/habits/${run.id}`).set(auth());
    let goals = (await api().get("/api/goals").set(auth())).body.data;
    expect(goals.map((g: { habitId: string }) => g.habitId)).toEqual([read.id]);

    await api().put(`/api/habits/${read.id}`).set(auth()).send({ archived: true });
    goals = (await api().get("/api/goals").set(auth())).body.data;
    expect(goals.map((g: { habitId: string }) => g.habitId)).toEqual([read.id]);
    expect(await prisma.goal.count()).toBe(1);
  });

  it("8. no token -> 401 on every endpoint", async () => {
    expect((await api().get("/api/goals")).status).toBe(401);
    expect((await api().post("/api/goals").send({ habitId: "x", period: "WEEKLY", targetCount: 1 })).status).toBe(401);
    expect((await api().put("/api/goals/x").send({ targetCount: 1 })).status).toBe(401);
    expect((await api().delete("/api/goals/x")).status).toBe(401);
  });
});
