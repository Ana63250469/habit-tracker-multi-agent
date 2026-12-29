import { z } from "zod";
import { prisma } from "../lib/prisma";

const DATE_MESSAGE = "Enter a valid date in YYYY-MM-DD format";
const MIN_DATE = "0001-01-01";

type DayCount = { date: string; count: number };

// Calendar dates are handled as UTC midnight so that the server's time zone can never shift them.
const parseDate = (date: string) => new Date(`${date}T00:00:00Z`);
const formatDate = (date: Date) => date.toISOString().slice(0, 10);

/** Monday–Sunday week containing the date. */
function getWeek(date: string) {
  const start = parseDate(date);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return { start, end };
}

/** Calendar month containing the date. */
function getMonth(date: string) {
  const start = parseDate(date);
  start.setUTCDate(1);
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { start, end };
}

function isSupportedDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = parseDate(date);
  // Impossible dates are either invalid or roll over to another day
  if (Number.isNaN(parsed.getTime()) || formatDate(parsed) !== date) return false;

  // The whole week and month must stay within years 0001–9999
  return [getWeek(date), getMonth(date)].every(
    ({ start, end }) => start.getUTCFullYear() >= 1 && end.getUTCFullYear() <= 9999
  );
}

export const progressDateSchema = z
  .string({ required_error: DATE_MESSAGE, invalid_type_error: DATE_MESSAGE })
  .refine(isSupportedDate, DATE_MESSAGE);

/** Progress of every goal that belongs to an active habit. `date` must satisfy `progressDateSchema`. */
export async function getGoalProgress(date: string) {
  const goals = await prisma.goal.findMany({
    where: { habit: { archived: false } },
    orderBy: [{ habit: { sortOrder: "asc" } }, { habit: { createdAt: "asc" } }, { habit: { id: "asc" } }],
  });
  const [week, month] = [getPeriod("WEEKLY", date), getPeriod("MONTHLY", date)];
  const lastDate = week.periodEnd > month.periodEnd ? week.periodEnd : month.periodEnd;
  const dailyCounts = await countEntriesByDay(
    goals.map((goal) => goal.habitId),
    lastDate
  );

  return goals.map(({ id, habitId, period, targetCount }) => {
    const selected = period === "WEEKLY" ? week : month;
    const { completedCount, streakCount } = evaluateGoal(period, targetCount, selected, dailyCounts.get(habitId) ?? []);
    return {
      goalId: id,
      habitId,
      period,
      targetCount,
      ...selected,
      completedCount,
      remainingCount: Math.max(targetCount - completedCount, 0),
      // Multiply first: integer operands keep the floor exact
      percentage: Math.min(100, Math.floor((completedCount * 100) / targetCount)),
      achieved: completedCount >= targetCount,
      streakCount,
    };
  });
}

/** Calendar period containing the date, as `YYYY-MM-DD` bounds. */
function getPeriod(period: string, date: string) {
  const { start, end } = period === "WEEKLY" ? getWeek(date) : getMonth(date);
  return { periodStart: formatDate(start), periodEnd: formatDate(end) };
}

function getPreviousPeriod(period: string, periodStart: string) {
  const dayBefore = parseDate(periodStart);
  dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
  return getPeriod(period, formatDate(dayBefore));
}

/**
 * Entries in the selected period, and the number of consecutive periods that met the target.
 * Only the selected period may miss the target without ending the streak.
 * `days` must be sorted from newest to oldest.
 */
function evaluateGoal(
  period: string,
  targetCount: number,
  selected: { periodStart: string; periodEnd: string },
  days: DayCount[]
) {
  let next = 0;
  // Periods are visited from newest to oldest, so every day is read only once
  const countEntries = ({ periodStart, periodEnd }: typeof selected) => {
    let count = 0;
    while (next < days.length && days[next].date > periodEnd) next++;
    while (next < days.length && days[next].date >= periodStart) count += days[next++].count;
    return count;
  };

  const completedCount = countEntries(selected);
  let streakCount = completedCount >= targetCount ? 1 : 0;
  let current = getPreviousPeriod(period, selected.periodStart);
  while (current.periodStart >= MIN_DATE && countEntries(current) >= targetCount) {
    streakCount++;
    current = getPreviousPeriod(period, current.periodStart);
  }
  return { completedCount, streakCount };
}

/** Number of entries per habit and day up to `lastDate`, newest day first. */
async function countEntriesByDay(habitIds: string[], lastDate: string) {
  const groups = await prisma.habitEntry.groupBy({
    by: ["habitId", "date"],
    where: { habitId: { in: habitIds }, date: { lte: lastDate } },
    _count: { _all: true },
    orderBy: { date: "desc" },
  });
  const byHabit = new Map<string, DayCount[]>();
  for (const { habitId, date, _count } of groups) {
    const days = byHabit.get(habitId) ?? [];
    days.push({ date, count: _count._all });
    byHabit.set(habitId, days);
  }
  return byHabit;
}
