"use client";

import "./ui.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cancelMission,
  createMission,
  replyMission,
  saveProject,
  setProjectHidden,
  decideMission,
  kickMissions,
  renameAgent,
  retryMission,
  saveMyLook,
  setToolConnected,
  signOut,
} from "@/app/actions";
import type { AgentId } from "@/data/agents";
import type { MissionMessageRow, MissionRow, ProjectRow } from "@/data/missions";
import type { RoomId } from "@/data/rooms";
import type { ToolId } from "@/data/tools";
import { officeViewport } from "@/engine/fit";
import { createRenderer, type ModeChoice, type Renderer } from "@/engine/renderer";
import { buildWorld } from "@/engine/world";
import { createClient } from "@/lib/supabase/client";
import { readCustomizations, subscribeRealtime, type ReadClient, type RealtimeClient, type RowChange } from "@/office/customization";
import { MESSAGES_READ, createMissionsStore, subscribeMissions, type MissionsClient } from "@/office/missions";
import { createOfficeStore, type OfficeInit, type OfficeStore } from "@/office/store";
import { createOfficeSource, flashAt, isAtDesk, type AgentState, type Simulation, type SimulationOptions } from "@/sim/source";
import { AgentPanel } from "./AgentPanel";
import { TOOL_BY_ID, usersOf } from "./agentInfo";
import { AvatarEditor } from "./AvatarEditor";
import { Clock } from "./Clock";
import { createCommands, type MissionActions, type OfficeActions } from "./commands";
import { Feed } from "./Feed";
import type { SentKind } from "./MissionForm";
import { useStoreVersion } from "./hooks";
import { loadLogoBadges } from "./logoBadges";
import { Signs, type SignsProps } from "./Signs";
import { ToolPopover } from "./ToolPopover";
import { ToolsBar } from "./ToolsBar";
import { TopBar } from "./TopBar";
import { ViewControls } from "./ViewControls";

/** Dépendances du bureau ; les tests remplacent le renderer, le monde et la source. */
export interface OfficeDeps {
  createRenderer: typeof createRenderer;
  buildWorld: typeof buildWorld;
  createSource: (opts: SimulationOptions) => Simulation;
  actions: OfficeActions & { signOut(): Promise<void> };
  /** Client temps réel ; s'il sait aussi lire (`from`), l'onglet se remet à jour après une coupure. */
  realtimeClient: () => (RealtimeClient & Partial<ReadClient>) | null;
  /** Client navigateur des missions : lecture des projets et des missions, temps réel. */
  missionsClient: () => MissionsClient | null;
  /** Actions serveur des missions (jamais le déclencheur GitHub directement). */
  missionActions: MissionActions;
  /** Logos des badges flottants (accesseur passé au renderer). */
  logoImages: () => (id: ToolId) => CanvasImageSource | null;
  navigate: (href: string) => void;
}

const DEFAULT_DEPS: OfficeDeps = {
  createRenderer,
  buildWorld,
  createSource: createOfficeSource,
  actions: { renameAgent, saveMyLook, setToolConnected, signOut },
  realtimeClient: () => createClient() as unknown as RealtimeClient & ReadClient,
  missionsClient: () => createClient() as unknown as MissionsClient,
  missionActions: {
    createMission, decideMission, retryMission, kickMissions, replyMission, cancelMission, saveProject, setProjectHidden,
  },
  logoImages: loadLogoBadges,
  navigate: (href) => window.location.assign(href),
};

const POP_W = 290;
const SENT_TEXT: Record<SentKind, string> = {
  directive: "📨 Directive envoyée",
  ordre: "📨 Ordre envoyé (ordre only)",
  reponse: "💬 Réponse envoyée",
};
const MISSIONS_MAX = 50;
/** Les projets ne partagent pas la limite des missions : borne large, de simple sécurité. */
const PROJECTS_MAX = 1000;

