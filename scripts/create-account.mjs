#!/usr/bin/env node
// Crée un compte QG (utilisateur Supabase + ligne `accounts`) via l'API admin.
// Usage : node scripts/create-account.mjs <email> <mot-de-passe> <prénom> <dev|video> <maxime|adrien>
// URL et clé service_role viennent de l'environnement (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
// ou, à défaut, de `npx supabase status -o env` (Supabase local). Rien n'est écrit dans le dépôt.
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const [email, password, firstName, wing, agentId] = process.argv.slice(2);
if (!email || !password || !firstName || !["dev", "video"].includes(wing) || !agentId) {
  console.error("Usage : node scripts/create-account.mjs <email> <mot-de-passe> <prénom> <dev|video> <agent_id>");
  process.exit(1);
}

const WING_OF = { maxime: "dev", adrien: "video" };
if (!(agentId in WING_OF) || WING_OF[agentId] !== wing) {
  console.error("agent_id doit être « maxime » (aile dev) ou « adrien » (aile video), avec l'aile correspondante.");
  process.exit(1);
}

let url = process.env.SUPABASE_URL;
let key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  let out = "";
  try {
    out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {}
  const get = (k) => out.match(new RegExp(`^${k}="?(.*?)"?$`, "m"))?.[1];
  url ||= get("API_URL");
  key ||= get("SERVICE_ROLE_KEY");
}

if (!url || !key) {
  console.error("URL ou clé service_role introuvable : lance `npx supabase start`, ou définis SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (error) {
  console.error("Création de l'utilisateur impossible :", error.message);
  process.exit(1);
}
const ins = await admin.from("accounts").insert({ user_id: data.user.id, first_name: firstName, wing, agent_id: agentId });
if (ins.error) {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error("Création de la ligne accounts impossible :", ins.error.message);
  process.exit(1);
}
console.log(`Compte créé : ${email} (${firstName}, aile ${wing}, agent ${agentId}), id ${data.user.id}`);
