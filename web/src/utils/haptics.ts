import { callNativeHaptic, type NativeHapticKind } from "./nativeBridge";

const MIN_INTERVAL_MS: Record<NativeHapticKind, number> = {
  slider: 18,
  chart: 22,
  type: 90,
  send: 75,
};

const WEB_FALLBACK_MS: Record<NativeHapticKind, number> = {
  slider: 10,
  chart: 8,
  type: 5,
  send: 0,
};

const lastTriggerAt: Record<NativeHapticKind, number> = {
  slider: 0,
  chart: 0,
  type: 0,
  send: 0,
};

export function triggerHaptic(kind: NativeHapticKind, nowMs = Date.now()): boolean {
  if (typeof document !== "undefined" && document.hidden) return false;
  if (nowMs - lastTriggerAt[kind] < MIN_INTERVAL_MS[kind]) return false;
  lastTriggerAt[kind] = nowMs;

  if (callNativeHaptic(kind)) return true;
  if (kind === "send") return false; // Android system feedback only

  // Browser-only graceful fallback outside Android WebView (never claimed as native verification).
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    if (navigator.userActivation?.hasBeenActive === false) return false;
    try {
      return navigator.vibrate(WEB_FALLBACK_MS[kind]);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Deduplicated discrete-index haptic tracker:
 * - Fires at most once when crossing to a NEW integer index.
 * - Staying on the same index never triggers again.
 * - Never triggers on cancellation, scroll abort, or hidden page.
 */
export function touchFeedback(
  kind: NativeHapticKind = "slider",
  fire: (k: NativeHapticKind) => void = (k) => {
    triggerHaptic(k);
  },
) {
  let last: number | undefined;
  return {
    prime(index: number) {
      if (Number.isInteger(index)) last = index;
    },
    at(index: number) {
      if (!Number.isInteger(index) || last === index) return false;
      last = index;
      fire(kind);
      return true;
    },
    end(_cancel = false) {
      last = undefined;
    },
  };
}
