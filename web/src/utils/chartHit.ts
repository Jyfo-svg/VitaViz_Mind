import type { EChartsOption } from "echarts";

export interface PieSliceRange {
  dataIndex: number;
  startDeg: number;
  endDeg: number;
}

export interface PieRingGeometry {
  centerXPct: number;
  centerYPct: number;
  innerRadiusPct: number;
  outerRadiusPct: number;
}

function parsePctOrPx(val: unknown, fallbackPct: number): number {
  if (typeof val === "string" && val.endsWith("%")) {
    const n = Number(val.slice(0, -1));
    if (Number.isFinite(n) && n >= 0 && n <= 100) return n / 100;
  }
  return fallbackPct;
}

/**
 * Extract real center & ring radius percentages from an ECharts pie series option
 * so touch hit-testing strictly matches the painted donut ring (never triggering in
 * left/right whitespace, center hole, or legend area).
 */
export function extractPieGeometry(option: EChartsOption): PieRingGeometry {
  const seriesList = Array.isArray(option.series)
    ? option.series
    : option.series
      ? [option.series]
      : [];
  const pie = seriesList.find((s) => s?.type === "pie") as
    | { center?: [unknown, unknown]; radius?: unknown }
    | undefined;
  const center = Array.isArray(pie?.center) ? pie.center : ["50%", "50%"];
  const radius = pie?.radius;
  const innerPct = Array.isArray(radius) ? parsePctOrPx(radius[0], 0.46) : 0;
  const outerPct = Array.isArray(radius)
    ? parsePctOrPx(radius[1], 0.68)
    : parsePctOrPx(radius, 0.72);
  return {
    centerXPct: parsePctOrPx(center[0], 0.5),
    centerYPct: parsePctOrPx(center[1], 0.5),
    innerRadiusPct: innerPct,
    outerRadiusPct: outerPct,
  };
}

/**
 * Extract indices that hold at least one real numeric data point across series.
 * Prevents haptics from firing on empty/null timeline gaps.
 */
export function extractValidCategoryIndices(option: EChartsOption): Set<number> {
  const valid = new Set<number>();
  const seriesList = Array.isArray(option.series)
    ? option.series
    : option.series
      ? [option.series]
      : [];
  for (const s of seriesList) {
    if (!s || (s.type !== "line" && s.type !== "bar")) continue;
    const data = Array.isArray(s.data) ? s.data : [];
    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      const val =
        typeof item === "number"
          ? item
          : item && typeof item === "object" && "value" in item
            ? (item as { value?: unknown }).value
            : null;
      if (typeof val === "number" && Number.isFinite(val)) {
        valid.add(i);
      }
    }
  }
  return valid;
}

/**
 * Compute clockwise degree spans (from 12 o'clock = 0 deg) for valid positive pie slices.
 */
export function extractPieSliceRanges(option: EChartsOption): PieSliceRange[] {
  const seriesList = Array.isArray(option.series)
    ? option.series
    : option.series
      ? [option.series]
      : [];
  const pie = seriesList.find((s) => s?.type === "pie");
  if (!pie || !Array.isArray(pie.data)) return [];
  const items = pie.data.map((d, idx) => {
    const val =
      typeof d === "number"
        ? d
        : d && typeof d === "object" && "value" in d
          ? Number((d as { value?: unknown }).value)
          : 0;
    return { dataIndex: idx, value: Number.isFinite(val) && val > 0 ? val : 0 };
  });
  const total = items.reduce((acc, item) => acc + item.value, 0);
  if (total <= 0) return [];

  const ranges: PieSliceRange[] = [];
  let cursor = 0;
  for (const item of items) {
    if (item.value <= 0) continue;
    const sweep = (item.value / total) * 360;
    ranges.push({ dataIndex: item.dataIndex, startDeg: cursor, endDeg: cursor + sweep });
    cursor += sweep;
  }
  return ranges;
}

export function hitPieSlice(
  dx: number,
  dy: number,
  minRadius: number,
  maxRadius: number,
  slices: PieSliceRange[],
): number | null {
  if (!slices.length) return null;
  const dist = Math.hypot(dx, dy);
  if (dist < minRadius || dist > maxRadius) return null;
  const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  for (const s of slices) {
    if (deg >= s.startDeg && deg <= s.endDeg + 0.0001) {
      return s.dataIndex;
    }
  }
  return slices[slices.length - 1]?.dataIndex ?? null;
}

/**
 * Strict pixel-space hit test against a painted donut ring.
 * Returns null for left/right whitespace, center hole, or outside outer radius.
 */
export function hitPieRing(
  x: number,
  y: number,
  width: number,
  height: number,
  geometry: PieRingGeometry,
  slices: PieSliceRange[],
): number | null {
  if (!slices.length || width <= 0 || height <= 0) return null;
  const cx = width * geometry.centerXPct;
  const cy = height * geometry.centerYPct;
  const radiusBase = Math.min(width, height) / 2;
  const minR = radiusBase * geometry.innerRadiusPct;
  const maxR = radiusBase * geometry.outerRadiusPct;
  return hitPieSlice(x - cx, y - cy, minR, maxR, slices);
}

/**
 * Stable signature of pie slice names and values so selection clears cleanly
 * whenever period, metric, mode, or underlying data changes.
 */
export function pieDataSignature(option: EChartsOption): string {
  const seriesList = Array.isArray(option.series)
    ? option.series
    : option.series
      ? [option.series]
      : [];
  const pie = seriesList.find((s) => s?.type === "pie");
  if (!pie || !Array.isArray(pie.data)) return "";
  return pie.data
    .map((d, i) => {
      if (typeof d === "number") return `${i}:${d}`;
      if (d && typeof d === "object") {
        const obj = d as { name?: unknown; value?: unknown };
        const val = typeof obj.value === "number" ? obj.value : Number(obj.value ?? 0);
        return `${String(obj.name ?? i)}:${Number.isFinite(val) ? val : 0}`;
      }
      return `${i}:0`;
    })
    .join("|");
}

/**
 * Toggle rule for click-to-select donut interaction:
 * - Tapping an unselected slice selects it.
 * - Tapping the currently selected slice deselects it.
 * - Tapping whitespace (null) deselects any current selection.
 */
export function nextPieSelection(
  current: number | null,
  tapped: number | null,
): number | null {
  if (tapped == null) return null;
  return current === tapped ? null : tapped;
}
