import { useState } from "react";
import { resetAllDemoLocalData } from "../demo/demoStore";
import { Modal } from "./Modal";

export default function DemoFeedbackModal({close}:{close:()=>void}) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState(false);

  function reset() {
    if (!resetAllDemoLocalData()) { setError(true); return; }
    window.location.reload();
  }
  return <Modal title="本地数据与隐私" close={close}>
    <div style={{display:"grid",gap:14,lineHeight:1.55}}>
      <p>本展示版仅使用合成数据和本地模板问答，不连接健康服务。请只输入虚构内容。截屏、录屏或复制前请检查画面和文字。</p>

      <p className="vv-sub">重置会清除本应用的本地补录、草稿、待处理记录、报告和当前会话，保留外观设置。已复制或另存的内容不受影响。</p>
      {!confirm ? <button onClick={()=>setConfirm(true)}>重置本地数据</button> :
        <div><button onClick={()=>{setConfirm(false); setError(false);}}>取消</button>
        <button className="primary" onClick={reset}>确认清除并重载</button></div>}
      {error && <p role="alert">未能确认全部清除，请检查存储权限并重试。</p>}
    </div>
  </Modal>;
}

