import assert from "node:assert/strict";
import test from "node:test";
import { getSyntheticDataset } from "../demo/syntheticGenerator";
import {
  demoAuthorityDashboard,
  demoFetchDietDay,
  demoFetchLatestReports,
  demoGenerateReport,
  demoParseDietText,
  demoSaveManual,
  demoSendAiChat,
  demoWriteDietEvent,
  resetAllDemoLocalData,
} from "../demo/demoStore";
import { resolveAiRuntimeConfig } from "../utils/aiConfig";

// Simple in-memory localStorage mock for Node test runner
const mem = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => mem.set(k, v),
    removeItem: (k: string) => mem.delete(k),
    clear: () => mem.clear(),
  },
  configurable: true,
});

test("synthetic dataset spans multi-year history across all health & sport domains", () => {
  const ds = getSyntheticDataset("2026-12-27");
  assert.ok(ds.records.length >= 1090, `expected >=1090 days, got ${ds.records.length}`);
  assert.equal(ds.records[0].date, "2024-01-01");
  assert.equal(ds.records.at(-1)?.date, "2026-12-27");

  const years = new Set(ds.records.map((r) => r.date.slice(0, 4)));
  assert.deepEqual([...years].sort(), ["2024", "2025", "2026"]);

  assert.ok(ds.rides.length >= 100, "should contain multi-year cycling rides");
  const strengthCount = ds.records.reduce((s, r) => s + r.workouts.filter((w) => w.type === "力量训练").length, 0);
  const runCount = ds.records.reduce((s, r) => s + r.workouts.filter((w) => w.type === "户外跑步").length, 0);
  assert.ok(strengthCount >= 150, "should contain multi-year strength workouts");
  assert.ok(runCount >= 120, "should contain multi-year running workouts");
  assert.ok(ds.catalog.length >= 20);
  assert.ok(ds.templates.length >= 4);
  assert.ok(ds.recentDietEntries.length >= 100);
});

test("demo local persistence works 100% offline for diet, workouts, AI and reports", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    throw new Error("Demo must NEVER call fetch()");
  }) as typeof fetch;

  try {
    resetAllDemoLocalData();
    const cfg = resolveAiRuntimeConfig({ VITE_DEMO_MODE: "true", VITE_STATIC_MODE: "true" });
    assert.equal(cfg.isCloud, false);
    assert.equal(cfg.apiBase, "");

    const before = await demoAuthorityDashboard();
    const initialRides = before.rides.length;

    // 1. Local diet parse + commit
    const parsed = await demoParseDietText({
      date: "2026-12-27",
      meal_type: "lunch",
      text: "鸡胸肉200g、糙米饭180g、未知测试料理100g",
    });
    assert.equal(parsed.items.length, 3);
    assert.equal(parsed.ai.usage?.estimatedUsd, 0);

    await demoWriteDietEvent({
      eventId: "ev-demo-1",
      action: "commit_entries",
      date: "2026-12-27",
      meal_type: "lunch",
      items: parsed.items.map((x) => ({
        food_id: x.food_id,
        food_name: x.food_name,
        cooking_state: x.cooking_state,
        quantity: x.quantity ?? 100,
        unit: x.unit,
        grams: x.grams,
        kcal_per_100g: x.kcal_per_100g,
        protein_per_100g: x.protein_per_100g,
        carbs_per_100g: x.carbs_per_100g,
        fat_per_100g: x.fat_per_100g,
        kcal: x.kcal,
        protein_g: x.protein_g,
        carbs_g: x.carbs_g,
        fat_g: x.fat_g,
        source_type: x.source_type,
        estimation_status: x.estimation_status,
      })),
    });
    const dietDay = await demoFetchDietDay("2026-12-27");
    assert.ok(dietDay.entries.some((e) => e.food_name.includes("未知测试料理")));

    // 2. Local workout manual log (cycling + strength)
    await demoSaveManual({
      date: "2026-12-27",
      table: "workouts",
      data: { type: "户外骑行", start_time: "09:15", duration_minutes: 60, distance_km: 26.5, kcal: 540, avg_bpm: 142 },
    });
    await demoSaveManual({
      date: "2026-12-27",
      table: "workouts",
      data: { type: "力量训练", start_time: "18:00", duration_minutes: 50, kcal: 310, avg_bpm: 118 },
    });
    const after = await demoAuthorityDashboard();
    assert.equal(after.rides.length, initialRides + 1);
    const day27 = after.records.find((r) => r.date === "2026-12-27");
    assert.ok(day27?.workouts.some((w) => w.type === "力量训练" && w.duration_minutes === 50));

    // 3. Local AI chat (zero fee, Markdown response)
    const chat = await demoSendAiChat({ message: "帮我看看最近一周的睡眠和深睡情况", model: "auto" });
    assert.equal(chat.success, true);
    assert.ok(chat.answer.includes("睡眠"));
    assert.equal(chat.usage.estimatedUsd, 0);
    assert.ok(chat.toolCalls.length >= 1);

    // 4. Local Daily & Weekly Reports
    const latest = await demoFetchLatestReports();
    assert.ok(latest.daily && latest.weekly);
    const gen = await demoGenerateReport({ type: "daily", date: "2026-12-27" });
    assert.equal(gen.report.usage.estimatedUsd, 0);
    assert.equal(gen.report.startDate, "2026-12-27");

    assert.equal(resetAllDemoLocalData(), true);

    assert.equal(fetchCalled, false, "fetch() must never be invoked in Demo mode");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
