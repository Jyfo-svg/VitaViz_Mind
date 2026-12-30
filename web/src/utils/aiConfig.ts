import type { AiRuntimeMode } from "../types/ai";
import { isDemoMode } from "../demo/demoFlag";

export interface AiRuntimeConfig {
  mode: AiRuntimeMode;
  apiBase: string;
  isStaticMode: boolean;
  isCloud: boolean;
  isLocal: boolean;
  isDisabled: boolean;
  configError: string | null;
}

export interface AiEnvInput {
  VITE_DEMO_MODE?: string;
  VITE_STATIC_MODE?: string;
  VITE_AI_API_BASE?: string;
}

export function resolveAiRuntimeConfig(_env?: AiEnvInput): AiRuntimeConfig {
  return {mode:"local",apiBase:"",isStaticMode:true,isCloud:false,isLocal:true,isDisabled:false,configError:null};
}

let cachedDefaultConfig: AiRuntimeConfig | null = null;

export function getAiRuntimeConfig(): AiRuntimeConfig {
  if (!cachedDefaultConfig) {
    cachedDefaultConfig = resolveAiRuntimeConfig();
  }
  return cachedDefaultConfig;
}

