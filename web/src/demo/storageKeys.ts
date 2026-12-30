export const STORAGE_PREFIX = "vitaviz_showcase_v1_";
export const DRAFT_KEY = "vitaviz.showcase.diet.draft.v1";
export const OUTBOX_KEY = "vitaviz.showcase.diet.outbox.v1";

// Freeze late promises and draft timers between a verified reset and page reload.
let frozen = false;
export const freezeDemoWrites = () => { frozen = true; };
export const writesFrozen = () => frozen;
