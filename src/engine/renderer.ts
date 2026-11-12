import { AGENTS, type AgentId, type Look } from "@/data/agents";
import { ROOMS, type RoomId } from "@/data/rooms";
import { TOOLS, type ToolId } from "@/data/tools";
import { flashAt, isAtDesk, type AgentState, type OfficeSource } from "@/sim/source";
import { OUTLINE, avatarParts, drawAvatar } from "./avatar";
import { CAR, makeCar } from "./car";
import { clientToScene, fitCanvas, modeForHour, type Fit } from "./fit";
import { drawText, textWidth } from "./font";
import { buildBackground, drawClouds, groundClip } from "./ground";
import { HH, HW, P, up } from "./iso";
import { poly, rr } from "./pixel";
import { ctx2d, makeCanvas, type Sprite } from "./sprites";
import { AMBIANCE, drawClock, drawGarageOpen, type Mode, type World } from "./world";

type G = CanvasRenderingContext2D;

export type ModeChoice = Mode | "auto";

export interface Layout {
  scale: number;
  offX: number;
  offY: number;
  cw: number;
  ch: number;
}

export interface RendererOptions {
  /** Agents qui utilisent un logiciel (badge au-dessus de leur tête). */
  usersOf?: (toolId: ToolId) => readonly AgentId[];
  /** Logo déjà chargé d'un logiciel, ou null (le badge affiche alors un point). */
  logoImage?: (toolId: ToolId) => CanvasImageSource | null;
  /** Horloge murale et ambiance automatique (new Date() par défaut). */
  now?: () => Date;
  /** Boucle d'animation injectable (tests) ; requestAnimationFrame par défaut. */
  raf?: (cb: FrameRequestCallback) => number;
  cancelRaf?: (id: number) => void;
}

export interface Renderer {
  setMode(m: ModeChoice): void;
  setSelected(id: AgentId | null): void;
  setHover(id: AgentId | null): void;
  setToolHighlight(toolId: ToolId | null): void;
  /** Fait clignoter le contour du sol de la salle pendant 5 s. */
  pulseRoom(roomId: RoomId): void;
  hitTest(clientX: number, clientY: number): AgentId | null;
  /**
   * Taille affichée W × H en px CSS, `dpr` pixels physiques par px CSS (1 par défaut) :
   * le canvas est dimensionné par fitCanvas (échelle entière en pixels physiques dès ×2).
   */
  resize(W: number, H: number, dpr?: number): void;
  /** Échelle (px CSS par pixel de canvas) et décalages : un point de scène (x, y) s'affiche en ((x + offX) × scale, (y + offY) × scale). */
  layout(): Layout;
  destroy(): void;
}

/** Source lue par le rendu ; `time()` (temps de simulation) sert aux clignotements d'écran. */
export type RenderSource = OfficeSource & { time?: () => number };

/** Couloir du robot aspirateur et ses bornes. */
const ROBOT = { y: 14.5, x0: 1.5, x1: 46.5, speed: 1.3 } as const;
const AUTO_EVERY = 30;
const PULSE_FOR = 5;
const SCREEN_GLOW = "#7fd0ff";
const INK = "#2b2233";
const ERROR_EVERY_MS = 5000;

/** Faux pour une image pas encore chargée ou cassée (drawImage lèverait une erreur). */
export function imageReady(img: CanvasImageSource): boolean {
  const im = img as Partial<HTMLImageElement>;
  if (typeof im.complete === "boolean" && !im.complete) return false;
  if (typeof im.naturalWidth === "number" && im.naturalWidth === 0) return false;
  return true;
}

/** Agent visible dont la boîte (±8 px, −38..+2 px autour des pieds) contient le point de scène ; le plus proche en y. */
export function hitAgent(agents: readonly AgentState[], x: number, y: number): AgentId | null {
  let best: AgentId | null = null;
  let bd = Infinity;
  for (const a of agents) {
    if (a.hidden) continue;
    const [px, py] = P(a.x, a.y);
    if (x > px - 8 && x < px + 8 && y > py - 38 && y < py + 2) {
      const d = Math.abs(py - y);
      if (d < bd) {
        bd = d;
        best = a.id;
      }
    }
  }
  return best;
}

