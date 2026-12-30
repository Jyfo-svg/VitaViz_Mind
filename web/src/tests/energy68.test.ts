import {test} from "node:test"
import assert from "node:assert/strict"
import {asOf,closedOnly} from "../utils/energyView"
import {flatten} from "../utils/analytics"
import type {Daily} from "../types/health"
const d:Daily={date:"2026-12-28",daily_activity:{steps:3000,active_kcal:500,total_kcal:2100,source:"adb"},workouts:[],history:{active_kcal:500,total_kcal:2100},energy_view:{state:"live",model:"hc-accrual-1",updated:null,active:480}}
test("open day is not folded into closed aggregates or balance",()=>{
 const v=flatten(closedOnly(d)).v
 assert.equal(v.total_kcal??null,null);assert.equal(v.active_kcal??null,null);assert.equal(v.steps,3000)
 assert.equal(d.history?.total_kcal,2100)
 assert.equal(flatten(closedOnly({...d,energy_view:{...d.energy_view!,state:"closed"}})).v.total_kcal,2100)
})
test("cached view rolls BJT without another request",()=>{
 const view=(h:number)=>asOf(d.date,d.energy_view!,Date.parse(d.date+"T00:00:00+08:00")+3600000*h)
 assert.equal(view(18).total,1680);assert.equal(view(24).state,"pending");assert.equal(view(25).total,2080)
})
