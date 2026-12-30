import {

  normalizeWorkoutType,
  RETIRED_HISTORY_KEYS,
  RETIRED_METRIC_KEYS,
  type Daily,
} from "../types/health";
import { shiftDateStr } from "./beijingDate";
import type { HcDayMeta, MetricQuality } from "../types/hc";
import { nutrition } from "./nutrition";
import { forDashboard, rideType, type WorkoutDay } from "./workouts";
const RETIRED_HISTORY_SET = new Set<string>(RETIRED_HISTORY_KEYS);
const RETIRED_METRIC_SET = new Set<string>(RETIRED_METRIC_KEYS);
export const metrics = {
  total_minutes: ["睡眠总时长", "分钟", 1],
  deep_minutes: ["深睡时长", "分钟", 1],
  resting_bpm: ["静息心率", "bpm", -1],
  avg_bpm: ["日均心率", "bpm", -1],
  max_bpm: ["最高心率", "bpm", 0],
  steps: ["每日步数", "步", 1],
  active_kcal: ["活动消耗", "kcal", 1],
  exercise: ["锻炼时长", "分钟", 1],
  intake_kcal: ["饮食摄入", "kcal", 0],
  efficiency_pct: ["睡眠效率", "%", 1],
  nap_minutes: ["零星小睡", "分钟", 0],
  run_km: ["户外跑步距离", "公里", 0],
  workout_kcal: ["运动记录消耗", "kcal", 0],
  deficit: ["热量缺口", "kcal", 0],
  balance_kcal: ["热量盈亏", "kcal", 0],
  protein_g: ["蛋白质摄入", "g", 1],
} as const;
export type Metric = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as Metric[];
export type Point = {
  date: string;
  v: Record<string, number | null>;
  meta?: Record<string, { source: string; quality: MetricQuality; estimated: boolean; coverageNote?: string | null }>;
  hcMeta?: HcDayMeta;
};
export const mean = (ns: number[]) =>
  ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
export const num = (n: number | null | undefined, d = 1) =>
  n == null ? "—" : n.toLocaleString("zh-CN", { maximumFractionDigits: d });
