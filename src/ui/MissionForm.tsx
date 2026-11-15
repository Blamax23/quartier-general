"use client";

import { useEffect, useId, useState } from "react";
import { MISSION_NOT_STARTED, handleActionResult } from "@/app/actionResult";
import type { ProjectRow } from "@/data/missions";
import type { MissionActions } from "./commands";

export const WHAT_MIN = 3;
export const WHAT_MAX = 2000;
const NETWORK_ERROR = "Envoi impossible, réessaie dans un instant.";

/** Libellé d'un projet dans les menus : signale l'absence de dépôt. */
export const projectLabel = (p: ProjectRow) => (p.repo ? p.name : `${p.name} (pas encore de dépôt)`);

export interface MissionFormProps {
  projects: readonly ProjectRow[];
  createMission: MissionActions["createMission"];
  navigate(href: string): void;
  /**
   * Appelé une fois la demande enregistrée par le serveur. `notice` est présent si elle est
   * enregistrée mais que le robot n'a pas démarré : à montrer, sans renvoyer la demande.
   */
  onDone(notice?: string): void;
  /** Vrai tant qu'un brouillon existe ou qu'un envoi est en cours (le menu ne doit pas se refermer seul). */
  onLockChange?(locked: boolean): void;
}

/** Demander une fonctionnalité : texte libre, projet, urgence. */
export function MissionForm({ projects, createMission, navigate, onDone, onLockChange }: MissionFormProps) {
  const ids = useId();
  const [what, setWhat] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [urgent, setUrgent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // les projets arrivent après le montage : le premier devient le choix par défaut
  const project = projects.find((p) => p.id === projectId)?.id ?? projects[0]?.id ?? "";
  const text = what.trim();
  const valid = text.length >= WHAT_MIN && text.length <= WHAT_MAX && project !== "";
  const locked = sending || what !== "";

  useEffect(() => {
    onLockChange?.(locked);
  }, [locked, onLockChange]);
  useEffect(() => () => onLockChange?.(false), [onLockChange]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    setError(null);
    let err: string | null;
    try {
      err = handleActionResult(await createMission(project, text, urgent), navigate);
    } catch {
      err = NETWORK_ERROR;
    }
    setSending(false);
    if (err === MISSION_NOT_STARTED) {
      // la mission existe déjà : vider le brouillon évite un doublon
      setWhat("");
      onDone(err);
    } else if (err) setError(err);
    else {
      setWhat("");
      onDone();
    }
  };

  return (
    <form className="hq-card hq-menu hq-ask" aria-label="Demander une fonctionnalité" onSubmit={submit}>
      <h5>Demander une fonctionnalité</h5>
      <label htmlFor={`${ids}-what`}>Que veux-tu ?</label>
      <textarea
        id={`${ids}-what`}
        value={what}
        maxLength={WHAT_MAX}
        rows={4}
        onChange={(e) => setWhat(e.target.value)}
        placeholder="Décris la fonctionnalité ou le bug…"
      />
      <label htmlFor={`${ids}-project`}>Projet</label>
      {projects.length === 0 ? (
        <p className="note">Aucun projet pour l’instant.</p>
      ) : (
        <select id={`${ids}-project`} value={project} onChange={(e) => setProjectId(e.target.value)}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {projectLabel(p)}
            </option>
          ))}
        </select>
      )}
      <label className="chk">
        <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
        Urgent
      </label>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`cbtn${sending ? " busy" : ""}`} disabled={!valid || sending}>
        Envoyer
      </button>
    </form>
  );
}
