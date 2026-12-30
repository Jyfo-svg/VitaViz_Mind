export type MetricQuality =
  | "measured"
  | "observed"
  | "partial"
  | "estimated"
  | "unknown"
  | "pending_review";

export type FieldRouteMode =
  | "official"
  | "compare"
  | "prefer_hc"
  | "prefer_estimated";

export type EnergyModelVariant = "off" | "frozen" | "refit";

export type DualEnergyModelId = "v3b_cycling" | "46d2c_refit" | "46d2c_frozen" | "none";

export type DualEnergyStatus =
  | "estimated"
  | "activity_only_pending_bmr"
  | "rejected"
  | "pending"
  | "off";

export type FitRideSegmentRecord = {
  rideId: string;
  cloudId?: string | null;
  date: string;
  fitSha256?: string | null;
  startMs: number;
  endMs: number;
  km: number | null;
  movingMin: number | null;
  elapsedMin: number | null;
  ascentM: number | null;
  kcal: number | null;
  avgHr: number | null;
  maxHr?: number | null;
  powerAvgW?: number | null;
  moveIntervals: [number, number][];
  longPauses?: [number, number][];
  segmentSource: "fit_1hz" | "hc_session_no_pause_fallback";
};

export type DualEnergyDayView = {
  date: string;
  dayType: "ride" | "non_ride" | "pending";
  activeModel: DualEnergyModelId;
  energyStatus: DualEnergyStatus;
  activeKcal: number | null;
  restingKcal: number | null;
  totalKcal: number | null;
  nonRideBaselineKcal: number | null;
  rideNetIncrementKcal: number | null;
  restingSource: string | null;
  restingVersion: number | null;
  hrSource: "fit_session" | "hc_watch_in_move" | "hc_full_day_4q" | "missing";
  fitRideIds: string[];
  suppressedHcRideKcal: number;
  comparisons: {
    v3b: { activeKcal: number | null; totalKcal: number | null; rideNetKcal: number | null };
    v3a: { activeKcal: number | null; totalKcal: number | null; rideNetKcal: number | null };
    v2: { activeKcal: number | null; totalKcal: number | null; rideNetKcal: number | null };
  };
  prospective: boolean;
  referenceStatus: "pending_reference" | "matured_independent_reference" | "not_applicable";
  reasons: string[];
  modelAssets: {
    v3Sha256: string;
    v2Sha256: string;
    active46dModelsSha256: string;
    authorizationPhase: string;
    autoRefitEnabled: false;
  };
  computedAt: string;
};

export type RideState = "ride" | "pending" | "confirmed_nonride";

export type EnergyStatus = "estimated" | "ride" | "off" | "rejected" | "pending";

export type StepCoverageGrade =
  | "complete_day"
  | "observed_closed_day"
  | "partial_day"
  | "missing";

export type HrCoverageGrade =
  | "full_day_4q"
  | "sparse_observed"
  | "partial_window"
  | "conflict"
  | "missing";

export type HcFieldMeta = {
  source: string;
  quality: MetricQuality;
  estimated: boolean;
  routeMode: FieldRouteMode;
  modelVariant?: EnergyModelVariant | DualEnergyModelId | null;
  coverageNote?: string | null;
  updatedAt?: string | null;
};

export type HcShadowFieldDiff = {
  field: string;
  officialValue: number | string | null;
  officialSource: string | null;
  hcValue: number | string | null;
  hcSource: string;
  hcQuality: MetricQuality;
  estimated: boolean;
  delta: number | null;
  routeMode: FieldRouteMode;
  activeChoice: "official" | "hc" | "estimated";
};

export type HcRestReference = {
  version: number;
  firstDay: string;
  lastDay: string;
  confirmedOn: string;
  source: string;
  kcal: number;
  scope: "comparisonOnly";
  userCustom?: boolean;
  noAutoExpiry?: boolean;
};

export type HcSessionView = {
  recordId: string;
  origin: string;
  start: string;
  end: string;
  startTime: string;
  exerciseCode: number | null;
  rawType: string | null;
  resolvedType: string | null;
  suggestedType: string | null;
  identityMethod: string;
  needsReview: boolean;
  userConfirmed: boolean;
  matchedRideId: string | null;
  matchedRideSource: string | null;
  durationMinutes: number;
  distanceKm: number | null;
  avgBpm: number | null;
  maxBpm: number | null;
  hrMode: "session" | "window" | "none";
  rawWindowKcal: number | null;
  estimatedSessionKcal: number | null;
  quality: MetricQuality;
};

