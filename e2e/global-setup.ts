import { adminClient, createTestUser, deleteLeftoverTestUsers, localEnv, prepareSlate } from "../tests/support/testUsers";

// Crée un utilisateur jetable `qg-test-*` (compte « maxime ») dans le Supabase local ;
// identifiants transmis par l'environnement du processus uniquement, supprimés en fin de run.
export default async function globalSetup() {
  const admin = adminClient(localEnv());
  await prepareSlate(admin);
  const user = await createTestUser(admin, { agentId: "maxime", firstName: "Maxime", wing: "dev" });
  process.env.E2E_EMAIL = user.email;
  process.env.E2E_PASSWORD = user.password;
  return async () => {
    await deleteLeftoverTestUsers(admin);
    delete process.env.E2E_EMAIL;
    delete process.env.E2E_PASSWORD;
  };
}
