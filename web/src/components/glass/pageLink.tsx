import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { setChartTransitionBusy } from "./chartQueue";

export type SelectorPhase = "idle" | "pressed" | "dragging" | "released" | "returning" | "clicking";
export type TransitionMode = "idle" | "drag" | "click";

export interface PageLinkOption {
  value: string;
  label: string;
  icon?: ReactNode;
}

export interface GestureState {
  committedIndex: number;
  previewIndex: number;
  dragProgress: number;
  phase: SelectorPhase;
  mode: TransitionMode;
  lift: number;
  commitFrom: number | null;
  commitTo: number | null;
  settleProgress: number;
}

export interface PreviewItemFrame {
  x: number;
  opacity: number;
  scale: number;
}

export interface StageFrames {
  contentX: number;
  contentOpacity: number;
  contentScale: number;
  previewVisible: boolean;
  items: PreviewItemFrame[];
}

export const CLICK_TRANSITION_MS = 165;
export const DRAG_SETTLE_MS = 340;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const clamp01 = (n: number) => clamp(n, 0, 1);
export const easeOutCubic = (t: number) => 1 - (1 - clamp01(t)) ** 3;

// Analytic underdamped spring for drag release & overshoot recovery (peak ~145ms, settles at 340ms).
export function dragSpring(ms: number): number {
  if (ms >= DRAG_SETTLE_MS) return 1;
  const t = Math.max(0, ms) / 46;
  return 1 - Math.exp(-0.83 * t) * (Math.cos(t) + 0.83 * Math.sin(t));
}

// Crisp, zero-lag curve for direct clicks/taps (190ms): subtle organic glide without forced preview delay.
export function clickCurve(ms: number): number {
  if (ms >= CLICK_TRANSITION_MS) return 1;
  const u = clamp01(ms / CLICK_TRANSITION_MS);
  return 1 - (1 - u) ** 3 * (1 - 0.14 * u);
}

export function computeStageFrames(state: GestureState, count: number, spanPx: number): StageFrames {
  const empty: PreviewItemFrame[] = Array.from({ length: count }, () => ({ x: 0, opacity: 0, scale: 0.9 }));
  if (count <= 1 || state.phase === "idle" || state.phase === "pressed") {
    return { contentX: 0, contentOpacity: 1, contentScale: 1, previewVisible: false, items: empty };
  }

  const span = Math.max(120, spanPx);
  const { committedIndex, dragProgress, phase, mode, commitFrom, commitTo, settleProgress } = state;

  // 1. Direct click / tap / keyboard transition (165ms):
  // Pure opacity fade-in only — zero horizontal slide, zero Logo transition overlay,
  // zero scale/3D/tilt. Capsule glides smoothly while target content fades in cleanly.
  if (phase === "clicking" || (mode === "click" && commitTo !== null && commitFrom !== null && commitTo !== commitFrom)) {
    const u = easeOutCubic(settleProgress);
    return {
      contentX: 0,
      contentOpacity: 0.14 + 0.86 * u,
      contentScale: 1,
      previewVisible: false,
      items: empty,
    };
  }

  // 2. Post-drag commit settle to a new target (pure 2D planar motion):
  // Starts content at opacity 0 before React commits so there is zero flash, then slides
  // strictly horizontally (translateX + opacity, scale=1) from the candidate Logo preview
  // into the official page.
  if ((phase === "released" || phase === "returning") && mode === "drag" && commitTo !== null && commitFrom !== null && commitTo !== commitFrom) {
    const u = clamp01(settleProgress);
    const dir = Math.sign(commitTo - commitFrom);
    const enter = easeOutCubic(clamp01((u - 0.05) / 0.88));
    const iconFade = clamp01(1 - u / 0.6);
    const items = empty.map((item, j) => {
      if (j !== commitTo) return item;
      const offset = j - dragProgress;
      return {
        x: offset * Math.min(span * 0.34, 132),
        opacity: iconFade,
        scale: 1,
      };
    });
    return {
      contentX: dir * Math.min(span * 0.14, 52) * (1 - enter),
      contentOpacity: enter,
      contentScale: 1,
      previewVisible: iconFade > 0.004,
      items,
    };
  }

  // 3. Active finger dragging OR elastic return back to the same committed index (pure 2D planar):
  // Parallel to the screen — translateX + opacity only, zero scale/tilt/perspective.
  const delta = dragProgress - committedIndex;
  const dist = Math.abs(delta);
  const contentShift = Math.min(span * 0.28, 108);
  const iconShift = Math.min(span * 0.34, 132);
  const contentX = -clamp(delta, -1.25, 1.25) * contentShift;
  const contentOpacity = clamp01(1 - dist / 0.55);
  const contentScale = 1;
  const layerAlpha = clamp01((dist - 0.05) / 0.34);

  let anyVisible = false;
  const items = empty.map((item, j) => {
    if (j === committedIndex || layerAlpha <= 0.002) return item;
    const offset = j - dragProgress;
    const d = Math.abs(offset);
    const opacity = clamp01(1 - d / 0.92) * layerAlpha;
    if (opacity > 0.004) anyVisible = true;
    return {
      x: offset * iconShift,
      opacity,
      scale: 1,
    };
  });

  return {
    contentX,
    contentOpacity,
    contentScale,
    previewVisible: anyVisible,
    items,
  };
}