function toolEvent(store: OfficeStore, id: ToolId, connected: boolean) {
  const name = TOOL_BY_ID.get(id)?.name ?? id;
  store.pushEvent({ at: new Date(), kind: "work", text: connected ? `🔌 ${name} est connecté` : `${name} est déconnecté` });
}

export function Office({ init, deps: overrides }: { init: OfficeInit; deps?: Partial<OfficeDeps> }) {
  const [deps] = useState<OfficeDeps>(() => ({ ...DEFAULT_DEPS, ...overrides }));
  const [store] = useState(() => createOfficeStore(init));
  // la simulation est du TypeScript pur : elle peut naître au rendu (agents tous à leur poste)
  const [sim] = useState(() =>
    deps.createSource({
      nameOf: (id) => store.getName(id),
      shirtOf: (id) => store.getLook(id).shirt,
      // les demandes de fonctionnalité viennent désormais des vraies missions
      fakeFeatureRequests: false,
    }),
  );
  const [missions] = useState(() =>
    createMissionsStore({
      me: store.me,
      getName: (id) => store.getName(id),
      playChain: (steps) => sim.playChain(steps),
      pushEvent: (e) => store.pushEvent(e),
    }),
  );
  const [projects, setProjects] = useState<readonly ProjectRow[]>([]);
  /** Directive en cours d'écriture sur sa propre fiche : survit à la fermeture de la fiche. */
  const [missionDraft, setMissionDraft] = useState("");
  useStoreVersion(store);

  const commands = useMemo(() => createCommands(store, deps.actions, deps.navigate), [store, deps]);
  const agents = useCallback(() => sim.agents(), [sim]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const hoverRef = useRef<AgentId | null>(null);
  const greeted = useRef(false);
  const kicked = useRef(false);
  /** Montage courant des missions : une lecture de projets d'un montage défait est ignorée. */
  const missionsLink = useRef<{ client: MissionsClient } | null>(null);
  /** Numéro de la dernière lecture de projets lancée : seule sa réponse est retenue. */
  const projectsSeq = useRef(0);
  /** Logos des badges : chargés une seule fois par montage (le mode strict remonte l'effet du moteur). */
  const logosRef = useRef<((id: ToolId) => CanvasImageSource | null) | null>(null);
  const popTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Fiche ouverte ; `n` change à chaque ouverture pour remonter la fiche à neuf. */
  const [selected, setSelected] = useState<{ id: AgentId; rename: boolean; n: number } | null>(null);
  const [editingLook, setEditingLook] = useState(false);
  const [tool, setTool] = useState<ToolId | null>(null);
  const toolRef = useRef<ToolId | null>(null);
  const [popStyle, setPopStyle] = useState<React.CSSProperties>({});
  const [pulse, setPulse] = useState<SignsProps["pulse"]>(null);
  const [layout, setLayout] = useState<SignsProps["layout"]>({ scale: 1, offX: 32, offY: 54 });
  const [mode, setMode] = useState<ModeChoice>("auto");
  const [fullscreen, setFullscreen] = useState(false);
  const [hoverId, setHoverId] = useState<AgentId | null>(null);

  /* ---- fenêtre d'outil : sous sa tuile, dans les limites du bureau ---- */
  const placePopover = useCallback((id: ToolId | null) => {
    const wrap = wrapRef.current;
    const tile = id ? wrap?.querySelector<HTMLElement>(`.hq-tools [data-tool="${id}"]`) : null;
    if (!wrap || !tile) return;
    const wr = wrap.getBoundingClientRect();
    const r = tile.getBoundingClientRect();
    const left = Math.max(8, Math.min(wr.width - POP_W - 8, r.left - wr.left + r.width / 2 - POP_W / 2));
    setPopStyle({ left, top: r.bottom - wr.top + 12 });
  }, []);

  /* ---- taille : la fenêtre visible sous le haut du bureau, ou tout l'écran en plein écran ---- */
  const fit = useCallback(() => {
    const r = rendererRef.current;
    const wrap = wrapRef.current;
    if (!r || !wrap) return;
    const fs = document.fullscreenElement === wrap;
    const dpr = window.devicePixelRatio || 1;
    if (fs) r.resize(window.innerWidth, window.innerHeight, dpr);
    else {
      const { W, H } = officeViewport({
        containerWidth: wrap.clientWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        // position dans le document : ne dépend pas du défilement
        top: wrap.getBoundingClientRect().top + window.scrollY,
      });
      r.resize(W, H, dpr);
    }
    const L = r.layout();
    setLayout({ scale: L.scale, offX: L.offX, offY: L.offY });
    setFullscreen(fs);
  }, []);

  /* ---- moteur : uniquement côté client ---- */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const byId = new Map<AgentId, AgentState>(sim.agents().map((a) => [a.id, a]));
    const world = deps.buildWorld({
      screenOn: (id) => {
        const a = byId.get(id);
        return a ? isAtDesk(a) : false;
      },
      flash: (id) => {
        const a = byId.get(id);
        return a ? flashAt(a, sim.time()) : null;
      },
      // relu à chaque image : la simulation renvoie un nouvel objet à chaque appel
      get flags() {
        return sim.world();
      },
      time: () => sim.time(),
    });
    logosRef.current ??= deps.logoImages();
    const renderer = deps.createRenderer(canvas, world, sim, (id) => store.getLook(id), (id) => store.getName(id), {
      usersOf,
      logoImage: logosRef.current,
    });
    rendererRef.current = renderer;
    const off = sim.onEvent((e) => store.pushEvent(e));
    if (!greeted.current) {
      // une seule fois, même si React (mode strict) remonte l'effet
      greeted.current = true;
      store.pushEvent({ at: new Date(), kind: "life", text: "Bonjour ! Le bureau s’anime…" });
    }
    sim.start();
    fit();
    return () => {
      off();
      sim.stop();
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [deps, sim, store, fit]);

  /* ---- temps réel : les changements de l'autre compte arrivent sans recharger ---- */
  useEffect(() => {
    const client = deps.realtimeClient();
    if (!client) return;
    const from = client.from;
    const resync = typeof from === "function" ? () => readCustomizations({ from: from.bind(client) }) : undefined;
    return subscribeRealtime(
      client,
      (c: RowChange) => {
        if (c.table !== "tool_connections" || !TOOL_BY_ID.has(c.row.tool_id as ToolId)) {
          store.apply(c);
          return;
        }
        const id = c.row.tool_id as ToolId;
        const was = store.connected.has(id);
        store.apply(c);
        // l'écho de notre propre changement (ou une relecture identique) ne change rien
        if (store.connected.has(id) !== was) toolEvent(store, id, c.row.connected);
      },
      { resync },
    );
  }, [deps, store]);

  /* ---- missions : projets, 50 dernières missions, temps réel, relance de la file ---- */
  const readProjects = useCallback((link: { client: MissionsClient }) => {
    const seq = ++projectsSeq.current;
    Promise.resolve(
      link.client.from("projects").select("id, name, repo, default_branch, hidden").order("name", { ascending: true }).limit(PROJECTS_MAX),
    ).then(
      ({ data, error }) => {
        // montage défait, ou lecture plus récente lancée entre-temps (réponses dans le désordre)
        if (missionsLink.current !== link || seq !== projectsSeq.current) return;
        if (error) console.warn("[QG] projets : lecture impossible", error);
        else setProjects((data ?? []) as ProjectRow[]);
      },
      (e) => console.warn("[QG] projets : lecture impossible", e),
    );
  }, []);
  /** À chaque ouverture de Missions ou de sa fiche : un dépôt relié entre-temps active Go sans recharger. */
  const refreshProjects = useCallback(() => {
    if (missionsLink.current) readProjects(missionsLink.current);
  }, [readProjects]);

  useEffect(() => {
    if (!kicked.current) {
      // une seule fois, même si React (mode strict) remonte l'effet
      kicked.current = true;
      deps.missionActions.kickMissions().then(
        (r) => {
          if (!r.ok) console.warn("[QG] missions : relance de la file refusée", r.error);
        },
        (e) => console.warn("[QG] missions : relance de la file impossible", e),
      );
    }
    const client = deps.missionsClient();
    if (!client) return;
    let alive = true;
    const link = { client };
    missionsLink.current = link;
    const off = subscribeMissions(client, missions);
    readProjects(link);
    void (async () => {
      const m = await client.from("missions").select("*").order("created_at", { ascending: false }).limit(MISSIONS_MAX);
      if (!alive) return;
      if (m.error) console.warn("[QG] missions : lecture impossible", m.error);
      else {
        // ce que le temps réel a déjà apporté pendant la lecture n'est pas perdu
        const live = missions.list();
        missions.load((m.data ?? []) as MissionRow[]);
        for (const row of live) missions.applyMission(row);
      }
      const msgs = await client.from("mission_messages").select("*").order("id", { ascending: false }).limit(MESSAGES_READ);
      if (!alive) return;
      if (msgs.error) console.warn("[QG] discussion : lecture impossible", msgs.error);
      else missions.applyMessages((msgs.data ?? []) as MissionMessageRow[]);
    })().catch((e) => console.warn("[QG] missions : lecture impossible", e));
    return () => {
      alive = false;
      if (missionsLink.current === link) missionsLink.current = null;
      off();
    };
  }, [deps, missions, readProjects]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const onResize = () => {
      fit();
      placePopover(toolRef.current);
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("fullscreenchange", onResize);
    const ro = typeof ResizeObserver === "function" && wrap ? new ResizeObserver(onResize) : null;
    if (ro && wrap) ro.observe(wrap);
    // fenêtre déplacée vers un écran d'une autre densité : la requête suit le dpr courant
    let mq: MediaQueryList | null = null;
    const watchDpr = () => {
      mq?.removeEventListener?.("change", onDpr);
      mq = typeof window.matchMedia === "function" ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`) : null;
      mq?.addEventListener?.("change", onDpr);
    };
    function onDpr() {
      onResize();
      watchDpr();
    }
    watchDpr();
    return () => {
      window.removeEventListener("resize", onResize);
      document.removeEventListener("fullscreenchange", onResize);
      ro?.disconnect();
      mq?.removeEventListener?.("change", onDpr);
    };
  }, [fit, placePopover]);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  useEffect(
    () => () => {
      if (popTimer.current) clearTimeout(popTimer.current);
    },
    [],
  );

  useEffect(() => {
    rendererRef.current?.setSelected(selected?.id ?? null);
  }, [selected]);

  /* ---- interactions ---- */
  const openAgent = useCallback((id: AgentId, opts?: { rename?: boolean }) => {
    setSelected((s) => ({ id, rename: Boolean(opts?.rename), n: (s?.n ?? 0) + 1 }));
    setEditingLook(false);
  }, []);
  const closePanel = useCallback(() => {
    setSelected(null);
    setEditingLook(false);
  }, []);
  const openTool = useCallback(
    (id: ToolId) => {
      setTool(id);
      const tile = wrapRef.current?.querySelector<HTMLElement>(`.hq-tools [data-tool="${id}"]`);
      tile?.scrollIntoView?.({ block: "nearest", inline: "center", behavior: "smooth" });
      placePopover(id);
      // après le défilement doux de la barre (une seule mise à jour en attente)
      if (popTimer.current) clearTimeout(popTimer.current);
      popTimer.current = setTimeout(() => {
        popTimer.current = null;
        placePopover(id);
      }, 300);
    },
    [placePopover],
  );
  const closeTool = useCallback(() => setTool(null), []);
  const highlight = useCallback((id: ToolId | null) => rendererRef.current?.setToolHighlight(id), []);
  const pulseRoom = useCallback((id: RoomId) => {
    rendererRef.current?.pulseRoom(id);
    setPulse((p) => ({ room: id, n: (p?.n ?? 0) + 1 }));
  }, []);
  const toggleTool = useCallback(
    async (id: ToolId, connected: boolean) => {
      const err = await commands.setTool(id, connected);
      if (!err) toolEvent(store, id, connected);
      return err;
    },
    [commands, store],
  );

  const onCanvasMove = (e: React.MouseEvent) => {
    const id = rendererRef.current?.hitTest(e.clientX, e.clientY) ?? null;
    if (id === hoverRef.current) return;
    hoverRef.current = id;
    rendererRef.current?.setHover(id);
    setHoverId(id);
  };
  const onCanvasLeave = () => {
    hoverRef.current = null;
    rendererRef.current?.setHover(null);
    setHoverId(null);
  };
  const onCanvasClick = (e: React.MouseEvent) => {
    const id = rendererRef.current?.hitTest(e.clientX, e.clientY) ?? null;
    if (id) openAgent(id);
    else closePanel();
    closeTool();
  };

  const toggleFullscreen = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void wrap.requestFullscreen?.();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTool(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const me = store.me;
  const dimFor = useMemo(() => [hoverId, selected?.id ?? null].filter((x): x is AgentId => x !== null), [hoverId, selected]);

  return (
    <div className={`qg-office${fullscreen ? " is-fs" : ""}`} ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={hoverId ? "hover" : undefined}
        aria-label="Open space du Quartier Général"
        onMouseMove={onCanvasMove}
        onMouseLeave={onCanvasLeave}
        onClick={onCanvasClick}
      />
      <Signs layout={layout} pulse={pulse} agents={agents} dimFor={dimFor} />
      <Feed events={store.feed()} />

      {selected && editingLook && selected.id === me.agentId ? (
        <AvatarEditor look={store.getLook(me.agentId)} onSave={commands.saveLook} onClose={() => setEditingLook(false)} />
      ) : (
        selected && (
          <AgentPanel
            key={selected.n}
            id={selected.id}
            startRenaming={selected.rename}
            store={store}
            agents={agents}
            onClose={closePanel}
            onOpenAgent={openAgent}
            onOpenTool={openTool}
            onRename={commands.rename}
            onEditLook={() => setEditingLook(true)}
            mission={{
              projects,
              missions,
              createMission: deps.missionActions.createMission,
              replyMission: deps.missionActions.replyMission,
              cancelMission: deps.missionActions.cancelMission,
              navigate: deps.navigate,
              draft: missionDraft,
              onDraftChange: setMissionDraft,
              onOpen: refreshProjects,
              onDone: (kind, notice) =>
                store.pushEvent(
                  notice
                    ? { at: new Date(), kind: "work", text: `⚠️ ${notice}` }
                    : { at: new Date(), kind: "life", text: SENT_TEXT[kind] },
                ),
            }}
          />
        )
      )}

      <div className="hq-top">
        <TopBar
          store={store}
          agents={agents}
          onOpenAgent={openAgent}
          onPulseRoom={pulseRoom}
          onMenuOpen={closeTool}
          signOutAction={deps.actions.signOut}
          onMissionsOpen={refreshProjects}
          missions={missions}
          projects={projects}
          missionActions={deps.missionActions}
          navigate={deps.navigate}
        />
        <ToolsBar connected={store.connected} current={tool} onOpen={openTool} />
        <Clock agents={agents} />
      </div>

      {tool && (
        <ToolPopover
          key={tool}
          toolId={tool}
          store={store}
          style={popStyle}
          onToggle={toggleTool}
          onClose={closeTool}
          onOpenAgent={openAgent}
          setToolHighlight={highlight}
        />
      )}

      <ViewControls
        mode={mode}
        onMode={(m) => {
          setMode(m);
          rendererRef.current?.setMode(m);
        }}
        fullscreen={fullscreen}
        onFullscreen={toggleFullscreen}
      />
    </div>
  );
}
