import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-002 (specs/002-progress/spec.md, section 6, AC1-AC10).
// All dates are fixed; 2026-11-24 is a Tuesday.

type Period = "WEEKLY" | "MONTHLY";
type Goal = { id: string; habitId: string; period: Period; targetCount: number };
type Progress = {
  goalId: string;
  habitId: string;
  period: Period;
  targetCount: number;
  periodStart: string;
  periodEnd: string;
  completedCount: number;
  remainingCount: number;
  percentage: number;
  achieved: boolean;
};

const REF = "2026-11-24";
const INVALID_DATE_BODY = {
  data: null,
  error: { code: "VALIDATION_ERROR", message: "Enter a valid date in YYYY-MM-DD format" },
};

const requestProgress = (query: string) => api().get(`/api/goals/progress${query}`).set(auth());

/** Requests progress for a valid date and checks the success format. */
async function getProgress(date = REF): Promise<Progress[]> {
  const res = await requestProgress(`?date=${date}`);
  expect(res.status).toBe(200);
  expect(res.body.error).toBeNull();
  expect(Array.isArray(res.body.data)).toBe(true);
  return res.body.data;
}

/** Requests progress when exactly one goal is expected and returns that item. */
async function getSingleProgress(date = REF): Promise<Progress> {
  const items = await getProgress(date);
  expect(items).toHaveLength(1);
  return items[0];
}

async function addGoal(habitId: string, period: Period, targetCount: number): Promise<Goal> {
  const res = await api().post("/api/goals").set(auth()).send({ habitId, period, targetCount });
  expect(res.status).toBe(201);
  return res.body.data;
}

async function createGoal(period: Period, targetCount: number, habitName = "Run"): Promise<Goal> {
  const habit = await createHabit(habitName);
  return addGoal(habit.id, period, targetCount);
}

/** Logs one entry per date and returns the entry ids. */
async function addEntries(habitId: string, ...dates: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const date of dates) {
    const res = await api().post("/api/entries").set(auth()).send({ habitId, date });
    expect(res.status).toBe(201);
    ids.push(res.body.data.id);
  }
  return ids;
}

async function updateHabit(id: string, body: object) {
  const res = await api().put(`/api/habits/${id}`).set(auth()).send(body);
  expect(res.status).toBe(200);
  return res.body.data;
}

async function updateGoal(id: string, body: object) {
  const res = await api().put(`/api/goals/${id}`).set(auth()).send(body);
  expect(res.status).toBe(200);
}

