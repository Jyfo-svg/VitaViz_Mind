import { memo, useCallback, useMemo, useRef, useState } from "react";
import { Bike, ChevronDown, ChevronUp, Dumbbell, Footprints } from "lucide-react";
import type { EChartsOption } from "echarts";
import { normalizeWorkoutType, type Daily } from "../types/health";
import { calendarPoints, num } from "../utils/analytics";
import {
  formatDurationHm,
  formatPaceMinPerKm,
  meanValid,
  periodBounds,
  sumValid,
  type PeriodFilter,
} from "../utils/beijingDate";
import { byStart, grouped, totals, type Ride } from "../utils/cycling";
import { workoutDays } from "../utils/workouts";
import { EChartBox, grid, xAxis, yAxis } from "./EChartBox";
import DashboardSelect from "./DashboardSelect";
import LiquidSlider, { type LiquidSliderOption } from "./LiquidSlider";
import { useGlassGrade } from "./glass/grade";
import { LinkedViewport, usePageLink } from "./glass/pageLink";
import UnifiedDateBar from "./UnifiedDateBar";

export type SportTab = "cycling" | "fitness" | "running";

const SPORT_OPTIONS: LiquidSliderOption<SportTab>[] = [
  { value: "cycling", label: "骑行", icon: <Bike /> },
  { value: "fitness", label: "健身", icon: <Dumbbell /> },
  { value: "running", label: "跑步", icon: <Footprints /> },
];

const CYCLING_METRICS = [
  ["km", "里程", "km"],
  ["moving", "移动时长", "分钟"],
  ["ascent", "爬升", "m"],
  ["count", "次数", "次"],
  ["kcal", "热量", "kcal"],
  ["speed", "均速", "km/h"],
] as const;

type CyclingMetricKey = (typeof CYCLING_METRICS)[number][0];

interface SportsPageProps {
  tab: SportTab;
  onChangeTab: (next: SportTab) => void;
  filters: Record<SportTab, PeriodFilter>;
  onChangeFilter: (tab: SportTab, next: PeriodFilter) => void;
  minDate: string;
  maxDate: string;
  rows: Daily[];
  rides: Ride[];
  rideError: boolean;
}

const SportsPage = memo(function SportsPage({
  tab,
  onChangeTab,
  filters,
  onChangeFilter,
  minDate,
  maxDate,
  rows,
  rides,
  rideError,
}: SportsPageProps) {
  const visitedRef = useRef<Set<SportTab>>(new Set([tab]));
  visitedRef.current.add(tab);
  const visited = visitedRef.current;

  const onCyclingFilter = useCallback((next: PeriodFilter) => onChangeFilter("cycling", next), [onChangeFilter]);
  const onFitnessFilter = useCallback((next: PeriodFilter) => onChangeFilter("fitness", next), [onChangeFilter]);
  const onRunningFilter = useCallback((next: PeriodFilter) => onChangeFilter("running", next), [onChangeFilter]);

  const cyclingBounds = useMemo(() => periodBounds(filters.cycling, minDate, maxDate), [filters.cycling, minDate, maxDate]);
  const fitnessBounds = useMemo(() => periodBounds(filters.fitness, minDate, maxDate), [filters.fitness, minDate, maxDate]);
  const runningBounds = useMemo(() => periodBounds(filters.running, minDate, maxDate), [filters.running, minDate, maxDate]);

  const glassGrade = useGlassGrade();
  const sportIdx = Math.max(0, SPORT_OPTIONS.findIndex((o) => o.value === tab));
  const sportLink = usePageLink(SPORT_OPTIONS, sportIdx, glassGrade > 0);

  return (
    <>
      <LiquidSlider
        ariaLabel="运动专项"
        variant="icon-only"
        options={SPORT_OPTIONS}
        value={tab}
        onChange={onChangeTab}
        link={sportLink}
        grade={glassGrade}
      />

      <LinkedViewport link={sportLink} mode="panel" ariaLabel="运动专项面板视口">
        {visited.has("cycling") && (
          <div className={`vv-keep-pane ${tab === "cycling" ? "is-active" : "is-hidden"}`}>
            <UnifiedDateBar
              filter={filters.cycling}
              minDate={minDate}
              maxDate={maxDate}
              onChange={onCyclingFilter}
              ariaPrefix="骑行"
            />
            <CyclingSubView
              rides={rides}
              start={cyclingBounds[0]}
              end={cyclingBounds[1]}
              rideError={rideError}
            />
          </div>
        )}

        {visited.has("fitness") && (
          <div className={`vv-keep-pane ${tab === "fitness" ? "is-active" : "is-hidden"}`}>
            <UnifiedDateBar
              filter={filters.fitness}
              minDate={minDate}
              maxDate={maxDate}
              onChange={onFitnessFilter}
              ariaPrefix="健身"
            />
            <SessionWorkoutSubView
              mode="fitness"
              rows={rows}
              rides={rides}
              start={fitnessBounds[0]}
              end={fitnessBounds[1]}
            />
          </div>
        )}

        {visited.has("running") && (
          <div className={`vv-keep-pane ${tab === "running" ? "is-active" : "is-hidden"}`}>
            <UnifiedDateBar
              filter={filters.running}
              minDate={minDate}
              maxDate={maxDate}
              onChange={onRunningFilter}
              ariaPrefix="跑步"
            />
            <SessionWorkoutSubView
              mode="running"
              rows={rows}
              rides={rides}
              start={runningBounds[0]}
              end={runningBounds[1]}
            />
          </div>
        )}
      </LinkedViewport>
    </>
  );
});

