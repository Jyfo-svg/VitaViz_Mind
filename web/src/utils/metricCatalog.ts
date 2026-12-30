import { historyColumns, textKeys, type HistoryKey } from "../types/history";
import { metrics, type Point } from "./analytics";
import { retiredMetric } from "./workouts";
const rideMetrics = [
  ["ride_minutes", ["户外骑行时长", "分钟"]],
  ["ride_count", ["户外骑行次数", "次"]],
  ["ride_km", ["户外骑行距离", "公里"]],
] as const;
export const catalog: Record<string, readonly [string, string]> = Object.fromEntries([
  ...Object.entries(historyColumns).filter(([key]) => !retiredMetric(key) && !textKeys.has(key as HistoryKey)).map(([key, label]) => {
    const [name, unit] = label.slice(0, -1).split("（");
    return [key, [name, unit]];
  }),
  ...Object.entries(metrics).map(([key, value]) => [key, [value[0], value[1]]]),
  ...rideMetrics,
]);
export const categories = ["睡眠", "心率", "活动", "饮食"] as const;
export function category(key: string): string {
  if (/^(sleep_|night_|deep_|light_|rem_|nap_|awake_|wake_|latency_|efficiency_)/.test(key) || key === "total_minutes") return "睡眠";
  if (["resting_bpm", "avg_bpm", "max_bpm", "min_bpm"].includes(key)) return "心率";
  if (["intake_kcal", "resting_kcal", "total_kcal", "balance_kcal", "deficit", "protein_g", "carbs_g", "fat_g", "meals", "foods", "missing_macro_foods"].includes(key)) return "饮食";
  return "活动";
}
export const EXPLORER_EXCLUDED_DIET_KEYS = new Set<string>([
  "deficit",
  "foods",
  "resting_kcal",
  "missing_macro_foods",
  "meals",
]);

export function availableMetrics(points: Point[]) {
  return Object.keys(catalog).filter(key => rideMetrics.some(([name])=>key===name) || points.some(p => p.v[key] != null && Number.isFinite(p.v[key])));
}

/**
 * Metric keys available in "Trends -> Multi-Metric Explorer".
 * Excludes the 5 retired/internal diet fields from explorer selectors ONLY,
 * without touching Overview, Diet Balance, 1600 kcal resting reference, or DB fields.
 */
export function availableExplorerMetrics(points: Point[]) {
  return availableMetrics(points).filter((key) => !EXPLORER_EXCLUDED_DIET_KEYS.has(key));
}
