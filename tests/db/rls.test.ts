import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  clientOptions as opts,
  createTestUser,
  deleteLeftoverTestUsers,
  localEnv,
  prepareSlate,
  type TestUser,
} from "../support/testUsers";

// Utilisateurs jetables `qg-test-*` du Supabase local (voir tests/support/testUsers.ts).
const env = localEnv();
const admin = adminClient(env);
const anon = createClient(env.API_URL, env.ANON_KEY, opts);

const users = {
  maxime: { agentId: "maxime", firstName: "Maxime", wing: "dev" },
  adrien: { agentId: "adrien", firstName: "Adrien", wing: "video" },
} as { maxime: TestUser; adrien: TestUser };
type Who = keyof typeof users;
const clients = {} as Record<Who, SupabaseClient>;

/** Lignes que ce fichier modifie (romain : prénom, maxime : look) : seules elles sont remises en état. */
const CHANGED = ["romain", "maxime"] as const;
/** Lignes dont on vérifie qu'elles n'ont PAS changé (comparées à leur état d'avant les tests). */
const WATCHED = ["victor", "adrien", "marc"] as const;
type Snap = { agent_id: string; name: string | null; look: unknown };
const before = new Map<string, Snap>();

async function snapshot() {
  const { data, error } = await admin.from("agent_overrides").select("agent_id, name, look").in("agent_id", [...CHANGED, ...WATCHED]);
  expect(error).toBeNull();
  for (const r of data as Snap[]) before.set(r.agent_id, r);
}

/** Remet romain et maxime dans l'état exact d'avant les tests (aucune autre ligne n'est touchée). */
async function restoreChanged() {
  for (const id of CHANGED) {
    const r = before.get(id);
    if (!r) continue;
    const { error } = await admin.from("agent_overrides").update({ name: r.name, look: r.look }).eq("agent_id", id);
    expect(error).toBeNull();
  }
}

beforeAll(async () => {
  await prepareSlate(admin);
  for (const who of Object.keys(users) as Who[]) {
    const { agentId, firstName, wing } = users[who];
    const u = await createTestUser(admin, { agentId, firstName, wing });
    users[who] = u;
    const c = createClient(env.API_URL, env.ANON_KEY, opts);
    const s = await c.auth.signInWithPassword({ email: u.email, password: u.password });
    expect(s.error).toBeNull();
    clients[who] = c;
  }
  await snapshot();
  // état connu pour les deux lignes modifiées : prénom par défaut (pas de « Romy » ailleurs), look d'origine
  for (const id of CHANGED) {
    const { error } = await admin.from("agent_overrides").update({ name: null, look: null }).eq("agent_id", id);
    expect(error).toBeNull();
  }
  const romy = await admin.from("agent_overrides").select("agent_id").ilike("name", "romy");
  expect(romy.data ?? [], "un autre agent s'appelle déjà « Romy » dans la base locale").toHaveLength(0);
});

afterAll(async () => {
  await restoreChanged();
  await admin.from("tool_connections").delete().eq("tool_id", "rls-test-tool");
  await deleteLeftoverTestUsers(admin);
});

describe("rls", () => {
  it("anonymous reads nothing", async () => {
    for (const t of ["accounts", "agent_overrides", "tool_connections"]) {
      const { data } = await anon.from(t).select("*");
      expect(data ?? []).toHaveLength(0);
    }
  });

  it("seeds the 29 agents, authenticated reads all tables", async () => {
    const { data, error } = await clients.adrien.from("agent_overrides").select("agent_id, wing");
    expect(error).toBeNull();
    expect(data).toHaveLength(29);
    expect(data!.find((r) => r.agent_id === "maxime")?.wing).toBe("dev");
    expect(data!.find((r) => r.agent_id === "adrien")?.wing).toBe("video");
    expect((await clients.adrien.from("accounts").select("*")).data).toHaveLength(2);
    expect((await clients.adrien.from("tool_connections").select("*")).error).toBeNull();
  });

  it("rls: adrien cannot rename dev agent", async () => {
    const { data } = await clients.adrien.from("agent_overrides").update({ name: "Pirate" }).eq("agent_id", "victor").select();
    expect(data ?? []).toHaveLength(0);
    const { data: row } = await admin.from("agent_overrides").select("name").eq("agent_id", "victor").single();
    expect(row!.name).toBe(before.get("victor")!.name);
  });

  it("adrien can rename romain (video wing)", async () => {
    const { data, error } = await clients.adrien.from("agent_overrides").update({ name: "Romy" }).eq("agent_id", "romain").select();
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].name).toBe("Romy");
    expect(data![0].updated_by).toBe(users.adrien.id);
  });

  it("maxime cannot change adrien's look", async () => {
    const { data, error } = await clients.maxime.from("agent_overrides").update({ look: { hair: "bun" } }).eq("agent_id", "adrien").select();
    expect(data ?? []).toHaveLength(0);
    expect(error).toBeNull();
    const { data: row } = await admin.from("agent_overrides").select("look").eq("agent_id", "adrien").single();
    expect(row!.look).toEqual(before.get("adrien")!.look);
  });

  it("a user can change their own look but not rename or look at a foreign wing agent", async () => {
    const ok = await clients.maxime.from("agent_overrides").update({ look: { hair: "cap" } }).eq("agent_id", "maxime").select();
    expect(ok.error).toBeNull();
    expect(ok.data).toHaveLength(1);
    // dev colleague: renaming allowed (same wing), look not
    const look = await clients.maxime.from("agent_overrides").update({ look: { hair: "cap" } }).eq("agent_id", "victor").select();
    expect(look.error).not.toBeNull();
  });

  it("agent_id and wing are immutable", async () => {
    const w = await clients.adrien.from("agent_overrides").update({ wing: "dev" }).eq("agent_id", "romain").select();
    expect(w.error).not.toBeNull();
    const a = await clients.adrien.from("agent_overrides").update({ agent_id: "romain2" }).eq("agent_id", "romain").select();
    expect(a.error).not.toBeNull();
  });

  it("names differing only by case are refused; length 1..16 enforced", async () => {
    const dup = await clients.adrien.from("agent_overrides").update({ name: "romy" }).eq("agent_id", "marc").select();
    expect(dup.error).not.toBeNull();
    expect(dup.error!.code).toBe("23505");
    const long = await clients.adrien.from("agent_overrides").update({ name: "x".repeat(17) }).eq("agent_id", "marc").select();
    expect(long.error).not.toBeNull();
    const empty = await clients.adrien.from("agent_overrides").update({ name: "" }).eq("agent_id", "marc").select();
    expect(empty.error).not.toBeNull();
    const { data: marc } = await admin.from("agent_overrides").select("name").eq("agent_id", "marc").single();
    expect(marc!.name).toBe(before.get("marc")!.name);
  });

  it("any authenticated account can upsert tool_connections", async () => {
    const a = await clients.adrien.from("tool_connections").upsert({ tool_id: "rls-test-tool", connected: true }).select();
    expect(a.error).toBeNull();
    expect(a.data![0].updated_by).toBe(users.adrien.id);
    const b = await clients.maxime.from("tool_connections").upsert({ tool_id: "rls-test-tool", connected: false }).select();
    expect(b.error).toBeNull();
    expect(b.data![0].connected).toBe(false);
    expect(b.data![0].updated_by).toBe(users.maxime.id);
    const an = await anon.from("tool_connections").upsert({ tool_id: "rls-test-tool", connected: true });
    expect(an.error).not.toBeNull();
  });
});
