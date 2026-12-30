import {useEnergy} from "../utils/energyView";
import { energyNotice, restingNotice } from "../utils/hcStatus";
import { beijingToday } from "../utils/beijingDate";
import { useMemo } from "react";
import { Plus } from "lucide-react";
import type { EChartsOption } from "echarts";
import type { Daily } from "../types/health";
import { aggregate, average, calendarPoints, flatten, num, type Point } from "../utils/analytics";
import {
  formatDurationHm,
  formatSignedInt,
  meanValid,
  periodBounds,
  sumValid,
  type PeriodFilter,
} from "../utils/beijingDate";
import type { Ride } from "../utils/cycling";
import { nutrition } from "../utils/nutrition";
import { workoutDays } from "../utils/workouts";
import { EChartBox, grid, xAxis, yAxis } from "./EChartBox";
import MacroTrend from "./MacroTrend";
import type { MetricDetailKind } from "./OverviewPage";
import UnifiedDateBar from "./UnifiedDateBar";

interface MetricDetailPageProps {
  kind: MetricDetailKind;
  filter: PeriodFilter;
  minDate: string;
  maxDate: string;
  onChangeFilter: (next: PeriodFilter) => void;
  rows: Daily[];
  rides: Ride[];
  ready: boolean;
  onOpenDietRecorder: (date?: string) => void;
}

const SLEEP_COLOR = "#8274bd";
const SKY_COLOR = "#5b92b3";
const HEART_COLOR = "#cd7183";
const DIET_COLOR = "#4a8b72";
const ACTIVITY_COLOR = "#b88343";

function autoGrain(dayCount: number): "day" | "week" | "month" {
  if (dayCount > 200) return "month";
  if (dayCount > 45) return "week";
  return "day";
}

export default function MetricDetailPage({
  kind,
  filter,
  minDate,
  maxDate,
  onChangeFilter,
  rows,
  rides,
  ready,
  onOpenDietRecorder,
}: MetricDetailPageProps) {
  const [start, end] = useMemo(
    () => periodBounds(filter, minDate, maxDate),
    [filter, minDate, maxDate],
  );
  const isSingleDay = filter.period === "day";
  const scopeLabel = isSingleDay ? "当日" : "日均";

  const filteredRows = useMemo(
    () => rows.filter((r) => r.date >= start && r.date <= end),
    [rows, start, end],
  );
  const points = useMemo(() => filteredRows.map(flatten), [filteredRows]);

  const timeline = useMemo(() => {
    return calendarPoints(points, start, end);
  }, [points, start, end, minDate, maxDate, isSingleDay]);

  const grain = autoGrain(timeline.length);
  const chartPoints = useMemo(
    () => aggregate(timeline, grain),
    [timeline, grain],
  );

  const mergedWorkouts = useMemo(
    () => workoutDays(filteredRows, timeline.length ? timeline : [{ date: start }], rides),
    [filteredRows, timeline, rides, start],
  );

  const hasAnyData = useMemo(() => {
    if (kind === "sleep") return points.some((p) => p.v.total_minutes != null || p.v.night_minutes != null);
    if (kind === "heart") {
      return points.some(
        (p) => p.v.resting_bpm != null || p.v.avg_bpm != null || p.v.min_bpm != null || p.v.max_bpm != null,
      );
    }
    if (kind === "diet") {
      return filteredRows.some((r) => {
        const v = nutrition(r).values;
        return v.intake_kcal != null || r.daily_diet?.protein_g != null || r.daily_diet?.carbs_g != null;
      });
    }
    // activity
    return (filteredRows.some(d=>!!d.energy_view) ||
      points.some((p) => p.v.total_kcal != null || p.v.steps != null || p.v.active_kcal != null) ||
      [...mergedWorkouts.values()].some((w) => w.rows.length > 0)
    );
  }, [kind, points, filteredRows, mergedWorkouts]);

  return (
    <>
      <UnifiedDateBar
        filter={filter}
        minDate={minDate}
        maxDate={maxDate}
        onChange={onChangeFilter}
        ariaPrefix={kind}
      />

      {!hasAnyData ? (
        <div className="vv-card vv-empty-card">该周期暂无有效记录</div>
      ) : (
        <>
          {kind === "sleep" && (
            <SleepDetailBody
              isSingleDay={isSingleDay}
              scopeLabel={scopeLabel}
              rows={filteredRows}
              points={points}
              chartPoints={chartPoints}
            />
          )}
          {kind === "heart" && (
            <HeartDetailBody
              isSingleDay={isSingleDay}
              scopeLabel={scopeLabel}
              rows={filteredRows}
              points={points}
              chartPoints={chartPoints}
            />
          )}
          {kind === "diet" && (
            <DietDetailBody
              isSingleDay={isSingleDay}
              scopeLabel={scopeLabel}
              rows={filteredRows}
              points={points}
              timeline={timeline}
              chartPoints={chartPoints}
            />
          )}
          {kind === "activity" && (
            <ActivityDetailBody
              isSingleDay={isSingleDay}
              isAggregated={grain !== "day" || filter.period === "year" || filter.period === "all"}
              scopeLabel={scopeLabel}
              rows={filteredRows}
              points={points}
              chartPoints={chartPoints}
              mergedWorkouts={mergedWorkouts}
            />
          )}
        </>
      )}

      {kind === "diet" && ready && (
        <div className="vv-fab-wrap">
          <button
            type="button"
            className="vv-fab"
            aria-label="添加饮食记录"
            onClick={() => onOpenDietRecorder(isSingleDay ? start : undefined)}
          >
            <Plus />
          </button>
        </div>
      )}
    </>
  );
}

