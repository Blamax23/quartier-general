"use client";

import { useState } from "react";
import { handleActionResult, type ActionResult } from "@/app/actionResult";
import type { AgentId } from "@/data/agents";
import { SIZE_LABEL, STATE_LABEL, type MissionRow, type MissionState, type ProjectRow, type Report } from "@/data/missions";
import type { MissionsStore } from "@/office/missions";
import type { OfficeMe } from "@/office/store";
import { AGENT_BY_ID } from "./agentInfo";
import type { MissionActions } from "./commands";
import { useStoreVersion } from "./hooks";
import { ProjectsAdmin } from "./ProjectsAdmin";

const EXCERPT_MAX = 60;
const NETWORK_ERROR = "Action impossible, réessaie dans un instant.";
export const NO_REPO = "Relie d’abord un dépôt à ce projet";

const excerpt = (what: string) => (what.length > EXCERPT_MAX ? `${what.slice(0, EXCERPT_MAX)}…` : what);
/** Défense en profondeur : la base n'accepte déjà que des liens https. */
const safeUrl = (u: string | null) => (u && u.startsWith("https://") ? u : null);

export function formatDuration(totalS: number): string {
  const s = Math.round(totalS);
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min ${rest} s`;
}

export interface MissionsPanelProps {
  missions: MissionsStore;
  me: OfficeMe;
  getName(id: AgentId): string;
  projects: readonly ProjectRow[];
  actions: Pick<MissionActions, "decideMission" | "retryMission" | "saveProject" | "setProjectHidden">;
  navigate(href: string): void;
  /** Relit les projets (après une modification dans « Gérer les projets »). */
  onProjectsChanged?(): void;
}

/** Missions : la liste, puis la fiche d'une mission ; Maxime y décide et relance. */
export function MissionsPanel({ missions, me, getName, projects, actions, navigate, onProjectsChanged }: MissionsPanelProps) {
  useStoreVersion(missions);
  const [openId, setOpenId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const isMaxime = me.agentId === "maxime";
  const byProject = new Map(projects.map((p) => [p.id, p]));
  const projectName = (id: string) => byProject.get(id)?.name ?? id;
  const nameOf = (id: string | null) => (id && AGENT_BY_ID.has(id as AgentId) ? getName(id as AgentId) : "—");
  const open = openId ? missions.get(openId) : undefined;

  return (
    <div className="hq-card hq-menu hq-missions" role="region" aria-label="Missions">
      {managing && isMaxime ? (
        <ProjectsAdmin
          projects={projects}
          actions={actions}
          navigate={navigate}
          onChanged={() => onProjectsChanged?.()}
          onBack={() => setManaging(false)}
        />
      ) : open ? (
        <MissionCard
          key={open.id}
          m={open}
          project={byProject.get(open.project_id)}
          projectName={projectName(open.project_id)}
          isMaxime={isMaxime}
          nameOf={nameOf}
          actions={actions}
          navigate={navigate}
          onBack={() => setOpenId(null)}
        />
      ) : (
        <>
          <div className="mhd">
            <h5>Missions</h5>
            {isMaxime && (
              <button type="button" className="manage" onClick={() => setManaging(true)}>
                Gérer les projets
              </button>
            )}
          </div>
          {missions.list().length === 0 ? (
            <div className="log">Aucune mission pour l’instant.</div>
          ) : (
            <ul className="logs">
              {missions.list().map((m) => (
                <li key={m.id}>
                  <button type="button" className="it mi" onClick={() => setOpenId(m.id)}>
                    <span className="st" data-state={m.state}>
                      {STATE_LABEL[m.state]}
                    </span>
                    <span className="tx">
                      <small>
                        {projectName(m.project_id)}
                        {m.urgent && " · urgent"}
                        {m.order_only && <b className="oo"> · ordre only</b>}
                      </small>
                      {excerpt(m.what)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

interface MissionCardProps {
  m: MissionRow;
  project: ProjectRow | undefined;
  projectName: string;
  isMaxime: boolean;
  nameOf(id: string | null): string;
  actions: MissionsPanelProps["actions"];
  navigate(href: string): void;
  onBack(): void;
}

function MissionCard({ m, project, projectName, isMaxime, nameOf, actions, navigate, onBack }: MissionCardProps) {
  const [busy, setBusy] = useState(false);
  /**
   * Nombre de changements d'état vus par la fiche ; une action réussie verrouille les boutons
   * pour ce numéro-là, jusqu'au prochain changement d'état.
   */
  const [seenState, setSeenState] = useState<MissionState>(m.state);
  const [changes, setChanges] = useState(0);
  if (seenState !== m.state) {
    // ajustement pendant le rendu (motif React « état dérivé d'une prop »)
    setSeenState(m.state);
    setChanges((n) => n + 1);
  }
  const [doneAt, setDoneAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const locked = busy || doneAt === changes;
  const run = async (call: () => Promise<ActionResult>) => {
    if (locked) return;
    // l'état vu à l'appel : s'il a changé avant la réponse (même aller-retour), rien n'est verrouillé
    const at = changes;
    setBusy(true);
    setError(null);
    let err: string | null;
    try {
      err = handleActionResult(await call(), navigate);
    } catch {
      err = NETWORK_ERROR;
    }
    setBusy(false);
    setError(err);
    if (!err) setDoneAt(at);
  };

  // projet inconnu du client : le serveur tranchera
  const noRepo = project !== undefined && project.repo === null;
  const prUrl = safeUrl(m.pr_url);
  const previewUrl = safeUrl(m.preview_url);
  const report = m.report ? <ReportView report={m.report} /> : null;

  return (
    <article className="mc">
      <button type="button" className="back" onClick={onBack}>
        ← Toutes les missions
      </button>
      <div className="mh">
        <span className="st" data-state={m.state}>
          {STATE_LABEL[m.state]}
        </span>
        <small>
          {projectName}
          {m.urgent && " · urgent"}
          {m.order_only && <b className="oo"> · ordre only</b>}
        </small>
      </div>

      {!isMaxime && m.report_short && <p className="short">{m.report_short}</p>}

      <h4>Demande</h4>
      <p className="what">{m.what}</p>
      <dl>
        <dt>Auteur</dt>
        <dd>{nameOf(m.author_agent)}</dd>
        {m.size && (
          <>
            <dt>Taille</dt>
            <dd>
              {SIZE_LABEL[m.size]}
              {m.triage_reason && <> — {m.triage_reason}</>}
            </dd>
          </>
        )}
        {m.lead && (
          <>
            <dt>Pilote</dt>
            <dd>{nameOf(m.lead)}</dd>
          </>
        )}
      </dl>

      {m.cahier && (
        <>
          <h4>Cahier</h4>
          <p className="cahier">{m.cahier}</p>
        </>
      )}

      {report &&
        (isMaxime ? (
          <>
            <h4>Compte rendu</h4>
            {report}
          </>
        ) : (
          <details>
            <summary>Voir le compte rendu complet</summary>
            {report}
          </details>
        ))}

      {(prUrl || previewUrl) && (
        <div className="links">
          {prUrl && (
            <a href={prUrl} target="_blank" rel="noopener noreferrer">
              Pull request{m.pr_number != null ? ` #${m.pr_number}` : ""} ↗
            </a>
          )}
          {previewUrl && (
            <a href={previewUrl} target="_blank" rel="noopener noreferrer">
              Aperçu ↗
            </a>
          )}
        </div>
      )}

      {isMaxime && m.state === "en_attente_maxime" && (
        <div className="decide">
          <button
            type="button"
            className={`cbtn${busy ? " busy" : ""}`}
            disabled={locked || noRepo}
            onClick={() => run(() => actions.decideMission(m.id, true))}
          >
            Go
          </button>
          <button type="button" className="cbtn ghost" disabled={locked} onClick={() => run(() => actions.decideMission(m.id, false))}>
            Refuser
          </button>
        </div>
      )}
      {isMaxime && m.state === "en_attente_maxime" && noRepo && <p className="note">{NO_REPO}</p>}
      {isMaxime && m.state === "echouee" && (
        <button
          type="button"
          className={`cbtn${busy ? " busy" : ""}`}
          disabled={locked}
          onClick={() => run(() => actions.retryMission(m.id))}
        >
          Relancer
        </button>
      )}
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

function ReportView({ report }: { report: Report }) {
  return (
    <div className="report">
      <p>{report.summary}</p>
      {report.failure && <p className="fail">Échec : {report.failure}</p>}
      {report.files.length > 0 && (
        <>
          <h5>Fichiers</h5>
          <ul>
            {report.files.map((f, i) => (
              <li key={i}>
                <code>{f}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {report.to_verify.length > 0 && (
        <>
          <h5>À vérifier</h5>
          <ul>
            {report.to_verify.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </>
      )}
      <p className="dur">Durée : {formatDuration(report.duration_s)}</p>
    </div>
  );
}
