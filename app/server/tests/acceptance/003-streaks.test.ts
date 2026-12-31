import { describe, it, expect, beforeEach } from "vitest";
import { api, auth, resetDb, createHabit } from "../support/helpers";

// Acceptance tests for SPEC-003 (specs/003-streaks/spec.md, section 5, AC1-AC7).
// All dates are fixed. 2026-11-24 is a Tuesday in the week 2026-11-23 to 2026-11-29.
// The weeks before it start on 2026-11-16, 2026-11-09 and 2026-11-02.

type Period = "WEEKLY" | "MONTHLY";
type Goal = { id: string; habitId: string; period: Period; targetCount: number };
type Progress = {
  goalId: string;
  habitId: string;
  period: Period;
  completedCount: number;
  achieved: boolean;
  streakCount: number;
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

async function deleteEntry(id: string) {
  const res = await api().delete(`/api/entries/${id}`).set(auth());
  expect(res.status).toBe(200);
}

async function updateGoal(id: string, body: object) {
  const res = await api().put(`/api/goals/${id}`).set(auth()).send(body);
  expect(res.status).toBe(200);
}

async function setArchived(habitId: string, archived: boolean) {
  const res = await api().put(`/api/habits/${habitId}`).set(auth()).send({ archived });
  expect(res.status).toBe(200);
}

describe("SPEC-003 goal streaks API", () => {
  beforeEach(resetDb);

  describe("AC1: weekly streak and the selected week", () => {
    it("AC1: two met weeks give 2, and a later entry in the selected week raises it to 3", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, "2026-11-09", "2026-11-11", "2026-11-15");
      await addEntries(goal.habitId, "2026-11-16", "2026-11-18", "2026-11-22");
      await addEntries(goal.habitId, "2026-11-23", "2026-11-24");
      expect(await getSingleProgress()).toMatchObject({ completedCount: 2, achieved: false, streakCount: 2 });

      await addEntries(goal.habitId, "2026-11-29");
      expect(await getSingleProgress()).toMatchObject({ completedCount: 3, achieved: true, streakCount: 3 });
    });

    it("AC1: streakCount is added and all SPEC-002 fields are preserved", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-23", "2026-11-25");

      expect(await getSingleProgress()).toEqual({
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
        streakCount: 1,
      });
    });

    it("AC1: exceeding the target counts each week once", async () => {
      const goal = await createGoal("WEEKLY", 1);
      await addEntries(goal.habitId, "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-23", "2026-11-24");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 2 });
    });

    it("AC1: a streak longer than a year is counted in full", async () => {
      const goal = await createGoal("WEEKLY", 1);
      const dates = Array.from({ length: 60 }, (_, week) =>
        new Date(Date.UTC(2026, 10, 24 - 7 * week)).toISOString().slice(0, 10)
      );
      await addEntries(goal.habitId, ...dates);
      expect(await getSingleProgress()).toMatchObject({ streakCount: 60 });
    });
  });

  describe("AC2: missed periods", () => {
    it("AC2: a met selected week after a missed week gives 1 even if an earlier week succeeded", async () => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, "2026-11-09", "2026-11-10", "2026-11-11");
      await addEntries(goal.habitId, "2026-11-23", "2026-11-24", "2026-11-25");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 1 });
    });

    it.each([
      ["empty", []],
      ["partly complete", ["2026-11-17", "2026-11-18"]],
    ])("AC2: selected week and %s preceding week below target give 0", async (_label, preceding) => {
      const goal = await createGoal("WEEKLY", 3);
      await addEntries(goal.habitId, "2026-11-09", "2026-11-10", "2026-11-11");
      await addEntries(goal.habitId, ...preceding);
      await addEntries(goal.habitId, "2026-11-23", "2026-11-24");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 0 });
    });

    it("AC2: after skipping the selected week, the next missed week ends the streak", async () => {
      const goal = await createGoal("WEEKLY", 1);
      // The week of 2026-11-09 is missed.
      await addEntries(goal.habitId, "2026-11-03", "2026-11-17");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 1 });
    });

    it("AC2: a missed month also breaks a monthly streak", async () => {
      const goal = await createGoal("MONTHLY", 1);
      await addEntries(goal.habitId, "2026-09-15", "2026-11-10");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 1 });
      expect(await getSingleProgress("2026-12-10")).toMatchObject({ streakCount: 1 });
      expect(await getSingleProgress("2027-01-10")).toMatchObject({ streakCount: 0 });
    });
  });

  describe("AC3: monthly streak", () => {
    it("AC3: January 31 and leap day give 2 with March empty, and March 31 raises it to 3", async () => {
      const goal = await createGoal("MONTHLY", 1);
      await addEntries(goal.habitId, "2028-01-31", "2028-02-29");
      expect(await getSingleProgress("2028-03-01")).toMatchObject({
        period: "MONTHLY",
        completedCount: 0,
        streakCount: 2,
      });

      await addEntries(goal.habitId, "2028-03-31");
      expect(await getSingleProgress("2028-03-01")).toMatchObject({ completedCount: 1, streakCount: 3 });
    });

    it("AC3: a monthly streak continues across the year boundary", async () => {
      const goal = await createGoal("MONTHLY", 1);
      await addEntries(goal.habitId, "2026-11-30", "2026-12-31", "2027-01-01");
      expect(await getSingleProgress("2027-01-31")).toMatchObject({ streakCount: 3 });
    });
  });

  describe("AC4: weekly and calendar boundaries", () => {
    it("AC4: December 27 and January 3 give 2 at 2027-01-01, and January 4 does not contribute", async () => {
      const goal = await createGoal("WEEKLY", 1);
      await addEntries(goal.habitId, "2026-12-27", "2027-01-03");
      expect(await getSingleProgress("2027-01-01")).toMatchObject({ completedCount: 1, streakCount: 2 });

      await addEntries(goal.habitId, "2027-01-04");
      expect(await getSingleProgress("2027-01-01")).toMatchObject({ completedCount: 1, streakCount: 2 });
      expect(await getSingleProgress("2027-01-04")).toMatchObject({ completedCount: 1, streakCount: 3 });
    });

    it("AC4: an entry only in a later week gives 0", async () => {
      const goal = await createGoal("WEEKLY", 1);
      await addEntries(goal.habitId, "2027-01-04");
      expect(await getSingleProgress("2027-01-01")).toMatchObject({ completedCount: 0, streakCount: 0 });
    });

    // Section 3, rule 4: stop at the supported calendar boundary (0001-01-01 is a Monday).
    it.each<[Period, string, string]>([
      ["WEEKLY", "0001-01-01", "0001-01-08"],
      ["MONTHLY", "0001-01-01", "0001-02-01"],
    ])("AC4: a %s streak stops at the first supported period", async (period, first, second) => {
      const goal = await createGoal(period, 1);
      expect(await getSingleProgress(first)).toMatchObject({ streakCount: 0 });

      await addEntries(goal.habitId, first);
      expect(await getSingleProgress(first)).toMatchObject({ streakCount: 1 });
      expect(await getSingleProgress(second)).toMatchObject({ streakCount: 1 });

      await addEntries(goal.habitId, second);
      expect(await getSingleProgress(second)).toMatchObject({ streakCount: 2 });
    });
  });

  describe("AC5: which entries count", () => {
    it("AC5: two entries on the same date meet a target of 2", async () => {
      const goal = await createGoal("WEEKLY", 2);
      await addEntries(goal.habitId, "2026-11-17", "2026-11-17", REF, REF);
      expect(await getSingleProgress()).toMatchObject({ streakCount: 2 });
    });

    it("AC5: entries created and dated before the goal was created count", async () => {
      const habit = await createHabit("Run");
      await addEntries(habit.id, "2020-01-06", "2020-01-13", "2020-01-20");
      await addGoal(habit.id, "WEEKLY", 1);
      expect(await getSingleProgress("2020-01-21")).toMatchObject({ streakCount: 3 });
    });

    it("AC5: a different habit's entries do not contribute and a goal with no entries has 0", async () => {
      const run = await createGoal("WEEKLY", 1, "Run");
      const read = await createGoal("WEEKLY", 1, "Read");
      const noGoal = await createHabit("No goal");
      await addEntries(run.habitId, "2026-11-10", "2026-11-17", REF);
      await addEntries(noGoal.id, "2026-11-17", REF);

      const items = await getProgress();
      expect(items).toHaveLength(2);
      expect(items[0]).toMatchObject({ goalId: run.id, streakCount: 3 });
      expect(items[1]).toMatchObject({ goalId: read.id, completedCount: 0, streakCount: 0 });
    });

    it("AC5: weekly and monthly goals keep independent streaks in the habit's sort order", async () => {
      const run = await createGoal("WEEKLY", 1, "Run");
      const read = await createGoal("MONTHLY", 1, "Read");
      const dates = ["2026-09-10", "2026-10-15", "2026-11-17"];
      await addEntries(run.habitId, ...dates);
      await addEntries(read.habitId, ...dates);
      const order = [read.habitId, run.habitId];
      const res = await api().put("/api/habits/reorder").set(auth()).send({ ids: order });
      expect(res.status).toBe(200);

      const items = await getProgress();
      expect(items.map((p) => p.habitId)).toEqual(order);
      expect(items[0]).toMatchObject({ period: "MONTHLY", streakCount: 3 });
      expect(items[1]).toMatchObject({ period: "WEEKLY", streakCount: 1 });
    });
  });

  describe("AC6: changes to entries and goals", () => {
    it("AC6: deleting an entry that made a period meet the target shortens the streak", async () => {
      const goal = await createGoal("WEEKLY", 2);
      await addEntries(goal.habitId, "2026-11-16", "2026-11-17", "2026-11-23", "2026-11-24");
      const [entryId] = await addEntries(goal.habitId, "2026-11-10", "2026-11-11");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 3 });

      await deleteEntry(entryId);
      expect(await getSingleProgress()).toMatchObject({ streakCount: 2 });
    });

    it("AC6: editing only notes or time leaves the streak unchanged", async () => {
      const goal = await createGoal("WEEKLY", 1);
      const [entryId] = await addEntries(goal.habitId, "2026-11-17", REF);
      const before = await getSingleProgress();
      expect(before).toMatchObject({ streakCount: 2 });

      for (const body of [{ notes: "Easy pace" }, { time: "08:30" }]) {
        const res = await api().put(`/api/entries/${entryId}`).set(auth()).send(body);
        expect(res.status).toBe(200);
        expect(await getSingleProgress()).toEqual(before);
      }
    });

    it("AC6: editing the target recalculates the streak over past periods", async () => {
      const goal = await createGoal("WEEKLY", 1);
      await addEntries(goal.habitId, "2026-11-03", "2026-11-10", "2026-11-16", "2026-11-17");
      expect(await getSingleProgress()).toMatchObject({ streakCount: 3 });

      await updateGoal(goal.id, { targetCount: 2 });
      expect(await getSingleProgress()).toMatchObject({ streakCount: 1 });

      await updateGoal(goal.id, { targetCount: 3 });
      expect(await getSingleProgress()).toMatchObject({ streakCount: 0 });

      await updateGoal(goal.id, { targetCount: 1 });
      expect(await getSingleProgress()).toMatchObject({ streakCount: 3 });
    });

    it("AC6: switching from weekly to monthly recalculates the streak in calendar months", async () => {
      const goal = await createGoal("WEEKLY", 1);
      await addEntries(goal.habitId, "2026-09-10", "2026-10-15", "2026-11-17");
      expect(await getSingleProgress()).toMatchObject({ period: "WEEKLY", streakCount: 1 });

      await updateGoal(goal.id, { period: "MONTHLY" });
      expect(await getSingleProgress()).toMatchObject({ period: "MONTHLY", streakCount: 3 });
    });
  });

  describe("AC7: inclusion, authentication and date validation", () => {
    it("AC7: archived habits and habits without goals are absent", async () => {
      const active = await createGoal("WEEKLY", 1, "Run");
      const noGoal = await createHabit("No goal");
      const archived = await createGoal("WEEKLY", 1, "Old");
      for (const habitId of [active.habitId, noGoal.id, archived.habitId]) await addEntries(habitId, REF);
      await setArchived(archived.habitId, true);

      const items = await getProgress();
      expect(items.map((p) => p.goalId)).toEqual([active.id]);
      expect(items[0]).toMatchObject({ streakCount: 1 });
    });

    it("AC7: unarchiving restores the result with its streak", async () => {
      const goal = await createGoal("WEEKLY", 1);
      await addEntries(goal.habitId, "2026-11-10", "2026-11-17");
      const before = await getSingleProgress();
      expect(before).toMatchObject({ streakCount: 2 });

      await setArchived(goal.habitId, true);
      expect(await getProgress()).toEqual([]);

      await setArchived(goal.habitId, false);
      expect(await getSingleProgress()).toEqual(before);
    });

    it("AC7: no matching goals returns the unchanged empty result", async () => {
      const habit = await createHabit("Run");
      await addEntries(habit.id, REF);
      const res = await requestProgress(`?date=${REF}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ data: [], error: null });
    });

    it.each([
      ["a valid date", `?date=${REF}`],
      ["no date", ""],
    ])("AC7: a request without a token and with %s returns 401", async (_label, query) => {
      const res = await api().get(`/api/goals/progress${query}`);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ data: null, error: { code: "UNAUTHORIZED", message: expect.any(String) } });
    });

    it.each([
      ["missing date", ""],
      ["empty date", "?date="],
      ["24-11-2026", "?date=24-11-2026"],
      ["2026-02-30", "?date=2026-02-30"],
      ["2026-13-01", "?date=2026-13-01"],
      ["repeated dates", "?date=2026-11-24&date=2026-11-25"],
      ["9999-12-31 (week ends in year 10000)", "?date=9999-12-31"],
    ])("AC7: rejects %s with 400", async (_label, query) => {
      await createGoal("WEEKLY", 1);
      const res = await requestProgress(query);
      expect(res.status).toBe(400);
      expect(res.body).toEqual(INVALID_DATE_BODY);
    });
  });
});
