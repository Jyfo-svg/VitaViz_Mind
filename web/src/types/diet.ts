export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "早餐",
  lunch: "午餐",
  dinner: "晚餐",
  snack: "加餐",
};

export const COOKING_STATES = ["raw", "cooked", "ready", "unspecified"] as const;
export type CookingState = (typeof COOKING_STATES)[number];

export const COOKING_STATE_LABELS: Record<CookingState, string> = {
  raw: "生重",
  cooked: "熟重",
  ready: "即食/包装",
  unspecified: "未注明",
};

export const FOOD_UNITS = ["g", "ml", "piece", "serving"] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];

export const FOOD_UNIT_LABELS: Record<FoodUnit, string> = {
  g: "克",
  ml: "毫升",
  piece: "个/根",
  serving: "份",
};

export const FOOD_SOURCE_TYPES = [
  "user_label",
  "user_confirmed",
  "local_ref",
  "ai_estimated",
  "manual_entry",
] as const;
export type DietSourceType = (typeof FOOD_SOURCE_TYPES)[number];

export const CATALOG_SOURCE_TYPES = [
  "user_label",
  "user_confirmed",
  "local_ref",
  "ai_estimated",
] as const;
export type CatalogSourceType = (typeof CATALOG_SOURCE_TYPES)[number];

export const ESTIMATION_STATUSES = [
  "exact_label",
  "confirmed_local",
  "reference",
  "ai_estimated",
  "incomplete",
] as const;
export type EstimationStatus = (typeof ESTIMATION_STATUSES)[number];

export const ESTIMATION_LABELS: Record<EstimationStatus, string> = {
  exact_label: "实测标签",
  confirmed_local: "已确认库",
  reference: "参考库",
  ai_estimated: "AI 估算",
  incomplete: "待补充",
};

export const DAY_COMPLETENESS = ["empty", "partial", "complete"] as const;
export type DayCompleteness = (typeof DAY_COMPLETENESS)[number];

export const DAY_SOURCE_POLICIES = ["auto", "vvm", "official"] as const;
export type DaySourcePolicy = (typeof DAY_SOURCE_POLICIES)[number];
export type DaySourcePolicyInput = DaySourcePolicy | "legacy";

