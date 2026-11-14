// Serveur uniquement : ne jamais importer depuis un composant client (le jeton GitHub ne doit pas fuiter).
export type Dispatch = (input: { missionId: string; token: string; mode: 'triage' | 'dev' }) => Promise<boolean>;

export function createDispatch(env: NodeJS.ProcessEnv = process.env, fetchFn: typeof fetch = fetch): Dispatch {
  return async ({ missionId, token, mode }) => {
    const ghToken = env.QG_GITHUB_DISPATCH_TOKEN;
    if (!ghToken) return false;
    const repo = env.QG_RUNNER_REPO ?? 'Blamax23/qg-runner';
    try {
      const res = await fetchFn(`https://api.github.com/repos/${repo}/actions/workflows/mission.yml/dispatches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ref: 'main', inputs: { mission_id: missionId, token, mode } }),
      });
      return res.status === 204;
    } catch {
      return false;
    }
  };
}
