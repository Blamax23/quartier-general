import "./setup";
import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionResult } from "@/app/actionResult";
import type { AgentId } from "@/data/agents";
import type { MissionMessageRow, MissionRow, ProjectRow } from "@/data/missions";
import { createMissionsStore, type MissionsClient } from "@/office/missions";
import type { OfficeMe } from "@/office/store";
import type { MissionActions } from "@/ui/commands";
import { AgentPanel } from "@/ui/AgentPanel";
import { Office, type OfficeDeps } from "@/ui/Office";
import { TopBar } from "@/ui/TopBar";
import { ADRIEN, MAXIME, deskStates, fakeRenderer, fakeSource, fakeWorld, mkStore } from "./helpers";

vi.mock("@/app/actions", () => ({
  renameAgent: vi.fn(async () => ({ ok: true })),
  saveMyLook: vi.fn(async () => ({ ok: true })),
  setToolConnected: vi.fn(async () => ({ ok: true })),
  createMission: vi.fn(async () => ({ ok: true })),
  decideMission: vi.fn(async () => ({ ok: true })),
  retryMission: vi.fn(async () => ({ ok: true })),
  kickMissions: vi.fn(async () => ({ ok: true })),
  replyMission: vi.fn(async () => ({ ok: true })),
  cancelMission: vi.fn(async () => ({ ok: true })),
  saveProject: vi.fn(async () => ({ ok: true })),
  setProjectHidden: vi.fn(async () => ({ ok: true })),
  signOut: vi.fn(async () => undefined),
}));

const PROJECTS: ProjectRow[] = [
  { id: "adrille-rallye", name: "Adrille Rallye", repo: "Blamax23/ARWebsite", default_branch: "main", hidden: false },
  { id: "site-studio", name: "Site du studio", repo: null, default_branch: "main", hidden: false },
];

let seq = 0;
function mission(p: Partial<MissionRow> = {}): MissionRow {
  seq++;
  return {
    id: `m${seq}`,
    created_at: `2026-11-14T10:${String(seq).padStart(2, "0")}:00Z`,
    created_by: null,
    author_agent: "adrien",
    project_id: "adrille-rallye",
    what: "Ajouter un classement en direct sur la page du rallye",
    urgent: false,
    order_only: false,
    questions_count: 0,
    state: "en_attente_maxime",
    size: "petite",
    lead: "lea",
    triage_reason: "Une page et un composant",
    cahier: "1. Créer le composant\n2. Le brancher",
    decided_by: null,
    decided_at: null,
    started_at: null,
    finished_at: null,
    pr_number: null,
    pr_url: null,
    preview_url: null,
    report: null,
    report_short: null,
    last_activity_at: `2026-11-14T10:${String(seq).padStart(2, "0")}:00Z`,
    ...p,
  };
}

function fakeActions() {
  const ok = async (): Promise<ActionResult> => ({ ok: true });
  return {
    createMission: vi.fn<MissionActions["createMission"]>(ok),
    decideMission: vi.fn<MissionActions["decideMission"]>(ok),
    retryMission: vi.fn<MissionActions["retryMission"]>(ok),
    kickMissions: vi.fn<MissionActions["kickMissions"]>(ok),
    replyMission: vi.fn<MissionActions["replyMission"]>(ok),
    cancelMission: vi.fn<MissionActions["cancelMission"]>(ok),
    saveProject: vi.fn<MissionActions["saveProject"]>(ok),
    setProjectHidden: vi.fn<MissionActions["setProjectHidden"]>(ok),
  };
}

function renderBar(me: OfficeMe, rows: MissionRow[] = [], projects: ProjectRow[] = PROJECTS) {
  const store = mkStore(me);
  const missions = createMissionsStore({
    me,
    getName: (id) => store.getName(id),
    playChain: vi.fn(),
    pushEvent: vi.fn(),
  });
  missions.load(rows);
  const actions = fakeActions();
  const navigate = vi.fn();
  const onMissionsOpen = vi.fn();
  const view = render(
    <TopBar
      store={store}
      agents={() => deskStates()}
      onOpenAgent={vi.fn()}
      onPulseRoom={vi.fn()}
      signOutAction={vi.fn()}
      missions={missions}
      projects={projects}
      missionActions={actions}
      navigate={navigate}
      onMissionsOpen={onMissionsOpen}
    />,
  );
  return { ...view, store, missions, actions, navigate, onMissionsOpen };
}

