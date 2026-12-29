import { describe, it, expect } from "vitest";
import { getCalendarPeriods, getPreviousPeriod } from "../../src/lib/calendar";

describe("getCalendarPeriods", () => {
  it.each([
    ["2026-11-24", "2026-11-23", "2026-11-29", "2026-11-01", "2026-11-30"],
    ["2026-11-29", "2026-11-23", "2026-11-29", "2026-11-01", "2026-11-30"],
    ["2027-01-01", "2026-12-28", "2027-01-03", "2027-01-01", "2027-01-31"],
    ["2028-02-29", "2028-02-28", "2028-03-05", "2028-02-01", "2028-02-29"],
    ["1900-02-28", "1900-02-26", "1900-03-04", "1900-02-01", "1900-02-28"],
    ["0001-01-01", "0001-01-01", "0001-01-07", "0001-01-01", "0001-01-31"],
    ["0099-12-31", "0099-12-28", "0100-01-03", "0099-12-01", "0099-12-31"],
    ["9999-12-26", "9999-12-20", "9999-12-26", "9999-12-01", "9999-12-31"],
  ])("%s is in week %s to %s and month %s to %s", (date, weekStart, weekEnd, monthStart, monthEnd) => {
    expect(getCalendarPeriods(date)).toEqual({
      WEEKLY: { start: weekStart, end: weekEnd },
      MONTHLY: { start: monthStart, end: monthEnd },
    });
  });

  it.each([
    "",
    "24-11-2026",
    "2026-1-5",
    "2026-02-30",
    "2026-04-31",
    "1900-02-29",
    "2026-00-10",
    "2026-11-00",
    "0000-12-31",
    "9999-12-27",
    "2026-11-24\n",
  ])("rejects %j", (date) => {
    expect(getCalendarPeriods(date)).toBeNull();
  });
});

describe("getPreviousPeriod", () => {
  it.each([
    ["WEEKLY", "2026-11-24", "2026-11-16", "2026-11-22"],
    ["WEEKLY", "2027-01-04", "2026-12-28", "2027-01-03"],
    ["WEEKLY", "2028-03-06", "2028-02-28", "2028-03-05"],
    ["WEEKLY", "0001-01-08", "0001-01-01", "0001-01-07"],
    ["MONTHLY", "2028-03-31", "2028-02-01", "2028-02-29"],
    ["MONTHLY", "2027-03-31", "2027-02-01", "2027-02-28"],
    ["MONTHLY", "2027-01-15", "2026-12-01", "2026-12-31"],
    ["MONTHLY", "0100-01-01", "0099-12-01", "0099-12-31"],
  ] as const)("the %s period before the one with %s is %s to %s", (period, date, start, end) => {
    expect(getPreviousPeriod(period, getCalendarPeriods(date)![period])).toEqual({ start, end });
  });

  it.each(["WEEKLY", "MONTHLY"] as const)("no %s period precedes 0001-01-01", (period) => {
    expect(getPreviousPeriod(period, getCalendarPeriods("0001-01-01")![period])).toBeNull();
  });
});
