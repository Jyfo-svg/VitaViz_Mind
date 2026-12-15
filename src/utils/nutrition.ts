import type { Daily } from "../types/health";

export const nutritionKeys = ["breakfast_kcal","lunch_kcal","dinner_kcal","snack_kcal","intake_kcal","total_kcal","balance_kcal"] as const;
type Key = typeof nutritionKeys[number];
export type NutritionEvidence = {
  date:string; correction:string|null;
  conflicts:{field:Key;selected:number;archived:number;difference:number}[];
};
export function nutrition(day:Daily) {
  const values={} as Record<Key,number|null>, sources={} as Record<Key,"adb"|"manual"|"csv"|null>;
  for(const key of nutritionKeys) {
    if(key==="balance_kcal") continue;
    const row=key==="total_kcal"?day.daily_activity:day.daily_diet;
    const present=row && Object.hasOwn(row,key);
    const value=present?Reflect.get(row,key):Reflect.get(day.history??{},key);
    values[key]=typeof value==="number"&&Number.isFinite(value)?value:null;
    sources[key]=values[key]==null?null:present?(row.source==="demo"?null:row.csv_fields?.includes(key)?"csv":row.source):"csv";
  }
  values.balance_kcal=values.intake_kcal!=null&&values.total_kcal!=null
    ? values.intake_kcal-values.total_kcal
    : typeof day.history?.balance_kcal==="number"?day.history.balance_kcal:null;
  sources.balance_kcal=values.balance_kcal==null?null:sources.intake_kcal??"csv";
  const conflicts:NutritionEvidence["conflicts"]=[];
  for(const key of nutritionKeys) {
    const archived=Reflect.get(day.history??{},key),selected=values[key];
    if(typeof archived==="number"&&selected!=null&&selected!==archived)
      conflicts.push({field:key,selected,archived,difference:selected-archived});
  }
  const correction=null;
  return {values,sources,evidence:{date:day.date,correction,conflicts} satisfies NutritionEvidence};
}
