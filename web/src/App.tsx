import {closedOnly} from "./utils/energyView";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bike,
  ChartNoAxesCombined,
  ChevronLeft,
  History,
  LayoutGrid,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  SquarePen,
} from "lucide-react";
import { applyTheme, readTheme, useReducedMotion } from "./appearance";
import AiTabPage, { type ArchivedAiSession } from "./components/AiTabPage";
import DemoFeedbackModal from "./components/DemoFeedbackModal";
import DietRecorderModal from "./components/DietRecorderModal";
import { consumeGlassOverlayPopState } from "./components/glass/overlayBack";
import { isChartInspecting } from "./components/EChartBox";
import type { CloudAuthState, HealthAiStatusState } from "./types/panel";
import HealthReportsPanel from "./components/HealthReportsPanel";
import LiquidSlider, { type LiquidSliderOption } from "./components/LiquidSlider";
import { useGlassGrade } from "./components/glass/grade";
import { LinkedViewport, usePageLink } from "./components/glass/pageLink";
import {ThemePicker} from "./components/ThemePicker";
import MetricDetailPage from "./components/MetricDetailPage";
import OverviewPage, { type MetricDetailKind } from "./components/OverviewPage";
import SportsPage, { type SportTab } from "./components/SportsPage";
import TrendsPage, { type TrendTab } from "./components/TrendsPage";
import VitaVizMark from "./components/VitaVizMark";
import { isDemoMode } from "./demo/demoFlag";
import type { AiChatMessage } from "./types/ai";
import type { Daily } from "./types/health";
import type { HealthReportRecord, ReportType } from "./types/reports";
import { flatten } from "./utils/analytics";
import {
  AiApiError,
  fetchAiHealth,
} from "./utils/aiApi";
import { getAiRuntimeConfig } from "./utils/aiConfig";
import { authorityDashboard } from "./utils/api";
import { beijingToday, type PeriodFilter } from "./utils/beijingDate";
import { grouped, type Ride } from "./utils/cycling";
import {
  getBiometricStatus,
  initNativeBridge,
  subscribeNativeIme,
  subscribeNativeOpenReport,
} from "./utils/nativeBridge";
import { fetchLatestReports } from "./utils/reportsApi";

type PrimaryTab = "overview" | "trends" | "ai" | "sports";
type SubPage = null | "report" | MetricDetailKind;
type SubPagePhase = "entering" | "open" | "leaving";

interface AccessErrorState {
  blocked: boolean;
  title: string;
  message: string;
}

const PRIMARY_NAV_OPTIONS: LiquidSliderOption<PrimaryTab>[] = [
  { value: "overview", label: "概览", icon: <LayoutGrid /> },
  { value: "trends", label: "趋势", icon: <ChartNoAxesCombined /> },
  { value: "ai", label: "AI", icon: <Sparkles /> },
  { value: "sports", label: "运动", icon: <Bike /> },
];

const DETAIL_TITLES: Record<MetricDetailKind, string> = {
  sleep: "睡眠",
  heart: "心率",
  diet: "饮食",
  activity: "活动",
};

