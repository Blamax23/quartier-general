"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Store observable : bureau (prénoms, looks, outils, événements) ou missions. */
export interface VersionedStore {
  subscribe(cb: () => void): () => void;
  version(): number;
}

/** Rendu à chaque changement du store. */
export function useStoreVersion(store: VersionedStore): number {
  return useSyncExternalStore(store.subscribe, store.version, store.version);
}

/** Rendu toutes les `ms` millisecondes (0 : jamais), pour l'état en direct lu dans la simulation. */
export function useTick(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!(ms > 0)) return; // 0 : pas de rafraîchissement
    const id = setInterval(() => setN((k) => k + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

/** Heure locale « HH:MM ». */
export function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
