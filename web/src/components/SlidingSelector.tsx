import type { ReactNode } from "react";
import LiquidSlider from "./LiquidSlider";

type Choice = { value: string; label: ReactNode };

export default function SlidingSelector({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Choice[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <LiquidSlider
      ariaLabel={label}
      variant="compact"
      className="vv-sliding-selector"
      options={options.map((o) => ({
        value: o.value,
        label: typeof o.label === "string" ? o.label : o.value,
        content: typeof o.label === "string" ? undefined : o.label,
      }))}
      value={value}
      onChange={onChange}
    />
  );
}