/** Fiche d'un agent avec la zone « Écrire à … » branchée (brouillon gardé par le harnais). */
function renderPanel(
  me: OfficeMe,
  id: AgentId = me.agentId as AgentId,
  projects: ProjectRow[] = PROJECTS,
  rows: MissionRow[] = [],
  messages: MissionMessageRow[] = [],
) {
  const store = mkStore(me);
  const missions = createMissionsStore({ me, getName: (a) => store.getName(a), playChain: vi.fn(), pushEvent: vi.fn() });
  missions.load(rows);
  missions.applyMessages(messages);
  const actions = fakeActions();
  const navigate = vi.fn();
  const onDone = vi.fn();
  function Harness() {
    const [draft, setDraft] = useState("");
    return (
      <AgentPanel
        id={id}
        store={store}
        agents={() => deskStates()}
        onClose={vi.fn()}
        onOpenAgent={vi.fn()}
        onOpenTool={vi.fn()}
        onRename={vi.fn(async () => null)}
        onEditLook={vi.fn()}
        mission={{
          projects,
          missions,
          createMission: actions.createMission,
          replyMission: actions.replyMission,
          cancelMission: actions.cancelMission,
          navigate,
          draft,
          onDraftChange: setDraft,
          onDone,
        }}
      />
    );
  }
  const view = render(<Harness />);
  return { ...view, store, missions, actions, navigate, onDone };
}

function openMission(what: RegExp | string = /classement en direct/) {
  fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
  const panel = screen.getByRole("region", { name: "Missions" });
  fireEvent.click(within(panel).getByRole("button", { name: what }));
  return screen.getByRole("region", { name: "Missions" });
}

