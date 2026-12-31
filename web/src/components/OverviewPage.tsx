import { memo, useState } from "react";
import {useEnergy} from "../utils/energyView";
import { reportBrief } from "./ReportRows";
import {
  CalendarDays,
  ChevronRight,
  Footprints,
  HeartPulse,
  Moon,
  Sparkles,
  Utensils,
} from "lucide-react";
import type { Daily } from "../types/health";
import type { HealthReportRecord, ReportType } from "../types/reports";
import { num, type Point } from "../utils/analytics";
import {
  clampDateStr,
  formatDurationHm,
  formatShortCnDate,
  formatSignedInt,
  shiftDateStr,
  weekdayZh,
} from "../utils/beijingDate";
import type { Ride } from "../utils/cycling";
import { nutrition } from "../utils/nutrition";
import { mergeWorkoutDay } from "../utils/workouts";
import LiquidSlider from "./LiquidSlider";
import { GlassCalendar } from "./glass/GlassCalendar";

export type MetricDetailKind = "sleep" | "heart" | "diet" | "activity";

interface OverviewPageProps {
  selectedDate: string;
  minDate: string;
  maxDate: string;
  onChangeDate: (date: string) => void;
  rowByDate: Map<string, Daily>;
  pointByDate: Map<string, Point>;
  ridesByDate: Map<string, Ride[]>;
  reportType: ReportType;
  onChangeReportType: (next: ReportType) => void;
  latestDailyReport: HealthReportRecord | null;
  latestWeeklyReport: HealthReportRecord | null;
  reportsLoading: boolean;
  onOpenReport: () => void;
  onOpenDetail: (kind: MetricDetailKind) => void;
  loading: boolean;
}

const REPORT_TYPE_OPTIONS: { value: ReportType; label: string }[] = [
  { value: "daily", label: "日报" },
  { value: "weekly", label: "周报" },
];

function formatReportWindow(report: HealthReportRecord | null): string {
  if (!report) return "暂无缓存报告";
  if (report.startDate === report.endDate) {
    return formatShortCnDate(report.startDate);
  }
  return `${formatShortCnDate(report.startDate)} — ${formatShortCnDate(report.endDate)}`;
}

