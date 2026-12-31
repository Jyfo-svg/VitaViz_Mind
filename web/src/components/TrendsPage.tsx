import { memo, useEffect, useMemo, useRef } from "react";
import {
  BarChart3,
  ChartNoAxesCombined,
  Footprints,
  Moon,
  Radar,
  Utensils,
} from "lucide-react";
import type { EChartsOption } from "echarts";
import type { Daily } from "../types/health";
import {
  aggregate,
  average,
  calendarPoints,
  flatten,
  num,
  withRideMetrics,
  type Point,
} from "../utils/analytics";
import {
  formatDurationHm,
  formatSignedInt,
  meanValid,
  periodBounds,
  type PeriodFilter,
  type PeriodKind,
} from "../utils/beijingDate";
import type { Ride } from "../utils/cycling";
import { nutrition } from "../utils/nutrition";
import { workoutDays, type WorkoutDay } from "../utils/workouts";
import { MacroShare, WorkoutRatioBar, WorkoutShare } from "./DomainShares";
import { EChartBox, colors, grid, xAxis, yAxis } from "./EChartBox";
import LiquidSlider, { type LiquidSliderOption } from "./LiquidSlider";
import { useGlassGrade } from "./glass/grade";
import { LinkedViewport, usePageLink } from "./glass/pageLink";
import MacroTrend from "./MacroTrend";
import MultiMetricExplorer from "./MultiMetricExplorer";
import PeriodComparisonPanel from "./PeriodComparisonPanel";
import UnifiedDateBar from "./UnifiedDateBar";

export type TrendTab = "explore" | "compare" | "sleep" | "sport" | "diet";

const TREND_OPTIONS: LiquidSliderOption<TrendTab>[] = [
  { value: "explore", label: "多指标关联分析", icon: <ChartNoAxesCombined /> },
  { value: "compare", label: "双周期历史对比", icon: <Radar /> },
  { value: "sleep", label: "睡眠结构", icon: <Moon /> },
  { value: "sport", label: "运动状况", icon: <Footprints /> },
  { value: "diet", label: "饮食与营养平衡", icon: <Utensils /> },
];

function autoGrain(dayCount: number): "day" | "week" | "month" {
  if (dayCount > 200) return "month";
  if (dayCount > 45) return "week";
  return "day";
}

interface TrendsPageProps {
  tab: TrendTab;
  onChangeTab: (next: TrendTab) => void;
  filter: PeriodFilter;
  onChangeFilter: (next: PeriodFilter) => void;
  minDate: string;
  maxDate: string;
  rows: Daily[];
  allPoints: Point[];
  rides: Ride[];
}

const TREND_PERIODS: readonly PeriodKind[] = ["week", "month", "year", "all"];

