import type { DietEvent, MealType, ParsedFoodDraft } from "../types/diet";
import { DietApiError, writeDietEvent } from "./dietApi";

import { DRAFT_KEY, OUTBOX_KEY, writesFrozen } from "../demo/storageKeys";

export type OfflineDietOutboxItem = {
  event: DietEvent;
  createdAt: string;
  attempts: number;
  lastError: string | null;
  summary: string;
};

export type LocalMealDraft = {
  date: string;
  meal_type: MealType;
  text: string;
  items: ParsedFoodDraft[];
  updatedAt: string;
};

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadDietOutbox(): OfflineDietOutboxItem[] {
  const store = safeStorage();
  if (!store) return [];
  try {
    const raw = JSON.parse(store.getItem(OUTBOX_KEY) ?? "[]");
    return Array.isArray(raw) ? (raw as OfflineDietOutboxItem[]) : [];
  } catch {
    return [];
  }
}

function saveDietOutbox(items: OfflineDietOutboxItem[]) {
  const store = safeStorage();
  if (!store || writesFrozen()) return;
  try {
    store.setItem(OUTBOX_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function enqueueDietOutbox(event: DietEvent, summary: string, errorMessage: string): OfflineDietOutboxItem[] {
  const current = loadDietOutbox();
  const idx = current.findIndex((x) => x.event.eventId === event.eventId);
  const next: OfflineDietOutboxItem = {
    event,
    summary,
    createdAt: idx >= 0 ? current[idx].createdAt : new Date().toISOString(),
    attempts: idx >= 0 ? current[idx].attempts + 1 : 1,
    lastError: errorMessage,
  };
  if (idx >= 0) current[idx] = next;
  else current.push(next);
  saveDietOutbox(current);
  return current;
}

export function removeDietOutboxItem(eventId: string): OfflineDietOutboxItem[] {
  const next = loadDietOutbox().filter((x) => x.event.eventId !== eventId);
  saveDietOutbox(next);
  return next;
}

// Replays queued offline mutations using their original eventId so server idempotency prevents duplicates.
export async function flushDietOutbox(): Promise<{
  synced: number;
  failed: number;
  remaining: OfflineDietOutboxItem[];
}> {
  const queue = loadDietOutbox();
  if (!queue.length) return { synced: 0, failed: 0, remaining: [] };
  const remaining: OfflineDietOutboxItem[] = [];
  let synced = 0;
  let failed = 0;

  for (const item of queue) {
    try {
      await writeDietEvent(item.event);
      synced++;
    } catch (err) {
      failed++;
      const msg = err instanceof Error ? err.message : "同步失败";
      if (err instanceof DietApiError && (err.status === 400 || err.status === 422 || err.status === 409)) {
        // Non-retryable validation or tamper error: retain with clear error message for user review
        remaining.push({ ...item, attempts: item.attempts + 1, lastError: msg });
      } else {
        remaining.push({ ...item, attempts: item.attempts + 1, lastError: msg });
      }
    }
  }
  saveDietOutbox(remaining);
  return { synced, failed, remaining };
}

export function loadLocalMealDraft(date: string, mealType: MealType): LocalMealDraft | null {
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = JSON.parse(store.getItem(DRAFT_KEY) ?? "null") as LocalMealDraft | null;
    if (raw && raw.date === date && raw.meal_type === mealType) return raw;
  } catch {
    // ignore
  }
  return null;
}

export function saveLocalMealDraft(draft: LocalMealDraft | null) {
  const store = safeStorage();
  if (!store || writesFrozen()) return;
  try {
    if (!draft) store.removeItem(DRAFT_KEY);
    else store.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}
