import type { EnergyStatus, HrCoverageGrade, MetricQuality, StepCoverageGrade } from "./hc";

export type ReportType = "daily" | "weekly";
export type ReportBaseStatus = "complete" | "provisional";
export type ReportStatus = "complete" | "provisional" | "stale";
export type ReportGenerationMode = "ai" | "programmatic";
export type ReportModelMode = "standard" | "complex";
export type ReportTriggerSource = "manual" | "scheduled" | "catchup";

export const REPORT_SCHEMA_VERSION = "health-report/v1";
export const REPORT_RULE_VERSION = "report-rules/v1.0";

export type EvidenceQuality = MetricQuality | "missing" | "unavailable";

export interface EvidenceRef {
  id: string;
  date: string;
  endDate?: string;
  metric: string;
  label: string;
  value: number | string | null;
  unit?: string;
  quality: EvidenceQuality;
  estimated: boolean;
  sources: string[];
  note?: string;
}

export interface MeasuredValue {
  value: number | null;
  unit: string;
  quality: EvidenceQuality;
  estimated: boolean;
  sources: string[];
  method?: string;
  modelVariant?: string | null;
  coverageNote?: string | null;
  unavailableReason?: string | null;
  evidenceId?: string;
}

export interface BaselineCompareItem {
  metric: string;
  label: string;
  unit: string;
  currentValue: number | null;
  currentDays: number;
  currentTotalDays: number;
  currentEstimated: boolean;
  baselineMean: number | null;
  baselineDays: number;
  baselineTotalDays: number;
  baselineEstimated: boolean;
  delta: number | null;
  percentChange: number | null;
  lowSampleWarning: boolean;
  direction: "up" | "down" | "flat" | "unavailable";
  sources: string[];
  evidenceId: string;
}

export interface ReportWorkoutItem {
  date: string;
  start: string | null;
  type: string;
  durationMinutes: number | null;
  distanceKm: number | null;
  kcal: number | null;
  estimatedKcal: boolean;
  avgBpm: number | null;
  maxBpm: number | null;
  source: string;
  matchStatus: string;
}

export interface ReportSportCategory {
  category: "strength" | "running" | "cycling" | "other";
  label: string;
  sessionsCount: number | null;
  explicitZero: boolean;
  totalMinutes: number | null;
  totalDistanceKm: number | null;
  totalKcal: number | null;
  estimatedKcalCount: number;
  avgBpm: number | null;
  avgPaceMinPerKm: number | null;
  // Cycling-specific metrics (from cyclingStats)
  avgSpeedKmh: number | null;
  peakSpeedKmh: number | null;
  totalAscentM: number | null;
  avgCadenceRpm: number | null;
  avgPowerW: number | null;
  possibleDuplicates: number;
  sources: string[];
  sessions: ReportWorkoutItem[];
  evidenceId: string;
}

export interface ReportSleepSection {
  totalMinutes: MeasuredValue;
  nightMinutes: MeasuredValue;
  napMinutes: MeasuredValue;
  deepMinutes: MeasuredValue;
  lightMinutes: MeasuredValue;
  remMinutes: MeasuredValue;
  awakeMinutes: MeasuredValue;
  deepPct: MeasuredValue;
  lightPct: MeasuredValue;
  remPct: MeasuredValue;
  efficiencyPct: MeasuredValue;
  wakeTime: string | null;
  validDays: number;
  totalDays: number;
  napDays: number;
  // Weekly regularity stats (wake time only; bed_time retired in Phase 5.7-B)
  regularity: {
    wakeTimeSamples: number;
    avgWakeTime: string | null;
    wakeTimeStdMin: number | null;
    wakeTimeSpanMin: number | null;
    grade: "regular" | "moderate" | "irregular" | "insufficient_data";
  } | null;
}

export interface ReportHeartSection {
  restingBpm: MeasuredValue;
  avgBpm: MeasuredValue;
  minBpm: MeasuredValue;
  maxBpm: MeasuredValue;
  sleepSpo2: MeasuredValue;
  hrCoverageGrade: HrCoverageGrade | "mixed" | "not_applicable";
  validRestingDays: number;
  totalDays: number;
}

