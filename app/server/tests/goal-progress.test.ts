import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "./support/helpers";

const REF = "2026-11-24";

const getProgress = (query: string) => api().get(`/api/goals/progress${query}`).set(auth());

async function progress(date = REF) {
  const res = await getProgress(`?date=${date}`);
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  return res.body.data;
}

async function setGoal(habitId: string, period: string, targetCount: number): Promise<string> {
  const res = await api().post("/api/goals").set(auth()).send({ habitId, period, targetCount });
  expect(res.status).toBe(201);
  return res.body.data.id;
}

async function log(habitId: string, ...dates: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const date of dates) {
    const res = await api().post("/api/entries").set(auth()).send({ habitId, date });
    expect(res.status).toBe(201);
    ids.push(res.body.data.id);
  }
  return ids;
}

const updateHabit = (id: string, body: object) => api().put(`/api/habits/${id}`).set(auth()).send(body);

describe("goal progress API", () => {
  let habitId: string;

  beforeEach(async () => {
    await resetDb();
    habitId = (await createHabit("Run")).id;
  });

  it("AC1: weekly progress counts every entry, also on the same date", async () => {
    await log(habitId, "2026-11-23", "2026-11-23");
    const goalId = await setGoal(habitId, "WEEKLY", 3);
    expect(await progress()).toEqual([
      {
        goalId,
        habitId,
        period: "WEEKLY",
        targetCount: 3,
        periodStart: "2026-11-23",
        periodEnd: "2026-11-29",
        completedCount: 2,
        remainingCount: 1,
        percentage: 66,
        achieved: false,
        streakCount: 0,
      },
    ]);
  });

  it("AC2: monthly progress", async () => {
    await setGoal(habitId, "MONTHLY", 4);
    await log(habitId, "2026-11-02", "2026-11-28");
    expect(await progress()).toMatchObject([
      {
        period: "MONTHLY",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        completedCount: 2,
        remainingCount: 2,
        percentage: 50,
        achieved: false,
      },
    ]);
  });

  it("AC3: zero, reached and exceeded targets", async () => {
    await setGoal(habitId, "WEEKLY", 2);
    const zero = { completedCount: 0, remainingCount: 2, percentage: 0, achieved: false };
    expect(await progress()).toMatchObject([zero]);
    await log(habitId, REF, REF);
    const reached = { completedCount: 2, remainingCount: 0, percentage: 100, achieved: true };
    expect(await progress()).toMatchObject([reached]);
    await log(habitId, REF);
    expect(await progress()).toMatchObject([{ ...reached, completedCount: 3 }]);
  });

  it.each([
    ["AC4", "WEEKLY", REF, "2026-11-23", "2026-11-29", "2026-11-22", "2026-11-30"],
    ["AC4 (Monday)", "WEEKLY", "2026-11-23", "2026-11-23", "2026-11-29", "2026-11-22", "2026-11-30"],
    ["AC4 (Sunday)", "WEEKLY", "2026-11-29", "2026-11-23", "2026-11-29", "2026-11-22", "2026-11-30"],
    ["AC5", "MONTHLY", REF, "2026-11-01", "2026-11-30", "2026-10-31", "2026-12-01"],
    ["AC5 (leap year)", "MONTHLY", "2028-02-10", "2028-02-01", "2028-02-29", "2028-01-31", "2028-03-01"],
    ["AC5 (new year)", "WEEKLY", "2027-01-01", "2026-12-28", "2027-01-03", "2026-12-27", "2027-01-04"],
  ])("%s: %s bounds for %s", async (_ac, period, date, periodStart, periodEnd, before, after) => {
    await setGoal(habitId, period, 5);
    await log(habitId, before, periodStart, periodEnd, after);
    expect(await progress(date)).toMatchObject([{ periodStart, periodEnd, completedCount: 2 }]);
  });

  it("AC6: only active habits with goals, in habit order, with independent counts", async () => {
    expect(await progress()).toEqual([]);
    const read = (await createHabit("Read")).id;
    const old = (await createHabit("Old", { archived: true })).id;
    await createHabit("No goal");
    for (const id of [habitId, read, old]) await setGoal(id, "WEEKLY", 3);
    await log(habitId, REF);
    await log(read, REF, REF);
    await updateHabit(habitId, { sortOrder: 9 });
    expect(await progress()).toMatchObject([
      { habitId: read, completedCount: 2 },
      { habitId, completedCount: 1 },
    ]);
  });

  it("AC7: follows entry and goal changes", async () => {
    const goalId = await setGoal(habitId, "WEEKLY", 2);
    const [first] = await log(habitId, REF, "2026-11-02");
    expect(await progress()).toMatchObject([{ completedCount: 1, percentage: 50 }]);

    await api().put(`/api/entries/${first}`).set(auth()).send({ notes: "x", time: "10:00" });
    expect(await progress()).toMatchObject([{ completedCount: 1 }]);

    await api().put(`/api/goals/${goalId}`).set(auth()).send({ period: "MONTHLY", targetCount: 4 });
    expect(await progress()).toMatchObject([{ period: "MONTHLY", completedCount: 2, percentage: 50 }]);

    await api().delete(`/api/entries/${first}`).set(auth());
    expect(await progress()).toMatchObject([{ completedCount: 1, percentage: 25 }]);
  });

  it("AC8: archiving, unarchiving, goal removal and habit deletion", async () => {
    const goalId = await setGoal(habitId, "WEEKLY", 2);
    const read = (await createHabit("Read")).id;
    await setGoal(read, "WEEKLY", 2);
    await log(habitId, REF);

    await updateHabit(habitId, { archived: true });
    expect(await progress()).toMatchObject([{ habitId: read }]);
    await updateHabit(habitId, { archived: false });
    expect(await progress()).toMatchObject([{ habitId, completedCount: 1 }, { habitId: read }]);

    await api().delete(`/api/goals/${goalId}`).set(auth());
    expect(await progress()).toMatchObject([{ habitId: read }]);
    await api().delete(`/api/habits/${read}`).set(auth());
    expect(await progress()).toEqual([]);
  });

  it.each([
    "",
    "?date=",
    "?date=24-11-2026",
    "?date=2026-11-24T00:00:00Z",
    "?date=2026-02-30",
    "?date=2027-02-29",
    "?date=2026-13-01",
    "?date=2026-11-24&date=2026-11-25",
    "?date[x]=2026-11-24",
    "?date=0000-12-31",
    "?date=9999-12-27",
    "?date=9999-12-31",
    "?date=10000-01-01",
  ])("AC9: rejects query '%s'", async (query) => {
    const res = await getProgress(query);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      data: null,
      error: { code: "VALIDATION_ERROR", message: "Enter a valid date in YYYY-MM-DD format" },
    });
  });

  it.each([
    ["2028-02-29", "2028-02-28", "2028-03-05"],
    ["0001-01-01", "0001-01-01", "0001-01-07"],
    ["9999-12-26", "9999-12-20", "9999-12-26"],
  ])("AC9: accepts %s", async (date, periodStart, periodEnd) => {
    await setGoal(habitId, "WEEKLY", 1);
    expect(await progress(date)).toMatchObject([{ periodStart, periodEnd }]);
  });

  it("AC10: requires a token before validating the date", async () => {
    expect((await api().get(`/api/goals/progress?date=${REF}`)).status).toBe(401);
    expect((await api().get("/api/goals/progress")).status).toBe(401);
  });
});
