import type { Daily } from "../types/health";


export const nutritionKeys = ["breakfast_kcal","lunch_kcal","dinner_kcal","snack_kcal","intake_kcal","total_kcal","balance_kcal"] as const;
type Key = typeof nutritionKeys[number];
export type NutritionEvidence = {
  date:string; correction:string|null;
  conflicts:{field:Key;selected:number;archived:number;difference:number}[];
};
// Without a clock this is a closed-day projection for charts and comparisons.
// With a clock, only today's Phase 6.8 accumulation may replace the closed total.
export function nutrition(day:Daily, asOfMs?:number) {
  const values={} as Record<Key,number|null>, sources={} as Record<Key,"adb"|"manual"|"csv"|"vvm"|"health_connect"|"hc_model"|null>;
  const dietDisabled = day.diet_meta?.activeSource === "none";
  for(const key of nutritionKeys) {
    if(key==="balance_kcal") continue;
    if(dietDisabled && key!=="total_kcal") {
      values[key]=null;
      sources[key]=null;
      continue;
    }
    const row=key==="total_kcal"?day.daily_activity:day.daily_diet;
    const present=row && Object.hasOwn(row,key);
    const value=present?Reflect.get(row,key):Reflect.get(day.history??{},key);
    values[key]=typeof value==="number"&&Number.isFinite(value)&&value>=0?value:null;
    const fieldSource = day.field_meta?.[key]?.source;
    sources[key]=values[key]==null?null
      : fieldSource==="hc_model"||fieldSource==="health_connect" ? fieldSource
      : present?(row.source==="demo"?null:row.csv_fields?.includes(key)?"csv":row.source):"csv";
  }
  const now=asOfMs ?? Date.now();
  const elapsed=(now-Date.parse(day.date+"T00:00:00+08:00"))/86400000;
  const e=Reflect.get(day,"energy_view");
  if(!closedEnergyDay(day,now) && !(asOfMs!=null && elapsed>=1 && provisionalArchive(day))) {
    const live=asOfMs!=null && elapsed>=0 && elapsed<1 && e?.state==="live";
    values.total_kcal=live ? cumulativeTotal(e.active,e.model,elapsed) : null;
    sources.total_kcal=values.total_kcal==null ? null : "hc_model";
  }
  values.balance_kcal=values.intake_kcal!=null && values.total_kcal!=null
    ? values.intake_kcal-values.total_kcal : null;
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

export function cumulativeTotal(active:number|null|undefined, model:string, elapsed:number) {
  if(active==null || !Number.isFinite(active) || active<0)return null;
  return 1600*elapsed + (model==="demo" ? active*elapsed : active);
}

// A legacy 23:00 ADB capture has no Phase 6.8 state. Its timestamp is UTC.
// Preserve single-day provisional evidence for existing reports, never average it.
export function provisionalArchive(day:Daily) {
  if(day.history || Reflect.get(day,"energy_view") || day.daily_activity?.source!=="adb" || day.field_meta?.total_kcal?.quality==="partial")return false;
  const stamp=day.daily_activity.updated_at?.trim();
  if(!stamp)return false;
  const time=Date.parse(stamp.replace(" ","T")+(/(Z|[+-]\d\d:\d\d)$/.test(stamp)?"":"Z"));
  return time<Date.parse(day.date+"T00:00:00+08:00")+86400000;
}
export function closedEnergyDay(day:Daily,now=Date.now()) {
  if(now<Date.parse(day.date+"T00:00:00+08:00")+86400000)return false;
  const e=Reflect.get(day,"energy_view");
  return e ? e.state==="closed"||e.state==="corrected" :
    day.field_meta?.total_kcal?.quality!=="partial" && !provisionalArchive(day);
}
