import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  adminClient,
  clientOptions as opts,
  createTestUser,
  deleteLeftoverTestUsers,
  localEnv,
  prepareSlate,
  type TestUser,
} from "../support/testUsers";

// Missions : RPC des comptes connectés (Maxime, Adrien) et du runner (anon + jeton de mission).
// Utilisateurs jetables `qg-test-*` ; toutes les missions de ce fichier ont un texte préfixé par TAG
// et sont supprimées (avec secrets et événements, en cascade) avant chaque test et à la fin.
const env = localEnv();
const admin = adminClient(env);
const anon = createClient(env.API_URL, env.ANON_KEY, opts);

const TAG = "[qg-test]";
const REPO_PROJECT = "adrille-rallye";
const NO_REPO_PROJECT = "site-studio";

const users = {
  maxime: { agentId: "maxime", firstName: "Maxime", wing: "dev" },
  adrien: { agentId: "adrien", firstName: "Adrien", wing: "video" },
} as { maxime: TestUser; adrien: TestUser };
type Who = keyof typeof users;
const clients = {} as Record<Who, SupabaseClient>;

type Claim = { id: string; token: string };

async function clearTestMissions() {
  const { error } = await admin.from("missions").delete().like("what", `${TAG}%`);
  expect(error).toBeNull();
  // projets créés par les tests (nom préfixé), et projets préremplis remis visibles
  const projects = await admin.from("projects").delete().like("name", `${TAG}%`);
  expect(projects.error).toBeNull();
  const shown = await admin.from("projects").update({ hidden: false }).in("id", [REPO_PROJECT, NO_REPO_PROJECT]);
  expect(shown.error).toBeNull();
}

async function create(
  who: Who,
  what: string,
  opt: { project?: string; urgent?: boolean; orderOnly?: boolean } = {},
): Promise<Claim> {
  const { data, error } = await clients[who].rpc("mission_create", {
    p_project: opt.project ?? REPO_PROJECT,
    p_what: `${TAG} ${what}`,
    p_urgent: opt.urgent ?? false,
    p_order_only: opt.orderOnly ?? false,
  });
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
  return data![0] as Claim;
}

async function triage(m: Claim, size: string, lead = "lea") {
  return anon.rpc("mission_triage", {
    p_id: m.id,
    p_token: m.token,
    p_size: size,
    p_lead: lead,
    p_reason: "Une phrase de raison.",
    p_cahier: "Cahier des charges court.",
  });
}

async function finish(m: Claim, ok: boolean) {
  return anon.rpc("mission_finish", {
    p_id: m.id,
    p_token: m.token,
    p_ok: ok,
    p_report: { summary: "Fait.", files: ["a.ts"], to_verify: [], duration_s: 12 },
    p_short: ok ? "Terminée : PR ouverte." : "Échec.",
    p_pr_number: ok ? 12 : null,
    p_pr_url: ok ? "https://github.com/Blamax23/ARWebsite/pull/12" : null,
    p_preview_url: null,
  });
}

async function row(id: string) {
  const { data, error } = await admin.from("missions").select("*").eq("id", id).single();
  expect(error).toBeNull();
  return data!;
}

/** Mission sur le projet à dépôt, triée petite et prise en file : renvoie le jeton tourné. */
async function running(who: Who, what: string): Promise<Claim> {
  const m = await create(who, what);
  const t = await triage(m, "petite");
  expect(t.error).toBeNull();
  expect(t.data).toHaveLength(1);
  return t.data![0] as Claim;
}

/** Requête SQL directe sur la base locale (schéma cron, non exposé par l'API). */
function localSql(sql: string): string {
  const projectId = readFileSync("supabase/config.toml", "utf8").match(/^project_id\s*=\s*"([^"]+)"/m)![1];
  return execFileSync("docker", ["exec", `supabase_db_${projectId}`, "psql", "-U", "postgres", "-tAc", sql], {
    encoding: "utf8",
  }).trim();
}

beforeAll(async () => {
  await prepareSlate(admin);
  await clearTestMissions();
  // La file du dépôt doit être libre : une mission locale non-test en cours fausserait les tests.
  const busy = await admin
    .from("missions")
    .select("id")
    .eq("project_id", REPO_PROJECT)
    .in("state", ["acceptee", "en_cours"]);
  expect(busy.error).toBeNull();
  expect(busy.data ?? [], "une mission locale non-test occupe la file d'Adrille Rallye").toHaveLength(0);
  for (const who of Object.keys(users) as Who[]) {
    const { agentId, firstName, wing } = users[who];
    const u = await createTestUser(admin, { agentId, firstName, wing });
    users[who] = u;
    const c = createClient(env.API_URL, env.ANON_KEY, opts);
    const s = await c.auth.signInWithPassword({ email: u.email, password: u.password });
    expect(s.error).toBeNull();
    clients[who] = c;
  }
});

beforeEach(clearTestMissions);

afterAll(async () => {
  await clearTestMissions();
  await deleteLeftoverTestUsers(admin);
});

