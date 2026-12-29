import { z } from "zod";
import { prisma } from "../lib/prisma";

const DATE_MESSAGE = "Enter a valid date in YYYY-MM-DD format";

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
  const toPeriod = ({ start, end }: { start: Date; end: Date }) => ({
    periodStart: formatDate(start),
    periodEnd: formatDate(end),
  });
  const week = toPeriod(getWeek(date));
  const month = toPeriod(getMonth(date));

  const [goals, weekCounts, monthCounts] = await Promise.all([
    prisma.goal.findMany({
      where: { habit: { archived: false } },
      orderBy: [{ habit: { sortOrder: "asc" } }, { habit: { createdAt: "asc" } }, { habit: { id: "asc" } }],
    }),
    countEntriesByHabit(week),
    countEntriesByHabit(month),
  ]);

  return goals.map(({ id, habitId, period, targetCount }) => {
    const weekly = period === "WEEKLY";
    const completedCount = (weekly ? weekCounts : monthCounts).get(habitId) ?? 0;
    return {
      goalId: id,
      habitId,
      period,
      targetCount,
      ...(weekly ? week : month),
      completedCount,
      remainingCount: Math.max(targetCount - completedCount, 0),
      // Multiply first: integer operands keep the floor exact
      percentage: Math.min(100, Math.floor((completedCount * 100) / targetCount)),
      achieved: completedCount >= targetCount,
    };
  });
}

async function countEntriesByHabit({ periodStart, periodEnd }: { periodStart: string; periodEnd: string }) {
  const groups = await prisma.habitEntry.groupBy({
    by: ["habitId"],
    where: { date: { gte: periodStart, lte: periodEnd } },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.habitId, group._count._all]));
}
