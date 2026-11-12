"use client";

import { useEffect, useState } from "react";
import type { AgentState } from "@/sim/source";
import { hhmm } from "./hooks";

/** Horloge : heure réelle (du navigateur), nombre d'agents, au poste, en rallye. */
export function Clock({ agents }: { agents: () => readonly AgentState[] }) {
  // null au rendu serveur : l'heure du serveur (autre fuseau) ne s'affiche jamais
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const list = agents();
  const atDesk = list.filter((a) => a.state === "desk").length;
  const away = list.filter((a) => a.state === "away").length;
  return (
    <div className="hq-card hq-clock" role="status" aria-label="Horloge">
      <b>{now ? hhmm(now) : "--:--"}</b>
      <small>
        {list.length} agents · {atDesk} au poste{away > 0 && ` · ${away} en rallye`}
      </small>
    </div>
  );
}
