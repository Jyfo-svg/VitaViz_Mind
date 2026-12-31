import { useId, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Check } from "lucide-react";
import { catalog, categories, category } from "../utils/metricCatalog";
import { GlassPopover } from "./glass/GlassPopover";

export const EMPTY_METRIC = "";

export default function MetricPicker({
  label,
  value,
  keys,
  onChange,
}: {
  label: string;
  value: string;
  keys: string[];
  onChange: (key: string) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const options = keys.filter((key) => category(key) === group);

  function close() {
    setOpen(false);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="choice-trigger vv-glass-select-trigger"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => {
          if (!open) {
            const currentCat = value ? category(value) : null;
            setGroup(currentCat && categories.includes(currentCat as (typeof categories)[number]) ? currentCat : null);
          }
          setOpen((v) => !v);
        }}
      >
        <span className="vv-glass-select-label">{catalog[value]?.[0] ?? "留空"}</span>
        <ChevronDown aria-hidden="true" />
      </button>

      <GlassPopover
        id={id}
        open={open}
        anchorRef={triggerRef}
        onClose={close}
        role="dialog"
        ariaLabel={label + "分类选择"}
        className="vv-glass-metric-popover"
        preferredMaxHeight={300}
      >
        <div className="vv-metric-cascade">
          <div className="vv-metric-groups">
            {categories.map((name) => (
              <button
                type="button"
                key={name}
                className="vv-glass-menu-item"
                aria-pressed={group === name}
                disabled={name !== "饮食" && !keys.some((key) => category(key) === name)}
                onClick={() => setGroup(name)}
              >
                <span>{name}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              className="vv-glass-menu-item"
              aria-pressed={value === EMPTY_METRIC}
              onClick={() => {
                onChange(EMPTY_METRIC);
                close();
                triggerRef.current?.focus({ preventScroll: true });
              }}
            >
              <span>留空</span>
              {value === EMPTY_METRIC && <Check size={14} aria-hidden="true" />}
            </button>
          </div>

          {group && (
            <div className="vv-metric-options" aria-label={group + "指标"}>
              {options.map((key) => (
                <button
                  type="button"
                  key={key}
                  className="vv-glass-menu-item"
                  aria-pressed={key === value}
                  onClick={() => {
                    onChange(key);
                    close();
                    triggerRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <span>{catalog[key]?.[0] ?? "留空"}</span>
                  {key === value && <Check size={14} aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </GlassPopover>
    </>
  );
}