export interface ReportActivitySection {
  steps: MeasuredValue;
  stepCoverageGrade: StepCoverageGrade | "mixed" | "not_applicable";
  workoutCount: MeasuredValue;
  workoutMinutes: MeasuredValue;
  validStepDays: number;
  totalDays: number;
  workouts: ReportWorkoutItem[];
}

export interface ReportDietSection {
  intakeKcal: MeasuredValue;
  proteinG: MeasuredValue;
  carbsG: MeasuredValue;
  fatG: MeasuredValue;
  meals: {
    breakfastKcal: MeasuredValue;
    lunchKcal: MeasuredValue;
    dinnerKcal: MeasuredValue;
    snackKcal: MeasuredValue;
  };
  recordedMealSlots: number;
  mealsCount: number | null;
  foodsCount: number | null;
  missingMacroFoods: number;
  estimatedFoods: number;
  estimatedDays: number;
  recordedDays: number;
  fourMealCompleteDays: number;
  totalDays: number;
  completenessLabel: string;
  hasCorrectionOrConflict: boolean;
  sources: string[];
}

export interface ReportEnergySection {
  activeKcal: MeasuredValue;
  totalKcal: MeasuredValue;
  balanceKcal: MeasuredValue;
  displayActiveKcal: boolean;
  displayTotalKcal: boolean;
  displayBalanceKcal: boolean;
  isProvisional: boolean;
  energyStatus: EnergyStatus | "official" | "provisional" | "mixed" | "unavailable";
  rejectionReasons: string[];
  // Coverage breakdown: strictly separates closed complete-day measurements from unclosed provisional observations!
  measuredDays: number;
  estimatedDays: number;
  provisionalDays: number;
  unavailableDays: number;
  balanceAvailableDays: number;
  balanceClosedDays: number;
  balanceProvisionalDays: number;
  totalDays: number;
  estimationCoveragePct: number | null;
  provisionalCoveragePct: number | null;
  /** Complete closed-day coverage only (measuredDays + estimatedDays) / totalDays; NEVER includes provisionalDays. */
  availabilityPct: number | null;
}

export interface ReportAnomaly {
  id: string;
  severity: "info" | "warn";
  domain: "sleep" | "heart" | "activity" | "sports" | "diet" | "energy" | "quality";
  title: string;
  detail: string;
  evidenceIds: string[];
}

export interface ReportTrendPoint {
  date: string;
  sleepHours: number | null;
  restingBpm: number | null;
  steps: number | null;
  intakeKcal: number | null;
  totalKcal: number | null;
  totalKcalEstimated: boolean;
  workoutMinutes: number | null;
}

export interface ReportFactPack {
  schemaVersion: string;
  ruleVersion: string;
  reportType: ReportType;
  startDate: string;
  endDate: string;
  baselineStartDate: string;
  baselineEndDate: string;
  evaluatedAt: string;
  timezone: "Asia/Shanghai";
  closure: {
    status: ReportBaseStatus;
    reasons: string[];
    reasonLabels: string[];
    preMidnightArchive: boolean;
    latestRecordAt: string | null;
    closedDays: number;
    provisionalDays: number;
    totalDays: number;
    pendingReviewCount: number;
    coreCompleteness: number;
  };
  dataSufficiency: {
    sufficientForAi: boolean;
    reason: string | null;
    validCoreMetrics: number;
    coveredDays: number;
    totalDays: number;
  };
  sources: string[];
  sleep: ReportSleepSection;
  heart: ReportHeartSection;
  activity: ReportActivitySection;
  sports: {
    strength: ReportSportCategory;
    running: ReportSportCategory;
    cycling: ReportSportCategory;
    other: ReportSportCategory;
  };
  diet: ReportDietSection;
  energy: ReportEnergySection;
  baselineComparison: BaselineCompareItem[];
  quality: {
    missingItems: string[];
    pendingReviewItems: string[];
    anomalies: ReportAnomaly[];
    caveats: string[];
  };
  charts: {
    trendDays: ReportTrendPoint[];
    previousWeekDays?: ReportTrendPoint[];
  };
  evidenceCatalog: EvidenceRef[];
}