describe("Missions UI", () => {
  beforeEach(() => vi.clearAllMocks());

  it("own panel: « Écrire à Maxime »; Envoyer disabled under 3 characters; sends urgent + ordre only", async () => {
    const { actions, onDone } = renderPanel(MAXIME);
    const form = screen.getByRole("form", { name: "Écrire à Maxime" });
    const send = within(form).getByRole("button", { name: "Envoyer" });
    expect(send).toBeDisabled();
    const what = within(form).getByLabelText("Directive");
    fireEvent.change(what, { target: { value: "ab" } });
    expect(send).toBeDisabled();
    fireEvent.change(what, { target: { value: "  ab  " } });
    expect(send).toBeDisabled();
    fireEvent.change(what, { target: { value: "abc" } });
    expect(send).toBeEnabled();
    expect(within(form).queryByText(/sans développement ni PR/)).toBeNull();
    fireEvent.click(within(form).getByLabelText("Urgent"));
    fireEvent.click(within(form).getByLabelText("Ordre only"));
    expect(within(form).getByText(/sans développement ni PR/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(send);
    });
    expect(actions.createMission).toHaveBeenCalledWith("adrille-rallye", "abc", true, true);
    expect(onDone).toHaveBeenCalledWith("ordre", undefined);
    // envoyé : brouillon et coches remis à zéro
    expect(what).toHaveValue("");
    expect(within(form).getByLabelText("Urgent")).not.toBeChecked();
    expect(within(form).getByLabelText("Ordre only")).not.toBeChecked();
  });

  it("shows the thread: my messages, the agent's short replies, the project of each request", () => {
    const m = mission({ id: "t1", author_agent: "maxime", state: "acceptee", project_id: "site-studio" });
    const msg = (id: number, sender: "humain" | "agent", text: string): MissionMessageRow => ({
      id, mission_id: "t1", at: "2026-12-02T10:00:00Z", sender, agent_id: "maxime", text,
    });
    renderPanel(MAXIME, "maxime", PROJECTS, [m], [msg(2, "agent", "Visuel seul ou page codée ?"), msg(1, "humain", "Une maquette"), msg(3, "humain", "Page codée")]);
    const log = screen.getByRole("log", { name: "Messages avec Maxime" });
    const items = within(log).getAllByRole("listitem");
    expect(items.map((li) => li.className)).toEqual(["me", "agent", "me"]);
    expect(items[0]).toHaveTextContent("Site du studio");
    expect(items[0]).toHaveTextContent("Une maquette");
    expect(items[1]).toHaveTextContent("Maxime · Visuel seul ou page codée ?");
    expect(screen.queryByText(/Maxime écrit…/)).toBeNull();
  });

  it("only shows the thread of the panel's CEO", () => {
    const msg = (id: number, agent: string): MissionMessageRow => ({
      id, mission_id: `m-${agent}`, at: "2026-12-02T10:00:00Z", sender: "humain", agent_id: agent, text: `de ${agent}`,
    });
    renderPanel(MAXIME, "maxime", PROJECTS, [], [msg(1, "maxime"), msg(2, "adrien")]);
    expect(screen.getByText("de maxime")).toBeInTheDocument();
    expect(screen.queryByText("de adrien")).toBeNull();
  });

  it("while the agent triages, « Maxime écrit… » is shown", () => {
    renderPanel(MAXIME, "maxime", PROJECTS, [mission({ author_agent: "maxime", state: "demandee" })]);
    expect(screen.getByText("Maxime écrit…")).toBeInTheDocument();
  });

  it("a pending question turns the field into a reply (no project), and the request can be cancelled", async () => {
    const q = mission({ id: "q1", author_agent: "adrien", state: "question" });
    const { actions, onDone } = renderPanel(ADRIEN, "adrien", PROJECTS, [q]);
    const form = screen.getByRole("form", { name: "Écrire à Adrien" });
    expect(within(form).queryByLabelText("Projet")).toBeNull();
    expect(within(form).queryByLabelText("Ordre only")).toBeNull();
    const send = within(form).getByRole("button", { name: "Répondre" });
    expect(send).toBeDisabled();
    fireEvent.change(within(form).getByLabelText("Ta réponse"), { target: { value: "Page codée" } });
    await act(async () => {
      fireEvent.click(send);
    });
    expect(actions.replyMission).toHaveBeenCalledWith("q1", "Page codée");
    expect(onDone).toHaveBeenCalledWith("reponse", undefined);
    expect(within(form).getByLabelText("Ta réponse")).toHaveValue("");
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Annuler la demande" }));
    });
    expect(actions.cancelMission).toHaveBeenCalledWith("q1");
  });

  it("each account writes only on its own panel", () => {
    renderPanel(ADRIEN);
    expect(screen.getByRole("form", { name: "Écrire à Adrien" })).toBeInTheDocument();
    cleanupRender();
    for (const [me, id] of [[ADRIEN, "maxime"], [MAXIME, "adrien"], [MAXIME, "lea"], [ADRIEN, "nina"]] as const) {
      renderPanel(me, id);
      expect(screen.getByRole("complementary", { name: "Fiche agent" })).toBeInTheDocument();
      expect(screen.queryByRole("form", { name: /^Écrire à/ })).toBeNull();
      cleanupRender();
    }
  });

  it("the top bar no longer has a « Demander » button", () => {
    renderBar(MAXIME);
    expect(screen.queryByRole("button", { name: /Demander/ })).toBeNull();
  });

  it("Envoyer is disabled while sending and shows the server error", async () => {
    const { actions, navigate } = renderPanel(ADRIEN);
    let resolve!: (r: ActionResult) => void;
    actions.createMission.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const form = screen.getByRole("form", { name: "Écrire à Adrien" });
    fireEvent.change(within(form).getByLabelText("Directive"), { target: { value: "Une galerie photo" } });
    fireEvent.change(within(form).getByLabelText("Projet"), { target: { value: "site-studio" } });
    const send = within(form).getByRole("button", { name: "Envoyer" });
    fireEvent.click(send);
    expect(send).toBeDisabled();
    expect(actions.createMission).toHaveBeenCalledWith("site-studio", "Une galerie photo", false, false);
    await act(async () => resolve({ ok: false, error: "Session expirée.", status: 401 }));
    expect(within(form).getByRole("alert")).toHaveTextContent("Session expirée.");
    expect(navigate).toHaveBeenCalledWith("/login");
    expect(send).toBeEnabled();
    // refusée : le brouillon reste pour réessayer
    expect(within(form).getByLabelText("Directive")).toHaveValue("Une galerie photo");
  });

  it("« enregistrée mais pas démarrée »: clears the draft and reports the notice", async () => {
    const { actions, onDone } = renderPanel(ADRIEN);
    const notStarted = "La demande est enregistrée mais le robot n'a pas pu démarrer.";
    actions.createMission.mockResolvedValueOnce({ ok: false, error: notStarted });
    fireEvent.change(screen.getByLabelText("Directive"), { target: { value: "Un mode sombre" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    });
    expect(onDone).toHaveBeenCalledWith("directive", notStarted);
    expect(screen.getByLabelText("Directive")).toHaveValue("");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(actions.createMission).toHaveBeenCalledTimes(1);
  });

  it("site-studio is labelled « pas encore de dépôt »", () => {
    renderPanel(MAXIME);
    const select = screen.getByLabelText("Projet");
    const options = within(select).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Adrille Rallye", "Site du studio (pas encore de dépôt)"]);
  });

  it("an ordre-only mission is tagged in the list and in its card", () => {
    renderBar(MAXIME, [mission({ state: "terminee", order_only: true, what: "Ordre de test" })]);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    const panel = screen.getByRole("region", { name: "Missions" });
    const item = within(panel).getByRole("button", { name: /Ordre de test/ });
    expect(item).toHaveTextContent("ordre only");
    fireEvent.click(item);
    expect(within(screen.getByRole("region", { name: "Missions" })).getByText(/ordre only/)).toBeInTheDocument();
  });

  it("a hidden project is not offered in the form", () => {
    renderPanel(MAXIME, "maxime", [PROJECTS[0], { ...PROJECTS[1], hidden: true }]);
    const options = within(screen.getByLabelText("Projet")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Adrille Rallye"]);
  });

  it("« Gérer les projets » is offered to Maxime only", () => {
    renderBar(ADRIEN);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    expect(screen.queryByRole("button", { name: "Gérer les projets" })).toBeNull();
    cleanupRender();
    renderBar(MAXIME);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    fireEvent.click(screen.getByRole("button", { name: "Gérer les projets" }));
    const list = screen.getByRole("region", { name: "Projets" });
    expect(within(list).getByText("Blamax23/ARWebsite · main")).toBeInTheDocument();
    expect(within(list).getByText("pas encore de dépôt")).toBeInTheDocument();
  });

  it("adds a project, reminds to install the app, and re-reads the projects", async () => {
    const { actions, onMissionsOpen } = renderBar(MAXIME);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    onMissionsOpen.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Gérer les projets" }));
    fireEvent.click(screen.getByRole("button", { name: "✚ Ajouter un projet" }));
    const form = screen.getByRole("form", { name: "Ajouter un projet" });
    expect(within(form).getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    fireEvent.change(within(form).getByLabelText("Nom"), { target: { value: "Lincea" } });
    expect(within(form).queryByText(/application QG/)).toBeNull();
    expect(within(form).getByText(/pas encore de dépôt/)).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText("Dépôt GitHub"), { target: { value: "Blamax23/Lincea" } });
    expect(within(form).getByText(/Installe l’application QG/)).toBeInTheDocument();
    expect(within(form).getByLabelText("Branche par défaut")).toHaveValue("main");
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Enregistrer" }));
    });
    expect(actions.saveProject).toHaveBeenCalledWith(null, "Lincea", "Blamax23/Lincea", "main");
    expect(onMissionsOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("region", { name: "Projets" })).toBeInTheDocument();
  });

  it("edits a project; a refused save keeps the form open with the error", async () => {
    const { actions } = renderBar(MAXIME);
    actions.saveProject.mockResolvedValueOnce({ ok: false, error: "Ce dépôt est déjà relié à un autre projet." });
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    fireEvent.click(screen.getByRole("button", { name: "Gérer les projets" }));
    fireEvent.click(screen.getByRole("button", { name: "Modifier Site du studio" }));
    const form = screen.getByRole("form", { name: "Modifier Site du studio" });
    expect(within(form).getByLabelText("Nom")).toHaveValue("Site du studio");
    fireEvent.change(within(form).getByLabelText("Dépôt GitHub"), { target: { value: "Blamax23/ARWebsite" } });
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Enregistrer" }));
    });
    expect(actions.saveProject).toHaveBeenCalledWith("site-studio", "Site du studio", "Blamax23/ARWebsite", "main");
    expect(within(form).getByRole("alert")).toHaveTextContent("déjà relié");
  });

  it("hides then shows a project again", async () => {
    const { actions } = renderBar(MAXIME, [], [PROJECTS[0], { ...PROJECTS[1], hidden: true }]);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    fireEvent.click(screen.getByRole("button", { name: "Gérer les projets" }));
    const list = screen.getByRole("region", { name: "Projets" });
    expect(within(list).getByText(/· masqué/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(list).getByRole("button", { name: "Masquer Adrille Rallye" }));
    });
    expect(actions.setProjectHidden).toHaveBeenCalledWith("adrille-rallye", true);
    await act(async () => {
      fireEvent.click(within(list).getByRole("button", { name: "Réafficher Site du studio" }));
    });
    expect(actions.setProjectHidden).toHaveBeenLastCalledWith("site-studio", false);
  });

  it("the list shows state, project and excerpt", () => {
    renderBar(MAXIME, [mission({ state: "en_cours", project_id: "site-studio", what: "x".repeat(120) })]);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    const panel = screen.getByRole("region", { name: "Missions" });
    const item = within(panel).getByRole("button", { name: /En cours/ });
    expect(item).toHaveTextContent("Site du studio");
    expect(item).toHaveTextContent(`${"x".repeat(60)}…`);
    expect(item).not.toHaveTextContent("x".repeat(61));
  });

  it("Maxime sees Go/Refuser on en_attente_maxime; Adrien does not", async () => {
    const row = mission();
    const { actions } = renderBar(MAXIME, [row]);
    let panel = openMission();
    expect(within(panel).getByText("Attend Maxime")).toBeInTheDocument();
    expect(within(panel).getByText(/Petite fonctionnalité/)).toBeInTheDocument();
    expect(within(panel).getByText(/Une page et un composant/)).toBeInTheDocument();
    expect(within(panel).getByText(/Créer le composant/)).toBeInTheDocument();
    expect(within(panel).getByText("Adrien")).toBeInTheDocument();
    const go = within(panel).getByRole("button", { name: "Go" });
    expect(go).toBeEnabled();
    await act(async () => {
      fireEvent.click(go);
    });
    expect(actions.decideMission).toHaveBeenCalledWith(row.id, true);
    // décision prise : plus de second clic en attendant l'écho temps réel
    expect(go).toBeDisabled();
    expect(within(panel).getByRole("button", { name: "Refuser" })).toBeDisabled();
    cleanupRender();

    renderBar(ADRIEN, [mission()]);
    panel = openMission();
    expect(within(panel).queryByRole("button", { name: "Go" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Refuser" })).toBeNull();
  });

  it("Go disabled with « Relie d’abord un dépôt à ce projet » when repo is null", () => {
    renderBar(MAXIME, [mission({ project_id: "site-studio" })]);
    const panel = openMission();
    expect(within(panel).getByRole("button", { name: "Go" })).toBeDisabled();
    expect(within(panel).getByText("Relie d’abord un dépôt à ce projet")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Refuser" })).toBeEnabled();
  });

  it("Relancer only on echouee, only for Maxime", async () => {
    const failed = mission({ state: "echouee", what: "Mission ratée", report: { summary: "Rien", files: [], to_verify: [], failure: "Tests rouges", duration_s: 90 } });
    const done = mission({ state: "terminee", what: "Mission finie" });
    const { actions } = renderBar(MAXIME, [failed, done]);
    let panel = openMission(/Mission ratée/);
    expect(within(panel).getByText(/Tests rouges/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(panel).getByRole("button", { name: "Relancer" }));
    });
    expect(actions.retryMission).toHaveBeenCalledWith(failed.id);
    fireEvent.click(within(panel).getByRole("button", { name: /Toutes les missions/ }));
    fireEvent.click(within(panel).getByRole("button", { name: /Mission finie/ }));
    expect(within(panel).queryByRole("button", { name: "Relancer" })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Go" })).toBeNull();
    cleanupRender();

    renderBar(ADRIEN, [mission({ state: "echouee", what: "Mission ratée" })]);
    panel = openMission(/Mission ratée/);
    expect(within(panel).queryByRole("button", { name: "Relancer" })).toBeNull();
  });

  it("badge shows pending count for Maxime only", () => {
    const rows = () => [mission(), mission(), mission({ state: "en_cours" })];
    const { container } = renderBar(MAXIME, rows());
    expect(container.querySelector(".hq-pill")).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "Missions, 2 en attente" })).toBeInTheDocument();
    cleanupRender();
    const adrien = renderBar(ADRIEN, rows());
    expect(adrien.container.querySelector(".hq-pill")).toBeNull();
    cleanupRender();
    const none = renderBar(MAXIME, [mission({ state: "terminee" })]);
    expect(none.container.querySelector(".hq-pill")).toBeNull();
  });

  it("Adrien sees report_short first, the detail under « Voir le compte rendu complet »", () => {
    renderBar(ADRIEN, [
      mission({
        state: "terminee",
        report_short: "Le classement est en ligne.",
        report: { summary: "Composant ajouté", files: ["src/Classement.tsx"], to_verify: ["Le tri par temps"], duration_s: 125 },
        pr_number: 12,
        pr_url: "https://github.com/Blamax23/ARWebsite/pull/12",
        preview_url: "https://preview.example.com",
      }),
    ]);
    const panel = openMission();
    expect(within(panel).getByText("Le classement est en ligne.")).toBeInTheDocument();
    const details = within(panel).getByText("Voir le compte rendu complet").closest("details")!;
    expect(details).not.toBeNull();
    expect(within(details).getByText("Composant ajouté")).toBeInTheDocument();
    expect(within(details).getByText("src/Classement.tsx")).toBeInTheDocument();
    expect(within(details).getByText("Le tri par temps")).toBeInTheDocument();
    expect(within(details).getByText(/2 min 05 s/)).toBeInTheDocument();
    const pr = within(panel).getByRole("link", { name: /#12/ });
    expect(pr).toHaveAttribute("href", "https://github.com/Blamax23/ARWebsite/pull/12");
    expect(pr).toHaveAttribute("target", "_blank");
    expect(pr).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(panel).getByRole("link", { name: /Aperçu/ })).toHaveAttribute("href", "https://preview.example.com");
  });

  it("links are only rendered when they start with https://", () => {
    renderBar(MAXIME, [mission({ state: "terminee", pr_number: 3, pr_url: "javascript:alert(1)", preview_url: "http://x.test" })]);
    const panel = openMission();
    expect(within(panel).queryAllByRole("link")).toHaveLength(0);
  });

  it("no « Toi » anywhere in the rendered panel", () => {
    const full = () =>
      mission({
        state: "echouee",
        report_short: "Ça n’a pas marché.",
        report: { summary: "Résumé", files: ["a.ts"], to_verify: ["b"], failure: "Échec", duration_s: 30 },
        pr_url: "https://github.com/x/y/pull/1",
        pr_number: 1,
      });
    for (const me of [MAXIME, ADRIEN]) {
      renderBar(me, [full()]);
      openMission();
      expect(document.body.textContent).not.toMatch(/\bToi\b/i);
      cleanupRender();
    }
  });

  it("action buttons stay disabled after success until the state changes", async () => {
    const row = mission({ state: "echouee", what: "Mission ratée" });
    const { actions, missions } = renderBar(MAXIME, [row]);
    const panel = openMission(/Mission ratée/);
    const retry = within(panel).getByRole("button", { name: "Relancer" });
    await act(async () => {
      fireEvent.click(retry);
    });
    expect(actions.retryMission).toHaveBeenCalledTimes(1);
    expect(retry).toBeDisabled();
    // la relance repart puis échoue à nouveau : le bouton revient
    act(() => missions.applyMission({ ...row, state: "en_cours", last_activity_at: "2026-11-14T12:00:00Z" }));
    expect(within(panel).queryByRole("button", { name: "Relancer" })).toBeNull();
    act(() => missions.applyMission({ ...row, state: "echouee", last_activity_at: "2026-11-14T12:05:00Z" }));
    expect(within(panel).getByRole("button", { name: "Relancer" })).toBeEnabled();
  });

  it("a state round-trip during the call leaves the buttons unlocked", async () => {
    const row = mission({ state: "echouee", what: "Mission ratée" });
    const { actions, missions } = renderBar(MAXIME, [row]);
    let resolve!: (r: ActionResult) => void;
    actions.retryMission.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const panel = openMission(/Mission ratée/);
    fireEvent.click(within(panel).getByRole("button", { name: "Relancer" }));
    // l'écho temps réel arrive avant la réponse de l'action : échouée → en cours → échouée
    act(() => missions.applyMission({ ...row, state: "en_cours", last_activity_at: "2026-11-14T12:00:00Z" }));
    act(() => missions.applyMission({ ...row, state: "echouee", last_activity_at: "2026-11-14T12:05:00Z" }));
    await act(async () => resolve({ ok: true }));
    expect(within(panel).getByRole("button", { name: "Relancer" })).toBeEnabled();
  });

  it("a refused decision keeps the buttons enabled", async () => {
    const { actions } = renderBar(MAXIME, [mission()]);
    actions.decideMission.mockResolvedValueOnce({ ok: false, error: "Refusé par le serveur." });
    const panel = openMission();
    await act(async () => {
      fireEvent.click(within(panel).getByRole("button", { name: "Go" }));
    });
    expect(within(panel).getByRole("alert")).toHaveTextContent("Refusé par le serveur.");
    expect(within(panel).getByRole("button", { name: "Go" })).toBeEnabled();
    await act(async () => {
      fireEvent.click(within(panel).getByRole("button", { name: "Refuser" }));
    });
    expect(actions.decideMission).toHaveBeenLastCalledWith(expect.any(String), false);
    expect(within(panel).getByRole("button", { name: "Go" })).toBeDisabled();
    expect(within(panel).getByRole("button", { name: "Refuser" })).toBeDisabled();
  });
});

