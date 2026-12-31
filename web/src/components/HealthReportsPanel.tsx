import {ReportRows,reportHeadline} from "./ReportRows";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { day } from "../types/health";
import type { HealthReportRecord, ReportType } from "../types/reports";
import { formatShortCnDate } from "../utils/beijingDate";
import { fetchLatestReports, fetchReportDetail } from "../utils/reportsApi";
import LiquidSlider, { type LiquidSliderOption } from "./LiquidSlider";
import { GlassCalendar } from "./glass/GlassCalendar";

const REPORT_TYPE_OPTIONS: LiquidSliderOption<ReportType>[] = [
  { value: "daily", label: "日报" },
  { value: "weekly", label: "周报" },
];

function shiftDate(dateStr: string, delta: number): string {
  const ms = Date.parse(`${dateStr}T12:00:00+08:00`) + delta * 86_400_000;
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

/** Sunday of the most recently completed Beijing-time week (Mon..Sun). */
export function latestCompletedWeekEnd(todayStr = day(0)): string {
  const dow = new Date(`${todayStr}T12:00:00+08:00`).getUTCDay(); // 0=Sun..6=Sat
  const isoDow = dow === 0 ? 7 : dow;
  return shiftDate(todayStr, -isoDow);
}

/** Monday..Sunday range containing dateStr in Beijing time. */
function weekRangeFor(dateStr: string): [string, string] {
  const dow = new Date(`${dateStr}T12:00:00+08:00`).getUTCDay();
  const isoDow = dow === 0 ? 7 : dow;
  const start = shiftDate(dateStr, -(isoDow - 1));
  return [start, shiftDate(start, 6)];
}

function clampDateForType(type: ReportType, dateStr: string): string {
  const maxDate = type === "weekly" ? latestCompletedWeekEnd() : day(-1);
  return dateStr > maxDate ? maxDate : dateStr;
}

function formatWindowLabel(type: ReportType, dateStr: string, report: HealthReportRecord | null): string {
  if (type === "daily") {
    const d = report?.startDate ?? dateStr;
    return `${d.slice(0, 4)}年${formatShortCnDate(d)}`;
  }
  const [start, end] = report ? [report.startDate, report.endDate] : weekRangeFor(dateStr);
  return `${formatShortCnDate(start)} — ${formatShortCnDate(end)}`;
}

export default function HealthReportsPanel({
  ready,
  pointByDate,
  defaultDate,
  initialType = "daily",
  initialDailyReport = null,
  initialWeeklyReport = null,
  onChangeReportType,
  onNeedLogin,
}: {
  ready: boolean;
  pointByDate: Map<string, import("../utils/analytics").Point>;
  defaultDate?: string;
  initialType?: ReportType;
  initialDailyReport?: HealthReportRecord | null;
  initialWeeklyReport?: HealthReportRecord | null;
  onChangeReportType?: (next: ReportType) => void;
  onBack?: () => void;
  onNeedLogin: () => void;
}) {
  const [reportType, setReportType] = useState<ReportType>(initialType);
  const [latestDaily, setLatestDaily] = useState<HealthReportRecord | null>(initialDailyReport);
  const [latestWeekly, setLatestWeekly] = useState<HealthReportRecord | null>(initialWeeklyReport);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (defaultDate) return clampDateForType(initialType, defaultDate);
    if (initialType === "weekly") {
      return initialWeeklyReport?.endDate ?? latestCompletedWeekEnd();
    }
    return initialDailyReport?.startDate ?? day(-1);
  });
  const [activeReport, setActiveReport] = useState<HealthReportRecord | null>(() => {
    const candidate = initialType === "weekly" ? initialWeeklyReport : initialDailyReport;
    if (!candidate) return null;
    if (!defaultDate) return candidate;
    if (initialType === "daily" && candidate.startDate === defaultDate) return candidate;
    if (initialType === "weekly" && defaultDate >= candidate.startDate && defaultDate <= candidate.endDate) {
      return candidate;
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(!activeReport);
  const [error, setError] = useState("");

  // Sync if opened via notification deep link with a new type/date
  useEffect(() => {
    setReportType(initialType);
    if (defaultDate) {
      setSelectedDate(clampDateForType(initialType, defaultDate));
    }
  }, [initialType, defaultDate]);

  // Read-only lookup of latest reports + target window detail (NEVER triggers paid generation)
  useEffect(() => {
    if (!ready) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");

    Promise.all([
      fetchLatestReports(),
      fetchReportDetail({ type: reportType, date: selectedDate }),
    ])
      .then(([latestRes, detailRes]) => {
        if (cancelled) return;
        setLatestDaily(latestRes.daily);
        setLatestWeekly(latestRes.weekly);
        setActiveReport(detailRes.report);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "读取健康报告失败";
        if (msg === "unauthorized") {
          onNeedLogin();
          return;
        }
        setError(msg);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ready, reportType, selectedDate, onNeedLogin, pointByDate]);

  function handleSwitchType(next: ReportType) {
    if (next === reportType) return;
    setReportType(next);
    onChangeReportType?.(next);
    const nextLatest = next === "weekly" ? latestWeekly : latestDaily;
    const nextDate =
      next === "weekly"
        ? nextLatest?.endDate ?? latestCompletedWeekEnd()
        : nextLatest?.startDate ?? day(-1);
    setSelectedDate(nextDate);
    setActiveReport(nextLatest);
  }

  function handleStepDate(deltaDays: number) {
    const next = clampDateForType(reportType, shiftDate(selectedDate, deltaDays));
    setSelectedDate(next);
  }

  const [calOpen, setCalOpen] = useState(false);
  const maxDate = reportType === "weekly" ? latestCompletedWeekEnd() : day(-1);
  const nextDisabled = shiftDate(selectedDate, reportType === "daily" ? 1 : 7) > maxDate;

  if (!ready) {
    return (
      <section className="vv-report-min" aria-label="健康报告">
        <div className="vv-card vv-empty-card">
          <FileText size={24} style={{ marginBottom: 8, opacity: 0.7 }} />
          <div>暂未连接健康服务，请返回重试。</div>
        </div>
      </section>
    );
  }

  return (
    <section className="vv-report-min" aria-label="健康报告">
      {/* 1. Unified 日报 / 周报 LiquidSlider */}
      <LiquidSlider
        ariaLabel="报告周期"
        options={REPORT_TYPE_OPTIONS}
        value={reportType}
        onChange={handleSwitchType}
      />

      {/* 2. Single-line Date / Mon–Sun Week Switcher (Read-Only History Browse) */}
      <div className="vv-datebar">
        <button
          type="button"
          className="vv-date-nav-btn"
          aria-label={reportType === "daily" ? "前一天" : "上一周"}
          onClick={() => handleStepDate(reportType === "daily" ? -1 : -7)}
        >
          <ChevronLeft />
        </button>

        <button
          type="button"
          className="vv-date-center vv-date-trigger"
          aria-label="选择报告日期"
          aria-haspopup="dialog"
          aria-expanded={calOpen}
          onClick={() => setCalOpen(true)}
        >
          <span className="vv-date-text">{formatWindowLabel(reportType, selectedDate, activeReport)}</span>
          <CalendarDays className="vv-date-cal-ico" aria-hidden="true" />
        </button>

        <button
          type="button"
          className="vv-date-nav-btn"
          aria-label={reportType === "daily" ? "后一天" : "下一周"}
          disabled={nextDisabled}
          onClick={() => handleStepDate(reportType === "daily" ? 1 : 7)}
        >
          <ChevronRight />
        </button>
      </div>

      <GlassCalendar
        open={calOpen}
        value={selectedDate}
        maxDate={maxDate}
        title="选择报告日期"
        onConfirm={(next) => setSelectedDate(clampDateForType(reportType, next))}
        onClose={() => setCalOpen(false)}
      />

      {error && (
        <div className="vv-notice" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            关闭
          </button>
        </div>
      )}

      {/* 3. Direct Concise Short Report (2–4 sentences, zero debug clutter) */}
      {loading ? (
        <article className="vv-card vv-report-min-card" role="status">
          <p className="vv-sub" style={{ margin: 0 }}>
            正在读取{reportType === "daily" ? "健康日报" : "健康周报"}…
          </p>
        </article>
      ) : activeReport ? (
        <article className="vv-card vv-report-min-card">
          <h2 className="vv-report-min-headline">{reportHeadline(activeReport)}</h2>
          <div className="vv-report-min-body">
            <ReportRows report={activeReport}/>
          </div>
        </article>
      ) : (
        <article className="vv-card vv-empty-card">
          <p style={{ margin: 0 }}>
            {formatWindowLabel(reportType, selectedDate, null)} 暂无已生成的
            {reportType === "daily" ? "日报" : "周报"}。
          </p>
          <p className="vv-sub" style={{ margin: "6px 0 0" }}>
            {reportType === "daily"
              ? "每日 08:00 自动总结前一日健康状态。"
              : "每周一 08:00 自动总结上周一至周日健康状态。"}
          </p>
        </article>
      )}
    </section>
  );
}
