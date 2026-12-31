import { Children, isValidElement, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { GlassPopover } from "./glass/GlassPopover";

type Item = { value: string; text: string; group?: string };

function choices(nodes: ReactNode, group?: string): Item[] {
  return Children.toArray(nodes).flatMap((node) => {
    if (!isValidElement<{ label?: string; value?: string | number; children?: ReactNode }>(node)) return [];
    const props = node.props;
    if (node.type === "optgroup") return choices(props.children, props.label);
    return [{ value: String(props.value), text: Children.toArray(props.children).join(""), group }];
  });
}

export default function DashboardSelect({
  value,
  children,
  onValue,
  "aria-label": label,
  className = "",
}: {
  value: string;
  children: ReactNode;
  onValue: (value: string) => void;
  "aria-label": string;
  className?: string;
}) {
  const items = choices(children);
  const selected = Math.max(0, items.findIndex((item) => item.value === value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  function toggle(show: boolean) {
    if (show) setActive(selected);
    setOpen(show);
  }

  function pick(index: number) {
    if (items[index]) onValue(items[index].value);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        className={`choice-trigger vv-glass-select-trigger ${className}`.trim()}
        aria-label={label}
        aria-controls={id}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={(e) => {
          e.preventDefault();
          toggle(!open);
        }}
        onKeyDown={(e) => {
          if (e.key === "Tab" || e.key === "Escape") {
            toggle(false);
            return;
          }
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (open) pick(active);
            else toggle(true);
            return;
          }
          let next = active;
          if (e.key === "ArrowDown") next = Math.min(items.length - 1, (open ? active : selected) + 1);
          else if (e.key === "ArrowUp") next = Math.max(0, (open ? active : selected) - 1);
          else if (e.key === "Home") next = 0;
          else if (e.key === "End") next = items.length - 1;
          else return;
          e.preventDefault();
          if (!open) toggle(true);
          setActive(next);
        }}
      >
        <span className="vv-glass-select-label">{items[selected]?.text}</span>
        <ChevronDown aria-hidden="true" />
      </button>

      <GlassPopover
        id={id}
        open={open}
        anchorRef={triggerRef}
        onClose={() => setOpen(false)}
        role="listbox"
        ariaLabel={label}
        className="vv-glass-select-menu"
        preferredMaxHeight={300}
      >
        <div className="vv-glass-select-list">
          {items.map((item, i) => (
            <div key={item.value}>
              {item.group && items[i - 1]?.group !== item.group && (
                <small className="vv-glass-menu-group">{item.group}</small>
              )}
              <div
                role="option"
                data-index={i}
                id={`${id}-${i}`}
                aria-selected={i === selected}
                className={`vv-glass-menu-item ${active === i ? "is-active" : ""}`}
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.preventDefault();
                  pick(i);
                }}
              >
                <span>{item.text}</span>
                {i === selected && <Check size={14} aria-hidden="true" />}
              </div>
            </div>
          ))}
        </div>
      </GlassPopover>
    </>
  );
}
