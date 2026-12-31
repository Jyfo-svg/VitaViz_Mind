import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudOff,
  Edit3,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useReducedMotion } from "../appearance";
import {
  beijingDate,
  COOKING_STATE_LABELS,
  ESTIMATION_LABELS,
  FOOD_UNIT_LABELS,
  MEAL_LABELS,
  MEAL_TYPES,
  type CookingState,
  type DietDayDetailResponse,
  type DietEntry,
  type DietEntryInput,
  type DietEvent,
  type DietParseResponse,
  type EstimationStatus,
  type FoodUnit,
  type MealType,
  type ParsedFoodDraft,
} from "../types/diet";
import { num } from "../utils/analytics";
import {
  DietApiError,
  fetchDietDay,
  parseDietText,
  writeDietEvent,
} from "../utils/dietApi";
import {
  enqueueDietOutbox,
  flushDietOutbox,
  loadDietOutbox,
  loadLocalMealDraft,
  removeDietOutboxItem,
  saveLocalMealDraft,
  type OfflineDietOutboxItem,
} from "../utils/dietDrafts";
import {
  buildDietUnitBaseline,
  computeLiveMealTotals,
  roundDiet1,
  scaleNutritionByWeight,
  type DietUnitBaseline,
} from "../utils/dietWeightCalc";
import { setNativeModalOverlay } from "../utils/nativeBridge";
import DashboardSelect from "./DashboardSelect";
import LiquidSlider, { type LiquidSliderOption } from "./LiquidSlider";
import { GlassCalendar } from "./glass/GlassCalendar";

// In-memory day cache so tapping "+" renders cached entries on frame 0 with zero loading stall.
const dietDayCache = new Map<string, DietDayDetailResponse>();

const MEAL_SLIDER_OPTIONS: LiquidSliderOption<MealType>[] = MEAL_TYPES.map((m) => ({
  value: m,
  label: MEAL_LABELS[m],
}));

const MODAL_CLOSE_MS = 230;
const FALLBACK_AI_DEBOUNCE_MS = 600;

function shiftDate(dateStr: string, offset: number): string {
  const d = new Date(dateStr + "T12:00:00+08:00");
  d.setUTCDate(d.getUTCDate() + offset);
  return beijingDate(0, d);
}

function formatNumInput(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "";
  return String(roundDiet1(v));
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? roundDiet1(parsed) : null;
}

function recomputeDraft(item: ParsedFoodDraft): ParsedFoodDraft {
  const grams =
    item.grams != null && Number.isFinite(item.grams) && item.grams > 0
      ? roundDiet1(item.grams)
      : item.quantity != null && (item.unit === "g" || item.unit === "ml") && item.quantity > 0
        ? roundDiet1(item.quantity)
        : null;
  const calc = (per100: number | null, fallback: number | null) => {
    if (grams != null && per100 != null && Number.isFinite(per100)) return roundDiet1((grams * per100) / 100);
    return fallback != null && Number.isFinite(fallback) ? roundDiet1(fallback) : null;
  };
  const kcal = calc(item.kcal_per_100g, item.kcal);
  const protein_g = calc(item.protein_per_100g, item.protein_g);
  const carbs_g = calc(item.carbs_per_100g, item.carbs_g);
  const fat_g = calc(item.fat_per_100g, item.fat_g);
  const missing: ParsedFoodDraft["missing_fields"] = [];
  if (grams == null && kcal == null) missing.push("weight");
  if (kcal == null) missing.push("nutrition");
  const nextStatus: EstimationStatus =
    kcal == null
      ? "incomplete"
      : item.estimation_status === "incomplete"
        ? item.source_type === "user_label"
          ? "exact_label"
          : item.source_type === "user_confirmed" || item.source_type === "manual_entry"
            ? "confirmed_local"
            : item.source_type === "local_ref"
              ? "reference"
              : "ai_estimated"
        : item.estimation_status;

  return {
    ...item,
    grams,
    kcal,
    protein_g,
    carbs_g,
    fat_g,
    estimation_status: nextStatus,
    missing_fields: missing,
    needs_clarification: missing.length > 0,
  };
}

function makeManualDraft(mealText = ""): ParsedFoodDraft {
  return {
    tempId: `manual_${crypto.randomUUID().slice(0, 8)}`,
    food_id: null,
    food_name: mealText,
    cooking_state: "cooked",
    cooking_method: null,
    quantity: 100,
    unit: "g",
    grams: 100,
    kcal_per_100g: null,
    protein_per_100g: null,
    carbs_per_100g: null,
    fat_per_100g: null,
    kcal: null,
    protein_g: null,
    carbs_g: null,
    fat_g: null,
    source_type: "manual_entry",
    estimation_status: "incomplete",
    matched_from: "incomplete",
    needs_clarification: true,
    missing_fields: ["nutrition"],
    clarification_hints: ["请填写每 100g 营养值或直接填写本项热量"],
    raw_segment: mealText,
  };
}

function badgeClass(status: EstimationStatus): string {
  switch (status) {
    case "exact_label":
      return "diet-badge diet-badge-exact";
    case "confirmed_local":
      return "diet-badge diet-badge-confirmed";
    case "reference":
      return "diet-badge diet-badge-ref";
    case "ai_estimated":
      return "diet-badge diet-badge-ai";
    default:
      return "diet-badge diet-badge-warn";
  }
}

