export type AiRuntimeMode = "local" | "cloud" | "disabled";

export type AiModelMode = "auto" | "standard" | "complex";
export type AiGrant = { tool:string; metrics?:string[] };
export type AiConsent = {
  sendMessage: true;
  health?: {start:string; end:string} & ({tool:string; metric?:string} | {tools:AiGrant[]});
};


export type AiProviderStatus = "ready" | "missing_key" | "invalid_model_config";

export type AiSource = "daily_history" | "manual" | "adb" | "huawei" | "strava";

export interface AiHealthResponse {
  success: true;
  service: "ok";
  provider: "deepseek";
  providerStatus: AiProviderStatus;
  configured: boolean;
  keyConfigured: boolean;
  modelsConfigured: boolean;
  models: {
    standard: string;
    complex: string;
  };
  configurationHint?: string;
}

export interface AiUsageSummary {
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
}

export interface AiUsageResponse {
  success: true;
  usage: AiUsageSummary;
}

export interface AiToolMetadata {
  sampleCount: number;
  missingCount: number;
  coverageRate: number;
  missingRate: number;
  source: AiSource[];
  method: string;
  schemaVersion: string;
}

export type AiToolCallSummary =
  | {
      id: string;
      name: string;
      success: true;
      dateRange: { start: string; end: string };
      metadata: AiToolMetadata;
    }
  | {
      id: string;
      name: string;
      success: false;
      error: string;
      diagnostic?: string;
    };

export interface AiChatRequest {
  message: string;
  model?: AiModelMode;
  conversationId?: string;
  consent?: AiConsent;
}

export interface AiChatResponse {
  success: true;
  conversationId: string;
  answer: string;
  model: string;
  toolCalls: AiToolCallSummary[];
  usage: AiUsageSummary;
}

export interface AiLivenessResponse {
  ok: true;
}

export interface AiAuthLoginRequest {
  password: string;
  remember?: boolean;
  totp?: string;
}

export interface AiAuthLoginResponse {
  success: true;
  token: string;
  expiresAt: string;
  remember: boolean;
  totpRequired: boolean;
}

export interface AiAuthSessionResponse {
  success: true;
  authenticated: true;
  expiresAt: string;
  remember: boolean;
  dbReady: boolean;
  dbLatestDate: string | null;
}

export interface AiAuthLogoutResponse {
  success: true;
}

export interface AiBudgetLimits {
  dailyUsd: number;
  monthlyUsd: number;
  dailyMaxRequests: number;
}

export interface AiBudgetCurrent {
  dayStartIso: string;
  monthStartIso: string;
  dailyRequests: number;
  dailyAttempts: number;
  dailyEstimatedUsd: number;
  monthlyRequests: number;
  monthlyAttempts: number;
  monthlyEstimatedUsd: number;
}

export interface AiCloudDbStatus {
  ready: boolean;
  generationId: string | null;
  days: number;
  rides: number;
  latestDate: string | null;
  sha256: string | null;
  updatedAt: string | null;
  hasBackup: boolean;
}

export interface AiBudgetResponse {
  success: true;
  limits: AiBudgetLimits;
  current: AiBudgetCurrent;
  database: AiCloudDbStatus;
}

export type AiErrorKind =
  | "invalid_arguments"
  | "consent_required"
  | "unauthorized"
  | "invalid_credentials"
  | "totp_required"
  | "auth_locked"
  | "auth_not_configured"
  | "origin_forbidden"
  | "budget_exceeded"
  | "concurrency_limit"
  | "database_error"
  | "insufficient_balance"
  | "local_only"
  | "conversation_expired"
  | "conversation_busy"
  | "conversation_limit"
  | "payload_too_large"
  | "json_required"
  | "rate_limit"
  | "rate_limited"
  | "invalid_tool_protocol"
  | "authentication"
  | "missing_key"
  | "invalid_model_config"
  | "timeout"
  | "service_unreachable"
  | "upstream_error"
  | "aborted"
  | "unknown";

export interface AiErrorInfo {
  status: number;
  code: string;
  kind: AiErrorKind;
  title: string;
  message: string;
  recoverable: boolean;
  needsNewConversation?: boolean;
  retryable?: boolean;
  retryAfterSec?: number;
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  requestedMode?: AiModelMode;
  model?: string;
  toolCalls?: AiToolCallSummary[];
  usage?: AiUsageSummary;
  error?: AiErrorInfo;
  failedPrompt?: string;
  failedMode?: AiModelMode;
  failedConsent?: AiConsent;
}