function buildMiniBars(
  endDate: string,
  getter: (date: string) => number | null | undefined,
  daysCount = 7,
): { heightPct: number; empty: boolean }[] {
  const vals: (number | null)[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = shiftDateStr(endDate, -i);
    const v = getter(d);
    vals.push(typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  }
  const valid = vals.filter((v): v is number => v !== null);
  const max = valid.length ? Math.max(...valid) : 0;
  const min = valid.length ? Math.min(...valid) : 0;
  const span = max - min;

  return vals.map((v) => {
    if (v === null || max <= 0) return { heightPct: 12, empty: true };
    if (span <= 0) return { heightPct: 68, empty: false };
    const ratio = (v - min) / span;
    return { heightPct: Math.round(24 + ratio * 76), empty: false };
  });
}

const OverviewPage = memo(function OverviewPage({
  selectedDate,
  minDate,
  maxDate,
  onChangeDate,
  rowByDate,
  pointByDate,
  ridesByDate,
  reportType,
  onChangeReportType,
  latestDailyReport,
  latestWeeklyReport,
  reportsLoading,
  onOpenReport,
  onOpenDetail,
  loading,
}: OverviewPageProps) {
  const [calOpen, setCalOpen] = useState(false);
  const activeReport = reportType === "daily" ? latestDailyReport : latestWeeklyReport;
  const brief = activeReport ? reportBrief(activeReport) : null;
  const reportText = brief?.text ?? "";
  const row = rowByDate.get(selectedDate);
  const pt = pointByDate.get(selectedDate);
  const energy = useEnergy(row);
  const nut = row ? nutrition(row,energy?.now).values : null;

  const sleepTotal = pt?.v.total_minutes ?? null;
  const sleepDeep = pt?.v.deep_minutes ?? null;

  const awake = pt?.v.awake_count;
  const bpm = (n?:number|null) => n != null && n > 0 && Number.isFinite(n) ? num(n,0) : "—";
  const balanceKcal = nut?.balance_kcal;
  const totalKcal = energy?.state==="pending" ? energy.total : nut?.total_kcal;
  const active = energy?.accruing ? energy.active : pt?.v.active_kcal;
  const steps = pt?.v.steps ?? null;

  // Deduplicated workout duration for the selected day (iGPSPORT primary for cycling)
  const mergedWorkouts = mergeWorkoutDay(
    row ?? { date: selectedDate, workouts: [] },
    ridesByDate.get(selectedDate) ?? [],
  );
  const workoutMinutesFromMerged = [...mergedWorkouts.minutes.values()].reduce((s, n) => s + n, 0);
  const workoutMinutes =
    mergedWorkouts.minutes.size > 0
      ? workoutMinutesFromMerged
      : pt?.v.workout_minutes ?? pt?.v.exercise ?? null;
  const validWorkoutMinutes =
    typeof workoutMinutes === "number" && Number.isFinite(workoutMinutes) && workoutMinutes > 0
      ? workoutMinutes
      : null;
  const avgBpmText = bpm(pt?.v.avg_bpm);
  const balanceText = formatSignedInt(balanceKcal);

  const sleepBars = buildMiniBars(selectedDate, (d) => pointByDate.get(d)?.v.total_minutes);
  const heartBars = buildMiniBars(selectedDate, (d) => pointByDate.get(d)?.v.avg_bpm);
  const dietBars = buildMiniBars(selectedDate, (d) => pointByDate.get(d)?.v.intake_kcal);
  const activityBars = buildMiniBars(selectedDate, (d) => pointByDate.get(d)?.v.total_kcal ?? pointByDate.get(d)?.v.steps);

  const tiles: {
    kind: MetricDetailKind;
    name: string;
    icon: typeof Moon;
    tone: string;
    tint: string;
    value: string;
    unit: string;
    sub: string[];
    bars: { heightPct: number; empty: boolean }[];
  }[] = [
    {
      kind: "sleep",
      name: "睡眠",
      icon: Moon,
      tone: "var(--vv-sleep)",
      tint: "var(--vv-sleep-bg)",
      value: sleepTotal != null ? formatDurationHm(sleepTotal) : "—",
      unit: "",
      sub: [`深睡 ${formatDurationHm(sleepDeep)}`, `清醒 ${awake!=null && Number.isInteger(awake) && awake>=0 ? awake+" 次" : "—"}`],
      bars: sleepBars,
    },
    {
      kind: "heart",
      name: "心率",
      icon: HeartPulse,
      tone: "var(--vv-heart)",
      tint: "var(--vv-heart-bg)",
      value: avgBpmText,
      unit: avgBpmText !== "—" ? "bpm" : "",
      sub: [`最高 ${bpm(pt?.v.max_bpm)} bpm`, `最低 ${bpm(pt?.v.min_bpm)} bpm`],
      bars: heartBars,
    },
    {
      kind: "diet",
      name: "饮食",
      icon: Utensils,
      tone: "var(--vv-diet)",
      tint: "var(--vv-diet-bg)",
      value: balanceText,
      unit: balanceText !== "—" ? "kcal" : "",
      sub: [`摄入 ${num(nut?.intake_kcal,0).replaceAll(",","")} kcal`, `消耗 ${num(nut?.total_kcal,0).replaceAll(",","")} kcal`],
      bars: dietBars,
    },
    {
      kind: "activity",
      name: "活动",
      icon: Footprints,
      tone: "var(--vv-activity)",
      tint: "var(--vv-activity-bg)",
      value: totalKcal != null ? num(totalKcal, 0) : "—",
      unit: totalKcal != null ? "kcal" : "",
      sub: [
        energy?.state==="conflict" ? "数据待核对" : `${energy?.state==="pending"?"待校准 · ":""}活动消耗 ${num(active,0)} kcal`,
        `${num(steps,0)} 步`,
        ...(validWorkoutMinutes != null ? [`运动 ${num(validWorkoutMinutes,0)} 分钟`] : []),
      ],
      bars: activityBars,
    },
  ];

  return (
    <div className="vv-overview-stack">
      {/* Layer 1: AI Health Report Card */}
      <section className="vv-card vv-brief" aria-label="AI 健康报告" onClick={e=>{if(!(e.target as Element).closest("button,[role=radiogroup],.vv-card-head"))onOpenReport()}}>
        <div className="vv-card-head">
          <div className="vv-card-title">
            <Sparkles aria-hidden="true" />
            <h2>AI 健康报告</h2>
          </div>
          <div style={{ width: 118, flex: "none" }}>
            <LiquidSlider
              ariaLabel="报告周期"
              variant="compact"
              options={REPORT_TYPE_OPTIONS}
              value={reportType}
              onChange={onChangeReportType}
            />
          </div>
        </div>

        <p className={`vv-report-summary ${!reportText ? "is-empty" : ""}`}>
          {reportsLoading
            ? "正在读取健康报告…"
            : reportText
              ? reportText
              : reportType === "daily"
                ? "今日 08:00 日报暂未生成，进入可回看历史日报。"
                : "本周 08:00 周报暂未生成，进入可回看历史周报。"}
        </p>

        <div className="vv-report-foot">
          <span className="vv-sub">
            {activeReport
              ? `${formatReportWindow(activeReport)}${activeReport.status === "stale" ? " · 有新数据" : activeReport.status === "provisional" ? " · 暂定" : ""}`
              : reportType === "daily"
                ? "每日 08:00 自动生成"
                : "每周一 08:00 自动生成"}
          </span>
          <button type="button" className="vv-link-more" onClick={onOpenReport}>
            查看详情
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Layer 2: Fixed 2x2 Daily Metric Cards */}
      <div className="vv-section-row">
        <h2>单日数据</h2>
        <button
          type="button"
          className="vv-day-chip vv-date-trigger"
          aria-label="切换单日日期"
          aria-haspopup="dialog"
          aria-expanded={calOpen}
          onClick={() => setCalOpen(true)}
        >
          <span>
            {formatShortCnDate(selectedDate)} · {weekdayZh(selectedDate)}
          </span>
          <CalendarDays aria-hidden="true" />
        </button>
      </div>

      <GlassCalendar
        open={calOpen}
        value={selectedDate}
        minDate={minDate}
        maxDate={maxDate}
        title="切换单日日期"
        onConfirm={(next) => onChangeDate(clampDateStr(next, minDate, maxDate))}
        onClose={() => setCalOpen(false)}
      />

      {loading ? (
        <div className="vv-tiles" role="status" aria-label="正在加载健康数据">
          {tiles.map((t) => (
            <div key={t.kind} className="vv-tile" style={{ opacity: 0.6 }}>
              <span className="vv-sub">正在读取 {t.name}…</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="vv-tiles">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.kind}
                type="button"
                className={"vv-tile vv-tile-"+tile.kind}
                style={
                  {
                    "--vv-tone": tile.tone,
                    "--vv-tint": tile.tint,
                  } as React.CSSProperties
                }
                onClick={() => onOpenDetail(tile.kind)}
              >
                <div className="vv-tile-head">
                  <span className="vv-tile-badge" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="vv-tile-name">{tile.name}</span>
                  <span className="vv-tile-chev" aria-hidden="true">
                    <ChevronRight />
                  </span>
                </div>

                <div className="vv-tile-body">
                  <div className="vv-num-big">
                    {tile.value}
                    {tile.unit && (
                      <>
                        {" "}
                        <small>{tile.unit}</small>
                      </>
                    )}
                  </div>
                  <div className="vv-tile-sub">{tile.sub.map((part,i)=>
                    <span className={tile.kind==="activity" && i===0 ? "vv-full" : undefined} key={i}>{part}</span>
                  )}</div>
                </div>

                <div className="vv-mini-bars" aria-hidden="true">
                  {tile.bars.map((bar, idx) => (
                    <i
                      key={idx}
                      className={`${bar.empty ? "is-empty" : ""} ${idx === tile.bars.length - 1 ? "is-last" : ""}`}
                      style={{ height: `${bar.heightPct}%` }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});

export default OverviewPage;
