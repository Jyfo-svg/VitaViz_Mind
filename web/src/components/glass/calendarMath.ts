import { beijingToday } from "../../utils/beijingDate";

export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
  disabled: boolean;
  isToday: boolean;
}

export function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) {
    const today = beijingToday();
    const tm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today)!;
    return { year: Number(tm[1]), month: Number(tm[2]), day: Number(tm[3]) };
  }
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function formatIsoParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function buildMonthGrid(
  year: number,
  month: number,
  minDate?: string,
  maxDate?: string,
  todayIso: string = beijingToday(),
): CalendarCell[] {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const totalDays = daysInMonth(year, month);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevDays = daysInMonth(prevYear, prevMonth);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  const isDisabled = (iso: string) =>
    (Boolean(minDate) && iso < minDate!) || (Boolean(maxDate) && iso > maxDate!);

  const cells: CalendarCell[] = [];
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = prevDays - i;
    const iso = formatIsoParts(prevYear, prevMonth, d);
    cells.push({ iso, day: d, inMonth: false, disabled: isDisabled(iso), isToday: iso === todayIso });
  }
  for (let d = 1; d <= totalDays; d++) {
    const iso = formatIsoParts(year, month, d);
    cells.push({ iso, day: d, inMonth: true, disabled: isDisabled(iso), isToday: iso === todayIso });
  }
  const trailing = cells.length <= 35 ? 35 - cells.length : 42 - cells.length;
  for (let d = 1; d <= trailing; d++) {
    const iso = formatIsoParts(nextYear, nextMonth, d);
    cells.push({ iso, day: d, inMonth: false, disabled: isDisabled(iso), isToday: iso === todayIso });
  }
  return cells;
}
