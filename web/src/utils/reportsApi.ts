import type {
  HealthReportListItem,
  HealthReportRecord,
  ReportCategoryUsageResponse,
  ReportFactPack,
  ReportJobRunRecord,
  ReportModelMode,
  ReportScheduleConfig,
  ReportType,
} from "../types/reports";

import {
  demoFetchLatestReports,
  demoFetchReportDetail,
  demoFetchReportList,
  demoFetchReportRuns,
  demoFetchReportSettings,
  demoFetchReportUsage,
  demoGenerateReport,
  demoUpdateReportSettings,
} from "../demo/demoStore";

export function fetchLatestReports() {
  return demoFetchLatestReports();
}

export function fetchReportList(options: { type?: ReportType; limit?: number; offset?: number } = {}) {
  return demoFetchReportList(options);
}

export function fetchReportDetail(options: {
  type: ReportType;
  date?: string;
  startDate?: string;
  endDate?: string;
  id?: number;
}) {
  return demoFetchReportDetail(options);
}

export function generateReportRequest(payload: {
  type: ReportType;
  date?: string;
  startDate?: string;
  endDate?: string;
  modelMode?: ReportModelMode;
  force?: boolean;
  programmaticOnly?: boolean;
}) {
  return demoGenerateReport(payload);
}

export function fetchReportSettings() {
  return demoFetchReportSettings();
}

export function updateReportSettings(patch: Partial<Omit<ReportScheduleConfig, "timezone" | "updatedAt">>) {
  return demoUpdateReportSettings(patch);
}

export function fetchReportUsage() {
  return demoFetchReportUsage();
}

export function fetchReportRuns(limit = 20) {
  return demoFetchReportRuns();
}
