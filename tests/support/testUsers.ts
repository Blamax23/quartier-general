import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Utilisateurs jetables du Supabase LOCAL (http://127.0.0.1:55421), partagés par tests/db et e2e.
// Leur e-mail commence toujours par `qg-test-` : c'est la seule chose que le nettoyage touche.
export const TEST_PREFIX = "qg-test-";
export const OCCUPIED_MSG = "Un compte local non-test occupe maxime/adrien : supprime-le pour lancer les tests.";

export type LocalEnv = { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string };
export type TestUser = { id: string; email: string; password: string; firstName: string; wing: "dev" | "video"; agentId: "maxime" | "adrien" };

const LOCAL_HOSTS: ReadonlySet<string> = new Set(["127.0.0.1", "localhost"]);

/** Les tests créent et suppriment des utilisateurs : ils ne tournent que contre le Supabase local. */
export function assertLocalSupabase(url: string): void {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    host = "";
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(
      `Tests refusés : l'URL Supabase « ${url || "(vide)"} » n'est pas le Supabase LOCAL (hôte 127.0.0.1 ou localhost attendu). ` +
        "Lance `npx supabase start` et ne pointe jamais les tests vers un projet distant.",
    );
  }
}

export function localEnv(): LocalEnv {
  const env = readEnv();
  assertLocalSupabase(env.API_URL);
  return env;
}

function readEnv(): LocalEnv {
  if (process.env.SUPABASE_TEST_URL) {
    return {
      API_URL: process.env.SUPABASE_TEST_URL,
      ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY ?? "",
      SERVICE_ROLE_KEY: process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "",
    };
  }
  const out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const env: Record<string, string> = {};
  for (const line of out.split("\n")) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  return { API_URL: env.API_URL, ANON_KEY: env.ANON_KEY, SERVICE_ROLE_KEY: env.SERVICE_ROLE_KEY };
}

export const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(env: LocalEnv): SupabaseClient {
  assertLocalSupabase(env.API_URL);
  return createClient(env.API_URL, env.SERVICE_ROLE_KEY, clientOptions);
}

async function listTestUserIds(admin: SupabaseClient): Promise<string[]> {
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) if (u.email?.startsWith(TEST_PREFIX)) ids.push(u.id);
    if (data.users.length < 200) return ids;
  }
}

/** Supprime uniquement les utilisateurs `qg-test-*` (et leurs lignes accounts). */
export async function deleteLeftoverTestUsers(admin: SupabaseClient): Promise<void> {
  const ids = await listTestUserIds(admin);
  if (ids.length) {
    const del = await admin.from("accounts").delete().in("user_id", ids);
    if (del.error) throw del.error;
  }
  for (const id of ids) await admin.auth.admin.deleteUser(id);
}

/** Nettoie les restes de tests, puis refuse de continuer si un compte non-test occupe maxime/adrien. */
export async function prepareSlate(admin: SupabaseClient): Promise<void> {
  await deleteLeftoverTestUsers(admin);
  const { data, error } = await admin.from("accounts").select("agent_id").in("agent_id", ["maxime", "adrien"]);
  if (error) throw error;
  if (data.length) throw new Error(OCCUPIED_MSG);
}

export async function createTestUser(
  admin: SupabaseClient,
  who: { agentId: TestUser["agentId"]; firstName: string; wing: TestUser["wing"] },
): Promise<TestUser> {
  const email = `${TEST_PREFIX}${who.agentId}-${Date.now()}@example.test`;
  const password = `t-${randomBytes(12).toString("hex")}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const ins = await admin.from("accounts").insert({ user_id: data.user.id, first_name: who.firstName, wing: who.wing, agent_id: who.agentId });
  if (ins.error) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw ins.error;
  }
  return { id: data.user.id, email, password, ...who };
}
