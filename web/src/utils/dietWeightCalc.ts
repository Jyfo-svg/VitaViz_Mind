import type { DietEntry, FoodUnit } from "../types/diet";

/**
 * Unrounded per-unit (per-gram / per-ml / per-serving) nutrition baseline
 * captured once when opening an entry editor so repeated weight edits
 * (e.g. 160g -> 80g -> 160g) never accumulate rounding drift.
 */
export interface DietUnitBaseline {
  unit: FoodUnit;
  baseWeight: number;
  kcalPerUnit: number | null;
  proteinPerUnit: number | null;
  carbsPerUnit: number | null;
  fatPerUnit: number | null;
}

export interface ScaledNutrition {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
}

export function roundDiet1(n: number): number {
  const r = Math.round(n * 10) / 10;
  return Object.is(r, -0) ? 0 : r;
}

function isPositiveFinite(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

function isNonNegativeFinite(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/**
 * Build an unrounded per-unit nutrition baseline from an existing DietEntry.
 * Uses the entry's original total / weight first so returning to the original
 * weight reproduces the exact original kcal & macros (zero drift), and falls
 * back to per-100g fields when totals are absent.
 */
export function buildDietUnitBaseline(entry: Pick<
  DietEntry,
  | "unit"
  | "quantity"
  | "grams"
  | "kcal"
  | "protein_g"
  | "carbs_g"
  | "fat_g"
  | "kcal_per_100g"
  | "protein_per_100g"
  | "carbs_per_100g"
  | "fat_per_100g"
>): DietUnitBaseline | null {
  const baseWeight = isPositiveFinite(entry.grams)
    ? entry.grams
    : isPositiveFinite(entry.quantity)
      ? entry.quantity
      : null;

  if (baseWeight == null) return null;

  const isWeightUnit = entry.unit === "g" || entry.unit === "ml";
  const derivePerUnit = (
    total: number | null | undefined,
    per100: number | null | undefined,
  ): number | null => {
    if (isNonNegativeFinite(total)) {
      return total / baseWeight;
    }
    if (isWeightUnit && isNonNegativeFinite(per100)) {
      return per100 / 100;
    }
    return null;
  };

  const kcalPerUnit = derivePerUnit(entry.kcal, entry.kcal_per_100g);
  const proteinPerUnit = derivePerUnit(entry.protein_g, entry.protein_per_100g);
  const carbsPerUnit = derivePerUnit(entry.carbs_g, entry.carbs_per_100g);
  const fatPerUnit = derivePerUnit(entry.fat_g, entry.fat_per_100g);

  if (
    kcalPerUnit == null &&
    proteinPerUnit == null &&
    carbsPerUnit == null &&
    fatPerUnit == null
  ) {
    return null;
  }

  return {
    unit: entry.unit,
    baseWeight,
    kcalPerUnit,
    proteinPerUnit,
    carbsPerUnit,
    fatPerUnit,
  };
}

/**
 * Check whether weight scaling between the baseline unit and target unit is
 * dimensionally valid. Never silently equates grams (g) and milliliters (ml)
 * without an explicit density conversion.
 */
export function isCompatibleWeightUnit(baseUnit: FoodUnit, targetUnit: FoodUnit): boolean {
  if (baseUnit === targetUnit) return true;
  // Non-weight units (piece/bowl/cup/serving) backed by grams can be edited in grams
  if (targetUnit === "g" && baseUnit !== "ml") return true;
  return false;
}

/**
 * Proportionally scale calories and macros for a new weight using the
 * unrounded baseline. Returns null if the weight is empty/invalid/<=0 or
 * units are incompatible.
 */
export function scaleNutritionByWeight(
  baseline: DietUnitBaseline | null,
  newWeight: number,
  targetUnit?: FoodUnit,
): ScaledNutrition | null {
  if (!baseline) return null;
  if (!Number.isFinite(newWeight) || newWeight <= 0) return null;
  if (targetUnit && !isCompatibleWeightUnit(baseline.unit, targetUnit)) return null;

  const scale = (perUnit: number | null): number | null =>
    perUnit == null ? null : roundDiet1(perUnit * newWeight);

  return {
    kcal: scale(baseline.kcalPerUnit),
    protein_g: scale(baseline.proteinPerUnit),
    carbs_g: scale(baseline.carbsPerUnit),
    fat_g: scale(baseline.fatPerUnit),
  };
}

/**
 * Compute live preview meal totals when one entry is being edited inline.
 */
export function computeLiveMealTotals(
  entries: DietEntry[],
  editingId: string | null,
  override: ScaledNutrition | null,
): { kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null } {
  const sumKey = (key: "kcal" | "protein_g" | "carbs_g" | "fat_g"): number | null => {
    let acc = 0;
    let count = 0;
    for (const entry of entries) {
      const val = editingId && entry.id === editingId && override ? override[key] : entry[key];
      if (typeof val === "number" && Number.isFinite(val)) {
        acc += val;
        count++;
      }
    }
    return count > 0 ? roundDiet1(acc) : null;
  };

  return {
    kcal: sumKey("kcal"),
    protein_g: sumKey("protein_g"),
    carbs_g: sumKey("carbs_g"),
    fat_g: sumKey("fat_g"),
  };
}
