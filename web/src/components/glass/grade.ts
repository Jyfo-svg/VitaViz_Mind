import { useEffect, useSyncExternalStore } from "react";
import { nativeAnimationsEnabled } from "../../utils/nativeBridge";

export type GlassGrade = 0 | 1 | 2;

const STORAGE_KEY = "vv.glass.grade";
const GRADE_EVENT = "vv-glass-grade";
const REDUCED_QUERY = "(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)";

function mediaMatches(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query).matches
    : false;
}

function supportsBackdropBlur(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function"
    ? CSS.supports("backdrop-filter", "blur(2.5px)") || CSS.supports("-webkit-backdrop-filter", "blur(2.5px)")
    : true;
}

function readRequestedGrade(): GlassGrade | null {
  try {
    if (typeof document !== "undefined") {
      const attr = document.documentElement.dataset.glassGrade;
      if (attr === "0" || attr === "1" || attr === "2") return Number(attr) as GlassGrade;
    }
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "0" || stored === "1" || stored === "2") return Number(stored) as GlassGrade;
    }
  } catch {
    // Ignore storage restrictions
  }
  return null;
}

export function resolveGlassGrade(override?: GlassGrade): GlassGrade {
  if (mediaMatches(REDUCED_QUERY) || !nativeAnimationsEnabled()) return 0;
  if (!supportsBackdropBlur()) return 0;
  if (override !== undefined) return override;
  // Default production runtime tier is G1 (2.5px neutral glass, centered lift, liquid drag/click,
  // PageLink) to avoid per-frame SVG contour overhead on heavy business charts; G2 remains retained
  // and switchable via runtime preference or explicit prop.
  return readRequestedGrade() ?? 1;
}

export function setGlassGradePreference(grade: GlassGrade | null) {
  try {
    if (typeof localStorage !== "undefined") {
      if (grade === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, String(grade));
    }
  } catch {
    // Ignore storage restrictions
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(GRADE_EVENT));
  }
}

function subscribeGrade(notify: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_QUERY) : null;
  mql?.addEventListener("change", notify);
  window.addEventListener(GRADE_EVENT, notify);
  window.addEventListener("focus", notify);
  return () => {
    mql?.removeEventListener("change", notify);
    window.removeEventListener(GRADE_EVENT, notify);
    window.removeEventListener("focus", notify);
  };
}

export function useGlassGrade(override?: GlassGrade): GlassGrade {
  const grade = useSyncExternalStore<GlassGrade>(
    subscribeGrade,
    () => resolveGlassGrade(override),
    () => 1,
  );
  useEffect(() => {
    if (typeof document !== "undefined" && override === undefined) {
      document.documentElement.dataset.glassLevel = String(grade);
    }
  }, [grade, override]);
  return grade;
}
