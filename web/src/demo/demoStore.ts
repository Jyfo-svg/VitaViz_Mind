import {nutrition} from "../utils/nutrition";
import {formatSignedInt,formatDurationHm} from "../utils/beijingDate";
import type {
  AiAuthSessionResponse,
  AiBudgetResponse,
  AiChatResponse,
  AiHealthResponse,
  AiModelMode,
  AiToolCallSummary,
  AiUsageResponse,
} from "../types/ai";
import type {
  DietAck,
  DietDayDetailResponse,
  DietDaySummary,
  DietEntry,
  DietEvent,
  DietMealSummary,
  DietParseResponse,
  DietTemplate,
  FoodCatalogItem,
  MealType,
  ParsedFoodDraft,
} from "../types/diet";
import { MEAL_TYPES } from "../types/diet";
import type { Daily, Table } from "../types/health";
import type {
  BaselineCompareItem,
  EvidenceRef,
  HealthReportListItem,
  HealthReportRecord,
  MeasuredValue,
  ReportAnalysis,
  ReportCategoryUsageResponse,
  ReportFactPack,
  ReportJobRunRecord,
  ReportModelMode,
  ReportScheduleConfig,
  ReportSportCategory,
  ReportTrendPoint,
  ReportType,
  ReportWorkoutItem,
} from "../types/reports";
import { beijingToday, shiftDateStr } from "../utils/beijingDate";
import type { Ride } from "../utils/cycling";
import type { DietAiUsageResponse, RecentMealRecord } from "../utils/dietApi";
import { getSyntheticDataset } from "./syntheticGenerator";

import { DRAFT_KEY, OUTBOX_KEY, STORAGE_PREFIX, freezeDemoWrites, writesFrozen } from "./storageKeys";

type DemoNamespace = "diet" | "manual" | "reports" | "feedback" | "ai_history";

interface DemoDietState {
  /** Overrides per date: entries replace synthetic entries for that date */
  entriesByDate: Record<string, DietEntry[]>;
  customFoods: FoodCatalogItem[];
  favoriteOverrides: Record<string, boolean>;
  deletedFoodIds: string[];
  customTemplates: DietTemplate[];
  deletedTemplateIds: string[];
}

interface DemoManualState {
  /** Extra manual workouts appended per date */
  workoutsByDate: Record<string, Daily["workouts"]>;
  /** Extra manual cycling rides */
  extraRides: Ride[];
  /** Field patches per date for daily_sleep / daily_heart_rate / daily_activity / daily_diet */
  fieldPatches: Record<string, Partial<Pick<Daily, "daily_sleep" | "daily_heart_rate" | "daily_activity" | "daily_diet">>>;
}

interface DemoReportsState {
  reports: HealthReportRecord[];
  schedule: ReportScheduleConfig;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function meanNums(arr: (number | null | undefined)[]): number | null {
  const valid = arr.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!valid.length) return null;
  return round1(valid.reduce((s, x) => s + x, 0) / valid.length);
}

function sumNums(arr: (number | null | undefined)[]): number | null {
  const valid = arr.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (!valid.length) return null;
  return round1(valid.reduce((s, x) => s + x, 0));
}

function getNativeDemoDb(): {
  demoDbRead?: (ns: string) => string;
  demoDbWrite?: (ns: string, payload: string) => boolean;
  demoDbReset?: () => boolean;
} | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    VitaVizNative?: {
      demoDbRead?: (ns: string) => string;
      demoDbWrite?: (ns: string, payload: string) => boolean;
      demoDbReset?: () => boolean;
    };
  };
  return w.VitaVizNative;
}

