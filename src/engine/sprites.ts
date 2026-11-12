import { P, type Pt } from "./iso";

/** Image d'un objet du monde, triée en profondeur par le moteur de rendu. */
export interface Sprite {
  /** Une image par état (ex. écran éteint / allumé). */
  canvases: HTMLCanvasElement[];
  /** Coin haut gauche en coordonnées de scène. */
  x: number;
  y: number;
  /** Clé de tri : x + y du centre de la tranche (+ biais). */
  depth: number;
  /** Index de l'image à afficher maintenant. */
  frame(): number;
  /** Étiquette facultative (débogage, tests) : « desk:<agent> », « wall »… */
  id?: string;
}

export type CanvasFactory = (w: number, h: number) => HTMLCanvasElement;

let factory: CanvasFactory = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

/** Remplace la fabrique de canvas (tests sous Node avec le paquet `canvas`). */
export function setCanvasFactory(f: CanvasFactory): void {
  factory = f;
}

/** Crée un canvas w × h sans lissage. */
export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = factory(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
  const g = c.getContext("2d");
  if (g) g.imageSmoothingEnabled = false;
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext("2d");
  if (!g) throw new Error("Contexte 2D indisponible");
  return g;
}

/** Générateur pseudo-aléatoire déterministe (Park–Miller). */
export interface Rng {
  next(): number;
  pick<T>(a: readonly T[]): T;
}

export function makeRng(seed: number): Rng {
  let s = Math.floor(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  const next = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  return { next, pick: (a) => a[Math.floor(next() * a.length)] };
}

/** Enveloppe convexe (chaîne monotone), sens trigonométrique écran. */
export function hull(input: Pt[]): Pt[] {
  const pts = input.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [];
  const hi: Pt[] = [];
  for (const p of pts) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0)
      lo.pop();
    lo.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0)
      hi.pop();
    hi.push(p);
  }
  hi.pop();
  lo.pop();
  return lo.concat(hi);
}

/** Contours nets : alpha < 120 → 0, sinon 255 (RGBA à plat). */
export function snapAlpha(d: Uint8ClampedArray): void {
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] < 120 ? 0 : 255;
}

function snapCanvas(c: HTMLCanvasElement): void {
  const g = ctx2d(c);
  const im = g.getImageData(0, 0, c.width, c.height);
  snapAlpha(im.data);
  g.putImageData(im, 0, 0);
}

export type Draw = (g: CanvasRenderingContext2D, frame: number, rng: Rng) => void;

export interface ItemSpec {
  /** Emprise au sol en cases et hauteur en pixels. */
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  draw: Draw;
  /** Nombre d'images (défaut 1) et sélection de l'image courante. */
  frames?: number;
  frame?: () => number;
  /** Ne jamais découper (bureaux, chaises, parois déjà découpées). */
  whole?: boolean;
  /** Découper selon l'enveloppe même sans tranche. */
  clip?: boolean;
  /** Garder l'alpha intermédiaire (verre). */
  glass?: boolean;
  /** Décalage de profondeur. */
  bias?: number;
  /** Marge en cases autour de l'emprise. */
  margin?: number;
  /** Graine de l'aléa décoratif (défaut : dérivée de la position). */
  seed?: number;
  id?: string;
}

export interface SliceRect {
  x: number;
  y: number;
  w: number;
  d: number;
  /** Débord appliqué à l'enveloppe de la tranche. */
  e: number;
}

const SLICE_OVERLAP = 0.04;

/** Découpe l'emprise : au-delà de 1,3 case, ⌈L⌉ tranches égales le long du grand côté. */
export function sliceRects(o: {
  x: number;
  y: number;
  w: number;
  d: number;
  whole?: boolean;
}): SliceRect[] {
  const L = Math.max(o.w, o.d);
  const alongX = o.w >= o.d;
  const n = L > 1.3 && !o.whole ? Math.ceil(L) : 1;
  if (n === 1) return [{ x: o.x, y: o.y, w: o.w, d: o.d, e: 0 }];
  const out: SliceRect[] = [];
  for (let s = 0; s < n; s++) {
    const a0 = (s * L) / n;
    const a1 = ((s + 1) * L) / n;
    out.push(
      alongX
        ? { x: o.x + a0, y: o.y, w: a1 - a0, d: o.d, e: SLICE_OVERLAP }
        : { x: o.x, y: o.y + a0, w: o.w, d: a1 - a0, e: SLICE_OVERLAP },
    );
  }
  return out;
}

/** Dessine un objet et le découpe en sprites triables. */
export function makeItem(spec: ItemSpec): Sprite[] {
  const frames = spec.frames ?? 1;
  const pick = spec.frame ?? (() => 0);
  const seed = spec.seed ?? Math.floor(spec.x * 97 + spec.y * 31) + 7;
  const slices = sliceRects(spec);
  const multi = slices.length > 1;
  return slices.map((s) => {
    const m = s.e + (spec.margin ?? 0);
    const pts: Pt[] = [];
    for (const [a, b] of [
      [s.x - m, s.y - m],
      [s.x + s.w + m, s.y - m],
      [s.x - m, s.y + s.d + m],
      [s.x + s.w + m, s.y + s.d + m],
    ]) {
      const p = P(a, b);
      pts.push([p[0], p[1] + 2], [p[0], p[1] - spec.h]);
    }
    const hp = hull(pts);
    const x0 = Math.floor(Math.min(...hp.map((p) => p[0]))) - 3;
    const y0 = Math.floor(Math.min(...hp.map((p) => p[1]))) - 3;
    const x1 = Math.ceil(Math.max(...hp.map((p) => p[0]))) + 3;
    const y1 = Math.ceil(Math.max(...hp.map((p) => p[1]))) + 3;
    const canvases: HTMLCanvasElement[] = [];
    for (let f = 0; f < frames; f++) {
      const c = makeCanvas(x1 - x0, y1 - y0);
      const g = ctx2d(c);
      g.translate(-x0, -y0);
      if (multi || spec.clip) {
        g.beginPath();
        hp.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        g.closePath();
        g.clip();
      }
      spec.draw(g, f, makeRng(seed));
      if (!spec.glass) snapCanvas(c);
      canvases.push(c);
    }
    const sprite: Sprite = {
      canvases,
      x: x0,
      y: y0,
      depth: s.x + s.w / 2 + (s.y + s.d / 2) + (spec.bias ?? 0),
      frame: frames > 1 ? () => Math.max(0, Math.min(frames - 1, pick())) : () => 0,
    };
    if (spec.id) sprite.id = spec.id;
    return sprite;
  });
}

/** Rendu hors grille (voiture) : canvas aux bornes données, contours nets. */
export function makeLoose(
  bounds: [x0: number, y0: number, x1: number, y1: number],
  depth: number,
  draw: (g: CanvasRenderingContext2D) => void,
  id?: string,
): Sprite {
  const [x0, y0, x1, y1] = bounds;
  const c = makeCanvas(x1 - x0, y1 - y0);
  const g = ctx2d(c);
  g.translate(-x0, -y0);
  draw(g);
  snapCanvas(c);
  const s: Sprite = { canvases: [c], x: x0, y: y0, depth, frame: () => 0 };
  if (id) s.id = id;
  return s;
}
