import test from "node:test";
import assert from "node:assert/strict";
import { buildMonthGrid, daysInMonth, formatIsoParts, parseIsoParts } from "../components/glass/calendarMath";

test("GlassCalendar leap years, month lengths and zero-UTC-drift ISO formatting", () => {
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2025, 2), 28);
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2026, 12), 31);
  assert.deepEqual(parseIsoParts("2024-02-29"), { year: 2024, month: 2, day: 29 });
  assert.equal(formatIsoParts(2026, 1, 5), "2026-01-05");
});

test("GlassCalendar month grid enforces minDate, maxDate (future blocking) and Beijing today marker", () => {
  const grid = buildMonthGrid(2026, 12, "2026-12-05", "2026-12-30", "2026-12-30");
  assert.ok(grid.length === 35 || grid.length === 42);
  const dec4 = grid.find((c) => c.iso === "2026-12-04")!;
  const dec5 = grid.find((c) => c.iso === "2026-12-05")!;
  const dec30 = grid.find((c) => c.iso === "2026-12-30")!;
  const dec31 = grid.find((c) => c.iso === "2026-12-31")!;
  assert.equal(dec4.disabled, true);
  assert.equal(dec5.disabled, false);
  assert.equal(dec30.disabled, false);
  assert.equal(dec30.isToday, true);
  assert.equal(dec31.disabled, true);

  // Leap year Feb 2024 includes 2024-02-29 inMonth
  const feb2024 = buildMonthGrid(2024, 2, "2024-01-01", "2024-12-31", "2024-02-29");
  const leap = feb2024.find((c) => c.iso === "2024-02-29")!;
  assert.equal(leap.inMonth, true);
  assert.equal(leap.isToday, true);
  assert.equal(leap.disabled, false);
});
