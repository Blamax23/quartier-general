import { TOOLS, type ToolId } from "@/data/tools";

/** Taille du logo dans le badge flottant du renderer (pixels de scène). */
const BADGE = 9;

/** Donne au SVG une taille intrinsèque tirée de son viewBox (sinon Safari le voit en 0 × 0). */
export function sizedSvg(svg: string): { svg: string; w: number; h: number } {
  const vb = svg.match(/viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/);
  const w = vb ? parseFloat(vb[1]) : 64;
  const h = vb ? parseFloat(vb[2]) : 64;
  if (/<svg[^>]*\swidth=/.test(svg)) return { svg, w, h };
  return { svg: svg.replace(/<svg\b/, `<svg width="${w}" height="${h}"`), w, h };
}

async function rasterize(src: string): Promise<HTMLCanvasElement | null> {
  const res = await fetch(src);
  if (!res.ok) return null;
  const { svg, w, h } = sizedSvg(await res.text());
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // logo « contenu » dans 9 × 9, réduit avec lissage puis affiché net par le renderer
    const c = document.createElement("canvas");
    c.width = BADGE;
    c.height = BADGE;
    const g = c.getContext("2d");
    if (!g) return null;
    const k = BADGE / Math.max(w, h);
    const dw = w * k;
    const dh = h * k;
    g.imageSmoothingEnabled = true;
    g.drawImage(img, (BADGE - dw) / 2, (BADGE - dh) / 2, dw, dh);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Charge en arrière-plan les logos des badges ; renvoie l'accesseur attendu par `logoImage`
 * (null tant que le logo n'est pas prêt : le renderer dessine alors un point).
 */
export function loadLogoBadges(): (id: ToolId) => CanvasImageSource | null {
  const ready = new Map<ToolId, HTMLCanvasElement>();
  if (typeof fetch === "function") {
    for (const t of TOOLS) {
      if (!t.logo) continue;
      rasterize(t.logo)
        .then((c) => {
          if (c) ready.set(t.id, c);
        })
        .catch(() => {
          // logo indisponible : le badge garde son point de couleur
        });
    }
  }
  return (id) => ready.get(id) ?? null;
}
