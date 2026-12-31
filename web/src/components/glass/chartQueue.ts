// Staggers simultaneous first-mount ECharts initializations (1 chart per animation frame)
// and yields cleanly while a 190ms click glide is actively running so echarts.init() never
// stalls frames 1..10 of the liquid capsule transition.

const chartInitQueue: Array<() => void> = [];
let chartInitRaf = 0;
let chartTransitionBusy = false;
let chartBusySafetyTimer = 0;

function scheduleChartPump() {
  if (chartTransitionBusy || chartInitRaf || chartInitQueue.length === 0) return;
  if (typeof requestAnimationFrame !== "function") {
    const next = chartInitQueue.shift();
    if (next) next();
    return;
  }
  chartInitRaf = requestAnimationFrame(pumpChartInitQueue);
}

function pumpChartInitQueue() {
  chartInitRaf = 0;
  if (chartTransitionBusy) return;
  const next = chartInitQueue.shift();
  if (next) next();
  if (chartInitQueue.length > 0 && !chartTransitionBusy) {
    chartInitRaf = requestAnimationFrame(pumpChartInitQueue);
  }
}

export function setChartTransitionBusy(busy: boolean): void {
  if (chartTransitionBusy === busy) return;
  chartTransitionBusy = busy;
  if (chartBusySafetyTimer && typeof window !== "undefined") {
    window.clearTimeout(chartBusySafetyTimer);
    chartBusySafetyTimer = 0;
  }
  if (busy) {
    if (typeof window !== "undefined") {
      // Hard safety cap so queued charts always mount even if a transition is abandoned.
      chartBusySafetyTimer = window.setTimeout(() => {
        chartBusySafetyTimer = 0;
        if (chartTransitionBusy) {
          chartTransitionBusy = false;
          scheduleChartPump();
        }
      }, 240);
    }
  } else {
    scheduleChartPump();
  }
}

export function enqueueChartInit(task: () => void): () => void {
  let cancelled = false;
  const wrapped = () => {
    if (!cancelled) task();
  };
  chartInitQueue.push(wrapped);
  scheduleChartPump();
  return () => {
    cancelled = true;
    const idx = chartInitQueue.indexOf(wrapped);
    if (idx >= 0) chartInitQueue.splice(idx, 1);
  };
}
