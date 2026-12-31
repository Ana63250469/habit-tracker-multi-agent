import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  addWeeks,
  subWeeks,
  addMonths,
  subMonths,
  isToday,
  isSameMonth,
  parseISO,
} from "date-fns";

export const toISODate = (date: Date): string => format(date, "yyyy-MM-dd");

/** Parse a YYYY-MM-DD string without UTC offset issues */
export const fromISODate = (s: string): Date => parseISO(s);

/** Progress dates the server accepts. After the maximum, the Monday-Sunday week ends in year 10000. */
export const MIN_PROGRESS_DATE = "0001-01-01";
export const MAX_PROGRESS_DATE = "9999-12-26";

/** True for a real calendar date in YYYY-MM-DD format within the range above */
export const isValidProgressDate = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < MIN_PROGRESS_DATE || s > MAX_PROGRESS_DATE) return false;
  const date = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s;
};

export const formatDisplayDate = (date: Date): string => format(date, "MMMM d, yyyy");
export const formatShortDate = (date: Date): string => format(date, "MMM d");
export const formatDayOfWeek = (date: Date): string => format(date, "EEE");
export const formatDayNumber = (date: Date): string => format(date, "d");
export const formatMonthYear = (date: Date): string => format(date, "MMMM yyyy");
export const formatWeekRange = (start: Date, end: Date): string =>
  `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;

/** Convert "HH:mm" (24-hour) to "h:mm AM/PM" (12-hour) */
export const formatTime = (time: string): string => {
  const [h, m] = time.split(":").map(Number);
  const period = h < 12 ? "AM" : "PM";
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${period}`;
};

export const getWeekDays = (referenceDate: Date): Date[] =>
  eachDayOfInterval({
    start: startOfWeek(referenceDate, { weekStartsOn: 0 }),
    end: endOfWeek(referenceDate, { weekStartsOn: 0 }),
  });

export const getMonthDays = (referenceDate: Date): Date[] =>
  eachDayOfInterval({
    start: startOfMonth(referenceDate),
    end: endOfMonth(referenceDate),
  });

export const getWeekStart = (date: Date) => startOfWeek(date, { weekStartsOn: 0 });
export const getWeekEnd = (date: Date) => endOfWeek(date, { weekStartsOn: 0 });

export { addWeeks, subWeeks, addMonths, subMonths, isToday, isSameMonth, startOfMonth, endOfMonth };