/* ---------- Office : chargement, temps réel, relance de la file ---------- */

type ReadResult = { data: unknown[] | null; error: unknown };

function fakeMissionsClient(rows: MissionRow[], deferProjects = false) {
  const channel = { on: vi.fn(() => channel), subscribe: vi.fn() };
  const db = { projects: PROJECTS };
  const limits: Record<string, number[]> = {};
  /** Lectures de projets en attente (deferProjects) : à résoudre à la main, dans l'ordre voulu. */
  const pendingProjects: ((data: ProjectRow[]) => void)[] = [];
  const from = vi.fn((table: string) => ({
    select: () => ({
      order: () => ({
        limit: (n: number): Promise<ReadResult> => {
          (limits[table] ??= []).push(n);
          if (table === "projects" && deferProjects) {
            return new Promise((r) => pendingProjects.push((data) => r({ data, error: null })));
          }
          return Promise.resolve({ data: table === "projects" ? db.projects : table === "missions" ? rows : [], error: null });
        },
      }),
    }),
  }));
  const client = { channel: vi.fn(() => channel), removeChannel: vi.fn(), from } as unknown as MissionsClient;
  return { client, from, channel, db, limits, pendingProjects };
}

const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

/** Ouvre sa propre fiche depuis le menu Équipe. */
function openOwnPanel(name: string) {
  fireEvent.click(screen.getByRole("button", { name: /Équipe/ }));
  fireEvent.click(within(screen.getByRole("menu", { name: "Équipe" })).getByRole("menuitem", { name: new RegExp(name) }));
  return screen.getByRole("form", { name: `Écrire à ${name}` });
}

