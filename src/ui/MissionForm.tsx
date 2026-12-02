"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MISSION_NOT_STARTED, handleActionResult, type ActionResult } from "@/app/actionResult";
import type { ProjectRow } from "@/data/missions";
import type { MissionsStore } from "@/office/missions";
import type { MissionActions } from "./commands";
import { useStoreVersion } from "./hooks";

export const WHAT_MIN = 3;
export const WHAT_MAX = 2000;
const NETWORK_ERROR = "Envoi impossible, réessaie dans un instant.";

/** Libellé d'un projet dans les menus : signale l'absence de dépôt. */
export const projectLabel = (p: ProjectRow) => (p.repo ? p.name : `${p.name} (pas encore de dépôt)`);

export type SentKind = "directive" | "ordre" | "reponse";

export interface MissionFormProps {
  /** Prénom affiché du CEO de la fiche (Maxime ou Adrien). */
  to: string;
  /** Identifiant de son agent (« maxime » ou « adrien ») : le fil affiché est le sien. */
  agentId: string;
  missions: MissionsStore;
  projects: readonly ProjectRow[];
  createMission: MissionActions["createMission"];
  replyMission: MissionActions["replyMission"];
  cancelMission: MissionActions["cancelMission"];
  navigate(href: string): void;
  /** Texte en cours, gardé par le parent : il survit à la fermeture de la fiche. */
  draft: string;
  onDraftChange(value: string): void;
  /**
   * Appelé une fois le message enregistré par le serveur. `notice` est présent s'il est
   * enregistré mais que le robot n'a pas démarré : à montrer, sans le renvoyer.
   */
  onDone(kind: SentKind, notice?: string): void;
}

/**
 * Discussion avec son agent CEO, sur sa propre fiche : le fil de ses demandes et des réponses
 * courtes de l'agent, puis le champ d'écriture. Si l'agent attend une réponse, le champ y répond.
 */
export function MissionForm(props: MissionFormProps) {
  const { to, agentId, missions, projects, navigate, draft, onDraftChange, onDone } = props;
  useStoreVersion(missions);
  const ids = useId();
  const logRef = useRef<HTMLOListElement>(null);
  // un projet masqué ne reçoit plus de demandes
  const open = projects.filter((p) => !p.hidden);
  const [projectId, setProjectId] = useState(open[0]?.id ?? "");
  const [urgent, setUrgent] = useState(false);
  const [orderOnly, setOrderOnly] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const thread = missions.thread(agentId);
  const mine = missions.list().filter((m) => m.author_agent === agentId);
  const asking = mine.find((m) => m.state === "question");
  const thinking = mine.some((m) => m.state === "demandee");
  const nameOfProject = new Map(projects.map((p) => [p.id, p.name]));

  const project = open.find((p) => p.id === projectId)?.id ?? open[0]?.id ?? "";
  const text = draft.trim();
  const valid = asking ? text.length >= 1 && text.length <= WHAT_MAX : text.length >= WHAT_MIN && text.length <= WHAT_MAX && project !== "";
  const lastId = thread.at(-1)?.id;

  // le fil défile jusqu'au dernier message
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId, thinking]);

  async function send(call: () => Promise<ActionResult>): Promise<string | null | undefined> {
    setSending(true);
    setError(null);
    let err: string | null;
    try {
      err = handleActionResult(await call(), navigate);
    } catch {
      err = NETWORK_ERROR;
    }
    setSending(false);
    if (err && err !== MISSION_NOT_STARTED) {
      setError(err);
      return undefined;
    }
    return err;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || sending) return;
    if (asking) {
      const err = await send(() => props.replyMission(asking.id, text));
      if (err === undefined) return;
      onDraftChange("");
      onDone("reponse", err ?? undefined);
      return;
    }
    const wasOrder = orderOnly;
    const err = await send(() => props.createMission(project, text, urgent, wasOrder));
    if (err === undefined) return;
    // enregistrée (démarrée ou non) : vider le brouillon évite un doublon
    onDraftChange("");
    setUrgent(false);
    setOrderOnly(false);
    onDone(wasOrder ? "ordre" : "directive", err ?? undefined);
  };

  const cancel = async () => {
    if (!asking || sending) return;
    await send(() => props.cancelMission(asking.id));
  };

  return (
    <section className="hq-chat" aria-label={`Discussion avec ${to}`}>
      <h4>Discussion avec {to}</h4>
      {thread.length === 0 && !thinking ? (
        <p className="note">Écris ta demande : {to} te répond ici, en bref.</p>
      ) : (
        <ol className="msgs" ref={logRef} role="log" aria-label={`Messages avec ${to}`}>
          {thread.map((m, i) => {
            const prev = thread[i - 1];
            const projectId = missions.get(m.mission_id)?.project_id;
            const newTopic = !prev || prev.mission_id !== m.mission_id;
            return (
              <li key={m.id} className={m.sender === "humain" ? "me" : "agent"}>
                {newTopic && projectId && <span className="topic">{nameOfProject.get(projectId) ?? projectId}</span>}
                <p>
                  {m.sender === "agent" && <b>{to} · </b>}
                  {m.text}
                </p>
              </li>
            );
          })}
          {thinking && (
            <li className="agent typing" aria-live="polite">
              <p>{to} écrit…</p>
            </li>
          )}
        </ol>
      )}

      <form className="hq-write" aria-label={`Écrire à ${to}`} onSubmit={submit}>
        <label htmlFor={`${ids}-what`}>{asking ? "Ta réponse" : "Directive"}</label>
        <textarea
          id={`${ids}-what`}
          value={draft}
          maxLength={WHAT_MAX}
          rows={asking ? 2 : 3}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={asking ? "Réponds à la question…" : "Décris la fonctionnalité ou le bug…"}
        />
        {!asking && (
          <>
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
          </>
        )}
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <div className="acts">
          <button type="submit" className={`cbtn${sending ? " busy" : ""}`} disabled={!valid || sending}>
            {asking ? "Répondre" : "Envoyer"}
          </button>
          {asking && (
            <button type="button" className="cbtn ghost" disabled={sending} onClick={cancel}>
              Annuler la demande
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
