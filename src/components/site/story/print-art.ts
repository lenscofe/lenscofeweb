/*
 * The artwork printed on the LENS bag (in each coffee's colour, with gold foil), drawn on a 2D canvas: the gold swoosh
 * with its window of roasted beans, the coffee branch on the sides, line icons, and the flag.
 *
 * Every gold shape can be drawn two ways: on the colour map (a soft gold gradient), and on the
 * surface map (one flat value that marks it as foil). Pass `foil` for the second.
 */

/**
 * Gold for the colour map: a soft sweep, like light across foil. `deep`: the bronze used on
 * light bags.
 */
export function goldFill(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  deep = false,
) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  const stops = deep
    ? ["#8f6a2e", "#5e431a", "#82612a", "#553c16"]
    : ["#e6cc92", "#b8914f", "#d9bb7c", "#a9823f"];
  [0, 0.45, 0.7, 1].forEach((at, i) => g.addColorStop(at, stops[i]));
  return g;
}

type Pt = [number, number];

function quad(p0: Pt, c: Pt, p1: Pt, t: number): Pt {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0],
    u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1],
  ];
}

/** A curve drawn as a ribbon that swells in the middle and tapers to fine points. */
function taperedCurve(
  ctx: CanvasRenderingContext2D,
  p0: Pt,
  c: Pt,
  p1: Pt,
  width: number,
  ink: string | CanvasGradient,
) {
  const N = 80;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [x, y] = quad(p0, c, p1, t);
    const [xa, ya] = quad(p0, c, p1, Math.max(0, t - 0.01));
    const [xb, yb] = quad(p0, c, p1, Math.min(1, t + 0.01));
    const len = Math.hypot(xb - xa, yb - ya) || 1;
    const nx = -(yb - ya) / len;
    const ny = (xb - xa) / len;
    const w = (0.6 + width * Math.sin(Math.PI * t) ** 0.8) / 2;
    left.push([x + nx * w, y + ny * w]);
    right.push([x - nx * w, y - ny * w]);
  }
  ctx.beginPath();
  ctx.moveTo(...left[0]);
  for (const p of left) ctx.lineTo(...p);
  for (const p of right.reverse()) ctx.lineTo(...p);
  ctx.closePath();
  ctx.fillStyle = ink;
  ctx.fill();
}

/** The front's two gold sweeps (W × H panel), the upper one thick, the lower one fine. */
export function swooshCurves(W: number, H: number) {
  return {
    upper: { p0: [-30, H * 0.95] as Pt, c: [W * 0.5, H * 0.86] as Pt, p1: [W + 30, H * 0.6] as Pt },
    lower: {
      p0: [W * 0.3, H + 20] as Pt,
      c: [W * 0.72, H * 0.9] as Pt,
      p1: [W + 30, H * 0.79] as Pt,
    },
  };
}

/** The window between the two sweeps, as a path (for clipping the beans in). */
export function windowPath(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const { upper, lower } = swooshCurves(W, H);
  ctx.beginPath();
  const N = 60;
  for (let i = 0; i <= N; i++) {
    const [x, y] = quad(upper.p0, upper.c, upper.p1, i / N);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 40, H * 0.6);
  for (let i = N; i >= 0; i--) {
    const [x, y] = quad(lower.p0, lower.c, lower.p1, i / N);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W * 0.3, H + 40);
  ctx.lineTo(-40, H + 40);
  ctx.closePath();
}

/** The roasted beans seen through the window, fading into the black at its left end. */
export function beanWindow(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  beans: HTMLCanvasElement | null,
  foil: boolean,
  surfaceInk: string,
  /** The bag's colour (the window fades into it). */
  body: string,
) {
  ctx.save();
  windowPath(ctx, W, H);
  ctx.clip();
  if (foil) {
    // A printed photo: not foil, a little glossier than the matte black.
    ctx.fillStyle = surfaceInk;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
    ctx.restore();
    return;
  }
  if (beans) {
    // Cover the window's box.
    const x0 = W * 0.18;
    const y0 = H * 0.6;
    const bw = W - x0 + 40;
    const bh = H - y0 + 40;
    const s = Math.max(bw / beans.width, bh / beans.height);
    ctx.drawImage(
      beans,
      x0 + (bw - beans.width * s) / 2,
      y0 + (bh - beans.height * s) / 2,
      beans.width * s,
      beans.height * s,
    );
  }
  // Into the black at the far left, and a little darker along the top edge.
  const fade = ctx.createLinearGradient(W * 0.1, 0, W * 0.6, 0);
  fade.addColorStop(0, body);
  fade.addColorStop(1, `${body}00`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, H * 0.55, W, H * 0.45);
  ctx.restore();
}

