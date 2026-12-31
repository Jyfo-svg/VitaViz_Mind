import type { AiChatMessage } from "../types/ai";

export interface AiChatTurn {
  id: string;
  user?: AiChatMessage;
  assistants: AiChatMessage[];
}

export const THINKING_DOT_INTERVAL_MS = 400;
export const SEND_MOTION = {
  durationMs: 300,
  dampingRatio: 0.75,
  stiffness: 420, // mass = 1
  shadowAlpha: 0.14,
  maxReboundPx: 4,
  dotsFadeMs: 90,
  dockRevealHeight: 118,
} as const;
export const SEND_ANIMATION_DURATION_MS = SEND_MOTION.durationMs;

// Underdamped step response with a small, smooth correction over the last
// quarter. Only translation overshoots; dimensions and scroll never bounce.
export function sendSpring(progress: number): number {
  if (progress <= 0 || progress >= 1) return Math.max(0, Math.min(1, progress));
  const { stiffness, dampingRatio: z, durationMs } = SEND_MOTION;
  const t = Math.sqrt(stiffness) * progress * durationMs / 1000;
  const w = Math.sqrt(1 - z * z);
  const tail = Math.max(0, (progress - 0.75) * 4);
  return 1 - Math.exp(-z * t) * (Math.cos(w * t) + z / w * Math.sin(w * t))
    * (1 - tail * tail * (3 - 2 * tail));
}

export function replyBottomInLog(log: HTMLElement, reply: HTMLElement): number {
  return reply.getBoundingClientRect().bottom - log.getBoundingClientRect().top + log.scrollTop;
}

/**
 * Group flat chat messages into logical user->assistant turns so the latest turn
 * can occupy a full viewport-height stage (pushing prior history smoothly above the fold
 * and pinning the latest user bubble at the top-right while the AI reply streams below).
 */
export function groupChatTurns(messages: AiChatMessage[]): AiChatTurn[] {
  const turns: AiChatTurn[] = [];
  for (const msg of messages) {
    if (msg.role === "user") {
      turns.push({ id: msg.id, user: msg, assistants: [] });
    } else {
      const current = turns[turns.length - 1];
      if (current) {
        current.assistants.push(msg);
      } else {
        turns.push({ id: msg.id, assistants: [msg] });
      }
    }
  }
  return turns;
}

/**
 * Minimalist 3-dot loader sequence: "." -> ".." -> "..." -> "."
 */
export function nextThinkingDotCount(current: number): number {
  return (current % 3) + 1;
}

export function formatThinkingDots(count: number): string {
  const clamped = Math.max(1, Math.min(3, Math.round(count)));
  return ".".repeat(clamped);
}

/**
 * Compute minimum height for the latest turn stage so that even short chats
 * keep the latest user bubble pinned cleanly at the top of the viewport.
 */
export function computeTurnStageMinHeight(
  logClientHeight: number,
  verticalPaddingPx = 18,
): number {
  if (!Number.isFinite(logClientHeight) || logClientHeight <= verticalPaddingPx) {
    return 0;
  }
  return Math.max(0, Math.floor(logClientHeight - verticalPaddingPx));
}

/**
 * Compute target scrollTop that aligns the latest turn's top edge cleanly at the top
 * of the scrollable chat area, sliding all prior messages out above the viewport.
 */
export function computePinnedTurnScrollTop(
  turnOffsetTop: number,
  topPaddingPx = 6,
): number {
  if (!Number.isFinite(turnOffsetTop)) return 0;
  return Math.max(0, Math.round(turnOffsetTop - topPaddingPx));
}

/**
 * Cubic ease-out curve for smooth, natural, non-bouncy scroll choreography.
 */
export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Decide whether an expanding long AI reply should advance scrollTop downward.
 * - Never jumps while the reply still fits comfortably inside the visible turn stage.
 * - Never fights the user if they have manually scrolled upward to browse history.
 */
export function computeLongReplyFollowScrollTop(params: {
  userDetached: boolean;
  scrollTop: number;
  clientHeight: number;
  contentBottomOffset: number;
  bottomBreathingPx?: number;
}): number | null {
  if (params.userDetached) return null;
  const breathing = params.bottomBreathingPx ?? 16;
  const overflow = params.contentBottomOffset + breathing - (params.scrollTop + params.clientHeight);
  if (overflow <= 1) return null;
  return Math.round(params.scrollTop + overflow);
}

/**
 * Compute target scrollTop when returning to the AI tab (or restoring a conversation).
 * Prioritizes showing the end of the latest reply right above the composer:
 * - If the latest turn fits comfortably in the viewport, pins the latest turn top so
 *   both the user prompt and full reply are visible together.
 * - If the latest reply overflows the viewport, scrolls so its end sits cleanly above
 *   the composer with breathing padding.
 * - Never returns a scrollTop beyond maxScrollTop.
 */
export function computeLatestReplyScrollTop(params: {
  scrollHeight: number;
  clientHeight: number;
  turnOffsetTop: number;
  replyBottomOffset?: number | null;
  topPaddingPx?: number;
  bottomPaddingPx?: number;
}): number {
  const maxScroll = Math.max(0, Math.round(params.scrollHeight - params.clientHeight));
  if (params.clientHeight <= 0 || maxScroll <= 0) return 0;
  const pinnedTop = computePinnedTurnScrollTop(params.turnOffsetTop, params.topPaddingPx ?? 6);
  const bottomPadding = params.bottomPaddingPx ?? 18;
  const targetBottom =
    typeof params.replyBottomOffset === "number" && Number.isFinite(params.replyBottomOffset)
      ? params.replyBottomOffset + bottomPadding - params.clientHeight
      : params.scrollHeight - params.clientHeight;
  if (targetBottom > pinnedTop) {
    return Math.max(0, Math.min(maxScroll, Math.round(targetBottom)));
  }
  return Math.max(0, Math.min(maxScroll, pinnedTop));
}
