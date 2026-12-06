import { describe, expect, test } from "vitest";
import { addDays, formatDuration, isDay, parseDuration, weekStart } from "./time";

describe("parseDuration", () => {
  test.each([
    ["6:00", 360],
    ["1:30", 90],
    ["0:15", 15],
    ["6", 360],
    ["1.5", 90],
    [" 2 ", 120],
    ["", 0],
  ])("%j -> %i minutes", (text, minutes) => expect(parseDuration(text)).toBe(minutes));

  test.each(["abc", "1:60", "1:5", "-1", "1:30:00", "100"])("%j can't be read", (text) =>
    expect(parseDuration(text)).toBeNull(),
  );
});

test("formatDuration", () => {
  expect(formatDuration(90)).toBe("1:30");
  expect(formatDuration(360)).toBe("6:00");
  expect(formatDuration(5)).toBe("0:05");
});

test("weekStart is the Sunday on or before", () => {
  expect(weekStart("2026-11-29")).toBe("2026-11-29"); // a Sunday
  expect(weekStart("2026-12-05")).toBe("2026-11-29"); // Saturday
  expect(weekStart("2026-12-01")).toBe("2026-11-29");
});

test("addDays crosses months and years", () => {
  expect(addDays("2026-11-29", 7)).toBe("2026-12-06");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});

test("isDay", () => {
  expect(isDay("2026-11-29")).toBe(true);
  expect(isDay("2026-13-01")).toBe(false);
  expect(isDay("2026-02-30")).toBe(false);
  expect(isDay("nope")).toBe(false);
});
