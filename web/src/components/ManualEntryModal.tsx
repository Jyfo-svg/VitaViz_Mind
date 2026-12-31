import { useRef,useState } from "react";
import { historyColumns } from "../types/history";
import { columns, day, type Table } from "../types/health";
import { workoutTypes } from "../utils/workouts";
import { Modal } from "./Modal";
import { GlassCalendar } from "./glass/GlassCalendar";
import { saveManual } from "../utils/api";
const names: Record<string, string> = {
  ...historyColumns,
  total_minutes: "睡眠总时长 (分)",
  deep_minutes: "深睡 (分)",
  light_minutes: "浅睡 (分)",
  rem_minutes: "快速眼动 (分)",
  awake_minutes: "清醒 (分)",
  awake_count: "清醒次数",
  wake_time: "醒来时间",
  resting_bpm: "静息心率",
  avg_bpm: "平均心率",
  min_bpm: "最低心率",
  max_bpm: "最高心率",
  start_time: "开始时间",
  type: "运动项目",
  duration_minutes: "时长 (分)",
  distance_km: "距离 (km)",
  kcal: "热量 (kcal)",
  intake_kcal: "摄入热量 (kcal)",
  target_kcal: "目标热量 (kcal)",
  carbs_g: "碳水 (g)",
  protein_g: "蛋白质 (g)",
  fat_g: "脂肪 (g)",
  breakfast_kcal: "早餐 (kcal)",
  lunch_kcal: "午餐 (kcal)",
  dinner_kcal: "晚餐 (kcal)",
  snack_kcal: "加餐 (kcal)",
  water_ml: "饮水量 (ml)",
};
export default function ManualEntryModal({
  close,
  version,
  done,
  initialTable = "daily_diet",
}: {
  version:string;
  close: () => void;
  done: () => void;
  initialTable?: Table;
}) {
  const [base]=useState(version);
  const retry=useRef({body:"",id:""});
  const [table, T] = useState<Table>(initialTable),
    [date, D] = useState(day()),
    [calOpen, setCalOpen] = useState(false),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  return (
    <Modal title="快捷补录" close={close}>
      <div className="seg">
        {Object.entries({
          daily_activity: "活动",
          daily_diet: "饮食",
          daily_sleep: "睡眠",
          daily_heart_rate: "心率",
          workouts: "运动",
        }).map(([k, v]) => (
          <button
            key={k}
            className={k === table ? "on" : ""}
            onClick={() => {
              T(k as Table);
              E("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <form
        key={table}
        onSubmit={async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(
            [...new FormData(e.currentTarget)]
              .filter(([, v]) => v !== "")
              .map(([k, v]) => [
                k,
                k === "type" || k.endsWith("_time") ? v : Number(v),
              ]),
          );
          B(true);
          try {
            const body=JSON.stringify({date,table,data});
            if(retry.current.body!==body)retry.current={body,id:crypto.randomUUID()};
            await saveManual({id:retry.current.id,version:base,date,table,data});
            done();
            close();
          } catch (e) {
            E(String(e));
          } finally {
            B(false);
          }
        }}
      >
        <label>
          记录日期
          <button
            type="button"
            className="vv-date-trigger vv-manual-date-btn"
            aria-label="选择记录日期"
            aria-haspopup="dialog"
            aria-expanded={calOpen}
            onClick={() => setCalOpen(true)}
          >
            {date}
          </button>
        </label>
        <GlassCalendar
          open={calOpen}
          value={date}
          maxDate={day()}
          title="选择记录日期"
          onConfirm={(next) => D(next)}
          onClose={() => setCalOpen(false)}
        />
        <div className="form-grid">
          {columns[table].map((k) => (
            <label key={k}>
              {names[k]}
              {k === "type" ? <select name={k} required defaultValue="">
                <option value="" disabled>选择运动项目</option>
                {workoutTypes.map(name=><option key={name}>{name}</option>)}
              </select> : <input
                name={k}
                type={k.endsWith("_time") ? "time" : "number"}
                min="0"
                step="any"
                required={k === "start_time"}
              />}
            </label>
          ))}
        </div>
        <p>只填写需要补录或修正的字段。</p>
        <div className="bad" role="alert">
          {error}
        </div>
        <button disabled={busy} className="primary">
          保存记录
        </button>
      </form>
    </Modal>
  );
}
