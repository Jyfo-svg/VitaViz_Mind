import { memo, useMemo, useState } from "react";
import { Radar } from "lucide-react";
import { day } from "../types/health";
import {
  metricKeys,
  metrics,
  num,
  compare,
  average,
  balanceScore,
  type Point,
} from "../utils/analytics";
import type { PeriodFilter } from "../utils/beijingDate";
import { computeDualPeriodWindow } from "../utils/periodComparison";
import { EChartBox, colors } from "./EChartBox";
import PeriodSlider from "./PeriodSlider";

interface PeriodComparisonPanelProps {
  points: Point[];
  filter?: PeriodFilter;
  minDate?: string;
  maxDate?: string;
}

const PeriodComparisonPanel = memo(function PeriodComparisonPanel({
  points,
  filter,
  minDate,
  maxDate,
}: PeriodComparisonPanelProps) {
  const resolvedMin = minDate || points[0]?.date || day();
  const resolvedMax = maxDate || points.at(-1)?.date || day();
  const effectiveFilter: PeriodFilter = filter ?? { period: "week", anchor: resolvedMax };

  const defaultWin = useMemo(
    () => computeDualPeriodWindow(effectiveFilter, resolvedMin, resolvedMax),
    [effectiveFilter, resolvedMin, resolvedMax],
  );

  // Manual slider adjustments are scoped to the active main-date window key so:
  // 1) changing top main granularity/date/arrows immediately updates both sliders & track;
  // 2) silent background data refreshes (same windowKey) NEVER reset user-dragged ranges!
  const windowKey = `${effectiveFilter.period === "day" ? "week" : effectiveFilter.period}:${effectiveFilter.anchor}:${defaultWin.trackFirst}:${defaultWin.trackLast}`;
  const [manualOverride, setManualOverride] = useState<{
    key: string;
    dates: [string, string, string, string];
  } | null>(null);

  const dates: [string, string, string, string] =
    manualOverride && manualOverride.key === windowKey
      ? manualOverride.dates
      : [defaultWin.aStart, defaultWin.aEnd, defaultWin.bStart, defaultWin.bEnd];

  const [a, b] = useMemo(
    () => [
      points.filter((p) => p.date >= dates[0] && p.date <= dates[1]),
      points.filter((p) => p.date >= dates[2] && p.date <= dates[3]),
    ],
    [points, dates],
  );

  const dims = ["深睡充足度", "睡眠效率", "蛋白质达标度", "热量达标度", "静息心肺度", "运动消耗度"];
  const radar = (p: Point[]) =>
    ["deep_pct", "efficiency_pct", "protein_g", "balance_kcal", "resting_bpm", "workout_kcal"].map(
      (k, i) => {
        const n = average(p, k);
        if (n === null) return null;
        if (k === "balance_kcal") return balanceScore(n);
        const score =
          i === 4 ? (n > 0 ? (46 / n) * 100 : 0) : (n / [25, 95, 130, 100, 1, 400][i]) * 100;
        return Math.round(Math.min(100, Math.max(0, score)));
      },
    );

  const series = [a, b].flatMap((p, i) => {
    const value = radar(p);
    return value.every((v) => v !== null)
      ? [
          {
            name: "周期 " + (i ? "B" : "A"),
            value: value as number[],
            areaStyle: { opacity: 0.12 },
            itemStyle: { color: colors[i] },
          },
        ]
      : [];
  });

  if (!defaultWin.comparable) {
    return (
      <section className="panel" id="compare">
        <header>
          <div className="heading">
            <i>
              <Radar />
            </i>
            <h2>双周期历史对比</h2>
          </div>
        </header>
        <p className="vv-sub">{defaultWin.reason ?? "历史数据不足，暂不可对比"}</p>
      </section>
    );
  }

  return (
    <section className="panel" id="compare">
      <header>
        <div className="heading">
          <i>
            <Radar />
          </i>
          <h2>双周期历史对比</h2>
        </div>
      </header>
      <div className="period-pair">
        {[0, 2].map((i) => (
          <PeriodSlider
            key={`${windowKey}-${i}`}
            label={i ? "周期 B" : "周期 A"}
            first={defaultWin.trackFirst}
            last={defaultWin.trackLast}
            start={dates[i]}
            end={dates[i + 1]}
            onChange={(start, end) => {
              const next: [string, string, string, string] = [...dates];
              next[i] = start;
              next[i + 1] = end;
              setManualOverride({ key: windowKey, dates: next });
            }}
          />
        ))}
      </div>
      {!dates.every(Boolean) || dates[0] > dates[1] || dates[2] > dates[3] ? (
        <p>请检查两个周期的起止日期。</p>
      ) : (
        <div className="compare">
          <div>
            <EChartBox
              height={304}
              label="六维综合体质对比"
              option={{
                legend: { bottom: 0 },
                tooltip: { trigger: "item" },
                radar: {
                  center: ["50%", "47%"],
                  radius: "50%",
                  axisNameGap: 7,
                  axisName: {
                    fontSize: 11,
                    lineHeight: 14,
                    formatter(name?: string) {
                      if (name === "蛋白质达标度") return "蛋白质\n达标度";
                      if (name === "运动消耗度") return "运动\n消耗度";
                      if (name === "静息心肺度") return "静息\n心肺度";
                      return name ?? "";
                    },
                  },
                  indicator: dims.map((name) => ({ name, max: 100 })),
                },
                series: [{ type: "radar", data: series }],
              }}
            />
            {series.length < 2 && <small>部分周期缺少完整六维数据</small>}
          </div>
          <div className="cmp-grid">
            {metricKeys
              .filter((k) =>
                [
                  "steps",
                  "active_kcal",
                  "efficiency_pct",
                  "total_minutes",
                  "deep_minutes",
                  "resting_bpm",
                  "exercise",
                  "intake_kcal",
                  "balance_kcal",
                  "protein_g",
                ].includes(k),
              )
              .map((k) => {
                const c = compare(a, b, k),
                  sign = (c.delta ?? 0) * metrics[k][2];
                return (
                  <div key={k}>
                    <small>
                      {metrics[k][0]} · {metrics[k][1]}
                    </small>
                    <p>
                      {num(c.av)} <small>/ {num(c.bv)}</small>
                    </p>
                    <span className={sign > 0 ? "good" : sign < 0 ? "bad" : ""}>
                      Δ {num(c.delta)}　{num(c.pct)}%
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </section>
  );
});

export default PeriodComparisonPanel;
