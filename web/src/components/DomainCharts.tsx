import { Moon, HeartPulse, Footprints, Utensils, Plus } from "lucide-react";

import type { EChartsOption, SeriesOption } from "echarts";
import type { Daily } from "../types/health";
import { num, type Point } from "../utils/analytics";
import { EChartBox, colors, grid, xAxis, yAxis } from "./EChartBox";
import WorkoutHistory from "./WorkoutHistory";
import MacroTrend from "./MacroTrend";
import { MacroShare, WorkoutShare } from "./DomainShares";
import type { WorkoutDay } from "../utils/workouts";
export const domains = {
  sleep: ["睡眠结构", Moon],
  heart: ["心率区间", HeartPulse],
  sport: ["运动消耗与明细", Footprints],
  diet: ["饮食与营养平衡", Utensils],
} as const;
export type Domain = keyof typeof domains;
export default function DomainCharts({
  kind,
  points,
  days,
  rows,
  workouts,
  onOpenDietRecorder,
}: {
  kind: Domain;
  points: Point[];
  days: Point[];
  rows: Daily[];
  workouts: Map<string, WorkoutDay>;
  onOpenDietRecorder?: (date?: string) => void;
}) {
  const [title, Icon] = domains[kind],
    data = (k: string) => points.map((p) => p.v[k] ?? null);
  const series = (
    k: string,
    name: string,
    type: "line" | "bar",
    extra: object = {},
  ): SeriesOption =>
    ({
      type,
      name,
      data: data(k),
      showSymbol: type === "line",
      barMaxWidth: 22,
      ...extra,
    }) as SeriesOption;
  const lines: SeriesOption[] =
    kind === "sleep"
      ? [
          ...[
            "deep_pct",
            "light_pct",
            "rem_pct",
            "awake_count",
          ].map((k, i) =>
            series(k, ["深睡", "浅睡", "快速眼动", "清醒"][i], "bar", {
              stack: i < 3 ? "sleep" : undefined,
              yAxisIndex: i === 3 ? 1 : 0,
              tooltip: { valueFormatter: (value: unknown) => value == null ? "—" : i === 3 ? String(value) + "次" : Number(value).toFixed(1) + " %" },
            }),
          ),
        ]
      : kind === "heart"
        ? [
            series("min_bpm", "", "bar", {
              stack: "hr",
              itemStyle: { color: "transparent" },
              tooltip: { show: false },
              silent: true,
            }),
            {
              type: "bar",
              name: "心率跨度",
              stack: "hr",
              barMaxWidth: 22,
              itemStyle: { color: "#9576c1" },
              data: points.map((p) =>
                p.v.max_bpm != null && p.v.min_bpm != null
                  ? p.v.max_bpm - p.v.min_bpm
                  : null,
              ),
            },
            series("resting_bpm", "静息心率", "line"),
            series("max_bpm", "最高心率", "line", {
              lineStyle: { type: "dashed" },
            }),
          ]
        : kind === "sport"
          ? [
              series("steps", "步数", "bar"),
              series("active_kcal", "活动热量", "line", { yAxisIndex: 1 }),
            ]
          : [
              series("intake_kcal", "饮食摄入", "line", {
                tooltip: {
                  valueFormatter: (v: unknown) =>
                    typeof v === "number" && Number.isFinite(v)
                      ? `${(Math.round(v * 10) / 10).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} kcal`
                      : "—",
                },
              }),
              series("total_kcal", "全天消耗", "line", {
                tooltip: {
                  valueFormatter: (v: unknown) =>
                    typeof v === "number" && Number.isFinite(v)
                      ? `${(Math.round(v * 10) / 10).toLocaleString("zh-CN", { maximumFractionDigits: 1 })} kcal`
                      : "—",
                },
              }),
              {
                type: "bar",
                name: "净热量盈亏",
                tooltip: {
                  valueFormatter: (v: unknown) => {
                    if (typeof v !== "number" || !Number.isFinite(v)) return "—";
                    const r = Math.round(v * 10) / 10;
                    const clean = Object.is(r, -0) || r === 0 ? 0 : r;
                    return `${clean > 0 ? "+" : ""}${clean.toLocaleString("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kcal`;
                  },
                },
                data: points.map((p) =>
                  p.v.deficit == null
                    ? null
                    : {
                        value: (() => {
                          const r = Math.round(-p.v.deficit * 10) / 10;
                          return Object.is(r, -0) || r === 0 ? 0 : r;
                        })(),
                        itemStyle: {
                          color: p.v.deficit > 0 ? colors[0] : colors[3],
                        },
                      },
                ),
              },
            ];
  const option: EChartsOption = {
    grid: { ...grid, top: 55 },
    tooltip: { trigger: "axis" },
    legend: { top: 1 },
    xAxis: xAxis(points.map((p) => p.date)),
    yAxis: [
      {
        ...yAxis,
        ...(kind === "sleep" ? { max: 100 } : {}),
        name: { sleep: "%", heart: "bpm", sport: "步", diet: "kcal" }[kind],
      },
      ...(kind === "sport"
        ? [
            {
              ...yAxis,
              name: "kcal",
              splitLine: { show: false },
            },
          ]
        : []),
      ...(kind === "sleep" ? [{...yAxis, name:"次", position:"right" as const, minInterval:1, splitLine:{show:false}}] : []),
    ],
    series: lines,
  };
  return (
    <section id={kind} className="panel">
      <header>
        <div className="heading">
          <i>
            <Icon />
          </i>
          <h2>{title}</h2>
        </div>
        {kind === "diet" && onOpenDietRecorder && (
          <button
            type="button"
            className="primary diet-entry-trigger"
            onClick={() => onOpenDietRecorder()}
          >
            <Plus />
            记录饮食
          </button>
        )}
      </header>
      <div className={["sport", "diet"].includes(kind) ? "pie-row" : ""}>
        <EChartBox option={option} label={title} />
        {kind === "sport" && <WorkoutShare daily={workouts} />}
        {kind === "diet" && <MacroShare days={days} />}
      </div>
      {kind === "sleep" &&
        rows.some((row) => row.daily_sleep?.awake_count != null) && (
          <p>
            最近记录清醒次数{" "}
            {num(
              rows.filter((row) => row.daily_sleep?.awake_count != null).at(-1)
                ?.daily_sleep?.awake_count,
              0,
            )}{" "}
            次
          </p>
        )}
      {kind === "sport" && <WorkoutHistory days={days} daily={workouts} />}
      {kind === "diet" && <MacroTrend days={days} />}

      {kind === "diet" && rows.some((d) => d.diet_meta?.hasVvm) && (
        <div className="diet-panel-vvm-note">
          <span>
            已接入 应用内 饮食记录（当前区间 {rows.filter((d) => (d.diet_meta ? d.diet_meta.activeSource === "vvm" : d.daily_diet?.source === "vvm")).length} 天以 应用内 为准，
            {rows.filter((d) => d.diet_meta?.hasVvm && d.diet_meta.hasLegacy && d.diet_meta.activeSource !== "vvm").length} 天保留华为官方来源未自动覆盖）
          </span>
        </div>
      )}
      {kind === "diet" && <small>摄入与消耗优先采用日表（应用内/ADB/历史按日级来源择一，绝不相加），缺项读取历史汇总，盈亏统一为摄入减消耗。缺失总消耗时留空。</small>}
      {rows.some((d) => d.hc_meta?.hasHcData) && (() => {
        const hcDays = rows.filter((d) => d.hc_meta?.hasHcData);
        const estDays = hcDays.filter((d) => d.hc_meta?.energyStatus === "estimated").length;
        const rejectedDays = hcDays.filter((d) => d.hc_meta && d.hc_meta.energyStatus !== "estimated").length;
        const partialHrDays = hcDays.filter((d) => d.hc_meta?.hrCoverageGrade === "sparse_observed" || d.hc_meta?.hrCoverageGrade === "partial_window").length;
        const latestRec = hcDays.map((d) => d.hc_meta?.lastReceivedAt ?? "").sort().at(-1);
        return (
          <div className="hc-domain-note">
            <span>
              HC 观测已接入 {hcDays.length} 天（最近接收 {latestRec ? latestRec.slice(0, 16).replace("T", " ") : "—"}）
              {kind === "heart" && partialHrDays > 0 ? ` · 含 ${partialHrDays} 天稀疏/部分心率观测（不混入完整日实测均值）` : ""}
              {(kind === "sport" || kind === "diet") ? ` · 能耗模型已估算 ${estDays} 天 / 拒估或待核 ${rejectedDays} 天（未授权不替换正式能耗）` : ""}
            </span>
          </div>
        );
      })()}
    </section>
  );
}

