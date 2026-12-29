import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "./support/helpers";

const REF = "2026-11-24"; // week 2026-11-23 – 2026-11-29

async function progress(date = REF) {
  const res = await api().get(`/api/goals/progress?date=${date}`).set(auth());
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  return res.body.data;
}

async function streak(date = REF): Promise<number> {
  const items = await progress(date);
  expect(items).toHaveLength(1);
  return items[0].streakCount;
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

async function put(path: string, body: object) {
  expect((await api().put(`/api/${path}`).set(auth()).send(body)).status).toBe(200);
}

describe("goal streaks API", () => {
  let habitId: string;

  beforeEach(async () => {
    await resetDb();
    habitId = (await createHabit("Run")).id;
  });

  it("AC1: an unfinished selected week keeps the streak and a finished one extends it", async () => {
    await setGoal(habitId, "WEEKLY", 3);
    await log(habitId, "2026-11-09", "2026-11-11", "2026-11-15", "2026-11-16", "2026-11-18", "2026-11-22");
    await log(habitId, "2026-11-23", "2026-11-24");
    expect(await progress()).toMatchObject([{ completedCount: 2, streakCount: 2 }]);
    await log(habitId, "2026-11-29");
    expect(await progress()).toMatchObject([{ completedCount: 3, streakCount: 3 }]);
  });

  it("AC2: a missed week breaks the streak", async () => {
    await setGoal(habitId, "WEEKLY", 1);
    const [, selected] = await log(habitId, "2026-11-10", REF);
    expect(await streak()).toBe(1);
    await api().delete(`/api/entries/${selected}`).set(auth());
    expect(await streak()).toBe(0);
  });

  it("AC3: monthly streak across a leap-year February", async () => {
    await setGoal(habitId, "MONTHLY", 1);
    await log(habitId, "2028-01-31", "2028-02-29");
    expect(await streak("2028-03-01")).toBe(2);
    await log(habitId, "2028-03-31");
    expect(await streak("2028-03-01")).toBe(3);
  });

  it("AC3: monthly streak across a year boundary, from the last day of a month", async () => {
    await setGoal(habitId, "MONTHLY", 1);
    await log(habitId, "2026-11-01", "2026-12-31", "2027-01-01");
    expect(await streak("2027-01-31")).toBe(3);
  });

  it("AC4: weekly streak across a year boundary ignores later weeks", async () => {
    await setGoal(habitId, "WEEKLY", 1);
    await log(habitId, "2026-12-27", "2027-01-03", "2027-01-04");
    expect(await streak("2027-01-01")).toBe(2);
  });

  it("AC5: same-day entries, entries before the goal and independent habits", async () => {
    await log(habitId, "2026-11-17", "2026-11-17");
    const read = (await createHabit("Read")).id;
    await setGoal(habitId, "WEEKLY", 2);
    await setGoal(read, "WEEKLY", 1);
    expect(await progress()).toMatchObject([
      { habitId, streakCount: 1 },
      { habitId: read, streakCount: 0 },
    ]);
  });

  it("AC6: follows entry and goal changes", async () => {
    const goalId = await setGoal(habitId, "WEEKLY", 1);
    const [, middle] = await log(habitId, "2026-11-10", "2026-11-17", "2026-11-24", "2026-11-24");
    expect(await streak()).toBe(3);

    await put(`entries/${middle}`, { notes: "x", time: "10:00" });
    expect(await streak()).toBe(3);

    await put(`goals/${goalId}`, { period: "WEEKLY", targetCount: 2 });
    expect(await streak()).toBe(1);

    await log(habitId, "2026-10-31");
    await put(`goals/${goalId}`, { period: "MONTHLY", targetCount: 1 });
    expect(await streak()).toBe(2);

    await put(`goals/${goalId}`, { period: "WEEKLY", targetCount: 1 });
    await api().delete(`/api/entries/${middle}`).set(auth());
    expect(await streak()).toBe(1);
  });

  it("AC7: archived habits and habits without goals are absent", async () => {
    await createHabit("No goal");
    await setGoal(habitId, "WEEKLY", 1);
    await log(habitId, REF);
    await put(`habits/${habitId}`, { archived: true });
    expect(await progress()).toEqual([]);
    await put(`habits/${habitId}`, { archived: false });
    expect(await progress()).toMatchObject([{ habitId, streakCount: 1 }]);
  });

  it("AC7: authentication and date validation are unchanged", async () => {
    expect((await api().get(`/api/goals/progress?date=${REF}`)).status).toBe(401);
    const res = await api().get("/api/goals/progress?date=2026-02-30").set(auth());
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it.each(["WEEKLY", "MONTHLY"])("stops at the first supported %s period", async (period) => {
    await setGoal(habitId, period, 1);
    expect(await streak("0001-01-01")).toBe(0);
    await log(habitId, "0000-12-31", "0001-01-01");
    expect(await streak("0001-01-01")).toBe(1);
  });
});
