"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentId } from "@/data/agents";
import type { ProjectRow } from "@/data/missions";
import type { RoomId } from "@/data/rooms";
import type { MissionsStore } from "@/office/missions";
import type { OfficeStore } from "@/office/store";
import type { AgentState } from "@/sim/source";
import type { MissionActions } from "./commands";
import { useStoreVersion } from "./hooks";
import { JournalMenu, PolesMenu, TeamMenu } from "./Menus";
import { MissionForm } from "./MissionForm";
import { MissionsPanel } from "./MissionsPanel";
import { QgLogo } from "./QgLogo";

type MenuId = "team" | "poles" | "journal" | "missions" | "ask";
const MENUS: { id: MenuId; label: string }[] = [
  { id: "team", label: "Équipe" },
  { id: "poles", label: "Pôles" },
  { id: "journal", label: "Journal" },
];

export interface TopBarProps {
  store: OfficeStore;
  agents: () => readonly AgentState[];
  onOpenAgent(id: AgentId, opts?: { rename?: boolean }): void;
  onPulseRoom(id: RoomId): void;
  /** Appelé à l'ouverture d'un menu (ferme la fenêtre d'outil). */
  onMenuOpen?(): void;
  signOutAction(): void | Promise<void>;
  /** Appelé à l'ouverture de « Missions » ou de « Demander » (relit les projets). */
  onMissionsOpen?(): void;
  missions: MissionsStore;
  projects: readonly ProjectRow[];
  missionActions: MissionActions;
  navigate(href: string): void;
}

/** Barre de navigation : logo, titre, menus Équipe / Pôles / Journal / Missions, Demander, compte et déconnexion. */
export function TopBar({
  store,
  agents,
  onOpenAgent,
  onPulseRoom,
  onMenuOpen,
  signOutAction,
  onMissionsOpen,
  missions,
  projects,
  missionActions,
  navigate,
}: TopBarProps) {
  useStoreVersion(store);
  useStoreVersion(missions);
  // seul Maxime décide : la pastille ne compte que pour lui
  const pending = store.me.agentId === "maxime" ? missions.pendingForMe() : 0;
  const [open, setOpen] = useState<MenuId | null>(null);
  const nav = useRef<HTMLElement>(null);
  /** Brouillon ou envoi en cours dans « Demander » : ni clic extérieur ni Échap ne le referment. */
  const askLocked = useRef(false);
  const onAskLock = useCallback((locked: boolean) => {
    askLocked.current = locked;
  }, []);

  // un clic hors de la barre ou Échap referme le menu
  useEffect(() => {
    if (!open) return;
    const keep = () => open === "ask" && askLocked.current;
    const onDown = (e: PointerEvent) => {
      if (nav.current && !nav.current.contains(e.target as Node) && !keep()) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !keep()) setOpen(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = (id: MenuId) => {
    const next = open === id ? null : id;
    setOpen(next);
    if (next) onMenuOpen?.();
    if (next === "missions" || next === "ask") onMissionsOpen?.();
  };
  const pick = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => {
    setOpen(null);
    f(...a);
  };

  return (
    <nav className="hq-card hq-nav" ref={nav} aria-label="Quartier Général">
      <div className="hq-logo">
        <QgLogo size={32} />
        <b>Quartier Général</b>
      </div>
      {MENUS.map((m) => (
        <div key={m.id} className={`mb${open === m.id ? " open" : ""}`}>
          <button type="button" aria-haspopup="true" aria-expanded={open === m.id} onClick={() => toggle(m.id)}>
            {m.label} ▾
          </button>
          {open === m.id && m.id === "team" && <TeamMenu store={store} agents={agents} onOpenAgent={pick(onOpenAgent)} />}
          {open === m.id && m.id === "poles" && <PolesMenu agents={agents} onPulseRoom={pick(onPulseRoom)} />}
          {open === m.id && m.id === "journal" && <JournalMenu events={store.journal()} />}
        </div>
      ))}
      <div className={`mb${open === "missions" ? " open" : ""}`}>
        <button
          type="button"
          aria-haspopup="true"
          aria-expanded={open === "missions"}
          aria-label={pending > 0 ? `Missions, ${pending} en attente` : undefined}
          onClick={() => toggle("missions")}
        >
          Missions ▾
          {pending > 0 && (
            <b className="hq-pill" aria-hidden="true">
              {pending}
            </b>
          )}
        </button>
        {open === "missions" && (
          <MissionsPanel
            missions={missions}
            me={store.me}
            getName={(id) => store.getName(id)}
            projects={projects}
            actions={missionActions}
            navigate={navigate}
          />
        )}
      </div>
      <div className={`mb${open === "ask" ? " open" : ""}`}>
        <button type="button" className="ask" aria-haspopup="true" aria-expanded={open === "ask"} onClick={() => toggle("ask")}>
          ✚ Demander
        </button>
        {open === "ask" && (
          <MissionForm
            projects={projects}
            createMission={missionActions.createMission}
            navigate={navigate}
            onLockChange={onAskLock}
            onDone={(notice) => {
              askLocked.current = false;
              setOpen(null);
              store.pushEvent(
                notice
                  ? { at: new Date(), kind: "work", text: `⚠️ ${notice}` }
                  : { at: new Date(), kind: "life", text: "📨 Demande envoyée" },
              );
            }}
          />
        )}
      </div>
      <form className="hq-account" action={signOutAction}>
        <span className="who">{store.me.firstName}</span>
        <button type="submit">Se déconnecter</button>
      </form>
    </nav>
  );
}
