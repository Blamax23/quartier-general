"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentId } from "@/data/agents";
import type { RoomId } from "@/data/rooms";
import type { OfficeStore } from "@/office/store";
import type { AgentState } from "@/sim/source";
import { useStoreVersion } from "./hooks";
import { JournalMenu, PolesMenu, TeamMenu } from "./Menus";
import { QgLogo } from "./QgLogo";

type MenuId = "team" | "poles" | "journal";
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
}

/** Barre de navigation : logo, titre, menus Équipe / Pôles / Journal, compte et déconnexion. */
export function TopBar({ store, agents, onOpenAgent, onPulseRoom, onMenuOpen, signOutAction }: TopBarProps) {
  useStoreVersion(store);
  const [open, setOpen] = useState<MenuId | null>(null);
  const nav = useRef<HTMLElement>(null);

  // un clic hors de la barre ou Échap referme le menu
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (nav.current && !nav.current.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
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
      <form className="hq-account" action={signOutAction}>
        <span className="who">{store.me.firstName}</span>
        <button type="submit">Se déconnecter</button>
      </form>
    </nav>
  );
}
