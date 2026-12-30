import type { History } from "./history";
import type { DietDayMeta } from "./diet";
import type { HcDayMeta, HcFieldMeta } from "./hc";
export function normalizeWorkoutType(type: string) {
  return type === "自由训练" ? "力量训练" : type;
}

export const RETIRED_METRIC_KEYS = [
  "active_minutes",
  "standing_hours",
  "moderate_minutes",
  "activity_hours",
  "ring_kcal",
  "fat_burn_minutes",
  "cardio_minutes",
  "score",
  "continuity_score",
  "breathing_quality",
  "sleep_hrv",
  "sleep_resp",
  "hr_samples",
  "bed_time",
  "distance_km",
] as const;

export const RETIRED_TABLE_COLUMNS = {
  daily_activity: [
    "distance_km",
    "active_minutes",
    "standing_hours",
    "moderate_minutes",
    "activity_hours",
    "ring_kcal",
  ],
  daily_heart_rate: [
    "fat_burn_minutes",
    "cardio_minutes",
    "hr_samples",
  ],
  daily_sleep: [
    "score",
    "bed_time",
    "sleep_hrv",
    "sleep_resp",
    "continuity_score",
    "breathing_quality",
  ],
} as const;

export const RETIRED_HISTORY_KEYS = [
  ...RETIRED_METRIC_KEYS,
  "bed_at",
] as const;

export const columns = {
  daily_sleep: [
    "total_minutes",
    "deep_minutes",
    "light_minutes",
    "rem_minutes",
    "awake_minutes",
    "awake_count",
    "wake_time",
    "night_minutes", "nap_minutes", "latency_minutes", "efficiency_pct",
    "sleep_bpm", "sleep_spo2", "deep_pct", "light_pct", "rem_pct",
  ],
  daily_heart_rate: [
    "resting_bpm",
    "avg_bpm",
    "min_bpm",
    "max_bpm",
  ],
  daily_activity: [
    "steps",
    "active_kcal",
    "total_kcal",
  ],
  workouts: [
    "start_time",
    "type",
    "duration_minutes",
    "distance_km",
    "kcal",
    "avg_bpm",
    "max_bpm",
  ],
  daily_diet: [
    "intake_kcal",
    "target_kcal",
    "carbs_g",
    "protein_g",
    "fat_g",
    "breakfast_kcal",
    "lunch_kcal",
    "dinner_kcal",
    "snack_kcal",
    "water_ml", "resting_kcal", "meals", "foods", "missing_macro_foods",
  ],
} as const;
export type Table = keyof typeof columns;
export type Source = "adb" | "manual" | "demo";
type TextField = "start_time" | "type" | "wake_time";
export type Fields<T extends Table> = {
  [K in (typeof columns)[T][number]]?:
    (K extends TextField ? string : number) | null;
};
export type EnergyView = {state:"live"|"pending"|"closed"|"corrected"|"conflict";model:string;updated:string|null;scope?:string;active?:number|null;resting?:number;total?:number|null};
export type Daily = {
  energy_view?:EnergyView;
  rhr_trace?:{origin:string;received:string;modified:string|null}|null;
  date: string;
  history?: History;
  diet_meta?: DietDayMeta;
  hc_meta?: HcDayMeta;
  field_meta?: Record<string, HcFieldMeta>;
  workouts: (Fields<"workouts"> & {
    source: Source | "huawei" | "health_connect";
    estimated_kcal?: boolean;
    raw_window_kcal?: number | null;
  })[];
} & {
  [T in Exclude<Table, "workouts">]?: Fields<T> & {
    source: Source | "csv" | "health_connect" | "hc_model" | (T extends "daily_diet" ? "vvm" : never);
    csv_fields?: string[];
    updated_at?: string | null;
  };
};
export const defaults = {
  mumuInstallDir: "",
  adbAddress: "127.0.0.1:16384",
  mumuInstanceIndex: 0,
  autoLaunchEmulator: true,
  autoCloseEmulator: true,
  cronExpression: "0 9,22 * * *",
  cronEnabled: false,
  debugSnapshots: false,
};
export type Settings = typeof defaults;
export type Log = {
  id: number;
  started_at: string;
  finished_at: string | null;
  status: "running" | "error" | "success";
  trigger_type: "manual" | "scheduled";
  summary: string;
  details: string;
};
export function day(offset = 0, base = new Date()) {
  const d = new Date(base);
  d.setDate(d.getDate() + offset);
  return [
    String(d.getFullYear()).padStart(4, "0"),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function validDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T12:00:00");
  return Number.isFinite(+d) && day(0, d) === s;
}