const EMOJI = /^(\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*)\s*(.*)$/u;

/** Sépare l'émoji de tête (dessiné en texte canvas) du reste (police pixel). */
export function splitBubble(txt: string): { emoji: string; text: string } {
  const m = txt.match(EMOJI);
  return m ? { emoji: m[1], text: m[2] } : { emoji: "", text: txt };
}

function bubble(g: G, X: number, Y: number, txt: string): void {
  const { emoji, text } = splitBubble(txt);
  const wt = (emoji ? 10 : 0) + (text ? textWidth(text) + (emoji ? 2 : 0) : 0);
  const W = Math.max(14, wt + 10);
  const H = 14;
  const x0 = Math.round(X - W / 2);
  const y0 = Math.round(Y - H);
  g.fillStyle = OUTLINE;
  rr(g, x0 - 1, y0 - 1, W + 2, H + 2, 4);
  g.fillRect(X - 2, y0 + H, 5, 2);
  g.fillRect(X - 1, y0 + H + 2, 3, 1);
  g.fillStyle = "#ffffff";
  rr(g, x0, y0, W, H, 3);
  g.fillRect(X - 1, y0 + H, 3, 1);
  g.fillRect(X, y0 + H + 1, 1, 1);
  let cx = x0 + 5;
  if (emoji) {
    g.font = "9px sans-serif";
    g.textBaseline = "top";
    g.fillText(emoji, cx - 1, y0 + 2);
    cx += 11;
  }
  if (text) drawText(g, cx, y0 + 5, text, INK);
}

function tag(g: G, X: number, Y: number, txt: string, bg: string, fg: string): void {
  const W = textWidth(txt) + 8;
  const x0 = Math.round(X - W / 2);
  g.fillStyle = OUTLINE;
  rr(g, x0 - 1, Y - 1, W + 2, 11, 3);
  g.fillStyle = bg;
  rr(g, x0, Y, W, 9, 2);
  drawText(g, x0 + 4, Y + 2, txt, fg);
}

/** Position du robot aspirateur : aller-retour dans le couloir à 1,3 case/s. */
export function robotX(t: number): number {
  const span = ROBOT.x1 - ROBOT.x0;
  const u = (t * ROBOT.speed + span / 3) % (2 * span);
  return u < span ? ROBOT.x0 + u : ROBOT.x1 - (u - span);
}

function drawRobot(g: G, x: number, t: number): void {
  const [px, py] = P(x, ROBOT.y);
  const X = Math.round(px);
  const Y = Math.round(py);
  g.fillStyle = OUTLINE;
  rr(g, X - 6, Y - 5, 13, 6, 2);
  g.fillStyle = "#55585f";
  rr(g, X - 5, Y - 4, 11, 4, 1);
  g.fillStyle = Math.floor(t * 3) % 2 ? "#7cf09a" : "#3ecf6a";
  g.fillRect(X, Y - 3, 2, 1);
}

type Entity =
  | { kind: "agent"; depth: number; a: AgentState }
  | { kind: "car"; depth: number }
  | { kind: "robot"; depth: number; x: number };