function readNamespace<T>(ns: DemoNamespace, fallback: T): T {
  try {
    const native = getNativeDemoDb();
    let raw = "";
    if (native?.demoDbRead) {
      raw = native.demoDbRead(ns) || "";
    } else if (typeof localStorage !== "undefined") {
      raw = localStorage.getItem(STORAGE_PREFIX + ns) || "";
    }
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeNamespace<T>(ns: DemoNamespace, data: T): void {
  if (writesFrozen()) return;
  try {
    const payload = JSON.stringify(data);
    const native = getNativeDemoDb();
    if (native?.demoDbWrite) {
      native.demoDbWrite(ns, payload);
    } else if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_PREFIX + ns, payload);
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function defaultDietState(): DemoDietState {
  return {
    entriesByDate: {},
    customFoods: [],
    favoriteOverrides: {},
    deletedFoodIds: [],
    customTemplates: [],
    deletedTemplateIds: [],
  };
}

function defaultManualState(): DemoManualState {
  return {
    workoutsByDate: {},
    extraRides: [],
    fieldPatches: {},
  };
}

function defaultSchedule(): ReportScheduleConfig {
  return {
    timezone: "Asia/Shanghai",
    dailyEnabled: true,
    dailyTime: "08:00",
    weeklyEnabled: true,
    weeklyDayOfWeek: 1,
    weeklyTime: "08:00",
    defaultModelMode: "standard",
    autoRegenerateOnLateData: false,
    catchupDailyHours: 24,
    catchupWeeklyDays: 7,
    updatedAt: new Date().toISOString(),
  };
}

function loadDietState(): DemoDietState {
  const s = readNamespace<Partial<DemoDietState>>("diet", {});
  return {
    entriesByDate: s.entriesByDate ?? {},
    customFoods: s.customFoods ?? [],
    favoriteOverrides: s.favoriteOverrides ?? {},
    deletedFoodIds: s.deletedFoodIds ?? [],
    customTemplates: s.customTemplates ?? [],
    deletedTemplateIds: s.deletedTemplateIds ?? [],
  };
}

function loadManualState(): DemoManualState {
  const s = readNamespace<Partial<DemoManualState>>("manual", {});
  return {
    workoutsByDate: s.workoutsByDate ?? {},
    extraRides: s.extraRides ?? [],
    fieldPatches: s.fieldPatches ?? {},
  };
}

function loadReportsState(): DemoReportsState {
  const s = readNamespace<Partial<DemoReportsState>>("reports", {});
  return {
    reports: s.reports ?? [],
    schedule: s.schedule ?? defaultSchedule(),
  };
}

export function resetAllDemoLocalData(): boolean {
  const native = getNativeDemoDb();
  // This method belongs to the isolated Demo screen, never to production.
  if (native && !native.demoDbReset) return false;
  try {
    const store = localStorage;
    const keys = ["diet", "manual", "reports", "feedback", "ai_history"].map(ns => STORAGE_PREFIX + ns);
    keys.push(DRAFT_KEY, OUTBOX_KEY);
    if (native) keys.push("vvm.diet.draft.v1", "vvm.diet.outbox.v1", ...["diet","manual","reports","feedback","ai_history"].map(ns => "vitaviz_demo_v1_" + ns));
    if (native && native.demoDbReset?.() !== true) return false;
    for (const key of keys) store.removeItem(key);
    if (keys.some(key => store.getItem(key) !== null)) return false;
    if (typeof window !== "undefined" && window.document) freezeDemoWrites();
    return true;
  } catch {
    return false;
  }
}

/* -------------------- Diet Aggregation Helpers -------------------- */

function getEffectiveEntriesForDate(date: string, dietState = loadDietState()): DietEntry[] {
  if (date in dietState.entriesByDate) {
    return dietState.entriesByDate[date];
  }
  const base = getSyntheticDataset();
  return base.recentDietEntries.filter((e) => e.date === date);
}

function summarizeEntriesToDailyDiet(date: string, entries: DietEntry[], restingKcal = 1620): Daily["daily_diet"] {
  if (!entries.length) return undefined;
  const sumField = (list: DietEntry[], key: "kcal" | "protein_g" | "carbs_g" | "fat_g") => {
    const vals = list.map((e) => e[key]).filter((v): v is number => v != null && Number.isFinite(v));
    return vals.length ? round1(vals.reduce((s, x) => s + x, 0)) : null;
  };
  const byMeal = (meal: MealType) => entries.filter((e) => e.meal_type === meal);
  const mealsUsed = MEAL_TYPES.filter((m) => byMeal(m).length > 0).length;
  return {
    source: "vvm",
    intake_kcal: sumField(entries, "kcal"),
    target_kcal: 2150,
    protein_g: sumField(entries, "protein_g"),
    carbs_g: sumField(entries, "carbs_g"),
    fat_g: sumField(entries, "fat_g"),
    breakfast_kcal: sumField(byMeal("breakfast"), "kcal"),
    lunch_kcal: sumField(byMeal("lunch"), "kcal"),
    dinner_kcal: sumField(byMeal("dinner"), "kcal"),
    snack_kcal: sumField(byMeal("snack"), "kcal"),
    resting_kcal: restingKcal,
    meals: mealsUsed,
    foods: entries.length,
    missing_macro_foods: entries.filter((e) => e.protein_g == null || e.carbs_g == null || e.fat_g == null).length,
    updated_at: new Date().toISOString(),
  };
}

function buildMergedDataset(): { records: Daily[]; rides: Ride[] } {
  const base = getSyntheticDataset();
  const dietState = loadDietState();
  const manualState = loadManualState();

  const recordMap = new Map<string, Daily>();
  for (const r of base.records) {
    recordMap.set(r.date, {
      ...r,
      workouts: [...r.workouts],
    });
  }

  // Apply diet overrides
  for (const [date, entries] of Object.entries(dietState.entriesByDate)) {
    const existing = recordMap.get(date) ?? { date, workouts: [] };
    const nextDiet = summarizeEntriesToDailyDiet(date, entries);
    recordMap.set(date, {
      ...existing,
      daily_diet: nextDiet,
      diet_meta: {
        activeSource: nextDiet ? "vvm" : "none",
        configuredSource: "auto",
        ownershipLocked: false,
        completeness: !entries.length ? "empty" : (nextDiet?.meals ?? 0) >= 3 ? "complete" : "partial",
        hasLegacy: false,
        hasVvm: Boolean(nextDiet),
        legacySource: null,
        legacyIntakeKcal: null,
        vvmIntakeKcal: nextDiet?.intake_kcal ?? null,
        estimatedFoods: entries.filter((e) => e.estimation_status === "ai_estimated").length,
        missingMacroFoods: nextDiet?.missing_macro_foods ?? 0,
        foods: entries.length,
        meals: nextDiet?.meals ?? 0,
        sourceConfirmedAt: new Date().toISOString(),
        sourceNote: "体验版已保存本地修改",
      },
    });
  }

  // Apply manual workouts
  for (const [date, extraWorkouts] of Object.entries(manualState.workoutsByDate)) {
    const existing = recordMap.get(date) ?? { date, workouts: [] };
    const extraKcal = extraWorkouts.reduce((s, w) => s + (w.kcal ?? 0), 0);
    const prevAct = existing.daily_activity;
    const nextAct = prevAct
      ? {
          ...prevAct,
          active_kcal: prevAct.active_kcal != null ? round1(prevAct.active_kcal + extraKcal) : extraKcal || null,
          total_kcal: prevAct.total_kcal != null ? round1(prevAct.total_kcal + extraKcal) : null,
          updated_at: new Date().toISOString(),
        }
      : existing.daily_activity;
    recordMap.set(date, {
      ...existing,
      daily_activity: nextAct,
      workouts: [...existing.workouts, ...extraWorkouts],
    });
  }

  // Apply manual field patches
  for (const [date, patch] of Object.entries(manualState.fieldPatches)) {
    const existing = recordMap.get(date) ?? { date, workouts: [] };
    const merged: Daily = { ...existing };
    if (patch.daily_sleep) {
      merged.daily_sleep = { ...(existing.daily_sleep ?? { source: "manual" }), ...patch.daily_sleep, source: "manual" };
    }
    if (patch.daily_heart_rate) {
      merged.daily_heart_rate = { ...(existing.daily_heart_rate ?? { source: "manual" }), ...patch.daily_heart_rate, source: "manual" };
    }
    if (patch.daily_activity) {
      merged.daily_activity = { ...(existing.daily_activity ?? { source: "manual" }), ...patch.daily_activity, source: "manual" };
    }
    if (patch.daily_diet) {
      merged.daily_diet = { ...(existing.daily_diet ?? { source: "manual" }), ...patch.daily_diet, source: "manual" };
    }
    recordMap.set(date, merged);
  }

  const records = [...recordMap.values()].sort((a, b) => a.date.localeCompare(b.date));
  const rides = [...base.rides, ...manualState.extraRides].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
  );
  const today=beijingToday();
  const midnight=Date.parse(today+"T00:00:00+08:00");
  const simulated=records.map((r):Daily=>{
    const a=r.daily_activity;
    if(!a)return r;
    const age=(midnight-Date.parse(r.date+"T00:00:00+08:00"))/86400000;
    const state=age===0?"live":age===1&&Date.now()-midnight<3600000?"pending":age===2?"corrected":age===4?"conflict":"closed";
    const provisional=["live","pending","conflict"].includes(state);
    return {...r,energy_view:{state,model:"demo",active:state==="conflict"?null:a.active_kcal,updated:age===0?new Date().toISOString():a.updated_at??null,scope:state==="conflict"?"模拟时段冲突":provisional?"模拟累计数据":undefined},
     daily_activity:provisional?{...a,active_kcal:null,total_kcal:null}:a};
  });
  return { records:simulated, rides };
}

/* -------------------- Public Demo API: Dashboard & Manual -------------------- */

export async function demoAuthorityDashboard(): Promise<{
  version: string;
  records: Daily[];
  rides: Ride[];
}> {
  const { records, rides } = buildMergedDataset();
  return {
    version: `demo-local-${Date.now()}`,
    records,
    rides,
  };
}

export async function demoSaveManual(payload: {
  id?: string;
  date?: string;
  table?: Table;
  data?: Record<string, unknown>;
}): Promise<{ ok: true; localDemo: true }> {
  const date = payload.date || beijingToday();
  const table = payload.table || "workouts";
  const data = payload.data || {};
  const state = loadManualState();

  if (table === "workouts") {
    const type = String(data.type || "力量训练");
    const duration = typeof data.duration_minutes === "number" ? data.duration_minutes : 45;
    const dist = typeof data.distance_km === "number" ? data.distance_km : null;
    const kcal = typeof data.kcal === "number" ? data.kcal : Math.round(duration * 7.2);
    const avgBpm = typeof data.avg_bpm === "number" ? data.avg_bpm : 132;
    const maxBpm = typeof data.max_bpm === "number" ? data.max_bpm : Math.min(185, avgBpm + 24);
    const startTime = typeof data.start_time === "string" && data.start_time ? data.start_time : "18:30";

    if (type === "户外骑行" || type === "骑行") {
      const km = dist ?? round1((duration / 60) * 25.5);
      const speed = duration > 0 ? round1((km * 60) / duration) : 25;
      state.extraRides.push({
        id: `demo-manual-ride-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        date,
        start: startTime.length === 5 ? `${startTime}:00` : startTime,
        km,
        moving: duration,
        elapsed: duration + 5,
        speed,
        peak: round1(speed + 12),
        ascent: Math.round(km * 7),
        kcal,
        hr: avgBpm,
        maxHr: maxBpm,
        cadence: 82,
        power: 180,
        np: 192,
        source: "igpsport",
      });
    } else {
      const list = state.workoutsByDate[date] ?? [];
      list.push({
        start_time: startTime,
        type,
        duration_minutes: duration,
        distance_km: dist,
        kcal,
        avg_bpm: avgBpm,
        max_bpm: maxBpm,
        source: "manual",
      });
      state.workoutsByDate[date] = list;
    }
  } else {
    const prev = state.fieldPatches[date] ?? {};
    const existingPatch = (prev[table] as Record<string, unknown> | undefined) ?? {};
    state.fieldPatches[date] = {
      ...prev,
      [table]: {
        ...existingPatch,
        ...data,
        source: "manual",
        updated_at: new Date().toISOString(),
      },
    };
  }

  writeNamespace("manual", state);
  return { ok: true, localDemo: true };
}

/* -------------------- Public Demo API: Diet -------------------- */

function getMergedCatalog(dietState = loadDietState()): FoodCatalogItem[] {
  const base = getSyntheticDataset().catalog;
  const deleted = new Set(dietState.deletedFoodIds);
  const map = new Map<string, FoodCatalogItem>();
  for (const item of base) {
    if (!deleted.has(item.id)) {
      map.set(item.id, {
        ...item,
        is_favorite: item.id in dietState.favoriteOverrides ? dietState.favoriteOverrides[item.id] : item.is_favorite,
      });
    }
  }
  for (const item of dietState.customFoods) {
    if (!deleted.has(item.id)) {
      map.set(item.id, {
        ...item,
        is_favorite: item.id in dietState.favoriteOverrides ? dietState.favoriteOverrides[item.id] : item.is_favorite,
      });
    }
  }
  return [...map.values()];
}

export async function demoFetchDietDay(date: string): Promise<DietDayDetailResponse> {
  const dietState = loadDietState();
  const entries = getEffectiveEntriesForDate(date, dietState);
  const { records } = buildMergedDataset();
  const row = records.find((r) => r.date === date);
  const totalKcal = row ? nutrition(row,Date.now()).values.total_kcal : null;
  const now = new Date().toISOString();

  const meals = {} as Record<MealType, DietMealSummary | null>;
  for (const m of MEAL_TYPES) {
    const list = entries.filter((e) => e.meal_type === m);
    if (!list.length) {
      meals[m] = null;
    } else {
      meals[m] = {
        date,
        meal_type: m,
        kcal: sumNums(list.map((x) => x.kcal)),
        protein_g: sumNums(list.map((x) => x.protein_g)),
        carbs_g: sumNums(list.map((x) => x.carbs_g)),
        fat_g: sumNums(list.map((x) => x.fat_g)),
        item_count: list.length,
        missing_kcal_count: list.filter((x) => x.kcal == null).length,
        missing_macro_count: list.filter((x) => x.protein_g == null || x.carbs_g == null || x.fat_g == null).length,
        estimated_count: list.filter((x) => x.estimation_status === "ai_estimated").length,
        updated_at: now,
      };
    }
  }

  const intakeKcal = sumNums(entries.map((x) => x.kcal));
  const proteinG = sumNums(entries.map((x) => x.protein_g));
  const carbsG = sumNums(entries.map((x) => x.carbs_g));
  const fatG = sumNums(entries.map((x) => x.fat_g));
  const usedMeals = MEAL_TYPES.filter((m) => meals[m] != null).length;

  const daySummary: DietDaySummary | null = entries.length
    ? {
        date,
        vvm_intake_kcal: intakeKcal,
        vvm_breakfast_kcal: meals.breakfast?.kcal ?? null,
        vvm_lunch_kcal: meals.lunch?.kcal ?? null,
        vvm_dinner_kcal: meals.dinner?.kcal ?? null,
        vvm_snack_kcal: meals.snack?.kcal ?? null,
        vvm_protein_g: proteinG,
        vvm_carbs_g: carbsG,
        vvm_fat_g: fatG,
        vvm_meals: usedMeals,
        vvm_foods: entries.length,
        vvm_missing_macro_foods: entries.filter((x) => x.protein_g == null).length,
        vvm_estimated_foods: entries.filter((x) => x.estimation_status === "ai_estimated").length,
        completeness: usedMeals >= 3 ? "complete" : "partial",
        active_source: "auto",
        source_confirmed_at: now,
        source_note: "体验版离线本地库",
        updated_at: now,
      }
    : null;

  return {
    success: true,
    version: `demo-diet-${Date.now()}`,
    date,
    entries,
    meals,
    day: daySummary,
    meta: {
      activeSource: entries.length ? "vvm" : "none",
      configuredSource: "auto",
      ownershipLocked: false,
      completeness: !entries.length ? "empty" : usedMeals >= 3 ? "complete" : "partial",
      hasLegacy: false,
      hasVvm: entries.length > 0,
      legacySource: null,
      legacyIntakeKcal: null,
      vvmIntakeKcal: intakeKcal,
      estimatedFoods: entries.filter((x) => x.estimation_status === "ai_estimated").length,
      missingMacroFoods: 0,
      foods: entries.length,
      meals: usedMeals,
      sourceConfirmedAt: now,
      sourceNote: "体验版离线本地库",
    },
    effective: {
      source: entries.length ? "vvm" : "none",
      intake_kcal: intakeKcal,
      breakfast_kcal: meals.breakfast?.kcal ?? null,
      lunch_kcal: meals.lunch?.kcal ?? null,
      dinner_kcal: meals.dinner?.kcal ?? null,
      snack_kcal: meals.snack?.kcal ?? null,
      protein_g: proteinG,
      carbs_g: carbsG,
      fat_g: fatG,
      total_kcal: totalKcal,
      balance_kcal: intakeKcal != null && totalKcal != null ? round1(intakeKcal - totalKcal) : null,
    },
    legacy: null,
  };
}

export async function demoParseDietText(payload: {
  date: string;
  meal_type: MealType;
  text: string;
  preferComplex?: boolean;
}): Promise<DietParseResponse> {
  // Brief natural local processing feel (zero network!)
  await new Promise((r) => setTimeout(r, 180));
  const catalog = getMergedCatalog();
  const segments = payload.text
    .split(/[\n,，、+＋;；]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ParsedFoodDraft[] = segments.map((seg, idx) => {
    const qtyMatch = seg.match(/(\d+(?:\.\d+)?)\s*(g|克|ml|毫升|个|根|片|份|碗|杯|勺)/i);
    let qty = qtyMatch ? Number(qtyMatch[1]) : 150;
    let unitRaw = qtyMatch ? qtyMatch[2].toLowerCase() : "g";
    const nameClean = seg
      .replace(/(\d+(?:\.\d+)?)\s*(g|克|ml|毫升|个|根|片|份|碗|杯|勺)/gi, "")
      .trim() || seg;

    const matched = catalog.find(
      (f) =>
        f.name.includes(nameClean) ||
        nameClean.includes(f.name) ||
        f.aliases.some((a) => nameClean.includes(a) || a.includes(nameClean)),
    );

    let unit: ParsedFoodDraft["unit"] = "g";
    let grams = qty;
    if (unitRaw === "ml" || unitRaw === "毫升") {
      unit = "ml";
      grams = qty;
    } else if (unitRaw === "个" || unitRaw === "根" || unitRaw === "片") {
      unit = "piece";
      grams = qty * (matched?.grams_per_unit ?? 65);
    } else if (unitRaw === "份" || unitRaw === "碗" || unitRaw === "杯" || unitRaw === "勺") {
      unit = "serving";
      grams = qty * (matched?.grams_per_unit ?? 200);
    } else if (!qtyMatch && matched?.grams_per_unit) {
      qty = matched.grams_per_unit;
      grams = matched.grams_per_unit;
    }

    const kcal100 = matched?.kcal_per_100g ?? 156;
    const p100 = matched?.protein_per_100g ?? 8.2;
    const c100 = matched?.carbs_per_100g ?? 18.5;
    const f100 = matched?.fat_per_100g ?? 5.4;
    const factor = grams / 100;

    return {
      tempId: `demo_draft_${Date.now()}_${idx}`,
      food_id: matched?.id ?? null,
      food_name: matched?.name ?? nameClean,
      cooking_state: matched?.cooking_state ?? "cooked",
      cooking_method: null,
      quantity: qty,
      unit,
      grams: round1(grams),
      kcal_per_100g: kcal100,
      protein_per_100g: p100,
      carbs_per_100g: c100,
      fat_per_100g: f100,
      kcal: round1(kcal100 * factor),
      protein_g: round1(p100 * factor),
      carbs_g: round1(c100 * factor),
      fat_g: round1(f100 * factor),
      source_type: matched ? "user_confirmed" : "ai_estimated",
      estimation_status: matched ? "confirmed_local" : "ai_estimated",
      matched_from: matched ? "local_ref" : "ai_live",
      needs_clarification: false,
      missing_fields: [],
      clarification_hints: [],
      raw_segment: seg,
    };
  });

  return {
    success: true,
    date: payload.date,
    meal_type: payload.meal_type,
    items,
    totals: {
      kcal: sumNums(items.map((x) => x.kcal)),
      protein_g: sumNums(items.map((x) => x.protein_g)),
      carbs_g: sumNums(items.map((x) => x.carbs_g)),
      fat_g: sumNums(items.map((x) => x.fat_g)),
      item_count: items.length,
      missing_kcal_count: 0,
      missing_macro_count: 0,
      estimated_count: items.filter((x) => x.estimation_status === "ai_estimated").length,
      incomplete_count: 0,
    },
    ai: {
      called: true,
      model: "demo-local-nutrition-v1",
      requestId: `demo-parse-${Date.now()}`,
      cacheHits: items.filter((x) => x.matched_from === "local_ref").length,
      aiParsedCount: items.filter((x) => x.matched_from === "ai_live").length,
      escalated: false,
      usage: {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        estimatedUsd: 0,
      },
    },
  };
}

export async function demoWriteDietEvent(event: DietEvent): Promise<DietAck & { success: true }> {
  const state = loadDietState();
  const now = new Date().toISOString();
  const affected = new Set<string>();
  const createdIds: string[] = [];

  if (event.action === "commit_entries") {
    const list = [...getEffectiveEntriesForDate(event.date, state)];
    for (const item of event.items) {
      const id = `demo_e_${Date.now()}_${Math.random().toString(16).slice(2, 7)}`;
      createdIds.push(id);
      list.push({
        id,
        date: event.date,
        meal_type: event.meal_type,
        food_id: item.food_id ?? null,
        food_name: item.food_name,
        cooking_state: item.cooking_state ?? "cooked",
        quantity: item.quantity,
        unit: item.unit,
        grams: item.grams ?? (item.unit === "g" || item.unit === "ml" ? item.quantity : null),
        kcal_per_100g: item.kcal_per_100g ?? null,
        protein_per_100g: item.protein_per_100g ?? null,
        carbs_per_100g: item.carbs_per_100g ?? null,
        fat_per_100g: item.fat_per_100g ?? null,
        kcal: item.kcal ?? null,
        protein_g: item.protein_g ?? null,
        carbs_g: item.carbs_g ?? null,
        fat_g: item.fat_g ?? null,
        source_type: item.source_type,
        estimation_status: item.estimation_status,
        raw_input: item.raw_input ?? null,
        ai_model: event.ai_model ?? null,
        ai_request_id: event.ai_request_id ?? null,
        created_at: now,
        updated_at: now,
      });
    }
    state.entriesByDate[event.date] = list;
    affected.add(event.date);
  } else if (event.action === "update_entry") {
    const allDates = new Set([
      ...Object.keys(state.entriesByDate),
      ...getSyntheticDataset().recentDietEntries.map((e) => e.date),
    ]);
    for (const d of allDates) {
      const list = getEffectiveEntriesForDate(d, state);
      const idx = list.findIndex((e) => e.id === event.entry_id);
      if (idx >= 0) {
        const updated = [...list];
        updated[idx] = { ...updated[idx], ...event.patch, updated_at: now };
        state.entriesByDate[d] = updated;
        affected.add(d);
        break;
      }
    }
  } else if (event.action === "delete_entry") {
    const allDates = new Set([
      ...Object.keys(state.entriesByDate),
      ...getSyntheticDataset().recentDietEntries.map((e) => e.date),
    ]);
    for (const d of allDates) {
      const list = getEffectiveEntriesForDate(d, state);
      if (list.some((e) => e.id === event.entry_id)) {
        state.entriesByDate[d] = list.filter((e) => e.id !== event.entry_id);
        affected.add(d);
        break;
      }
    }
  } else if (event.action === "copy_meal") {
    const src = getEffectiveEntriesForDate(event.source_date, state).filter(
      (e) => e.meal_type === event.source_meal_type,
    );
    const dst = [...getEffectiveEntriesForDate(event.target_date, state)];
    for (const e of src) {
      const id = `demo_cp_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
      createdIds.push(id);
      dst.push({ ...e, id, date: event.target_date, meal_type: event.target_meal_type, created_at: now, updated_at: now });
    }
    state.entriesByDate[event.target_date] = dst;
    affected.add(event.target_date);
  } else if (event.action === "apply_template") {
    const tpl = (await demoFetchDietTemplates()).find((t) => t.id === event.template_id);
    if (tpl) {
      const scale = event.scale ?? 1;
      const dst = [...getEffectiveEntriesForDate(event.date, state)];
      for (const item of tpl.items) {
        const id = `demo_tpl_e_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
        createdIds.push(id);
        dst.push({
          ...item,
          id,
          date: event.date,
          meal_type: event.meal_type,
          quantity: round1(item.quantity * scale),
          grams: item.grams != null ? round1(item.grams * scale) : null,
          kcal: item.kcal != null ? round1(item.kcal * scale) : null,
          protein_g: item.protein_g != null ? round1(item.protein_g * scale) : null,
          carbs_g: item.carbs_g != null ? round1(item.carbs_g * scale) : null,
          fat_g: item.fat_g != null ? round1(item.fat_g * scale) : null,
          raw_input: null,
          ai_model: null,
          ai_request_id: null,
          created_at: now,
          updated_at: now,
        });
      }
      state.entriesByDate[event.date] = dst;
      affected.add(event.date);
    }
  } else if (event.action === "upsert_food") {
    const f = event.food;
    const id = f.id || `demo_food_custom_${Date.now()}`;
    const item: FoodCatalogItem = {
      id,
      name: f.name,
      normalized_name: f.name.toLowerCase(),
      aliases: f.aliases ?? [],
      category: f.category ?? "自定义食物",
      cooking_state: f.cooking_state ?? "ready",
      default_unit: f.default_unit ?? "g",
      grams_per_unit: f.grams_per_unit ?? null,
      kcal_per_100g: f.kcal_per_100g ?? null,
      protein_per_100g: f.protein_per_100g ?? null,
      carbs_per_100g: f.carbs_per_100g ?? null,
      fat_per_100g: f.fat_per_100g ?? null,
      source_type: f.source_type,
      estimation_status: f.estimation_status ?? "exact_label",
      brand: f.brand ?? null,
      serving_desc: f.serving_desc ?? null,
      is_favorite: Boolean(f.is_favorite),
      use_count: 1,
      last_used_at: now,
      created_at: now,
      updated_at: now,
    };
    state.customFoods = [item, ...state.customFoods.filter((x) => x.id !== id)];
    createdIds.push(id);
  } else if (event.action === "toggle_favorite") {
    state.favoriteOverrides[event.food_id] = event.is_favorite;
  } else if (event.action === "delete_food") {
    if (!state.deletedFoodIds.includes(event.food_id)) state.deletedFoodIds.push(event.food_id);
  } else if (event.action === "save_template") {
    const t = event.template;
    const id = t.id || `demo_tpl_custom_${Date.now()}`;
    const items = t.items.map((x) => ({
      food_id: x.food_id ?? null,
      food_name: x.food_name,
      cooking_state: x.cooking_state ?? ("cooked" as const),
      quantity: x.quantity,
      unit: x.unit,
      grams: x.grams ?? null,
      kcal_per_100g: x.kcal_per_100g ?? null,
      protein_per_100g: x.protein_per_100g ?? null,
      carbs_per_100g: x.carbs_per_100g ?? null,
      fat_per_100g: x.fat_per_100g ?? null,
      kcal: x.kcal ?? null,
      protein_g: x.protein_g ?? null,
      carbs_g: x.carbs_g ?? null,
      fat_g: x.fat_g ?? null,
      source_type: x.source_type,
      estimation_status: x.estimation_status,
    }));
    const tpl: DietTemplate = {
      id,
      name: t.name,
      default_meal_type: t.default_meal_type ?? null,
      items,
      total_kcal: sumNums(items.map((x) => x.kcal)),
      total_protein_g: sumNums(items.map((x) => x.protein_g)),
      total_carbs_g: sumNums(items.map((x) => x.carbs_g)),
      total_fat_g: sumNums(items.map((x) => x.fat_g)),
      use_count: 1,
      last_used_at: now,
      created_at: now,
      updated_at: now,
    };
    state.customTemplates = [tpl, ...state.customTemplates.filter((x) => x.id !== id)];
    createdIds.push(id);
  } else if (event.action === "delete_template") {
    if (!state.deletedTemplateIds.includes(event.template_id)) state.deletedTemplateIds.push(event.template_id);
  }

  writeNamespace("diet", state);
  return {
    success: true,
    stream: "vitaviz-demo-local",
    seq: Date.now(),
    rev: Date.now(),
    version: `demo-${Date.now()}`,
    id: event.eventId,
    digest: "demo-local",
    result: "applied",
    affectedDates: [...affected],
    createdIds,
  };
}

export async function demoFetchDietFoods(params?: {
  q?: string;
  favorites?: boolean;
  limit?: number;
}): Promise<FoodCatalogItem[]> {
  let list = getMergedCatalog();
  if (params?.favorites) list = list.filter((f) => f.is_favorite);
  if (params?.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    list = list.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.aliases.some((a) => a.toLowerCase().includes(q)),
    );
  }
  return params?.limit ? list.slice(0, params.limit) : list;
}

export async function demoFetchDietTemplates(): Promise<DietTemplate[]> {
  const state = loadDietState();
  const deleted = new Set(state.deletedTemplateIds);
  const base = getSyntheticDataset().templates.filter((t) => !deleted.has(t.id));
  const custom = state.customTemplates.filter((t) => !deleted.has(t.id));
  return [...custom, ...base];
}

export async function demoFetchRecentMeals(limit = 12): Promise<RecentMealRecord[]> {
  const today = beijingToday();
  const state = loadDietState();
  const out: RecentMealRecord[] = [];
  for (let offset = 0; offset < 10 && out.length < limit; offset++) {
    const d = shiftDateStr(today, -offset);
    const entries = getEffectiveEntriesForDate(d, state);
    for (const m of MEAL_TYPES) {
      const items = entries.filter((e) => e.meal_type === m);
      if (!items.length) continue;
      out.push({
        date: d,
        meal_type: m,
        kcal: sumNums(items.map((x) => x.kcal)),
        protein_g: sumNums(items.map((x) => x.protein_g)),
        carbs_g: sumNums(items.map((x) => x.carbs_g)),
        fat_g: sumNums(items.map((x) => x.fat_g)),
        item_count: items.length,
        items,
      });
      if (out.length >= limit) break;
    }
  }
  return out;
}

export async function demoFetchDietAiUsage(): Promise<DietAiUsageResponse> {
  return {
    success: true,
    category: "diet_parse",
    limits: { dailyUsd: 0, monthlyUsd: 0, dailyMaxRequests: 999 },
    usage: { attempts: 0, totalTokens: 0, estimatedUsd: 0 },
    budget: {
      dailyRequests: 0,
      dailyAttempts: 0,
      dailyEstimatedUsd: 0,
      monthlyRequests: 0,
      monthlyEstimatedUsd: 0,
    },
  };
}

/* -------------------- Public Demo API: Local Health Reports -------------------- */

function mv(value: number | null, unit: string, evidenceId?: string, sources: string[] = ["health_connect"]): MeasuredValue {
  return {
    value,
    unit,
    quality: value != null ? "observed" : "missing",
    estimated: false,
    sources: value != null ? sources : [],
    evidenceId,
  };
}

function weekWindowFor(dateStr: string): [string, string] {
  const dow = new Date(`${dateStr}T12:00:00+08:00`).getUTCDay();
  const isoDow = dow === 0 ? 7 : dow;
  const start = shiftDateStr(dateStr, -(isoDow - 1));
  const end = shiftDateStr(start, 6);
  return [start, end];
}

function latestCompletedWeekSunday(today = beijingToday()): string {
  const dow = new Date(`${today}T12:00:00+08:00`).getUTCDay();
  const isoDow = dow === 0 ? 7 : dow;
  return shiftDateStr(today, -isoDow);
}

function buildFactPack(type: ReportType, targetDate: string): ReportFactPack {
  const { records, rides } = buildMergedDataset();
  const [startDate, endDate] = type === "weekly" ? weekWindowFor(targetDate) : [targetDate, targetDate];
  const baselineEndDate = shiftDateStr(startDate, -1);
  const baselineStartDate = shiftDateStr(baselineEndDate, type === "weekly" ? -27 : -13);

  const windowRows = records.filter((r) => r.date >= startDate && r.date <= endDate);
  const baseRows = records.filter((r) => r.date >= baselineStartDate && r.date <= baselineEndDate);
  const windowRides = rides.filter((r) => r.date >= startDate && r.date <= endDate);

  const trendStart = type === "weekly" ? startDate : shiftDateStr(endDate, -6);
  const trendRows = records.filter((r) => r.date >= trendStart && r.date <= endDate);

  const sleepMin = meanNums(windowRows.map((r) => r.daily_sleep?.total_minutes));
  const nightMin = meanNums(windowRows.map((r) => r.daily_sleep?.night_minutes));
  const napMin = meanNums(windowRows.map((r) => r.daily_sleep?.nap_minutes));
  const deepMin = meanNums(windowRows.map((r) => r.daily_sleep?.deep_minutes));
  const lightMin = meanNums(windowRows.map((r) => r.daily_sleep?.light_minutes));
  const remMin = meanNums(windowRows.map((r) => r.daily_sleep?.rem_minutes));
  const awakeMin = meanNums(windowRows.map((r) => r.daily_sleep?.awake_minutes));
  const deepPct = meanNums(windowRows.map((r) => r.daily_sleep?.deep_pct));
  const lightPct = meanNums(windowRows.map((r) => r.daily_sleep?.light_pct));
  const remPct = meanNums(windowRows.map((r) => r.daily_sleep?.rem_pct));
  const effPct = meanNums(windowRows.map((r) => r.daily_sleep?.efficiency_pct));

  const rhr = meanNums(windowRows.map((r) => r.daily_heart_rate?.resting_bpm));
  const avgHr = meanNums(windowRows.map((r) => r.daily_heart_rate?.avg_bpm));
  const minHr = meanNums(windowRows.map((r) => r.daily_heart_rate?.min_bpm));
  const maxHr = meanNums(windowRows.map((r) => r.daily_heart_rate?.max_bpm));
  const spo2 = meanNums(windowRows.map((r) => r.daily_sleep?.sleep_spo2));

  const stepsVal = meanNums(windowRows.map((r) => r.daily_activity?.steps));
  const unclosed=windowRows.filter(r=>r.energy_view && ["live","pending","conflict"].includes(r.energy_view.state)).length;
  const activeKcal = meanNums(windowRows.map((r) => r.daily_activity?.active_kcal));
  const totalKcal = meanNums(windowRows.map((r) => r.daily_activity?.total_kcal));
  const intakeKcal = meanNums(windowRows.map((r) => r.daily_diet?.intake_kcal));
  const proteinG = meanNums(windowRows.map((r) => r.daily_diet?.protein_g));
  const carbsG = meanNums(windowRows.map((r) => r.daily_diet?.carbs_g));
  const fatG = meanNums(windowRows.map((r) => r.daily_diet?.fat_g));
  const balances = windowRows.map(r=>nutrition(r).values.balance_kcal).filter((v):v is number=>v!=null);
  const balanceKcal = meanNums(balances);

  const workoutItems: ReportWorkoutItem[] = [];
  for (const r of windowRows) {
    for (const w of r.workouts) {
      workoutItems.push({
        date: r.date,
        start: w.start_time ?? null,
        type: w.type ?? "运动",
        durationMinutes: w.duration_minutes ?? null,
        distanceKm: w.distance_km ?? null,
        kcal: w.kcal ?? null,
        estimatedKcal: false,
        avgBpm: w.avg_bpm ?? null,
        maxBpm: w.max_bpm ?? null,
        source: w.source,
        matchStatus: "matched",
      });
    }
  }
  for (const ride of windowRides) {
    workoutItems.push({
      date: ride.date,
      start: ride.start.slice(0, 5),
      type: "户外骑行",
      durationMinutes: ride.moving,
      distanceKm: ride.km,
      kcal: ride.kcal,
      estimatedKcal: false,
      avgBpm: ride.hr,
      maxBpm: ride.maxHr,
      source: "igpsport",
      matchStatus: "matched",
    });
  }

  const strengthItems = workoutItems.filter((w) => w.type === "力量训练");
  const runItems = workoutItems.filter((w) => w.type === "户外跑步");
  const cycleItems = workoutItems.filter((w) => w.type === "户外骑行");

  const mkSport = (
    cat: ReportSportCategory["category"],
    label: string,
    items: ReportWorkoutItem[],
    evId: string,
  ): ReportSportCategory => ({
    category: cat,
    label,
    sessionsCount: items.length,
    explicitZero: items.length === 0,
    totalMinutes: sumNums(items.map((x) => x.durationMinutes)) ?? 0,
    totalDistanceKm: sumNums(items.map((x) => x.distanceKm)),
    totalKcal: sumNums(items.map((x) => x.kcal)) ?? 0,
    estimatedKcalCount: 0,
    avgBpm: meanNums(items.map((x) => x.avgBpm)),
    avgPaceMinPerKm:
      cat === "running" && sumNums(items.map((x) => x.distanceKm))
        ? round1((sumNums(items.map((x) => x.durationMinutes)) ?? 0) / (sumNums(items.map((x) => x.distanceKm)) ?? 1))
        : null,
    avgSpeedKmh: cat === "cycling" ? meanNums(windowRides.map((r) => r.speed)) : null,
    peakSpeedKmh: cat === "cycling" && windowRides.length ? Math.max(...windowRides.map((r) => r.peak ?? 0)) : null,
    totalAscentM: cat === "cycling" ? sumNums(windowRides.map((r) => r.ascent)) : null,
    avgCadenceRpm: cat === "cycling" ? meanNums(windowRides.map((r) => r.cadence)) : null,
    avgPowerW: cat === "cycling" ? meanNums(windowRides.map((r) => r.power)) : null,
    possibleDuplicates: 0,
    sources: items.length ? [cat === "cycling" ? "igpsport" : "health_connect"] : [],
    sessions: items,
    evidenceId: evId,
  });

  const evidenceCatalog: EvidenceRef[] = [
    { id: "ev_sleep", date: startDate, endDate, metric: "sleep_total", label: "总睡眠时长", value: sleepMin, unit: "min", quality: "observed", estimated: false, sources: ["health_connect"] },
    { id: "ev_rhr", date: startDate, endDate, metric: "resting_bpm", label: "静息心率", value: rhr, unit: "bpm", quality: "observed", estimated: false, sources: ["health_connect"] },
    { id: "ev_steps", date: startDate, endDate, metric: "steps", label: "日均步数", value: stepsVal, unit: "步", quality: "observed", estimated: false, sources: ["health_connect"] },
    { id: "ev_diet", date: startDate, endDate, metric: "intake_kcal", label: "饮食摄入", value: intakeKcal, unit: "kcal", quality: "observed", estimated: false, sources: ["vvm"] },
    { id: "ev_energy", date: startDate, endDate, metric: "total_kcal", label: "全天总消耗", value: totalKcal, unit: "kcal", quality: "observed", estimated: false, sources: ["health_connect"] },
    { id: "ev_sports", date: startDate, endDate, metric: "workouts", label: "专项运动", value: workoutItems.length, unit: "次", quality: "observed", estimated: false, sources: ["health_connect", "igpsport"] },
  ];

  const mkCompare = (
    metric: string,
    label: string,
    unit: string,
    curr: number | null,
    baseVal: number | null,
    evId: string,
  ): BaselineCompareItem => {
    const delta = curr != null && baseVal != null ? round1(curr - baseVal) : null;
    const pct = delta != null && baseVal ? round1((delta / baseVal) * 100) : null;
    return {
      metric,
      label,
      unit,
      currentValue: curr,
      currentDays: windowRows.length,
      currentTotalDays: windowRows.length,
      currentEstimated: false,
      baselineMean: baseVal,
      baselineDays: baseRows.length,
      baselineTotalDays: baseRows.length,
      baselineEstimated: false,
      delta,
      percentChange: pct,
      lowSampleWarning: false,
      direction: delta == null ? "unavailable" : Math.abs(delta) < 0.5 ? "flat" : delta > 0 ? "up" : "down",
      sources: ["health_connect"],
      evidenceId: evId,
    };
  };

  const baselineComparison: BaselineCompareItem[] = [
    mkCompare("sleep_total", "总睡眠时长", "min", sleepMin, meanNums(baseRows.map((r) => r.daily_sleep?.total_minutes)), "ev_sleep"),
    mkCompare("resting_bpm", "静息心率", "bpm", rhr, meanNums(baseRows.map((r) => r.daily_heart_rate?.resting_bpm)), "ev_rhr"),
    mkCompare("steps", "日常步数", "步", stepsVal, meanNums(baseRows.map((r) => r.daily_activity?.steps)), "ev_steps"),
    mkCompare("intake_kcal", "饮食摄入", "kcal", intakeKcal, meanNums(baseRows.map((r) => r.daily_diet?.intake_kcal)), "ev_diet"),
    mkCompare("total_kcal", "全天总消耗", "kcal", totalKcal, meanNums(baseRows.map((r) => r.daily_activity?.total_kcal)), "ev_energy"),
  ];

  const trendDays: ReportTrendPoint[] = trendRows.map((r) => {
    const dayRides = rides.filter((x) => x.date === r.date);
    const wMin =
      r.workouts.reduce((s, w) => s + (w.duration_minutes ?? 0), 0) +
      dayRides.reduce((s, x) => s + (x.moving ?? 0), 0);
    return {
      date: r.date,
      sleepHours: r.daily_sleep?.total_minutes != null ? round1(r.daily_sleep.total_minutes / 60) : null,
      restingBpm: r.daily_heart_rate?.resting_bpm ?? null,
      steps: r.daily_activity?.steps ?? null,
      intakeKcal: r.daily_diet?.intake_kcal ?? null,
      totalKcal: r.daily_activity?.total_kcal ?? null,
      totalKcalEstimated: false,
      workoutMinutes: wMin || null,
    };
  });

  const totalDays = windowRows.length || 1;
  return {
    schemaVersion: "health-report/v1",
    ruleVersion: "demo-report-rules/v1.0",
    reportType: type,
    startDate,
    endDate,
    baselineStartDate,
    baselineEndDate,
    evaluatedAt: new Date().toISOString(),
    timezone: "Asia/Shanghai",
    closure: {
      status: unclosed?"provisional":"complete",
      reasons: [],
      reasonLabels: [],
      preMidnightArchive: false,
      latestRecordAt: new Date().toISOString(),
      closedDays: totalDays-unclosed,
      provisionalDays: unclosed,
      totalDays,
      pendingReviewCount: 0,
      coreCompleteness: 1,
    },
    dataSufficiency: {
      sufficientForAi: true,
      reason: null,
      validCoreMetrics: 6,
      coveredDays: totalDays,
      totalDays,
    },
    sources: ["health_connect", "vvm", "igpsport"],
    sleep: {
      totalMinutes: mv(sleepMin, "min", "ev_sleep"),
      nightMinutes: mv(nightMin, "min", "ev_sleep"),
      napMinutes: mv(napMin, "min", "ev_sleep"),
      deepMinutes: mv(deepMin, "min", "ev_sleep"),
      lightMinutes: mv(lightMin, "min", "ev_sleep"),
      remMinutes: mv(remMin, "min", "ev_sleep"),
      awakeMinutes: mv(awakeMin, "min", "ev_sleep"),
      deepPct: mv(deepPct, "%", "ev_sleep"),
      lightPct: mv(lightPct, "%", "ev_sleep"),
      remPct: mv(remPct, "%", "ev_sleep"),
      efficiencyPct: mv(effPct, "%", "ev_sleep"),
      wakeTime: windowRows.at(-1)?.daily_sleep?.wake_time ?? "07:15",
      validDays: windowRows.length,
      totalDays,
      napDays: windowRows.filter((r) => (r.daily_sleep?.nap_minutes ?? 0) > 0).length,
      regularity: type === "weekly"
        ? {
            wakeTimeSamples: windowRows.length,
            avgWakeTime: "07:22",
            wakeTimeStdMin: 18,
            wakeTimeSpanMin: 55,
            grade: "regular",
          }
        : null,
    },
    heart: {
      restingBpm: mv(rhr, "bpm", "ev_rhr"),
      avgBpm: mv(avgHr, "bpm", "ev_rhr"),
      minBpm: mv(minHr, "bpm", "ev_rhr"),
      maxBpm: mv(maxHr, "bpm", "ev_rhr"),
      sleepSpo2: mv(spo2, "%", "ev_rhr"),
      hrCoverageGrade: "full_day_4q",
      validRestingDays: windowRows.length,
      totalDays,
    },
    activity: {
      steps: mv(stepsVal, "步", "ev_steps"),
      stepCoverageGrade: "observed_closed_day",
      workoutCount: mv(workoutItems.length, "次", "ev_sports"),
      workoutMinutes: mv(sumNums(workoutItems.map((x) => x.durationMinutes)) ?? 0, "min", "ev_sports"),
      validStepDays: windowRows.length,
      totalDays,
      workouts: workoutItems,
    },
    sports: {
      strength: mkSport("strength", "力量训练", strengthItems, "ev_sports"),
      running: mkSport("running", "户外跑步", runItems, "ev_sports"),
      cycling: mkSport("cycling", "户外骑行", cycleItems, "ev_sports"),
      other: mkSport("other", "其他运动", [], "ev_sports"),
    },
    diet: {
      intakeKcal: mv(intakeKcal, "kcal", "ev_diet", ["vvm"]),
      proteinG: mv(proteinG, "g", "ev_diet", ["vvm"]),
      carbsG: mv(carbsG, "g", "ev_diet", ["vvm"]),
      fatG: mv(fatG, "g", "ev_diet", ["vvm"]),
      meals: {
        breakfastKcal: mv(meanNums(windowRows.map((r) => r.daily_diet?.breakfast_kcal)), "kcal", "ev_diet", ["vvm"]),
        lunchKcal: mv(meanNums(windowRows.map((r) => r.daily_diet?.lunch_kcal)), "kcal", "ev_diet", ["vvm"]),
        dinnerKcal: mv(meanNums(windowRows.map((r) => r.daily_diet?.dinner_kcal)), "kcal", "ev_diet", ["vvm"]),
        snackKcal: mv(meanNums(windowRows.map((r) => r.daily_diet?.snack_kcal)), "kcal", "ev_diet", ["vvm"]),
      },
      recordedMealSlots: 4,
      mealsCount: 3.6,
      foodsCount: 9,
      missingMacroFoods: 0,
      estimatedFoods: 0,
      estimatedDays: 0,
      recordedDays: windowRows.length,
      fourMealCompleteDays: windowRows.filter((r) => (r.daily_diet?.meals ?? 0) >= 4).length,
      totalDays,
      completenessLabel: "完整记录",
      hasCorrectionOrConflict: false,
      sources: ["vvm"],
    },
    energy: {
      activeKcal: mv(activeKcal, "kcal", "ev_energy"),
      totalKcal: mv(totalKcal, "kcal", "ev_energy"),
      balanceKcal: mv(balanceKcal, "kcal", "ev_energy"),
      displayActiveKcal: activeKcal!=null,
      displayTotalKcal: totalKcal!=null,
      displayBalanceKcal: balanceKcal!=null,
      isProvisional: !!unclosed,
      energyStatus: unclosed?"provisional":"estimated",
      rejectionReasons: [],
      measuredDays: 0,
      estimatedDays: totalDays-unclosed,
      provisionalDays: unclosed,
      unavailableDays: 0,
      balanceAvailableDays: balances.length,
      balanceClosedDays: balances.length,
      balanceProvisionalDays: 0,
      totalDays,
      estimationCoveragePct: 100*(1-unclosed/totalDays),
      provisionalCoveragePct: 100*unclosed/totalDays,
      availabilityPct: 100*(1-unclosed/totalDays),
    },
    baselineComparison,
    quality: {
      missingItems: [],
      pendingReviewItems: [],
      anomalies: [],
      caveats: ["当前为 VitaViz Showcase 离线虚拟演示数据，所有分析均在本地完成，不产生云端 API 费用。"],
    },
    charts: { trendDays },
    evidenceCatalog,
  };
}

function buildLocalReportAnalysis(fp: ReportFactPack): ReportAnalysis {
  const prefix=fp.reportType==="weekly"?"日均":"";
  const sleep=fp.sleep.totalMinutes.value;
  const steps=fp.activity.steps.value;
  const heart=fp.heart.avgBpm.value;
  const intake=fp.diet.intakeKcal.value;
  const balance=fp.energy.balanceKcal.value;
  const headline=sleep!=null && steps!=null ? `${prefix}睡眠 ${formatDurationHm(sleep)}，步行 ${Math.round(steps)} 步` : "本期健康记录";
  const sections:ReportAnalysis["domainSections"]=[];
  if(sleep!=null)sections.push({domain:"sleep",title:"睡眠",summary:`${prefix}睡眠 ${formatDurationHm(sleep)}`+(fp.sleep.deepMinutes.value!=null?"，深睡 "+formatDurationHm(fp.sleep.deepMinutes.value):""),evidenceIds:["ev_sleep"]});
  if(heart!=null)sections.push({domain:"heart",title:"心率",summary:`平均心率 ${round1(heart)} bpm`,evidenceIds:["ev_rhr"]});
  if(intake!=null)sections.push({domain:"diet",title:"饮食",summary:`${prefix}摄入 ${Math.round(intake)} kcal`+(balance!=null?"，热量盈亏 "+formatSignedInt(balance)+" kcal":""),evidenceIds:["ev_diet","ev_energy"]});
  if(steps!=null)sections.push({domain:"activity",title:"活动",summary:`${prefix}步行 ${Math.round(steps)} 步`+(fp.activity.workoutCount.value!=null?"，运动 "+fp.activity.workoutCount.value+" 次":""),evidenceIds:["ev_steps","ev_sports"]});
  return {
    headline, executiveSummary:headline+"。", highlights:[], domainSections:sections,
    anomaliesAndCaveats: [
      {
        severity: "info",
        title: "离线演示模式说明",
        detail: "本报告基于 VitaViz Showcase 本地虚拟数据集与您的本地新增记录实时生成，不连接任何外部服务器。",
        evidenceIds: ["ev_sleep", "ev_energy"],
      },
    ],
    nextActions: [
      "保持 23:00 前准备入睡的规律作息，稳固深睡与 REM 占比。",
      "中高强度骑行或跑步日可在训练后 60 分钟内补充 25–30g 优质蛋白与适量复合碳水。",
      "建议每周保留 1–2 天低心率轻松恢复日，避免连续高强度叠加。",
    ],
    safetyDisclaimer: "以上内容为 VitaViz Showcase 本地模拟健康分析，仅供产品交互体验参考，不构成医疗诊断建议。",
    citationsUsed: ["ev_sleep", "ev_rhr", "ev_steps", "ev_diet", "ev_energy", "ev_sports"],
  };
}

function makeReportRecord(
  type: ReportType,
  targetDate: string,
  options?: { modelMode?: ReportModelMode; programmaticOnly?: boolean; id?: number },
): HealthReportRecord {
  const fp = buildFactPack(type, targetDate);
  const analysis = buildLocalReportAnalysis(fp);
  const now = new Date().toISOString();
  const key = `${type}:${fp.startDate}:${fp.endDate}`;
  return {
    id: options?.id ?? Math.floor(Date.now() % 1000000),
    reportKey: key,
    reportType: type,
    startDate: fp.startDate,
    endDate: fp.endDate,
    inputDigest: `demo-${key}`,
    currentInputDigest: `demo-${key}`,
    ruleVersion: fp.ruleVersion,
    modelVersion: options?.programmaticOnly ? "programmatic-local" : "demo-local-analyst-v1",
    modelMode: options?.modelMode ?? "standard",
    generationMode: options?.programmaticOnly ? "programmatic" : "ai",
    status: fp.closure.status,
    baseStatus: fp.closure.status,
    isStale: false,
    staleReason: null,
    staleDetectedAt: null,
    generatedAt: now,
    triggerSource: "manual",
    factPack: fp,
    analysis,
    usage: {
      aiCalled: !options?.programmaticOnly,
      model: options?.programmaticOnly ? "programmatic" : "demo-local-analyst-v1",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHitTokens: 0,
      estimatedUsd: 0,
      pricingVersion: "demo-free",
      durationMs: 210,
      billingCategory: type === "weekly" ? "report_weekly" : "report_daily",
    },
    cacheHit: false,
  };
}

function ensureInitialDemoReports(): DemoReportsState {
  const state = loadReportsState();
  if (state.reports.length > 0) return state;
  const today = beijingToday();
  const yesterday = shiftDateStr(today, -1);
  const dayBefore = shiftDateStr(today, -2);
  const lastSunday = latestCompletedWeekSunday(today);
  const prevSunday = shiftDateStr(lastSunday, -7);

  state.reports = [
    makeReportRecord("daily", yesterday, { id: 1001 }),
    makeReportRecord("daily", dayBefore, { id: 1002 }),
    makeReportRecord("weekly", lastSunday, { id: 2001 }),
    makeReportRecord("weekly", prevSunday, { id: 2002 }),
  ];
  writeNamespace("reports", state);
  return state;
}

function zeroReportUsage(category: "report_daily" | "report_weekly"): ReportCategoryUsageResponse {
  const iso = new Date().toISOString();
  return {
    category,
    limits: { dailyUsd: 0, monthlyUsd: 0, dailyMaxRequests: 999 },
    usage: {
      attempts: 0,
      unknownUsageAttempts: 0,
      unpricedAttempts: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHitTokens: 0,
      estimatedUsd: 0,
      pricingVersion: "demo-free",
      currency: "USD",
    },
    budget: {
      dayStartIso: iso,
      monthStartIso: iso,
      dailyRequests: 0,
      dailyAttempts: 0,
      dailyEstimatedUsd: 0,
      monthlyRequests: 0,
      monthlyAttempts: 0,
      monthlyEstimatedUsd: 0,
    },
  };
}

export async function demoFetchLatestReports() {
  const state = ensureInitialDemoReports();
  const dailies = state.reports.filter((r) => r.reportType === "daily").sort((a, b) => b.startDate.localeCompare(a.startDate));
  const weeklies = state.reports.filter((r) => r.reportType === "weekly").sort((a, b) => b.startDate.localeCompare(a.startDate));
  return {
    success: true as const,
    daily: dailies[0] ?? null,
    weekly: weeklies[0] ?? null,
    schedule: state.schedule,
    usage: {
      daily: zeroReportUsage("report_daily"),
      weekly: zeroReportUsage("report_weekly"),
    },
  };
}

export async function demoFetchReportList(options: { type?: ReportType; limit?: number; offset?: number } = {}) {
  const state = ensureInitialDemoReports();
  let list = state.reports.slice().sort((a, b) => b.endDate.localeCompare(a.endDate));
  if (options.type) list = list.filter((r) => r.reportType === options.type);
  const start = options.offset ?? 0;
  const end = options.limit ? start + options.limit : undefined;
  const items: HealthReportListItem[] = list.slice(start, end).map((r) => ({
    id: r.id,
    reportKey: r.reportKey,
    reportType: r.reportType,
    startDate: r.startDate,
    endDate: r.endDate,
    status: r.status,
    baseStatus: r.baseStatus,
    isStale: r.isStale,
    staleReason: r.staleReason,
    generationMode: r.generationMode,
    modelVersion: r.modelVersion,
    modelMode: r.modelMode,
    generatedAt: r.generatedAt,
    triggerSource: r.triggerSource,
    headline: r.analysis.headline,
    sources: r.factPack.sources,
    estimatedUsd: 0,
    totalTokens: 0,
  }));
  return { success: true as const, items };
}

export async function demoFetchReportDetail(options: {
  type: ReportType;
  date?: string;
  startDate?: string;
  endDate?: string;
  id?: number;
}) {
  const state = ensureInitialDemoReports();
  const targetDate = options.date || options.startDate || (options.type === "weekly" ? latestCompletedWeekSunday() : shiftDateStr(beijingToday(), -1));
  const [winStart, winEnd] = options.type === "weekly" ? weekWindowFor(targetDate) : [targetDate, targetDate];
  const found =
    options.id != null
      ? state.reports.find((r) => r.id === options.id) ?? null
      : state.reports.find((r) => r.reportType === options.type && r.startDate === winStart && r.endDate === winEnd) ?? null;
  const previewFactPack = found?.factPack ?? buildFactPack(options.type, targetDate);
  return {
    success: true as const,
    exists: Boolean(found),
    report: found,
    previewFactPack,
    currentInputDigest: `demo-${options.type}:${winStart}:${winEnd}`,
  };
}

export async function demoGenerateReport(payload: {
  type: ReportType;
  date?: string;
  startDate?: string;
  modelMode?: ReportModelMode;
  force?: boolean;
  programmaticOnly?: boolean;
}) {
  await new Promise((r) => setTimeout(r, 260));
  const state = ensureInitialDemoReports();
  const targetDate = payload.date || payload.startDate || (payload.type === "weekly" ? latestCompletedWeekSunday() : shiftDateStr(beijingToday(), -1));
  const rec = makeReportRecord(payload.type, targetDate, {
    modelMode: payload.modelMode,
    programmaticOnly: payload.programmaticOnly,
  });
  state.reports = [rec, ...state.reports.filter((x) => x.reportKey !== rec.reportKey)].slice(0, 40);
  writeNamespace("reports", state);
  return { success: true as const, report: rec };
}

export async function demoFetchReportSettings() {
  const state = ensureInitialDemoReports();
  return { success: true as const, settings: state.schedule };
}

export async function demoUpdateReportSettings(patch: Partial<Omit<ReportScheduleConfig, "timezone" | "updatedAt">>) {
  const state = ensureInitialDemoReports();
  state.schedule = { ...state.schedule, ...patch, updatedAt: new Date().toISOString() };
  writeNamespace("reports", state);
  return { success: true as const, settings: state.schedule };
}

export async function demoFetchReportUsage() {
  return {
    success: true as const,
    daily: zeroReportUsage("report_daily"),
    weekly: zeroReportUsage("report_weekly"),
  };
}

export async function demoFetchReportRuns(): Promise<{ success: true; runs: ReportJobRunRecord[] }> {
  return { success: true, runs: [] };
}

/* -------------------- Public Demo API: Local Mock AI Chat -------------------- */

const demoLastTopicByConv = new Map<string, "sleep" | "diet" | "sport" | "heart" | "overview">();

export async function demoFetchAiHealth(): Promise<AiHealthResponse> {
  return {
    success: true,
    service: "ok",
    provider: "deepseek",
    providerStatus: "ready",
    configured: true,
    keyConfigured: true,
    modelsConfigured: true,
    models: {
      standard: "demo-local-assistant",
      complex: "demo-local-assistant",
    },
  };
}

export async function demoFetchAiSession(): Promise<AiAuthSessionResponse> {
  return {
    success: true,
    authenticated: true,
    expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    remember: true,
    dbReady: true,
    dbLatestDate: beijingToday(),
  };
}

export async function demoFetchAiUsage(): Promise<AiUsageResponse> {
  return {
    success: true,
    usage: {
      attempts: 0,
      unknownUsageAttempts: 0,
      unpricedAttempts: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHitTokens: 0,
      estimatedUsd: 0,
      pricingVersion: "demo-free",
      currency: "USD",
    },
  };
}

export async function demoFetchAiBudget(): Promise<AiBudgetResponse> {
  const iso = new Date().toISOString();
  const { records, rides } = buildMergedDataset();
  return {
    success: true,
    limits: { dailyUsd: 0, monthlyUsd: 0, dailyMaxRequests: 999 },
    current: {
      dayStartIso: iso,
      monthStartIso: iso,
      dailyRequests: 0,
      dailyAttempts: 0,
      dailyEstimatedUsd: 0,
      monthlyRequests: 0,
      monthlyAttempts: 0,
      monthlyEstimatedUsd: 0,
    },
    database: {
      ready: true,
      generationId: "demo-synthetic-v1",
      days: records.length,
      rides: rides.length,
      latestDate: records.at(-1)?.date ?? beijingToday(),
      sha256: "demo-local",
      updatedAt: iso,
      hasBackup: false,
    },
  };
}

export async function demoSendAiChat(params: {
  message: string;
  model: AiModelMode;
  conversationId?: string;
}, signal?: AbortSignal): Promise<AiChatResponse> {
  // Brief local thinking delay (~850ms) so the "." -> ".." -> "..." loader & cancel are testable offline
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, 850);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      } else {
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        }, { once: true });
      }
    }
  });

  const q = params.message.trim();
  const { records, rides } = buildMergedDataset();
  const today = beijingToday();
  const last7 = records.filter((r) => r.date >= shiftDateStr(today, -6));
  const last30 = records.filter((r) => r.date >= shiftDateStr(today, -29));
  const rides30 = rides.filter((r) => r.date >= shiftDateStr(today, -29));
  const latestRow = records.at(-1);

  const avgSleepH = round1((meanNums(last7.map((r) => r.daily_sleep?.total_minutes)) ?? 445) / 60);
  const avgDeepMin = Math.round(meanNums(last7.map((r) => r.daily_sleep?.deep_minutes)) ?? 96);
  const avgEff = meanNums(last7.map((r) => r.daily_sleep?.efficiency_pct)) ?? 91.2;
  const avgRhr = meanNums(last7.map((r) => r.daily_heart_rate?.resting_bpm)) ?? 55.8;
  const avgSteps = Math.round(meanNums(last7.map((r) => r.daily_activity?.steps)) ?? 8640);
  const pairedEnergy=last7.filter(r=>r.daily_activity?.total_kcal!=null&&r.daily_diet?.intake_kcal!=null);
  const avgIntake = pairedEnergy.length ? Math.round(meanNums(pairedEnergy.map((r) => r.daily_diet?.intake_kcal))!) : "—";
  const avgProtein = meanNums(last7.map((r) => r.daily_diet?.protein_g)) ?? 121;
  const avgTotalOut = pairedEnergy.length ? Math.round(meanNums(pairedEnergy.map((r) => r.daily_activity?.total_kcal))!) : "—";
  const rideKm30 = round1(sumNums(rides30.map((r) => r.km)) ?? 0);
  const rideAvgSpeed = meanNums(rides30.map((r) => r.speed)) ?? 26.4;
  const ridePower = Math.round(meanNums(rides30.map((r) => r.power)) ?? 182);

  const runSessions30 = last30.flatMap((r) => r.workouts.filter((w) => w.type === "户外跑步"));
  const gymSessions30 = last30.flatMap((r) => r.workouts.filter((w) => w.type === "力量训练"));
  const runKm30 = round1(sumNums(runSessions30.map((w) => w.distance_km)) ?? 0);
  const gymMin30 = Math.round(sumNums(gymSessions30.map((w) => w.duration_minutes)) ?? 0);

  const range7 = { start: shiftDateStr(today, -6), end: today };
  const range30 = { start: shiftDateStr(today, -29), end: today };

  let answer: string;
  let toolCalls: AiToolCallSummary[];
  const convId = params.conversationId || `demo-conv-${Date.now()}`;
  const isFollowUp = /^(?:可以|好的?|继续|看看|行|嗯|是的?|详细说一下|展开说说|再看看|那昨天呢|昨天呢|上周呢)[。！？!\s]*$/.test(q);
  const lastTopic = demoLastTopicByConv.get(convId);
  const effectiveTopic = /睡|熬夜|作息|深睡|失眠|早起/.test(q)
    ? "sleep"
    : /饮食|吃|热量|蛋白|碳水|减脂|营养|卡路里/.test(q)
      ? "diet"
      : /骑行|跑步|健身|运动|训练|力量|配速|功率/.test(q)
        ? "sport"
        : /心率|血氧|恢复|疲劳/.test(q)
          ? "heart"
          : isFollowUp && lastTopic
            ? lastTopic
            : "overview";
  demoLastTopicByConv.set(convId, effectiveTopic);

  if (effectiveTopic === "sleep") {
    answer = [
      `### 近 7 天睡眠复盘（合成数据 · 模板分析）`,
      ``,
      `结合本地演示库近 7 天睡眠记录，您的整体恢复节律保持平稳：`,
      ``,
      `| 指标 | 近 7 天均值 | 评估 |`,
      `| --- | --- | --- |`,
      `| 总睡眠时长 | **${avgSleepH} 小时** | 符合成人 7–8h 推荐区间 |`,
      `| 深度睡眠 | **${avgDeepMin} 分钟** | 占比均衡，体力修复充分 |`,
      `| 睡眠效率 | **${avgEff}%** | 夜间觉醒干扰较少 |`,
      `| 最近醒来时间 | **${latestRow?.daily_sleep?.wake_time ?? "07:18"}** | 昼夜节律较规律 |`,
      ``,
      `**可执行建议：**`,
      `1. 工作日与周末起床时间差尽量控制在 45 分钟以内，避免周一“社交时差”。`,
      `2. 晚间高强度训练尽量在睡前 2.5 小时前结束，有助于进一步抬升前 3 小时的深睡比例。`,
      ``,
      `> 以上回复由 VitaViz Showcase 本地模板生成，仅用于演示。`,
    ].join("\n");
    toolCalls = [
      {
        id: "demo_tc_sleep",
        name: "get_health_summary",
        success: true,
        dateRange: range7,
        metadata: { sampleCount: last7.length, missingCount: 0, coverageRate: 1, missingRate: 0, source: ["daily_history"], method: "demo_local_sqlite", schemaVersion: "demo/1" },
      },
    ];
  } else if (effectiveTopic === "diet") {
    const todayIntake = latestRow?.daily_diet?.intake_kcal;
    const todayProtein = round1(latestRow?.daily_diet?.protein_g ?? avgProtein);
    const diff = meanNums(pairedEnergy.map(r=>nutrition(r).values.balance_kcal));
    const current=latestRow ? nutrition(latestRow,Date.now()).values : null;
    answer = [
      `### 饮食结构与能量平衡分析`,
      ``,
      `已汇总本地演示库近 7 天饮食记录（含您刚在饮食录入页保存的新增条目）：`,
      ``,
      todayIntake==null?"今日暂无有效饮食记录。":`- 今日已记录摄入 **${Math.round(todayIntake)} kcal**（蛋白质 ${todayProtein} g）`,
      current?.balance_kcal==null?"":`- 当前热量盈亏 **${formatSignedInt(current.balance_kcal)} kcal**`,
      diff==null?"":`- 近 7 天已闭日配对日均摄入 ${avgIntake} kcal，日均总消耗 ${avgTotalOut} kcal`,
      diff==null?"":`- 日均热量盈亏 **${formatSignedInt(diff)} kcal/日**`,
      `- **日均蛋白质供给**：**${avgProtein} g**，对维持肌肉量与运动恢复较友好`,
      ``,
      `**营养优化建议：**`,
      `1. 力量训练日可将蛋白质维持在 1.6–1.8 g/kg，优先分配在午餐与训练后加餐。`,
      `2. 超过 60 分钟的骑行或长距离跑步日，适当提高复合碳水（燕麦、杂粮饭、红薯）比例，避免恢复迟滞。`,
      ``,
      `> 您可在「概览 → 饮食 → +」中新增或编辑今日餐食，再次提问即可看到本地数据实时联动。`,
    ].join("\n");
    toolCalls = [
      {
        id: "demo_tc_diet",
        name: "get_health_summary",
        success: true,
        dateRange: range7,
        metadata: { sampleCount: last7.length, missingCount: 0, coverageRate: 1, missingRate: 0, source: ["manual"], method: "demo_local_sqlite", schemaVersion: "demo/1" },
      },
    ];
  } else if (effectiveTopic === "sport") {
    answer = [
      `### 近 30 天专项运动负荷回顾`,
      ``,
      `您近 30 天保持了**耐力 + 力量**双线推进的良好训练结构：`,
      ``,
      `| 运动专项 | 近 30 天频次 | 核心量化表现 |`,
      `| --- | --- | --- |`,
      `| **户外骑行** | ${rides30.length} 次 | 累计 **${rideKm30} km** · 均速 ${rideAvgSpeed} km/h · 均功 ${ridePower} W |`,
      `| **力量训练** | ${gymSessions30.length} 次 | 累计 **${gymMin30} 分钟** · 维持核心与下肢稳定 |`,
      `| **户外跑步** | ${runSessions30.length} 次 | 累计 **${runKm30} km** · 有氧底盘扎实 |`,
      ``,
      `**下周训练安排建议：**`,
      `1. 保持每两周一次轻松减量周（总训练量下调 15%–20%），让静息心率（当前均值 **${avgRhr} bpm**）充分回落。`,
      `2. 可在「运动 → 快捷补录」中手动补录一条新的骑行/健身/跑步记录，本地数据库会立即同步更新图表与 AI 分析。`,
    ].join("\n");
    toolCalls = [
      {
        id: "demo_tc_sport",
        name: "get_workout_details",
        success: true,
        dateRange: range30,
        metadata: { sampleCount: rides30.length + gymSessions30.length + runSessions30.length, missingCount: 0, coverageRate: 1, missingRate: 0, source: ["strava", "manual"], method: "demo_local_sqlite", schemaVersion: "demo/1" },
      },
    ];
  } else if (effectiveTopic === "heart") {
    answer = [
      `### 心肺指标与恢复状态评估`,
      ``,
      `- **近 7 天平均静息心率**：**${avgRhr} bpm**（处于理想有氧恢复带）`,
      `- **最近一日全天平均心率**：**${latestRow?.daily_heart_rate?.avg_bpm ?? 70} bpm**（最低 ${latestRow?.daily_heart_rate?.min_bpm ?? 48} / 最高 ${latestRow?.daily_heart_rate?.max_bpm ?? 142} bpm）`,
      `- **夜间睡眠血氧**：**${latestRow?.daily_sleep?.sleep_spo2 ?? 97.9}%**（呼吸氧合平稳）`,
      ``,
      `整体看未出现连续多日静息心率上飘（+5 bpm 以上）的过度训练信号，可按计划推进常规有氧与力量训练。`,
    ].join("\n");
    toolCalls = [
      {
        id: "demo_tc_hr",
        name: "get_metric_trend",
        success: true,
        dateRange: range7,
        metadata: { sampleCount: last7.length, missingCount: 0, coverageRate: 1, missingRate: 0, source: ["daily_history"], method: "demo_local_sqlite", schemaVersion: "demo/1" },
      },
    ];
  } else {
    answer = [
      `### VitaViz Showcase 综合健康速览`,
      ``,
      `针对您的提问「${q.slice(0, 28)}${q.length > 28 ? "…" : ""}」，我已从本地演示库核验近 7 天与近 30 天指标：`,
      ``,
      `| 维度 | 当前表现 | 状态 |`,
      `| --- | --- | --- |`,
      `| 睡眠恢复 | 日均 **${avgSleepH}h** · 效率 ${avgEff}% | 稳定 |`,
      `| 静息心率 | **${avgRhr} bpm** | 有氧基础良好 |`,
      `| 日常活动 | 日均 **${avgSteps.toLocaleString("zh-CN")} 步** · 消耗 ${avgTotalOut} kcal | 活跃 |`,
      `| 饮食营养 | 日均 **${avgIntake} kcal** · 蛋白 ${avgProtein} g | 均衡 |`,
      `| 专项训练（30天） | 骑行 ${rideKm30} km · 跑步 ${runKm30} km · 健身 ${gymSessions30.length} 次 | 规律 |`,
      ``,
      `**您可以继续试试问我：**`,
      `- “帮我分析一下最近一周的睡眠深睡比例”`,
      `- “近 30 天骑行和跑步的训练量怎么样？”`,
      `- “今天饮食热量和蛋白质够不够？”`,
      ``,
      `> 当前处于本地模拟模式，逐字输出与触觉反馈完全复用正式版引擎，不调用外部 API。`,
    ].join("\n");
    toolCalls = [
      {
        id: "demo_tc_overview",
        name: "get_health_summary",
        success: true,
        dateRange: range7,
        metadata: { sampleCount: last7.length, missingCount: 0, coverageRate: 1, missingRate: 0, source: ["daily_history", "manual"], method: "demo_local_sqlite", schemaVersion: "demo/1" },
      },
      {
        id: "demo_tc_workouts",
        name: "get_workout_details",
        success: true,
        dateRange: range30,
        metadata: { sampleCount: rides30.length + gymSessions30.length + runSessions30.length, missingCount: 0, coverageRate: 1, missingRate: 0, source: ["strava", "manual"], method: "demo_local_sqlite", schemaVersion: "demo/1" },
      },
    ];
  }

  return {
    success: true,
    conversationId: convId,
    answer,
    model: "demo-local-assistant",
    toolCalls,
    usage: {
      attempts: 1,
      unknownUsageAttempts: 0,
      unpricedAttempts: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHitTokens: 0,
      estimatedUsd: 0,
      pricingVersion: "demo-free",
      currency: "USD",
    },
  };
}