export interface PageLinkController {
  readonly count: number;
  readonly options: readonly PageLinkOption[];
  getState: () => GestureState;
  update: (next: GestureState) => void;
  attach: (
    el: HTMLElement | null,
    content: HTMLElement | null,
    preview: HTMLElement | null,
    items: (HTMLElement | null)[],
  ) => void;
  setSpan: (width: number) => void;
  setEnabled: (enabled: boolean) => void;
}

export function usePageLink(
  options: readonly PageLinkOption[],
  committedIndex: number,
  enabled = true,
): PageLinkController {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const controller = useMemo<PageLinkController>(() => {
    let isEnabled = enabled;
    let state: GestureState = {
      committedIndex,
      previewIndex: committedIndex,
      dragProgress: committedIndex,
      phase: "idle",
      mode: "idle",
      lift: 0,
      commitFrom: null,
      commitTo: null,
      settleProgress: 1,
    };
    let hostEl: HTMLElement | null = null;
    let contentEl: HTMLElement | null = null;
    let previewEl: HTMLElement | null = null;
    let itemEls: (HTMLElement | null)[] = [];
    let span = 360;
    let lastPhase: SelectorPhase = "idle";
    let lastPreview = committedIndex;
    let lastCommitted = committedIndex;
    let lastLinking = false;
    let busyOwned = false;

    function syncBusy(nextBusy: boolean) {
      if (busyOwned === nextBusy) return;
      busyOwned = nextBusy;
      setChartTransitionBusy(nextBusy);
    }

    function syncAttrs(s: GestureState, linking: boolean) {
      if (!hostEl) return;
      if (lastCommitted !== s.committedIndex) {
        hostEl.dataset.committedIndex = String(s.committedIndex);
        lastCommitted = s.committedIndex;
      }
      if (lastPreview !== s.previewIndex) {
        hostEl.dataset.previewIndex = String(s.previewIndex);
        lastPreview = s.previewIndex;
      }
      if (lastPhase !== s.phase) {
        hostEl.dataset.linkPhase = s.phase;
        lastPhase = s.phase;
      }
      if (lastLinking !== linking) {
        hostEl.dataset.linking = linking ? "true" : "false";
        lastLinking = linking;
      }
    }

    function apply(s: GestureState) {
      state = s;
      const count = optionsRef.current.length;
      const active =
        isEnabled &&
        (s.phase === "dragging" || s.phase === "released" || s.phase === "returning" || s.phase === "clicking");
      syncBusy(active && s.phase === "clicking");
      syncAttrs(s, active);
      if (!contentEl || !previewEl) return;

      if (!active) {
        if (contentEl.style.transform) contentEl.style.transform = "";
        if (contentEl.style.opacity) contentEl.style.opacity = "";
        if (previewEl.style.opacity !== "0") previewEl.style.opacity = "0";
        for (let i = 0; i < itemEls.length; i++) {
          const el = itemEls[i];
          if (el && el.style.opacity !== "0") el.style.opacity = "0";
        }
        return;
      }

      const frames = computeStageFrames(s, count, span);
      if (Math.abs(frames.contentX) < 0.01 && frames.contentScale === 1) {
        if (contentEl.style.transform) contentEl.style.transform = "";
      } else {
        contentEl.style.transform = `translate3d(${frames.contentX.toFixed(2)}px,0,0)`;
      }
      contentEl.style.opacity = frames.contentOpacity.toFixed(3);
      previewEl.style.opacity = frames.previewVisible ? "1" : "0";
      for (let i = 0; i < itemEls.length; i++) {
        const el = itemEls[i];
        const f = frames.items[i];
        if (!el || !f) continue;
        if (f.opacity <= 0.004) {
          if (el.style.opacity !== "0") el.style.opacity = "0";
        } else {
          el.style.opacity = f.opacity.toFixed(3);
          el.style.transform = `translate3d(${f.x.toFixed(2)}px,0,0)`;
        }
      }
    }

    return {
      get count() {
        return optionsRef.current.length;
      },
      get options() {
        return optionsRef.current;
      },
      getState: () => state,
      update: apply,
      setEnabled(next: boolean) {
        isEnabled = next;
        if (!next) {
          apply({
            committedIndex: state.committedIndex,
            previewIndex: state.committedIndex,
            dragProgress: state.committedIndex,
            phase: "idle",
            mode: "idle",
            lift: 0,
            commitFrom: null,
            commitTo: null,
            settleProgress: 1,
          });
        }
      },
      setSpan(width: number) {
        if (width >= 120 && Math.abs(width - span) >= 1) {
          span = width;
        }
      },
      attach(el, content, preview, items) {
        hostEl = el;
        contentEl = content;
        previewEl = preview;
        itemEls = items;
        if (!hostEl) {
          syncBusy(false);
          return;
        }
        span = hostEl.clientWidth || 360;
        hostEl.dataset.committedIndex = String(state.committedIndex);
        hostEl.dataset.previewIndex = String(state.previewIndex);
        hostEl.dataset.linkPhase = state.phase;
        hostEl.dataset.linking = "false";
        apply(state);
      },
    };
  }, []);

  useLayoutEffect(() => {
    controller.setEnabled(enabled);
  }, [controller, enabled]);

  useLayoutEffect(() => {
    const cur = controller.getState();
    if (cur.phase === "idle" && cur.committedIndex !== committedIndex) {
      controller.update({
        committedIndex,
        previewIndex: committedIndex,
        dragProgress: committedIndex,
        phase: "idle",
        mode: "idle",
        lift: 0,
        commitFrom: null,
        commitTo: null,
        settleProgress: 1,
      });
    }
  }, [controller, committedIndex]);

  return controller;
}

