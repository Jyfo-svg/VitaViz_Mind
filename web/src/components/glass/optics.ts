// Controlled SVG rim projection extracted from Glass Lab 7.0A.2.
// Active only when GlassGrade === 2; never reads pixels from the page.

export function rimVector(x: number, y: number, w: number, h: number): [number, number] {
  const r = Math.min(w, h) / 2;
  const dx = x - Math.max(r, Math.min(w - r, x));
  const dy = y - Math.max(r, Math.min(h - r, y));
  const len = Math.hypot(dx, dy);
  const depth = r - len;
  const k = len && depth > 0 && depth < 12 ? Math.sin((depth * Math.PI) / 12) / len : 0;
  return [dx * k, dy * k];
}

export function projectPoint(x: number, y: number, w: number, h: number, strength: number): [number, number] {
  const [nx, ny] = rimVector(x, y, w, h);
  return [x - nx * strength, y - ny * strength];
}

type Point = { x: number; y: number; move: boolean };

function sampleIcon(svg: SVGSVGElement): Point[] {
  const points: Point[] = [];
  for (const shape of svg.querySelectorAll("path,rect,circle,line,polyline,polygon,ellipse")) {
    if (!(shape instanceof SVGGeometryElement)) continue;
    const len = shape.getTotalLength();
    const n = Math.max(1, Math.ceil(len / 1.05));
    const step = len / n;
    for (let i = 0; i <= n; i++) {
      const { x, y } = shape.getPointAtLength(i * step);
      const prev = points.at(-1);
      points.push({ x, y, move: !i || !prev || Math.hypot(x - prev.x, y - prev.y) > 1.2 });
    }
  }
  return points;
}

export function createIconOptics(track: HTMLElement) {
  const origin = track.getBoundingClientRect();
  const icons = Array.from(track.querySelectorAll<SVGSVGElement>(".vv-slider-ico>svg"), (svg) => {
    const rect = svg.getBoundingClientRect();
    const points = sampleIcon(svg);
    const bent = document.createElementNS("http://www.w3.org/2000/svg", "path");
    bent.classList.add("vv-refracted");
    svg.appendChild(bent);
    const scale = rect.width / 24;
    return { svg, bent, points, scale, x: rect.left - origin.left, y: rect.top - origin.top, active: false };
  });
  let lastLeft = NaN;
  let lastTop = NaN;
  let lastW = NaN;
  let lastH = NaN;
  let lastLift = NaN;

  return {
    paint(left: number, top: number, w: number, h: number, lift: number) {
      if (
        Math.abs(left - lastLeft) < 0.04 &&
        Math.abs(top - lastTop) < 0.04 &&
        Math.abs(w - lastW) < 0.04 &&
        Math.abs(h - lastH) < 0.04 &&
        Math.abs(lift - lastLift) < 0.004
      ) {
        return;
      }
      lastLeft = left;
      lastTop = top;
      lastW = w;
      lastH = h;
      lastLift = lift;

      for (const icon of icons) {
        const { x, y, points, scale, svg, bent } = icon;
        const offset = x - left;
        const topRel = y - top;
        const intersects =
          scale &&
          lift > 0.01 &&
          offset < w &&
          offset + scale * 24 > 0 &&
          (offset < 23 || offset + scale * 24 > w - 23 || topRel < 12 || topRel + scale * 24 > h - 12);
        if (!intersects || !points.length) {
          if (icon.active) svg.classList.remove("vv-crossing");
          icon.active = false;
          continue;
        }
        let d = "";
        for (const p of points) {
          const [u, v] = projectPoint(offset + p.x * scale, topRel + p.y * scale, w, h, 2.65 * lift);
          d += (p.move ? "M" : "L") + ((u - offset) / scale).toFixed(2) + " " + ((v - topRel) / scale).toFixed(2);
        }
        bent.setAttribute("d", d);
        if (!icon.active) svg.classList.add("vv-crossing");
        icon.active = true;
      }
    },
    dispose() {
      for (const { svg, bent } of icons) {
        svg.classList.remove("vv-crossing");
        bent.remove();
      }
    },
  };
}