describe("missions", () => {
  it("create returns id and token, state demandee, author is the caller agent", async () => {
    const m = await create("adrien", "Une page « mes vidéos »");
    expect(m.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(m.token).toMatch(/^[0-9a-f]{64}$/);
    const r = await row(m.id);
    expect(r.state).toBe("demandee");
    expect(r.author_agent).toBe("adrien");
    expect(r.created_by).toBe(users.adrien.id);
    expect(r.project_id).toBe(REPO_PROJECT);
    expect(r.urgent).toBe(false);
    expect(r.last_activity_at).not.toBeNull();
    // seul le haché sha256 est stocké
    const sec = await admin.from("mission_secrets").select("token_hash").eq("mission_id", m.id).single();
    expect(sec.error).toBeNull();
    expect(sec.data!.token_hash).toBe("\\x" + createHash("sha256").update(m.token).digest("hex"));
    // les deux comptes lisent la mission
    const seen = await clients.maxime.from("missions").select("id, what").eq("id", m.id);
    expect(seen.data).toHaveLength(1);
    // les comptes connectés lisent les projets
    const p = await clients.adrien.from("projects").select("id, repo").in("id", [REPO_PROJECT, NO_REPO_PROJECT]).order("id");
    expect(p.data).toEqual([
      { id: "adrille-rallye", repo: "Blamax23/ARWebsite" },
      { id: "site-studio", repo: null },
    ]);
  });

  it("rejects what shorter than 3 or longer than 2000 characters", async () => {
    const short = await clients.adrien.rpc("mission_create", { p_project: REPO_PROJECT, p_what: "ab", p_urgent: false, p_order_only: false });
    expect(short.error?.code).toBe("P0001");
    // 3 caractères après suppression des espaces
    const padded = await clients.adrien.rpc("mission_create", { p_project: REPO_PROJECT, p_what: "   ab   ", p_urgent: false, p_order_only: false });
    expect(padded.error?.code).toBe("P0001");
    const nul = await clients.adrien.rpc("mission_create", { p_project: REPO_PROJECT, p_what: null, p_urgent: false, p_order_only: false });
    expect(nul.error?.code).toBe("P0001");
    const long = await clients.adrien.rpc("mission_create", {
      p_project: REPO_PROJECT,
      p_what: `${TAG} ${"x".repeat(2000)}`,
      p_urgent: false,
      p_order_only: false,
    });
    expect(long.error?.code).toBe("P0001");
    const ok = await clients.adrien.rpc("mission_create", {
      p_project: REPO_PROJECT,
      p_what: `${TAG}${"x".repeat(2000 - TAG.length)}`,
      p_urgent: false,
      p_order_only: false,
    });
    expect(ok.error).toBeNull();
    const anonCreate = await anon.rpc("mission_create", { p_project: REPO_PROJECT, p_what: `${TAG} anon`, p_urgent: false, p_order_only: false });
    expect(anonCreate.error).not.toBeNull();
  });

  it("anon cannot select mission_secrets nor insert/update missions directly", async () => {
    const m = await create("adrien", "Secrets");
    for (const c of [anon, clients.adrien, clients.maxime]) {
      const sec = await c.from("mission_secrets").select("*");
      expect(sec.data ?? []).toHaveLength(0);
      const ins = await c.from("missions").insert({
        project_id: REPO_PROJECT,
        what: `${TAG} direct`,
        author_agent: "adrien",
        state: "acceptee",
      });
      expect(ins.error).not.toBeNull();
      const up = await c.from("missions").update({ state: "terminee" }).eq("id", m.id).select();
      expect(up.data ?? []).toHaveLength(0);
      const ev = await c.from("mission_events").insert({ mission_id: m.id, agent_id: "lea", text: "pirate" });
      expect(ev.error).not.toBeNull();
      const pr = await c.from("projects").update({ repo: "pirate/repo" }).eq("id", NO_REPO_PROJECT).select();
      expect(pr.data ?? []).toHaveLength(0);
    }
    expect((await anon.from("missions").select("*")).data ?? []).toHaveLength(0);
    expect((await row(m.id)).state).toBe("demandee");
    // fonctions internes non exposées
    for (const fn of ["_mission_claim", "mission_sweep"]) {
      const r = await clients.maxime.rpc(fn, fn === "_mission_claim" ? { p_repo: "Blamax23/ARWebsite" } : {});
      expect(r.error).not.toBeNull();
    }
  });

  it("runner RPC with wrong token fails with 42501", async () => {
    const m = await create("adrien", "Mauvais jeton");
    const bad = "0".repeat(64);
    const brief = await anon.rpc("mission_brief", { p_id: m.id, p_token: bad });
    expect(brief.error?.code).toBe("42501");
    const ev = await anon.rpc("mission_event", { p_id: m.id, p_token: bad, p_agent: "maxime", p_text: "lit la demande" });
    expect(ev.error?.code).toBe("42501");
    const t = await triage({ id: m.id, token: bad }, "petite");
    expect(t.error?.code).toBe("42501");
    const f = await finish({ id: m.id, token: bad }, true);
    expect(f.error?.code).toBe("42501");
    expect((await row(m.id)).state).toBe("demandee");
    // le bon jeton fonctionne
    const okBrief = await anon.rpc("mission_brief", { p_id: m.id, p_token: m.token });
    expect(okBrief.error).toBeNull();
    expect(okBrief.data).toMatchObject({
      what: `${TAG} Mauvais jeton`,
      urgent: false,
      state: "demandee",
      author_agent: "adrien",
      project: { id: REPO_PROJECT, name: "Adrille Rallye", repo: "Blamax23/ARWebsite", default_branch: "main" },
      size: null,
      lead: null,
      cahier: null,
    });
    const okEv = await anon.rpc("mission_event", { p_id: m.id, p_token: m.token, p_agent: "maxime", p_text: "lit la demande" });
    expect(okEv.error).toBeNull();
    const evs = await clients.adrien.from("mission_events").select("agent_id, text").eq("mission_id", m.id);
    expect(evs.data).toEqual([{ agent_id: "maxime", text: "lit la demande" }]);
    const tooLong = await anon.rpc("mission_event", { p_id: m.id, p_token: m.token, p_agent: "maxime", p_text: "x".repeat(201) });
    expect(tooLong.error?.code).toBe("P0001");
  });

  it("triage petite on a repo project → acceptee then claimed: returns a new token, state en_cours", async () => {
    const m = await create("adrien", "Petite");
    const t = await triage(m, "petite", "noah");
    expect(t.error).toBeNull();
    expect(t.data).toHaveLength(1);
    const c = t.data![0] as Claim;
    expect(c.id).toBe(m.id);
    expect(c.token).toMatch(/^[0-9a-f]{64}$/);
    expect(c.token).not.toBe(m.token);
    const r = await row(m.id);
    expect(r.state).toBe("en_cours");
    expect(r.size).toBe("petite");
    expect(r.lead).toBe("noah");
    expect(r.triage_reason).toBe("Une phrase de raison.");
    expect(r.cahier).toBe("Cahier des charges court.");
    expect(r.started_at).not.toBeNull();
  });

  it("triage grosse → en_attente_maxime, returns no row", async () => {
    const m = await create("adrien", "Grosse");
    const t = await triage(m, "grosse");
    expect(t.error).toBeNull();
    expect(t.data).toHaveLength(0);
    expect((await row(m.id)).state).toBe("en_attente_maxime");
    // un second tri est refusé (la mission n'est plus demandee)
    const again = await triage(m, "petite");
    expect(again.error?.code).toBe("P0001");
  });

  it("triage petite on site-studio (no repo) → en_attente_maxime", async () => {
    const m = await create("adrien", "Sans dépôt", { project: NO_REPO_PROJECT });
    const t = await triage(m, "petite");
    expect(t.error).toBeNull();
    expect(t.data).toHaveLength(0);
    const r = await row(m.id);
    expect(r.state).toBe("en_attente_maxime");
    expect(r.size).toBe("petite");
  });

  it("decide: adrien gets 42501; maxime Go on site-studio fails with « Relie d’abord un dépôt à ce projet. »", async () => {
    const m = await create("adrien", "Décision", { project: NO_REPO_PROJECT });
    expect((await triage(m, "grosse")).error).toBeNull();
    const a = await clients.adrien.rpc("mission_decide", { p_id: m.id, p_go: true });
    expect(a.error?.code).toBe("42501");
    const go = await clients.maxime.rpc("mission_decide", { p_id: m.id, p_go: true });
    expect(go.error?.code).toBe("P0001");
    expect(go.error?.message).toBe("Relie d'abord un dépôt à ce projet.");
    expect((await row(m.id)).state).toBe("en_attente_maxime");
  });

  it("decide twice: second call fails, only one row returned overall", async () => {
    const m = await create("adrien", "Double clic");
    expect((await triage(m, "grosse")).error).toBeNull();
    const [a, b] = await Promise.all([
      clients.maxime.rpc("mission_decide", { p_id: m.id, p_go: true }),
      clients.maxime.rpc("mission_decide", { p_id: m.id, p_go: true }),
    ]);
    const errors = [a, b].filter((r) => r.error);
    expect(errors).toHaveLength(1);
    expect(errors[0].error!.code).toBe("P0001");
    const rows = [...(a.data ?? []), ...(b.data ?? [])];
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(m.id);
    const r = await row(m.id);
    expect(r.state).toBe("en_cours");
    expect(r.decided_by).toBe(users.maxime.id);
    expect(r.decided_at).not.toBeNull();
  });

  it("rotated token rejected: the pre-claim token no longer works after claim", async () => {
    const m = await create("adrien", "Rotation");
    const t = await triage(m, "petite");
    const c = t.data![0] as Claim;
    expect((await anon.rpc("mission_brief", { p_id: m.id, p_token: m.token })).error?.code).toBe("42501");
    expect(
      (await anon.rpc("mission_event", { p_id: m.id, p_token: m.token, p_agent: "lea", p_text: "lit le code" })).error?.code,
    ).toBe("42501");
    expect((await finish(m, true)).error?.code).toBe("42501");
    const brief = await anon.rpc("mission_brief", { p_id: m.id, p_token: c.token });
    expect(brief.error).toBeNull();
    expect(brief.data).toMatchObject({ state: "en_cours", size: "petite", lead: "lea", cahier: "Cahier des charges court." });
    // une relance fait aussi tourner le jeton
    expect((await finish(c, false)).error).toBeNull();
    const retry = await clients.maxime.rpc("mission_retry", { p_id: m.id });
    expect(retry.error).toBeNull();
    const c2 = retry.data![0] as Claim;
    expect(c2.token).not.toBe(c.token);
    expect((await anon.rpc("mission_brief", { p_id: m.id, p_token: c.token })).error?.code).toBe("42501");
    expect((await anon.rpc("mission_brief", { p_id: m.id, p_token: c2.token })).error).toBeNull();
  });

  it("queue: one en_cours per repo; finish returns the next mission, urgent before older", async () => {
    const first = await running("adrien", "Première");
    const older = await create("adrien", "Plus ancienne");
    const tOlder = await triage(older, "correction");
    expect(tOlder.error).toBeNull();
    expect(tOlder.data).toHaveLength(0);
    const urgent = await create("maxime", "Urgente", { urgent: true });
    const tUrgent = await triage(urgent, "petite");
    expect(tUrgent.error).toBeNull();
    expect(tUrgent.data).toHaveLength(0);
    expect((await row(older.id)).state).toBe("acceptee");
    expect((await row(urgent.id)).state).toBe("acceptee");
    // relancer la file pendant qu'une mission tourne ne prend rien
    const kick = await clients.adrien.rpc("mission_kick");
    expect(kick.error).toBeNull();
    expect(kick.data).toHaveLength(0);

    const f1 = await finish(first, true);
    expect(f1.error).toBeNull();
    expect(f1.data).toHaveLength(1);
    expect(f1.data![0].id).toBe(urgent.id);
    const r1 = await row(first.id);
    expect(r1.state).toBe("terminee");
    expect(r1.finished_at).not.toBeNull();
    expect(r1.pr_number).toBe(12);
    expect(r1.report_short).toBe("Terminée : PR ouverte.");
    expect(r1.report).toMatchObject({ summary: "Fait." });
    expect((await row(urgent.id)).state).toBe("en_cours");
    expect((await row(older.id)).state).toBe("acceptee");
    // finir deux fois est refusé
    expect((await finish(first, true)).error?.code).toBe("P0001");

    const f2 = await finish(f1.data![0] as Claim, false);
    expect(f2.error).toBeNull();
    expect(f2.data).toHaveLength(1);
    expect(f2.data![0].id).toBe(older.id);
    expect((await row(urgent.id)).state).toBe("echouee");

    const f3 = await finish(f2.data![0] as Claim, true);
    expect(f3.error).toBeNull();
    expect(f3.data).toHaveLength(0);
  });

  it("refuse → refusee with report_short « Refusée par Maxime. »", async () => {
    const m = await create("adrien", "À refuser", { project: NO_REPO_PROJECT });
    expect((await triage(m, "grosse")).error).toBeNull();
    const no = await clients.maxime.rpc("mission_decide", { p_id: m.id, p_go: false });
    expect(no.error).toBeNull();
    expect(no.data).toHaveLength(0);
    const r = await row(m.id);
    expect(r.state).toBe("refusee");
    expect(r.report_short).toBe("Refusée par Maxime.");
    expect(r.decided_by).toBe(users.maxime.id);
    expect(r.finished_at).not.toBeNull();
    const again = await clients.maxime.rpc("mission_decide", { p_id: m.id, p_go: false });
    expect(again.error?.code).toBe("P0001");
  });

  it("retry only from echouee, maxime only", async () => {
    const c = await running("adrien", "Relance");
    const early = await clients.maxime.rpc("mission_retry", { p_id: c.id });
    expect(early.error?.code).toBe("P0001");
    expect((await finish(c, false)).error).toBeNull();
    expect((await row(c.id)).state).toBe("echouee");
    const a = await clients.adrien.rpc("mission_retry", { p_id: c.id });
    expect(a.error?.code).toBe("42501");
    const ok = await clients.maxime.rpc("mission_retry", { p_id: c.id });
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
    expect(ok.data![0]).toMatchObject({ id: c.id, mode: "dev" });
    expect(ok.data![0].token).toMatch(/^[0-9a-f]{64}$/);
    const r = await row(c.id);
    expect(r.state).toBe("en_cours");
    expect(r.finished_at).toBeNull();
    expect(r.report_short).toBeNull();

    // échec de déclenchement : auteur ou Maxime seulement
    const d = await create("adrien", "Déclenchement");
    const byMaxime = await create("maxime", "Déclenchement de Maxime");
    const notAuthor = await clients.adrien.rpc("mission_dispatch_failed", { p_id: byMaxime.id });
    expect(notAuthor.error?.code).toBe("42501");
    expect((await clients.adrien.rpc("mission_dispatch_failed", { p_id: d.id })).error).toBeNull();
    const rd = await row(d.id);
    expect(rd.state).toBe("echouee");
    expect(rd.report_short).toBe("Déclenchement impossible.");
    expect((await clients.adrien.rpc("mission_dispatch_failed", { p_id: d.id })).error?.code).toBe("P0001");
  });

  it("retry of a never-triaged mission → demandee with a rotated token, one row with mode triage", async () => {
    const d = await create("adrien", "Jamais triée, relancée", { project: NO_REPO_PROJECT });
    expect((await clients.adrien.rpc("mission_dispatch_failed", { p_id: d.id })).error).toBeNull();
    const ok = await clients.maxime.rpc("mission_retry", { p_id: d.id });
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
    const c = ok.data![0] as Claim & { mode: string };
    expect(c.id).toBe(d.id);
    expect(c.mode).toBe("triage");
    expect(c.token).toMatch(/^[0-9a-f]{64}$/);
    expect(c.token).not.toBe(d.token);
    const r = await row(d.id);
    expect(r.state).toBe("demandee");
    expect(r.size).toBeNull();
    expect(r.finished_at).toBeNull();
    expect(r.report_short).toBeNull();
    // ancien jeton refusé, le nouveau permet le tri
    expect((await anon.rpc("mission_brief", { p_id: d.id, p_token: d.token })).error?.code).toBe("42501");
    const t = await triage(c, "petite");
    expect(t.error).toBeNull();
    expect((await row(d.id)).state).toBe("en_attente_maxime");
  });

  it("sweep: en_cours idle > 60 min → echouee « délai dépassé »; demandee idle > 30 min → en_attente_maxime « tri impossible »", async () => {
    const stuck = await running("adrien", "Bloquée");
    const untriaged = await create("adrien", "Jamais triée");
    const fresh = await create("adrien", "Récente");
    const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    expect((await admin.from("missions").update({ last_activity_at: ago(61) }).eq("id", stuck.id)).error).toBeNull();
    expect((await admin.from("missions").update({ last_activity_at: ago(31) }).eq("id", untriaged.id)).error).toBeNull();
    expect((await admin.from("missions").update({ last_activity_at: ago(10) }).eq("id", fresh.id)).error).toBeNull();

    const s = await admin.rpc("mission_sweep");
    expect(s.error).toBeNull();

    const a = await row(stuck.id);
    expect(a.state).toBe("echouee");
    expect(a.report_short).toMatch(/délai dépassé/i);
    expect(a.report).toMatchObject({ failure: "délai dépassé" });
    expect(a.finished_at).not.toBeNull();
    const b = await row(untriaged.id);
    expect(b.state).toBe("en_attente_maxime");
    expect(b.size).toBe("grosse");
    expect(b.triage_reason).toBe("tri impossible");
    expect((await row(fresh.id)).state).toBe("demandee");
  });

  it("sweep of a stale demandee sets a lead (lea): Maxime's Go then claims it", async () => {
    const m = await create("adrien", "Tri jamais arrivé, puis Go");
    const ago = new Date(Date.now() - 31 * 60_000).toISOString();
    expect((await admin.from("missions").update({ last_activity_at: ago }).eq("id", m.id)).error).toBeNull();
    expect((await admin.rpc("mission_sweep")).error).toBeNull();
    const swept = await row(m.id);
    expect(swept.state).toBe("en_attente_maxime");
    expect(swept.lead).toBe("lea");
    const go = await clients.maxime.rpc("mission_decide", { p_id: m.id, p_go: true });
    expect(go.error).toBeNull();
    expect(go.data).toHaveLength(1);
    expect(go.data![0].id).toBe(m.id);
    const r = await row(m.id);
    expect(r.state).toBe("en_cours");
    expect(r.lead).not.toBeNull();
  });

  it("retry of an echouee mission with a size but no lead → back to triage (demandee, mode triage)", async () => {
    const m = await create("adrien", "Taille sans lead");
    const upd = await admin
      .from("missions")
      .update({ state: "echouee", size: "petite", lead: null, finished_at: new Date().toISOString() })
      .eq("id", m.id);
    expect(upd.error).toBeNull();
    const ok = await clients.maxime.rpc("mission_retry", { p_id: m.id });
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
    expect(ok.data![0]).toMatchObject({ id: m.id, mode: "triage" });
    const r = await row(m.id);
    expect(r.state).toBe("demandee");
    expect(r.finished_at).toBeNull();
  });

  it("event: only on demandee or en_cours, known agent, text 1..200 (P0001)", async () => {
    const m = await create("adrien", "Événements");
    const ev = (p: { token?: string; agent?: string | null; text?: string | null }) =>
      anon.rpc("mission_event", {
        p_id: m.id,
        p_token: p.token ?? m.token,
        p_agent: "agent" in p ? p.agent : "maxime",
        p_text: "text" in p ? p.text : "lit",
      });
    expect((await ev({ agent: "pirate" })).error?.code).toBe("P0001");
    expect((await ev({ agent: null })).error?.code).toBe("P0001");
    expect((await ev({ text: "" })).error?.code).toBe("P0001");
    expect((await ev({ text: null })).error?.code).toBe("P0001");
    expect((await ev({ text: "x".repeat(200) })).error).toBeNull();
    // en_cours : accepté
    const c = (await triage(m, "petite")).data![0] as Claim;
    expect((await ev({ token: c.token, agent: "lea", text: "lit le code" })).error).toBeNull();
    // terminee : refusé
    expect((await finish(c, true)).error).toBeNull();
    expect((await ev({ token: c.token, agent: "lea", text: "trop tard" })).error?.code).toBe("P0001");
    // en_attente_maxime : refusé
    const g = await create("adrien", "Grosse, événement");
    expect((await triage(g, "grosse")).error).toBeNull();
    const evg = await anon.rpc("mission_event", { p_id: g.id, p_token: g.token, p_agent: "maxime", p_text: "attend" });
    expect(evg.error?.code).toBe("P0001");
    const n = await admin.from("mission_events").select("id", { count: "exact", head: true }).in("mission_id", [m.id, g.id]);
    expect(n.count).toBe(2);
  });

  it("runner bounds: reason ≤ 500, cahier ≤ 4000, report ≤ 20000, pr_url github, preview_url https (P0001)", async () => {
    const m = await create("adrien", "Bornes");
    const tri = (reason: string, cahier: string) =>
      anon.rpc("mission_triage", { p_id: m.id, p_token: m.token, p_size: "petite", p_lead: "lea", p_reason: reason, p_cahier: cahier });
    expect((await tri("x".repeat(501), "ok")).error?.code).toBe("P0001");
    expect((await tri("ok", "x".repeat(4001))).error?.code).toBe("P0001");
    expect((await row(m.id)).state).toBe("demandee");
    const t = await tri("x".repeat(500), "x".repeat(4000));
    expect(t.error).toBeNull();
    const c = t.data![0] as Claim;
    const fin = (o: { report?: unknown; pr?: string | null; preview?: string | null }) =>
      anon.rpc("mission_finish", {
        p_id: c.id,
        p_token: c.token,
        p_ok: true,
        p_report: o.report ?? { summary: "Fait.", files: [], to_verify: [], duration_s: 1 },
        p_short: "Terminée.",
        p_pr_number: 3,
        p_pr_url: o.pr === undefined ? "https://github.com/Blamax23/ARWebsite/pull/3" : o.pr,
        p_preview_url: o.preview === undefined ? "https://ar-website-git-lea.vercel.app" : o.preview,
      });
    expect((await fin({ pr: "https://evil.example/Blamax23/ARWebsite/pull/3" })).error?.code).toBe("P0001");
    expect((await fin({ pr: "http://github.com/x" })).error?.code).toBe("P0001");
    expect((await fin({ preview: "javascript:alert(1)" })).error?.code).toBe("P0001");
    expect((await fin({ report: { summary: "x".repeat(20001) } })).error?.code).toBe("P0001");
    expect((await row(c.id)).state).toBe("en_cours");
    const ok = await fin({ pr: null, preview: null });
    expect(ok.error).toBeNull();
    expect((await row(c.id)).state).toBe("terminee");
  });

  describe("ordre only", () => {
    it("create stores order_only and the brief exposes it", async () => {
      const m = await create("adrien", "Ordre test", { orderOnly: true, urgent: true });
      const r = await row(m.id);
      expect(r).toMatchObject({ order_only: true, urgent: true, state: "demandee", author_agent: "adrien" });
      const b = await anon.rpc("mission_brief", { p_id: m.id, p_token: m.token });
      expect(b.error).toBeNull();
      expect(b.data).toMatchObject({ order_only: true });
      const plain = await create("adrien", "Demande normale");
      expect((await row(plain.id)).order_only).toBe(false);
    });

    it("triage grosse on a repo project → terminee « Ordre reçu », no claim, event from maxime", async () => {
      const m = await create("adrien", "Ordre grosse", { orderOnly: true });
      const t = await triage(m, "grosse", "noah");
      expect(t.error).toBeNull();
      expect(t.data ?? []).toHaveLength(0);
      const r = await row(m.id);
      expect(r).toMatchObject({ state: "terminee", size: "grosse", lead: "noah", pr_url: null });
      expect(r.finished_at).not.toBeNull();
      expect(r.report_short).toMatch(/^Ordre reçu : grosse fonctionnalité, aurait été confiée à /);
      expect(r.report.summary).toMatch(/Aucun développement lancé/);
      expect(r.report.failure).toBeUndefined();
      const ev = await admin.from("mission_events").select("agent_id, text").eq("mission_id", m.id);
      expect(ev.data).toEqual([{ agent_id: "maxime", text: "a bien reçu l'ordre (ordre only)" }]);
    });

    it("triage petite never enters the queue, even on a free repo", async () => {
      const m = await create("maxime", "Ordre petite", { orderOnly: true });
      const t = await triage(m, "petite");
      expect(t.error).toBeNull();
      expect(t.data ?? []).toHaveLength(0);
      expect((await row(m.id)).state).toBe("terminee");
      const queued = await admin.from("missions").select("id").like("what", `${TAG}%`).in("state", ["acceptee", "en_cours"]);
      expect(queued.data ?? []).toHaveLength(0);
    });

    it("triage on a project without repo → terminee too (no question to Maxime)", async () => {
      const m = await create("adrien", "Ordre sans dépôt", { orderOnly: true, project: NO_REPO_PROJECT });
      expect((await triage(m, "petite")).error).toBeNull();
      expect((await row(m.id)).state).toBe("terminee");
    });

    it("runner fallback (grosse + « tri impossible ») → echouee « Ordre non reçu »", async () => {
      const m = await create("adrien", "Ordre illisible", { orderOnly: true });
      const t = await anon.rpc("mission_triage", {
        p_id: m.id, p_token: m.token, p_size: "grosse", p_lead: "lea", p_reason: "tri impossible", p_cahier: "",
      });
      expect(t.error).toBeNull();
      const r = await row(m.id);
      expect(r).toMatchObject({ state: "echouee", size: null, lead: null });
      expect(r.report_short).toMatch(/^Ordre non reçu/);
      expect(r.report).toMatchObject({ failure: "tri impossible" });
    });

    it("retry of a failed order → back to triage (mode triage), never to the dev queue", async () => {
      const m = await create("adrien", "Ordre à relancer", { orderOnly: true });
      const upd = await admin
        .from("missions")
        .update({ state: "echouee", size: "petite", lead: "lea", finished_at: new Date().toISOString() })
        .eq("id", m.id);
      expect(upd.error).toBeNull();
      const ok = await clients.maxime.rpc("mission_retry", { p_id: m.id });
      expect(ok.error).toBeNull();
      expect(ok.data).toHaveLength(1);
      expect(ok.data![0]).toMatchObject({ id: m.id, mode: "triage" });
      const r = await row(m.id);
      expect(r).toMatchObject({ state: "demandee", size: null, lead: null, cahier: null, finished_at: null });
    });

    it("sweep: stale order (demandee > 30 min) → echouee « Ordre non reçu : délai dépassé »", async () => {
      const m = await create("adrien", "Ordre perdu", { orderOnly: true });
      const ago = new Date(Date.now() - 31 * 60_000).toISOString();
      expect((await admin.from("missions").update({ last_activity_at: ago }).eq("id", m.id)).error).toBeNull();
      expect((await admin.rpc("mission_sweep")).error).toBeNull();
      const r = await row(m.id);
      expect(r.state).toBe("echouee");
      expect(r.report_short).toBe("Ordre non reçu : délai dépassé.");
      expect(r.report).toMatchObject({ failure: "délai dépassé" });
    });

    it("the old 3-argument mission_create no longer exists", async () => {
      const old = await clients.adrien.rpc("mission_create", { p_project: REPO_PROJECT, p_what: `${TAG} vieux`, p_urgent: false });
      expect(old.error).not.toBeNull();
    });
  });

  describe("projets", () => {
    const save = (who: Who, p: { id?: string | null; name: string; repo?: string; branch?: string }) =>
      clients[who].rpc("project_save", {
        p_id: p.id ?? null, p_name: p.name, p_repo: p.repo ?? "", p_default_branch: p.branch ?? "",
      });
    const project = async (id: string) => {
      const { data, error } = await admin.from("projects").select("*").eq("id", id).single();
      expect(error).toBeNull();
      return data!;
    };

    it("the TypeScript projects are seeded", async () => {
      const { data } = await admin.from("projects").select("id, repo, hidden").in("id", ["ar-eggs", "lincea", "quartier-general", "pokecentre", "wos-sneakers"]);
      expect(data).toHaveLength(5);
      expect(data!.every((p) => p.repo?.startsWith("Blamax23/") && p.hidden === false)).toBe(true);
    });

    it("maxime adds a project: id from the name, empty repo = no repo, branch main by default", async () => {
      const r = await save("maxime", { name: `${TAG} Pax Historia` });
      expect(r.error).toBeNull();
      expect(r.data).toBe("qg-test-pax-historia");
      expect(await project(r.data as string)).toMatchObject({ name: `${TAG} Pax Historia`, repo: null, default_branch: "main", hidden: false });
      const again = await save("maxime", { name: `${TAG} Pax-Historia` });
      expect(again.data).toBe("qg-test-pax-historia-2");
    });

    it("adrien and anon cannot manage projects", async () => {
      expect((await save("adrien", { name: `${TAG} Interdit` })).error?.code).toBe("42501");
      expect((await clients.adrien.rpc("project_set_hidden", { p_id: REPO_PROJECT, p_hidden: true })).error?.code).toBe("42501");
      const a = await anon.rpc("project_save", { p_id: null, p_name: `${TAG} Anon`, p_repo: "", p_default_branch: "" });
      expect(a.error).not.toBeNull();
      expect((await clients.adrien.from("projects").insert({ id: "x", name: `${TAG} direct` })).error).not.toBeNull();
    });

    it("validates name, repo and branch; refuses duplicate names and repos (P0001)", async () => {
      expect((await save("maxime", { name: "  " })).error?.code).toBe("P0001");
      expect((await save("maxime", { name: `${TAG} A`, repo: "pas-un-depot" })).error?.code).toBe("P0001");
      expect((await save("maxime", { name: `${TAG} A`, repo: "Blamax23/x y" })).error?.code).toBe("P0001");
      expect((await save("maxime", { name: `${TAG} A`, branch: "-x" })).error?.code).toBe("P0001");
      expect((await save("maxime", { name: "adrille rallye" })).error?.message).toBe("Un projet porte déjà ce nom.");
      expect((await save("maxime", { name: `${TAG} A`, repo: "blamax23/arwebsite" })).error?.message).toBe(
        "Ce dépôt est déjà relié à un autre projet.",
      );
    });

    it("edits a project; the repo cannot change while a mission is queued or running", async () => {
      const created = await save("maxime", { name: `${TAG} Studio`, repo: "Blamax23/qg-test-studio" });
      const id = created.data as string;
      expect((await save("maxime", { id, name: `${TAG} Studio 2`, repo: "Blamax23/qg-test-studio", branch: "dev" })).error).toBeNull();
      expect(await project(id)).toMatchObject({ name: `${TAG} Studio 2`, default_branch: "dev" });
      const m = await create("maxime", "Sur le studio", { project: id });
      expect((await admin.from("missions").update({ state: "en_cours" }).eq("id", m.id)).error).toBeNull();
      const blocked = await save("maxime", { id, name: `${TAG} Studio 2`, repo: "Blamax23/qg-test-autre", branch: "dev" });
      expect(blocked.error?.code).toBe("P0001");
      // le nom, lui, peut changer
      expect((await save("maxime", { id, name: `${TAG} Studio 3`, repo: "Blamax23/qg-test-studio", branch: "dev" })).error).toBeNull();
      expect((await save("maxime", { id: "inconnu", name: `${TAG} X` })).error?.message).toBe("Projet inconnu.");
    });

    it("a hidden project refuses new missions but keeps its history; showing it again reopens it", async () => {
      const old = await create("adrien", "Avant masquage", { project: NO_REPO_PROJECT });
      expect((await clients.maxime.rpc("project_set_hidden", { p_id: NO_REPO_PROJECT, p_hidden: true })).error).toBeNull();
      const refused = await clients.adrien.rpc("mission_create", {
        p_project: NO_REPO_PROJECT, p_what: `${TAG} Après masquage`, p_urgent: false, p_order_only: false,
      });
      expect(refused.error?.message).toBe("Projet inconnu.");
      const visible = await clients.adrien.from("missions").select("id").eq("id", old.id);
      expect(visible.data).toHaveLength(1);
      expect((await clients.maxime.rpc("project_set_hidden", { p_id: NO_REPO_PROJECT, p_hidden: false })).error).toBeNull();
      await create("adrien", "Après réaffichage", { project: NO_REPO_PROJECT });
    });
  });

  describe("discussion", () => {
    const msgs = async (id: string) => {
      const { data, error } = await admin.from("mission_messages").select("sender, agent_id, text").eq("mission_id", id).order("id");
      expect(error).toBeNull();
      return data!.map((m) => `${m.sender === "humain" ? ">" : "<"} ${m.text}`);
    };
    const ask = (m: Claim, question: string) => anon.rpc("mission_ask", { p_id: m.id, p_token: m.token, p_question: question });

    it("create puts the request as the first message; the brief carries the conversation and 3 questions", async () => {
      const m = await create("adrien", "Une maquette");
      expect(await msgs(m.id)).toEqual([`> ${TAG} Une maquette`]);
      const b = await anon.rpc("mission_brief", { p_id: m.id, p_token: m.token });
      expect(b.data).toMatchObject({ questions_left: 3, messages: [{ from: "humain", text: `${TAG} Une maquette` }] });
    });

    it("ask → state question with a ≤ 120 char question; 3 questions at most; only on demandee", async () => {
      let m = await create("adrien", "Floue");
      expect((await ask(m, `${"Visuel ou page codée ? ".repeat(10)}`)).error).toBeNull();
      const r = await row(m.id);
      expect(r).toMatchObject({ state: "question", questions_count: 1 });
      const said = await msgs(m.id);
      expect(said[1].length).toBe(2 + 120);
      expect((await ask(m, "Encore ?")).error?.code).toBe("P0001");
      for (let i = 0; i < 2; i++) {
        const back = await clients.adrien.rpc("mission_reply", { p_id: m.id, p_text: `Réponse ${i}` });
        m = back.data![0] as Claim;
        expect((await ask(m, `Question ${i + 2} ?`)).error).toBeNull();
      }
      const last = await clients.adrien.rpc("mission_reply", { p_id: m.id, p_text: "Dernière réponse" });
      m = last.data![0] as Claim;
      expect((await ask(m, "Une 4e ?")).error?.message).toBe("Plus de question possible : il faut trier.");
      const b = await anon.rpc("mission_brief", { p_id: m.id, p_token: m.token });
      expect(b.data).toMatchObject({ questions_left: 0 });
      expect((b.data as { messages: unknown[] }).messages).toHaveLength(7);
    });

    it("reply: author only, new token (old one rejected), back to demandee without an automatic line", async () => {
      const m = await create("adrien", "À préciser");
      await ask(m, "Quel écran ?");
      expect((await clients.maxime.rpc("mission_reply", { p_id: m.id, p_text: "x" })).error?.code).toBe("42501");
      const r = await clients.adrien.rpc("mission_reply", { p_id: m.id, p_text: "  La page d'accueil  " });
      expect(r.error).toBeNull();
      const next = r.data![0] as Claim;
      expect(next.token).not.toBe(m.token);
      expect((await anon.rpc("mission_brief", { p_id: m.id, p_token: m.token })).error?.code).toBe("42501");
      expect((await row(m.id)).state).toBe("demandee");
      expect(await msgs(m.id)).toEqual([`> ${TAG} À préciser`, "< Quel écran ?", "> La page d'accueil"]);
      expect((await clients.adrien.rpc("mission_reply", { p_id: m.id, p_text: "encore" })).error?.message).toBe("Aucune question en attente.");
    });

    it("triage petite: the agent's short message, then « C'est parti » when the dev starts; finish: « Terminé : PR #12 »", async () => {
      const m = await create("adrien", "Petite chose");
      const t = await anon.rpc("mission_triage", {
        p_id: m.id, p_token: m.token, p_size: "petite", p_lead: "lea", p_reason: "r", p_cahier: "c", p_message: "Compris,   je confie à Léa.",
      });
      expect(t.error).toBeNull();
      const claim = t.data![0] as Claim;
      expect((await finish(claim, true)).error).toBeNull();
      const said = await msgs(m.id);
      expect(said.slice(1)).toEqual([
        "< Compris, je confie à Léa.",
        expect.stringMatching(/^< C'est parti : .+ s'en occupe\.$/),
        "< Terminé : PR #12 ouverte.",
      ]);
    });

    it("triage without message: default line; grosse from adrien asks Maxime, from maxime asks Maxime to validate", async () => {
      const a = await create("adrien", "Grosse d'Adrien");
      await triage(a, "grosse");
      expect((await msgs(a.id)).slice(1)).toEqual(["< Je demande l'accord de Maxime."]);
      const b = await create("maxime", "Grosse de Maxime");
      await triage(b, "grosse");
      expect((await msgs(b.id)).slice(1)).toEqual(["< À toi de valider : Go ou Refuser dans Missions."]);
      const go = await clients.maxime.rpc("mission_decide", { p_id: a.id, p_go: true });
      expect(go.error).toBeNull();
      expect((await msgs(a.id)).slice(2, 3)).toEqual(["< Maxime a validé : c'est en file."]);
      await clients.maxime.rpc("mission_decide", { p_id: b.id, p_go: false });
      expect((await msgs(b.id)).at(-1)).toBe("< Refusée par Maxime.");
    });

    it("ordre only: one « Ordre reçu » line, no duplicate", async () => {
      const m = await create("adrien", "Ordre", { orderOnly: true });
      await triage(m, "petite");
      expect((await msgs(m.id)).slice(1)).toEqual([expect.stringMatching(/^< Ordre reçu : petite fonctionnalité pour .+\.$/)]);
    });

    it("cancel: only a request waiting for an answer; author or Maxime", async () => {
      const m = await create("maxime", "À annuler");
      expect((await clients.maxime.rpc("mission_cancel", { p_id: m.id })).error?.code).toBe("P0001");
      await ask(m, "Sûr ?");
      expect((await clients.adrien.rpc("mission_cancel", { p_id: m.id })).error?.code).toBe("42501");
      expect((await clients.maxime.rpc("mission_cancel", { p_id: m.id })).error).toBeNull();
      expect(await row(m.id)).toMatchObject({ state: "refusee", report_short: "Annulée." });
      expect((await msgs(m.id)).at(-1)).toBe("< Annulée.");
    });

    it("a thread is read by its author and Maxime only; nobody writes messages directly", async () => {
      const own = await create("maxime", "Fil de Maxime");
      const adr = await create("adrien", "Fil d'Adrien");
      expect((await clients.adrien.from("mission_messages").select("id").eq("mission_id", own.id)).data).toHaveLength(0);
      expect((await clients.adrien.from("mission_messages").select("id").eq("mission_id", adr.id)).data).toHaveLength(1);
      expect((await clients.maxime.from("mission_messages").select("id").eq("mission_id", adr.id)).data).toHaveLength(1);
      const w = await clients.adrien.from("mission_messages").insert({ mission_id: adr.id, sender: "agent", agent_id: "adrien", text: "faux" });
      expect(w.error).not.toBeNull();
      expect((await anon.from("mission_messages").select("id").eq("mission_id", adr.id)).data ?? []).toHaveLength(0);
    });
  });

  it("mission_connectors: the runner reports plugged / missing connectors with the mission token only", async () => {
    const m = await create("maxime", "Connecteurs");
    const report = (token: string, seen: string[], missing: string[]) =>
      anon.rpc("mission_connectors", { p_id: m.id, p_token: token, p_seen: seen, p_missing: missing });
    try {
      expect((await report("faux", ["qg-test-a"], [])).error?.code).toBe("42501");
      expect((await report(m.token, ["qg-test-a"], ["qg-test-b"])).error).toBeNull();
      const rows = await admin.from("tool_connections").select("tool_id, connected").in("tool_id", ["qg-test-a", "qg-test-b"]).order("tool_id");
      expect(rows.data).toEqual([
        { tool_id: "qg-test-a", connected: true },
        { tool_id: "qg-test-b", connected: false },
      ]);
      expect((await report(m.token, [], ["qg-test-a"])).error).toBeNull();
      expect((await admin.from("tool_connections").select("connected").eq("tool_id", "qg-test-a").single()).data!.connected).toBe(false);
      expect((await report(m.token, ["Pas Valide"], [])).error?.code).toBe("P0001");
      expect((await clients.maxime.rpc("mission_connectors", { p_id: m.id, p_token: m.token, p_seen: [], p_missing: [] })).error).not.toBeNull();
    } finally {
      await admin.from("tool_connections").delete().in("tool_id", ["qg-test-a", "qg-test-b"]);
    }
  });

  it("cron job qg-missions-sweep exists with schedule */15 * * * *", () => {
    const out = localSql("select schedule || '|' || command from cron.job where jobname = 'qg-missions-sweep'");
    const [schedule, command] = out.split("|");
    expect(schedule).toBe("*/15 * * * *");
    expect(command).toContain("mission_sweep()");
  });
});