describe("SPEC-002 goal progress API", () => {
  beforeEach(resetDb);

  describe("AC1: weekly progress", () => {
    it("AC1: weekly target 3 with two entries returns the complete progress item", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, "2026-11-23", "2026-11-25");

      expect(await getSingleProgress()).toMatchObject({
        goalId: goal.id,
        habitId: goal.habitId,
        period: "WEEKLY",
        targetCount: 3,
        periodStart: "2026-11-23",
        periodEnd: "2026-11-29",
        completedCount: 2,
        remainingCount: 1,
        percentage: 66,
        achieved: false,
      });
    });

    it("AC1: two entries on the same date both count", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, REF, REF);

      expect(await getSingleProgress()).toMatchObject({
        completedCount: 2,
        remainingCount: 1,
        percentage: 66,
        achieved: false,
      });
    });
  });

  it("AC2: monthly target 4 with two entries returns 50% and the month's dates", async () => {
    const goal = await createGoal("MONTHLY", 4);
    await addEntries(goal.habitId, "2026-11-05", "2026-11-20");

    expect(await getSingleProgress()).toMatchObject({
      goalId: goal.id,
      habitId: goal.habitId,
      period: "MONTHLY",
      targetCount: 4,
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      completedCount: 2,
      remainingCount: 2,
      percentage: 50,
      achieved: false,
    });
  });

  describe("AC3: zero, reached and exceeded targets", () => {
    it.each<[string, Period, number, number, object]>([
      ["zero entries", "WEEKLY", 3, 0, { remainingCount: 3, percentage: 0, achieved: false }],
      ["zero entries", "MONTHLY", 31, 0, { remainingCount: 31, percentage: 0, achieved: false }],
      ["exactly reaching", "WEEKLY", 3, 3, { remainingCount: 0, percentage: 100, achieved: true }],
      ["exactly reaching", "MONTHLY", 4, 4, { remainingCount: 0, percentage: 100, achieved: true }],
      ["exceeding", "WEEKLY", 3, 4, { remainingCount: 0, percentage: 100, achieved: true }],
      ["exceeding", "MONTHLY", 1, 3, { remainingCount: 0, percentage: 100, achieved: true }],
    ])("AC3: %s a %s target of %i with %i entries", async (_label, period, targetCount, count, expected) => {
      const goal = await createGoal(period, targetCount);
      await addEntries(goal.habitId, ...Array<string>(count).fill(REF));

      expect(await getSingleProgress()).toMatchObject({ targetCount, completedCount: count, ...expected });
    });
  });

  describe("AC4: weekly boundaries", () => {
    it("AC4: entries on both boundaries count and entries just outside do not", async () => {
      const goal = await createGoal("WEEKLY", 7);
      await addEntries(goal.habitId, "2026-11-22", "2026-11-23", "2026-11-29", "2026-11-30");

      expect(await getSingleProgress()).toMatchObject({
        periodStart: "2026-11-23",
        periodEnd: "2026-11-29",
        completedCount: 2,
      });
    });

    it.each([
      ["2026-11-22", 0],
      ["2026-11-23", 1],
      ["2026-11-29", 1],
      ["2026-11-30", 0],
    ])("AC4: a single entry on %s gives completedCount %i", async (date, completedCount) => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, date);
      expect(await getSingleProgress()).toMatchObject({ completedCount });
    });

    it.each([
      ["2026-11-22", "2026-11-16", "2026-11-22"],
      ["2026-11-23", "2026-11-23", "2026-11-29"],
      ["2026-11-29", "2026-11-23", "2026-11-29"],
      ["2026-11-30", "2026-11-30", "2026-12-06"],
    ])("AC4: reference %s belongs to the week %s to %s", async (date, periodStart, periodEnd) => {
      await createGoal("WEEKLY", 3);
      expect(await getSingleProgress(date)).toMatchObject({ periodStart, periodEnd });
    });
  });

  describe("AC5: monthly and year boundaries", () => {
    it.each(["2026-11-01", REF, "2026-11-30"])(
      "AC5: reference %s counts November 1 and 30 but not October 31 or December 1",
      async (date) => {
        const goal = await createGoal("MONTHLY", 10);
        await addEntries(goal.habitId, "2026-10-31", "2026-11-01", "2026-11-30", "2026-11-30", "2026-12-01");

        expect(await getSingleProgress(date)).toMatchObject({
          periodStart: "2026-11-01",
          periodEnd: "2026-11-30",
          completedCount: 3,
        });
      }
    );

    it("AC5: February 2028 runs through February 29", async () => {
      const goal = await createGoal("MONTHLY", 10);
      await addEntries(goal.habitId, "2028-01-31", "2028-02-01", "2028-02-29", "2028-03-01");

      expect(await getSingleProgress("2028-02-10")).toMatchObject({
        periodStart: "2028-02-01",
        periodEnd: "2028-02-29",
        completedCount: 2,
      });
    });

    it("AC5: reference 2027-01-01 uses the week that crosses the year boundary", async () => {
      const goal = await createGoal("WEEKLY", 7);
      await addEntries(goal.habitId, "2026-12-27", "2026-12-28", "2026-12-31", "2027-01-03", "2027-01-04");

      expect(await getSingleProgress("2027-01-01")).toMatchObject({
        periodStart: "2026-12-28",
        periodEnd: "2027-01-03",
        completedCount: 3,
      });
    });
  });

  describe("AC6: which goals appear, order and isolation", () => {
    it("AC6: no goals returns an empty array", async () => {
      const habit = await createHabit("Run");
      await addEntries(habit.id, REF);

      const res = await requestProgress(`?date=${REF}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: [], error: null });
    });

    it("AC6: only active habits with goals appear", async () => {
      const active = await createGoal("WEEKLY", 3, "Run");
      await createHabit("No goal");
      const archived = await createHabit("Old", { archived: true });
      await addGoal(archived.id, "WEEKLY", 3);

      expect((await getProgress()).map((p) => p.goalId)).toEqual([active.id]);
    });

    it("AC6: items are ordered by the habit's sortOrder, not by creation", async () => {
      const a = await createGoal("WEEKLY", 3, "A");
      const b = await createGoal("MONTHLY", 3, "B");
      const c = await createGoal("WEEKLY", 3, "C");
      const order = [c.habitId, a.habitId, b.habitId];
      const res = await api().put("/api/habits/reorder").set(auth()).send({ ids: order });
      expect(res.status).toBe(200);

      expect((await getProgress()).map((p) => p.habitId)).toEqual(order);
    });

    it("AC6: habits with equal sortOrder are ordered by the habit's createdAt", async () => {
      const ids: string[] = [];
      const createdAt: string[] = [];
      for (const name of ["C", "B", "A"]) {
        const habit = await createHabit(name);
        const updated = await updateHabit(habit.id, { sortOrder: 0 });
        ids.push(habit.id);
        createdAt.push(updated.createdAt);
        await new Promise((resolve) => setTimeout(resolve, 5)); // guarantees distinct createdAt values
      }
      expect(new Set(createdAt).size).toBe(3);
      // Goals are created in reverse, so ordering by the goal's createdAt would be wrong.
      for (const id of [...ids].reverse()) await addGoal(id, "WEEKLY", 3);

      expect((await getProgress()).map((p) => p.habitId)).toEqual(ids);
    });

    it("AC6: counts do not leak between habits", async () => {
      const run = await createGoal("WEEKLY", 3, "Run");
      const read = await createGoal("MONTHLY", 4, "Read");
      const swim = await createGoal("WEEKLY", 2, "Swim");
      const noGoal = await createHabit("No goal");
      await addEntries(run.habitId, REF, REF);
      await addEntries(read.habitId, "2026-11-02", REF, REF);
      await addEntries(noGoal.id, REF);

      const items = await getProgress();
      expect(items).toHaveLength(3);
      expect(items[0]).toMatchObject({ goalId: run.id, completedCount: 2, percentage: 66 });
      expect(items[1]).toMatchObject({ goalId: read.id, completedCount: 3, percentage: 75 });
      expect(items[2]).toMatchObject({ goalId: swim.id, completedCount: 0, percentage: 0 });
    });
  });

  describe("AC7: changes to entries and goals", () => {
    it("AC7: adding and deleting an entry changes the next response", async () => {
      const goal = await createGoal("WEEKLY", 3);
      expect(await getSingleProgress()).toMatchObject({ completedCount: 0 });

      const [entryId] = await addEntries(goal.habitId, REF, REF);
      expect(await getSingleProgress()).toMatchObject({ completedCount: 2, remainingCount: 1, percentage: 66 });

      const res = await api().delete(`/api/entries/${entryId}`).set(auth());
      expect(res.status).toBe(200);
      expect(await getSingleProgress()).toMatchObject({ completedCount: 1, remainingCount: 2, percentage: 33 });
    });

    it("AC7: editing an entry's notes and time does not change the count", async () => {
      const goal = await createGoal("WEEKLY", 3);
      const [entryId] = await addEntries(goal.habitId, REF, REF);
      const before = await getSingleProgress();
      expect(before).toMatchObject({ completedCount: 2 });

      const res = await api()
        .put(`/api/entries/${entryId}`)
        .set(auth())
        .send({ time: "08:30", notes: "Easy pace" });
      expect(res.status).toBe(200);
      expect(await getSingleProgress()).toEqual(before);
    });

    it("AC7: changing the goal's target recalculates progress", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, REF, REF);
      expect(await getSingleProgress()).toMatchObject({ targetCount: 3, percentage: 66, achieved: false });

      await updateGoal(goal.id, { targetCount: 2 });
      expect(await getSingleProgress()).toMatchObject({
        goalId: goal.id,
        targetCount: 2,
        completedCount: 2,
        remainingCount: 0,
        percentage: 100,
        achieved: true,
      });
    });

    it("AC7: changing the goal's period recalculates progress", async () => {
      const goal = await createGoal("WEEKLY", 4);
      await addEntries(goal.habitId, "2026-11-02", "2026-11-10", REF);
      expect(await getSingleProgress()).toMatchObject({ period: "WEEKLY", completedCount: 1, percentage: 25 });

      await updateGoal(goal.id, { period: "MONTHLY" });
      expect(await getSingleProgress()).toMatchObject({
        goalId: goal.id,
        period: "MONTHLY",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        completedCount: 3,
        remainingCount: 1,
        percentage: 75,
        achieved: false,
      });
    });

    it("AC7: entries created before the goal count", async () => {
      const habit = await createHabit("Run");
      await addEntries(habit.id, "2026-11-23", REF);
      await addGoal(habit.id, "WEEKLY", 3);

      expect(await getSingleProgress()).toMatchObject({ completedCount: 2, percentage: 66 });
    });
  });

  describe("AC8: archiving and deleting", () => {
    it("AC8: archiving excludes the goal and unarchiving restores it with its progress", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, REF, REF);
      const before = await getSingleProgress();
      expect(before).toMatchObject({ goalId: goal.id, completedCount: 2 });

      await updateHabit(goal.habitId, { archived: true });
      expect(await getProgress()).toEqual([]);

      await updateHabit(goal.habitId, { archived: false });
      expect(await getSingleProgress()).toEqual(before);
    });

    it.each([
      ["removing a goal", (g: Goal) => `/api/goals/${g.id}`],
      ["deleting its habit", (g: Goal) => `/api/habits/${g.habitId}`],
    ])("AC8: %s removes only that goal from progress", async (_label, path) => {
      const goal = await createGoal("WEEKLY", 3, "Run");
      const other = await createGoal("MONTHLY", 4, "Read");
      await addEntries(goal.habitId, REF);
      expect((await getProgress()).map((p) => p.goalId)).toEqual([goal.id, other.id]);

      const res = await api().delete(path(goal)).set(auth());
      expect(res.status).toBe(200);
      expect((await getProgress()).map((p) => p.goalId)).toEqual([other.id]);
    });
  });

  describe("AC9: date validation", () => {
    it.each([
      ["missing date", ""],
      ["empty date", "?date="],
      ["24-11-2026", "?date=24-11-2026"],
      ["2026-02-30", "?date=2026-02-30"],
      ["2026-13-01", "?date=2026-13-01"],
      ["repeated different dates", "?date=2026-11-24&date=2026-11-25"],
      ["repeated identical dates", "?date=2026-11-24&date=2026-11-24"],
      ["non-string date (object)", "?date[value]=2026-11-24"],
      ["non-leap 2026-02-29", "?date=2026-02-29"],
      ["unpadded 2026-1-5", "?date=2026-1-5"],
      ["date with time", "?date=2026-11-24T00:00:00Z"],
      ["year 0000", "?date=0000-12-31"],
      ["five-digit year", "?date=10000-01-01"],
      ["9999-12-31 (week ends in year 10000)", "?date=9999-12-31"],
      ["9999-12-27 (first day of that week)", "?date=9999-12-27"],
    ])("AC9: rejects %s with 400, with and without goals", async (_label, query) => {
      const withoutGoals = await requestProgress(query);
      expect(withoutGoals.status).toBe(400);
      expect(withoutGoals.body).toEqual(INVALID_DATE_BODY);

      // A monthly goal: 9999-12 itself is in range, but the week check must still apply.
      await createGoal("MONTHLY", 4);
      const withGoal = await requestProgress(query);
      expect(withGoal.status).toBe(400);
      expect(withGoal.body).toEqual(INVALID_DATE_BODY);
    });

    it("AC9: accepts 2028-02-29", async () => {
      const goal = await createGoal("MONTHLY", 4);
      await addEntries(goal.habitId, "2028-02-29");
      expect(await getSingleProgress("2028-02-29")).toMatchObject({
        periodStart: "2028-02-01",
        periodEnd: "2028-02-29",
        completedCount: 1,
      });
    });

    it.each([
      ["0001-01-01", "0001-01-01", "0001-01-07", "0001-01-01", "0001-01-31"],
      ["9999-12-26", "9999-12-20", "9999-12-26", "9999-12-01", "9999-12-31"],
    ])("AC9: accepts %s at the edge of the year range", async (date, weekStart, weekEnd, monthStart, monthEnd) => {
      const weekly = await createGoal("WEEKLY", 3, "Run");
      const monthly = await createGoal("MONTHLY", 4, "Read");
      await addEntries(weekly.habitId, weekStart, weekEnd);
      await addEntries(monthly.habitId, monthStart, monthEnd);

      const items = await getProgress(date);
      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({ periodStart: weekStart, periodEnd: weekEnd, completedCount: 2 });
      expect(items[1]).toMatchObject({ periodStart: monthStart, periodEnd: monthEnd, completedCount: 2 });
    });
  });

  describe("AC10: authentication", () => {
    it.each([
      ["a valid date", `?date=${REF}`],
      ["no date", ""],
    ])("AC10: a request without a token and with %s returns 401", async (_label, query) => {
      const res = await api().get(`/api/goals/progress${query}`);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ data: null, error: { code: "UNAUTHORIZED", message: expect.any(String) } });
    });
  });
});
