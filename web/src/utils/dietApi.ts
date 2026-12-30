import type {
  DietAck,
  DietDayDetailResponse,
  DietEntry,
  DietEvent,
  DietParseResponse,
  DietTemplate,
  FoodCatalogItem,
  MealType,
} from "../types/diet";

import {
  demoFetchDietAiUsage,
  demoFetchDietDay,
  demoFetchDietFoods,
  demoFetchDietTemplates,
  demoFetchRecentMeals,
  demoParseDietText,
  demoWriteDietEvent,
} from "../demo/demoStore";

export class DietApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly networkFailure = false,
  ) {
    super(message);
    this.name = "DietApiError";
  }
}

export function fetchDietDay(date: string): Promise<DietDayDetailResponse> {
  return demoFetchDietDay(date);
}

export function parseDietText(payload: {
  date: string;
  meal_type: MealType;
  text: string;
  preferComplex?: boolean;
}): Promise<DietParseResponse> {
  return demoParseDietText(payload);
}

export function writeDietEvent(event: DietEvent): Promise<DietAck & { success: true }> {
  return demoWriteDietEvent(event);
}

export async function fetchDietFoods(params?: {
  q?: string;
  favorites?: boolean;
  includeRef?: boolean;
  limit?: number;
}): Promise<FoodCatalogItem[]> {
  return demoFetchDietFoods(params);
}

export async function fetchDietTemplates(): Promise<DietTemplate[]> {
  return demoFetchDietTemplates();
}

export type RecentMealRecord = {
  date: string;
  meal_type: MealType;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  item_count: number;
  items: DietEntry[];
};

export async function fetchRecentMeals(limit = 12): Promise<RecentMealRecord[]> {
  return demoFetchRecentMeals(limit);
}

export type DietAiUsageResponse = {
  success: true;
  category: "diet_parse";
  limits: { dailyUsd: number; monthlyUsd: number; dailyMaxRequests: number };
  usage: {
    attempts: number;
    totalTokens: number | null;
    estimatedUsd: number | null;
  };
  budget: {
    dailyRequests: number;
    dailyAttempts: number;
    dailyEstimatedUsd: number;
    monthlyRequests: number;
    monthlyEstimatedUsd: number;
  };
};

export function fetchDietAiUsage(): Promise<DietAiUsageResponse> {
  return demoFetchDietAiUsage();
}