export type HcDayMeta = {
  date: string;
  hasHcData: boolean;
  lastReceivedAt: string | null;
  syncModes: string[];
  restingStatus?: string;
  queryClosedCore: boolean;
  queryGaps: string[];
  stepCoverageGrade: StepCoverageGrade;
  hrCoverageGrade: HrCoverageGrade;
  hrQuarters: number;
  hrObservedMinutes: number;
  sleepClosed: boolean;
  sleepMainOk: boolean;
  sleepTotalOk: boolean;
  rideState: RideState;
  energyStatus: EnergyStatus;
  modelVariant: EnergyModelVariant;
  modelSha256: string | null;
  predictionCutoff: string | null;
  rejectionReasons: string[];
  estimatedActiveKcal: number | null;
  estimatedTotalKcal: number | null;
  observedActiveWindowKcal: number | null;
  outsideActiveKcal: number | null;
  localWorkoutWindowKcal: number | null;
  restReference: HcRestReference | null;
  pendingReviewWorkouts: HcSessionView[];
  sessions: HcSessionView[];
  diffs: HcShadowFieldDiff[];
  activeRoutes: Record<string, FieldRouteMode>;
  dualEnergy?: DualEnergyDayView | null;
};

export type HcFieldCapabilityEntry = {
  field: string;
  domain: string;
  label: string;
  tier: "A" | "B" | "C" | "D";
  switchable: boolean;
  currentMode: FieldRouteMode;
  hcSource: string;
  fallbackSource: string;
  semanticsNote: string;
};

export type HcReconcileRecord = {
  id: number;
  date: string;
  recordedAt: string;
  firstHcReceivedAt: string | null;
  latestHcReceivedAt: string | null;
  energyStatus: EnergyStatus;
  modelVariant: EnergyModelVariant;
  hcSnapshot: Record<string, number | string | null>;
  adbSnapshot: Record<string, number | string | null>;
  diffs: Record<string, number | null>;
  energyDiff: {
    officialActiveKcal: number | null;
    estimatedActiveKcal: number | null;
    activeDelta: number | null;
    officialTotalKcal: number | null;
    estimatedTotalKcal: number | null;
    totalDelta: number | null;
  };
  notes: string | null;
};

export type HcStatusSummary = {
  ready: boolean;
  version: string;
  modelVariant: EnergyModelVariant;
  modelsSha256: string;
  manifestSha256: string;
  receiptCount: number;
  rawRecordCount: number;
  coveredDays: number;
  latestCoveredDate: string | null;
  latestReceivedAt: string | null;
  chainDepth: number;
  cursorGapCount: number;
  energyStates: Record<string, number>;
  routeSummary: Record<FieldRouteMode, number>;
  pendingWorkoutReviews: number;
  reconcileCount: number;
  restVersions: HcRestReference[];
  usbAuthConfigured: boolean;
  httpsDirectConfigured: boolean;
  dualEnergy?: {
    enabled: boolean;
    cyclingPrimary: "V3-B";
    nonRidingPrimary: string;
    comparisonModels: string[];
    v3Sha256: string;
    v2Sha256: string;
    autoRefitEnabled: false;
    trackedDays: number;
    ridingDays: number;
    prospectiveDays: number;
  };
};

export type HcAdminEvent =
  | {
      eventId: string;
      action: "activate_model";
      variant: EnergyModelVariant;
      note?: string;
    }
  | {
      eventId: string;
      action: "set_field_route";
      field: string;
      mode: FieldRouteMode;
      note?: string;
    }
  | {
      eventId: string;
      action: "review_nonride";
      date: string;
      decision: "confirmed_nonride" | "revoke";
      knownAt: string;
      stravaComplete: boolean;
      noExternalRide: boolean;
      evidence: string;
    }
  | {
      eventId: string;
      action: "confirm_workout_type";
      recordId: string;
      origin: string;
      confirmedType: string;
      note?: string;
    }
  | {
      eventId: string;
      action: "upsert_rest_version";
      version: number;
      firstDay: string;
      lastDay: string;
      confirmedOn: string;
      source: string;
      kcal: number;
    }
  | {
      eventId: string;
      action: "record_reconcile";
      date: string;
      note?: string;
    }
  | {
      eventId: string;
      action: "recompute_days";
      dates: string[];
      note?: string;
    }
  | {
      eventId: string;
      action: "register_fit_segments";
      segments: FitRideSegmentRecord[];
      note?: string;
    }
  | {
      eventId: string;
      action: "prune_retired_fields";
      note?: string;
    };