interface LinkedViewportProps {
  link: PageLinkController;
  className?: string;
  mode?: "page" | "panel";
  ariaLabel?: string;
  children: ReactNode;
}

export function LinkedViewport({
  link,
  className = "",
  mode = "panel",
  ariaLabel,
  children,
}: LinkedViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    link.attach(host, contentRef.current, previewRef.current, itemRefs.current);
    if (!host) return () => link.attach(null, null, null, []);
    // Only update horizontal span when width actually changes; ignore panel height changes
    // during tab switches so ResizeObserver never forces synchronous reflow mid-animation.
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w >= 120) link.setSpan(w);
    });
    ro.observe(host);
    return () => {
      ro.disconnect();
      link.attach(null, null, null, []);
    };
  }, [link, link.count]);

  return (
    <div ref={hostRef} className={`vv-link-stage vv-link-${mode} ${className}`.trim()} aria-label={ariaLabel}>
      <div ref={contentRef} className="vv-link-content">
        {children}
      </div>
      <div ref={previewRef} className="vv-link-preview" aria-hidden="true" style={{ opacity: 0 }}>
        {link.options.map((opt, idx) => (
          <div
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            className="vv-link-preview-item"
            data-option={opt.value}
            style={{ opacity: 0 }}
          >
            <span className="vv-link-preview-glyph">{opt.icon}</span>
            <span className="vv-link-preview-title">{opt.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
