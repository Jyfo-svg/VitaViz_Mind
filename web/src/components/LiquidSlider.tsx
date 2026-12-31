import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { touchFeedback, triggerHaptic } from "../utils/haptics";
import { useGlassGrade, type GlassGrade } from "./glass/grade";
import { createIconOptics } from "./glass/optics";
import {
  CLICK_TRANSITION_MS,
  DRAG_SETTLE_MS,
  clickCurve,
  dragSpring,
  type PageLinkController,
  type SelectorPhase,
  type TransitionMode,
} from "./glass/pageLink";

export interface LiquidSliderOption<T extends string = string> {
  value: T;
  label: string;
  content?: ReactNode;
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
  onSelectSame?: () => void;
  variant?: "default" | "compact" | "dock" | "icon-only";
  hideDragLabel?: boolean;
  className?: string;
  link?: PageLinkController;
  grade?: GlassGrade;
}

export default function LiquidSlider<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  onSelectSame,
  variant = "default",
  hideDragLabel = false,
  className = "",
  link,
  grade: gradeOverride,
}: LiquidSliderProps<T>) {
  const grade = useGlassGrade(gradeOverride);
  const trackRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const committed = Math.max(0, options.findIndex((o) => o.value === value));
  const latest = useRef({ options, onChange, onSelectSame, committed, link });
  const sync = useRef<(index: number) => void>(() => {});
  const count = options.length;
  const suppressed = useRef(false);
  const isIconOnly = variant === "icon-only";

  useLayoutEffect(() => {
    latest.current = { options, onChange, onSelectSame, committed, link };
    sync.current(committed);
  }, [options, onChange, onSelectSame, committed, link]);

  useLayoutEffect(() => {
    const el = trackRef.current;
    const lens = bubbleRef.current;
    if (!el || !lens) return;
    const highlight = lens.querySelector<HTMLElement>(".vv-slider-shine");
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>("button.vv-slider-btn"));
    const feel = touchFeedback("slider");
    const controller = new AbortController();
    const { signal } = controller;

    let committedIdx = latest.current.committed;
    let target = committedIdx;
    let pos = committedIdx;
    let lift = 0;
    let skew = 0;
    let pending = pos;
    let phase: SelectorPhase = "idle";
    let mode: TransitionMode = "idle";
    let commitFrom: number | null = null;
    let commitTo: number | null = null;
    let settleProgress = 1;
    let width = 0;
    let height = 0;
    let cell = 1;
    let preview = -1;
    let timer = 0;
    let frame = 0;
    let lastX = 0;
    let lastTime = 0;
    let speed = 0;
    let lastShine = "";
    let g: { id: number; x: number; y: number; left: number; width: number; drag: boolean; capture: HTMLElement } | null = null;
    let icons: ReturnType<typeof createIconOptics> | undefined;

    const clamp = (n: number, limit = 1) => Math.min(limit, Math.max(-limit, n));
    const setPhase = (next: SelectorPhase) => {
      phase = next;
      if (el.dataset.state !== next) el.dataset.state = next;
    };

    function showTip(i: number) {
      if (!tipRef.current) return;
      const s = tipRef.current;
      s.textContent = latest.current.options[i]?.label ?? "";
      s.style.left = Math.max(56, Math.min(width - 56, ((i + 0.5) * width) / Math.max(1, count))) + "px";
      s.classList.add("is-visible");
    }

    function clearTransition() {
      mode = "idle";
      commitFrom = null;
      commitTo = null;
      settleProgress = 1;
    }

    function paint(next: number, pressure = 0, stretch = 0) {
      pos = next;
      lift = grade ? pressure : 0;
      skew = grade ? stretch : 0;
      const sx = 1 + Math.min(0.11, 11 / cell) * lift + 0.045 * Math.abs(skew);
      const sy = 1 + 0.15 * lift - 0.042 * Math.abs(skew);
      const dx = cell * pos;
      // Centered floating expansion: translateY stays strictly 0 so the capsule's
      // vertical center always aligns with the track centerline.
      lens!.style.transform = `translate3d(${dx}px,0px,0) scale(${sx},${sy})`;
      if (highlight) {
        const shineVal = Math.max(0, Math.min(1, lift)).toFixed(3);
        if (shineVal !== lastShine) {
          highlight.style.opacity = shineVal;
          lastShine = shineVal;
        }
      }
      icons?.paint(4 + dx - (cell * (sx - 1)) / 2, 4 - (height * (sy - 1)) / 2, cell * sx, height * sy, lift);
      const idx = snapSliderIndex(g?.drag ? pos : target, count);
      if (idx !== preview) {
        buttons.forEach((b, i) => b.classList.toggle("is-lit", idx === i));
        preview = idx;
      }
      if (
        g?.drag &&
        tipRef.current &&
        (!tipRef.current.classList.contains("is-visible") ||
          tipRef.current.textContent !== latest.current.options[idx]?.label)
      ) {
        showTip(idx);
      }
      latest.current.link?.update({
        committedIndex: committedIdx,
        previewIndex: idx,
        dragProgress: pos,
        phase,
        mode,
        lift,
        commitFrom,
        commitTo,
        settleProgress,
      });
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(timer);
      tipRef.current?.classList.remove("is-visible");
      const old = g;
      g = null;
      if (old && old.capture.hasPointerCapture(old.id)) {
        try {
          old.capture.releasePointerCapture(old.id);
        } catch {
          // Ignore synthetic capture errors
        }
      }
      return old;
    }

    function cancel() {
      if (stop()) suppressed.current = true;
      feel.end(true);
      clearTransition();
      target = committedIdx;
      setPhase("idle");
      paint(committedIdx);
    }

    // Controlled acknowledgements keep running animations smooth.
    sync.current = (i) => {
      if (committedIdx === i) return;
      committedIdx = i;
      if (g || target !== i) cancel();
    };

    // Fast, smooth unified click/tap transition (165ms): glides capsule from its live visual
    // position and fades in target content cleanly without horizontal slide or Logo preview.
    function clickTo(i: number) {
      stop();
      if (!buttons[i]) return cancel();
      const from = pos;
      const prevCommitted = committedIdx;
      const changed = i !== prevCommitted;
      target = i;

      if (!grade || document.hidden) {
        clearTransition();
        if (changed) {
          triggerHaptic("slider");
          latest.current.onChange(latest.current.options[i].value);
        }
        setPhase("idle");
        paint(target);
        if (i !== committedIdx) frame = requestAnimationFrame(() => cancel());
        return;
      }

      if (!changed && Math.abs(from - i) < 0.01 && lift < 0.02) {
        cancel();
        latest.current.onSelectSame?.();
        return;
      }

      let start = -1;
      const startLift = lift;
      setPhase("clicking");
      mode = "click";
      commitFrom = changed ? prevCommitted : null;
      commitTo = changed ? i : null;
      settleProgress = 0;
      // Synchronously prepare content entry before React commits so there is zero white flash.
      paint(from, startLift, 0);
      if (changed) {
        triggerHaptic("slider");
        latest.current.onChange(latest.current.options[i].value);
      } else {
        latest.current.onSelectSame?.();
      }

      function tickClick(now: number) {
        if (start < 0) start = now;
        const t = Math.max(0, now - start);
        if (t >= CLICK_TRANSITION_MS || committedIdx !== target) return cancel();
        const u = Math.min(1, t / CLICK_TRANSITION_MS);
        const eased = clickCurve(t);
        settleProgress = u;
        const nextPos = from + (i - from) * eased;
        const dir = Math.sign(i - from);
        const arc = Math.sin(Math.PI * u);
        const breath = changed ? Math.max(startLift * (1 - u), arc * 0.46) : startLift * (1 - u);
        paint(nextPos, breath, dir * arc * 0.28);
        frame = requestAnimationFrame(tickClick);
      }
      frame = requestAnimationFrame(tickClick);
    }

    // Drag release: underdamped spring (340ms) unifying capsule overshoot and 2D page settle.
    function releaseDrag(i: number) {
      stop();
      if (!buttons[i]) return cancel();
      const from = pos;
      let start = -1;
      const prevCommitted = committedIdx;
      const changed = i !== prevCommitted;
      const amplitude = Math.max(lift, 0.82);
      const velocity = skew;
      target = i;

      if (!grade || document.hidden) {
        clearTransition();
        if (changed) {
          latest.current.onChange(latest.current.options[i].value);
        }
        setPhase("idle");
        paint(target);
        if (i !== committedIdx) frame = requestAnimationFrame(() => cancel());
        return;
      }

      setPhase("released");
      mode = "drag";
      if (changed) {
        commitFrom = prevCommitted;
        commitTo = i;
        settleProgress = 0;
        // Prepare linked viewport synchronously BEFORE React commits the new tab/panel
        // so the incoming page starts hidden and cross-dissolves cleanly from the preview icon.
        paint(from, amplitude, velocity);
        latest.current.onChange(latest.current.options[i].value);
      } else {
        commitFrom = null;
        commitTo = null;
        settleProgress = 1;
      }

      function tick(now: number) {
        if (start < 0) start = now;
        const t = Math.max(0, now - start);
        if (t >= DRAG_SETTLE_MS || committedIdx !== target) return cancel();
        if (t >= 143) setPhase("returning");
        const response = dragSpring(t);
        settleProgress = Math.min(1, Math.max(0, response));
        const travel = clamp((i - from) * cell * (response - 1), response <= 1 ? cell * count : 4);
        const kick = 2.6 * velocity * Math.sin(t / 44) * Math.exp(-t / 98);
        const px = Math.max(-3, Math.min((count - 1) * cell + 3, i * cell + travel + kick));
        const relax = 1 - dragSpring(Math.max(0, t - 65) * 1.24);
        paint(px / cell, amplitude * relax, velocity * Math.exp(-t / 70) - 0.42 * Math.sin(t / 39) * Math.exp(-t / 170));
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }

    function measure() {
      const nextW = el!.offsetWidth || el!.getBoundingClientRect().width;
      const nextH = el!.offsetHeight || el!.getBoundingClientRect().height;
      if (nextW <= 8) return;
      if (width === nextW && height === nextH - 8) return;
      width = nextW;
      height = Math.max(1, nextH - 8);
      cell = Math.max(1, (width - 8) / Math.max(count, 1));
      icons?.dispose();
      icons = undefined;
      if (grade === 2 && (variant === "dock" || variant === "icon-only")) {
        icons = createIconOptics(el!);
      }
      cancel();
    }

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);

    const at = (x: number) => clampSliderPos(x, g!.left, g!.width, count);
    function follow(now: number) {
      frame = 0;
      if (!g?.drag) return;
      const dt = Math.max(1, now - lastTime);
      const v = clamp((pending * cell - lastX) / dt / 0.84);
      speed = v * 0.61 + speed * 0.39;
      lastTime = now;
      lastX = pending * cell;
      if (Math.abs(speed) < 0.014) speed = 0;
      paint(pending, 1, speed);
      if (speed) frame = requestAnimationFrame(follow);
    }

    const passive = { signal, passive: true } as const;
    el.addEventListener(
      "pointerdown",
      (e) => {
        if (g || !e.isPrimary || e.button !== 0 || count <= 1) return;
        suppressed.current = false;
        stop();
        clearTransition();
        const capture = (e.target as Element).closest("button") ?? el;
        const rect = el.getBoundingClientRect();
        g = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          left: rect.left,
          width: rect.width || width,
          drag: false,
          capture,
        };
        if (e.isTrusted) {
          try {
            capture.setPointerCapture(e.pointerId);
          } catch {
            // Allow graceful continuation if capture is unavailable
          }
        }
        feel.prime(committedIdx);
        setPhase("pressed");
        const start = performance.now();
        const fromLift = lift;
        speed = 0;
        lastX = pos * cell;
        lastTime = start;
        paint(pos, fromLift, 0);
        function raise(now: number) {
          frame = 0;
          if (!g || g.drag) return;
          const t = Math.min(1, Math.max(0, (now - start) / 115));
          paint(pos, fromLift + (0.93 - fromLift) * (1 - (1 - t) ** 3));
          if (t < 1) frame = requestAnimationFrame(raise);
        }
        if (grade) frame = requestAnimationFrame(raise);
        if (tipRef.current) {
          timer = window.setTimeout(() => {
            if (g) showTip(snapSliderIndex(at(g.x), count));
          }, 280);
        }
      },
      passive,
    );

    el.addEventListener(
      "pointermove",
      (e) => {
        if (!g || g.id !== e.pointerId) return;
        if (!g.drag) {
          const dx = Math.abs(e.clientX - g.x);
          const dy = Math.abs(e.clientY - g.y);
          if (dy > 8 && dy > dx * 1.15) return cancel();
          if (dx < 6) return;
          clearTimeout(timer);
          cancelAnimationFrame(frame);
          frame = 0;
          g.drag = true;
          mode = "drag";
          setPhase("dragging");
        }
        pending = at(e.clientX);
        feel.at(snapSliderIndex(pending, count));
        if (!frame) frame = requestAnimationFrame(follow);
      },
      passive,
    );

    el.addEventListener(
      "pointerup",
      (e) => {
        if (!g || g.id !== e.pointerId) return;
        const end = at(e.clientX);
        const idx = snapSliderIndex(end, count);
        const drag = stop()!.drag;
        if (drag) {
          suppressed.current = true;
          feel.at(idx);
          paint(end, 1, speed);
        }
        feel.end(false);
        if (drag) {
          releaseDrag(idx);
        } else {
          // Wait for native click on button; if tap ended on padding, relax smoothly.
          frame = requestAnimationFrame(() => clickTo(committedIdx));
        }
      },
      passive,
    );

    for (const name of ["pointercancel", "lostpointercapture"] as const) {
      el.addEventListener(
        name,
        (e) => {
          if (g?.id === e.pointerId) cancel();
        },
        passive,
      );
    }

    el.addEventListener(
      "click",
      (e) => {
        const button = (e.target as Element).closest("button.vv-slider-btn") as HTMLButtonElement | null;
        if (!button || g) return;
        if (e.detail && suppressed.current) {
          suppressed.current = false;
          return;
        }
        suppressed.current = false;
        stop();
        const idx = buttons.indexOf(button);
        if (idx >= 0) clickTo(idx);
      },
      { signal },
    );

    el.addEventListener(
      "keydown",
      (e) => {
        const map: Record<string, number> = {
          ArrowLeft: committedIdx - 1,
          ArrowRight: committedIdx + 1,
          Home: 0,
          End: count - 1,
        };
        const idx = map[e.key];
        if (idx == null) return;
        e.preventDefault();
        stop();
        clearTransition();
        const next = snapSliderIndex(idx, count);
        buttons[next]?.focus();
        clickTo(next);
      },
      { signal },
    );

    window.addEventListener("blur", cancel, { signal });
    window.addEventListener("pagehide", cancel, { signal });
    document.addEventListener("visibilitychange", cancel, { signal });

    return () => {
      controller.abort();
      ro.disconnect();
      icons?.dispose();
      sync.current = () => {};
      if (stop()) suppressed.current = true;
      feel.end(true);
    };
  }, [count, grade, variant]);

  return (
    <div
      className={`vv-slider-wrap vv-slider-${variant} ${className}`.trim()}
      data-grade={grade}
    >
      <div
        ref={trackRef}
        className="vv-slider-track"
        role="tablist"
        aria-label={ariaLabel}
        data-state="idle"
        style={{ "--vv-n": count } as CSSProperties}
      >
        <div ref={bubbleRef} className="vv-slider-bubble" aria-hidden="true">
          <span className="vv-slider-shine" />
        </div>
        {options.map((opt, idx) => {
          const selected = idx === committed;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={opt.label}
              tabIndex={selected ? 0 : -1}
              className={`vv-slider-btn ${selected ? "is-lit" : ""}`}
            >
              {opt.icon && (
                <span className="vv-slider-ico" aria-hidden="true">
                  {opt.icon}
                </span>
              )}
              {!isIconOnly && <span className="vv-slider-text">{opt.content ?? opt.label}</span>}
            </button>
          );
        })}
      </div>

      {isIconOnly && !hideDragLabel && (
        <div className="vv-selector-slot" aria-live="polite">
          <span ref={tipRef} className="vv-drag-label" />
        </div>
      )}
    </div>
  );
}
