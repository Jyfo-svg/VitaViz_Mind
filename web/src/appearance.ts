import {isDemoMode} from "./demo/demoFlag";
const pref=isDemoMode?"showcase.health.theme":"health.theme";
import { useSyncExternalStore } from "react";

export type Theme = "system" | "light" | "dark";

export function readTheme(): Theme {
  try {
    const value = localStorage.getItem(pref);
    if (value === "dark" || value === "light") return value;
  } catch {}
  return "system";
}

export function applyTheme(theme: Theme) {
  try {localStorage.setItem(pref,theme)} catch {}
  window.VitaVizNative?.setAppearance?.(theme);
  const systemDark=window.VitaVizNative?.systemDark?.() ?? matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && systemDark);
  const resolved = dark ? "dark" : "light";
  if (document.documentElement.dataset.theme === resolved) return;
  document.documentElement.dataset.theme = resolved;
  window.dispatchEvent(new Event("healthappearance"));
}

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const subscribe = (notify: () => void) => {
  motion.addEventListener("change", notify);
  return () => motion.removeEventListener("change", notify);
};
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => motion.matches);
applyTheme(readTheme());
window.addEventListener("vv-system-theme",()=>applyTheme(readTheme()));

const subscribeTheme = (notify: () => void) => {
  window.addEventListener("healthappearance", notify);
  return () => window.removeEventListener("healthappearance", notify);
};
export const useDarkTheme = () => useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme === "dark");