export function swooshes(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  ink: string | CanvasGradient,
) {
  const { upper, lower } = swooshCurves(W, H);
  taperedCurve(ctx, upper.p0, upper.c, upper.p1, 16, ink);
  taperedCurve(ctx, lower.p0, lower.c, lower.p1, 6, ink);
}

/* ── The coffee branch (sides) ─────────────────────────────────────── */

function leaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  angle: number,
  fill: string | CanvasGradient,
  line: string,
  foil: boolean,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const w = len * 0.34;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.25, -w, len * 0.75, -w * 0.9, len, 0);
  ctx.bezierCurveTo(len * 0.75, w * 0.9, len * 0.25, w, 0, 0);
  ctx.closePath();
  if (!foil) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(1.5, len * 0.018);
  ctx.stroke();
  // Midrib and veins.
  ctx.beginPath();
  ctx.moveTo(len * 0.04, 0);
  ctx.lineTo(len * 0.94, 0);
  for (let i = 1; i <= 6; i++) {
    const vx = (len * i) / 7.5;
    const vw = w * Math.sin(Math.PI * (vx / len)) * 0.8;
    ctx.moveTo(vx, 0);
    ctx.quadraticCurveTo(vx + len * 0.06, -vw * 0.5, vx + len * 0.1, -vw);
    ctx.moveTo(vx, 0);
    ctx.quadraticCurveTo(vx + len * 0.06, vw * 0.5, vx + len * 0.1, vw);
  }
  ctx.lineWidth = Math.max(1, len * 0.01);
  ctx.stroke();
  ctx.restore();
}

function cherries(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  count: number,
  seed: number,
  ink: string,
  foil: boolean,
) {
  for (let i = 0; i < count; i++) {
    const a = seed * 7 + i * 2.39;
    const d = r * (0.6 + (i % 3) * 0.55);
    const cx = x + Math.cos(a) * d;
    const cy = y + Math.sin(a) * d * 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (foil) {
      ctx.fillStyle = ink;
      ctx.fill();
      continue;
    }
    const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, "#f1dba3");
    g.addColorStop(0.5, "#c49a52");
    g.addColorStop(1, "#6e5228");
    ctx.fillStyle = g;
    ctx.fill();
    // The little crown at the bottom of each cherry.
    ctx.beginPath();
    ctx.arc(cx + r * 0.25, cy + r * 0.45, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "#3a2b14";
    ctx.fill();
  }
}

/** A coffee branch climbing from (x0, y0) to (x1, y1): a stem, leaves in pairs, cherry clusters. */
export function branch(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  size: number,
  ink: string,
  foil: boolean,
  deep = false,
) {
  const c: Pt = [x0 + (x1 - x0) * 0.15 + size * 0.6, (y0 + y1) / 2];
  const fill = foil ? ink : goldFill(ctx, x0 - size, y1, x1 + size, y0, deep);
  // The stem.
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineCap = "round";
  ctx.lineWidth = size * 0.045;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(c[0], c[1], x1, y1);
  ctx.stroke();
  ctx.restore();
  // Leaves in pairs along the stem, smaller towards the tip; cherries at the nodes between.
  const pairs = 5;
  for (let i = 0; i < pairs; i++) {
    const t = 0.12 + (i / pairs) * 0.85;
    const [x, y] = quad([x0, y0], c, [x1, y1], t);
    const [xa, ya] = quad([x0, y0], c, [x1, y1], Math.min(1, t + 0.02));
    const along = Math.atan2(ya - y, xa - x);
    const len = size * (1.05 - t * 0.5);
    leaf(ctx, x, y, len, along - 1.0, fill, ink, foil);
    leaf(ctx, x, y, len * 0.92, along + 1.0, fill, ink, foil);
    if (i < pairs - 1)
      cherries(ctx, x, y + size * 0.05, size * 0.085, 6 - (i % 2), i + 1, ink, foil);
  }
}