export const oneDecimal = new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
}).format;
export function balanceScore(averageBalance: number) {
  return averageBalance > 0 ? 100 : 0;
}
export function withRideMetrics(points: Point[], workouts: Map<string,WorkoutDay>) {
  return points.map(p=>{
    const rides = workouts.get(p.date)?.rows.filter(w=>w.type===rideType);
    if (!rides?.length) return p;
    const sum = (key:"distance_km"|"duration_minutes") => {
      const valid=rides.flatMap(w=>w[key]==null?[]:[w[key]]);
      return valid.length?valid.reduce((a,b)=>a+b,0):null;
    };
    return {date:p.date,v:{...p.v,ride_minutes:sum("duration_minutes"),
      ride_count:rides.some(w=>w.summary&&w.count==null)?null:rides.reduce((n,w)=>n+(w.summary?w.count!:1),0),ride_km:sum("distance_km")}};
  });
}
export function flatten(raw: Daily): Point {
  const d=forDashboard(raw);
  const v: Point["v"] = {};
  for (const [key, value] of Object.entries(d.history ?? {}))
    if (typeof value === "number" && !RETIRED_HISTORY_SET.has(key)) v[key] = value;
  for (const row of [
    d.daily_activity,
    d.daily_sleep,
    d.daily_heart_rate,
    d.daily_diet,
  ])
    for (const [k, n] of Object.entries(row ?? {}))
      if (typeof n === "number" && !RETIRED_METRIC_SET.has(k)) v[k] = n;
  const durations = d.workouts.map((w) => w.duration_minutes);
  v.exercise =
    v.workout_minutes ?? (durations.length && durations.every((n) => n != null)
      ? (durations as number[]).reduce((a, b) => a + b, 0)
      : null);
  const selected = nutrition(d);
  Object.assign(v, selected.values);
  const dietActiveSource = d.diet_meta?.activeSource ?? (d.daily_diet?.source === "vvm" ? "vvm" : undefined);
  if (dietActiveSource === "vvm" || dietActiveSource === "none") {
    for (const k of ["carbs_g", "protein_g", "fat_g", "meals", "foods", "missing_macro_foods"] as const) {
      const val = dietActiveSource === "vvm" ? d.daily_diet?.[k] : null;
      v[k] = typeof val === "number" && Number.isFinite(val) ? val : null;
    }
  }
  v.deficit = selected.values.balance_kcal == null ? null : -selected.values.balance_kcal;
  const sleepMinutes = v.night_minutes ?? (v.deep_minutes != null && v.light_minutes != null && v.rem_minutes != null ? v.deep_minutes + v.light_minutes + v.rem_minutes : null);
  if (sleepMinutes != null && sleepMinutes > 0) {
    for (const stage of ["deep", "light", "rem"]) {
      const minutes = v[stage + "_minutes"];
      if (minutes != null) v[stage + "_pct"] ??= 100 * minutes / sleepMinutes;
    }
  }
  if (d.workouts.length || v.workout_count === 0) {
    const sum = (rows: Daily["workouts"], key: "duration_minutes" | "kcal" | "distance_km") =>
      rows.every(w => w[key] != null) ? rows.reduce((a,w) => a + w[key]!, 0) : null;
    v.workout_count ??= d.workouts.length;
    v.workout_minutes ??= sum(d.workouts, "duration_minutes");
    v.workout_kcal ??= sum(d.workouts, "kcal");
    v.exercise ??= v.workout_minutes;
    const peaks = d.workouts.flatMap(w => w.max_bpm == null ? [] : [w.max_bpm]);
    if (peaks.length) v.workout_max_bpm ??= Math.max(...peaks);
    for (const [prefix, type] of Object.entries({run:"户外跑步", training:"力量训练"})) {
      const sessions = d.workouts.filter(w => normalizeWorkoutType(w.type ?? "") === type);
      v[prefix + "_count"] ??= sessions.length;
      v[prefix + "_minutes"] ??= sum(sessions, "duration_minutes");
      if (prefix === "run") v.run_km ??= sum(sessions, "distance_km");
    }
  }
  const point: Point = { date: d.date, v };
  if (raw.field_meta && Object.keys(raw.field_meta).length) {
    point.meta = Object.fromEntries(
      Object.entries(raw.field_meta).map(([k, fm]) => [
        k,
        { source: fm.source, quality: fm.quality, estimated: fm.estimated, coverageNote: fm.coverageNote },
      ]),
    );
    if (point.meta.total_kcal?.estimated && v.deficit != null) {
      point.meta.balance_kcal = point.meta.deficit = {
        source: point.meta.total_kcal.source,
        quality: "estimated",
        estimated: true,
        coverageNote: point.meta.total_kcal.coverageNote,
      };
    }
  }
  if (raw.hc_meta) point.hcMeta = raw.hc_meta;
  return point;
}
// Keep gaps on the time axis. Comparisons and means still use observed values only.
export function calendarPoints(points: Point[], start: string, end: string) {
  if (!start || !end || start > end) return [];
  const lookup = new Map(points.map(p => [p.date,p]));
  const result: Point[] = [];
  for (let date = start; date <= end; date = shiftDateStr(date, 1)) {
    result.push(lookup.get(date) ?? {date,v:{}});
  }
  return result;
}
export function aggregate(points: Point[], grain: string) {
  if (grain === "day") return points;
  const groups = new Map<string, Point[]>();
  for (const p of points) {
    const k = grain === "month"
      ? p.date.slice(0, 7)
      : shiftDateStr(p.date, -((new Date(p.date + "T12:00:00Z").getUTCDay() + 6) % 7));
    const g = groups.get(k) ?? [];
    g.push(p);
    groups.set(k, g);
  }
  return [...groups].map(([date, rows]) => ({
    date: grain === "week" && date < rows[0].date ? rows[0].date : date,
    v: Object.fromEntries(
      [...new Set(rows.flatMap((r) => Object.keys(r.v)))].map((k) => [
        k,
        average(rows, k),
      ]),
    ),
  }));
}
export function average(p: Point[], k: string) {
  return mean(p.flatMap((r) => (r.v[k] != null ? [r.v[k]!] : [])));
}
export function correlation(points: Point[], a: string, b: string) {
  const pairs = points.flatMap((p) =>
    p.v[a] != null && p.v[b] != null ? [[p.v[a]!, p.v[b]!]] : [],
  );
  const n = pairs.length,
    x = mean(pairs.map((p) => p[0])) ?? 0,
    y = mean(pairs.map((p) => p[1])) ?? 0;
  let xx = 0,
    yy = 0,
    xy = 0;
  for (const [i, j] of pairs) {
    xx += (i - x) ** 2;
    yy += (j - y) ** 2;
    xy += (i - x) * (j - y);
  }
  const r =
    n >= 2 && xx * yy > 0
      ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)))
      : null;
  return {
    r,
    n,
    pairs,
    label:
      r == null
        ? "样本不足或指标无波动"
        : Math.abs(r) < 0.2
          ? "线性相关性很弱"
          : (Math.abs(r) >= 0.7
              ? "较强"
              : Math.abs(r) >= 0.4
                ? "中等"
                : "较弱") + (r > 0 ? "正相关" : "负相关"),
  };
}
export function compare(a: Point[], b: Point[], k: string) {
  const av = average(a, k),
    bv = average(b, k),
    delta = av != null && bv != null ? av - bv : null;
  return {
    av,
    bv,
    delta,
    pct:
      delta != null && bv != null && bv !== 0
        ? (delta / Math.abs(bv)) * 100
        : null,
  };
}

