export interface DateRange {
  start: string;
  end: string;
}

export interface CalendarPeriods {
  WEEKLY: DateRange;
  MONTHLY: DateRange;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Formats as YYYY-MM-DD, or returns null when the year is outside 0001-9999. */
function toCalendarDate(date: Date): string | null {
  const year = date.getUTCFullYear();
  return year >= 1 && year <= 9999 ? date.toISOString().slice(0, 10) : null;
}

function toRange(start: Date, end: Date): DateRange | null {
  const startDate = toCalendarDate(start);
  const endDate = toCalendarDate(end);
  return startDate && endDate ? { start: startDate, end: endDate } : null;
}

/**
 * Returns the Monday-Sunday week and the calendar month containing a YYYY-MM-DD date.
 * Returns null if the date is malformed or impossible, or if either period leaves the years 0001-9999.
 *
 * All arithmetic is in UTC, so the server's time zone never shifts a date. Dates are parsed from ISO strings
 * because `new Date(year, ...)` and `Date.UTC(year, ...)` map the years 0-99 to 1900-1999.
 */
export function getCalendarPeriods(value: string): CalendarPeriods | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T00:00:00.000Z`);
  // An impossible date such as 2026-02-30 is either invalid or rolls over to another day
  if (Number.isNaN(date.getTime()) || toCalendarDate(date) !== value) return null;

  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  const weekStart = new Date(date.getTime() - daysSinceMonday * DAY_MS);
  const weekEnd = new Date(weekStart.getTime() + 6 * DAY_MS);

  const monthStart = new Date(date);
  monthStart.setUTCDate(1);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(monthStart.getUTCMonth() + 1, 0);

  const week = toRange(weekStart, weekEnd);
  const month = toRange(monthStart, monthEnd);
  return week && month ? { WEEKLY: week, MONTHLY: month } : null;
}

/** Returns the week or month immediately before the given one, or null before the year 0001. */
export function getPreviousPeriod(period: keyof CalendarPeriods, { start }: DateRange): DateRange | null {
  const lastDay = toCalendarDate(new Date(new Date(`${start}T00:00:00.000Z`).getTime() - DAY_MS));
  const periods = lastDay ? getCalendarPeriods(lastDay) : null;
  return periods ? periods[period] : null;
}
