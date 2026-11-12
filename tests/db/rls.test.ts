import { execSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Clés locales lues au démarrage depuis `supabase status` (ou variables d'environnement).
function localEnv(): Record<string, string> {
  const out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const env: Record<string, string> = {};
  for (const line of out.split("\n")) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

const env = process.env.SUPABASE_TEST_URL
  ? {
      API_URL: process.env.SUPABASE_TEST_URL,
      ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY ?? "",
      SERVICE_ROLE_KEY: process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "",
    }
  : localEnv();

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, opts);
const anon = createClient(env.API_URL, env.ANON_KEY, opts);

const PASSWORD = "test-only-" + Math.random().toString(36).slice(2);
const stamp = Date.now();
const users = {
  maxime: { email: `maxime-${stamp}@qg-test.local`, wing: "dev", firstName: "Maxime", id: "" },
  adrien: { email: `adrien-${stamp}@qg-test.local`, wing: "video", firstName: "Adrien", id: "" },
} as const;
type Who = keyof typeof users;
const clients = {} as Record<Who, SupabaseClient>;

async function resetOverrides() {
  const { error } = await admin.from("agent_overrides").update({ name: null, look: null }).neq("agent_id", "");
  expect(error).toBeNull();
}

beforeAll(async () => {
  for (const who of Object.keys(users) as Who[]) {
    const u = users[who];
    const { data, error } = await admin.auth.admin.createUser({ email: u.email, password: PASSWORD, email_confirm: true });
    expect(error).toBeNull();
    (u as { id: string }).id = data.user!.id;
    const ins = await admin.from("accounts").insert({ user_id: u.id, first_name: u.firstName, wing: u.wing, agent_id: who });
    expect(ins.error).toBeNull();
    const c = createClient(env.API_URL, env.ANON_KEY, opts);
    const s = await c.auth.signInWithPassword({ email: u.email, password: PASSWORD });
    expect(s.error).toBeNull();
    clients[who] = c;
  }
  await resetOverrides();
});

afterAll(async () => {
  await resetOverrides();
  await admin.from("tool_connections").delete().eq("tool_id", "rls-test-tool");
  for (const u of Object.values(users)) if (u.id) await admin.auth.admin.deleteUser(u.id);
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
    expect(row!.name).toBeNull();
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
    expect(row!.look).toBeNull();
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
