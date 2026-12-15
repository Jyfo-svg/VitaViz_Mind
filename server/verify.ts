import assert from "node:assert/strict";
import {
  aggregate,
  compare,
  correlation,
  flatten,
} from "../src/utils/analytics";
import { day } from "../src/types/health";
process.env.HEALTH_TEST_DB = "1";
process.env.HEALTH_DB = ":memory:";
const { upsert, records, clearDemo, transaction, db, settings, putSetting } =
  await import("./db");
const { seedDemo } = await import("./seedDemo");
// Device-derived examples excluded from this archive.
seedDemo(true);
const current = day(),
  from = day(-59);
assert.equal(records(from, current).length, 60);
upsert("daily_activity", current, { steps: 123 }, "manual");
upsert("daily_activity", current, { distance_km: 4 }, "adb");
const w = { type: "骑行", start_time: "09:00", kcal: 321 };
upsert("workouts", current, w, "manual");
upsert("workouts", current, { ...w, kcal: 300 }, "manual");
seedDemo();
assert.equal(records(current, current)[0].daily_activity?.active_kcal, null);
transaction(clearDemo);
seedDemo(true);
const rows = records(from, current);
assert.equal(rows.length, 1);
assert.equal(rows[0].daily_activity?.steps, 123);
assert.equal(rows[0].workouts.length, 1);
assert.equal(rows[0].workouts[0].kcal, 300);
assert.throws(() =>
  upsert("daily_diet", "2026-02-30", { protein_g: 3 }, "manual"),
);
assert.throws(() =>
  transaction(() => {
    upsert("daily_diet", current, { protein_g: 1 }, "manual");
    throw Error("rollback");
  }),
);
assert.equal(records(current, current)[0].daily_diet, undefined);
putSetting("cronEnabled", false);
assert.equal(settings().cronEnabled, false);
const pts = [
  { date: "2026-06-01", v: { a: 1, b: 3 } },
  { date: "2026-06-02", v: { a: 2, b: 2 } },
  { date: "2026-06-03", v: { a: 3, b: 1 } },
];
assert.equal(correlation(pts, "a", "b").r, -1);
assert.equal(correlation([pts[0]], "a", "b").r, null);
assert.equal(aggregate(pts, "week")[0].v.a, 2);
assert.equal(compare(rows.map(flatten), [], "steps").pct, null);
assert.equal(
  compare(
    [{ date: current, v: { steps: 20 } }],
    [{ date: current, v: { steps: 0 } }],
    "steps",
  ).pct,
  null,
);
db.close();
