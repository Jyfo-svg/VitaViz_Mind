import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useReducedMotion } from "../../appearance";
import { beijingToday, clampDateStr } from "../../utils/beijingDate";
import { buildMonthGrid, daysInMonth, formatIsoParts, parseIsoParts, type CalendarCell } from "./calendarMath";
import { registerGlassOverlayBack } from "./overlayBack";

export { buildMonthGrid, daysInMonth, formatIsoParts, parseIsoParts, type CalendarCell };

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"] as const;
const MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"] as const;

interface GlassCalendarProps {
  open: boolean;
  value: string;
  minDate?: string;
  maxDate?: string;
  title?: string;
  allowClear?: boolean;
  onConfirm: (date: string) => void;
  onClear?: () => void;
  onClose: () => void;
}

const EXIT_MS = 170;

export function GlassCalendar({
  open,
  value,
  minDate,
  maxDate,
  title = "选择日期",
  allowClear = false,
  onConfirm,
  onClear,
  onClose,
}: GlassCalendarProps) {
  const reducedMotion = useReducedMotion();
  const [rendered, setRendered] = useState(open);
  const [phase, setPhase] = useState<"entering" | "open" | "leaving">(open ? "open" : "leaving");
  const today = beijingToday();
  const initialDate = value || clampDateStr(today, minDate || today, maxDate || today);
  const [draft, setDraft] = useState(initialDate);
  const initParts = parseIsoParts(initialDate);
  const [viewYear, setViewYear] = useState(initParts.year);
  const [viewMonth, setViewMonth] = useState(initParts.month);
  const [pickingYm, setPickingYm] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (open) {
      const nextVal = value || (minDate && maxDate ? clampDateStr(today, minDate, maxDate) : today);
      const p = parseIsoParts(nextVal);
      setDraft(nextVal);
      setViewYear(p.year);
      setViewMonth(p.month);
      setPickingYm(false);
      setRendered(true);
      setPhase(reducedMotion ? "open" : "entering");
      if (!reducedMotion) {
        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => setPhase("open"));
        });
        return () => {
          cancelAnimationFrame(raf1);
          cancelAnimationFrame(raf2);
        };
      }
      return;
    }
    if (!rendered) return;
    if (reducedMotion) {
      setRendered(false);
      return;
    }
    setPhase("leaving");
    const timer = window.setTimeout(() => setRendered(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, value, minDate, maxDate, today, reducedMotion, rendered]);

  // Escape & Android system back button support
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
    };
    const unregisterBack = registerGlassOverlayBack(() => closeRef.current());
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      unregisterBack();
    };
  }, [open]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, minDate, maxDate, today),
    [viewYear, viewMonth, minDate, maxDate, today],
  );

  const minYear = minDate ? parseIsoParts(minDate).year : viewYear - 5;
  const maxYear = maxDate ? parseIsoParts(maxDate).year : parseIsoParts(today).year;
  const years = useMemo(() => {
    const lo = Math.min(minYear, viewYear);
    const hi = Math.max(maxYear, viewYear);
    const arr: number[] = [];
    for (let y = hi; y >= lo; y--) arr.push(y);
    return arr;
  }, [minYear, maxYear, viewYear]);

  const canPrevMonth = !minDate || formatIsoParts(viewYear, viewMonth, 1) > minDate.slice(0, 7) + "-01";
  const canNextMonth = !maxDate || formatIsoParts(viewYear, viewMonth, 1) < maxDate.slice(0, 7) + "-01";
  const todayAllowed = (!minDate || today >= minDate) && (!maxDate || today <= maxDate);

  function shiftMonth(delta: -1 | 1) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  }

  function jumpToToday() {
    const clamped = minDate && maxDate ? clampDateStr(today, minDate, maxDate) : today;
    const p = parseIsoParts(clamped);
    setDraft(clamped);
    setViewYear(p.year);
    setViewMonth(p.month);
    setPickingYm(false);
  }

  if (!rendered || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`vv-cal-backdrop is-${phase}`}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`vv-cal-dialog is-${phase}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="vv-cal-head">
          <button
            type="button"
            className="vv-cal-ym-btn"
            aria-expanded={pickingYm}
            onClick={() => setPickingYm((v) => !v)}
          >
            <span>{viewYear} 年 {viewMonth} 月</span>
            <ChevronRight className={`vv-cal-ym-chev ${pickingYm ? "is-open" : ""}`} size={16} aria-hidden="true" />
          </button>
          <div className="vv-cal-nav">
            <button
              type="button"
              className="vv-cal-nav-btn"
              aria-label="上个月"
              disabled={pickingYm || !canPrevMonth}
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="vv-cal-nav-btn"
              aria-label="下个月"
              disabled={pickingYm || !canNextMonth}
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {pickingYm ? (
          <div className="vv-cal-ym-panel">
            <div className="vv-cal-years" role="listbox" aria-label="选择年份">
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  aria-selected={y === viewYear}
                  className={`vv-cal-pill-opt ${y === viewYear ? "is-selected" : ""}`}
                  onClick={() => setViewYear(y)}
                >
                  {y}
                </button>
              ))}
            </div>
            <div className="vv-cal-months" role="listbox" aria-label="选择月份">
              {MONTHS.map((label, idx) => {
                const m = idx + 1;
                const monthStart = formatIsoParts(viewYear, m, 1);
                const monthEnd = formatIsoParts(viewYear, m, daysInMonth(viewYear, m));
                const disabled =
                  (Boolean(minDate) && monthEnd < minDate!) ||
                  (Boolean(maxDate) && monthStart > maxDate!);
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={disabled}
                    aria-selected={m === viewMonth}
                    className={`vv-cal-pill-opt ${m === viewMonth ? "is-selected" : ""}`}
                    onClick={() => {
                      setViewMonth(m);
                      setPickingYm(false);
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            <div className="vv-cal-weekdays" aria-hidden="true">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="vv-cal-grid" role="grid" aria-label={`${viewYear}年${viewMonth}月`}>
              {cells.map((cell) => {
                const selected = cell.iso === draft;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={cell.disabled}
                    aria-label={cell.iso}
                    aria-pressed={selected}
                    className={[
                      "vv-cal-day",
                      cell.inMonth ? "" : "is-outside",
                      cell.isToday ? "is-today" : "",
                      selected ? "is-selected" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => {
                      setDraft(cell.iso);
                      if (!cell.inMonth) {
                        const p = parseIsoParts(cell.iso);
                        setViewYear(p.year);
                        setViewMonth(p.month);
                      }
                    }}
                  >
                    <span>{cell.day}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <div className="vv-cal-foot">
          <div className="vv-cal-foot-left">
            {todayAllowed && (
              <button type="button" className="vv-cal-action" onClick={jumpToToday}>
                今天
              </button>
            )}
            {allowClear && onClear && (
              <button
                type="button"
                className="vv-cal-action"
                onClick={() => {
                  onClear();
                  onClose();
                }}
              >
                清除
              </button>
            )}
          </div>
          <div className="vv-cal-foot-right">
            <button type="button" className="vv-cal-action" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="vv-cal-action is-confirm"
              disabled={
                !draft ||
                (Boolean(minDate) && draft < minDate!) ||
                (Boolean(maxDate) && draft > maxDate!)
              }
              onClick={() => {
                onConfirm(draft);
                onClose();
              }}
            >
              确认
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
