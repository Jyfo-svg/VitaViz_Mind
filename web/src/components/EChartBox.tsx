import { useEffect, useRef, useState } from "react";
import { touchFeedback } from "../utils/haptics";
import { useDarkTheme, useReducedMotion } from "../appearance";
import * as echarts from "echarts/core";
import {
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  RadarChart,
} from "echarts/charts";
import {
  DataZoomComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  RadarComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import {
  extractPieGeometry,
  extractPieSliceRanges,
  extractValidCategoryIndices,
  hitPieRing,
  hitPieSlice,
  type PieRingGeometry,
  type PieSliceRange,
} from "../utils/chartHit";

export {
  extractPieGeometry,
  extractPieSliceRanges,
  extractValidCategoryIndices,
  hitPieRing,
  hitPieSlice,
  type PieRingGeometry,
  type PieSliceRange,
};

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  RadarChart,
  DataZoomComponent,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  RadarComponent,
  CanvasRenderer,
]);

export const colors = ["#246761", "#8274bd", "#5b92b3", "#b88343", "#cd7183"];

/** Long-press threshold for donut slices (Phase 6.5 Section 6: short tap never flashes, hold >= 360ms pops out & sustains tooltip until release). */
export const DONUT_LONG_PRESS_MS = 360;
const DONUT_MOVE_CANCEL_PX = 10;

let activeChartInspectCount = 0;

/** Returns true while the user is actively long-pressing a donut slice so background silent refreshes defer cleanly. */
export function isChartInspecting(): boolean {
  return activeChartInspectCount > 0;
}

