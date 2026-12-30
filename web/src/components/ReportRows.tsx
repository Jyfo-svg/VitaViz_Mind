import type {HealthReportRecord,MeasuredValue} from "../types/reports"
import {formatDurationHm,formatSignedInt} from "../utils/beijingDate"
import {num} from "../utils/analytics"

// Keep the original record intact. Only use complete, short statements in the brief.
const technical = /估算|模拟|缺失|暂定|待核|未闭日|缺项|实测|待复核|暂无|不足以|不可算|数据不全|覆盖率|未记录/
function sentence(text?:string) {
  return (text??"").split(/[。！？；\n]/)[0].replace(/[*#]/g,"").trim()
}

export function reportHeadline(r:HealthReportRecord) {
  const a=r.analysis
  const prefix=r.reportType==="weekly"?"日均":""
  for(const raw of [a.headline,a.executiveSummary,a.highlights?.[0]?.title]){
    const s=sentence(raw).replace(/^【暂定】/,"").replace(/^(?:暂定)?(?:健康)?[日周]报[：: ]*/,"")
      .replace(/^\d{4}-\d\d-\d\d\s*/,"").split(" · ")[0].trim()
    if(s.length>=5 && s.length<=23 && !technical.test(s) && !/^(?:\d{4}[-年]|\d{1,2}月)/.test(s) && !/盈亏|消耗|能量差|^健康[日周]报|^状态平稳$/.test(s)
       && s.split(/[，、]/).length<=2)return s
  }
  const f=r.factPack
  if(f?.sleep?.totalMinutes?.value!=null)return prefix+"睡眠 "+formatDurationHm(f.sleep.totalMinutes.value)
  if(f?.activity?.steps?.value!=null)return prefix+"步数 "+num(f.activity.steps.value,0)+" 步"
  if(f?.heart?.avgBpm?.value!=null)return "平均心率 "+num(f.heart.avgBpm.value,0)+" bpm"
  if(f?.diet?.intakeKcal?.value!=null)return prefix+"摄入约 "+num(f.diet.intakeKcal.value,0)+" kcal"
  return "本期健康记录"
}

function metric(label:string,m?:MeasuredValue,unit=m?.unit??"") {
  if(m?.value==null || !Number.isFinite(m.value))return ""
  return label+(m.estimated?"约 ":" ")+(unit==="min"?formatDurationHm(m.value):num(m.value,1)+" "+unit)
}
export function ReportRows({report:r}:{report:HealthReportRecord}){
 const f=r.factPack
 const prefix=r.reportType==="weekly"?"日均":""
 const balance=f?.energy?.balanceKcal
 const groups=[
  ["睡眠","sleep",/睡眠|深睡|入睡|清醒/,metric(prefix+"睡眠",f?.sleep?.totalMinutes,"min"),metric("深睡",f?.sleep?.deepMinutes,"min")],
  ["心率","heart",/心率|血氧/,metric("平均",f?.heart?.avgBpm,"bpm"),metric("静息",f?.heart?.restingBpm,"bpm")],
  ["饮食","diet",/饮食|摄入|蛋白质|碳水/,metric(prefix+"摄入",f?.diet?.intakeKcal,"kcal"),
    balance?.value!=null && !f.energy.isProvisional && !f.energy.balanceProvisionalDays ?
      "热量盈亏"+(balance.estimated?"约 ":" ")+formatSignedInt(balance.value)+" kcal":metric("蛋白质",f?.diet?.proteinG,"g")],
  ["活动","activity",/活动|训练|步数|骑行|跑步/,metric(prefix+"步数",f?.activity?.steps,"步"),metric("运动",f?.activity?.workoutMinutes,"min")]
 ] as const
 return <div className="vv-report-rows">
 {groups.map(([label,key,pattern,...metrics])=>{
  const sections=(r.analysis.domainSections??[]).filter(x=>x.domain===key || key==="activity" && x.domain==="sports")
  const fragments=(r.analysis.executiveSummary??"").split(/[。！？；\n]/).filter(s=>pattern.test(s)&&groups.filter(g=>g[2].test(s)).length===1)
  const short=[...sections.map(s=>s.summary),...fragments].map(sentence).find(s=>
    s.length>3 && s.length<=32 && !technical.test(s) && !/消耗|盈亏|能量差|收支/.test(s) && s.split(/[，、]/).length<=2)
  const text=short || metrics.filter(Boolean).join("，")
  return text ? <section key={key}><h3>{label}</h3><div>{text.replace(/([+−]?[\d,.]+) (kcal|bpm|g|步|次)/g,"$1\u00a0$2")}。</div></section> : null
 })}
 <small>{r.startDate}{r.endDate!==r.startDate && " 至 "+r.endDate}
   {r.status==="stale"?" · 生成后数据有更新":r.status==="provisional"?" · 暂定":""}
   <br/>生成于 {new Date(r.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}</small>
 </div>
}
