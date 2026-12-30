import { useRef, useState, type ReactNode, type PointerEvent } from "react";
import { touchFeedback, triggerHaptic } from "../utils/haptics";

type Choice = { value: string; label: ReactNode };

export default function SlidingSelector({ label, options, value, onChange }: {
  label: string; options: Choice[]; value: string; onChange: (value: string) => void;
}) {
  const feedback = useRef(touchFeedback("slider")).current;
  const [position, setPosition] = useState<number | null>(null);
  const gesture = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const index = Math.max(0, options.findIndex(option => option.value === value));
  function locate(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(options.length - 1, (event.clientX - rect.left) / rect.width * options.length - 0.5));
  }
  return <div className="slide-selector" role="group" aria-label={label}
    style={{gridTemplateColumns: `repeat(${options.length}, 1fr)`}}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick.current = false;
      feedback.prime(index);
      gesture.current = {id: event.pointerId, x: event.clientX, moved: false};
    }}
    onPointerMove={event => {
      const drag = gesture.current;
      if (!drag || drag.id !== event.pointerId || (!drag.moved && Math.abs(event.clientX - drag.x) < 4)) return;
      drag.moved = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
      const next = locate(event);
      feedback.at(Math.round(next));
      setPosition(next);
    }}
    onPointerLeave={() => { if (!gesture.current?.moved) { feedback.end(true); gesture.current = null; } }}
    onPointerUp={event => {
      if (gesture.current?.id !== event.pointerId) return;
      if (gesture.current.moved) {
        suppressClick.current = true;
        const target = Math.round(locate(event));
        feedback.at(target);
        feedback.end(false);
        const nextVal = options[target]?.value;
        if (nextVal !== undefined && nextVal !== value) onChange(nextVal);
      } else {
        feedback.end(false);
      }
      gesture.current = null;
      setPosition(null);
    }}
    onPointerCancel={() => {feedback.end(true); gesture.current = null; setPosition(null);}}>
    <span aria-hidden="true" className="slide-fill" style={{width: `${100/options.length}%`,
      transform: `translateX(${100*(position ?? index)}%)`, transitionDuration: position === null ? undefined : "0s"}} />
    {options.map((option, i) => <button key={option.value} type="button" aria-pressed={option.value === value}
      className={i === Math.round(position ?? index) ? "lit" : ""}
      onClick={event => {
        if (!event.detail || !suppressClick.current) {
          if (option.value !== value) {
            triggerHaptic("slider");
            onChange(option.value);
          }
        }
        suppressClick.current = false;
      }}>
      {option.label}
    </button>)}
  </div>;
}