/* ── Line icons (drawn in a box of `s` centred on x, y) ──────────────── */

export type IconName =
  | "mountain"
  | "bean"
  | "drop"
  | "sun"
  | "honey"
  | "leaf"
  | "flame"
  | "dripper"
  | "jebena"
  | "espresso"
  | "press"
  | "moka"
  | "cup";

/** The icon for a brew method by its name (anything unknown: a cup). */
export function brewIcon(method: string): IconName {
  const m = method.toLowerCase();
  if (/jebena|jabana|buna/.test(m)) return "jebena";
  if (/espresso/.test(m)) return "espresso";
  if (/french|press|plunger/.test(m)) return "press";
  if (/moka|stovetop/.test(m)) return "moka";
  if (/pour|v60|chemex|drip|filter|kalita/.test(m)) return "dripper";
  return "cup";
}

/** The icon for a process by its name. */
export function processIcon(process: string): IconName {
  const p = process.toLowerCase();
  if (/wash/.test(p)) return "drop";
  if (/natural|dry/.test(p)) return "sun";
  if (/honey|pulped/.test(p)) return "honey";
  return "leaf";
}

export function icon(
  ctx: CanvasRenderingContext2D,
  name: IconName,
  x: number,
  y: number,
  s: number,
  ink: string,
) {
  ctx.save();
  ctx.translate(x - s / 2, y - s / 2);
  ctx.scale(s / 100, s / 100);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  switch (name) {
    case "mountain":
      ctx.moveTo(6, 86);
      ctx.lineTo(38, 30);
      ctx.lineTo(54, 56);
      ctx.lineTo(66, 40);
      ctx.lineTo(94, 86);
      ctx.closePath();
      ctx.moveTo(30, 44);
      ctx.lineTo(38, 52);
      ctx.lineTo(46, 44);
      break;
    case "bean":
      ctx.ellipse(50, 52, 26, 38, 0.35, 0, Math.PI * 2);
      ctx.moveTo(58, 18);
      ctx.bezierCurveTo(38, 36, 64, 62, 44, 86);
      break;
    case "drop":
      ctx.moveTo(50, 10);
      ctx.bezierCurveTo(50, 10, 22, 48, 22, 64);
      ctx.bezierCurveTo(22, 82, 36, 92, 50, 92);
      ctx.bezierCurveTo(64, 92, 78, 82, 78, 64);
      ctx.bezierCurveTo(78, 48, 50, 10, 50, 10);
      break;
    case "sun":
      ctx.arc(50, 50, 18, 0, Math.PI * 2);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.moveTo(50 + Math.cos(a) * 28, 50 + Math.sin(a) * 28);
        ctx.lineTo(50 + Math.cos(a) * 40, 50 + Math.sin(a) * 40);
      }
      break;
    case "honey":
      for (const [cx, cy] of [
        [36, 36],
        [64, 36],
        [50, 61],
      ]) {
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const px = cx + Math.cos(a) * 15;
          const py = cy + Math.sin(a) * 15;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
      break;
    case "leaf":
      ctx.moveTo(18, 84);
      ctx.bezierCurveTo(18, 40, 50, 16, 86, 14);
      ctx.bezierCurveTo(84, 52, 60, 84, 18, 84);
      ctx.moveTo(18, 84);
      ctx.lineTo(62, 40);
      break;
    case "flame":
      ctx.moveTo(50, 8);
      ctx.bezierCurveTo(62, 30, 80, 42, 78, 64);
      ctx.bezierCurveTo(76, 84, 62, 92, 50, 92);
      ctx.bezierCurveTo(38, 92, 24, 84, 22, 64);
      ctx.bezierCurveTo(21, 48, 32, 40, 36, 28);
      ctx.bezierCurveTo(42, 40, 46, 44, 50, 46);
      ctx.bezierCurveTo(52, 32, 52, 18, 50, 8);
      break;
    case "dripper":
      ctx.moveTo(18, 22);
      ctx.lineTo(82, 22);
      ctx.lineTo(62, 52);
      ctx.lineTo(38, 52);
      ctx.closePath();
      ctx.moveTo(30, 58);
      ctx.lineTo(70, 58);
      ctx.moveTo(32, 64);
      ctx.lineTo(36, 90);
      ctx.lineTo(64, 90);
      ctx.lineTo(68, 64);
      break;
    case "jebena":
      ctx.ellipse(46, 70, 26, 22, 0, 0, Math.PI * 2);
      ctx.moveTo(40, 49);
      ctx.lineTo(42, 14);
      ctx.lineTo(50, 14);
      ctx.lineTo(52, 49);
      ctx.moveTo(68, 60);
      ctx.lineTo(90, 40);
      ctx.moveTo(42, 22);
      ctx.bezierCurveTo(24, 22, 16, 40, 22, 56);
      break;
    case "espresso":
      ctx.moveTo(22, 46);
      ctx.lineTo(28, 80);
      ctx.lineTo(64, 80);
      ctx.lineTo(70, 46);
      ctx.closePath();
      ctx.moveTo(70, 54);
      ctx.bezierCurveTo(88, 54, 88, 72, 67, 72);
      ctx.moveTo(14, 88);
      ctx.lineTo(80, 88);
      ctx.moveTo(40, 36);
      ctx.bezierCurveTo(34, 28, 46, 22, 40, 12);
      ctx.moveTo(54, 36);
      ctx.bezierCurveTo(48, 28, 60, 22, 54, 12);
      break;
    case "press":
      ctx.rect(26, 28, 44, 62);
      ctx.moveTo(48, 28);
      ctx.lineTo(48, 8);
      ctx.moveTo(38, 8);
      ctx.lineTo(58, 8);
      ctx.moveTo(26, 46);
      ctx.lineTo(70, 46);
      ctx.moveTo(70, 40);
      ctx.bezierCurveTo(86, 40, 86, 72, 70, 72);
      break;
    case "moka":
      ctx.moveTo(30, 10);
      ctx.lineTo(70, 10);
      ctx.lineTo(62, 48);
      ctx.lineTo(70, 90);
      ctx.lineTo(30, 90);
      ctx.lineTo(38, 48);
      ctx.closePath();
      ctx.moveTo(38, 48);
      ctx.lineTo(62, 48);
      ctx.moveTo(70, 20);
      ctx.lineTo(84, 30);
      ctx.lineTo(70, 40);
      break;
    case "cup":
      ctx.moveTo(20, 40);
      ctx.lineTo(26, 82);
      ctx.lineTo(66, 82);
      ctx.lineTo(72, 40);
      ctx.closePath();
      ctx.moveTo(72, 50);
      ctx.bezierCurveTo(90, 50, 90, 70, 69, 70);
      ctx.moveTo(40, 32);
      ctx.bezierCurveTo(34, 24, 46, 18, 40, 8);
      break;
  }
  ctx.stroke();
  ctx.restore();
}

/** Ethiopia's flag: green, yellow and red bands, the blue disc and its star. */
export function ethiopianFlag(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  const h = w / 2;
  ctx.save();
  const bands = ["#078930", "#fcdd09", "#da121a"];
  bands.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y + (h / 3) * i, w, h / 3 + 0.5);
  });
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = h * 0.36;
  ctx.fillStyle = "#0f47af";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fcdd09";
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
    const px = cx + Math.cos(a) * r * 0.7;
    const py = cy + Math.sin(a) * r * 0.7;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

/** A coffee's smallest bag, as printed on it ("250 g", "1 kg"); null if it has no sizes. */
export function smallestBag(product: { variants: { sizeGrams: number }[] }): string | null {
  const grams = product.variants.map((v) => v.sizeGrams).filter((g) => g > 0);
  if (grams.length === 0) return null;
  const g = Math.min(...grams);
  return g >= 1000 ? `${Number((g / 1000).toFixed(2))} kg` : `${g} g`;
}
