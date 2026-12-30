import { periodBounds, shiftDateStr, type PeriodFilter, type PeriodKind } from "./beijingDate";

export interface DualPeriodWindow {
  /** Whether there is enough history (>= 2 distinct dates) to compare two periods. */
  comparable: boolean;
  reason?: string;
  /** Continuous slider track range [trackFirst, trackLast]. */
  trackFirst: string;
  trackLast: string;
  /** Default Period A [aStart, aEnd] (recent / selected period). */
  aStart: string;
  aEnd: string;
  /** Default Period B [bStart, bEnd] (previous / earlier comparison period). */
  bStart: string;
  bEnd: string;
}

const DAY_MS = 86_400_000;

function daysBetween(start: string, end: string): number {
  return Math.round((Date.parse(`${end}T12:00:00+08:00`) - Date.parse(`${start}T12:00:00+08:00`)) / DAY_MS);
}

// A is the selected window, B ends on the preceding day. All history is split in half.
export function computeDualPeriodWindow(
  filter: PeriodFilter,
  minDate: string,
  maxDate: string,
): DualPeriodWindow {
  if (!minDate || !maxDate || minDate > maxDate) {
    const fallback = maxDate || minDate || "2026-12-27";
    return {
      comparable: false,
      reason: "当前暂无可用于对比的历史记录",
      trackFirst: fallback,
      trackLast: fallback,
      aStart: fallback,
      aEnd: fallback,
      bStart: fallback,
      bEnd: fallback,
    };
  }

  const totalSpanDays = daysBetween(minDate, maxDate);
  if (totalSpanDays < 1) {
    return {
      comparable: false,
      reason: "仅有单日记录，暂不可进行双周期对比",
      trackFirst: minDate,
      trackLast: maxDate,
      aStart: minDate,
      aEnd: maxDate,
      bStart: minDate,
      bEnd: maxDate,
    };
  }

  // Trends removes "day"; if an older filter state passed "day", migrate to "week".
  const period: Exclude<PeriodKind, "day"> = filter.period === "day" ? "week" : filter.period;

  if (period === "all") {
    const midOffset = Math.floor(totalSpanDays / 2);
    const bStart = minDate;
    const bEnd = shiftDateStr(minDate, midOffset);
    const aStart = shiftDateStr(bEnd, 1) <= maxDate ? shiftDateStr(bEnd, 1) : bEnd;
    const aEnd = maxDate;
    return {
      comparable: true,
      trackFirst: minDate,
      trackLast: maxDate,
      aStart,
      aEnd,
      bStart,
      bEnd,
    };
  }

  const [aStart, aEnd] = periodBounds({ ...filter, period }, minDate, maxDate);
  const bEnd = shiftDateStr(aStart, -1);
  const [bStart] = periodBounds({ period, anchor: bEnd }, bEnd, bEnd);
  return {
    comparable: bEnd >= minDate,
    reason: bEnd < minDate ? "该区间历史数据不足，暂不可对比" : undefined,
    trackFirst: bStart, trackLast: aEnd, aStart, aEnd, bStart, bEnd,
  };
}
