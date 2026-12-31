import { memo, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { type Point } from "../utils/analytics";
import {
  computeWorkoutBreakdown,
  formatWorkoutRatioBarTooltip,
  workoutShareSubtitle,
  type WorkoutDay,
  type WorkoutMetric,
} from "../utils/workouts";
import DashboardSelect from "./DashboardSelect";
import { EChartBox, colors, grid, xAxis, yAxis } from "./EChartBox";
import MetricDonut from "./MetricDonut";

export { formatWorkoutRatioBarTooltip, workoutShareSubtitle };

const macroKeys = ["carbs_g", "protein_g", "fat_g"] as const;
const macroNames = ["碳水", "蛋白质", "脂肪"];
const kcalPerGram = [4, 4, 9];

export const MacroShare = memo(function MacroShare({ days }: { days: Point[] }) {
  const [energy, setEnergy] = useState(false);
  const title = energy ? "三大营养素日均供能比" : "三大营养素日均含量比";
  const data = useMemo(() => {
    const complete = days.filter((p) => macroKeys.every((key) => p.v[key] != null));
    return complete.length
      ? macroKeys.map((key, index) => ({
          name: macroNames[index],
          value:
            (complete.reduce((sum, p) => sum + p.v[key]!, 0) / complete.length) *
            (energy ? kcalPerGram[index] : 1),
        }))
      : [];
  }, [days, energy]);
  return (
    <div className="pie vv-donut-card">
      <h3 className="vv-donut-subtitle">{title}</h3>
      <div className="vv-donut-controls">
        <DashboardSelect
          aria-label="营养素占比指标"
          value={energy ? "energy" : "grams"}
          onValue={(event) => setEnergy(event === "energy")}
        >
          <option value="grams">日均含量 (g)</option>
          <option value="energy">日均供能 (kcal)</option>
        </DashboardSelect>
      </div>
      <MetricDonut title={title} unit={energy ? "kcal" : "g"} data={data} />
    </div>
  );
});

export const WorkoutShare = memo(function WorkoutShare({ daily }: { daily: Map<string, WorkoutDay> }) {
  const [metric, setMetric] = useState<WorkoutMetric>("minutes");
  const [average, setAverage] = useState(true);
  const title = workoutShareSubtitle(metric, average, "构成");

  const data = useMemo(
    () =>
      computeWorkoutBreakdown(daily, metric, average).map((item) => ({
        name: item.name,
        value: item.value,
        itemStyle: { color: colors[item.colorIndex % colors.length] },
      })),
    [daily, metric, average],
  );

  return (
    <div className="pie vv-donut-card">
      <h3 className="vv-donut-subtitle">{title}</h3>
      <div className="workout-share-controls vv-donut-controls">
        <DashboardSelect
          aria-label="运动构成指标"
          value={metric}
          onValue={(event) => setMetric(event === "minutes" ? "minutes" : "energy")}
        >
          <option value="minutes">时长 (分钟)</option>
          <option value="energy">消耗热量 (kcal)</option>
        </DashboardSelect>
        <DashboardSelect
          aria-label="运动构成计算方式"
          value={average ? "average" : "total"}
          onValue={(event) => setAverage(event === "average")}
        >
          <option value="average">按次平均</option>
          <option value="total">区间总量</option>
        </DashboardSelect>
      </div>
      <MetricDonut title={title} unit={metric === "minutes" ? "分钟" : "kcal"} data={data} />
    </div>
  );
});

export const WorkoutRatioBar = memo(function WorkoutRatioBar({ daily }: { daily: Map<string, WorkoutDay> }) {
  const [metric, setMetric] = useState<WorkoutMetric>("minutes");
  const [average, setAverage] = useState(true);
  const subtitle = workoutShareSubtitle(metric, average, "占比");
  const unit = metric === "minutes" ? "分钟" : "kcal";

  const breakdown = useMemo(
    () => computeWorkoutBreakdown(daily, metric, average),
    [daily, metric, average],
  );

  const option = useMemo<EChartsOption>(() => {
    const maxPct = breakdown.reduce((m, it) => Math.max(m, it.sharePct), 0);
    const yMax = Math.min(100, Math.max(20, Math.ceil((maxPct + 8) / 10) * 10));
    return {
      grid: { ...grid, left: 44, right: 16, top: 28, bottom: 30 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter(params) {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0];
          const idx = typeof first?.dataIndex === "number" ? first.dataIndex : -1;
          const item = breakdown[idx];
          if (!item) return "";
          return formatWorkoutRatioBarTooltip(item, unit);
        },
      },
      xAxis: {
        ...xAxis(breakdown.map((b) => b.name)),
        axisLabel: { fontSize: 12, interval: 0 },
      },
      yAxis: {
        ...yAxis,
        name: "%",
        min: 0,
        max: yMax,
        axisLabel: { fontSize: 11, formatter: "{value}%" },
      },
      series: [
        {
          name: subtitle,
          type: "bar",
          barMaxWidth: 38,
          itemStyle: { borderRadius: [6, 6, 0, 0] },
          data: breakdown.map((item) => ({
            value: item.sharePct,
            itemStyle: { color: colors[item.colorIndex % colors.length] },
          })),
        },
      ],
    };
  }, [breakdown, subtitle, unit]);

  return (
    <div className="pie vv-donut-card">
      <h3 className="vv-donut-subtitle">{subtitle}</h3>
      <div className="workout-share-controls vv-donut-controls">
        <DashboardSelect
          aria-label="运动占比指标"
          value={metric}
          onValue={(event) => setMetric(event === "minutes" ? "minutes" : "energy")}
        >
          <option value="minutes">时长 (分钟)</option>
          <option value="energy">消耗热量 (kcal)</option>
        </DashboardSelect>
        <DashboardSelect
          aria-label="运动占比计算方式"
          value={average ? "average" : "total"}
          onValue={(event) => setAverage(event === "average")}
        >
          <option value="average">按次平均</option>
          <option value="total">区间总量</option>
        </DashboardSelect>
      </div>
      {breakdown.length === 0 ? (
        <p className="vv-sub" style={{ textAlign: "center", padding: "18px 0 8px", margin: 0 }}>
          暂无可用于计算占比的运动记录
        </p>
      ) : (
        <EChartBox height={210} label={subtitle} option={option} />
      )}
    </div>
  );
});