export default function DietRecorderModal({
  initialDate,
  close,
  requestClose,
  closeSignal = 0,
  closeEditSignal = 0,
  onEditOpenChange,
  onChanged,
}: {
  initialDate?: string;
  /** Final unmount callback invoked after exit animation completes. */
  close: () => void;
  /** Optional coordinated close trigger (e.g. App history pop). Falls back to animated close. */
  requestClose?: () => void;
  /** Incrementing signal from App when Android Back / popstate requests modal close. */
  closeSignal?: number;
  /** Incrementing signal from App when Android Back / popstate requests closing inline edit only. */
  closeEditSignal?: number;
  /** Notifies App whether inline edit is currently active so Back pops 1 layer at a time. */
  onEditOpenChange?: (open: boolean) => void;
  onChanged: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<"entering" | "open" | "leaving">(
    reducedMotion ? "open" : "entering",
  );
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const closeFnRef = useRef(close);
  closeFnRef.current = close;

  const [date, setDate] = useState(initialDate || beijingDate());
  const [calOpen, setCalOpen] = useState(false);
  const [mealType, setMealType] = useState<MealType>("lunch");

  const [dayDetail, setDayDetail] = useState<DietDayDetailResponse | null>(
    () => dietDayCache.get(initialDate || beijingDate()) ?? null,
  );
  const [loadingDay, setLoadingDay] = useState(() => !dietDayCache.has(initialDate || beijingDate()));

  // Input & AI parse preview state
  const [inputText, setInputText] = useState("");
  const [drafts, setDrafts] = useState<ParsedFoodDraft[]>([]);
  const [parseMeta, setParseMeta] = useState<DietParseResponse["ai"] | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveToCatalog, setSaveToCatalog] = useState(true);
  const [writeError, setWriteError] = useState<string | null>(null);

  // Compact secondary tools (manual item + nutrition label, collapsed by default)
  const [moreEntryOpen, setMoreEntryOpen] = useState(false);
  const [showLabelForm, setShowLabelForm] = useState(false);
  const [labelName, setLabelName] = useState("");
  const [labelBrand, setLabelBrand] = useState("");
  const [labelBasis, setLabelBasis] = useState<"100g" | "serving">("100g");
  const [labelServingG, setLabelServingG] = useState("100");
  const [labelEnergyUnit, setLabelEnergyUnit] = useState<"kcal" | "kj">("kcal");
  const [labelEnergy, setLabelEnergy] = useState("");
  const [labelProtein, setLabelProtein] = useState("");
  const [labelCarbs, setLabelCarbs] = useState("");
  const [labelFat, setLabelFat] = useState("");
  const [labelAlsoAdd, setLabelAlsoAdd] = useState(true);
  const [labelFav, setLabelFav] = useState(true);

  // Inline entry editor with unrounded baseline & zero-drift weight scaling
  const [editingEntry, setEditingEntry] = useState<DietEntry | null>(null);
  const [editBaseline, setEditBaseline] = useState<DietUnitBaseline | null>(null);
  const [editGrams, setEditGrams] = useState("");
  const [editKcal, setEditKcal] = useState("");
  const [editProtein, setEditProtein] = useState("");
  const [editCarbs, setEditCarbs] = useState("");
  const [editFat, setEditFat] = useState("");
  const [editWeightError, setEditWeightError] = useState<string | null>(null);
  const [editReestimating, setEditReestimating] = useState(false);
  const editMacroTouchedRef = useRef(false);
  const recalcSeqRef = useRef(0);
  const recalcTimerRef = useRef<number | null>(null);

  // Offline outbox
  const [outbox, setOutbox] = useState<OfflineDietOutboxItem[]>(loadDietOutbox);
  const [syncingOutbox, setSyncingOutbox] = useState(false);

  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sheet = sheetRef.current!;
    const body = sheet.querySelector<HTMLElement>(".diet-sheet-body")!;
    const pinned = sheet.querySelector<HTMLElement>(".diet-sheet-pinned")!;
    const reveal = () => {
      const compact = sheet.clientHeight - pinned.offsetHeight < 145;
      sheet.classList.toggle("is-compact", compact);
      if (!compact) sheet.scrollTop = 0;
      const input = document.activeElement;
      if (!(input instanceof HTMLElement) || !body.contains(input) || !input.matches("input, textarea, select")) return;
      const scroller = compact ? sheet : body;
      const field = input.closest(".diet-nl-compact") ?? input;
      const box = field.getBoundingClientRect();
      const area = scroller.getBoundingClientRect();
      if (box.bottom > area.bottom - 6) scroller.scrollTop += box.bottom - area.bottom + 6;
      else if (box.top < area.top + 6) scroller.scrollTop += box.top - area.top - 6;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(sheet);
    observer.observe(pinned);
    sheet.addEventListener("focusin", reveal);
    sheet.addEventListener("input", reveal);
    return () => {
      observer.disconnect();
      sheet.removeEventListener("focusin", reveal);
      sheet.removeEventListener("input", reveal);
    };
  }, []);

  // Smooth zero-jank open animation + immersive native status bar icons (zero document.body reflow!)
  useEffect(() => {
    setNativeModalOverlay(true);
    let raf1: number | null = null;
    let raf2: number | null = null;
    if (!reducedMotion) {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setPhase("open");
        });
      });
    } else {
      setPhase("open");
    }
    return () => {
      setNativeModalOverlay(false);
      if (raf1 != null) window.cancelAnimationFrame(raf1);
      if (raf2 != null) window.cancelAnimationFrame(raf2);
      if (closeTimerRef.current != null) window.clearTimeout(closeTimerRef.current);
      if (recalcTimerRef.current != null) window.clearTimeout(recalcTimerRef.current);
    };
  }, [reducedMotion]);

  const startAnimatedClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setNativeModalOverlay(false);
    if (recalcTimerRef.current != null) {
      window.clearTimeout(recalcTimerRef.current);
      recalcTimerRef.current = null;
    }
    if (reducedMotion) {
      closeFnRef.current();
      return;
    }
    setPhase("leaving");
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      closeFnRef.current();
    }, MODAL_CLOSE_MS);
  }, [reducedMotion]);

  // Respond to parent back-stack close signals
  const prevCloseSignalRef = useRef(closeSignal);
  useEffect(() => {
    if (closeSignal !== prevCloseSignalRef.current) {
      prevCloseSignalRef.current = closeSignal;
      startAnimatedClose();
    }
  }, [closeSignal, startAnimatedClose]);

  const clearInlineEditState = useCallback(() => {
    if (recalcTimerRef.current != null) {
      window.clearTimeout(recalcTimerRef.current);
      recalcTimerRef.current = null;
    }
    recalcSeqRef.current++;
    setEditingEntry(null);
    setEditBaseline(null);
    setEditWeightError(null);
    setEditReestimating(false);
    editMacroTouchedRef.current = false;
  }, []);

  const prevCloseEditSignalRef = useRef(closeEditSignal);
  useEffect(() => {
    if (closeEditSignal !== prevCloseEditSignalRef.current) {
      prevCloseEditSignalRef.current = closeEditSignal;
      clearInlineEditState();
    }
  }, [closeEditSignal, clearInlineEditState]);

  useEffect(() => {
    onEditOpenChange?.(editingEntry !== null);
  }, [editingEntry, onEditOpenChange]);

  // Escape key dismissal on desktop/keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editingEntry) {
        handleCancelEntryEdit();
      } else {
        handleTriggerClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function handleTriggerClose() {
    if (closingRef.current) return;
    if (requestClose) {
      requestClose();
    } else {
      startAnimatedClose();
    }
  }

  const dayFetchSeqRef = useRef(0);

  async function refreshDay(targetDate = date) {
    const seq = ++dayFetchSeqRef.current;
    const cached = dietDayCache.get(targetDate);
    if (cached) {
      setDayDetail(cached);
      setLoadingDay(false);
    } else {
      setLoadingDay(true);
    }
    try {
      const data = await fetchDietDay(targetDate);
      if (seq !== dayFetchSeqRef.current) return;
      dietDayCache.set(targetDate, data);
      setDayDetail(data);
      setWriteError(null);
    } catch (e) {
      if (seq !== dayFetchSeqRef.current) return;
      if (!cached) {
        setWriteError(e instanceof Error ? e.message : "读取当日饮食失败");
      }
    } finally {
      if (seq === dayFetchSeqRef.current) setLoadingDay(false);
    }
  }

  // Defer network fetch until after first paint frame so "+" modal opens at 120fps without blocking!
  useEffect(() => {
    clearInlineEditState();
    const cached = dietDayCache.get(date);
    if (cached) {
      setDayDetail(cached);
      setLoadingDay(false);
    }
    const raf = window.requestAnimationFrame(() => {
      void refreshDay(date);
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  // Restore local draft if any for (date, mealType)
  useEffect(() => {
    const saved = loadLocalMealDraft(date, mealType);
    if (saved && (saved.text || saved.items.length)) {
      setInputText(saved.text);
      setDrafts(saved.items);
    } else {
      setInputText("");
      setDrafts([]);
    }
    setParseError(null);
    clearInlineEditState();
  }, [date, mealType, clearInlineEditState]);

  // Persist local draft automatically (Android offline resilience)
  useEffect(() => {
    if (inputText.trim() || drafts.length > 0) {
      saveLocalMealDraft({
        date,
        meal_type: mealType,
        text: inputText,
        items: drafts,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [date, mealType, inputText, drafts]);

  // Auto-flush offline outbox when network returns
  useEffect(() => {
    const onOnline = () => {
      if (loadDietOutbox().length > 0) {
        void handleFlushOutbox();
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runWrite(event: DietEvent, summary: string): Promise<boolean> {
    setSaving(true);
    setWriteError(null);
    try {
      await writeDietEvent(event);
      await refreshDay(date);
      onChanged();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "保存失败，请重试";
      if (err instanceof DietApiError && err.networkFailure) {
        const queued = enqueueDietOutbox(event, summary, msg);
        setOutbox(queued);
        setWriteError(`网络暂不可用，已离线暂存「${summary}」`);
      } else {
        setWriteError(msg);
      }
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleFlushOutbox() {
    setSyncingOutbox(true);
    try {
      const res = await flushDietOutbox();
      setOutbox(res.remaining);
      if (res.synced > 0) {
        await refreshDay(date);
        onChanged();
      }
      if (res.failed > 0) {
        setWriteError(`已同步 ${res.synced} 条，仍有 ${res.failed} 条待重试`);
      } else {
        setWriteError(null);
      }
    } finally {
      setSyncingOutbox(false);
    }
  }

  async function handleParse(preferComplex = false) {
    if (!inputText.trim() || parsing) return;
    setParsing(true);
    setParseError(null);
    try {
      const res = await parseDietText({
        date,
        meal_type: mealType,
        text: inputText.trim(),
        preferComplex,
      });
      setDrafts(res.items);
      setParseMeta(res.ai);
      if (!res.items.length) {
        setParseError("未识别到食物条目，请补充描述或手动录入");
      }
    } catch (e) {
      setParseError(e instanceof Error ? e.message : "解析失败，请稍后重试或手动录入");
    } finally {
      setParsing(false);
    }
  }

  function updateDraft(tempId: string, updater: (prev: ParsedFoodDraft) => ParsedFoodDraft) {
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? recomputeDraft(updater(d)) : d)));
  }

  async function handleCommitDrafts() {
    if (!drafts.length || saving) return;
    const missingQty = drafts.filter((d) => d.quantity == null || d.quantity <= 0 || !d.food_name.trim());
    if (missingQty.length > 0) {
      setWriteError(`请先补充「${missingQty[0].food_name || "未命名"}」的重量或数量`);
      return;
    }

    const items: DietEntryInput[] = drafts.map((d) => ({
      food_id: d.food_id,
      food_name: d.food_name.trim(),
      cooking_state: d.cooking_state,
      quantity: d.quantity!,
      unit: d.unit,
      grams: d.grams,
      kcal_per_100g: d.kcal_per_100g,
      protein_per_100g: d.protein_per_100g,
      carbs_per_100g: d.carbs_per_100g,
      fat_per_100g: d.fat_per_100g,
      kcal: d.kcal,
      protein_g: d.protein_g,
      carbs_g: d.carbs_g,
      fat_g: d.fat_g,
      source_type: d.source_type,
      estimation_status: d.estimation_status,
      raw_input: d.raw_segment || null,
    }));

    const shouldLockNewVvmDay =
      !dayDetail?.meta?.hasLegacy && (!dayDetail?.meta || dayDetail.meta.configuredSource === "auto");
    const ok = await runWrite(
      {
        eventId: crypto.randomUUID(),
        action: "commit_entries",
        date,
        meal_type: mealType,
        items,
        save_to_catalog: saveToCatalog,
        set_active_source: shouldLockNewVvmDay ? "vvm" : undefined,
        ai_model: parseMeta?.model ?? "manual",
        ai_request_id: parseMeta?.requestId ?? null,
      },
      `保存 ${MEAL_LABELS[mealType]} ${items.length} 项食物`,
    );
    if (ok) {
      setDrafts([]);
      setInputText("");
      setParseMeta(null);
      setParseError(null);
      saveLocalMealDraft(null);
    }
  }

  async function handleSaveNutritionLabel(e: React.FormEvent) {
    e.preventDefault();
    const servingG = labelBasis === "100g" ? 100 : Number(labelServingG);
    const rawEnergy = Number(labelEnergy);
    if (!labelName.trim() || !Number.isFinite(servingG) || servingG <= 0 || !Number.isFinite(rawEnergy) || rawEnergy < 0) {
      setWriteError("请填写食品名称、有效份量克数与热量数值。");
      return;
    }
    const factor = 100 / servingG;
    const kcalPer100 = roundDiet1((labelEnergyUnit === "kj" ? rawEnergy / 4.184 : rawEnergy) * factor);
    const parseOpt = (raw: string) => {
      if (!raw.trim()) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? roundDiet1(n * factor) : null;
    };
    const p100 = parseOpt(labelProtein);
    const c100 = parseOpt(labelCarbs);
    const f100 = parseOpt(labelFat);

    const foodId = `food_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const ok = await runWrite(
      {
        eventId: crypto.randomUUID(),
        action: "upsert_food",
        food: {
          id: foodId,
          name: labelName.trim(),
          brand: labelBrand.trim() || null,
          category: "packaged",
          cooking_state: "ready",
          default_unit: "g",
          grams_per_unit: labelBasis === "serving" ? servingG : null,
          kcal_per_100g: kcalPer100,
          protein_per_100g: p100,
          carbs_per_100g: c100,
          fat_per_100g: f100,
          source_type: "user_label",
          estimation_status: "exact_label",
          serving_desc: labelBasis === "serving" ? `每份 ${servingG}g` : "每 100g",
          is_favorite: labelFav,
        },
      },
      `录入营养标签「${labelName.trim()}」`,
    );

    if (ok) {
      if (labelAlsoAdd) {
        const g = labelBasis === "serving" ? servingG : 100;
        setDrafts((prev) => [
          ...prev,
          recomputeDraft({
            tempId: `lbl_${crypto.randomUUID().slice(0, 8)}`,
            food_id: foodId,
            food_name: labelName.trim(),
            cooking_state: "ready",
            cooking_method: null,
            quantity: g,
            unit: "g",
            grams: g,
            kcal_per_100g: kcalPer100,
            protein_per_100g: p100,
            carbs_per_100g: c100,
            fat_per_100g: f100,
            kcal: null,
            protein_g: null,
            carbs_g: null,
            fat_g: null,
            source_type: "user_label",
            estimation_status: "exact_label",
            matched_from: "user_label",
            needs_clarification: false,
            missing_fields: [],
            clarification_hints: [],
            raw_segment: `${labelName.trim()} ${g}g`,
          }),
        ]);
      }
      setShowLabelForm(false);
      setLabelName("");
      setLabelBrand("");
      setLabelEnergy("");
      setLabelProtein("");
      setLabelCarbs("");
      setLabelFat("");
    }
  }

  const mealEntries = useMemo(
    () => (dayDetail?.entries ?? []).filter((e) => e.meal_type === mealType),
    [dayDetail, mealType],
  );

  const draftTotals = useMemo(() => {
    const sum = (key: "kcal" | "protein_g" | "carbs_g" | "fat_g") => {
      const vals = drafts.map((d) => d[key]).filter((v): v is number => v != null && Number.isFinite(v));
      return vals.length ? roundDiet1(vals.reduce((a, b) => a + b, 0)) : null;
    };
    return {
      kcal: sum("kcal"),
      protein_g: sum("protein_g"),
      carbs_g: sum("carbs_g"),
      fat_g: sum("fat_g"),
    };
  }, [drafts]);

  // Live preview of meal totals while editing an entry inline
  const liveMealSummary = useMemo(() => {
    if (!editingEntry) {
      return dayDetail?.meals?.[mealType] ?? null;
    }
    return computeLiveMealTotals(mealEntries, editingEntry.id, {
      kcal: parseOptionalNumber(editKcal),
      protein_g: parseOptionalNumber(editProtein),
      carbs_g: parseOptionalNumber(editCarbs),
      fat_g: parseOptionalNumber(editFat),
    });
  }, [dayDetail, mealType, mealEntries, editingEntry, editKcal, editProtein, editCarbs, editFat]);

  function openEntryEdit(entry: DietEntry) {
    if (recalcTimerRef.current != null) {
      window.clearTimeout(recalcTimerRef.current);
      recalcTimerRef.current = null;
    }
    recalcSeqRef.current++;
    const baseline = buildDietUnitBaseline(entry);
    setEditingEntry(entry);
    setEditBaseline(baseline);
    setEditGrams(entry.grams != null ? String(entry.grams) : String(entry.quantity));
    setEditKcal(formatNumInput(entry.kcal));
    setEditProtein(formatNumInput(entry.protein_g));
    setEditCarbs(formatNumInput(entry.carbs_g));
    setEditFat(formatNumInput(entry.fat_g));
    setEditWeightError(null);
    setEditReestimating(false);
    editMacroTouchedRef.current = false;
  }

  function handleCancelEntryEdit() {
    if (window.history.state?.vvLayer === "diet-edit") {
      window.history.back();
    } else {
      clearInlineEditState();
    }
  }

  function handleEditGramsChange(raw: string) {
    setEditGrams(raw);
    if (!editingEntry) return;

    if (recalcTimerRef.current != null) {
      window.clearTimeout(recalcTimerRef.current);
      recalcTimerRef.current = null;
    }

    const trimmed = raw.trim();
    if (!trimmed) {
      setEditWeightError("请输入大于 0 的克重或数量");
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setEditWeightError("请输入大于 0 的有效数值");
      return;
    }
    setEditWeightError(null);

    const targetUnit: FoodUnit = editingEntry.unit === "ml" ? "ml" : "g";
    const scaled = scaleNutritionByWeight(editBaseline, parsed, targetUnit);

    if (scaled) {
      // Exact local proportional recalculation from unrounded baseline (zero drift, zero AI cost)
      setEditKcal(formatNumInput(scaled.kcal));
      setEditProtein(formatNumInput(scaled.protein_g));
      setEditCarbs(formatNumInput(scaled.carbs_g));
      setEditFat(formatNumInput(scaled.fat_g));
      setEditReestimating(false);
      return;
    }

    // Fallback when original entry lacked reliable per-unit nutrition: debounced single re-estimate
    if (editMacroTouchedRef.current) return;
    const seq = ++recalcSeqRef.current;
    const entryName = editingEntry.food_name;
    const unitLabel = targetUnit === "ml" ? "ml" : "g";
    recalcTimerRef.current = window.setTimeout(async () => {
      setEditReestimating(true);
      try {
        const res = await parseDietText({
          date,
          meal_type: mealType,
          text: `${entryName} ${parsed}${unitLabel}`,
        });
        if (seq !== recalcSeqRef.current || editMacroTouchedRef.current) return;
        const first = res.items[0];
        if (first) {
          setEditKcal(formatNumInput(first.kcal));
          setEditProtein(formatNumInput(first.protein_g));
          setEditCarbs(formatNumInput(first.carbs_g));
          setEditFat(formatNumInput(first.fat_g));
        }
      } catch {
        // Keep existing numbers intact if re-estimation fails
      } finally {
        if (seq === recalcSeqRef.current) setEditReestimating(false);
      }
    }, FALLBACK_AI_DEBOUNCE_MS);
  }

  async function handleSaveEntryEdit() {
    if (!editingEntry || saving) return;
    const g = Number(editGrams.trim());
    if (!Number.isFinite(g) || g <= 0) {
      setEditWeightError("克重/数量必须大于 0");
      return;
    }
    const kcal = parseOptionalNumber(editKcal);
    const protein = parseOptionalNumber(editProtein);
    const carbs = parseOptionalNumber(editCarbs);
    const fat = parseOptionalNumber(editFat);

    const newKcal100 = kcal != null ? roundDiet1((kcal * 100) / g) : null;
    const newProt100 = protein != null ? roundDiet1((protein * 100) / g) : null;
    const newCarbs100 = carbs != null ? roundDiet1((carbs * 100) / g) : null;
    const newFat100 = fat != null ? roundDiet1((fat * 100) / g) : null;
    const densityEdited =
      editMacroTouchedRef.current ||
      (editingEntry.kcal_per_100g != null && newKcal100 != null && Math.abs(editingEntry.kcal_per_100g - newKcal100) > 1.5) ||
      (editingEntry.kcal_per_100g == null && newKcal100 != null);
    const nextSource =
      editingEntry.source_type === "user_label"
        ? "user_label"
        : densityEdited
          ? "user_confirmed"
          : editingEntry.source_type;
    const nextEst: EstimationStatus =
      kcal == null
        ? "incomplete"
        : nextSource === "user_label"
          ? "exact_label"
          : nextSource === "local_ref"
            ? "reference"
            : nextSource === "ai_estimated"
              ? "ai_estimated"
              : "confirmed_local";

    const ok = await runWrite(
      {
        eventId: crypto.randomUUID(),
        action: "update_entry",
        entry_id: editingEntry.id,
        patch: {
          quantity: roundDiet1(g),
          unit: editingEntry.unit === "ml" ? "ml" : "g",
          grams: roundDiet1(g),
          kcal_per_100g: newKcal100,
          protein_per_100g: newProt100,
          carbs_per_100g: newCarbs100,
          fat_per_100g: newFat100,
          kcal,
          protein_g: protein,
          carbs_g: carbs,
          fat_g: fat,
          source_type: nextSource,
          estimation_status: nextEst,
        },
      },
      `更新「${editingEntry.food_name}」`,
    );
    if (ok) {
      handleCancelEntryEdit();
    }
  }

  return (
    <div
      className={`diet-backdrop is-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label="记录饮食"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleTriggerClose();
      }}
    >
      <div ref={sheetRef} className={`diet-sheet is-${phase}`}>
        <div className="diet-sheet-pinned">
          <header className="diet-sheet-head">
            <div className="diet-title-group">
              <h3>记录饮食</h3>
            </div>
            <div className="diet-date-nav">
              <button type="button" aria-label="前一天" onClick={() => setDate(shiftDate(date, -1))}>
                <ChevronLeft />
              </button>
              <button
                type="button"
                className="diet-date-btn vv-date-trigger"
                aria-label="选择饮食日期"
                aria-haspopup="dialog"
                aria-expanded={calOpen}
                onClick={() => setCalOpen(true)}
              >
                {date}
              </button>
              <button type="button" aria-label="后一天" onClick={() => setDate(shiftDate(date, 1))}>
                <ChevronRight />
              </button>
              {date !== beijingDate() && (
                <button type="button" className="diet-today-btn" onClick={() => setDate(beijingDate())}>
                  今天
                </button>
              )}
            </div>
            <GlassCalendar
              open={calOpen}
              value={date}
              maxDate={beijingDate()}
              title="选择饮食日期"
              onConfirm={(next) => setDate(next)}
              onClose={() => setCalOpen(false)}
            />
            <button
              type="button"
              className="diet-close-btn"
              aria-label="关闭饮食记录"
              onClick={handleTriggerClose}
            >
              <X />
            </button>
          </header>

          {/* Pinned 4-Meal Unified Liquid-Glass Sliding Selector (never shifts height across meals!) */}
          <div className="diet-meal-slider-bar">
            <LiquidSlider
              ariaLabel="选择餐次"
              options={MEAL_SLIDER_OPTIONS}
              value={mealType}
              onChange={setMealType}
            />
          </div>
        </div>

        <div className="diet-sheet-body">
          {/* Offline Outbox Banner (only shown when queued items exist) */}
          {outbox.length > 0 && (
            <div className="diet-banner diet-banner-warn" role="status">
              <div className="diet-banner-main">
                <CloudOff />
                <span>
                  待同步队列：<strong>{outbox.length}</strong> 条
                </span>
              </div>
              <div className="diet-banner-actions">
                <button type="button" disabled={syncingOutbox} onClick={() => void handleFlushOutbox()}>
                  <RefreshCw className={syncingOutbox ? "spin" : ""} />
                  重试
                </button>
                <button
                  type="button"
                  onClick={() => {
                    for (const item of outbox) removeDietOutboxItem(item.event.eventId);
                    setOutbox([]);
                  }}
                >
                  清空
                </button>
              </div>
            </div>
          )}

          {/* Simplified Natural Language Input + Inline Parse Button */}
          <section className="diet-card diet-input-card">
            <div className="diet-nl-compact">
              <textarea
                id="diet-nl-textarea"
                aria-label={`输入${MEAL_LABELS[mealType]}内容`}
                rows={2}
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  if (parseError) setParseError(null);
                }}
                placeholder={`输入${MEAL_LABELS[mealType]}，如：米饭 200g、鸡胸肉 150g、西兰花 100g`}
              />
              <button
                type="button"
                className="diet-nl-submit"
                aria-label="AI 解析预览"
                disabled={parsing || !inputText.trim()}
                onClick={() => void handleParse(false)}
              >
                <Sparkles className={parsing ? "vv-spin" : ""} />
                <span>{parsing ? "解析中" : "解析"}</span>
              </button>
            </div>

            {parseError && (
              <div className="diet-inline-error" role="alert">
                <span>{parseError}</span>
                <button type="button" disabled={parsing} onClick={() => void handleParse(false)}>
                  重试
                </button>
              </div>
            )}

            {writeError && (
              <div className="diet-inline-error" role="alert">
                <span>{writeError}</span>
                <button type="button" onClick={() => setWriteError(null)}>
                  关闭
                </button>
              </div>
            )}

            {/* Compact secondary manual & nutrition label toggle */}
            <div className="diet-more-entry-row">
              <button
                type="button"
                className="diet-more-toggle"
                aria-expanded={moreEntryOpen}
                onClick={() => setMoreEntryOpen((v) => !v)}
              >
                <span>手动逐项 / 营养标签</span>
                {moreEntryOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {moreEntryOpen && (
                <div className="diet-more-actions">
                  <button
                    type="button"
                    onClick={() => setDrafts((prev) => [...prev, makeManualDraft("")])}
                  >
                    <Plus size={14} />
                    手动添加
                  </button>
                  <button
                    type="button"
                    className={showLabelForm ? "on" : ""}
                    onClick={() => setShowLabelForm((v) => !v)}
                  >
                    <Tag size={14} />
                    营养标签
                  </button>
                </div>
              )}
            </div>

            {/* Packaged Food Nutrition Label Sub-Form */}
            {moreEntryOpen && showLabelForm && (
              <form className="diet-label-form" onSubmit={handleSaveNutritionLabel}>
                <div className="diet-label-head">
                  <strong>包装营养标签</strong>
                  <button type="button" onClick={() => setShowLabelForm(false)}>
                    收起
                  </button>
                </div>
                <div className="diet-label-grid">
                  <label>
                    食品名称 *
                    <input
                      required
                      value={labelName}
                      onChange={(e) => setLabelName(e.target.value)}
                      placeholder="如：无糖希腊酸奶"
                    />
                  </label>
                  <label>
                    品牌（可选）
                    <input
                      value={labelBrand}
                      onChange={(e) => setLabelBrand(e.target.value)}
                      placeholder="如：简爱 / 明治"
                    />
                  </label>
                  <label>
                    标签基准
                    <DashboardSelect
                      aria-label="标签基准"
                      value={labelBasis}
                      onValue={(v) => setLabelBasis(v as "100g" | "serving")}
                    >
                      <option value="100g">每 100g / 100ml</option>
                      <option value="serving">每份（自定义克数）</option>
                    </DashboardSelect>
                  </label>
                  {labelBasis === "serving" && (
                    <label>
                      每份克数 (g)
                      <input
                        type="text"
                        inputMode="decimal"
                        value={labelServingG}
                        onChange={(e) => setLabelServingG(e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    能量单位
                    <DashboardSelect
                      aria-label="能量单位"
                      value={labelEnergyUnit}
                      onValue={(v) => setLabelEnergyUnit(v as "kcal" | "kj")}
                    >
                      <option value="kcal">千卡 (kcal)</option>
                      <option value="kj">千焦 (kJ)</option>
                    </DashboardSelect>
                  </label>
                  <label>
                    能量 *
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={labelEnergy}
                      onChange={(e) => setLabelEnergy(e.target.value)}
                      placeholder={labelEnergyUnit === "kj" ? "如 450" : "如 108"}
                    />
                  </label>
                  <label>
                    蛋白质 (g)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={labelProtein}
                      onChange={(e) => setLabelProtein(e.target.value)}
                    />
                  </label>
                  <label>
                    碳水 (g)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={labelCarbs}
                      onChange={(e) => setLabelCarbs(e.target.value)}
                    />
                  </label>
                  <label>
                    脂肪 (g)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={labelFat}
                      onChange={(e) => setLabelFat(e.target.value)}
                    />
                  </label>
                </div>
                <div className="diet-label-foot">
                  <label className="diet-check">
                    <input
                      type="checkbox"
                      checked={labelAlsoAdd}
                      onChange={(e) => setLabelAlsoAdd(e.target.checked)}
                    />
                    同时加入待确认
                  </label>
                  <label className="diet-check">
                    <input
                      type="checkbox"
                      checked={labelFav}
                      onChange={(e) => setLabelFav(e.target.checked)}
                    />
                    收藏
                  </label>
                  <button type="submit" className="primary" disabled={saving}>
                    保存标签
                  </button>
                </div>
              </form>
            )}

            {/* Parse Preview & Manual Draft Cards (shown directly on parse success, no top banner) */}
            {drafts.length > 0 && (
              <div className="diet-preview-wrap">
                <div className="diet-preview-head">
                  <strong>待确认（{drafts.length} 项）</strong>
                  <div className="diet-preview-summary">
                    <span>{num(draftTotals.kcal, 0)} kcal</span>
                    <span>蛋 {num(draftTotals.protein_g, 1)}g</span>
                    <span>碳 {num(draftTotals.carbs_g, 1)}g</span>
                    <span>脂 {num(draftTotals.fat_g, 1)}g</span>
                  </div>
                </div>

                <div className="diet-draft-list">
                  {drafts.map((item) => (
                    <article key={item.tempId} className="diet-draft-card">
                      <div className="diet-draft-top">
                        <input
                          className="diet-name-input"
                          aria-label="食物名称"
                          value={item.food_name}
                          placeholder="食物名称"
                          onChange={(e) =>
                            updateDraft(item.tempId, (p) => ({
                              ...p,
                              food_name: e.target.value,
                              source_type: p.source_type === "user_label" ? "user_label" : "user_confirmed",
                            }))
                          }
                        />
                        <span className={badgeClass(item.estimation_status)}>
                          {ESTIMATION_LABELS[item.estimation_status]}
                        </span>
                        <button
                          type="button"
                          className="diet-icon-btn"
                          aria-label="移除该项"
                          onClick={() => setDrafts((prev) => prev.filter((x) => x.tempId !== item.tempId))}
                        >
                          <Trash2 />
                        </button>
                      </div>

                      {item.clarification_hints.length > 0 && (
                        <div className="diet-clarify-box">
                          <p>{item.clarification_hints.join("；")}</p>
                          <div className="diet-quick-chips">
                            {item.missing_fields.includes("weight") &&
                              [50, 100, 150, 200].map((g) => (
                                <button
                                  key={g}
                                  type="button"
                                  onClick={() =>
                                    updateDraft(item.tempId, (p) => ({
                                      ...p,
                                      quantity: g,
                                      unit: "g",
                                      grams: g,
                                      clarification_hints: p.clarification_hints.filter((h) => !h.includes("重")),
                                    }))
                                  }
                                >
                                  {g}g
                                </button>
                              ))}
                            {(["cooked", "raw", "ready"] as CookingState[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                className={item.cooking_state === st ? "on" : ""}
                                onClick={() =>
                                  updateDraft(item.tempId, (p) => ({
                                    ...p,
                                    cooking_state: st,
                                  }))
                                }
                              >
                                {COOKING_STATE_LABELS[st]}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="diet-draft-grid">
                        <label>
                          重量/数量
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="必填"
                            value={item.quantity ?? ""}
                            onChange={(e) => {
                              const q = e.target.value.trim() === "" ? null : Number(e.target.value);
                              if (q !== null && !Number.isFinite(q)) return;
                              updateDraft(item.tempId, (p) => ({
                                ...p,
                                quantity: q,
                                grams: p.unit === "g" || p.unit === "ml" ? q : p.grams,
                              }));
                            }}
                          />
                        </label>
                        <label>
                          单位
                          <DashboardSelect
                            aria-label="食物单位"
                            value={item.unit}
                            onValue={(v) => {
                              const u = v as FoodUnit;
                              updateDraft(item.tempId, (p) => ({
                                ...p,
                                unit: u,
                                grams: u === "g" || u === "ml" ? p.quantity : p.grams,
                              }));
                            }}
                          >
                            {(Object.keys(FOOD_UNIT_LABELS) as FoodUnit[]).map((u) => (
                              <option key={u} value={u}>
                                {FOOD_UNIT_LABELS[u]}
                              </option>
                            ))}
                          </DashboardSelect>
                        </label>
                        <label>
                          折合克重 (g)
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="克"
                            value={item.grams ?? ""}
                            onChange={(e) => {
                              const g = e.target.value.trim() === "" ? null : Number(e.target.value);
                              if (g !== null && !Number.isFinite(g)) return;
                              updateDraft(item.tempId, (p) => ({ ...p, grams: g }));
                            }}
                          />
                        </label>
                        <label>
                          每100g 热量
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.kcal_per_100g ?? ""}
                            onChange={(e) => {
                              const v = e.target.value.trim() === "" ? null : Number(e.target.value);
                              if (v !== null && !Number.isFinite(v)) return;
                              updateDraft(item.tempId, (p) => ({
                                ...p,
                                kcal_per_100g: v,
                                source_type: p.source_type === "user_label" ? "user_label" : "user_confirmed",
                                estimation_status: p.source_type === "user_label" ? "exact_label" : "confirmed_local",
                              }));
                            }}
                          />
                        </label>
                        <label>
                          每100g 蛋白
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.protein_per_100g ?? ""}
                            onChange={(e) => {
                              const v = e.target.value.trim() === "" ? null : Number(e.target.value);
                              if (v !== null && !Number.isFinite(v)) return;
                              updateDraft(item.tempId, (p) => ({
                                ...p,
                                protein_per_100g: v,
                                source_type: p.source_type === "user_label" ? "user_label" : "user_confirmed",
                              }));
                            }}
                          />
                        </label>
                        <label>
                          每100g 碳水
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.carbs_per_100g ?? ""}
                            onChange={(e) => {
                              const v = e.target.value.trim() === "" ? null : Number(e.target.value);
                              if (v !== null && !Number.isFinite(v)) return;
                              updateDraft(item.tempId, (p) => ({
                                ...p,
                                carbs_per_100g: v,
                                source_type: p.source_type === "user_label" ? "user_label" : "user_confirmed",
                              }));
                            }}
                          />
                        </label>
                        <label>
                          每100g 脂肪
                          <input
                            type="text"
                            inputMode="decimal"
                            value={item.fat_per_100g ?? ""}
                            onChange={(e) => {
                              const v = e.target.value.trim() === "" ? null : Number(e.target.value);
                              if (v !== null && !Number.isFinite(v)) return;
                              updateDraft(item.tempId, (p) => ({
                                ...p,
                                fat_per_100g: v,
                                source_type: p.source_type === "user_label" ? "user_label" : "user_confirmed",
                              }));
                            }}
                          />
                        </label>
                      </div>

                      <div className="diet-draft-result">
                        <span>
                          实际热量：<strong>{num(item.kcal, 1)} kcal</strong>
                        </span>
                        <span>蛋白 {num(item.protein_g, 1)}g</span>
                        <span>碳水 {num(item.carbs_g, 1)}g</span>
                        <span>脂肪 {num(item.fat_g, 1)}g</span>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="diet-commit-bar">
                  <label className="diet-check">
                    <input
                      type="checkbox"
                      checked={saveToCatalog}
                      onChange={(e) => setSaveToCatalog(e.target.checked)}
                    />
                    记住到个人食物库
                  </label>
                  <div className="diet-commit-btns">
                    <button
                      type="button"
                      onClick={() => {
                        setDrafts([]);
                        setParseMeta(null);
                        saveLocalMealDraft(null);
                      }}
                    >
                      清空
                    </button>
                    <button
                      type="button"
                      className="primary"
                      disabled={saving}
                      onClick={() => void handleCommitDrafts()}
                    >
                      <Check />
                      {saving ? "保存中…" : `保存到${MEAL_LABELS[mealType]}`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Current Meal Saved Entries (Simplified heading, no "已保存明细", no "存为常用套餐") */}
          <section className="diet-card diet-saved-section" aria-label="本餐已保存记录">
            <div className="diet-saved-head">
              <div>
                <h4>
                  {date} · {MEAL_LABELS[mealType]}（{mealEntries.length} 项）
                </h4>
                <small className="diet-muted-sm">
                  本餐合计：{num(liveMealSummary?.kcal, 0)} kcal · 蛋白 {num(liveMealSummary?.protein_g, 1)}g ·
                  碳水 {num(liveMealSummary?.carbs_g, 1)}g · 脂肪 {num(liveMealSummary?.fat_g, 1)}g
                </small>
              </div>
            </div>

            {loadingDay ? (
              <p className="diet-empty">正在读取记录…</p>
            ) : mealEntries.length === 0 ? (
              <p className="diet-empty">本餐暂无记录，可在上方直接输入食物名称与重量。</p>
            ) : (
              <div className="diet-entry-list">
                {mealEntries.map((entry) => (
                  <div key={entry.id} className="diet-entry-row">
                    {editingEntry?.id === entry.id ? (
                      <div className="diet-entry-edit">
                        <div className="diet-edit-head">
                          <strong>编辑「{entry.food_name}」</strong>
                          {editReestimating && <span className="diet-muted-sm">正在重算…</span>}
                        </div>
                        <div className="diet-edit-grid">
                          <label>
                            {entry.unit === "ml" ? "毫升 (ml)" : "克重 (g)"}
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="编辑克重"
                              value={editGrams}
                              onChange={(e) => handleEditGramsChange(e.target.value)}
                            />
                          </label>
                          <label>
                            热量 kcal
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="编辑热量"
                              value={editKcal}
                              onChange={(e) => {
                                editMacroTouchedRef.current = true;
                                setEditKcal(e.target.value);
                              }}
                            />
                          </label>
                          <label>
                            蛋白 g
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="编辑蛋白"
                              value={editProtein}
                              onChange={(e) => {
                                editMacroTouchedRef.current = true;
                                setEditProtein(e.target.value);
                              }}
                            />
                          </label>
                          <label>
                            碳水 g
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="编辑碳水"
                              value={editCarbs}
                              onChange={(e) => {
                                editMacroTouchedRef.current = true;
                                setEditCarbs(e.target.value);
                              }}
                            />
                          </label>
                          <label>
                            脂肪 g
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label="编辑脂肪"
                              value={editFat}
                              onChange={(e) => {
                                editMacroTouchedRef.current = true;
                                setEditFat(e.target.value);
                              }}
                            />
                          </label>
                        </div>
                        {editWeightError && (
                          <div className="diet-inline-error" role="alert">
                            <span>{editWeightError}</span>
                          </div>
                        )}
                        <div className="diet-row-actions">
                          <button type="button" onClick={handleCancelEntryEdit}>
                            取消
                          </button>
                          <button
                            type="button"
                            className="primary"
                            disabled={saving || Boolean(editWeightError)}
                            onClick={() => void handleSaveEntryEdit()}
                          >
                            {saving ? "保存中…" : "保存修改"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="diet-entry-main">
                          <div className="diet-catalog-title">
                            <strong>{entry.food_name}</strong>
                            <span className="diet-muted-sm">
                              {entry.quantity}
                              {FOOD_UNIT_LABELS[entry.unit]}
                              {entry.grams != null && entry.unit !== "g" && entry.unit !== "ml" ? ` (${entry.grams}g)` : ""}
                            </span>
                            <span className={badgeClass(entry.estimation_status)}>
                              {ESTIMATION_LABELS[entry.estimation_status]}
                            </span>
                          </div>
                          <small className="diet-muted-sm">
                            {num(entry.kcal, 1)} kcal · 蛋 {num(entry.protein_g, 1)}g · 碳 {num(entry.carbs_g, 1)}g · 脂{" "}
                            {num(entry.fat_g, 1)}g
                          </small>
                        </div>
                        <div className="diet-row-actions">
                          <button
                            type="button"
                            className="diet-icon-btn"
                            aria-label="编辑记录"
                            onClick={() => openEntryEdit(entry)}
                          >
                            <Edit3 />
                          </button>
                          <button
                            type="button"
                            className="diet-icon-btn"
                            aria-label="删除记录"
                            disabled={saving}
                            onClick={() =>
                              void runWrite(
                                { eventId: crypto.randomUUID(), action: "delete_entry", entry_id: entry.id },
                                `删除「${entry.food_name}」`,
                              )
                            }
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
