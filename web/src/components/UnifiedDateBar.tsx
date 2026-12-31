import { memo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  canShiftPeriod,
  formatPeriodRangeLabel,
  PERIOD_OPTIONS,
  navigatePeriod,
  clampDateStr,
  type PeriodFilter,
  type PeriodKind,
} from "../utils/beijingDate";
import LiquidSlider from "./LiquidSlider";
import { GlassCalendar } from "./glass/GlassCalendar";

interface UnifiedDateBarProps {
  filter: PeriodFilter;
  minDate: string;
  maxDate: string;
  onChange: (next: PeriodFilter) => void;
  ariaPrefix?: string;
  /** Restrict available granularity tabs (e.g. Trends uses ["week","month","year","all"]). */
  periods?: readonly PeriodKind[];
}

const UnifiedDateBar = memo(function UnifiedDateBar({
  filter,
  minDate,
  maxDate,
  onChange,
  ariaPrefix = "时间范围",
  periods,
}: UnifiedDateBarProps) {
  const [calOpen, setCalOpen] = useState(false);
  const options = periods
    ? PERIOD_OPTIONS.filter((opt) => periods.includes(opt.value))
    : PERIOD_OPTIONS;
  const effectivePeriod = options.some((o) => o.value === filter.period)
    ? filter.period
    : (options[0]?.value ?? filter.period);
  const effectiveFilter: PeriodFilter =
    effectivePeriod === filter.period ? filter : { ...filter, period: effectivePeriod };

  const canPrev = canShiftPeriod(effectiveFilter, -1, minDate, maxDate);
  const canNext = canShiftPeriod(effectiveFilter, 1, minDate, maxDate);
  const rangeLabel = formatPeriodRangeLabel(effectiveFilter, minDate, maxDate);

  function setPeriod(period: PeriodKind) {
    if (period !== effectivePeriod) onChange({ period, anchor: effectiveFilter.anchor });
  }

  function shift(dir: -1 | 1) {
    onChange(navigatePeriod(effectiveFilter, dir, minDate, maxDate));
  }

  return (
    <div className="vv-date-controls">
      <LiquidSlider
        ariaLabel={`${ariaPrefix}粒度`}
        options={options}
        value={effectiveFilter.period}
        onChange={setPeriod}
      />
      <div className="vv-datebar">
        <button
          type="button"
          className="vv-date-nav-btn"
          aria-label="上一周期"
          disabled={!canPrev}
          onClick={() => shift(-1)}
        >
          <ChevronLeft />
        </button>
        {effectiveFilter.period !== "all" ? (
          <button
            type="button"
            className="vv-date-center vv-date-trigger"
            aria-label="选择日期"
            aria-haspopup="dialog"
            aria-expanded={calOpen}
            onClick={() => setCalOpen(true)}
          >
            <span className="vv-date-text">{rangeLabel}</span>
            <CalendarDays className="vv-date-cal-ico" aria-hidden="true" />
          </button>
        ) : (
          <div className="vv-date-center is-all">
            <span className="vv-date-text">{rangeLabel}</span>
          </div>
        )}
        <button
          type="button"
          className="vv-date-nav-btn"
          aria-label="下一周期"
          disabled={!canNext}
          onClick={() => shift(1)}
        >
          <ChevronRight />
        </button>
      </div>

      <GlassCalendar
        open={calOpen}
        value={effectiveFilter.anchor}
        minDate={minDate}
        maxDate={maxDate}
        title="选择日期"
        onConfirm={(next) =>
          onChange({ period: effectivePeriod, anchor: clampDateStr(next, minDate, maxDate) })
        }
        onClose={() => setCalOpen(false)}
      />
    </div>
  );
});

export default UnifiedDateBar;
