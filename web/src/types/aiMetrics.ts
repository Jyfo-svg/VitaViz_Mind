// Only these named numeric fields are eligible for explicit trend/comparison grants.
export const metricLabels: Record<string, string> = {
  steps: "步数", active_kcal: "活动消耗",
  total_minutes: "全天睡眠总时长", night_minutes: "夜间睡眠（缺原值时可由睡眠分期合计）",
  deep_minutes: "深睡", light_minutes: "浅睡", rem_minutes: "REM 睡眠", awake_minutes: "睡眠中清醒时长",
  efficiency_pct: "睡眠效率",
  resting_bpm: "静息心率", avg_bpm: "日均心率", min_bpm: "最低心率", max_bpm: "最高心率",
  sleep_spo2: "睡眠血氧",
  breakfast_kcal: "早餐", lunch_kcal: "午餐", dinner_kcal: "晚餐", snack_kcal: "加餐合计",
  intake_kcal: "全天总摄入", total_kcal: "全天总消耗", balance_kcal: "摄入减同期总消耗（缺项留空）",
  protein_g: "蛋白质", carbs_g: "碳水化合物", fat_g: "脂肪",
  workout_count: "全部运动次数", workout_minutes: "全部运动时长", workout_kcal: "运动消耗", workout_km: "运动距离（不限项目）",
  ride_count: "骑行次数", ride_minutes: "骑行移动或记录时长", ride_km: "骑行距离",
  ride_speed: "骑行均速（有效配对距离除以时长）", ride_ascent: "骑行爬升", ride_kcal: "骑行消耗", ride_power: "骑行平均功率",
};
export const historyDays = 730;
