import { memo, useMemo } from "react";
import type { EChartsOption } from "echarts";
import { oneDecimal } from "../utils/analytics";
import { EChartBox } from "./EChartBox";

export type Slice = { name: string; value: number; itemStyle?: { color: string } };

const MetricDonut = memo(function MetricDonut({
  title,
  unit,
  data,
}: {
  title: string;
  unit: string;
  data: Slice[];
}) {
  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        trigger: "item",
        triggerOn: "none",
        confine: true,
        renderMode: "richText",
        formatter(params) {
          const slice = Array.isArray(params) ? params[0] : params;
          if (typeof slice?.value !== "number") return "";
          return `${slice.name}  ${oneDecimal(slice.value)} ${unit} (${oneDecimal(slice.percent ?? 0)}%)`;
        },
      },
      legend: { type: "scroll", bottom: 0, selectedMode: false },
      series: [
        {
          type: "pie",
          center: ["50%", "44%"],
          radius: ["46%", "68%"],
          silent: true,
          emphasis: {
            scale: true,
            scaleSize: 8,
          },
          label: { show: false },
          data,
        },
      ],
    }),
    [unit, data],
  );

  if (!data.some(({ value }) => value > 0)) {
    return <small>{data.length ? "所选指标合计为零" : "暂无可用于计算占比的记录"}</small>;
  }

  return <EChartBox label={title} height={210} option={option} />;
});

export default MetricDonut;
