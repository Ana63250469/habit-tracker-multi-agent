import { describe, it, expect } from "vitest";
import { targetError, MAX_TARGET } from "../../src/services/goals.service";

// Unit tests for the period-dependent target rules of SPEC-001 section 3.
describe("targetError", () => {
  it("accepts the weekly boundaries 1 and 7", () => {
    expect(targetError("WEEKLY", 1)).toBeNull();
    expect(targetError("WEEKLY", 7)).toBeNull();
  });

  it("accepts the monthly boundaries 1 and 31", () => {
    expect(targetError("MONTHLY", 1)).toBeNull();
    expect(targetError("MONTHLY", 31)).toBeNull();
  });

  it("rejects weekly targets outside 1-7 with the weekly message", () => {
    expect(targetError("WEEKLY", 0)).toBe("Weekly goal must be between 1 and 7");
    expect(targetError("WEEKLY", 8)).toBe("Weekly goal must be between 1 and 7");
    expect(targetError("WEEKLY", -3)).toBe("Weekly goal must be between 1 and 7");
  });

  it("rejects monthly targets outside 1-31 with the monthly message", () => {
    expect(targetError("MONTHLY", 0)).toBe("Monthly goal must be between 1 and 31");
    expect(targetError("MONTHLY", 32)).toBe("Monthly goal must be between 1 and 31");
  });

  it("accepts a monthly target that is too large for a week", () => {
    expect(targetError("MONTHLY", 20)).toBeNull();
    expect(targetError("WEEKLY", 20)).toBe("Weekly goal must be between 1 and 7");
  });

  it("rejects values that are not whole numbers", () => {
    expect(targetError("WEEKLY", 2.5)).toBe("Enter a whole number");
    expect(targetError("MONTHLY", 10.1)).toBe("Enter a whole number");
    expect(targetError("WEEKLY", NaN)).toBe("Enter a whole number");
    expect(targetError("WEEKLY", Infinity)).toBe("Enter a whole number");
  });

  it("uses 7 as the weekly and 31 as the monthly maximum", () => {
    expect(MAX_TARGET).toEqual({ WEEKLY: 7, MONTHLY: 31 });
  });
});