/* ---------------- Sleep Detail ---------------- */

function SleepDetailBody({
  isSingleDay,
  scopeLabel,
  rows,
  points,
  chartPoints,
}: {
  isSingleDay: boolean;
  scopeLabel: string;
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
  const awakeMin = average(points, "awake_minutes");
  const sleepBpm = average(points, "sleep_bpm");
  const sleepSpo2 = average(points, "sleep_spo2");

  const wakeTimes = rows.map((r) => r.daily_sleep?.wake_time).filter((s): s is string => Boolean(s));
  const wakeTimeDisplay = isSingleDay
    ? wakeTimes[0] ?? "—"
    : wakeTimes.length
      ? wakeTimes.at(-1)!
      : "—";

  const validSleepDays = points.filter((p) => p.v.total_minutes != null).length;
  const stageTotal = (deepMin ?? 0) + (lightMin ?? 0) + (remMin ?? 0);

  const sleepChartOption: EChartsOption = {
    grid: { ...grid, left: 42, right: 16, top: 44, bottom: 32 },
    legend: { top: 0 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) => (typeof v === "number" ? `${Math.round(v)} 分钟` : "—"),
    },
    xAxis: xAxis(chartPoints.map((p) => p.date)),
    yAxis: { ...yAxis, name: "分钟" },
    series: [
      {
        name: "深睡",
        type: "bar",
        stack: "sleep",
        barMaxWidth: 20,
        itemStyle: { color: SLEEP_COLOR },
        data: chartPoints.map((p) => p.v.deep_minutes ?? null),
      },
      {
        name: "浅睡",
        type: "bar",
        stack: "sleep",
        barMaxWidth: 20,
        itemStyle: { color: SKY_COLOR },
        data: chartPoints.map((p) => p.v.light_minutes ?? null),
      },
      {
        name: "快速眼动",
        type: "bar",
        stack: "sleep",
        barMaxWidth: 20,
        itemStyle: { color: HEART_COLOR },
        data: chartPoints.map((p) => p.v.rem_minutes ?? null),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-head">
          <span className="vv-sub">{scopeLabel}总睡眠</span>
          {!isSingleDay && <span className="vv-pill-tag">有效 {validSleepDays} 天</span>}
        </div>
        <div className="vv-num-hero">{formatDurationHm(totalMin)}</div>

        {stageTotal > 0 && (
          <>
            <div className="vv-stackbar" aria-label="睡眠分期构成">
              {deepMin != null && deepMin > 0 && (
                <span style={{ background: SLEEP_COLOR, flex: deepMin }} />
              )}
              {lightMin != null && lightMin > 0 && (
                <span style={{ background: SKY_COLOR, flex: lightMin }} />
              )}
              {remMin != null && remMin > 0 && (
                <span style={{ background: HEART_COLOR, flex: remMin }} />
              )}
            </div>
            <div className="vv-legend">
              <span>
                <i style={{ background: SLEEP_COLOR }} />
                深睡 {deepPct != null ? `${num(deepPct, 1)}%` : "—"}
              </span>
              <span>
                <i style={{ background: SKY_COLOR }} />
                浅睡 {lightPct != null ? `${num(lightPct, 1)}%` : "—"}
              </span>
              <span>
                <i style={{ background: HEART_COLOR }} />
                REM {remPct != null ? `${num(remPct, 1)}%` : "—"}
              </span>
            </div>
          </>
        )}

        <div className="vv-rows">
          <div className="vv-row">
            <span>夜间睡眠</span>
            <strong>{formatDurationHm(nightMin)}</strong>
          </div>
          <div className="vv-row">
            <span>午睡</span>
            <strong>{napMin != null ? `${Math.round(napMin)} 分钟` : "—"}</strong>
          </div>
          <div className="vv-row">
            <span>深睡时长 / 占比</span>
            <strong>
              {formatDurationHm(deepMin)}
              {deepPct != null ? ` (${num(deepPct, 1)}%)` : ""}
            </strong>
          </div>
          <div className="vv-row">
            <span>浅睡时长 / 占比</span>
            <strong>
              {formatDurationHm(lightMin)}
              {lightPct != null ? ` (${num(lightPct, 1)}%)` : ""}
            </strong>
          </div>
          <div className="vv-row">
            <span>快速眼动 / 占比</span>
            <strong>
              {formatDurationHm(remMin)}
              {remPct != null ? ` (${num(remPct, 1)}%)` : ""}
            </strong>
          </div>
          <div className="vv-row">
            <span>睡眠效率</span>
            <strong>{effPct != null ? `${num(effPct, 1)}%` : "—"}</strong>
          </div>
          <div className="vv-row">
            <span>清醒次数 / 时长</span>
            <strong>
              {awakeCount != null ? `${num(awakeCount, isSingleDay ? 0 : 1)} 次` : "—"}
              {" · "}
              {awakeMin != null ? `${Math.round(awakeMin)} 分钟` : "—"}
            </strong>
          </div>
          <div className="vv-row">
            <span>{isSingleDay ? "醒来时间" : "最近醒来时间"}</span>
            <strong>{wakeTimeDisplay}</strong>
          </div>
          <div className="vv-row">
            <span>睡眠心率 / 血氧</span>
            <strong>
              {sleepBpm != null ? `${num(sleepBpm, 1)} bpm` : "—"} /{" "}
              {sleepSpo2 != null ? `${num(sleepSpo2, 1)}%` : "—"}
            </strong>
          </div>
        </div>
      </section>

      {!isSingleDay && chartPoints.length > 1 && (
        <section className="vv-card">
          <div className="vv-card-title" style={{ marginBottom: 8 }}>
            <h3>睡眠分期趋势</h3>
          </div>
          <EChartBox height={220} label="睡眠分期趋势" option={sleepChartOption} />
        </section>
      )}
    </>
  );
}

/* ---------------- Heart Rate Detail ---------------- */

function HeartDetailBody({
  isSingleDay,
  scopeLabel,
  rows,
  points,
  chartPoints,
}: {
  isSingleDay: boolean;
  scopeLabel: string;
  rows: Daily[];
  points: Point[];
  chartPoints: Point[];
}) {
  const resting = average(points, "resting_bpm");
  const avgBpm = average(points, "avg_bpm");
  const minValues = points.map((p) => p.v.min_bpm).filter((v): v is number => v != null);
  const maxValues = points.map((p) => p.v.max_bpm).filter((v): v is number => v != null);
  const minBpm = isSingleDay
    ? minValues[0] ?? null
    : minValues.length
      ? Math.min(...minValues)
      : null;
  const maxBpm = isSingleDay
    ? maxValues[0] ?? null
    : maxValues.length
      ? Math.max(...maxValues)
      : null;

  const partialHrDays = rows.filter(
    (d) =>
      d.hc_meta?.hrCoverageGrade === "sparse_observed" ||
      d.hc_meta?.hrCoverageGrade === "partial_window",
  ).length;

  const hrOption: EChartsOption = {
    grid: { ...grid, left: 42, right: 16, top: 44, bottom: 32 },
    legend: { top: 0 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) => (typeof v === "number" ? `${Math.round(v)} bpm` : "—"),
    },
    xAxis: xAxis(chartPoints.map((p) => p.date)),
    yAxis: { ...yAxis, name: "bpm", scale: true },
    series: [
      {
        name: "静息心率",
        type: "line",
        smooth: 0.25,
        showSymbol: chartPoints.length <= 14,
        itemStyle: { color: HEART_COLOR },
        lineStyle: { width: 2.3 },
        data: chartPoints.map((p) => p.v.resting_bpm ?? null),
      },
      {
        name: "平均心率",
        type: "line",
        smooth: 0.25,
        showSymbol: false,
        itemStyle: { color: SKY_COLOR },
        lineStyle: { width: 2 },
        data: chartPoints.map((p) => p.v.avg_bpm ?? null),
      },
      {
        name: "最高心率",
        type: "line",
        showSymbol: false,
        itemStyle: { color: ACTIVITY_COLOR },
        lineStyle: { width: 1.5, type: "dashed" },
        data: chartPoints.map((p) => p.v.max_bpm ?? null),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-head">
          <span className="vv-sub">{scopeLabel}静息心率</span>
          {!isSingleDay && (
            <span className="vv-pill-tag">
              有效 {points.filter((p) => p.v.resting_bpm != null).length} 天
            </span>
          )}
        </div>
        <div className="vv-num-hero">
          {resting != null ? num(resting, isSingleDay ? 0 : 1) : "—"}{" "}
          {resting != null && <small>bpm</small>}
        </div>
        {isSingleDay && resting == null && rows[0]?.hc_meta && <p className="vv-sub">{restingNotice(rows[0].hc_meta)}</p>}

        <div className="vv-rows">
          <div className="vv-row">
            <span>{scopeLabel}静息心率</span>
            <strong>{resting != null ? `${num(resting, isSingleDay ? 0 : 1)} bpm` : "—"}</strong>
          </div>
          <div className="vv-row">
            <span>{scopeLabel}平均心率</span>
            <strong>{avgBpm != null ? `${num(avgBpm, isSingleDay ? 0 : 1)} bpm` : "—"}</strong>
          </div>
          <div className="vv-row">
            <span>{isSingleDay ? "最低心率" : "区间最低心率"}</span>
            <strong>{minBpm != null ? `${num(minBpm, 0)} bpm` : "—"}</strong>
          </div>
          <div className="vv-row">
            <span>{isSingleDay ? "最高心率" : "区间最高心率"}</span>
            <strong>{maxBpm != null ? `${num(maxBpm, 0)} bpm` : "—"}</strong>
          </div>
        </div>

        {partialHrDays > 0 && (
          <p className="vv-sub" style={{ marginTop: 10 }}>
            含 {partialHrDays} 天稀疏或部分窗口心率观测，不混入完整日实测均值。
          </p>
        )}
      </section>

      {!isSingleDay && chartPoints.length > 1 && (
        <section className="vv-card">
          <div className="vv-card-title" style={{ marginBottom: 8 }}>
            <h3>心率趋势</h3>
          </div>
          <EChartBox height={220} label="心率趋势" option={hrOption} />
        </section>
      )}
    </>
  );
}

/* ---------------- Diet Detail ---------------- */

function DietDetailBody({
  isSingleDay,
  scopeLabel,
  rows,
  points,
  timeline,
  chartPoints,
}: {
  isSingleDay: boolean;
  scopeLabel: string;
  rows: Daily[];
  points: Point[];
  timeline: Point[];
  chartPoints: Point[];
}) {
  const energy = useEnergy(isSingleDay ? rows[0] : undefined);
  const nutList = rows.map(row => ({row, nut:nutrition(row,energy?.now)}));

  // Intake stats (valid days only)
  const intakeVals = nutList.map((x) => x.nut.values.intake_kcal);
  const intakeAvg = meanValid(intakeVals);
  const intakeTotal = sumValid(intakeVals);

  // Paired days where BOTH intake_kcal AND total_kcal are valid
  const paired = nutList.filter(
    (x) => x.nut.values.intake_kcal != null && x.nut.values.total_kcal != null,
  );
  const pairedIntakeAvg = meanValid(paired.map((x) => x.nut.values.intake_kcal));
  const pairedTotalAvg = meanValid(paired.map((x) => x.nut.values.total_kcal));
  const balanceAvg = meanValid(
    paired.map((x) => x.nut.values.balance_kcal),
  );
  const balanceSum = sumValid(
    paired.map((x) => x.nut.values.balance_kcal),
  );

  const hasEstimatedEnergy = paired.some(
    (x) =>
      x.row.field_meta?.total_kcal?.estimated ||
      x.row.hc_meta?.energyStatus === "estimated",
  );
  const hasProvisionalEnergy = paired.some(
    (x) => x.row.field_meta?.total_kcal?.quality === "partial",
  );

  const proteinAvg = average(points, "protein_g");
  const carbsAvg = average(points, "carbs_g");
  const fatAvg = average(points, "fat_g");
  const macroSum = (proteinAvg ?? 0) + (carbsAvg ?? 0) + (fatAvg ?? 0);

  const singleNut = isSingleDay ? nutList[0]?.nut.values ?? null : null;

  const balanceStateText =
    balanceAvg == null
      ? "数据不完整"
      : Math.round(balanceAvg) < 0
        ? "热量赤字"
        : Math.round(balanceAvg) > 0
          ? "热量盈余"
          : "收支平衡";

  const intakeVsTotalOption: EChartsOption = {
    grid: { ...grid, left: 46, right: 16, top: 44, bottom: 32 },
    legend: { top: 0 },
    tooltip: {
      trigger: "axis",
      valueFormatter: (v) => (typeof v === "number" ? `${Math.round(v)} kcal` : "—"),
    },
    xAxis: xAxis(chartPoints.map((p) => p.date)),
    yAxis: { ...yAxis, name: "kcal" },
    series: [
      {
        name: "摄入",
        type: "line",
        smooth: 0.25,
        showSymbol: chartPoints.length <= 14,
        itemStyle: { color: DIET_COLOR },
        lineStyle: { width: 2.3 },
        data: chartPoints.map((p) => p.v.intake_kcal ?? null),
      },
      {
        name: "全天消耗",
        type: "line",
        smooth: 0.25,
        showSymbol: false,
        itemStyle: { color: SKY_COLOR },
        lineStyle: { width: 2.3 },
        data: chartPoints.map((p) => p.v.total_kcal ?? null),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-head">
          <span className="vv-sub">{scopeLabel}摄入热量</span>
          {!isSingleDay && intakeTotal != null && (
            <span className="vv-pill-tag">累计 {num(intakeTotal, 0)} kcal</span>
          )}
        </div>
        <div className="vv-num-hero">
          {intakeAvg != null ? num(intakeAvg, 0) : "—"}{" "}
          {intakeAvg != null && <small>kcal</small>}
        </div>

        <div className="vv-macro-grid">
          {[
            ["蛋白质", proteinAvg, DIET_COLOR],
            ["碳水", carbsAvg, ACTIVITY_COLOR],
            ["脂肪", fatAvg, HEART_COLOR],
          ].map(([label, val, color]) => {
            const pct =
              typeof val === "number" && macroSum > 0
                ? Math.min(100, Math.max(6, (val / macroSum) * 100))
                : 0;
            return (
              <div key={label as string} className="vv-macro-cell">
                <div className="vv-sub">{label as string}</div>
                <strong>
                  {typeof val === "number" ? num(val, 1) : "—"}
                  {typeof val === "number" && <small> g</small>}
                </strong>
                <div className="vv-meter">
                  <i style={{ background: color as string, width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div
          className={`vv-balance-box ${
            balanceAvg == null ? "is-empty" : balanceAvg > 0 ? "is-surplus" : ""
          }`}
        >
          <div className="vv-card-head">
            <div>
              <div className="vv-sub">{isSingleDay ? "热量盈亏" : "日均热量盈亏"}</div>
              <div className="vv-num-big" style={{ marginTop: 4 }}>
                {balanceAvg != null ? formatSignedInt(balanceAvg) : "—"}
                {balanceAvg != null && <small> kcal</small>}
              </div>
            </div>
            <span className="vv-pill-tag">{balanceStateText}</span>
          </div>

          <p className="vv-sub" style={{ marginTop: 6 }}>
            {balanceAvg != null
              ? `摄入 ${num(pairedIntakeAvg, 0)} − ${energy?.state==="live"?"累计":""}消耗 ${num(pairedTotalAvg, 0)} kcal` +
                (!isSingleDay ? ` · 共 ${paired.length} 天双项有效（累计 ${formatSignedInt(balanceSum)} kcal）` : "") +
                (hasProvisionalEnergy ? " · 含未闭日暂定" : "") +
                (hasEstimatedEnergy ? " · 含模型估算" : "")
              : "摄入或消耗数据不完整。"}
          </p>
        </div>
      </section>

      {isSingleDay && singleNut && (
        <section className="vv-card">
          <div className="vv-card-title" style={{ marginBottom: 4 }}>
            <h3>餐次分布</h3>
          </div>
          <div className="vv-rows">
            {[
              ["早餐", singleNut.breakfast_kcal],
              ["午餐", singleNut.lunch_kcal],
              ["晚餐", singleNut.dinner_kcal],
              ["加餐", singleNut.snack_kcal],
            ].map(([name, val]) => (
              <div key={name as string} className="vv-row">
                <span>{name as string}</span>
                <strong>{typeof val === "number" ? `${num(val, 0)} kcal` : "—"}</strong>
              </div>
            ))}
          </div>
        </section>
      )}

      {!isSingleDay && chartPoints.length > 1 && (
        <section className="vv-card">
          <div className="vv-card-title" style={{ marginBottom: 8 }}>
            <h3>摄入与全天消耗</h3>
          </div>
          <EChartBox height={220} label="摄入与全天消耗趋势" option={intakeVsTotalOption} />
        </section>
      )}

      {!isSingleDay && timeline.length > 1 && (
        <section className="vv-card">
          <MacroTrend days={timeline} />
        </section>
      )}
    </>
  );
}

/* ---------------- Activity Detail ---------------- */

function ActivityDetailBody({
  isSingleDay,
  isAggregated,
  scopeLabel,
  rows,
  points,
  chartPoints,
  mergedWorkouts,
}: {
  isSingleDay: boolean;
  isAggregated: boolean;
  scopeLabel: string;
  rows: Daily[];
  points: Point[];
  chartPoints: Point[];
  mergedWorkouts: ReturnType<typeof workoutDays>;
}) {
  const energy=useEnergy(isSingleDay?rows[0]:undefined);
  const totalKcalAvg = energy?.accruing?energy.total:average(points, "total_kcal");
  const totalKcalSum = sumValid(points.map((p) => p.v.total_kcal));
  const activeKcalAvg = energy?.accruing?energy.active:average(points, "active_kcal");
  const stepsAvg = average(points, "steps");
  const stepsSum = sumValid(points.map((p) => p.v.steps));

  const workoutMinTotal = useMemo(() => {
    let sum = 0;
    let has = false;
    for (const d of mergedWorkouts.values()) {
      for (const m of d.minutes.values()) {
        sum += m;
        has = true;
      }
    }
    return has ? sum : null;
  }, [mergedWorkouts]);

  const estDays = rows.filter(
    (d) => d.field_meta?.total_kcal?.estimated || d.hc_meta?.energyStatus === "estimated",
  ).length;
  const rejectedDays = rows.filter(
    (d) => d.hc_meta?.hasHcData && flatten(d).v.total_kcal == null,
  ).length;

  const RESTING_REF = energy?.accruing?energy.resting:1600;
  const activeFlex = activeKcalAvg != null && activeKcalAvg > 0 ? activeKcalAvg : 0;

  const fmtChartVal = (v: unknown, unit: string, digits: number) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return "—";
    const factor = digits === 0 ? 1 : 10;
    const rounded = Math.round(v * factor) / factor;
    const clean = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
    const text = clean.toLocaleString("zh-CN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    return `${text} ${unit}`;
  };

  const stepsChartOption: EChartsOption = {
    grid: { ...grid, left: 46, right: 44, top: 44, bottom: 32 },
    legend: { top: 0 },
    tooltip: { trigger: "axis" },
    xAxis: xAxis(chartPoints.map((p) => p.date)),
    yAxis: [
      { ...yAxis, name: "步" },
      { ...yAxis, name: "kcal", splitLine: { show: false } },
    ],
    series: [
      {
        name: "步数",
        type: "bar",
        barMaxWidth: 20,
        itemStyle: { color: ACTIVITY_COLOR, borderRadius: [4, 4, 0, 0] },
        tooltip: { valueFormatter: (v) => fmtChartVal(v, "步", isAggregated ? 1 : 0) },
        data: chartPoints.map((p) => p.v.steps ?? null),
      },
      {
        name: "活动消耗",
        type: "line",
        yAxisIndex: 1,
        smooth: 0.25,
        showSymbol: false,
        tooltip: { valueFormatter: (v) => fmtChartVal(v, "kcal", 1) },
        itemStyle: { color: DIET_COLOR },
        data: chartPoints.map((p) => p.v.active_kcal ?? null),
      },
    ],
  };

  return (
    <>
      <section className="vv-card">
        <div className="vv-card-head">
          <span className="vv-sub">{energy?.state==="pending"?"暂估总消耗":energy?.accruing?"截至当前累计总消耗":scopeLabel+"全天消耗"}</span>
          {estDays > 0 && <span className="vv-pill-tag is-est">含模型估算 {estDays} 日</span>}
        </div>
        <div className="vv-num-hero">
          {totalKcalAvg != null ? num(totalKcalAvg, 0) : "—"}{" "}
          {totalKcalAvg != null && <small>kcal</small>}
        </div>

        {energy && (energy.state==="pending" || energy.state==="conflict" || totalKcalAvg==null || /待核|部分数据/.test(energy.scope??"")) &&
          <p className="vv-energy">{energy.state==="pending" ? "待闭日校准" : energy.state==="conflict" ? "数据冲突，待核对" : totalKcalAvg==null ? "暂无有效消耗数据" : "部分活动待核对"}</p>}
        {totalKcalAvg != null && (
          <>
            <div className="vv-stackbar" aria-label="静息参考与活动消耗构成">
              <span style={{ background: "var(--vv-line)", flex: RESTING_REF }} />
              {activeFlex > 0 && <span style={{ background: ACTIVITY_COLOR, flex: activeFlex }} />}
            </div>
            <div className="vv-legend">
              <span>
                <i style={{ background: "var(--vv-line)" }} />
                {energy?.accruing?"累计静息":"固定静息参考"} {num(RESTING_REF,0)} kcal
              </span>
              <span>
                <i style={{ background: ACTIVITY_COLOR }} />
                活动消耗 {activeKcalAvg != null ? `${num(activeKcalAvg, 0)} kcal` : "—"}
              </span>
            </div>
          </>
        )}

        <div className="vv-rows">
          <div className="vv-row">
            <span>{scopeLabel}步数</span>
            <strong>{stepsAvg != null ? `${num(stepsAvg, 0)} 步` : "—"}</strong>
          </div>
          {!isSingleDay && stepsSum != null && (
            <div className="vv-row">
              <span>累计步数</span>
              <strong>{num(stepsSum, 0)} 步</strong>
            </div>
          )}
          <div className="vv-row">
            <span>{scopeLabel}活动消耗</span>
            <strong>{activeKcalAvg != null ? `${num(activeKcalAvg, 0)} kcal` : "—"}</strong>
          </div>
          {!isSingleDay && totalKcalSum != null && (
            <div className="vv-row">
              <span>累计全天消耗</span>
              <strong>{num(totalKcalSum, 0)} kcal</strong>
            </div>
          )}
          <div className="vv-row">
            <span>{energy?.accruing?"线性静息暂估（1,600 / 日）":"固定静息参考"}</span>
            <strong>{num(RESTING_REF,0)} kcal</strong>
          </div>
          <div className="vv-row">
            <span>{isSingleDay ? "运动时长" : "累计运动时长"}</span>
            <strong>{workoutMinTotal != null ? `${num(workoutMinTotal, 0)} 分钟` : "—"}</strong>
          </div>
        </div>

        {rejectedDays > 0 && !energy && (
          <p className="vv-sub" style={{ marginTop: 10 }}>
            {isSingleDay && rows[0]?.hc_meta ? energyNotice(rows[0].hc_meta, beijingToday()) : `另有 ${rejectedDays} 天全天消耗暂缺，未补零计入平均值。`}
          </p>
        )}
      </section>

      {!isSingleDay && chartPoints.length > 1 && (
        <section className="vv-card">
          <div className="vv-card-title" style={{ marginBottom: 8 }}>
            <h3>步数与活动消耗</h3>
          </div>
          <EChartBox height={220} label="步数与活动消耗趋势" option={stepsChartOption} />
        </section>
      )}
    </>
  );
}