const TrendsPage = memo(function TrendsPage({
  tab,
  onChangeTab,
  filter,
  onChangeFilter,
  minDate,
  maxDate,
  rows,
  allPoints,
  rides,
}: TrendsPageProps) {
  // Trends omits "day"; migrate any legacy "day" filter to the week ending on the same date.
  useEffect(() => {
    if (filter.period === "day") {
      onChangeFilter({ ...filter, period: "week" });
    }
  }, [filter, onChangeFilter]);

  const effectiveFilter = useMemo<PeriodFilter>(
    () => (filter.period === "day" ? { ...filter, period: "week" } : filter),
    [filter],
  );

  const [start, end] = useMemo(
    () => periodBounds(effectiveFilter, minDate, maxDate),
    [effectiveFilter, minDate, maxDate],
  );

  const filteredRows = useMemo(
    () => rows.filter((r) => r.date >= start && r.date <= end),
    [rows, start, end],
  );
  const points = useMemo(() => filteredRows.map(flatten), [filteredRows]);

  const timeline = useMemo(() => {
    return calendarPoints(points, start, end);
  }, [points, start, end, minDate, maxDate]);

  const grain = autoGrain(timeline.length);
  const workouts = useMemo(
    () => workoutDays(filteredRows, timeline.length ? timeline : [{ date: start }], rides),
    [filteredRows, timeline, rides, start],
  );
  const chartPoints = useMemo(() => aggregate(timeline, grain), [timeline, grain]);
  const explorePoints = useMemo(
    () => aggregate(withRideMetrics(timeline, workouts), grain),
    [timeline, workouts, grain],
  );

  const glassGrade = useGlassGrade();
  const trendIdx = Math.max(0, TREND_OPTIONS.findIndex((o) => o.value === tab));
  const trendLink = usePageLink(TREND_OPTIONS, trendIdx, glassGrade > 0);
  const visitedRef = useRef<Set<TrendTab>>(new Set([tab]));
  visitedRef.current.add(tab);
  const visited = visitedRef.current;

  return (
    <>
      <LiquidSlider
        ariaLabel="趋势分析模块"
        variant="icon-only"
        options={TREND_OPTIONS}
        value={tab}
        onChange={onChangeTab}
        link={trendLink}
        grade={glassGrade}
      />

      <UnifiedDateBar
        filter={effectiveFilter}
        minDate={minDate}
        maxDate={maxDate}
        periods={TREND_PERIODS}
        onChange={onChangeFilter}
        ariaPrefix="趋势"
      />

      <LinkedViewport link={trendLink} mode="panel" ariaLabel="趋势分析面板视口">
        {visited.has("explore") && (
          <div className={`vv-keep-pane ${tab === "explore" ? "is-active" : "is-hidden"}`}>
            <div className="vv-embed-panel">
              <MultiMetricExplorer points={explorePoints} availability={explorePoints} />
            </div>
          </div>
        )}

        {visited.has("compare") && (
          <div className={`vv-keep-pane ${tab === "compare" ? "is-active" : "is-hidden"}`}>
            <div className="vv-embed-panel">
              <PeriodComparisonPanel
                points={allPoints}
                filter={effectiveFilter}
                minDate={minDate}
                maxDate={maxDate}
              />
            </div>
          </div>
        )}

        {visited.has("sleep") && (
          <div className={`vv-keep-pane ${tab === "sleep" ? "is-active" : "is-hidden"}`}>
            <SleepStructureTrend rows={filteredRows} points={points} chartPoints={chartPoints} />
          </div>
        )}

        {visited.has("sport") && (
          <div className={`vv-keep-pane ${tab === "sport" ? "is-active" : "is-hidden"}`}>
            <SportStatusTrend daily={workouts} />
          </div>
        )}

        {visited.has("diet") && (
          <div className={`vv-keep-pane ${tab === "diet" ? "is-active" : "is-hidden"}`}>
            <DietBalanceTrend
              rows={filteredRows}
              days={timeline}
              chartPoints={chartPoints}
            />
          </div>
        )}
      </LinkedViewport>
    </>
  );
});

export default TrendsPage;

/* ---------------- 3. Sleep Structure ---------------- */

