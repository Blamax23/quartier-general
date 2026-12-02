"use client";

import { useId, useState } from "react";
import { handleActionResult, type ActionResult } from "@/app/actionResult";
import type { ProjectRow } from "@/data/missions";
import type { MissionActions } from "./commands";

const NETWORK_ERROR = "Enregistrement impossible, réessaie dans un instant.";
export const APP_REMINDER = "Installe l’application QG sur ce dépôt (GitHub → Settings → Applications → QG → Configure).";

export interface ProjectsAdminProps {
  projects: readonly ProjectRow[];
  actions: Pick<MissionActions, "saveProject" | "setProjectHidden">;
  navigate(href: string): void;
  /** Relit les projets après une modification. */
  onChanged(): void;
  onBack(): void;
}

/** Gérer les projets (compte de Maxime) : ajouter, modifier, masquer, réafficher. */
export function ProjectsAdmin({ projects, actions, navigate, onChanged, onBack }: ProjectsAdminProps) {
  /** Projet en cours d'édition : son id, « new » pour un ajout, null pour la liste. */
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, call: () => Promise<ActionResult>): Promise<boolean> {
    setBusy(key);
    setError(null);
    let err: string | null;
    try {
      err = handleActionResult(await call(), navigate);
    } catch {
      err = NETWORK_ERROR;
    }
    setBusy(null);
    if (err) {
      setError(err);
      return false;
    }
    onChanged();
    return true;
  }

  const current = editing && editing !== "new" ? projects.find((p) => p.id === editing) : undefined;
  if (editing) {
    return (
      <ProjectForm
        key={editing}
        project={current}
        busy={busy === "save"}
        error={error}
        onCancel={() => (setEditing(null), setError(null))}
        onSubmit={async (name, repo, branch) => {
          if (await run("save", () => actions.saveProject(current?.id ?? null, name, repo, branch))) setEditing(null);
        }}
      />
    );
  }

  const sorted = [...projects].sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.name.localeCompare(b.name, "fr"));
  return (
    <section className="mc projects" aria-label="Projets">
      <button type="button" className="back" onClick={onBack}>
        ← Toutes les missions
      </button>
      <h5>Projets</h5>
      <ul className="logs">
        {sorted.map((p) => (
          <li key={p.id} className={p.hidden ? "hid" : undefined}>
            <div className="pj">
              <b>{p.name}</b>
              <small>
                {p.repo ? `${p.repo} · ${p.default_branch}` : "pas encore de dépôt"}
                {p.hidden && " · masqué"}
              </small>
            </div>
            <div className="pa">
              <button type="button" className="cbtn ghost" aria-label={`Modifier ${p.name}`} onClick={() => (setEditing(p.id), setError(null))}>
                Modifier
              </button>
              <button
                type="button"
                className={`cbtn ghost${busy === p.id ? " busy" : ""}`}
                aria-label={`${p.hidden ? "Réafficher" : "Masquer"} ${p.name}`}
                disabled={busy !== null}
                onClick={() => run(p.id, () => actions.setProjectHidden(p.id, !p.hidden))}
              >
                {p.hidden ? "Réafficher" : "Masquer"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="cbtn" onClick={() => (setEditing("new"), setError(null))}>
        ✚ Ajouter un projet
      </button>
      <p className="note">Un projet masqué ne reçoit plus de demandes ; ses missions restent lisibles.</p>
    </section>
  );
}

function ProjectForm({
  project,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  project: ProjectRow | undefined;
  busy: boolean;
  error: string | null;
  onCancel(): void;
  onSubmit(name: string, repo: string, branch: string): void;
}) {
  const ids = useId();
  const [name, setName] = useState(project?.name ?? "");
  const [repo, setRepo] = useState(project?.repo ?? "");
  const [branch, setBranch] = useState(project?.default_branch ?? "main");
  const title = project ? `Modifier ${project.name}` : "Ajouter un projet";
  const valid = name.trim().length >= 1 && name.trim().length <= 60;

  return (
    <form
      className="mc hq-write project-form"
      aria-label={title}
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) onSubmit(name, repo, branch);
      }}
    >
      <button type="button" className="back" onClick={onCancel}>
        ← Projets
      </button>
      <h5>{title}</h5>
      <label htmlFor={`${ids}-name`}>Nom</label>
      <input id={`${ids}-name`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <label htmlFor={`${ids}-repo`}>Dépôt GitHub</label>
      <input
        id={`${ids}-repo`}
        value={repo}
        maxLength={140}
        placeholder="Blamax23/nom-du-depot"
        onChange={(e) => setRepo(e.target.value)}
      />
      <label htmlFor={`${ids}-branch`}>Branche par défaut</label>
      <input id={`${ids}-branch`} value={branch} maxLength={100} onChange={(e) => setBranch(e.target.value)} />
      <p className="note">{repo.trim() !== "" ? APP_REMINDER : "Vide : pas encore de dépôt (on ne pourra pas lancer de développement)."}</p>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`cbtn${busy ? " busy" : ""}`} disabled={!valid || busy}>
        Enregistrer
      </button>
    </form>
  );
}
