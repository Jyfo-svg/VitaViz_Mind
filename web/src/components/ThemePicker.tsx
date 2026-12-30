import {Sun,Moon,Monitor,Check} from "lucide-react"
import {useState} from "react"
import {Modal} from "./Modal"
import type {Theme} from "../appearance"
const modes={light:[Sun,"浅色模式"],dark:[Moon,"深色模式"],system:[Monitor,"跟随系统"]} as const
export function ThemePicker({theme,onPick}:{theme:Theme,onPick:(v:Theme)=>void}){
 const [open,toggle]=useState(false)
 const Icon=modes[theme][0]
 return <>
  <button className="vv-ico-btn" aria-label="外观模式" title={modes[theme][1]} onClick={()=>toggle(true)}><Icon/></button>
  {open&&<Modal title="外观模式" close={()=>toggle(false)}>
    <div className="vv-themes">{(Object.keys(modes) as Theme[]).map(key=>{
      const [Glyph,name]=modes[key]
      return <button key={key} aria-pressed={theme===key} onClick={()=>{onPick(key);toggle(false)}}><Glyph size={19}/>{name}{theme===key&&<Check size={18}/>}</button>
    })}</div>
  </Modal>}
 </>
}