export function createRenderer(
  canvas: HTMLCanvasElement,
  world: World,
  source: RenderSource,
  getLook: (id: AgentId) => Look,
  getName: (id: AgentId) => string,
  options: RendererOptions = {},
): Renderer {
  const now = options.now ?? (() => new Date());
  const raf = options.raf ?? ((cb: FrameRequestCallback) => requestAnimationFrame(cb));
  const cancelRaf = options.cancelRaf ?? ((id: number) => cancelAnimationFrame(id));
  const usersOf = options.usersOf ?? (() => []);
  const logoImage = options.logoImage ?? (() => null);

  const g = ctx2d(canvas);
  const sprites: Sprite[] = world.sprites.slice().sort((a, b) => a.depth - b.depth);
  const car = makeCar();
  const phase = new Map<AgentId, number>(AGENTS.map((a, i) => [a.id, (i * 1.37) % 6]));
  const glowCache = new Map<string, HTMLCanvasElement>();

  let fit: Fit = fitCanvas(0, 0);
  let choice: ModeChoice = "auto";
  let mode: Mode = modeForHour(now().getHours());
  let lastAuto = 0;
  let T = 0;
  let last: number | null = null;
  let bg: { key: string; c: HTMLCanvasElement } | null = null;
  let selected: AgentId | null = null;
  let hover: AgentId | null = null;
  let tool: ToolId | null = null;
  let pulse: { rect: [number, number, number, number]; until: number } | null = null;
  let rafId = 0;
  let destroyed = false;

  const applySize = () => {
    if (canvas.width !== fit.cw) canvas.width = fit.cw;
    if (canvas.height !== fit.ch) canvas.height = fit.ch;
    g.imageSmoothingEnabled = false;
  };
  applySize();

  const background = (): HTMLCanvasElement => {
    const key = `${mode}|${fit.cw}x${fit.ch}|${fit.offX},${fit.offY}`;
    if (!bg || bg.key !== key) bg = { key, c: buildBackground(mode, fit.cw, fit.ch, fit.offX, fit.offY) };
    return bg.c;
  };

  const glow = (color: string, r: number): HTMLCanvasElement => {
    const key = `${color}|${r}`;
    let c = glowCache.get(key);
    if (!c) {
      c = makeCanvas(2 * r, 2 * r);
      const q = ctx2d(c);
      const gr = q.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, color);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      q.fillStyle = gr;
      q.fillRect(0, 0, 2 * r, 2 * r);
      glowCache.set(key, c);
    }
    return c;
  };

  const simTime = () => (source.time ? source.time() : T);

  function drawAgentAt(a: AgentState): void {
    const ph = phase.get(a.id) ?? 0;
    const [px, py] = P(a.x, a.y);
    const bob = a.pose === "sit" && Math.floor(T * 4 + ph) % 6 === 0 ? -1 : 0;
    const step = a.pose === "walk" ? ((Math.floor(T * 7 + ph) % 2) as 0 | 1) : 0;
    drawAvatar(g, avatarParts(getLook(a.id), a.dir, a.pose, a.hold, step), Math.round(px), Math.round(py) + bob);
  }

  function draw(): void {
    const { cw, ch, offX, offY } = fit;
    const amb = AMBIANCE[mode];
    const agents = source.agents();
    const ow = source.world();
    const byId = new Map(agents.map((a) => [a.id, a]));

    // 1. fond, 2. nuages (coordonnées canvas)
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.drawImage(background(), 0, 0);
    drawClouds(g, mode, cw, offY, T);

    // 3. couche statique, 4. horloge et porte de garage (coordonnées de scène)
    g.setTransform(1, 0, 0, 1, offX, offY);
    g.drawImage(world.staticLayer(mode), 0, 0);
    drawClock(g, now());
    if (ow.car.state !== "parked") drawGarageOpen(g);

    // 5. sprites, agents, voiture et robot triés par x + y
    const dyn: Entity[] = [];
    for (const a of agents) if (!a.hidden) dyn.push({ kind: "agent", depth: a.x + a.y, a });
    const rx = robotX(T);
    dyn.push({ kind: "robot", depth: rx + ROBOT.y, x: rx });
    if (ow.car.state !== "away") dyn.push({ kind: "car", depth: CAR.x0 + ow.car.dx + CAR.L / 2 + CAR.y0 + CAR.W / 2 });
    dyn.sort((a, b) => a.depth - b.depth);
    let i = 0;
    const drawSprite = (s: Sprite) => g.drawImage(s.canvases[s.frame()] ?? s.canvases[0], s.x, s.y);
    for (const e of dyn) {
      while (i < sprites.length && sprites[i].depth <= e.depth) drawSprite(sprites[i++]);
      if (e.kind === "agent") drawAgentAt(e.a);
      else if (e.kind === "robot") drawRobot(g, e.x, T);
      else {
        const dx = ow.car.dx;
        g.globalAlpha = Math.max(0, Math.min(1, (CAR.x0 + dx + CAR.L) / CAR.L));
        g.drawImage(car.canvases[0], car.x + Math.round(dx * HW), car.y + Math.round(dx * HH));
        g.globalAlpha = 1;
      }
    }
    while (i < sprites.length) drawSprite(sprites[i++]);

    // 6. vapeur du café, gouttes d'arrosage
    if (ow.cafe) {
      const [sx, sy] = up(P(21.0, 1.55), 24);
      for (let k = 0; k < 3; k++) {
        const t = (T * 1.2 + k / 3) % 1;
        g.fillStyle = `rgba(255,255,255,${(1 - t).toFixed(2)})`;
        g.fillRect(Math.round(sx) + (k - 1) * 2 + Math.round(Math.sin(t * 6 + k)), Math.round(sy - t * 12), 2, 2);
      }
    }
    for (const a of agents) {
      if (!a.watering || a.state !== "stay" || a.hidden) continue;
      const [px, py] = P(a.x, a.y);
      const t = (T * 2) % 1;
      g.fillStyle = "#7fd0ff";
      g.fillRect(Math.round(px) + (a.dir === "W" ? -10 : 8), Math.round(py) - 14 + Math.round(t * 6), 1, 2);
    }

    // 7. teinte d'ambiance, limitée au sol et au bâtiment
    // try/finally : une erreur ne laisse jamais le clip ni l'état empilés pour les images suivantes
    if (amb.op > 0) {
      g.save();
      try {
        groundClip(g);
        g.globalCompositeOperation = "multiply";
        g.globalAlpha = amb.op;
        g.fillStyle = amb.tint;
        g.fillRect(-offX, -offY, cw, ch);
      } finally {
        g.restore();
      }
    }

    // 8. halos lumineux additifs (écrans allumés, lampes, réverbères)
    if (amb.light > 0) {
      g.save();
      try {
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = 0.35 * amb.light;
        const t = simTime();
        for (const a of agents) {
          const fl = flashAt(a, t);
          const gp = world.glowPoints.get(a.id);
          if (gp && (isAtDesk(a) || fl)) g.drawImage(glow(fl ?? SCREEN_GLOW, 14), gp[0] - 14, gp[1] - 14);
        }
        for (const l of world.lights) if (l.on()) g.drawImage(glow(l.color, l.r), l.x - l.r, l.y - l.r);
      } finally {
        g.restore();
      }
    }

    // 9. bulles, étiquettes, badges d'outil, salle mise en évidence
    for (const a of agents) {
      if (a.hidden || !a.bubble) continue;
      const [px, py] = P(a.x, a.y);
      bubble(g, Math.round(px), Math.round(py) - 40, a.bubble);
    }
    if (ow.away) {
      const [px, py] = up(P(12.5, 3.6), 36);
      tag(g, Math.round(px), Math.round(py), "EN RALLYE · MONT-BLANC", "#e8734a", "#ffffff");
    }
    const marked: [AgentId | null, boolean][] = [[hover === selected ? null : hover, false], [selected, true]];
    for (const [id, sel] of marked) {
      const a = id ? byId.get(id) : undefined;
      if (!a || a.hidden) continue;
      const [px, py] = P(a.x, a.y);
      const X = Math.round(px);
      const Y = Math.round(py);
      tag(g, X, Y - (a.bubble ? 60 : 48), getName(a.id), sel ? "#f2c94c" : "#ffffff", INK);
      if (sel) {
        const b = Y - 39 + Math.round(Math.sin(T * 5));
        g.fillStyle = OUTLINE;
        g.fillRect(X - 3, b, 7, 3);
        g.fillRect(X - 2, b + 3, 5, 1);
        g.fillRect(X - 1, b + 4, 3, 1);
        g.fillStyle = "#f2c94c";
        g.fillRect(X - 2, b + 1, 5, 1);
        g.fillRect(X - 1, b + 2, 3, 1);
        g.fillRect(X, b + 3, 1, 1);
      }
    }
    if (tool) {
      const info = TOOLS.find((t) => t.id === tool);
      const bgc = info?.tileBg ?? "#9aa3ad";
      const fg = info?.monoFg ?? "#ffffff";
      const logo = logoImage(tool);
      const img = logo && imageReady(logo) ? logo : null;
      for (const id of usersOf(tool)) {
        const a = byId.get(id);
        if (!a || a.hidden) continue;
        const [px, py] = P(a.x, a.y);
        const X = Math.round(px);
        const Y = Math.round(py) - (a.bubble ? 62 : 50) + Math.round(Math.sin(T * 5 + (phase.get(id) ?? 0)) * 1.5);
        g.fillStyle = OUTLINE;
        rr(g, X - 7, Y - 7, 15, 15, 3);
        g.fillStyle = bgc;
        rr(g, X - 6, Y - 6, 13, 13, 2);
        if (img) g.drawImage(img, X - 4, Y - 4, 9, 9);
        else {
          g.fillStyle = fg;
          g.fillRect(X - 1, Y - 1, 3, 3);
        }
        g.fillStyle = OUTLINE;
        g.fillRect(X - 1, Y + 8, 3, 1);
        g.fillRect(X, Y + 9, 1, 1);
      }
    }
    if (pulse && T < pulse.until) {
      const [x, y, w, h] = pulse.rect;
      g.globalAlpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(T * 8));
      poly(g, [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], null, "#f2c94c");
      const e = 0.08;
      poly(g, [P(x + e, y + e), P(x + w - e, y + e), P(x + w - e, y + h - e), P(x + e, y + h - e)], null, "#fff3b0");
      g.globalAlpha = 1;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  let lastError = -Infinity;
  /** Signale une erreur sans inonder la console (au plus une fois toutes les 5 s). */
  const report = (where: string, e: unknown, ms: number) => {
    if (ms - lastError < ERROR_EVERY_MS) return;
    lastError = ms;
    console.error(`[QG] rendu : erreur dans ${where}`, e);
  };

  function frame(ms: number): void {
    if (destroyed) return;
    // la prochaine image est demandée d'abord : une erreur ne fige jamais l'affichage
    rafId = raf(frame);
    const dt = last === null ? 0 : Math.max(0, (ms - last) / 1000);
    last = ms;
    try {
      source.step(dt);
    } catch (e) {
      report("source.step", e, ms);
    }
    // horloge des animations : bornée pour éviter un saut au retour d'un onglet caché
    T += Math.min(dt, 0.1);
    try {
      if (choice === "auto" && T - lastAuto >= AUTO_EVERY) {
        mode = modeForHour(now().getHours());
        lastAuto = T;
      }
      draw();
    } catch (e) {
      report("draw", e, ms);
    }
  }
  rafId = raf(frame);

  return {
    setMode(m) {
      choice = m;
      if (m === "auto") {
        mode = modeForHour(now().getHours());
        lastAuto = T;
      } else mode = m;
    },
    setSelected(id) {
      selected = id;
    },
    setHover(id) {
      hover = id;
    },
    setToolHighlight(id) {
      tool = id;
    },
    pulseRoom(roomId) {
      const r = ROOMS.find((q) => q.id === roomId);
      pulse = r ? { rect: r.rect, until: T + PULSE_FOR } : null;
    },
    hitTest(clientX, clientY) {
      const [x, y] = clientToScene(clientX, clientY, canvas.getBoundingClientRect(), fit);
      return hitAgent(source.agents(), x, y);
    },
    resize(W, H, dpr = 1) {
      fit = fitCanvas(W, H, dpr);
      applySize();
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      canvas.style.imageRendering = "pixelated";
      // redessine aussitôt : changer la taille du canvas l'efface
      if (!destroyed) draw();
    },
    layout() {
      return { scale: fit.scale, offX: fit.offX, offY: fit.offY, cw: fit.cw, ch: fit.ch };
    },
    destroy() {
      destroyed = true;
      cancelRaf(rafId);
    },
  };
}