export function EChartBox({
  option,
  onCategory,
  height = 250,
  label = "数据图表",
}: {
  option: EChartsOption;
  height?: number;
  onCategory?: (index: number) => void;
  label?: string;
}) {
  const dark = useDarkTheme(),
    reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null),
    instance = useRef<echarts.EChartsType | null>(null);
  const select = useRef(onCategory);
  select.current = onCategory;

  // Track active donut long-press so incoming background option updates defer until finger release.
  const holdingDonutRef = useRef(false);
  const deferredOptionRef = useRef<EChartsOption | null>(null);
  const applyOptionRef = useRef<(opt: EChartsOption) => void>(() => {});

  const [muted,setMuted]=useState<string[]>([]);
  const wrap=!!option.grid && !!option.legend && !Array.isArray(option.legend) && option.legend.top!=null;
  const series=Array.isArray(option.series)?option.series:[];
  const tone=(color:string)=>dark?({ "#246761":"#7fd4c4","#8274bd":"#b9adee","#5b92b3":"#96c7e0","#b88343":"#e7ba83","#cd7183":"#f1a6b2","#4a8b72":"#93cab1" } as Record<string,string>)[color]??color:color;
  const axes = Array.isArray(option.xAxis) ? option.xAxis : [option.xAxis];
  const isCategoryChart = axes.some((axis) => axis?.type === "category");
  const pieRanges = extractPieSliceRanges(option);
  const pieGeometry = extractPieGeometry(option);
  const isPieChart = pieRanges.length > 0;

  const metaRef = useRef<{
    isCategory: boolean;
    isPie: boolean;
    validCategoryIndices: Set<number>;
    pieRanges: PieSliceRange[];
    pieGeometry: PieRingGeometry;
  }>({
    isCategory: isCategoryChart,
    isPie: isPieChart,
    validCategoryIndices: extractValidCategoryIndices(option),
    pieRanges,
    pieGeometry,
  });
  metaRef.current = {
    isCategory: isCategoryChart,
    isPie: isPieChart,
    validCategoryIndices: extractValidCategoryIndices(option),
    pieRanges,
    pieGeometry,
  };

  useEffect(() => {
    setMuted([]);
    const el = ref.current!,
      styles = getComputedStyle(el),
      ink = styles.getPropertyValue("--muted").trim(),
      line = styles.getPropertyValue("--line").trim(),
      soft = styles.getPropertyValue("--soft").trim(),
      surface = styles.getPropertyValue("--surface").trim(),
      axis = {
        axisLabel: { color: ink },
        nameTextStyle: { color: ink },
        axisLine: { lineStyle: { color: line } },
        splitLine: { lineStyle: { color: line, type: "dashed" } },
      },
      c = echarts.init(el, {
        color: colors,
        textStyle: { color: ink, fontFamily: styles.fontFamily },
        categoryAxis: axis,
        valueAxis: axis,
        legend: { textStyle: { color: ink } },
        radar: {
          axisName: { color: ink },
          axisLine: { lineStyle: { color: line } },
          splitLine: { lineStyle: { color: line } },
          splitArea: { areaStyle: { color: [surface, soft] } },
        },
      });
    instance.current = c;

    c.getZr().on("click", (e) => {
      if (!select.current) return;
      const point = [e.offsetX, e.offsetY];
      if (!c.containPixel({ gridIndex: 0 }, point)) return;
      const index = c.convertFromPixel({ xAxisIndex: 0 }, e.offsetX);
      if (Number.isInteger(index)) select.current(index);
    });

    const feedback = touchFeedback("chart");
    let highlightedPieIndex: number | null = null;
    let longPressTimer: number | null = null;
    let inspectingFlagOwned = false;

    let touchState: {
      id: number;
      startX: number;
      startY: number;
      lastCanvasX: number;
      lastCanvasY: number;
      lockedHorizontal: boolean;
      longPressActive: boolean;
      cancelled: boolean;
    } | null = null;

    const setInspecting = (active: boolean) => {
      if (active && !inspectingFlagOwned) {
        inspectingFlagOwned = true;
        activeChartInspectCount++;
        holdingDonutRef.current = true;
      } else if (!active && inspectingFlagOwned) {
        inspectingFlagOwned = false;
        activeChartInspectCount = Math.max(0, activeChartInspectCount - 1);
        holdingDonutRef.current = false;
        if (deferredOptionRef.current) {
          const next = deferredOptionRef.current;
          deferredOptionRef.current = null;
          applyOptionRef.current(next);
        }
      }
    };

    const clearLongPressTimer = () => {
      if (longPressTimer != null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    const clearPieHighlight = () => {
      if (highlightedPieIndex != null) {
        c.dispatchAction({ type: "downplay", seriesIndex: 0, dataIndex: highlightedPieIndex });
        highlightedPieIndex = null;
      }
      c.dispatchAction({ type: "hideTip" });
    };

    const setPieHighlight = (hitIdx: number | null, fireHaptic: boolean) => {
      if (hitIdx == null) {
        clearPieHighlight();
        return;
      }
      if (highlightedPieIndex !== hitIdx) {
        if (highlightedPieIndex != null) {
          c.dispatchAction({ type: "downplay", seriesIndex: 0, dataIndex: highlightedPieIndex });
        }
        highlightedPieIndex = hitIdx;
        c.dispatchAction({ type: "highlight", seriesIndex: 0, dataIndex: hitIdx });
        c.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: hitIdx });
        if (fireHaptic) {
          feedback.at(hitIdx);
        }
      }
    };

    const resetTouchVisuals = (cancel: boolean) => {
      clearLongPressTimer();
      feedback.end(cancel);
      touchState = null;
      clearPieHighlight();
      setInspecting(false);
      c.dispatchAction({ type: "updateAxisPointer", currTrigger: "leave" });
    };

    const pointInCanvas = (event: PointerEvent): [number, number] => {
      const rect = el.getBoundingClientRect();
      const x = ((event.clientX - rect.left) * el.clientWidth) / (rect.width || 1);
      const y = ((event.clientY - rect.top) * el.clientHeight) / (rect.height || 1);
      return [x, y];
    };

    const handleCategoryPoint = (x: number, y: number) => {
      if (!c.containPixel({ gridIndex: 0 }, [x, y])) return;
      const rawIndex = c.convertFromPixel({ xAxisIndex: 0 }, x);
      const index = typeof rawIndex === "number" && Number.isFinite(rawIndex) ? Math.round(rawIndex) : NaN;
      if (Number.isInteger(index) && metaRef.current.validCategoryIndices.has(index)) {
        feedback.at(index);
      }
      c.dispatchAction({ type: "updateAxisPointer", x, y });
    };

    const hitPieAt = (x: number, y: number): number | null =>
      hitPieRing(
        x,
        y,
        el.clientWidth,
        el.clientHeight,
        metaRef.current.pieGeometry,
        metaRef.current.pieRanges,
      );

    const startTouch = (event: PointerEvent) => {
      const { isCategory, isPie } = metaRef.current;
      if ((!isCategory && !isPie) || !event.isPrimary) return;
      if (event.pointerType === "mouse" && event.buttons === 0) return;

      const [x, y] = pointInCanvas(event);

      if (isPie) {
        clearLongPressTimer();
        const hitIdx = hitPieAt(x, y);
        // Touching whitespace, center hole, or outside ring NEVER activates pie or blocks vertical page scroll.
        if (hitIdx == null) {
          clearPieHighlight();
          touchState = null;
          setInspecting(false);
          return;
        }
        feedback.end(true);
        const st = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          lastCanvasX: x,
          lastCanvasY: y,
          lockedHorizontal: false,
          longPressActive: false,
          cancelled: false,
        };
        touchState = st;

        // Require deliberate long press (>= 360ms) before popping out slice & holding tooltip.
        // Short tap (< 360ms) or vertical scroll cancels timer cleanly with zero flash!
        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          if (!touchState || touchState !== st || st.cancelled) return;
          const activeHit = hitPieAt(st.lastCanvasX, st.lastCanvasY);
          if (activeHit == null) return;
          st.longPressActive = true;
          setInspecting(true);
          setPieHighlight(activeHit, true);
        }, DONUT_LONG_PRESS_MS);
        return;
      }

      feedback.end(true);
      touchState = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastCanvasX: x,
        lastCanvasY: y,
        lockedHorizontal: false,
        longPressActive: false,
        cancelled: false,
      };
      if (isCategory) {
        handleCategoryPoint(x, y);
      }
    };

    const moveTouch = (event: PointerEvent) => {
      if (!touchState || event.pointerId !== touchState.id || touchState.cancelled) return;
      const dx = Math.abs(event.clientX - touchState.startX);
      const dy = Math.abs(event.clientY - touchState.startY);
      const [x, y] = pointInCanvas(event);
      touchState.lastCanvasX = x;
      touchState.lastCanvasY = y;

      if (metaRef.current.isPie) {
        if (!touchState.longPressActive) {
          // Any noticeable finger drift / vertical scroll before threshold cancels long-press cleanly
          if (dy > 8 || Math.hypot(dx, dy) > DONUT_MOVE_CANCEL_PX) {
            touchState.cancelled = true;
            resetTouchVisuals(true);
          }
          return;
        }
        // Long-press active: allow smooth sliding across valid ring slices; leaving ring clears highlight
        const activeHit = hitPieAt(x, y);
        if (activeHit == null) {
          clearPieHighlight();
        } else {
          setPieHighlight(activeHit, true);
        }
        return;
      }

      // Cartesian charts: vertical scroll priority
      if (!touchState.lockedHorizontal) {
        if (dy > 8 && dy > dx * 1.1) {
          touchState.cancelled = true;
          resetTouchVisuals(true);
          return;
        }
        if (dx > 8) {
          touchState.lockedHorizontal = true;
        }
      }

      if (metaRef.current.isCategory) {
        handleCategoryPoint(x, y);
      }
    };

    const endTouch = (event: PointerEvent) => {
      if (!touchState || event.pointerId !== touchState.id) return;
      const cancelled = event.type === "pointercancel" || touchState.cancelled;
      resetTouchVisuals(cancelled);
    };

    const onContextMenu = (event: Event) => {
      if (metaRef.current.isPie) {
        event.preventDefault();
      }
    };

    const onAnyScroll = () => {
      if (touchState || highlightedPieIndex != null) {
        if (touchState) touchState.cancelled = true;
        resetTouchVisuals(true);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden && (touchState || highlightedPieIndex != null)) {
        resetTouchVisuals(true);
      }
    };

    el.addEventListener("pointerdown", startTouch, true);
    el.addEventListener("pointermove", moveTouch, true);
    el.addEventListener("pointerup", endTouch, true);
    el.addEventListener("pointercancel", endTouch, true);
    el.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("scroll", onAnyScroll, true);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const ro = new ResizeObserver(() => c.resize());
    ro.observe(el);
    return () => {
      clearLongPressTimer();
      setInspecting(false);
      ro.disconnect();
      el.removeEventListener("pointerdown", startTouch, true);
      el.removeEventListener("pointermove", moveTouch, true);
      el.removeEventListener("pointerup", endTouch, true);
      el.removeEventListener("pointercancel", endTouch, true);
      el.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("scroll", onAnyScroll, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      feedback.end(true);
      c.dispose();
      instance.current = null;
    };
  }, [dark]);

  applyOptionRef.current = (opt: EChartsOption) => {
    instance.current?.setOption(
      {
        ...opt,
        ...(wrap && dark?{series:series.map(s=>{
          if(!("itemStyle" in s)||typeof s.itemStyle?.color!=="string")return s;
          return {...s,itemStyle:{...s.itemStyle,color:tone(s.itemStyle.color)}};
        }) as EChartsOption["series"]}:{}),
        ...(wrap?{legend:{show:false},grid:{...opt.grid,top:36,containLabel:true,left:6,right:14,bottom:opt.dataZoom?42:10}}:{}),
        animation: !reduced,
        animationDuration: 280,
        animationDurationUpdate: 240,
        tooltip: {
          trigger: isPieChart ? "item" : "axis",
          confine: true,
          renderMode: "richText",
          backgroundColor: dark ? "#24362f" : "#ffffff",
          borderColor: dark ? "#486050" : "#c8dcd2",
          textStyle: { color: dark ? "#eef5f1" : "#1c382f" },
          padding: 10,
          transitionDuration: 0,
          ...opt.tooltip,
        },
      },
      { replaceMerge: ["series", "xAxis", "yAxis", "dataZoom"] },
    );
  };

  useEffect(() => {
    if (holdingDonutRef.current) {
      deferredOptionRef.current = option;
      return;
    }
    deferredOptionRef.current = null;
    applyOptionRef.current(option);
  }, [option, dark, reduced, isPieChart]);

  return (<>
    {wrap&&<div className="vv-legend">{series.map((s,i)=>{
      const name=String(s.name??""); if(!name)return null;
      const color=(s as {itemStyle?:{color?:string}}).itemStyle?.color;
      return <button key={name} aria-pressed={!muted.includes(name)} onClick={()=>{
        instance.current?.dispatchAction({type:"legendToggleSelect",name});
        setMuted(old=>old.includes(name)?old.filter(n=>n!==name):[...old,name]);
      }}><i style={{background:name==="热量盈亏"?"linear-gradient(90deg,#246761 50%,#b88343 50%)":tone(typeof color==="string"?color:colors[i%colors.length])}}/>{name}</button>
    })}</div>}
    <div
      ref={ref}
      role="img"
      aria-label={label}
      style={{
        height,
        width: "100%",
        minWidth: 0,
        userSelect: isPieChart ? "none" : undefined,
        WebkitUserSelect: isPieChart ? "none" : undefined,
        WebkitTouchCallout: isPieChart ? "none" : undefined,
        touchAction: isPieChart || isCategoryChart ? "pan-y pinch-zoom" : undefined,
      }}
    />
  </>);
}

export const grid = { left: 50, right: 50, top: 33, bottom: 34 };
export const yAxis = {
  type: "value" as const,
  axisLabel: { fontSize: 11 },
};
export function xAxis(dates: string[]) {
  return {
    type: "category" as const,
    data: dates,
    axisTick: { show: false },
    axisLabel: {
      hideOverlap: true,
      fontSize: 11,
      formatter: (s: string) => (s.length === 10 ? s.slice(5) : s),
    },
  };
}
