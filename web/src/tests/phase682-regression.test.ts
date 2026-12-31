import assert from "node:assert/strict";
import test from "node:test";
import { computeLatestReplyScrollTop } from "../utils/aiTurnMotion";
import { nextPieSelection, pieDataSignature } from "../utils/chartHit";
import { formatWorkoutRatioBarTooltip } from "../utils/workouts";
import { reportAdvice, reportBrief, reportHeadline } from "../components/ReportRows";
import { demoSendAiChat } from "../demo/demoStore";
import type { HealthReportRecord } from "../types/reports";

function makeBaseReport(overrides: Partial<HealthReportRecord> = {}): HealthReportRecord {
  const mv = (value: number | null, unit: string) => ({
    value,
    unit,
    quality: value == null ? ("missing" as const) : ("measured" as const),
    estimated: false,
    sources: [],
  });
  return {
    id: 1,
    reportKey: "daily:2026-12-29:2026-12-29",
    reportType: "daily",
    startDate: "2026-12-29",
    endDate: "2026-12-29",
    inputDigest: "d1",
    currentInputDigest: "d1",
    ruleVersion: "report-rules/v1.0",
    modelVersion: "test",
    modelMode: "standard",
    generationMode: "ai",
    status: "complete",
    baseStatus: "complete",
    isStale: false,
    staleReason: null,
    staleDetectedAt: null,
    generatedAt: "2026-12-30T00:00:00.000Z",
    triggerSource: "scheduled",
    factPack: {
      schemaVersion: "health-report/v1",
      ruleVersion: "report-rules/v1.0",
      reportType: "daily",
      startDate: "2026-12-29",
      endDate: "2026-12-29",
      baselineStartDate: "2026-12-22",
      baselineEndDate: "2026-12-28",
      evaluatedAt: "2026-12-30T00:00:00.000Z",
      timezone: "Asia/Shanghai",
      closure: {
        status: "complete",
        reasons: [],
        reasonLabels: [],
        preMidnightArchive: false,
        latestRecordAt: null,
        closedDays: 1,
        provisionalDays: 0,
        totalDays: 1,
        pendingReviewCount: 0,
        coreCompleteness: 1,
      },
      dataSufficiency: {
        sufficientForAi: true,
        reason: null,
        validCoreMetrics: 4,
        coveredDays: 1,
        totalDays: 1,
      },
      sources: [],
      sleep: {
        totalMinutes: mv(420, "min"),
        nightMinutes: mv(420, "min"),
        napMinutes: mv(null, "min"),
        deepMinutes: mv(85, "min"),
        lightMinutes: mv(240, "min"),
        remMinutes: mv(95, "min"),
        awakeMinutes: mv(12, "min"),
        deepPct: mv(20, "%"),
        lightPct: mv(57, "%"),
        remPct: mv(23, "%"),
        efficiencyPct: mv(92, "%"),
        wakeTime: "07:10",
        validDays: 1,
        totalDays: 1,
        napDays: 0,
        regularity: null,
      },
      heart: {
        restingBpm: mv(51, "bpm"),
        avgBpm: mv(66, "bpm"),
        minBpm: mv(46, "bpm"),
        maxBpm: mv(128, "bpm"),
        sleepSpo2: mv(97.5, "%"),
        hrCoverageGrade: "complete_day",
        validRestingDays: 1,
        totalDays: 1,
      },
      activity: {
        steps: mv(8200, "步"),
        stepCoverageGrade: "complete_day",
        workoutCount: mv(1, "次"),
        workoutMinutes: mv(45, "min"),
        validStepDays: 1,
        totalDays: 1,
        workouts: [],
      },
      sports: {
        strength: { category: "strength", label: "力量训练", sessionsCount: 0, explicitZero: true, totalMinutes: 0, totalDistanceKm: null, totalKcal: 0, estimatedKcalCount: 0, avgBpm: null, avgPaceMinPerKm: null, avgSpeedKmh: null, peakSpeedKmh: null, totalAscentM: null, avgCadenceRpm: null, avgPowerW: null, possibleDuplicates: 0, sources: [], sessions: [], evidenceId: "s" },
        running: { category: "running", label: "跑步", sessionsCount: 0, explicitZero: true, totalMinutes: 0, totalDistanceKm: null, totalKcal: 0, estimatedKcalCount: 0, avgBpm: null, avgPaceMinPerKm: null, avgSpeedKmh: null, peakSpeedKmh: null, totalAscentM: null, avgCadenceRpm: null, avgPowerW: null, possibleDuplicates: 0, sources: [], sessions: [], evidenceId: "r" },
        cycling: { category: "cycling", label: "骑行", sessionsCount: 0, explicitZero: true, totalMinutes: 0, totalDistanceKm: null, totalKcal: 0, estimatedKcalCount: 0, avgBpm: null, avgPaceMinPerKm: null, avgSpeedKmh: null, peakSpeedKmh: null, totalAscentM: null, avgCadenceRpm: null, avgPowerW: null, possibleDuplicates: 0, sources: [], sessions: [], evidenceId: "c" },
        other: { category: "other", label: "其他", sessionsCount: 0, explicitZero: true, totalMinutes: 0, totalDistanceKm: null, totalKcal: 0, estimatedKcalCount: 0, avgBpm: null, avgPaceMinPerKm: null, avgSpeedKmh: null, peakSpeedKmh: null, avgCadenceRpm: null, avgPowerW: null, possibleDuplicates: 0, sources: [], sessions: [], evidenceId: "o" },
      },
      diet: {
        intakeKcal: mv(1950, "kcal"),
        proteinG: mv(115, "g"),
        carbsG: mv(210, "g"),
        fatG: mv(60, "g"),
        meals: {
          breakfastKcal: mv(450, "kcal"),
          lunchKcal: mv(720, "kcal"),
          dinnerKcal: mv(680, "kcal"),
          snackKcal: mv(100, "kcal"),
        },
        recordedMealSlots: 4,
        mealsCount: 4,
        foodsCount: 8,
        missingMacroFoods: 0,
        estimatedFoods: 0,
        estimatedDays: 0,
        recordedDays: 1,
        fourMealCompleteDays: 1,
        totalDays: 1,
        completenessLabel: "完整记录",
        hasCorrectionOrConflict: false,
        sources: [],
      },
      energy: {
        activeKcal: mv(480, "kcal"),
        totalKcal: mv(2100, "kcal"),
        balanceKcal: mv(-150, "kcal"),
        displayActiveKcal: true,
        displayTotalKcal: true,
        displayBalanceKcal: true,
        isProvisional: false,
        energyStatus: "estimated",
        rejectionReasons: [],
        measuredDays: 0,
        estimatedDays: 1,
        provisionalDays: 0,
        unavailableDays: 0,
        balanceAvailableDays: 1,
        balanceClosedDays: 1,
        balanceProvisionalDays: 0,
        totalDays: 1,
        estimationCoveragePct: 100,
        provisionalCoveragePct: 0,
        availabilityPct: 100,
      },
      baselineComparison: [],
      quality: { missingItems: [], pendingReviewItems: [], anomalies: [], caveats: [] },
      charts: { trendDays: [] },
      evidenceCatalog: [],
    },
    analysis: {
      headline: "昨日睡眠低于近期基线",
      executiveSummary: "昨日睡眠低于近期基线，其余指标平稳。",
      highlights: [],
      domainSections: [],
      anomaliesAndCaveats: [],
      nextActions: ["保持规律作息，今晚提前 20 分钟准备入睡。"],
      safetyDisclaimer: "",
      citationsUsed: [],
    },
    usage: {
      aiCalled: true,
      model: "test",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHitTokens: 0,
      estimatedUsd: 0,
      pricingVersion: "v1",
      durationMs: 10,
      billingCategory: "report_daily",
    },
    cacheHit: false,
    ...overrides,
  };
}

