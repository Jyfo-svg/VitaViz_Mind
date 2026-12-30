import { SEND_MOTION } from "./aiTurnMotion";
declare const __VV_VERSION_NAME__: string;
declare const __VV_VERSION_CODE__: number;
export type NativeHapticKind = "slider" | "chart" | "type" | "send";

export interface NativeImeState {
  visible: boolean;
  height: number;
  animating: boolean;
}

export interface BiometricStatus {
  available: boolean;
  enrolled: boolean;
  enabled: boolean;
  hasSession: boolean;
  expiresAt: string | null;
  reason: string;
}

interface VitaVizNativeApi {
  haptic?: (kind: string) => void;
  animationsEnabled?: () => boolean;
  getImeState?: () => string;
  consumePendingReportIntent?: () => string;
  setAppearance?: (mode:string)=>void;
  systemDark?: ()=>boolean;
  setModalOverlay?: (active: boolean) => void;
}

export interface NativeOpenReportIntent {
  type: "daily" | "weekly";
  date?: string;
}

export interface NativeSafeInsets {
  top: number;
  bottom: number;
}

declare global {
  interface Window {
    VitaVizNative?: VitaVizNativeApi;
    __vvNativeIme?: (state: NativeImeState) => void;
    __vvNativeInsets?: (insets: NativeSafeInsets) => void;
    __vvNativeResume?: () => void;
    __vvOpenReport?: (payload: NativeOpenReportIntent) => void;
  }
}

const DEFAULT_IME: NativeImeState = { visible: false, height: 0, animating: false };
const DEFAULT_BIO: BiometricStatus = {
  available: false,
  enrolled: false,
  enabled: false,
  hasSession: false,
  expiresAt: null,
  reason: "web_unavailable",
};

let currentIme: NativeImeState = { ...DEFAULT_IME };
const imeListeners = new Set<(state: NativeImeState) => void>();
const resumeListeners = new Set<() => void>();
const openReportListeners = new Set<(intent: NativeOpenReportIntent) => void>();
let queuedReportIntent: NativeOpenReportIntent | null = null;
let bridgeInitialized = false;

function getNative(): VitaVizNativeApi | undefined {
  if (typeof window === "undefined") return undefined;
  return window.VitaVizNative;
}

export function isNativeAndroidHost(): boolean {
  return Boolean(getNative());
}

function applyImeDataset(state: NativeImeState) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.ime = state.visible ? "open" : "closed";
  const offset = `${Math.max(0, state.height).toFixed(1)}px`;
  document.documentElement.style.setProperty("--vv-ime-height", offset);
  const css = document.documentElement.style;
  css.setProperty("--vv-ime-offset", offset);
  // Reveal in the last stretch of the closing IME. Never run a second timed transition.
  const hidden = state.visible ? Math.min(1, state.height / SEND_MOTION.dockRevealHeight) : 0;
  css.setProperty("--vv-dock-opacity", String(1 - hidden));
  css.setProperty("--vv-dock-shift", (hidden * 120) + "%");
}

export function initNativeBridge() {
  if (typeof window === "undefined" || bridgeInitialized) return;
  bridgeInitialized = true;

  // Native insets already include the navigation bar. A browser that shrinks
  // its visual viewport can report the same occlusion: CSS takes only the max.
  const viewport = window.visualViewport;
  if (viewport) {
    const syncGap = () => {
      const gap = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      document.documentElement.style.setProperty("--vv-viewport-gap", gap + "px");
    };
    viewport.addEventListener("resize", syncGap);
    viewport.addEventListener("scroll", syncGap);
    window.addEventListener("resize", syncGap);
    syncGap();
  }

  window.__vvNativeIme = (next: NativeImeState) => {
    const normalized: NativeImeState = {
      visible: Boolean(next?.visible),
      height: typeof next?.height === "number" && Number.isFinite(next.height) ? Math.max(0, next.height) : 0,
      animating: Boolean(next?.animating),
    };
    const visibilityChanged = normalized.visible !== currentIme.visible;
    currentIme = normalized;
    applyImeDataset(normalized);
    // Notify React subscribers ONLY when visibility flips so 120fps height frames never trigger React re-renders!
    if (visibilityChanged) {
      for (const fn of imeListeners) fn(normalized);
    }
  };

  window.__vvNativeInsets = (insets: NativeSafeInsets) => {
    if (typeof document === "undefined") return;
    const top = typeof insets?.top === "number" && Number.isFinite(insets.top) ? Math.max(0, insets.top) : 0;
    const bottom = typeof insets?.bottom === "number" && Number.isFinite(insets.bottom) ? Math.max(0, insets.bottom) : 0;
    document.documentElement.style.setProperty("--vv-safe-top", `${top.toFixed(1)}px`);
    document.documentElement.style.setProperty("--vv-safe-bottom", `${bottom.toFixed(1)}px`);
  };


  window.__vvNativeResume = () => {
    for (const fn of resumeListeners) fn();
  };

  window.__vvOpenReport = (payload: NativeOpenReportIntent) => {
    const normalized: NativeOpenReportIntent = {
      type: payload?.type === "weekly" ? "weekly" : "daily",
      date: typeof payload?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.date) ? payload.date : undefined,
    };
    if (openReportListeners.size === 0) {
      queuedReportIntent = normalized;
      return;
    }
    for (const fn of openReportListeners) fn(normalized);
  };

  const native = getNative();
  if (native?.consumePendingReportIntent) {
    try {
      const raw = native.consumePendingReportIntent();
      if (raw && raw !== "{}") {
        const parsed = JSON.parse(raw) as Partial<NativeOpenReportIntent>;
        if (parsed.type === "daily" || parsed.type === "weekly") {
          queuedReportIntent = {
            type: parsed.type,
            date: typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : undefined,
          };
        }
      }
    } catch {
      // Ignore malformed intent payload
    }
  }
  if (native?.getImeState) {
    try {
      const parsed = JSON.parse(native.getImeState()) as NativeImeState;
      window.__vvNativeIme(parsed);
    } catch {
      applyImeDataset(DEFAULT_IME);
    }
  } else {
    applyImeDataset(DEFAULT_IME);
  }
}

export function getImeStateSnapshot(): NativeImeState {
  initNativeBridge();
  return currentIme;
}

export function subscribeNativeIme(listener: (state: NativeImeState) => void): () => void {
  initNativeBridge();
  imeListeners.add(listener);
  listener(currentIme);
  return () => {
    imeListeners.delete(listener);
  };
}

export function subscribeNativeResume(listener: () => void): () => void {
  initNativeBridge();
  resumeListeners.add(listener);
  return () => {
    resumeListeners.delete(listener);
  };
}

export function subscribeNativeOpenReport(
  listener: (intent: NativeOpenReportIntent) => void,
): () => void {
  initNativeBridge();
  openReportListeners.add(listener);
  if (queuedReportIntent) {
    const pending = queuedReportIntent;
    queuedReportIntent = null;
    listener(pending);
  }
  return () => {
    openReportListeners.delete(listener);
  };
}

export function getBiometricStatus() { return { ...DEFAULT_BIO }; }

export function nativeAnimationsEnabled(): boolean {
  try { return getNative()?.animationsEnabled?.() !== false; }
  catch { return true; }
}

export function callNativeHaptic(kind: NativeHapticKind): boolean {
  const native = getNative();
  if (!native?.haptic) return false;
  try {
    native.haptic(kind);
    return true;
  } catch {
    return false;
  }
}

export function setNativeModalOverlay(active: boolean): void {
  const native = getNative();
  try {
    native?.setModalOverlay?.(active);
  } catch {
    // Ignore on non-Android hosts
  }
}

