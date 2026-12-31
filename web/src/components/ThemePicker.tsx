import { Monitor, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion, type Theme } from "../appearance";
import { registerGlassOverlayBack } from "./glass/overlayBack";
import LiquidSlider, { type LiquidSliderOption } from "./LiquidSlider";

const THEME_OPTIONS: LiquidSliderOption<Theme>[] = [
  { value: "light", label: "浅色模式", icon: <Sun /> },
  { value: "dark", label: "深色模式", icon: <Moon /> },
  { value: "system", label: "跟随系统", icon: <Monitor /> },
];

const MODE_META: Record<Theme, { icon: typeof Sun; label: string }> = {
  light: { icon: Sun, label: "浅色模式" },
  dark: { icon: Moon, label: "深色模式" },
  system: { icon: Monitor, label: "跟随系统" },
};

export function ThemePicker({ theme, onPick }: { theme: Theme; onPick: (v: Theme) => void }) {
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const Icon = MODE_META[theme].icon;

  const clearTimer = () => {
    if (closeTimerRef.current != null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && hostRef.current?.contains(target)) return;
      clearTimer();
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        clearTimer();
        setOpen(false);
      }
    };
    const unregisterBack = registerGlassOverlayBack(() => {
      clearTimer();
      setOpen(false);
    });
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      unregisterBack();
    };
  }, [open]);

  const handleSelect = useCallback(
    (next: Theme) => {
      onPick(next);
      clearTimer();
      if (reducedMotion) {
        setOpen(false);
        return;
      }
      // Allow the glass capsule to finish its crisp snap before morphing back into the anchor button.
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setOpen(false);
      }, 210);
    },
    [onPick, reducedMotion],
  );

  return (
    <div ref={hostRef} className={`vv-theme-anchor ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="vv-ico-btn vv-theme-trigger"
        aria-label="外观模式"
        aria-expanded={open}
        aria-haspopup="true"
        title={MODE_META[theme].label}
        tabIndex={open ? -1 : 0}
        onClick={() => {
          clearTimer();
          setOpen(true);
        }}
      >
        <Icon aria-hidden="true" />
      </button>

      <div
        className={`vv-theme-morph ${open ? "is-open" : ""}`}
        aria-hidden={!open}
      >
        {open && (
          <LiquidSlider
            ariaLabel="切换外观模式"
            variant="icon-only"
            hideDragLabel
            className="vv-theme-slider"
            options={THEME_OPTIONS}
            value={theme}
            onChange={handleSelect}
            onSelectSame={() => {
              clearTimer();
              setOpen(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