function mountOffice(me: OfficeMe, rows: MissionRow[], strict = false, deferProjects = false) {
  const src = fakeSource();
  const actions = fakeActions();
  const mc = fakeMissionsClient(rows, deferProjects);
  const deps: Partial<OfficeDeps> = {
    createRenderer: vi.fn(() => fakeRenderer()),
    buildWorld: vi.fn(() => fakeWorld()),
    createSource: vi.fn(() => src),
    realtimeClient: () => null,
    missionsClient: () => mc.client,
    missionActions: actions,
    logoImages: () => () => null,
    navigate: vi.fn(),
    actions: {
      renameAgent: vi.fn(async () => ({ ok: true as const })),
      saveMyLook: vi.fn(async () => ({ ok: true as const })),
      setToolConnected: vi.fn(async () => ({ ok: true as const })),
      signOut: vi.fn(async () => undefined),
    },
  };
  const office = <Office init={{ me, overrides: [], tools: [] }} deps={deps} />;
  render(strict ? <StrictMode>{office}</StrictMode> : office);
  return { deps, actions, mc, src };
}

describe("Office missions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads projects and the last 50 missions, subscribes, and kicks the queue once (strict mode)", async () => {
    const { deps, actions, mc } = mountOffice(MAXIME, [mission(), mission({ state: "en_cours" })], true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(actions.kickMissions).toHaveBeenCalledTimes(1);
    expect(mc.from).toHaveBeenCalledWith("projects");
    expect(mc.from).toHaveBeenCalledWith("missions");
    expect(mc.client.channel).toHaveBeenCalledWith("qg-missions");
    const opts = (deps.createSource as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(opts.fakeFeatureRequests).toBe(false);
    const btn = screen.getByRole("button", { name: /^Missions/ });
    expect(btn.querySelector(".hq-pill")).toHaveTextContent("1");
    openOwnPanel("Maxime");
    expect(within(screen.getByLabelText("Projet")).getAllByRole("option")).toHaveLength(2);
  });

  it("a draft survives closing the panel; sending confirms in the feed (ordre only too)", async () => {
    const { actions } = mountOffice(ADRIEN, []);
    await flush();
    let form = openOwnPanel("Adrien");
    fireEvent.change(within(form).getByLabelText("Directive"), { target: { value: "Un mode sombre" } });
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("form", { name: "Écrire à Adrien" })).toBeNull();
    form = openOwnPanel("Adrien");
    expect(within(form).getByLabelText("Directive")).toHaveValue("Un mode sombre");
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Envoyer" }));
    });
    expect(actions.createMission).toHaveBeenLastCalledWith("adrille-rallye", "Un mode sombre", false, false);
    expect(document.body.textContent).toContain("📨 Directive envoyée");
    fireEvent.change(within(form).getByLabelText("Directive"), { target: { value: "Un ordre test" } });
    fireEvent.click(within(form).getByLabelText("Ordre only"));
    await act(async () => {
      fireEvent.click(within(form).getByRole("button", { name: "Envoyer" }));
    });
    expect(actions.createMission).toHaveBeenLastCalledWith("adrille-rallye", "Un ordre test", false, true);
    expect(document.body.textContent).toContain("📨 Ordre envoyé (ordre only)");
  });

  it("reads projects without the missions cap and re-reads them when Missions opens", async () => {
    const { mc } = mountOffice(MAXIME, [mission({ project_id: "site-studio" })]);
    await flush();
    expect(mc.limits.missions).toEqual([50]);
    expect(mc.limits.projects[0]).toBeGreaterThan(50);
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    await flush();
    let panel = screen.getByRole("region", { name: "Missions" });
    fireEvent.click(within(panel).getByRole("button", { name: /classement en direct/ }));
    expect(within(panel).getByRole("button", { name: "Go" })).toBeDisabled();
    // un dépôt est relié entre-temps : la prochaine ouverture relit les projets
    mc.db.projects = PROJECTS.map((p) => (p.id === "site-studio" ? { ...p, repo: "Blamax23/Studio" } : p));
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    await flush();
    expect(mc.limits.projects).toHaveLength(3);
    panel = screen.getByRole("region", { name: "Missions" });
    fireEvent.click(within(panel).getByRole("button", { name: /classement en direct/ }));
    expect(within(panel).getByRole("button", { name: "Go" })).toBeEnabled();
  });

  it("an older projects read finishing last does not overwrite a newer one", async () => {
    const { mc } = mountOffice(MAXIME, [mission({ project_id: "site-studio" })], false, true);
    await flush();
    const linked = PROJECTS.map((p) => (p.id === "site-studio" ? { ...p, repo: "Blamax23/Studio" } : p));
    await act(async () => mc.pendingProjects[0](PROJECTS));
    // Missions puis sa fiche juste après : deux lectures se chevauchent
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    openOwnPanel("Maxime");
    expect(mc.pendingProjects).toHaveLength(3);
    // la plus récente répond d'abord (dépôt relié), l'ancienne ensuite (sans dépôt)
    await act(async () => mc.pendingProjects[2](linked));
    await act(async () => mc.pendingProjects[1](PROJECTS));
    const options = within(screen.getByLabelText("Projet")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("Site du studio");
    fireEvent.click(screen.getByRole("button", { name: /^Missions/ }));
    const panel = screen.getByRole("region", { name: "Missions" });
    fireEvent.click(within(panel).getByRole("button", { name: /classement en direct/ }));
    expect(within(panel).getByRole("button", { name: "Go" })).toBeEnabled();
  });
});

/** Un second rendu dans le même test : on démonte le premier. */
function cleanupRender() {
  cleanup();
}
