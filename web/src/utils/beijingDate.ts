export type PeriodKind = "day" | "week" | "month" | "year" | "all";

export interface PeriodFilter {
  period: PeriodKind;
  anchor: string; // YYYY-MM-DD in Asia/Shanghai
  // An inverse calendar shift is not unique (Feb 28 can map back to Mar 28..31).
  navigation?: { direction: -1 | 1; from: PeriodFilter };
  pageStart?: string;
}

export const PERIOD_OPTIONS: { value: PeriodKind; label: string }[] = [
  { value: "day", label: "日" },
  { value: "week", label: "周" },
  { value: "month", label: "月" },
  { value: "year", label: "年" },
  { value: "all", label: "全部" },
];

const WEEKDAYS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

export function beijingNowParts(now: Date = new Date()): {
  date: string;
  hour: number;
  minute: number;
  time: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const year = get("year");
  const month = get("month");
  const dayStr = get("day");
  const hourStr = get("hour");
  const minuteStr = get("minute");
  return {
    date: `${year}-${month}-${dayStr}`,
    hour: Number(hourStr),
    minute: Number(minuteStr),
    time: `${hourStr}:${minuteStr}`,
  };
}

export function beijingToday(now: Date = new Date()): string {
  return beijingNowParts(now).date;
}

/**
 * Greeting strictly following Asia/Shanghai:
 * 00:00–04:59 凌晨好
 * 05:00–10:59 上午好
 * 11:00–12:59 中午好
 * 13:00–17:59 下午好
 * 18:00–23:59 晚上好
 */
export function beijingGreeting(now: Date = new Date(), name = "体验者"): string {
  const { hour } = beijingNowParts(now);
  return greetingForHour(hour, name);
}

export function greetingForHour(hour: number, name = "体验者"): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  const prefix =
    h < 5
      ? "凌晨好"
      : h < 11
        ? "上午好"
        : h < 13
          ? "中午好"
          : h < 18
            ? "下午好"
            : "晚上好";
  return `${prefix}，${name}`;
}

export function parseDateMidday(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00Z`);
}

export function formatIsoUtc(d: Date): string {
  const y = String(d.getUTCFullYear()).padStart(4, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dayNum = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dayNum}`;
}

export function shiftDateStr(dateStr: string, deltaDays: number): string {
  const d = parseDateMidday(dateStr);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return formatIsoUtc(d);
}

export function weekdayZh(dateStr: string): string {
  const d = parseDateMidday(dateStr);
  return WEEKDAYS_ZH[d.getUTCDay()] ?? "";
}

export function formatShortCnDate(dateStr: string): string {
  const m = Number(dateStr.slice(5, 7));
  const d = Number(dateStr.slice(8, 10));
  return `${m} 月 ${d} 日`;
}

export function formatSlashShort(dateStr: string): string {
  return `${dateStr.slice(5, 7)}/${dateStr.slice(8, 10)}`;
}

function shiftMonths(date: string, delta: number): string {
  const d = parseDateMidday(date);
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + delta, 1, 12));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0, 12));
  first.setUTCDate(Math.min(d.getUTCDate(), last.getUTCDate()));
  return formatIsoUtc(first);
}

const WEEK_DAYS = 7;

// Both endpoints are included. Do not clip a rolling start to the first observation.
export function periodBounds(filter: PeriodFilter, minDate: string, maxDate: string): [string, string] {
  const min = minDate && minDate <= maxDate ? minDate : maxDate;
  const end = clampDateStr(filter.anchor, min, maxDate);
  if (filter.period === "all") return [min, maxDate];
  if (filter.period === "day") return [end, end];
  if (filter.period === "week") return [shiftDateStr(end, 1 - WEEK_DAYS), end];
  return [filter.pageStart ?? shiftMonths(end, filter.period === "month" ? -1 : -12), end];
}

export function clampDateStr(dateStr: string, minDate: string, maxDate: string): string {
  if (!dateStr) return maxDate;
  if (dateStr < minDate) return minDate;
  if (dateStr > maxDate) return maxDate;
  return dateStr;
}

export function navigatePeriod(
  filter: PeriodFilter, direction: -1 | 1, minDate: string, maxDate: string,
): PeriodFilter {
  if (!canShiftPeriod(filter, direction, minDate, maxDate)) return filter;
  if (filter.navigation && filter.navigation.direction !== direction) {
    return filter.navigation.from;
  }
  const [start, end] = periodBounds(filter, minDate, maxDate);
  const period = filter.period;
  const nextStart = shiftDateStr(end, 1);
  const target = direction < 0 ? shiftDateStr(start, -1) :
    period === "day" ? nextStart : period === "week" ? shiftDateStr(end, WEEK_DAYS) :
    shiftMonths(nextStart, period === "month" ? 1 : 12);
  const anchor = clampDateStr(target, minDate, maxDate);
  const next: PeriodFilter = { period, anchor, navigation: { direction, from: filter } };
  // No exact inverse exists for e.g. March 31 -> April. Keep the shared
  // boundary exclusive. Direct calendar selection always clears navigation.
  if (direction > 0 && target === anchor && periodBounds(next, minDate, maxDate)[0] !== nextStart) {
    next.pageStart = nextStart;
  }
  return next;
}

export function shiftPeriodAnchor(
  filter: PeriodFilter, direction: -1 | 1, minDate: string, maxDate: string,
): string {
  return navigatePeriod(filter, direction, minDate, maxDate).anchor;
}

export function canShiftPeriod(
  filter: PeriodFilter,
  direction: -1 | 1,
  minDate: string,
  maxDate: string,
): boolean {
  if (filter.period === "all") return false;
  const [curStart, curEnd] = periodBounds(filter, minDate, maxDate);
  if (direction === -1) return curStart > minDate;
  return curEnd < maxDate;
}

export function formatPeriodRangeLabel(
  filter: PeriodFilter,
  minDate: string,
  maxDate: string,
): string {
  const [start, end] = periodBounds(filter, minDate, maxDate);
  if (filter.period === "day") {
    return `${start.replaceAll("-", ".")} · ${weekdayZh(start)}`;
  }
  return start.replaceAll("-", ".") + " — " + end.replaceAll("-", ".");
}

export function formatDurationHm(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes)) return "—";
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem}m`;
  return `${h}h ${rem}m`;
}

export function formatSignedInt(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value);
  if (rounded === 0) return "0";
  const absStr = Math.abs(rounded).toLocaleString("zh-CN");
  return rounded < 0 ? `−${absStr}` : `+${absStr}`;
}

export function sumValid(values: (number | null | undefined)[]): number | null {
  let total = 0;
  let count = 0;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      total += v;
      count += 1;
    }
  }
  return count > 0 ? total : null;
}

export function meanValid(values: (number | null | undefined)[]): number | null {
  let total = 0;
  let count = 0;
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v)) {
      total += v;
      count += 1;
    }
  }
  return count > 0 ? total / count : null;
}

export function formatPaceMinPerKm(durationMin: number | null | undefined, distanceKm: number | null | undefined): string {
  if (durationMin == null || distanceKm == null || durationMin <= 0 || distanceKm <= 0) return "—";
  const pace = durationMin / distanceKm;
  if (!Number.isFinite(pace) || pace <= 0 || pace > 60) return "—";
  const mins = Math.floor(pace);
  const secs = Math.round((pace - mins) * 60);
  if (secs === 60) return `${mins + 1}'00"`;
  return `${mins}'${String(secs).padStart(2, "0")}"`;
}