const SleepStructureTrend = memo(function SleepStructureTrend({
  rows,
  points,
  chartPoints,
}: {
  rows: Daily[];
  points: Point[];
  chartPoints: Point[];
}) {
  const totalMin = average(points, "total_minutes");
  const nightMin = average(points, "night_minutes");
  const napMin = average(points, "nap_minutes");
  const deepMin = average(points, "deep_minutes");
  const lightMin = average(points, "light_minutes");
  const remMin = average(points, "rem_minutes");
  const deepPct = average(points, "deep_pct");
  const lightPct = average(points, "light_pct");
  const remPct = average(points, "rem_pct");
  const effPct = average(points, "efficiency_pct");
  const awakeCount = average(points, "awake_count");

  const hasData = points.some((p) => p.v.total_minutes != null || p.v.deep_pct != null);
  if (!hasData) {
    return <div className="vv-card vv-empty-card">该周期暂无睡眠结构记录</div>;
  }

  const stageOption: EChartsOption = {
    grid: { ...grid, left: 42, right: 40, top: 48, bottom: 32 },
    tooltip: { trigger: "axis" },
    legend: { top: 0 },
    xAxis: xAxis(chartPoints.map((p) => p.date)),
    yAxis: [
      { ...yAxis, max: 100, name: "%" },
      { ...yAxis, name: "次", position: "right", minInterval: 1, splitLine: { show: false } },
    ],
    series: [
      {
        name: "深睡",
        type: "bar",
        stack: "sleep",
        barMaxWidth: 20,
        itemStyle: { color: "#8274bd" },
        tooltip: { valueFormatter: (v) => (typeof v === "number" ? `${v.toFixed(1)} %` : "—") },
        data: chartPoints.map((p) => p.v.deep_pct ?? null),
      },
      {
        name: "浅睡",
        type: "bar",
        stack: "sleep",
        barMaxWidth: 20,
        itemStyle: { color: "#5b92b3" },
        tooltip: { valueFormatter: (v) => (typeof v === "number" ? `${v.toFixed(1)} %` : "—") },
        data: chartPoints.map((p) => p.v.light_pct ?? null),
      },
      {
        name: "快速眼动",
        type: "bar",
        stack: "sleep",
        barMaxWidth: 20,
        itemStyle: { color: "#cd7183" },
        tooltip: { valueFormatter: (v) => (typeof v === "number" ? `${v.toFixed(1)} %` : "—") },
        data: chartPoints.map((p) => p.v.rem_pct ?? null),
      },
      {
        name: "清醒",
        type: "bar",
        yAxisIndex: 1,
        barMaxWidth: 14,
        itemStyle: { color: "#b88343" },
        tooltip: { valueFormatter: (v) => (typeof v === "number" ? `${Math.round(v)} 次` : "—") },
        data: chartPoints.map((p) => p.v.awake_count ?? null),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-title" style={{ marginBottom: 8 }}>
          <Moon aria-hidden="true" />
          <h2>睡眠结构</h2>
        </div>
        <div className="vv-sub">日均总睡眠</div>
        <div className="vv-num-hero">{formatDurationHm(totalMin)}</div>

        <div className="vv-stat-grid">
          <div className="vv-stat-cell">
            <div className="vv-sub">夜间睡眠</div>
            <div className="vv-stat-cell-val">{formatDurationHm(nightMin)}</div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">午睡</div>
            <div className="vv-stat-cell-val">
              {napMin != null ? Math.round(napMin) : "—"} <small>分钟</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">深睡</div>
            <div className="vv-stat-cell-val">
              {formatDurationHm(deepMin)}{" "}
              <small>{deepPct != null ? `${num(deepPct, 1)}%` : ""}</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">浅睡</div>
            <div className="vv-stat-cell-val">
              {formatDurationHm(lightMin)}{" "}
              <small>{lightPct != null ? `${num(lightPct, 1)}%` : ""}</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">快速眼动</div>
            <div className="vv-stat-cell-val">
              {formatDurationHm(remMin)}{" "}
              <small>{remPct != null ? `${num(remPct, 1)}%` : ""}</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">效率 / 清醒</div>
            <div className="vv-stat-cell-val">
              {effPct != null ? `${num(effPct, 0)}%` : "—"}{" "}
              <small>{awakeCount != null ? `${num(awakeCount, 1)} 次` : ""}</small>
            </div>
          </div>
        </div>
      </section>

      <section className="vv-card">
        <div className="vv-card-title" style={{ marginBottom: 8 }}>
          <h3>分期占比与清醒次数趋势</h3>
        </div>
        <EChartBox height={235} label="睡眠结构趋势" option={stageOption} />
        {rows.some((r) => r.daily_sleep?.awake_count != null) && (
          <p className="vv-sub" style={{ marginTop: 6 }}>
            最近记录清醒次数{" "}
            {num(
              rows.filter((r) => r.daily_sleep?.awake_count != null).at(-1)?.daily_sleep?.awake_count,
              0,
            )}{" "}
            次
          </p>
        )}
      </section>
    </>
  );
});

/* ---------------- 4. Sport Status (Top Donut "运动构成" + Merged Bar "运动占比") ---------------- */

const SportStatusTrend = memo(function SportStatusTrend({ daily }: { daily: Map<string, WorkoutDay> }) {
  const hasAny = useMemo(() => {
    for (const day of daily.values()) {
      for (const v of day.minutes.values()) {
        if (v > 0) return true;
      }
      for (const v of day.energy.values()) {
        if (v > 0) return true;
      }
    }
    return false;
  }, [daily]);

  if (!hasAny) {
    return <div className="vv-card vv-empty-card">该周期暂无运动状况记录</div>;
  }

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-title vv-sport-card-head">
          <Footprints aria-hidden="true" />
          <h2>运动构成</h2>
        </div>
        <WorkoutShare daily={daily} />
      </section>

      <section className="vv-card">
        <div className="vv-card-title vv-sport-card-head">
          <BarChart3 aria-hidden="true" />
          <h2>运动占比</h2>
        </div>
        <WorkoutRatioBar daily={daily} />
      </section>
    </>
  );
});

/* ---------------- 5. Diet & Nutrition Balance ---------------- */

const DietBalanceTrend = memo(function DietBalanceTrend({
  rows,
  days,
  chartPoints,
}: {
  rows: Daily[];
  days: Point[];
  chartPoints: Point[];
}) {
  const nutRows = useMemo(() => rows.map((r) => nutrition(r).values), [rows]);
  const paired = nutRows.filter((v) => v.intake_kcal != null && v.total_kcal != null);
  const intakeAvg = meanValid(paired.map((v) => v.intake_kcal));
  const totalAvg = meanValid(paired.map((v) => v.total_kcal));
  const balanceAvg = meanValid(paired.map((v) => v.balance_kcal));

  const hasAny =
    nutRows.some((v) => v.intake_kcal != null || v.total_kcal != null) ||
    days.some((p) => p.v.protein_g != null || p.v.carbs_g != null || p.v.fat_g != null);

  if (!hasAny) {
    return <div className="vv-card vv-empty-card">该周期暂无饮食与营养记录</div>;
  }

  const round1Clean = (n: number) => {
    const r = Math.round(n * 10) / 10;
    return Object.is(r, -0) || r === 0 ? 0 : r;
  };
  const fmtOneDec = (v: unknown, signed = false) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return "—";
    const clean = round1Clean(v);
    const formatted = clean.toLocaleString("zh-CN", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    const prefix = signed && clean > 0 ? "+" : "";
    return `${prefix}${formatted} kcal`;
  };
  const fmtIntakeOut = (v: unknown) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return "—";
    const clean = round1Clean(v);
    return `${clean.toLocaleString("zh-CN", { maximumFractionDigits: 1 })} kcal`;
  };

  const dietOption: EChartsOption = {
    grid: { ...grid, left: 48, right: 16, top: 48, bottom: 32 },
    tooltip: { trigger: "axis" },
    legend: { top: 0 },
    xAxis: xAxis(chartPoints.map((p) => p.date)),
    yAxis: { ...yAxis, name: "kcal" },
    series: [
      {
        name: "饮食摄入",
        type: "line",
        smooth: 0.25,
        showSymbol: chartPoints.length <= 14,
        itemStyle: { color: "#4a8b72" },
        tooltip: { valueFormatter: fmtIntakeOut },
        data: chartPoints.map((p) => (p.v.intake_kcal != null ? round1Clean(p.v.intake_kcal) : null)),
      },
      {
        name: "全天消耗",
        type: "line",
        smooth: 0.25,
        showSymbol: false,
        itemStyle: { color: "#5b92b3" },
        tooltip: { valueFormatter: fmtIntakeOut },
        data: chartPoints.map((p) => (p.v.total_kcal != null ? round1Clean(p.v.total_kcal) : null)),
      },
      {
        name: "热量盈亏",
        type: "bar",
        barMaxWidth: 16,
        tooltip: { valueFormatter: (v) => fmtOneDec(v, true) },
        data: chartPoints.map((p) =>
          p.v.deficit == null
            ? null
            : {
                value: round1Clean(-p.v.deficit),
                itemStyle: { color: p.v.deficit > 0 ? colors[0] : colors[3] },
              },
        ),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-title" style={{ marginBottom: 8 }}>
          <Utensils aria-hidden="true" />
          <h2>饮食与营养平衡</h2>
        </div>

        <div
          className={`vv-balance-box ${
            balanceAvg == null ? "is-empty" : balanceAvg > 0 ? "is-surplus" : ""
          }`}
          style={{ marginTop: 4, marginBottom: 12 }}
        >
          <div className="vv-sub">日均热量盈亏（摄入 − 全天消耗）</div>
          <div className="vv-num-big" style={{ marginTop: 4 }}>
            {balanceAvg != null ? formatSignedInt(balanceAvg) : "—"}
            {balanceAvg != null && <small> kcal</small>}
          </div>
          <div className="vv-sub" style={{ marginTop: 4 }}>
            {balanceAvg != null
              ? `摄入 ${num(intakeAvg, 0)} − 消耗 ${num(totalAvg, 0)} kcal · 共 ${paired.length} 天双项有效`
              : "仅在摄入与全天消耗同时有效的日期计算盈亏"}
          </div>
        </div>

        <EChartBox height={225} label="摄入消耗与盈亏趋势" option={dietOption} />
      </section>

      <section className="vv-card">
        <MacroShare days={days} />
      </section>

      <section className="vv-card">
        <MacroTrend days={days} />
      </section>
    </>
  );
});