export type FoodCatalogItem = {
  id: string;
  name: string;
  normalized_name: string;
  aliases: string[];
  category: string;
  cooking_state: CookingState;
  default_unit: FoodUnit;
  grams_per_unit: number | null;
  kcal_per_100g: number | null;
  protein_per_100g: number | null;
  carbs_per_100g: number | null;
  fat_per_100g: number | null;
  source_type: CatalogSourceType;
  estimation_status: EstimationStatus;
  brand: string | null;
  serving_desc: string | null;
  is_favorite: boolean;
  use_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DietEntry = {
  id: string;
  date: string;
  meal_type: MealType;
  food_id: string | null;
  food_name: string;
  cooking_state: CookingState;
  quantity: number;
  unit: FoodUnit;
  grams: number | null;
  kcal_per_100g: number | null;
  protein_per_100g: number | null;
  carbs_per_100g: number | null;
  fat_per_100g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source_type: DietSourceType;
  estimation_status: EstimationStatus;
  raw_input: string | null;
  ai_model: string | null;
  ai_request_id: string | null;
  created_at: string;
  updated_at: string;
};

export type DietMealSummary = {
  date: string;
  meal_type: MealType;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  item_count: number;
  missing_kcal_count: number;
  missing_macro_count: number;
  estimated_count: number;
  updated_at: string;
};

export type DietDaySummary = {
  date: string;
  vvm_intake_kcal: number | null;
  vvm_breakfast_kcal: number | null;
  vvm_lunch_kcal: number | null;
  vvm_dinner_kcal: number | null;
  vvm_snack_kcal: number | null;
  vvm_protein_g: number | null;
  vvm_carbs_g: number | null;
  vvm_fat_g: number | null;
  vvm_meals: number;
  vvm_foods: number;
  vvm_missing_macro_foods: number;
  vvm_estimated_foods: number;
  completeness: DayCompleteness;
  active_source: DaySourcePolicy;
  source_confirmed_at: string | null;
  source_note: string | null;
  updated_at: string;
};

export type DietDayMeta = {
  activeSource: "vvm" | "adb" | "manual" | "csv" | "none";
  configuredSource: DaySourcePolicy;
  ownershipLocked: boolean;
  completeness: DayCompleteness;
  hasLegacy: boolean;
  hasVvm: boolean;
  legacySource: "adb" | "manual" | "csv" | null;
  legacyIntakeKcal: number | null;
  vvmIntakeKcal: number | null;
  estimatedFoods: number;
  missingMacroFoods: number;
  foods: number;
  meals: number;
  sourceConfirmedAt: string | null;
  sourceNote: string | null;
};

export type DietTemplateItem = {
  food_id: string | null;
  food_name: string;
  cooking_state: CookingState;
  quantity: number;
  unit: FoodUnit;
  grams: number | null;
  kcal_per_100g: number | null;
  protein_per_100g: number | null;
  carbs_per_100g: number | null;
  fat_per_100g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source_type: DietSourceType;
  estimation_status: EstimationStatus;
};

export type DietTemplate = {
  id: string;
  name: string;
  default_meal_type: MealType | null;
  items: DietTemplateItem[];
  total_kcal: number | null;
  total_protein_g: number | null;
  total_carbs_g: number | null;
  total_fat_g: number | null;
  use_count: number;
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DietEntryInput = {
  food_id?: string | null;
  food_name: string;
  cooking_state?: CookingState;
  quantity: number;
  unit: FoodUnit;
  grams?: number | null;
  kcal_per_100g?: number | null;
  protein_per_100g?: number | null;
  carbs_per_100g?: number | null;
  fat_per_100g?: number | null;
  kcal?: number | null;
  protein_g?: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
  source_type: DietSourceType;
  estimation_status: EstimationStatus;
  raw_input?: string | null;
  is_favorite?: boolean;
};

export type FoodCatalogInput = {
  id?: string;
  name: string;
  aliases?: string[];
  category?: string;
  cooking_state?: CookingState;
  default_unit?: FoodUnit;
  grams_per_unit?: number | null;
  kcal_per_100g?: number | null;
  protein_per_100g?: number | null;
  carbs_per_100g?: number | null;
  fat_per_100g?: number | null;
  source_type: CatalogSourceType;
  estimation_status?: EstimationStatus;
  brand?: string | null;
  serving_desc?: string | null;
  is_favorite?: boolean;
};

export type DietTemplateInput = {
  id?: string;
  name: string;
  default_meal_type?: MealType | null;
  items: DietEntryInput[];
};

export type ClarificationMissingField = "weight" | "cooking_state" | "cooking_method" | "nutrition";

export type ParsedFoodDraft = {
  tempId: string;
  food_id: string | null;
  food_name: string;
  cooking_state: CookingState;
  cooking_method: string | null;
  quantity: number | null;
  unit: FoodUnit;
  grams: number | null;
  kcal_per_100g: number | null;
  protein_per_100g: number | null;
  carbs_per_100g: number | null;
  fat_per_100g: number | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  source_type: DietSourceType;
  estimation_status: EstimationStatus;
  matched_from: "user_label" | "user_confirmed" | "local_ref" | "ai_cache" | "ai_live" | "incomplete";
  needs_clarification: boolean;
  missing_fields: ClarificationMissingField[];
  clarification_hints: string[];
  raw_segment: string;
};

export type DietParseResponse = {
  success: true;
  date: string;
  meal_type: MealType;
  items: ParsedFoodDraft[];
  totals: {
    kcal: number | null;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
    item_count: number;
    missing_kcal_count: number;
    missing_macro_count: number;
    estimated_count: number;
    incomplete_count: number;
  };
  ai: {
    called: boolean;
    model: string;
    requestId: string | null;
    cacheHits: number;
    aiParsedCount: number;
    escalated: boolean;
    usage: {
      promptTokens: number | null;
      completionTokens: number | null;
      totalTokens: number | null;
      estimatedUsd: number | null;
    } | null;
    warning?: string;
  };
};

export type DietDayDetailResponse = {
  success: true;
  version: string;
  date: string;
  entries: DietEntry[];
  meals: Record<MealType, DietMealSummary | null>;
  day: DietDaySummary | null;
  meta: DietDayMeta;
  effective: {
    source: DietDayMeta["activeSource"];
    intake_kcal: number | null;
    breakfast_kcal: number | null;
    lunch_kcal: number | null;
    dinner_kcal: number | null;
    snack_kcal: number | null;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
    total_kcal: number | null;
    balance_kcal: number | null;
  };
  legacy: {
    source: "adb" | "manual" | "csv" | null;
    intake_kcal: number | null;
    breakfast_kcal: number | null;
    lunch_kcal: number | null;
    dinner_kcal: number | null;
    snack_kcal: number | null;
    protein_g: number | null;
    carbs_g: number | null;
    fat_g: number | null;
  } | null;
};

export type DietEvent =
  | {
      eventId: string;
      action: "commit_entries";
      date: string;
      meal_type: MealType;
      items: DietEntryInput[];
      save_to_catalog?: boolean;
      set_completeness?: DayCompleteness;
      set_active_source?: DaySourcePolicyInput;
      ai_model?: string | null;
      ai_request_id?: string | null;
    }
  | {
      eventId: string;
      action: "update_entry";
      entry_id: string;
      patch: Partial<DietEntryInput> & { meal_type?: MealType; date?: string };
    }
  | {
      eventId: string;
      action: "delete_entry";
      entry_id: string;
    }
  | {
      eventId: string;
      action: "copy_meal";
      source_date: string;
      source_meal_type: MealType;
      target_date: string;
      target_meal_type: MealType;
    }
  | {
      eventId: string;
      action: "apply_template";
      template_id: string;
      date: string;
      meal_type: MealType;
      scale?: number;
    }
  | {
      eventId: string;
      action: "set_day_policy";
      date: string;
      active_source?: DaySourcePolicyInput;
      completeness?: DayCompleteness;
      source_note?: string | null;
    }
  | {
      eventId: string;
      action: "upsert_food";
      food: FoodCatalogInput;
    }
  | {
      eventId: string;
      action: "toggle_favorite";
      food_id: string;
      is_favorite: boolean;
    }
  | {
      eventId: string;
      action: "delete_food";
      food_id: string;
    }
  | {
      eventId: string;
      action: "save_template";
      template: DietTemplateInput;
    }
  | {
      eventId: string;
      action: "delete_template";
      template_id: string;
    };

export type DietAck = {
  stream: string;
  seq: number;
  rev: number;
  version: string;
  id: string;
  digest: string;
  result: "applied" | "unchanged";
  affectedDates: string[];
  createdIds?: string[];
};

export function beijingDate(offsetDays = 0, now = new Date()): string {
  const shifted = new Date(now.getTime() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(shifted);
}
