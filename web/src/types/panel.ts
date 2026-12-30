import type { AiHealthResponse, AiErrorInfo, AiAuthSessionResponse } from "./ai";

export interface HealthAiStatusState {
  loading: boolean;
  health: AiHealthResponse | null;
  error: AiErrorInfo | null;
}

export interface CloudAuthState {
  checking: boolean;
  authenticated: boolean;
  session: AiAuthSessionResponse | null;
  notice: string | null;
  serverReachable: boolean | null;
}

