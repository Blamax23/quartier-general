"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { OfficeStore } from "@/office/store";

/** Rendu à chaque changement du store (prénoms, looks, outils, événements). */
export function useStoreVersion(store: OfficeStore): number {
  return useSyncExternalStore(store.subscribe, store.version, store.version);
}

/** Rendu toutes les `ms` millisecondes, pour l'état en direct lu dans la simulation. */
export function useTick(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((k) => k + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

/** Heure locale « HH:MM ». */
export function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
