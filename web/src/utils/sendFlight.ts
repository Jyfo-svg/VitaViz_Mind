import { computePinnedTurnScrollTop, computeTurnStageMinHeight, easeOutCubic, SEND_MOTION, sendSpring } from "./aiTurnMotion";

const number = (v: string) => Number.parseFloat(v) || 0;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Snapshot before blur, controlled value reset or any IME inset change. Both
// endpoints are CSS pixels in the WebView layout viewport, never screen pixels.
export function captureTextOrigin(input: HTMLTextAreaElement) {
  const rect = input.getBoundingClientRect();
  const css = getComputedStyle(input);
  const x = number(css.paddingLeft);
  const y = number(css.paddingTop);
  const width = input.clientWidth - x - number(css.paddingRight);
  const height = input.clientHeight - y - number(css.paddingBottom);
  const leading = input.value.slice(0, input.value.length - input.value.trimStart().length);
  const lines = leading.split("\n");
  let indent = 0;
  let textWidth = width;
  if (lines.at(-1) || !input.value.includes("\n")) {
    const canvas = document.createElement("canvas").getContext("2d");
    if (canvas) {
      canvas.font = css.fontWeight + " " + css.fontSize + " " + css.fontFamily;
      if (!input.value.includes("\n")) {
        textWidth = Math.min(width, Math.ceil(canvas.measureText(input.value.trim()).width) + 2);
      }
      indent = canvas.measureText(lines.at(-1)!).width;
    }
  }
  return {
    left: rect.left + input.clientLeft + x + indent - input.scrollLeft,
    top: rect.top + input.clientTop + y,
    scroll: input.scrollTop - (lines.length - 1) * number(css.lineHeight),
    width: textWidth, height, size: number(css.fontSize), line: number(css.lineHeight),
    font: css.fontFamily, color: css.color,
  };
}

type Flight = {
  log: HTMLElement;
  turn: HTMLElement;
  bubble: HTMLElement;
  origin: ReturnType<typeof captureTextOrigin> | null;
  scroll: (top: number) => void;
  landed: () => void;
};

// Called synchronously after React commits the placeholder, before paint.
// This is the only writer of scrollTop throughout the send.
export function flyMessage({ log, turn, bubble, origin, scroll, landed }: Flight) {
  const logCss = getComputedStyle(log);
  const padTop = number(logCss.paddingTop) || 6;
  const padBottom = number(logCss.paddingBottom) || 12;
  turn.style.minHeight = computeTurnStageMinHeight(log.clientHeight, padTop + padBottom) + "px";
  const startScroll = log.scrollTop;
  const target = computePinnedTurnScrollTop(turn.offsetTop, padTop);
  if (!origin || document.hidden) {
    scroll(target);
    landed();
    return () => {};
  }
  const from = origin;
  const rect = bubble.getBoundingClientRect();
  const list = log.getBoundingClientRect();
  const endY = rect.top - turn.getBoundingClientRect().top + list.top + turn.offsetTop - target;
  const css = getComputedStyle(bubble);
  const px = number(css.paddingLeft);
  const py = number(css.paddingTop);
  const size = number(css.fontSize);
  const line = number(css.lineHeight);
  const tint = css.backgroundColor;
  const radius = [css.borderTopLeftRadius, css.borderTopRightRadius,
    css.borderBottomRightRadius, css.borderBottomLeftRadius].map(number);

  const shell = document.createElement("div");
  shell.className = "vv-send-flight";
  shell.ariaHidden = "true";
  const background = document.createElement("div");
  background.style.backgroundColor = tint;
  background.style.border = css.border;
  background.style.boxShadow = css.boxShadow;
  background.style.boxSizing = "border-box";
  const text = document.createElement("div");
  text.textContent = bubble.textContent;
  text.style.fontFamily = origin.font;
  text.style.color = origin.color;
  shell.append(background, text);
  bubble.style.visibility = "hidden";
  document.body.append(shell);
  const start = performance.now();
  const travel = Math.hypot(rect.left - from.left, endY - from.top);
  let frame = 0;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    scroll(target);
    log.style.removeProperty("clip-path");
    bubble.style.removeProperty("visibility");
    shell.remove();
    landed();
  };
  function tick(now: number) {
    if (done) return;
    const t = Math.max(0, (now - start) / SEND_MOTION.durationMs);
    if (t >= 1 || !bubble.isConnected) return finish();
    const spring = sendSpring(t);
    const shape = Math.min(1, spring);
    const position = Math.min(spring, 1 + SEND_MOTION.maxReboundPx / Math.max(1, travel));
    const x = mix(from.left, rect.left, position);
    const y = mix(from.top, endY, position);
    // Keep text at native resolution. No scaling, not even during overshoot.
    const paddingX = px * shape;
    const paddingY = py * shape;
    const width = mix(from.width, rect.width - 2 * px, shape);
    const viewHeight = log.clientHeight;
    const visibleHeight = mix(from.height, Math.min(rect.height - 2 * py,
      Math.max(0, viewHeight - 6 - 2 * py)), shape);
    scroll(mix(startScroll, target, easeOutCubic(t)));
    // While the IME shrinks, newly exposed history can otherwise cross
    // behind the moving message. Clip that history, never the real target.
    log.style.clipPath = "inset(0 0 " + Math.max(0, list.top + viewHeight - y + 3) + "px 0)";
    shell.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    shell.style.width = width + 2 * paddingX + "px";
    shell.style.height = visibleHeight + 2 * paddingY + "px";
    shell.style.borderRadius = radius.map(r => mix(4, r, shape) + "px").join(" ");
    shell.style.boxShadow = "0 5px 16px rgba(13,53,56," + SEND_MOTION.shadowAlpha * Math.sin(Math.PI * t) + ")";
    background.style.opacity = String(shape);
    text.style.width = width + "px";
    text.style.transform = "translate3d(" + paddingX + "px," + (paddingY - from.scroll * (1 - shape)) + "px,0)";
    text.style.fontSize = mix(from.size, size, shape) + "px";
    text.style.lineHeight = mix(from.line, line, shape) + "px";
    frame = requestAnimationFrame(tick);
  }
  tick(start);
  return finish;
}