export default SportsPage;

/* ---------------- Cycling Sub-View (iGPSPORT Primary, No HC Double Count) ---------------- */

function rideSourceLabel(rides: Ride[]): string {
  const hasIgp = rides.some((r) => r.source === "igpsport");
  const hasStrava = rides.some((r) => r.source !== "igpsport");
  if (hasIgp && hasStrava) return "iGPSPORT · Strava";
  if (hasIgp) return "iGPSPORT";
  return "Strava";
}

const CyclingSubView = memo(function CyclingSubView({
  rides,
  start,
  end,
  rideError,
}: {
  rides: Ride[];
  start: string;
  end: string;
  rideError: boolean;
}) {
  const [metric, setMetric] = useState<CyclingMetricKey>("km");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      rides
        .filter((r) => r.date >= start && r.date <= end)
        .slice()
        .sort((a, b) => byStart(b, a)),
    [rides, start, end],
  );

  const summary = useMemo(() => totals(filtered), [filtered]);
  const avgHr = useMemo(() => meanValid(filtered.map((r) => r.hr)), [filtered]);
  const maxHr = useMemo(() => {
    const vals = filtered.map((r) => r.maxHr).filter((v): v is number => v != null);
    return vals.length ? Math.max(...vals) : null;
  }, [filtered]);
  const maxSpeed = useMemo(() => {
    const vals = filtered.map((r) => r.peak).filter((v): v is number => v != null);
    return vals.length ? Math.max(...vals) : null;
  }, [filtered]);
  const avgCadence = useMemo(() => meanValid(filtered.map((r) => r.cadence)), [filtered]);
  const elapsedSum = useMemo(() => sumValid(filtered.map((r) => r.elapsed)), [filtered]);

  const chartGroups = useMemo(() => {
    const days = calendarPoints([], start, end);
    const grain = days.length > 200 ? "month" : "day";
    const ridesByPeriod = grouped(filtered, grain);
    return [...grouped(days, grain).keys()].map(date => ({
      date, ...totals(ridesByPeriod.get(date) ?? []),
    }));
  }, [filtered, start, end]);

  const [, metricTitle, metricUnit] = CYCLING_METRICS.find(([k]) => k === metric)!;

  if (rideError) {
    return (
      <div className="vv-card vv-empty-card" role="alert">
        骑行数据加载失败，请刷新重试。
      </div>
    );
  }

  if (!filtered.length) {
    return <div className="vv-card vv-empty-card">该周期暂无骑行记录</div>;
  }

  const chartOption: EChartsOption = {
    grid: { ...grid, left: 46, right: 14, top: 28, bottom: 32 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) =>
        typeof v === "number" ? `${num(v, metric === "km" ? 2 : 1)} ${metricUnit}` : "—",
    },
    xAxis: xAxis(chartGroups.map((g) => g.date)),
    yAxis: {
      ...yAxis,
      name: metricUnit,
      minInterval: metric === "count" ? 1 : undefined,
    },
    series: [
      {
        name: metricTitle,
        type: "bar",
        barMaxWidth: 26,
        itemStyle: { color: "#5b92b3", borderRadius: [5, 5, 0, 0] },
        data: chartGroups.map((g) => g[metric] ?? null),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-head">
          <div className="vv-card-title">
            <Bike aria-hidden="true" />
            <h2>骑行专项分析</h2>
          </div>
          <span className="vv-pill-tag">{rideSourceLabel(filtered)}</span>
        </div>

        <div className="vv-sub" style={{ marginTop: 10 }}>
          累计骑行距离
        </div>
        <div className="vv-num-hero">
          {summary.km != null ? num(summary.km, 1) : "—"} <small>km</small>
        </div>

        <div className="vv-stat-grid">
          <div className="vv-stat-cell">
            <div className="vv-sub">骑行次数</div>
            <div className="vv-stat-cell-val">
              {summary.count} <small>次</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">移动 / 总时长</div>
            <div className="vv-stat-cell-val">
              {formatDurationHm(summary.moving)}{" "}
              <small>{elapsedSum != null ? `/ ${formatDurationHm(elapsedSum)}` : ""}</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">均速 / 极速</div>
            <div className="vv-stat-cell-val">
              {summary.speed != null ? num(summary.speed, 1) : "—"}{" "}
              <small>{maxSpeed != null ? `/ ${num(maxSpeed, 1)} km/h` : "km/h"}</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">累计爬升</div>
            <div className="vv-stat-cell-val">
              {summary.ascent != null ? num(summary.ascent, 0) : "—"} <small>m</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">平均 / 最高心率</div>
            <div className="vv-stat-cell-val">
              {avgHr != null ? num(avgHr, 0) : "—"}{" "}
              <small>{maxHr != null ? `/ ${num(maxHr, 0)} bpm` : "bpm"}</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">踏频 / 热量</div>
            <div className="vv-stat-cell-val">
              {avgCadence != null ? `${num(avgCadence, 0)}` : "—"}{" "}
              <small>
                rpm · {summary.kcal != null ? `${num(summary.kcal, 0)} kcal` : "—"}
              </small>
            </div>
          </div>
        </div>
      </section>

      <section className="vv-card">
        <div className="vv-card-head" style={{ marginBottom: 10 }}>
          <div className="vv-card-title">
            <h3>{metricTitle}趋势</h3>
          </div>
          <DashboardSelect
            aria-label="切换骑行图表指标"
            value={metric}
            onValue={(next) => setMetric(next as CyclingMetricKey)}
          >
            {CYCLING_METRICS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </DashboardSelect>
        </div>
        <EChartBox height={200} label={`骑行${metricTitle}趋势`} option={chartOption} />
      </section>

      <div className="vv-section-row vv-workout-list-head">
        <h2>骑行记录</h2>
        <span className="vv-sub">共 {filtered.length} 次 · 按日期倒序</span>
      </div>

      <div className="vv-workout-cards" role="list" aria-label="骑行记录列表">
        {filtered.map((r) => {
          const expanded = expandedId === r.id;
          return (
            <article key={r.id} role="listitem" className="vv-card vv-workout-card">
              <button
                type="button"
                className="vv-ride-toggle"
                aria-expanded={expanded}
                onClick={() => setExpandedId(expanded ? null : r.id)}
              >
                <div className="vv-log-head">
                  <span className="vv-log-date">
                    {r.date} · {r.start.slice(0, 5)}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <strong>{r.km != null ? `${num(r.km, 2)} km` : "—"}</strong>
                    {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </span>
                </div>

                <div className="vv-log-metrics">
                  <div className="vv-log-metric">
                    <div className="vv-sub">移动时长</div>
                    <strong>
                      {r.moving != null ? num(r.moving, 0) : "—"} <small>分</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">均速</div>
                    <strong>
                      {r.speed != null ? num(r.speed, 1) : "—"} <small>km/h</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">爬升</div>
                    <strong>
                      {r.ascent != null ? num(r.ascent, 0) : "—"} <small>m</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">平均心率</div>
                    <strong>
                      {r.hr != null ? num(r.hr, 0) : "—"} <small>bpm</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">最高心率</div>
                    <strong>
                      {r.maxHr != null ? num(r.maxHr, 0) : "—"} <small>bpm</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">热量</div>
                    <strong>
                      {r.kcal != null ? num(r.kcal, 0) : "—"} <small>kcal</small>
                    </strong>
                  </div>
                </div>
              </button>

              {expanded && (
                <div className="vv-ride-extra">
                  <div className="vv-log-metric">
                    <div className="vv-sub">全程耗时</div>
                    <strong>
                      {r.elapsed != null ? num(r.elapsed, 0) : "—"} <small>分</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">最高速度</div>
                    <strong>
                      {r.peak != null ? num(r.peak, 1) : "—"} <small>km/h</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">平均踏频</div>
                    <strong>
                      {r.cadence != null ? num(r.cadence, 0) : "—"} <small>rpm</small>
                    </strong>
                  </div>
                  {r.power != null && (
                    <div className="vv-log-metric">
                      <div className="vv-sub">平均功率</div>
                      <strong>
                        {num(r.power, 0)} <small>W</small>
                      </strong>
                    </div>
                  )}
                  {r.maxPower != null && (
                    <div className="vv-log-metric">
                      <div className="vv-sub">最大功率</div>
                      <strong>
                        {num(r.maxPower, 0)} <small>W</small>
                      </strong>
                    </div>
                  )}
                  {r.np != null && (
                    <div className="vv-log-metric">
                      <div className="vv-sub">标准化功率</div>
                      <strong>
                        {num(r.np, 0)} <small>W</small>
                      </strong>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
});

/* ---------------- Fitness (Strength) & Running Migrated Records ---------------- */

const SessionWorkoutSubView = memo(function SessionWorkoutSubView({
  mode,
  rows,
  rides,
  start,
  end,
}: {
  mode: "fitness" | "running";
  rows: Daily[];
  rides: Ride[];
  start: string;
  end: string;
}) {
  const isRunning = mode === "running";
  const targetType = isRunning ? "户外跑步" : "力量训练";

  const sessions = useMemo(() => {
    const filteredRows = rows.filter((r) => r.date >= start && r.date <= end);
    const merged = workoutDays(
      filteredRows,
      filteredRows.map((r) => ({ date: r.date })),
      rides,
    );
    return [...merged.values()]
      .flatMap((d) => d.rows)
      .filter((w) => !w.summary && (normalizeWorkoutType(w.type) === targetType || (targetType==="户外跑步" && ["室内跑步","跑步","跑步机"].includes(w.type))))
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || (b.start_time ?? "").localeCompare(a.start_time ?? ""),
      );
  }, [rows, rides, start, end, targetType]);

  const totalMinutes = sumValid(sessions.map((s) => s.duration_minutes));
  const totalKcal = sumValid(sessions.map((s) => s.kcal));
  const avgHr = meanValid(sessions.map((s) => s.avg_bpm));
  const totalKm = isRunning ? sumValid(sessions.map((s) => s.distance_km)) : null;

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-head">
          <div className="vv-card-title">
            {isRunning ? <Footprints aria-hidden="true" /> : <Dumbbell aria-hidden="true" />}
            <h2>{isRunning ? "跑步记录" : "健身记录"}</h2>
          </div>

        </div>

        <div className="vv-stat-grid">
          <div className="vv-stat-cell">
            <div className="vv-sub">运动次数</div>
            <div className="vv-stat-cell-val">
              {sessions.length} <small>次</small>
            </div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">累计时长</div>
            <div className="vv-stat-cell-val">{formatDurationHm(totalMinutes)}</div>
          </div>
          <div className="vv-stat-cell">
            <div className="vv-sub">运动热量</div>
            <div className="vv-stat-cell-val">
              {totalKcal != null ? num(totalKcal, 0) : "—"} <small>kcal</small>
            </div>
          </div>
          {isRunning ? (
            <div className="vv-stat-cell">
              <div className="vv-sub">累计里程</div>
              <div className="vv-stat-cell-val">
                {totalKm != null ? num(totalKm, 2) : "—"} <small>km</small>
              </div>
            </div>
          ) : (
            <div className="vv-stat-cell">
              <div className="vv-sub">平均心率</div>
              <div className="vv-stat-cell-val">
                {avgHr != null ? num(avgHr, 0) : "—"} <small>bpm</small>
              </div>
            </div>
          )}
        </div>
      </section>

      {!sessions.length ? (
        <div className="vv-card vv-empty-card">
          该周期暂无{isRunning ? "跑步" : "健身 / 力量训练"}记录
        </div>
      ) : (
        <>
          <div className="vv-section-row vv-workout-list-head">
            <h2>{isRunning ? "跑步明细" : "健身明细"}</h2>
            <span className="vv-sub">
              共 {sessions.length} 次 · 按日期倒序
            </span>
          </div>

          <div
            className="vv-workout-cards"
            role="list"
            aria-label={isRunning ? "跑步记录列表" : "健身记录列表"}
          >
            {sessions.map((w, idx) => (
              <article
                key={`${w.date}-${w.start_time ?? idx}-${w.type}-${w.duration_minutes ?? ""}`}
                role="listitem"
                className="vv-card vv-workout-card"
              >
                <div className="vv-log-head">
                  <span className="vv-log-date">
                    {w.date}
                    {w.start_time ? ` · ${w.start_time}` : ""}
                  </span>
                  <span className="vv-sub">{w.type}</span>
                </div>

                <div className="vv-log-metrics">
                  <div className="vv-log-metric">
                    <div className="vv-sub">时长</div>
                    <strong>
                      {w.duration_minutes != null ? num(w.duration_minutes, 0) : "—"}{" "}
                      <small>分钟</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">{w.estimated_kcal ? "总消耗（估算）" : "热量"}</div>
                    <strong>
                      {w.kcal != null ? num(w.kcal, 0) : "—"} <small>kcal</small>
                    </strong>
                    {w.raw_window_kcal != null && w.estimated_kcal && (
                      <div className="vv-sub" style={{ fontSize: "0.72rem", marginTop: 2 }}>
                        时段记录 {num(w.raw_window_kcal, 0)} kcal
                      </div>
                    )}
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">平均心率</div>
                    <strong>
                      {w.avg_bpm != null ? num(w.avg_bpm, 0) : "—"} <small>bpm</small>
                    </strong>
                  </div>
                  <div className="vv-log-metric">
                    <div className="vv-sub">最高心率</div>
                    <strong>
                      {w.max_bpm != null ? num(w.max_bpm, 0) : "—"} <small>bpm</small>
                    </strong>
                  </div>
                  {isRunning && (
                    <>
                      <div className="vv-log-metric">
                        <div className="vv-sub">距离</div>
                        <strong>
                          {w.distance_km != null ? num(w.distance_km, 2) : "—"} <small>km</small>
                        </strong>
                      </div>
                      <div className="vv-log-metric">
                        <div className="vv-sub">配速</div>
                        <strong>
                          {formatPaceMinPerKm(w.duration_minutes, w.distance_km)}{" "}
                          <small>/km</small>
                        </strong>
                      </div>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
});
