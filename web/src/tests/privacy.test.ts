import test from "node:test";
import assert from "node:assert/strict";
import { nutrition } from "../utils/nutrition";
import { greetingForHour } from "../utils/beijingDate";
import { resetAllDemoLocalData } from "../demo/demoStore";
import { STORAGE_PREFIX, DRAFT_KEY, OUTBOX_KEY } from "../demo/storageKeys";
import { saveLocalMealDraft, loadLocalMealDraft, enqueueDietOutbox, loadDietOutbox } from "../utils/dietDrafts";
import type { Daily } from "../types/health";
import type { DietEvent } from "../types/diet";

function setup(native?: object) {
  const mem = new Map<string,string>();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    setItem:(k:string,v:string)=>mem.set(k,v), getItem:(k:string)=>mem.get(k)??null,
    removeItem:(k:string)=>mem.delete(k)
  }});
  Object.defineProperty(globalThis,"window",{configurable:true,value:{VitaVizNative:native}});
  return mem;
}
test("reset clears a meal, queued event and local records without clearing unrelated keys",()=>{
  const mem = setup();
  mem.set("unrelated","keep");
  for(const n of ["diet","manual","reports","feedback","ai_history"]) mem.set(STORAGE_PREFIX+n,"sample");
  const date = "2001-02-03";
  saveLocalMealDraft({date, meal_type:"breakfast", text:"sample", items:[], updatedAt:date});
  enqueueDietOutbox({eventId:"sample"} as DietEvent,"demo","simulated");
  assert.equal(loadLocalMealDraft(date,"breakfast")?.text,"sample");
  assert.equal(loadDietOutbox().length,1);
  assert.ok(mem.has(DRAFT_KEY)&&mem.has(OUTBOX_KEY));
  assert.equal(resetAllDemoLocalData(),true);
  assert.equal(loadLocalMealDraft(date,"breakfast"),null);
  assert.deepEqual(loadDietOutbox(),[]);
  assert.deepEqual([...mem],[["unrelated","keep"]]);
  assert.equal(resetAllDemoLocalData(),true);
});
test("missing bridge method, native failure, exceptions and stale values block success",()=>{
  for(const mock of [{},{demoDbReset:()=>false},{demoDbReset:()=>{throw Error("denied")}}]){
    setup(mock);
    assert.equal(resetAllDemoLocalData(),false);
  }
  const mem=setup({demoDbReset:()=>true});
  mem.set(DRAFT_KEY,"sample");
  localStorage.removeItem=()=>{};
  assert.equal(resetAllDemoLocalData(),false);
  localStorage.removeItem=()=>{throw Error("denied")};
  assert.equal(resetAllDemoLocalData(),false);
});
test("native upgrade removes legacy keys and a pending write cannot restore a cleared draft",()=>{
  const mem=setup({demoDbReset:()=>true});
  for(const k of ["vvm.diet.draft.v1","vvm.diet.outbox.v1","vitaviz_demo_v1_feedback"]) mem.set(k,"legacy");
  Object.assign(window,{document:{}});
  assert.equal(resetAllDemoLocalData(),true);
  saveLocalMealDraft({date:"2001-01-01",meal_type:"breakfast",text:"late",items:[],updatedAt:""});
  assert.equal(mem.size,0);
});
test("closed days preserve input, selected totals, provenance and conflicts",()=>{
  for(const date of ["2001-01-01","2003-10-02"]){
    const row={date, workouts:[],daily_diet:{source:"manual",intake_kcal:1800},
      history:{intake_kcal:1760,total_kcal:2000},energy_view:{state:"corrected"}} as unknown as Daily;
    const copy=structuredClone(row);
    const x=nutrition(row);
    assert.equal(x.values.balance_kcal,-200);
    assert.equal(x.sources.intake_kcal,"manual");
    assert.equal(x.evidence.correction,null);
    assert.equal(x.evidence.conflicts[0].difference,40);
    assert.deepEqual(row,copy);
  }
  assert.equal(nutrition({date:"2001-02-01",workouts:[]} as Daily).values.balance_kcal,null);
  assert.match(greetingForHour(8),/体验者$/);
});