test("Bug 01: computeLatestReplyScrollTop lands on latest turn or overflowing reply end", () => {
  // Short latest turn fits inside viewport -> pins latest turn top (shows prompt + reply)
  assert.equal(
    computeLatestReplyScrollTop({
      scrollHeight: 3200,
      clientHeight: 600,
      turnOffsetTop: 2600,
      replyBottomOffset: 2950,
    }),
    2594,
  );

  // Tall latest reply overflows viewport -> scrolls to show reply end above composer
  assert.equal(
    computeLatestReplyScrollTop({
      scrollHeight: 3600,
      clientHeight: 600,
      turnOffsetTop: 2600,
      replyBottomOffset: 3420,
      bottomPaddingPx: 18,
    }),
    2838,
  );

  // Never exceeds maxScrollTop
  assert.equal(
    computeLatestReplyScrollTop({
      scrollHeight: 1500,
      clientHeight: 600,
      turnOffsetTop: 1200,
      replyBottomOffset: 1700,
    }),
    900,
  );

  // Short chat that cannot scroll stays at 0
  assert.equal(
    computeLatestReplyScrollTop({
      scrollHeight: 500,
      clientHeight: 600,
      turnOffsetTop: 10,
      replyBottomOffset: 280,
    }),
    0,
  );
});

