import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { touchFeedback, triggerHaptic } from "../utils/haptics";

export interface LiquidSliderOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

export function clampSliderPos(clientX: number, rectLeft: number, rectWidth: number, count: number): number {
  if (count <= 1 || rectWidth <= 8) return 0;
  const innerWidth = rectWidth - 8;
  const raw = ((clientX - rectLeft - 4) / innerWidth) * count - 0.5;
  return Math.max(0, Math.min(count - 1, raw));
}

export function snapSliderIndex(position: number, count: number): number {
  if (count <= 1) return 0;
  return Math.max(0, Math.min(count - 1, Math.round(position)));
}

interface LiquidSliderProps<T extends string> {
  ariaLabel: string;
  options: LiquidSliderOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: "default" | "compact" | "dock" | "icon-only";
  className?: string;
}

export default function LiquidSlider<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  variant = "default",
  className = "",
}: LiquidSliderProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const feedbackRef = useRef(touchFeedback("slider"));

  const activeIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const [dragPos, setDragPos] = useState<number | null>(null);
  const [pressedIdx, setPressedIdx] = useState<number | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  const gestureRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    dragging: boolean;
    longPressed: boolean;
    cancelled: boolean;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current != null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => () => clearLongPressTimer(), []);

  const count = options.length;
  const visualPos = dragPos ?? activeIndex;
  const highlightedIdx = snapSliderIndex(visualPos, count);
  const isIconOnly = variant === "icon-only";

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const updateWidth = () => setTrackWidth(el.offsetWidth);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function locate(event: PointerEvent<HTMLDivElement>): number {
    const rect = event.currentTarget.getBoundingClientRect();
    return clampSliderPos(event.clientX, rect.left, rect.width, count);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || count <= 1) return;
    suppressClickRef.current = false;
    clearLongPressTimer();
    const pos = locate(event);
    const snapped = snapSliderIndex(pos, count);
    gestureRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
      longPressed: false,
      cancelled: false,
    };
    // Prime with current active index without buzzing on touch-down;
    // haptic fires strictly when crossing to a NEW option or clicking a different tab.
    feedbackRef.current.prime(activeIndex);
    // For icon-only selectors (Sports/Trends top bar): short tap NEVER flashes the label pill.
    // Label appears ONLY on deliberate long-press (>= 280ms) or confirmed horizontal drag.
    if (isIconOnly) {
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        const g = gestureRef.current;
        if (g && g.id === event.pointerId && !g.cancelled) {
          g.longPressed = true;
          setPressedIdx(snapped);
        }
      }, 280);
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.id !== event.pointerId || g.cancelled) return;
    const dx = Math.abs(event.clientX - g.startX);
    const dy = Math.abs(event.clientY - g.startY);

    if (!g.dragging) {
      // Yield to vertical page scrolling when vertical movement dominates
      if (dy > 8 && dy > dx * 1.15) {
        clearLongPressTimer();
        g.cancelled = true;
        setPressedIdx(null);
        setDragPos(null);
        feedbackRef.current.end(true);
        return;
      }
      if (dx < 6) return;
      clearLongPressTimer();
      g.dragging = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic tests
      }
    }

    const nextPos = locate(event);
    const snapped = snapSliderIndex(nextPos, count);
    setDragPos(nextPos);
    if (isIconOnly) {
      setPressedIdx(snapped);
    }
    feedbackRef.current.at(snapped);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.id !== event.pointerId) return;
    clearLongPressTimer();
    const wasDragging = g.dragging && !g.cancelled;
    gestureRef.current = null;
    setPressedIdx(null);
    setDragPos(null);

    if (wasDragging) {
      suppressClickRef.current = true;
      const finalIdx = snapSliderIndex(locate(event), count);
      // Only fires if finger jumped across an option boundary right on pointerup;
      // otherwise zero duplicate haptic on snap release.
      feedbackRef.current.at(finalIdx);
      feedbackRef.current.end(false);
      const nextValue = options[finalIdx]?.value;
      if (nextValue !== undefined && nextValue !== value) {
        onChange(nextValue);
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);
    } else {
      feedbackRef.current.end(g.cancelled);
    }
  }

  function handlePointerCancel() {
    clearLongPressTimer();
    gestureRef.current = null;
    setPressedIdx(null);
    setDragPos(null);
    feedbackRef.current.end(true);
  }

  function handlePointerLeave() {
    const g = gestureRef.current;
    if (g && !g.dragging) {
      clearLongPressTimer();
      gestureRef.current = null;
      setPressedIdx(null);
      feedbackRef.current.end(true);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    let nextIdx: number | null = null;
    if (event.key === "ArrowRight") nextIdx = Math.min(count - 1, activeIndex + 1);
    else if (event.key === "ArrowLeft") nextIdx = Math.max(0, activeIndex - 1);
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = count - 1;
    if (nextIdx == null || nextIdx === activeIndex) return;
    event.preventDefault();
    triggerHaptic("slider");
    onChange(options[nextIdx].value);
    buttonRefs.current[nextIdx]?.focus();
  }

  const labelCenterPx =
    trackWidth > 0 && pressedIdx != null
      ? Math.max(52, Math.min(trackWidth - 52, ((pressedIdx + 0.5) / count) * trackWidth))
      : undefined;

  return (
    <div className={`vv-slider-wrap vv-slider-${variant} ${className}`.trim()}>
      <div
        ref={trackRef}
        className={`vv-slider-track ${dragPos !== null ? "is-dragging" : ""}`}
        role="tablist"
        aria-label={ariaLabel}
        style={
          {
            "--vv-n": count,
            "--vv-at": visualPos,
          } as React.CSSProperties
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
      >
        <span className="vv-slider-thumb" aria-hidden="true" />
        {options.map((opt, idx) => {
          const selected = opt.value === value;
          const lit = idx === highlightedIdx;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={opt.label}
              tabIndex={selected ? 0 : -1}
              className={`vv-slider-btn ${lit ? "is-lit" : ""}`}
              onClick={() => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                if (opt.value !== value) {
                  triggerHaptic("slider");
                  onChange(opt.value);
                }
              }}
            >
              {opt.icon && <span className="vv-slider-ico" aria-hidden="true">{opt.icon}</span>}
              {!isIconOnly && <span className="vv-slider-text">{opt.label}</span>}
            </button>
          );
        })}
      </div>

      {isIconOnly && (
        <div className="vv-selector-slot" aria-live="polite">
          <span
            className={`vv-drag-label ${pressedIdx !== null ? "is-visible" : ""}`}
            style={labelCenterPx != null ? { left: `${labelCenterPx}px` } : undefined}
          >
            {pressedIdx !== null ? options[pressedIdx]?.label ?? "" : ""}
          </span>
        </div>
      )}
    </div>
  );
}
