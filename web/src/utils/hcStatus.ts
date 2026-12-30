import type { HcDayMeta } from "../types/hc";

export function restingNotice(meta?: HcDayMeta | null) {
  if (!meta?.hasHcData) return "";
  if (meta.restingStatus === "conflict") return "静息心率记录冲突，待来源核对后重新同步。";
  if (meta.restingStatus === "closed_daily_point") return "已收到静息心率，当前数据来源设置未采用该记录。";
  return "尚未收到有效的静息心率记录。最近 7 天内延迟写入的记录会在同步后自动补齐。";
}

export function energyNotice(meta: HcDayMeta, today: string) {
  const reasons = meta.dualEnergy?.reasons ?? meta.rejectionReasons;
  const has = (...keys: string[]) => keys.some(k => reasons.includes(k));
  if (meta.date >= today) return "当日尚未结束，闭日并完成同步后计算。";
  if (has("overlap_unresolved", "active_overlap", "session_conflict", "day_total_ambiguous", "cross_day", "unmatched_total"))
    return "运动与能耗记录存在重叠、跨日或匹配冲突，待核对后重算，避免重复计入。";
  if (meta.pendingReviewWorkouts.length || has("session_review")) return "运动类型或时段待核对，确认并同步后重算。";
  if (has("query_not_closed") || !meta.queryClosedCore) return "全天同步尚未完成，补齐后自动重算。";
  if (meta.rideState === "pending") return "等待闭日骑行记录核验，核验通过后自动重算。";
  if (has("insufficient_distribution", "sparse_or_invalid", "heart_conflict")) return "步数或心率覆盖不足或存在冲突，有效记录补齐后重算。";
  if (has("verified_current_causal_bmr_unavailable")) return "静息参考尚未确认，暂不能计算全天消耗。";
  if (meta.rideState === "ride") return "骑行时段或数据未通过能耗校验，待核对后重算。";
  return "能耗暂未通过校验" + (reasons.length ? "（" + reasons.join("、") + "）" : "") + "。";
}
