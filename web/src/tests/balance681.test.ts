import test from "node:test"
import assert from "node:assert/strict"
import {nutrition} from "../utils/nutrition"
import {mapHttpError} from "../utils/aiApi"
import {formatSignedInt} from "../utils/beijingDate"
import {demoFetchDietDay,demoWriteDietEvent,demoAuthorityDashboard} from "../demo/demoStore"
import type {Daily} from "../types/health"

test("only the live clock can use accrual, never a full-day cache",()=>{
 const now=Date.parse("2026-12-28T18:00:00+08:00")
 const row:Daily={date:"2026-12-28",workouts:[],daily_diet:{source:"vvm",intake_kcal:1320},history:{total_kcal:2400,balance_kcal:200},energy_view:{state:"live",model:"hc-accrual-1",active:480,updated:null}}
 const read=(at=now)=>nutrition(row,at).values.balance_kcal
 assert.equal(read(),-360)
 assert.equal(formatSignedInt(read()),"−360")
 assert.equal(read(now+3600000*3),-560)
 row.daily_diet!.intake_kcal=1900
 assert.equal(formatSignedInt(read()),"+220")
 row.energy_view!.active=700
 assert.equal(read(),0)
 row.daily_diet!.intake_kcal=0
 assert.equal(read(),-1900)
 row.daily_diet!.intake_kcal=null
 assert.equal(read(),null)
 row.daily_diet!.intake_kcal=100
 row.energy_view!.active=0
 assert.equal(read(),-1100)
 assert.equal(read(now+6*3600000),null)
 row.energy_view!.active=null
 assert.equal(read(),null)
 delete row.energy_view
 assert.equal(read(),null)
 assert.equal(read(now+8*3600000),-2300)
 delete row.history!.total_kcal
 assert.equal(read(now+8*3600000),null)
})
test("provider billing and errors remain actionable",()=>{
 const e=(status:number,error:string)=>mapHttpError(status,{error},{mode:"cloud"})
 assert.equal(e(402,"insufficient_balance").retryable,false)
 assert.match(e(402,"insufficient_balance").message,/余额不足/)
 assert.equal(e(429,"rate_limit").kind,"rate_limit")
 assert.equal(e(503,"ai_service_unreachable").kind,"service_unreachable")
})
test("offline diet add, update and delete immediately change summary and detail",async()=>{
 const mem=new Map<string,string>()
 Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:(k:string)=>mem.get(k)??null,setItem:(k:string,v:string)=>mem.set(k,v),removeItem:(k:string)=>mem.delete(k)}})
 const date=(await demoAuthorityDashboard()).records.at(-1)!.date
 const read=async()=>{
   const row=(await demoAuthorityDashboard()).records.at(-1)!
   const at=Date.parse(date+"T18:00:00+08:00")
   const n=nutrition(row,at).values
   const detail=await demoFetchDietDay(date)
   assert.equal(n.intake_kcal,detail.effective.intake_kcal)
   return Math.round(n.balance_kcal!)
 }
 const base=await read()
 const entry=(await demoFetchDietDay(date)).entries[0]
 await demoWriteDietEvent({eventId:"add",date,action:"commit_entries",meal_type:"lunch",items:[{...entry,food_name:"测试",kcal:100}]})
 assert.equal(await read(),base+100)
 const entry_id=(await demoFetchDietDay(date)).entries.find(e=>e.food_name==="测试")!.id
 await demoWriteDietEvent({eventId:"edit",action:"update_entry",entry_id,patch:{kcal:150}})
 assert.equal(await read(),base+150)
 await demoWriteDietEvent({eventId:"delete",action:"delete_entry",entry_id})
 assert.equal(await read(),base)
})

test("legacy ADB capture before Beijing midnight cannot enter statistics",()=>{
 const day:Daily={date:"2026-12-22",workouts:[],daily_activity:{source:"adb",total_kcal:2000,updated_at:"2026-12-22 15:02:03"},daily_diet:{source:"vvm",intake_kcal:1800}}
 assert.equal(nutrition(day).values.balance_kcal,null)
 day.daily_activity!.updated_at="2026-12-22 16:02:03"
 assert.equal(nutrition(day).values.balance_kcal,-200)
})
