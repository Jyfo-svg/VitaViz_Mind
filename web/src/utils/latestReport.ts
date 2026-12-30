import { average, num, type Point } from "./analytics";
import type { HealthReportRecord } from "../types/reports";

export function currentReportMetrics(report: HealthReportRecord, points: Map<string, Point>) {
  const days = [...points.values()].filter(p => p.date >= report.startDate && p.date <= report.endDate);
  const value = (key: string, unit: string) => {
    const n = average(days, key);
    return n == null ? "待补齐" : num(n, 1) + " " + unit;
  };
  const scope = report.reportType === "weekly" ? "有效日均值" : "当日";
  return `最新${scope} · 静息心率 ${value("resting_bpm","bpm")}，活动消耗 ${value("active_kcal","kcal")}，全天消耗 ${value("total_kcal","kcal")}。`;
}