export interface ReportAnalysisHighlight {
  title: string;
  detail: string;
  evidenceIds: string[];
}

export interface ReportAnalysisDomainSection {
  domain: "sleep" | "heart" | "activity" | "sports" | "diet" | "energy";
  title: string;
  summary: string;
  evidenceIds: string[];
}

export interface ReportAnalysisCaveat {
  severity: "info" | "warn";
  title: string;
  detail: string;
  evidenceIds: string[];
}

export interface ReportAnalysis {
  headline: string;
  executiveSummary: string;
  highlights: ReportAnalysisHighlight[];
  domainSections: ReportAnalysisDomainSection[];
  anomaliesAndCaveats: ReportAnalysisCaveat[];
  nextActions: string[];
  safetyDisclaimer: string;
  citationsUsed: string[];
}

export interface ReportUsageInfo {
  aiCalled: boolean;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  cacheHitTokens: number | null;
  estimatedUsd: number | null;
  pricingVersion: string | null;
  durationMs: number;
  billingCategory: "report_daily" | "report_weekly";
}

export interface HealthReportRecord {
  id: number;
  reportKey: string;
  reportType: ReportType;
  startDate: string;
  endDate: string;
  inputDigest: string;
  currentInputDigest: string;
  ruleVersion: string;
  modelVersion: string;
  modelMode: ReportModelMode;
  generationMode: ReportGenerationMode;
  status: ReportStatus;
  baseStatus: ReportBaseStatus;
  isStale: boolean;
  staleReason: string | null;
  staleDetectedAt: string | null;
  generatedAt: string;
  triggerSource: ReportTriggerSource;
  factPack: ReportFactPack;
  analysis: ReportAnalysis;
  usage: ReportUsageInfo;
  cacheHit: boolean;
}

export interface HealthReportListItem {
  id: number;
  reportKey: string;
  reportType: ReportType;
  startDate: string;
  endDate: string;
  status: ReportStatus;
  baseStatus: ReportBaseStatus;
  isStale: boolean;
  staleReason: string | null;
  generationMode: ReportGenerationMode;
  modelVersion: string;
  modelMode: ReportModelMode;
  generatedAt: string;
  triggerSource: ReportTriggerSource;
  headline: string;
  sources: string[];
  estimatedUsd: number | null;
  totalTokens: number | null;
}

export interface ReportScheduleConfig {
  timezone: "Asia/Shanghai";
  dailyEnabled: boolean;
  dailyTime: string;
  weeklyEnabled: boolean;
  weeklyDayOfWeek: number;
  weeklyTime: string;
  defaultModelMode: ReportModelMode;
  autoRegenerateOnLateData: boolean;
  catchupDailyHours: number;
  catchupWeeklyDays: number;
  updatedAt: string;
}

export interface ReportJobRunRecord {
  id: number;
  jobKey: string;
  reportType: ReportType;
  startDate: string;
  endDate: string;
  triggerSource: ReportTriggerSource;
  status: "running" | "succeeded" | "failed" | "skipped";
  attempt: number;
  nextRetryAt: string | null;
  reportId: number | null;
  message: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ReportCategoryUsageResponse {
  category: "report_daily" | "report_weekly";
  limits: {
    dailyUsd: number;
    monthlyUsd: number;
    dailyMaxRequests: number;
  };
  usage: {
    attempts: number;
    unknownUsageAttempts: number;
    unpricedAttempts: number;
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
    cacheHitTokens: number | null;
    estimatedUsd: number | null;
    pricingVersion: string | null;
    currency: "USD";
  };
  budget: {
    dayStartIso: string;
    monthStartIso: string;
    dailyRequests: number;
    dailyAttempts: number;
    dailyEstimatedUsd: number;
    monthlyRequests: number;
    monthlyAttempts: number;
    monthlyEstimatedUsd: number;
  };
}
