import type {
  DietEntry,
  DietTemplate,
  FoodCatalogItem,
  MealType,
} from "../types/diet";
import type { Daily } from "../types/health";
import { beijingToday, shiftDateStr } from "../utils/beijingDate";
import type { Ride } from "../utils/cycling";

/**
 * 100% synthetic, deterministic fictional health dataset generator for VitaViz Showcase.
 * Covers multi-year history (2024-01-01 .. today) with realistic seasonal variation
 * across sleep, heart rate, steps, energy, diet, cycling, fitness, and running.
 * Contains ZERO real user data or authority database excerpts.
 */

export interface SyntheticDataset {
  records: Daily[];
  rides: Ride[];
  catalog: FoodCatalogItem[];
  templates: DietTemplate[];
  recentDietEntries: DietEntry[];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function formatHm(totalMinutes: number): string {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, "0");
  const mm = String(m % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

interface CatalogSeed {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  cooking_state: FoodCatalogItem["cooking_state"];
  default_unit: FoodCatalogItem["default_unit"];
  grams_per_unit: number | null;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  favorite?: boolean;
}

const CATALOG_SEEDS: CatalogSeed[] = [
  { id: "demo_food_oats", name: "即食燕麦片", aliases: ["燕麦", "燕麦粥"], category: "谷物主食", cooking_state: "raw", default_unit: "g", grams_per_unit: null, kcal: 372, protein: 13.5, carbs: 66.2, fat: 6.8, favorite: true },
  { id: "demo_food_egg", name: "水煮鸡蛋", aliases: ["鸡蛋", "白煮蛋"], category: "蛋奶蛋白", cooking_state: "cooked", default_unit: "piece", grams_per_unit: 55, kcal: 144, protein: 12.6, carbs: 1.1, fat: 9.8, favorite: true },
  { id: "demo_food_milk", name: "低脂鲜牛奶", aliases: ["牛奶", "脱脂奶"], category: "蛋奶蛋白", cooking_state: "ready", default_unit: "ml", grams_per_unit: 250, kcal: 46, protein: 3.4, carbs: 4.9, fat: 1.5, favorite: true },
  { id: "demo_food_toast", name: "全麦吐司", aliases: ["吐司", "全麦面包"], category: "谷物主食", cooking_state: "ready", default_unit: "piece", grams_per_unit: 45, kcal: 252, protein: 9.4, carbs: 45.8, fat: 3.6, favorite: true },
  { id: "demo_food_chicken", name: "香煎鸡胸肉", aliases: ["鸡胸肉", "鸡肉"], category: "肉禽海鲜", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 158, protein: 29.8, carbs: 0.6, fat: 3.6, favorite: true },
  { id: "demo_food_rice", name: "杂粮米饭", aliases: ["米饭", "糙米饭", "白米饭"], category: "谷物主食", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 122, protein: 2.8, carbs: 26.4, fat: 0.6, favorite: true },
  { id: "demo_food_broccoli", name: "白灼西蓝花", aliases: ["西蓝花", "西兰花", "青菜"], category: "蔬菜菌菇", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 36, protein: 3.2, carbs: 5.4, fat: 0.4, favorite: true },
  { id: "demo_food_salmon", name: "香煎三文鱼", aliases: ["三文鱼", "鲑鱼"], category: "肉禽海鲜", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 206, protein: 22.1, carbs: 0, fat: 13.0, favorite: true },
  { id: "demo_food_beef", name: "卤牛腱肉", aliases: ["牛肉", "牛腱", "瘦牛肉"], category: "肉禽海鲜", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 168, protein: 26.5, carbs: 1.8, fat: 5.8, favorite: true },
  { id: "demo_food_shrimp", name: "白灼基围虾", aliases: ["虾仁", "大虾", "基围虾"], category: "肉禽海鲜", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 99, protein: 21.0, carbs: 0.8, fat: 1.1 },
  { id: "demo_food_tofu", name: "香煎北豆腐", aliases: ["豆腐", "老豆腐"], category: "豆制品", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 118, protein: 11.4, carbs: 3.2, fat: 6.4 },
  { id: "demo_food_sweetpotato", name: "蒸红薯", aliases: ["红薯", "地瓜", "紫薯"], category: "谷物主食", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 96, protein: 1.6, carbs: 22.3, fat: 0.2 },
  { id: "demo_food_corn", name: "水煮甜玉米", aliases: ["玉米"], category: "谷物主食", cooking_state: "cooked", default_unit: "piece", grams_per_unit: 180, kcal: 106, protein: 3.4, carbs: 22.1, fat: 1.2 },
  { id: "demo_food_noodle", name: "清汤牛肉面", aliases: ["牛肉面", "面条", "荞麦面"], category: "谷物主食", cooking_state: "cooked", default_unit: "serving", grams_per_unit: 380, kcal: 136, protein: 7.4, carbs: 20.5, fat: 2.6 },
  { id: "demo_food_yogurt", name: "无糖希腊酸奶", aliases: ["酸奶", "希腊酸奶"], category: "蛋奶蛋白", cooking_state: "ready", default_unit: "g", grams_per_unit: 150, kcal: 78, protein: 8.6, carbs: 4.5, fat: 2.8, favorite: true },
  { id: "demo_food_banana", name: "香蕉", aliases: ["一根香蕉"], category: "水果坚果", cooking_state: "ready", default_unit: "piece", grams_per_unit: 110, kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.3, favorite: true },
  { id: "demo_food_apple", name: "红富士苹果", aliases: ["苹果"], category: "水果坚果", cooking_state: "ready", default_unit: "piece", grams_per_unit: 180, kcal: 54, protein: 0.3, carbs: 13.8, fat: 0.2 },
  { id: "demo_food_blueberry", name: "新鲜蓝莓", aliases: ["蓝莓"], category: "水果坚果", cooking_state: "ready", default_unit: "g", grams_per_unit: 100, kcal: 57, protein: 0.7, carbs: 14.5, fat: 0.3 },
  { id: "demo_food_nuts", name: "原味每日坚果", aliases: ["坚果", "巴旦木", "核桃"], category: "水果坚果", cooking_state: "ready", default_unit: "serving", grams_per_unit: 25, kcal: 598, protein: 18.2, carbs: 20.4, fat: 51.0 },
  { id: "demo_food_latte", name: "冰美式 / 无糖拿铁", aliases: ["拿铁", "咖啡", "美式"], category: "饮品补给", cooking_state: "ready", default_unit: "ml", grams_per_unit: 320, kcal: 38, protein: 2.1, carbs: 3.4, fat: 1.6 },
  { id: "demo_food_whey", name: "乳清蛋白粉", aliases: ["蛋白粉", "蛋白奶昔"], category: "饮品补给", cooking_state: "ready", default_unit: "serving", grams_per_unit: 32, kcal: 385, protein: 76.0, carbs: 8.5, fat: 5.2, favorite: true },
  { id: "demo_food_gel", name: "运动能量胶", aliases: ["能量胶", "骑行补给"], category: "饮品补给", cooking_state: "ready", default_unit: "serving", grams_per_unit: 40, kcal: 260, protein: 0.5, carbs: 64.0, fat: 0.2 },
  { id: "demo_food_salad", name: "鸡肉藜麦沙拉", aliases: ["沙拉", "轻食"], category: "蔬菜菌菇", cooking_state: "ready", default_unit: "serving", grams_per_unit: 280, kcal: 112, protein: 9.8, carbs: 10.6, fat: 3.4 },
  { id: "demo_food_spinach", name: "蒜蓉菠菜", aliases: ["菠菜", "时蔬", "炒青菜"], category: "蔬菜菌菇", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 52, protein: 2.9, carbs: 4.5, fat: 2.6 },
  { id: "demo_food_tomato_egg", name: "番茄炒蛋", aliases: ["西红柿炒鸡蛋"], category: "家常菜肴", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 96, protein: 5.6, carbs: 5.4, fat: 5.8 },
  { id: "demo_food_dumpling", name: "鲜虾鸡肉水饺", aliases: ["饺子", "水饺"], category: "谷物主食", cooking_state: "cooked", default_unit: "g", grams_per_unit: null, kcal: 196, protein: 10.4, carbs: 26.8, fat: 5.2 },
];

export function buildCatalog(): FoodCatalogItem[] {
  const now = "2026-12-20T08:00:00.000Z";
  return CATALOG_SEEDS.map((s, idx) => ({
    id: s.id,
    name: s.name,
    normalized_name: s.name.toLowerCase(),
    aliases: s.aliases,
    category: s.category,
    cooking_state: s.cooking_state,
    default_unit: s.default_unit,
    grams_per_unit: s.grams_per_unit,
    kcal_per_100g: s.kcal,
    protein_per_100g: s.protein,
    carbs_per_100g: s.carbs,
    fat_per_100g: s.fat,
    source_type: s.favorite ? "user_confirmed" : "local_ref",
    estimation_status: s.favorite ? "confirmed_local" : "reference",
    brand: null,
    serving_desc: s.grams_per_unit ? `约 ${s.grams_per_unit}g / 份` : null,
    is_favorite: Boolean(s.favorite),
    use_count: s.favorite ? 18 - (idx % 7) : 4 + (idx % 5),
    last_used_at: now,
    created_at: "2024-01-01T00:00:00.000Z",
    updated_at: now,
  }));
}

function makeTemplateItem(catalog: Map<string, FoodCatalogItem>, foodId: string, grams: number) {
  const f = catalog.get(foodId)!;
  const factor = grams / 100;
  return {
    food_id: f.id,
    food_name: f.name,
    cooking_state: f.cooking_state,
    quantity: grams,
    unit: "g" as const,
    grams,
    kcal_per_100g: f.kcal_per_100g,
    protein_per_100g: f.protein_per_100g,
    carbs_per_100g: f.carbs_per_100g,
    fat_per_100g: f.fat_per_100g,
    kcal: round1((f.kcal_per_100g ?? 0) * factor),
    protein_g: round1((f.protein_per_100g ?? 0) * factor),
    carbs_g: round1((f.carbs_per_100g ?? 0) * factor),
    fat_g: round1((f.fat_per_100g ?? 0) * factor),
    source_type: "user_confirmed" as const,
    estimation_status: "confirmed_local" as const,
  };
}

export function buildTemplates(catalogList: FoodCatalogItem[]): DietTemplate[] {
  const map = new Map(catalogList.map((f) => [f.id, f]));
  const defs: { id: string; name: string; meal: MealType; picks: [string, number][] }[] = [
    {
      id: "demo_tpl_breakfast",
      name: "高蛋白活力早餐",
      meal: "breakfast",
      picks: [
        ["demo_food_oats", 50],
        ["demo_food_egg", 110],
        ["demo_food_milk", 250],
      ],
    },
    {
      id: "demo_tpl_lunch",
      name: "工作日均衡午餐",
      meal: "lunch",
      picks: [
        ["demo_food_rice", 180],
        ["demo_food_chicken", 150],
        ["demo_food_broccoli", 160],
      ],
    },
    {
      id: "demo_tpl_dinner",
      name: "低脂恢复晚餐",
      meal: "dinner",
      picks: [
        ["demo_food_sweetpotato", 160],
        ["demo_food_salmon", 130],
        ["demo_food_spinach", 150],
      ],
    },
    {
      id: "demo_tpl_postworkout",
      name: "训练后蛋白补给",
      meal: "snack",
      picks: [
        ["demo_food_whey", 32],
        ["demo_food_banana", 110],
      ],
    },
  ];
  return defs.map((d, i) => {
    const items = d.picks.map(([id, g]) => makeTemplateItem(map, id, g));
    return {
      id: d.id,
      name: d.name,
      default_meal_type: d.meal,
      items,
      total_kcal: round1(items.reduce((s, x) => s + (x.kcal ?? 0), 0)),
      total_protein_g: round1(items.reduce((s, x) => s + (x.protein_g ?? 0), 0)),
      total_carbs_g: round1(items.reduce((s, x) => s + (x.carbs_g ?? 0), 0)),
      total_fat_g: round1(items.reduce((s, x) => s + (x.fat_g ?? 0), 0)),
      use_count: 14 - i * 2,
      last_used_at: "2026-12-26T04:00:00.000Z",
      created_at: "2025-03-01T00:00:00.000Z",
      updated_at: "2026-12-26T04:00:00.000Z",
    };
  });
}

function makeDietEntry(
  catalogMap: Map<string, FoodCatalogItem>,
  date: string,
  meal: MealType,
  foodId: string,
  grams: number,
  idx: number,
): DietEntry {
  const f = catalogMap.get(foodId)!;
  const factor = grams / 100;
  const iso = `${date}T12:00:00.000Z`;
  return {
    id: `demo_entry_${date}_${meal}_${idx}`,
    date,
    meal_type: meal,
    food_id: f.id,
    food_name: f.name,
    cooking_state: f.cooking_state,
    quantity: grams,
    unit: "g",
    grams,
    kcal_per_100g: f.kcal_per_100g,
    protein_per_100g: f.protein_per_100g,
    carbs_per_100g: f.carbs_per_100g,
    fat_per_100g: f.fat_per_100g,
    kcal: round1((f.kcal_per_100g ?? 0) * factor),
    protein_g: round1((f.protein_per_100g ?? 0) * factor),
    carbs_g: round1((f.carbs_per_100g ?? 0) * factor),
    fat_g: round1((f.fat_per_100g ?? 0) * factor),
    source_type: "user_confirmed",
    estimation_status: "confirmed_local",
    raw_input: null,
    ai_model: null,
    ai_request_id: null,
    created_at: iso,
    updated_at: iso,
  };
}

let cachedDataset: SyntheticDataset | null = null;
let cachedForDate = "";

export function getSyntheticDataset(endDate = beijingToday()): SyntheticDataset {
  if (cachedDataset && cachedForDate === endDate) return cachedDataset;

  const startDate = "2024-01-01";
  const rand = mulberry32(20261227);
  const catalog = buildCatalog();
  const catalogMap = new Map(catalog.map((c) => [c.id, c]));
  const templates = buildTemplates(catalog);

  const records: Daily[] = [];
  const rides: Ride[] = [];
  const recentDietEntries: DietEntry[] = [];

  const startMs = Date.parse(`${startDate}T12:00:00+08:00`);
  const endMs = Date.parse(`${endDate}T12:00:00+08:00`);
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
  const recentDietCutoff = shiftDateStr(endDate, -35);

  // Fictional persona baseline (distinct from any real person)
  const FICTIONAL_RESTING_KCAL = 1620;

  for (let i = 0; i < totalDays; i++) {
    const date = shiftDateStr(startDate, i);
    const dt = new Date(`${date}T12:00:00+08:00`);
    const dow = dt.getUTCDay(); // 0=Sun..6=Sat
    const isWeekend = dow === 0 || dow === 6;
    const dayOfYear = (i % 365) / 365;
    const seasonWave = Math.sin(dayOfYear * Math.PI * 2 - Math.PI / 2); // -1 winter, +1 summer
    const fitnessImprovement = (i / totalDays) * 0.08; // gentle multi-year aerobic improvement

    // --- 1. Sleep (realistic 6.3h - 8.6h, weekend slightly longer, occasional short night) ---
    const sleepBase = isWeekend ? 472 : 438;
    const sleepNoise = (rand() - 0.48) * 68;
    const nightMinutes = Math.round(clamp(sleepBase + sleepNoise - seasonWave * 8, 355, 535));
    const hasNap = isWeekend ? rand() < 0.36 : rand() < 0.14;
    const napMinutes = hasNap ? Math.round(20 + rand() * 32) : null;
    const totalSleep = nightMinutes + (napMinutes ?? 0);
    const deepRatio = clamp(0.22 + (rand() - 0.5) * 0.07, 0.16, 0.30);
    const remRatio = clamp(0.21 + (rand() - 0.5) * 0.06, 0.15, 0.27);
    const deepMinutes = Math.round(nightMinutes * deepRatio);
    const remMinutes = Math.round(nightMinutes * remRatio);
    const lightMinutes = Math.max(60, nightMinutes - deepMinutes - remMinutes);
    const awakeMinutes = Math.round(4 + rand() * 14);
    const awakeCount = Math.max(1, Math.round(1 + rand() * 3));
    const efficiencyPct = round1(clamp((nightMinutes / (nightMinutes + awakeMinutes + 12)) * 100, 82, 97.5));
    const wakeClockMin = (isWeekend ? 8 * 60 + 15 : 7 * 60 + 5) + Math.round((rand() - 0.45) * 48);
    const wakeTime = formatHm(wakeClockMin);

    // --- 2. Heart rate (fictional resting ~53-61 bpm improving slightly over 3 years) ---
    const restingBpm = Math.round(clamp(58.5 - fitnessImprovement * 26 + (rand() - 0.5) * 5.2, 50, 65));
    const minBpm = Math.max(44, restingBpm - Math.round(5 + rand() * 5));
    const sleepBpm = round1(restingBpm + 0.8 + (rand() - 0.5) * 2.2);
    const sleepSpo2 = round1(clamp(97.8 + (rand() - 0.5) * 1.4, 95.8, 99.4));

    // --- 3. Workouts (Cycling, Strength/Fitness, Running) ---
    const workouts: Daily["workouts"] = [];
    let dayWorkoutKcal = 0;
    let peakHrBoost = 0;

    // Cycling: ~2x/week in warmer months, ~1x/week in winter (Sat/Sun/Wed)
    const rideChance = (isWeekend ? 0.44 : dow === 3 ? 0.24 : 0.05) + seasonWave * 0.10;
    if (rand() < rideChance) {
      const km = round1(clamp((isWeekend ? 44 : 26) + (rand() - 0.35) * 32 + seasonWave * 8, 16, 92));
      const speed = round1(clamp(25.2 + fitnessImprovement * 18 + (rand() - 0.5) * 4.4, 21.5, 32.8));
      const moving = Math.round((km / speed) * 60);
      const elapsed = moving + Math.round(4 + rand() * 14);
      const ascent = Math.round(km * (5.5 + rand() * 9.5));
      const avgPower = Math.round(clamp(172 + fitnessImprovement * 90 + (rand() - 0.5) * 36, 138, 238));
      const np = Math.round(avgPower * (1.04 + rand() * 0.06));
      const maxPower = Math.round(avgPower * (2.1 + rand() * 0.6));
      const rideHr = Math.round(clamp(138 + (rand() - 0.5) * 18, 124, 160));
      const rideMaxHr = Math.min(188, rideHr + Math.round(18 + rand() * 16));
      const rideKcal = Math.round(moving * (9.2 + (avgPower - 165) * 0.025));
      const rideStart = isWeekend ? formatHm(7 * 60 + 30 + rand() * 75) : formatHm(18 * 60 + 15 + rand() * 45);
      const cadence = Math.round(78 + rand() * 12);
      const peakSpeed = round1(speed + 11 + rand() * 10);

      rides.push({
        id: `demo-ride-${date}-${rides.length + 1}`,
        date,
        start: `${rideStart}:00`,
        km,
        moving,
        elapsed,
        speed,
        peak: peakSpeed,
        ascent,
        kcal: rideKcal,
        hr: rideHr,
        maxHr: rideMaxHr,
        cadence,
        power: avgPower,
        maxPower,
        np,
        source: "igpsport",
      });
      dayWorkoutKcal += rideKcal;
      peakHrBoost = Math.max(peakHrBoost, rideMaxHr);
    }

    // Strength / Fitness (力量训练): Mon / Tue / Thu / Fri ~3x/week
    const gymChance = dow === 1 || dow === 4 ? 0.58 : dow === 2 || dow === 5 ? 0.34 : 0.14;
    if (rand() < gymChance) {
      const duration = Math.round(42 + rand() * 28);
      const avgBpm = Math.round(112 + rand() * 18);
      const maxBpm = Math.min(176, avgBpm + Math.round(24 + rand() * 18));
      const kcal = Math.round(duration * (5.6 + rand() * 1.4));
      workouts.push({
        start_time: isWeekend ? formatHm(10 * 60 + rand() * 60) : formatHm(19 * 60 + rand() * 50),
        type: "力量训练",
        duration_minutes: duration,
        distance_km: null,
        kcal,
        avg_bpm: avgBpm,
        max_bpm: maxBpm,
        source: "health_connect",
      });
      dayWorkoutKcal += kcal;
      peakHrBoost = Math.max(peakHrBoost, maxBpm);
    }

    // Running (户外跑步): ~2x/week (Tue/Thu/Sun), slightly higher in spring/autumn
    const runChance = (dow === 2 || dow === 5 ? 0.36 : dow === 0 ? 0.28 : 0.12) - Math.abs(seasonWave) * 0.04;
    if (rand() < runChance) {
      const dist = round1(clamp(5.2 + rand() * 7.8, 3.5, 16.5));
      const pace = clamp(5.55 - fitnessImprovement * 3.5 + (rand() - 0.5) * 0.65, 4.65, 6.45);
      const duration = Math.round(dist * pace);
      const avgBpm = Math.round(145 + rand() * 16);
      const maxBpm = Math.min(189, avgBpm + Math.round(14 + rand() * 14));
      const kcal = Math.round(dist * (63 + rand() * 8));
      workouts.push({
        start_time: isWeekend ? formatHm(8 * 60 + rand() * 50) : formatHm(7 * 60 + 20 + rand() * 30),
        type: "户外跑步",
        duration_minutes: duration,
        distance_km: dist,
        kcal,
        avg_bpm: avgBpm,
        max_bpm: maxBpm,
        source: "health_connect",
      });
      dayWorkoutKcal += kcal;
      peakHrBoost = Math.max(peakHrBoost, maxBpm);
    }

    // --- 4. Activity & Energy ---
    const runKmToday = workouts
      .filter((w) => w.type === "户外跑步")
      .reduce((s, w) => s + (w.distance_km ?? 0), 0);
    const baseSteps = isWeekend ? 7400 : 6800;
    const steps = Math.round(clamp(baseSteps + runKmToday * 1180 + (rand() - 0.42) * 3800, 2800, 21500));
    const nonWorkoutActive = Math.round(steps * 0.036 + 140 + rand() * 85);
    const activeKcal = round1(nonWorkoutActive + dayWorkoutKcal);
    const totalKcal = round1(FICTIONAL_RESTING_KCAL + activeKcal);

    const avgBpm = round1(clamp(restingBpm + 12.5 + (dayWorkoutKcal > 0 ? 5.5 : 0) + (rand() - 0.5) * 4.5, 61, 88));
    const maxBpm = Math.max(peakHrBoost, Math.round(108 + rand() * 26));

    // --- 5. Diet (realistic 4-meal breakdown; detailed entries for recent 35 days) ---
    let breakfastKcal: number;
    let lunchKcal: number;
    let dinnerKcal: number;
    let snackKcal: number | null;
    let proteinG: number;
    let carbsG: number;
    let fatG: number;
    let mealsCount = 3;
    let foodsCount = 8;

    if (date >= recentDietCutoff) {
      const bPicks: [string, number][] =
        i % 3 === 0
          ? [["demo_food_oats", 55], ["demo_food_egg", 110], ["demo_food_milk", 250]]
          : i % 3 === 1
            ? [["demo_food_toast", 90], ["demo_food_egg", 110], ["demo_food_latte", 300]]
            : [["demo_food_yogurt", 180], ["demo_food_banana", 110], ["demo_food_nuts", 25]];
      const lPicks: [string, number][] =
        i % 4 === 0
          ? [["demo_food_rice", 200], ["demo_food_chicken", 160], ["demo_food_broccoli", 160]]
          : i % 4 === 1
            ? [["demo_food_noodle", 380], ["demo_food_beef", 90], ["demo_food_spinach", 120]]
            : i % 4 === 2
              ? [["demo_food_rice", 180], ["demo_food_shrimp", 160], ["demo_food_tomato_egg", 150]]
              : [["demo_food_dumpling", 240], ["demo_food_salad", 180]];
      const dPicks: [string, number][] =
        i % 3 === 0
          ? [["demo_food_sweetpotato", 180], ["demo_food_salmon", 140], ["demo_food_broccoli", 150]]
          : i % 3 === 1
            ? [["demo_food_corn", 180], ["demo_food_beef", 140], ["demo_food_spinach", 160]]
            : [["demo_food_rice", 140], ["demo_food_tofu", 150], ["demo_food_chicken", 120]];
      const sPicks: [string, number][] =
        dayWorkoutKcal > 260
          ? [["demo_food_whey", 32], ["demo_food_banana", 110]]
          : i % 2 === 0
            ? [["demo_food_apple", 180], ["demo_food_yogurt", 130]]
            : [];

      const dayEntries: DietEntry[] = [];
      let idx = 0;
      const pushMeal = (meal: MealType, picks: [string, number][]) => {
        for (const [fid, g] of picks) {
          dayEntries.push(makeDietEntry(catalogMap, date, meal, fid, g, ++idx));
        }
      };
      pushMeal("breakfast", bPicks);
      pushMeal("lunch", lPicks);
      pushMeal("dinner", dPicks);
      pushMeal("snack", sPicks);
      recentDietEntries.push(...dayEntries);

      const sumMeal = (meal: MealType) => {
        const list = dayEntries.filter((e) => e.meal_type === meal);
        return list.length ? round1(list.reduce((s, e) => s + (e.kcal ?? 0), 0)) : null;
      };
      breakfastKcal = sumMeal("breakfast") ?? 0;
      lunchKcal = sumMeal("lunch") ?? 0;
      dinnerKcal = sumMeal("dinner") ?? 0;
      snackKcal = sumMeal("snack");
      proteinG = round1(dayEntries.reduce((s, e) => s + (e.protein_g ?? 0), 0));
      carbsG = round1(dayEntries.reduce((s, e) => s + (e.carbs_g ?? 0), 0));
      fatG = round1(dayEntries.reduce((s, e) => s + (e.fat_g ?? 0), 0));
      mealsCount = sPicks.length ? 4 : 3;
      foodsCount = dayEntries.length;
    } else {
      const targetIntake = clamp(1850 + dayWorkoutKcal * 0.45 + (rand() - 0.48) * 320, 1520, 2780);
      breakfastKcal = Math.round(targetIntake * (0.24 + (rand() - 0.5) * 0.04));
      lunchKcal = Math.round(targetIntake * (0.37 + (rand() - 0.5) * 0.05));
      dinnerKcal = Math.round(targetIntake * (0.31 + (rand() - 0.5) * 0.05));
      snackKcal = rand() < 0.55 ? Math.round(Math.max(80, targetIntake - breakfastKcal - lunchKcal - dinnerKcal)) : null;
      const intakeSum = breakfastKcal + lunchKcal + dinnerKcal + (snackKcal ?? 0);
      proteinG = round1((intakeSum * (0.23 + (rand() - 0.5) * 0.04)) / 4);
      fatG = round1((intakeSum * (0.27 + (rand() - 0.5) * 0.04)) / 9);
      carbsG = round1(Math.max(90, (intakeSum - proteinG * 4 - fatG * 9) / 4));
      mealsCount = snackKcal != null ? 4 : 3;
      foodsCount = 6 + Math.floor(rand() * 5);
    }

    const intakeKcal = round1(breakfastKcal + lunchKcal + dinnerKcal + (snackKcal ?? 0));
    const updatedAt = `${date}T15:30:00.000Z`;

    records.push({
      date,
      daily_sleep: {
        source: "health_connect",
        total_minutes: totalSleep,
        night_minutes: nightMinutes,
        nap_minutes: napMinutes,
        deep_minutes: deepMinutes,
        light_minutes: lightMinutes,
        rem_minutes: remMinutes,
        deep_pct: round1((deepMinutes / nightMinutes) * 100),
        light_pct: round1((lightMinutes / nightMinutes) * 100),
        rem_pct: round1((remMinutes / nightMinutes) * 100),
        awake_minutes: awakeMinutes,
        awake_count: awakeCount,
        wake_time: wakeTime,
        efficiency_pct: efficiencyPct,
        sleep_bpm: sleepBpm,
        sleep_spo2: sleepSpo2,
        updated_at: updatedAt,
      },
      daily_heart_rate: {
        source: "health_connect",
        resting_bpm: restingBpm,
        avg_bpm: avgBpm,
        min_bpm: minBpm,
        max_bpm: maxBpm,
        updated_at: updatedAt,
      },
      daily_activity: {
        source: "health_connect",
        steps,
        active_kcal: activeKcal,
        total_kcal: totalKcal,
        updated_at: updatedAt,
      },
      daily_diet: {
        source: "vvm",
        intake_kcal: intakeKcal,
        target_kcal: 2150,
        carbs_g: carbsG,
        protein_g: proteinG,
        fat_g: fatG,
        breakfast_kcal: breakfastKcal,
        lunch_kcal: lunchKcal,
        dinner_kcal: dinnerKcal,
        snack_kcal: snackKcal,
        resting_kcal: FICTIONAL_RESTING_KCAL,
        meals: mealsCount,
        foods: foodsCount,
        missing_macro_foods: 0,
        updated_at: updatedAt,
      },
      diet_meta: {
        activeSource: "vvm",
        configuredSource: "auto",
        ownershipLocked: false,
        completeness: "complete",
        hasLegacy: false,
        hasVvm: true,
        legacySource: null,
        legacyIntakeKcal: null,
        vvmIntakeKcal: intakeKcal,
        estimatedFoods: 0,
        missingMacroFoods: 0,
        foods: foodsCount,
        meals: mealsCount,
        sourceConfirmedAt: updatedAt,
        sourceNote: "体验版虚拟数据",
      },
      workouts,
    });
  }

  cachedDataset = {
    records,
    rides,
    catalog,
    templates,
    recentDietEntries,
  };
  cachedForDate = endDate;
  return cachedDataset;
}
