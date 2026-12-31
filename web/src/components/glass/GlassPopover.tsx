import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useReducedMotion } from "../../appearance";
import { registerGlassOverlayBack } from "./overlayBack";

interface GlassPopoverProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  ariaLabel: string;
  role?: "listbox" | "dialog" | "menu";
  id?: string;
  className?: string;
  align?: "start" | "end";
  preferredMaxHeight?: number;
  children: ReactNode;
}

const EXIT_MS = 150;

export function GlassPopover({
  open,
  anchorRef,
  onClose,
  ariaLabel,
  role = "dialog",
  id,
  className = "",
  align = "start",
  preferredMaxHeight = 316,
  children,
}: GlassPopoverProps) {
  const reducedMotion = useReducedMotion();
  const [rendered, setRendered] = useState(open);
  const [phase, setPhase] = useState<"entering" | "open" | "leaving">(open ? "open" : "leaving");
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (open) {
      setRendered(true);
      setPhase(reducedMotion ? "open" : "entering");
      if (!reducedMotion) {
        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
          raf2 = requestAnimationFrame(() => setPhase("open"));
        });
        return () => {
          cancelAnimationFrame(raf1);
          cancelAnimationFrame(raf2);
        };
      }
      return;
    }
    if (!rendered) return;
    if (reducedMotion) {
      setRendered(false);
      return;
    }
    setPhase("leaving");
    const timer = window.setTimeout(() => setRendered(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, reducedMotion, rendered]);

  // Close on Escape and Android system back
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
    };
    const unregisterBack = registerGlassOverlayBack(() => closeRef.current());
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      unregisterBack();
    };
  }, [open]);

  // Smart viewport-aware positioning that explicitly avoids the floating bottom dock & topbar
  useLayoutEffect(() => {
    if (!rendered) return;
    const place = () => {
      const trigger = anchorRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
        closeRef.current();
        return;
      }

      const topbar = document.querySelector(".vv-primary-stage > header.vv-topbar, .vv-subpage-layer > header.vv-topbar");
      const dock = document.querySelector(".vv-dock-shell:not(.is-hidden)");
      const topSafe = topbar ? Math.max(10, topbar.getBoundingClientRect().bottom + 6) : 12;
      const dockRect = dock ? dock.getBoundingClientRect() : null;
      const bottomLimit =
        dockRect && dockRect.height > 0 && dockRect.top < window.innerHeight
          ? Math.min(window.innerHeight - 10, dockRect.top - 10)
          : window.innerHeight - 12;

      const gap = 6;
      const below = Math.max(0, bottomLimit - rect.bottom - gap);
      const above = Math.max(0, rect.top - topSafe - gap);
      const naturalH = Math.min(preferredMaxHeight, panel.scrollHeight || preferredMaxHeight);
      const openUp = below < Math.min(naturalH, 196) && above > below;
      const availH = openUp ? above : below;
      const maxH = Math.max(96, Math.min(preferredMaxHeight, availH));

      panel.style.minWidth = `${Math.max(120, Math.round(rect.width))}px`;
      panel.style.maxHeight = `${Math.floor(maxH)}px`;

      const measuredW = panel.offsetWidth || Math.max(160, rect.width);
      const measuredH = Math.min(maxH, panel.offsetHeight || maxH);
      const rawLeft = align === "end" ? rect.right - measuredW : rect.left;
      const left = Math.max(10, Math.min(rawLeft, window.innerWidth - measuredW - 10));
      const top = openUp
        ? Math.max(topSafe, rect.top - measuredH - gap)
        : Math.min(bottomLimit - measuredH, rect.bottom + gap);

      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(top)}px`;
      panel.dataset.side = openUp ? "up" : "down";
      trigger.dataset.side = openUp ? "up" : "down";
    };

    place();
    const ro = new ResizeObserver(place);
    if (panelRef.current) ro.observe(panelRef.current);
    if (anchorRef.current) ro.observe(anchorRef.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [rendered, anchorRef, align, preferredMaxHeight]);

  if (!rendered || typeof document === "undefined") return null;

  return createPortal(
    <>
      <div
        className={`vv-glass-popover-scrim is-${phase}`}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        id={id}
        ref={panelRef}
        role={role}
        aria-label={ariaLabel}
        className={`vv-glass-popover is-${phase} ${className}`.trim()}
      >
        {children}
      </div>
    </>,
    document.body,
  );
}
