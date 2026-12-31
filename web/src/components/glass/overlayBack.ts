type OverlayEntry = {
  id: number;
  close: () => void;
};

let nextId = 1;
const stack: OverlayEntry[] = [];
let suppressPopCount = 0;

/**
 * Registers an open floating glass overlay (GlassPopover, GlassCalendar, ThemePicker)
 * on the browser history stack so Android WebView.canGoBack() returns true and the
 * system Back gesture/button dismisses strictly the topmost overlay without closing
 * underlying modals, subpages, or exiting the app.
 */
export function registerGlassOverlayBack(close: () => void): () => void {
  const id = nextId++;
  stack.push({ id, close });
  let pushed = false;
  try {
    window.history.pushState(
      { vvLayer: "glass-overlay", vvOverlayId: id },
      "",
      window.location.href,
    );
    pushed = true;
  } catch {
    // Ignore in restricted history contexts
  }

  return () => {
    const idx = stack.findIndex((item) => item.id === id);
    if (idx !== -1) {
      stack.splice(idx, 1);
      if (
        pushed &&
        window.history.state?.vvLayer === "glass-overlay" &&
        window.history.state?.vvOverlayId === id
      ) {
        suppressPopCount += 1;
        try {
          window.history.back();
        } catch {
          suppressPopCount = Math.max(0, suppressPopCount - 1);
        }
      }
    }
  };
}

/**
 * Invoked first inside App.tsx's single authoritative popstate handler.
 * Returns true if the popstate event was consumed by a glass overlay or its cleanup.
 */
export function consumeGlassOverlayPopState(): boolean {
  if (suppressPopCount > 0) {
    suppressPopCount -= 1;
    return true;
  }
  const top = stack.pop();
  if (top) {
    top.close();
    return true;
  }
  return false;
}
