import {cumulativeTotal,closedEnergyDay} from "./nutrition"
import type {Daily,EnergyView} from "../types/health"
import {useEffect,useState} from "react"
const names={live:"实时估算",pending:"待闭日校准",corrected:"晚到数据已修正",closed:"闭日估算",conflict:"待核对"}

// Keep old ADB or cached totals out of ranges during an open day. Never mutate the snapshot.
export function closedOnly(row:Daily):Daily{
 if(closedEnergyDay(row))return row
 const history=row.history?{...row.history}:undefined
 if(history){delete history.active_kcal;delete history.total_kcal;delete history.balance_kcal}
 const daily_activity=row.daily_activity?{...row.daily_activity,active_kcal:null,total_kcal:null}:undefined
 return {...row,history,daily_activity}
}

export function asOf(date:string,e:EnergyView,now:number){
 const elapsed=Math.max(0,Math.min(1,(now-Date.parse(date+"T00:00:00+08:00"))/86400000))
 const state=e.state==="live"&&elapsed===1?"pending":e.state
 const accruing=state==="live"||state==="pending"
 const resting=1600*elapsed
 const active=state==="live"&&e.model==="demo"&&e.active!=null?e.active*elapsed:e.active
 const total=accruing?cumulativeTotal(e.active,e.model,state==="pending"&&e.model==="demo"?1:elapsed):null
 const stamp=e.updated?new Date(e.updated).toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit"}):""
 return {...e,now,state,accruing,resting,active,total,label:names[state],stamp}
}

export function useEnergy(row?:Daily){
 const [now,tick]=useState(Date.now)
 const live=row?.energy_view?.state==="live"
 useEffect(()=>{
  if(!live)return
  function update(){if(!document.hidden)tick(Date.now())}
  update()
  const id=setInterval(update,60000)
  document.addEventListener("visibilitychange",update)
  return ()=>{clearInterval(id);document.removeEventListener("visibilitychange",update)}
 },[live,row?.date])
 return row?.energy_view?asOf(row.date,row.energy_view,now):null
}