test("Bug 02.1: reportBrief generates concise 2-sentence data-grounded brief for daily and weekly", () => {
  const dailyLowSleep = makeBaseReport();
  dailyLowSleep.factPack.baselineComparison = [
    {
      metric: "total_minutes",
      label: "总睡眠",
      unit: "min",
      currentValue: 370,
      currentDays: 1,
      currentTotalDays: 1,
      currentEstimated: false,
      baselineMean: 430,
      baselineDays: 7,
      baselineTotalDays: 7,
      baselineEstimated: false,
      delta: -60,
      percentChange: -14,
      lowSampleWarning: false,
      direction: "down",
      sources: [],
      evidenceId: "e1",
    },
  ];
  const db = reportBrief(dailyLowSleep);
  assert.equal(db.summary, `${reportHeadline(dailyLowSleep)}。`);
  assert.equal(db.advice, "今天建议优先保证休息。");
  assert.equal(db.text, `${db.summary}${db.advice}`);
  assert.ok(!db.text.includes("。。"));

  const weeklyHighWorkout = makeBaseReport({
    reportType: "weekly",
    startDate: "2026-12-22",
    endDate: "2026-12-28",
  });
  weeklyHighWorkout.factPack.reportType = "weekly";
  weeklyHighWorkout.factPack.activity.workoutMinutes.value = 340;
  weeklyHighWorkout.analysis.headline = "本周运动量较上一周期有所增加";
  const wb = reportBrief(weeklyHighWorkout);
  assert.equal(wb.summary, "本周运动量较上一周期有所增加。");
  assert.equal(wb.advice, "下周注意安排充分的恢复时间。");

  // Missing core data -> no fabricated advice
  const emptyReport = makeBaseReport();
  emptyReport.factPack.sleep.totalMinutes.value = null;
  emptyReport.factPack.heart.avgBpm.value = null;
  emptyReport.factPack.heart.restingBpm.value = null;
  emptyReport.factPack.activity.steps.value = null;
  emptyReport.factPack.diet.intakeKcal.value = null;
  assert.equal(reportAdvice(emptyReport), "");
});

test("Bug 04.1: pie click selection toggles cleanly and signature detects data changes", () => {
  assert.equal(nextPieSelection(null, 0), 0);
  assert.equal(nextPieSelection(0, 0), null);
  assert.equal(nextPieSelection(0, 2), 2);
  assert.equal(nextPieSelection(2, null), null);
  assert.equal(nextPieSelection(null, null), null);

  const sig1 = pieDataSignature({
    series: [{ type: "pie", data: [{ name: "力量训练", value: 77.8 }, { name: "骑行", value: 38.2 }] }],
  });
  const sig2 = pieDataSignature({
    series: [{ type: "pie", data: [{ name: "力量训练", value: 77.8 }, { name: "骑行", value: 42.0 }] }],
  });
  const sig3 = pieDataSignature({
    series: [{ type: "pie", data: [{ name: "力量训练", value: 77.8 }, { name: "跑步", value: 38.2 }] }],
  });
  assert.notEqual(sig1, sig2);
  assert.notEqual(sig1, sig3);
});

test("Bug 04.2: workout ratio bar tooltip shows name, value and unit only without percentage", () => {
  assert.equal(
    formatWorkoutRatioBarTooltip({ name: "力量训练", value: 77.84 }, "分钟"),
    "力量训练 77.8 分钟",
  );
  assert.equal(
    formatWorkoutRatioBarTooltip({ name: "户外骑行", value: 420 }, "kcal"),
    "户外骑行 420 kcal",
  );
  assert.ok(!formatWorkoutRatioBarTooltip({ name: "力量训练", value: 77.8 }, "分钟").includes("%"));
});

test("Bug 06 (Demo isolation): short follow-up inherits only its own conversation topic", async () => {
  const r1 = await demoSendAiChat({ message: "帮我看看最近睡眠情况", model: "auto", conversationId: "demo-c1" });
  assert.match(r1.answer, /睡眠复盘/);

  const r2 = await demoSendAiChat({ message: "可以", model: "auto", conversationId: "demo-c1" });
  assert.match(r2.answer, /睡眠复盘/);

  const rNew = await demoSendAiChat({ message: "可以", model: "auto", conversationId: "demo-c2" });
  assert.match(rNew.answer, /综合健康速览/);
});