export default function App() {
  const [theme,setTheme] = useState(readTheme);
  const reducedMotion = useReducedMotion();
  const glassGrade = useGlassGrade();

  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyTheme(theme);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [theme]);

  useEffect(() => {
    if (isDemoMode) {
      document.title = "VitaViz Showcase";
    }
  }, []);

  // Subscribe to true Android IME visibility / height updates
  const [imeOpen, setImeOpen] = useState(false);
  useEffect(() => {
    initNativeBridge();
    return subscribeNativeIme((state) => {
      setImeOpen(state.visible);
    });
  }, []);

  const aiRuntime = getAiRuntimeConfig();
  const hasWarmCacheRef = useRef(false);

  const [loading, setLoading] = useState(() => true);
  const [rawRows, setRawRows] = useState<Daily[]>(() => []);
  const [rides, setRides] = useState<Ride[]>(() => []);
  const [rideError, setRideError] = useState(false);
  const [ready, setReady] = useState(() => false);
  const [snapshotTime, setSnapshotTime] = useState(() => "");
  const [notice, setNotice] = useState("");
  const [cloudAuth, setCloudAuth] = useState<CloudAuthState>(() => ({
    checking: !isDemoMode && aiRuntime.isCloud && true,
    authenticated: isDemoMode || !aiRuntime.isCloud || false,
    session: null,
    notice: null,
    serverReachable: null,
  }));
  const [accessError, setAccessError] = useState<AccessErrorState | null>(null);
  const [aiStatus, setAiStatus] = useState<HealthAiStatusState>({
    loading: aiRuntime.isLocal,
    health: null,
    error: null,
  });

  // Biometric status snapshot kept only as compatibility prop for AiTabPage
  const biometricStatus = useMemo(() => getBiometricStatus(), []);

  // Navigation & persisted per-page state
  const [primaryTab, setPrimaryTab] = useState<PrimaryTab>("overview");
  const [subPage, setSubPage] = useState<SubPage>(null);
  const [subPagePhase, setSubPagePhase] = useState<SubPagePhase>("open");
  const subPageRef = useRef<SubPage>(null);
  subPageRef.current = subPage;
  const closingSubPageRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const enterRafRef = useRef<number | null>(null);
  const scrollAreaRef = useRef<HTMLElement>(null);
  const scrollPositionsRef = useRef<Record<string, number>>({});

  const [todayBjt, setTodayBjt] = useState<string>(() => beijingToday());
  const todayBjtRef = useRef(todayBjt);
  todayBjtRef.current = todayBjt;
  const [overviewDate, setOverviewDate] = useState<string>(todayBjt);
  const [detailFilter, setDetailFilter] = useState<PeriodFilter>({
    period: "day",
    anchor: todayBjt,
  });
  const [trendTab, setTrendTab] = useState<TrendTab>("explore");
  const [trendFilter, setTrendFilter] = useState<PeriodFilter>({
    period: "week",
    anchor: todayBjt,
  });
  const [sportTab, setSportTab] = useState<SportTab>("cycling");
  const [sportFilters, setSportFilters] = useState<Record<SportTab, PeriodFilter>>({
    cycling: { period: "month", anchor: todayBjt },
    fitness: { period: "month", anchor: todayBjt },
    running: { period: "month", anchor: todayBjt },
  });

  // Overview report card cache (read-only fetch; NEVER auto-triggers paid generation)
  const [overviewReportType, setOverviewReportType] = useState<ReportType>("daily");
  const [reportTargetDate, setReportTargetDate] = useState<string | undefined>(undefined);
  const [latestDailyReport, setLatestDailyReport] = useState<HealthReportRecord | null>(
    () => null,
  );
  const [latestWeeklyReport, setLatestWeeklyReport] = useState<HealthReportRecord | null>(
    () => null,
  );
  const [reportsLoading, setReportsLoading] = useState(false);

  // Modals & layered Android Back stack coordination
  const [modal, setModal] = useState<"" | "diet" | "feedback">("");
  const modalRef = useRef(modal);
  modalRef.current = modal;
  const [dietDate, setDietDate] = useState<string | undefined>(undefined);
  const [dietCloseSignal, setDietCloseSignal] = useState(0);
  const [dietEditCloseSignal, setDietEditCloseSignal] = useState(0);
  const dietEditOpenRef = useRef(false);
  const closingWholeDietModalRef = useRef(false);

  // AI chat persisted state across tab switches
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([]);
  const [aiConversationId, setAiConversationId] = useState<string | undefined>(undefined);
  const [aiHistoryOpen, setAiHistoryOpen] = useState(false);
  const [aiArchived, setAiArchived] = useState<ArchivedAiSession[]>([]);
  const [aiPending, setAiPending] = useState(false);

  const refreshId = useRef(0);
  const lastRefreshAtRef = useRef(0);
  const lastAppliedVersionRef = useRef("");
  const lastAppliedCountsRef = useRef(
    "",
  );
  const reportsSeqRef = useRef(0);
  const reportsInFlightRef = useRef<Promise<void> | null>(null);
  const aiPendingRef = useRef(false);
  aiPendingRef.current = aiPending;

  const reportSignature = (r: HealthReportRecord | null) =>
    r ? `${r.id}:${r.status}:${r.generatedAt}:${r.analysis.headline}:${r.analysis.executiveSummary}` : "";

  const clearDashboard = useCallback(() => {
    refreshId.current++;
    hasWarmCacheRef.current = false;
    lastAppliedVersionRef.current = "";
    lastAppliedCountsRef.current = "";

    setRawRows([]);
    setRides([]);
    setReady(false);
    setSnapshotTime("");
    setModal("");
    setLatestDailyReport(null);
    setLatestWeeklyReport(null);
  }, []);

  const loadCachedReports = useCallback(async (silent = false) => {
    if (reportsInFlightRef.current) return reportsInFlightRef.current;

    const seq = ++reportsSeqRef.current;
    const shouldShowLoading = !silent && !hasWarmCacheRef.current;
    if (shouldShowLoading) setReportsLoading(true);

    const task = (async () => {
      try {
        const res = await fetchLatestReports();
        if (seq !== reportsSeqRef.current) return;
        setLatestDailyReport((prev) =>
          reportSignature(prev) === reportSignature(res.daily) ? prev : res.daily,
        );
        setLatestWeeklyReport((prev) =>
          reportSignature(prev) === reportSignature(res.weekly) ? prev : res.weekly,
        );
      } catch {
        // Non-blocking report refresh failure; preserve existing cached reports
      } finally {
        if (shouldShowLoading && seq === reportsSeqRef.current) setReportsLoading(false);
      }
    })();

    reportsInFlightRef.current = task;
    try {
      await task;
    } finally {
      if (reportsInFlightRef.current === task) {
        reportsInFlightRef.current = null;
      }
    }
  }, [aiRuntime.isCloud]);

  const refresh = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (silent && isChartInspecting() && todayBjtRef.current === beijingToday()) return;
    const id = ++refreshId.current;
    try {
      const latestToday = beijingToday();
      if (latestToday !== todayBjtRef.current) {
        const prevToday = todayBjtRef.current;
        todayBjtRef.current = latestToday;
        setTodayBjt(latestToday);
        setOverviewDate((cur) => (cur === prevToday ? latestToday : cur));
        const advance = (cur: PeriodFilter): PeriodFilter =>
          cur.anchor === prevToday ? { period: cur.period, anchor: latestToday } : cur;
        setDetailFilter(advance);
        setTrendFilter(advance);
        setSportFilters(s => ({
          cycling: advance(s.cycling), fitness: advance(s.fitness), running: advance(s.running),
        }));
      }
      const snap = await authorityDashboard();
      if (id !== refreshId.current) return;
      if (silent && isChartInspecting() && !isDemoMode) return;
      lastRefreshAtRef.current = Date.now();
      hasWarmCacheRef.current = true;
      const countsKey = `${snap.records.length}:${snap.rides.length}`;
      const dataUnchanged =
        silent &&
        snap.version === lastAppliedVersionRef.current &&
        countsKey === lastAppliedCountsRef.current;

      if (!dataUnchanged) {
        lastAppliedVersionRef.current = snap.version;
        lastAppliedCountsRef.current = countsKey;
        setRawRows(snap.records);
        setRides(snap.rides);
        setRideError(false);
        setSnapshotTime(snap.version);
        setReady(true);
        setNotice("");
      }
      void loadCachedReports(silent || hasWarmCacheRef.current);
    } catch (e) {
      if (id !== refreshId.current) return;
      if (!silent && !hasWarmCacheRef.current) {
        clearDashboard();
        setNotice("无法生成本地记录，请重试");
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiRuntime.isCloud, clearDashboard, loadCachedReports]);

  const refreshAiHealthOnly = useCallback(async () => {
    if (aiRuntime.isDisabled) {
      setAiStatus({ loading: false, health: null, error: null });
      return;
    }
    setAiStatus((prev) => ({ ...prev, loading: true }));
    try {
      const health = await fetchAiHealth();
      setAiStatus({ loading: false, health, error: null });
    } catch (e) {
      setAiStatus({
        loading: false,
        health: null,
        error: e instanceof AiApiError ? e.info : null,
      });
    }
  }, [aiRuntime.isDisabled]);

  // Keep the local view current across Beijing midnight, including suspended WebViews.
  const handleCloudUnauthorized = useCallback(() => {}, []);
  useEffect(() => { void refresh(); void refreshAiHealthOnly(); }, [refresh, refreshAiHealthOnly]);

  useEffect(() => {
    let timer: number;
    function checkDay() {
      window.clearTimeout(timer);
      const now = new Date();
      const day = beijingToday(now);
      const demoClose=Date.parse(day+"T01:00:00+08:00");
      if (day !== todayBjtRef.current && document.visibilityState === "visible") {
        if (isDemoMode) void refresh({ silent: true });
      }
      const midnight = Date.parse(day + "T00:00:00+08:00") + 86400000;
      if(isDemoMode&&now.getTime()<demoClose)timer=window.setTimeout(()=>{void refresh({silent:true});checkDay()},demoClose-now.getTime()+50);
      else timer = window.setTimeout(checkDay, day !== todayBjtRef.current ? 15000 : midnight - now.getTime() + 50);
    }
    checkDay();
    const demoWake=()=>{if(isDemoMode&&!document.hidden)void refresh({silent:true})};
    document.addEventListener("visibilitychange",demoWake);
    document.addEventListener("visibilitychange", checkDay);
    window.addEventListener("focus", checkDay);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",demoWake);
      document.removeEventListener("visibilitychange", checkDay);
      window.removeEventListener("focus", checkDay);
    };
  }, [refresh]);

  // Unified animated subpage close (shared by top "<" button AND Android system back gesture)
  const startAnimatedClose = useCallback(() => {
    if (subPageRef.current === null || closingSubPageRef.current) return;
    closingSubPageRef.current = true;
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (reducedMotion) {
      setSubPage(null);
      setSubPagePhase("open");
      closingSubPageRef.current = false;
      return;
    }

    setSubPagePhase("leaving");
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setSubPage(null);
      setSubPagePhase("open");
      closingSubPageRef.current = false;
    }, 280);
  }, [reducedMotion]);

  // Single authoritative Android Back / History popstate dispatcher:
  // Pops strictly 1 UI layer per back press: glass-overlay -> diet-edit -> diet-modal -> other modal -> subpage
  useEffect(() => {
    const onPopState = () => {
      if (consumeGlassOverlayPopState()) {
        return;
      }
      if (closingWholeDietModalRef.current) {
        closingWholeDietModalRef.current = false;
        dietEditOpenRef.current = false;
        setDietEditCloseSignal((n) => n + 1);
        setDietCloseSignal((n) => n + 1);
        return;
      }
      if (dietEditOpenRef.current) {
        dietEditOpenRef.current = false;
        setDietEditCloseSignal((n) => n + 1);
        return;
      }
      if (modalRef.current === "diet") {
        setDietCloseSignal((n) => n + 1);
        return;
      }
      if (modalRef.current !== "") {
        setModal("");
        return;
      }
      startAnimatedClose();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (closeTimerRef.current != null) window.clearTimeout(closeTimerRef.current);
      if (enterRafRef.current != null) window.cancelAnimationFrame(enterRafRef.current);
    };
  }, [startAnimatedClose]);

  const openSubPage = useCallback(
    (next: Exclude<SubPage, null>) => {
      if (closeTimerRef.current != null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      closingSubPageRef.current = false;
      if (scrollAreaRef.current) {
        scrollPositionsRef.current[primaryTab] = scrollAreaRef.current.scrollTop;
      }
      if (subPageRef.current === null) {
        try {
          window.history.pushState({ vvLayer: "subpage", vvSubPage: next }, "", window.location.href);
        } catch {
          // Ignore if pushState is restricted
        }
      }
      setSubPage(next);
      if (reducedMotion) {
        setSubPagePhase("open");
        return;
      }
      setSubPagePhase("entering");
      if (enterRafRef.current != null) window.cancelAnimationFrame(enterRafRef.current);
      enterRafRef.current = window.requestAnimationFrame(() => {
        enterRafRef.current = window.requestAnimationFrame(() => {
          enterRafRef.current = null;
          setSubPagePhase("open");
        });
      });
    },
    [primaryTab, reducedMotion],
  );

  // Notification tap deep-link (08:00 daily/weekly report -> open exact report directly)
  useEffect(() => {
    return subscribeNativeOpenReport((intent) => {
      setOverviewReportType(intent.type);
      setReportTargetDate(intent.date);
      setModal("");
      setPrimaryTab("overview");
      openSubPage("report");
    });
  }, [openSubPage]);

  function closeSubPage() {
    if (subPageRef.current === null || closingSubPageRef.current) return;
    if (window.history.state?.vvLayer === "subpage" || window.history.state?.vvSubPage) {
      window.history.back();
    } else {
      startAnimatedClose();
    }
  }

  function openDietModal(date?: string) {
    if (modalRef.current === "diet") return;
    setDietDate(date);
    setModal("diet");
    try {
      window.history.pushState({ vvLayer: "diet-modal" }, "", window.location.href);
    } catch {
      // Ignore if pushState is restricted
    }
  }

  function openSimpleModal(next: "feedback") {
    if (modalRef.current === next) return;
    setModal(next);
    try {
      window.history.pushState({ vvLayer: "modal", vvModal: next }, "", window.location.href);
    } catch {
      // Ignore
    }
  }

  function closeSimpleModal() {
    if (window.history.state?.vvLayer === "modal") {
      window.history.back();
    } else {
      setModal("");
    }
  }

  const handleDietEditOpenChange = useCallback((open: boolean) => {
    dietEditOpenRef.current = open;
    try {
      if (open && window.history.state?.vvLayer !== "diet-edit") {
        window.history.pushState({ vvLayer: "diet-edit" }, "", window.location.href);
      } else if (!open && window.history.state?.vvLayer === "diet-edit") {
        window.history.replaceState({ vvLayer: "diet-modal" }, "", window.location.href);
      }
    } catch {
      // Ignore
    }
  }, []);

  function requestCloseDietModal() {
    if (modalRef.current !== "diet") return;
    const layer = window.history.state?.vvLayer;
    if (dietEditOpenRef.current && layer === "diet-edit") {
      closingWholeDietModalRef.current = true;
      window.history.go(-2);
    } else if (layer === "diet-modal") {
      window.history.back();
    } else {
      dietEditOpenRef.current = false;
      setDietEditCloseSignal((n) => n + 1);
      setDietCloseSignal((n) => n + 1);
    }
  }

  const [visitedTabs, setVisitedTabs] = useState<Set<PrimaryTab>>(() => new Set(["overview"]));

  const switchPrimaryTab = useCallback((next: PrimaryTab) => {
    if (subPageRef.current !== null) {
      closeSubPage();
    }
    setVisitedTabs((prev) => {
      if (prev.has(next)) return prev;
      const copy = new Set(prev);
      copy.add(next);
      return copy;
    });
    setPrimaryTab(next);
  }, []);

  const handleOpenDetail = useCallback((kind: MetricDetailKind) => {
    setDetailFilter({ period: "day", anchor: overviewDate });
    openSubPage(kind);
  }, [overviewDate, openSubPage]);

  const handleOpenReport = useCallback(() => {
    const active = overviewReportType === "weekly" ? latestWeeklyReport : latestDailyReport;
    setReportTargetDate(active?.endDate);
    openSubPage("report");
  }, [overviewReportType, latestWeeklyReport, latestDailyReport, openSubPage]);

  const handleSportFilterChange = useCallback((tabKey: SportTab, next: PeriodFilter) => {
    setSportFilters((prev) => ({ ...prev, [tabKey]: next }));
  }, []);

  const handleCloseAiHistory = useCallback(() => setAiHistoryOpen(false), []);
  const handleRefreshAiHealth = useCallback(() => {
    void refreshAiHealthOnly();
  }, [refreshAiHealthOnly]);
  const handleNoop = useCallback(() => {}, []);
  const handleOpenFeedback = useCallback(() => {
    openSimpleModal("feedback");
  }, []);

  function handleNewAiChat() {
    if (aiPending) return;
    if (aiMessages.length > 0) {
      const firstUser = aiMessages.find((m) => m.role === "user");
      const title = (firstUser?.content ?? "健康咨询").slice(0, 34);
      setAiArchived((prev) => [
        {
          id: `s-${Date.now()}`,
          conversationId: aiConversationId,
          title,
          updatedAt: Date.now(),
          messages: aiMessages,
        },
        ...prev.slice(0, 29),
      ]);
    }
    setAiMessages([]);
    setAiConversationId(undefined);
    setAiHistoryOpen(false);
  }

  function handleRestoreAiSession(sess: ArchivedAiSession) {
    if (aiPending) return;
    setAiMessages(sess.messages);
    setAiConversationId(sess.conversationId);
    setAiHistoryOpen(false);
  }

  // Every row belongs to this local synthetic dataset.
  const rows = useMemo(
    () => rawRows.map(closedOnly),
    [rawRows],
  );

  const allPoints = useMemo(() => rows.map(flatten), [rows]);
  const rowByDate = useMemo(() => new Map(rows.map((r) => [r.date, r])), [rows]);
  const pointByDate = useMemo(() => new Map(allPoints.map((p) => [p.date, p])), [allPoints]);
  const ridesByDate = useMemo(() => grouped(rides, "day"), [rides]);

  const minDate = useMemo(() => {
    const earliest = (min: string, r: { date: string }) => r.date && r.date < min ? r.date : min;
    return rides.reduce(earliest, rows.reduce(earliest, todayBjt));
  }, [rows, rides, todayBjt]);

  const maxDate = todayBjt;



  // Prod startup: silent hardware-signed device session -> direct to Overview (NO password/fingerprint login screen)
  const hasSubPage = subPage !== null;
  const subPageCovering = hasSubPage && subPagePhase === "open";
  const isAiTab = primaryTab === "ai";
  const dockHidden = (isAiTab && imeOpen) || subPageCovering;
  const primaryTabIndex = Math.max(0, PRIMARY_NAV_OPTIONS.findIndex((o) => o.value === primaryTab));
  const primaryNavLink = usePageLink(PRIMARY_NAV_OPTIONS, primaryTabIndex, glassGrade > 0);


  return (
    <div className={`vv-app ${isAiTab ? "vv-is-ai" : ""}`}>
      {/* Primary Stage (stays mounted underneath subpages to preserve scroll/date/filter seamlessly) */}
      <div
        className={`vv-primary-stage ${subPageCovering ? "is-recessed" : ""}`}
        aria-hidden={subPageCovering}
      >
        <header className="vv-topbar">
          {primaryTab === "overview" ? (
            <>
              <h1 className="vv-brand-title">
                Vita<em>Viz</em>
                {isDemoMode && (
                  <span
                    style={{
                      marginLeft: 8,
                      fontSize: 11,
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "var(--vv-brand-soft)",
                      color: "var(--vv-brand)",
                      verticalAlign: "middle",
                    }}
                  >
                    合成数据
                  </span>
                )}
              </h1>
              <ThemePicker theme={theme} onPick={setTheme}/>
              {isDemoMode ? (
                <button
                  type="button"
                  className="vv-ico-btn"
                  aria-label="本地数据与隐私"
                  title="本地数据与隐私"
                  onClick={() => openSimpleModal("feedback")}
                >
                  <MessageSquarePlus />
                </button>
              ) : (
                <button
                  type="button"
                  className={`vv-ico-btn ${ready ? "is-sync-dot" : ""}`}
                  aria-label="本机同步"
                  title="本机同步管理"
                  onClick={() => location.assign("vitaviz://sync")}
                >
                  <RefreshCw className={loading ? "vv-spin" : ""} />
                </button>
              )}
            </>
          ) : primaryTab === "ai" ? (
            <>
              <button
                type="button"
                className={`vv-ico-btn ${aiHistoryOpen ? "is-active" : ""}`}
                aria-label="历史对话"
                onClick={() => setAiHistoryOpen((v) => !v)}
              >
                <History />
              </button>
              <span style={{ flex: 1 }} aria-hidden="true" />
              <button
                type="button"
                className="vv-ico-btn"
                aria-label="新建对话"
                disabled={aiPending}
                onClick={handleNewAiChat}
              >
                <SquarePen />
              </button>
            </>
          ) : primaryTab === "trends" ? (
            <>
              <h1 className="vv-page-title">综合趋势 <span
                    style={{
                      marginLeft: 8,
                      fontSize: 11,
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "var(--vv-brand-soft)",
                      color: "var(--vv-brand)",
                      verticalAlign: "middle",
                    }}
                  >
                    合成数据
                  </span></h1>
              {isDemoMode && (
                <button
                  type="button"
                  className="vv-ico-btn"
                  aria-label="本地数据与隐私"
                  title="本地数据与隐私"
                  onClick={() => openSimpleModal("feedback")}
                >
                  <MessageSquarePlus />
                </button>
              )}
            </>
          ) : (
            <>
              <h1 className="vv-page-title">运动 <span
                    style={{
                      marginLeft: 8,
                      fontSize: 11,
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "var(--vv-brand-soft)",
                      color: "var(--vv-brand)",
                      verticalAlign: "middle",
                    }}
                  >
                    合成数据
                  </span></h1>
              {isDemoMode && (
                <button
                  type="button"
                  className="vv-ico-btn"
                  aria-label="本地数据与隐私"
                  title="本地数据与隐私"
                  onClick={() => openSimpleModal("feedback")}
                >
                  <MessageSquarePlus />
                </button>
              )}
            </>
          )}
        </header>

        <LinkedViewport link={primaryNavLink} mode="page" ariaLabel="主页面视口">
          {visitedTabs.has("overview") && (
            <div className={`vv-tab-pane ${primaryTab === "overview" ? "is-active" : "is-hidden"}`}>
              <main className="vv-main vv-scroll-area" data-tab-scroll="overview">
                {notice && primaryTab === "overview" && (
                  <div className="vv-notice" role="status">
                    <span>{notice}</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" onClick={() => void refresh()}>
                        重试
                      </button>
                      <button type="button" onClick={() => setNotice("")}>
                        关闭
                      </button>
                    </div>
                  </div>
                )}
                <OverviewPage
                  selectedDate={overviewDate}
                  minDate={minDate}
                  maxDate={maxDate}
                  onChangeDate={setOverviewDate}
                  rowByDate={rowByDate}
                  pointByDate={pointByDate}
                  ridesByDate={ridesByDate}
                  reportType={overviewReportType}
                  onChangeReportType={setOverviewReportType}
                  latestDailyReport={latestDailyReport}
                  latestWeeklyReport={latestWeeklyReport}
                  reportsLoading={reportsLoading}
                  onOpenReport={handleOpenReport}
                  onOpenDetail={handleOpenDetail}
                  loading={loading}
                />
              </main>
            </div>
          )}

          {visitedTabs.has("trends") && (
            <div className={`vv-tab-pane ${primaryTab === "trends" ? "is-active" : "is-hidden"}`}>
              <main className="vv-main vv-scroll-area" data-tab-scroll="trends">
                <TrendsPage
                  tab={trendTab}
                  onChangeTab={setTrendTab}
                  filter={trendFilter}
                  onChangeFilter={setTrendFilter}
                  minDate={minDate}
                  maxDate={maxDate}
                  rows={rows}
                  allPoints={allPoints}
                  rides={rides}
                />
              </main>
            </div>
          )}

          {visitedTabs.has("ai") && (
            <div className={`vv-tab-pane ${primaryTab === "ai" ? "is-active" : "is-hidden"}`}>
              <AiTabPage
                active={!hasSubPage && primaryTab === "ai"}
                aiRuntime={aiRuntime}
                cloudAuth={cloudAuth}
                status={aiStatus}
                onRefreshStatus={handleRefreshAiHealth}
                onCloudLogout={handleNoop}
                onCloudUnauthorized={handleCloudUnauthorized}
                historyOpen={aiHistoryOpen}
                onCloseHistory={handleCloseAiHistory}
                messages={aiMessages}
                setMessages={setAiMessages}
                conversationId={aiConversationId}
                setConversationId={setAiConversationId}
                archivedSessions={aiArchived}
                onRestoreSession={handleRestoreAiSession}
                pending={aiPending}
                setPending={setAiPending}
                biometricStatus={biometricStatus}
                biometricBusy={false}
                biometricMessage={null}
                onToggleBiometric={handleNoop}
                onOpenDemoFeedback={isDemoMode ? handleOpenFeedback : undefined}
              />
            </div>
          )}

          {visitedTabs.has("sports") && (
            <div className={`vv-tab-pane ${primaryTab === "sports" ? "is-active" : "is-hidden"}`}>
              <main className="vv-main vv-scroll-area" data-tab-scroll="sports">
                <SportsPage
                  tab={sportTab}
                  onChangeTab={setSportTab}
                  filters={sportFilters}
                  onChangeFilter={handleSportFilterChange}
                  minDate={minDate}
                  maxDate={maxDate}
                  rows={rows}
                  rides={rides}
                  rideError={rideError}
                />
              </main>
            </div>
          )}
        </LinkedViewport>
      </div>

      {/* Independent Top-Level Fixed Capsule Navigation Layer (ZERO transformed ancestors!) */}
      <nav
        className={`vv-dock-shell ${dockHidden ? "is-hidden" : ""} ${isAiTab && !subPageCovering ? "is-ime-linked" : ""}`}
        aria-label="主导航"
        aria-hidden={dockHidden}
      >
        <LiquidSlider
          ariaLabel="主导航"
          variant="dock"
          options={PRIMARY_NAV_OPTIONS}
          value={primaryTab}
          onChange={switchPrimaryTab}
          link={primaryNavLink}
          grade={glassGrade}
        />
      </nav>

      {/* Animated Secondary Page Layer (slide in left on push, slide out right on back button or system back gesture) */}
      {subPage !== null && (
        <div className={`vv-subpage-layer is-${subPagePhase}`}>
          <header className="vv-topbar">
            <button
              type="button"
              className="vv-ico-btn"
              aria-label="返回"
              onClick={closeSubPage}
            >
              <ChevronLeft />
            </button>
            <h1 className="vv-page-title">
              {subPage === "report" ? "健康报告" : DETAIL_TITLES[subPage]}
            </h1>
            {isDemoMode ? (
              <button
                type="button"
                className="vv-ico-btn"
                aria-label="本地数据与隐私"
                title="本地数据与隐私"
                onClick={() => openSimpleModal("feedback")}
              >
                <MessageSquarePlus />
              </button>
            ) : (
              <span style={{ width: 44 }} aria-hidden="true" />
            )}
          </header>

          <main
            className={`vv-main vv-main-detail ${
              subPage === "diet" ? "vv-main-diet-detail" : ""
            }`}
          >
            {subPage === "report" ? (
              <div className="vv-report-detail-wrap">
                <HealthReportsPanel
                  pointByDate={pointByDate}
                  ready={ready}
                  initialType={overviewReportType}
                  defaultDate={reportTargetDate}
                  initialDailyReport={latestDailyReport}
                  initialWeeklyReport={latestWeeklyReport}
                  onChangeReportType={setOverviewReportType}
                  onBack={closeSubPage}
                  onNeedLogin={handleCloudUnauthorized}
                />
              </div>
            ) : (
              <MetricDetailPage
                kind={subPage}
                filter={detailFilter}
                minDate={minDate}
                maxDate={maxDate}
                onChangeFilter={setDetailFilter}
                rows={rows}
                rides={rides}
                ready={ready}
                onOpenDietRecorder={(d) => openDietModal(d)}
              />
            )}
          </main>
        </div>
      )}

      {/* Modals */}
      {modal === "diet" && (
        <DietRecorderModal
          initialDate={dietDate}
          close={() => {
            dietEditOpenRef.current = false;
            setModal("");
          }}
          requestClose={requestCloseDietModal}
          closeSignal={dietCloseSignal}
          closeEditSignal={dietEditCloseSignal}
          onEditOpenChange={handleDietEditOpenChange}
          onChanged={() => {
            void refresh();
          }}
        />
      )}


      {isDemoMode && modal === "feedback" && (
        <DemoFeedbackModal close={closeSimpleModal} />
      )}


    </div>
  );
}
