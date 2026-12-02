"use client";

import { useId, useState } from "react";
import { MISSION_NOT_STARTED, handleActionResult } from "@/app/actionResult";
import type { ProjectRow } from "@/data/missions";
import type { MissionActions } from "./commands";

export const WHAT_MIN = 3;
export const WHAT_MAX = 2000;
const NETWORK_ERROR = "Envoi impossible, réessaie dans un instant.";

/** Libellé d'un projet dans les menus : signale l'absence de dépôt. */
export const projectLabel = (p: ProjectRow) => (p.repo ? p.name : `${p.name} (pas encore de dépôt)`);

export interface MissionFormProps {
  /** Prénom affiché de l'agent à qui l'on écrit (le sien : Maxime ou Adrien). */
  to: string;
  projects: readonly ProjectRow[];
  createMission: MissionActions["createMission"];
  navigate(href: string): void;
  /** Texte en cours, gardé par le parent : il survit à la fermeture de la fiche. */
  draft: string;
  onDraftChange(value: string): void;
  /**
   * Appelé une fois la directive enregistrée par le serveur. `notice` est présent si elle est
   * enregistrée mais que le robot n'a pas démarré : à montrer, sans la renvoyer.
   */
  onDone(notice: string | undefined, orderOnly: boolean): void;
}

/** Écrire à son propre agent depuis sa fiche : texte libre, projet, urgence, ordre only. */
export function MissionForm({ to, projects, createMission, navigate, draft, onDraftChange, onDone }: MissionFormProps) {
  const ids = useId();
  // un projet masqué ne reçoit plus de demandes
  const open = projects.filter((p) => !p.hidden);
  const [projectId, setProjectId] = useState(open[0]?.id ?? "");
  const [urgent, setUrgent] = useState(false);
  const [orderOnly, setOrderOnly] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // les projets arrivent après le montage : le premier devient le choix par défaut
  const project = open.find((p) => p.id === projectId)?.id ?? open[0]?.id ?? "";
  const text = draft.trim();
  const valid = text.length >= WHAT_MIN && text.length <= WHAT_MAX && project !== "";
  const title = `Écrire à ${to}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    setError(null);
    let err: string | null;
    try {
      err = handleActionResult(await createMission(project, text, urgent, orderOnly), navigate);
    } catch {
      err = NETWORK_ERROR;
    }
    setSending(false);
    if (err && err !== MISSION_NOT_STARTED) {
      setError(err);
      return;
    }
    // enregistrée (démarrée ou non) : vider le brouillon évite un doublon
    onDraftChange("");
    setUrgent(false);
    setOrderOnly(false);
    onDone(err ?? undefined, orderOnly);
  };

  return (
    <form className="hq-write" aria-label={title} onSubmit={submit}>
      <h4>{title}</h4>
      <label htmlFor={`${ids}-what`}>Directive</label>
      <textarea
        id={`${ids}-what`}
        value={draft}
        maxLength={WHAT_MAX}
        rows={4}
        onChange={(e) => onDraftChange(e.target.value)}
        placeholder="Décris la fonctionnalité ou le bug…"
      />
      <label htmlFor={`${ids}-project`}>Projet</label>
      {open.length === 0 ? (
        <p className="note">Aucun projet pour l’instant.</p>
      ) : (
        <select id={`${ids}-project`} value={project} onChange={(e) => setProjectId(e.target.value)}>
          {open.map((p) => (
            <option key={p.id} value={p.id}>
              {projectLabel(p)}
            </option>
          ))}
        </select>
      )}
      <div className="chks">
        <label className="chk">
          <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
          Urgent
        </label>
        <label className="chk" title="L'agent reçoit et trie la directive, mais personne ne la développe.">
          <input type="checkbox" checked={orderOnly} onChange={(e) => setOrderOnly(e.target.checked)} />
          Ordre only
        </label>
      </div>
      {orderOnly && <p className="note">Test : l’agent reçoit et trie la directive, sans développement ni PR.</p>}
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
