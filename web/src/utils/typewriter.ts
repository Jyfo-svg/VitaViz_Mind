/**
 * Unicode-safe typewriter engine for buffered AI responses.
 * - Default pace: 24 characters/second (~41.7 ms/char)
 * - Ultra-light haptic pulse every 4 characters (within 3-5 char spec), throttled >= 120ms.
 * - Uses Array.from(text) so CJK, emoji, and surrogate pairs are never split mid-codepoint.
 */
export const TYPEWRITER_CHARS_PER_SEC = 24;
export const TYPEWRITER_HAPTIC_EVERY_CHARS = 3;
export const TYPEWRITER_MIN_HAPTIC_MS = 115;

export interface TypewriterState {
  chars: string[];
  revealed: number;
  lastHapticChar: number;
  lastHapticMs: number;
}

export function createTypewriter(text: string): TypewriterState {
  return {
    chars: Array.from(text),
    revealed: 0,
    lastHapticChar: 0,
    lastHapticMs: -Infinity,
  };
}

export function stepTypewriter(
  state: TypewriterState,
  elapsedMs: number,
  nowMs: number,
  charsPerSec = TYPEWRITER_CHARS_PER_SEC,
): {
  nextRevealed: number;
  text: string;
  done: boolean;
  shouldHaptic: boolean;
} {
  const total = state.chars.length;
  const target = Math.min(total, Math.max(1, Math.floor((elapsedMs * charsPerSec) / 1000)));
  const nextRevealed = Math.max(state.revealed, target);
  const done = nextRevealed >= total;

  let shouldHaptic = false;
  if (
    nextRevealed > state.revealed &&
    nextRevealed - state.lastHapticChar >= TYPEWRITER_HAPTIC_EVERY_CHARS &&
    nowMs - state.lastHapticMs >= TYPEWRITER_MIN_HAPTIC_MS
  ) {
    shouldHaptic = true;
    state.lastHapticChar = nextRevealed;
    state.lastHapticMs = nowMs;
  }

  state.revealed = nextRevealed;
  return {
    nextRevealed,
    text: state.chars.slice(0, nextRevealed).join(""),
    done,
    shouldHaptic,
  };
}
