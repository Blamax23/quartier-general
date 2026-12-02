import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConnectors, type Connector } from '../../runner/scripts/lib.mjs';

const ROOT = join(__dirname, '..', '..');
const RUNNER = join(ROOT, 'runner');
const WORKFLOW = join(RUNNER, '.github', 'workflows', 'mission.yml');
const CLAUDE_ACTION = join(RUNNER, '.github', 'actions', 'claude', 'action.yml');

const REQUIRED = [
  '.github/workflows/mission.yml',
  '.github/actions/claude/action.yml',
  'agents/maxime.md',
  'agents/lea.md',
  'agents/noah.md',
  'agents/jules.md',
  'README.md',
  'scripts/qg.mjs',
  'scripts/lib.mjs',
  'connectors.json',
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const read = (path: string) => readFileSync(path, 'utf8');

/** Jobs de premier niveau sous `jobs:` (indentation de 2 espaces), texte brut de chacun. */
function jobs(yaml: string): Record<string, string> {
  const body = yaml.slice(yaml.indexOf('\njobs:\n') + 1);
  const out: Record<string, string> = {};
  let name = '';
  for (const line of body.split('\n').slice(1)) {
    const m = /^ {2}([a-z_-]+):\s*$/.exec(line);
    if (m) name = m[1];
    if (name) out[name] = `${out[name] ?? ''}${line}\n`;
  }
  return out;
}

/** Contenu des blocs `run: |` (lignes plus indentées que la clé). */
function runBlocks(yaml: string): string[] {
  const lines = yaml.split('\n');
  const blocks: string[] = [];
  lines.forEach((line, i) => {
    const m = /^(\s*)(?:- )?run:\s*(.*)$/.exec(line);
    if (!m) return;
    if (!m[2].startsWith('|') && !m[2].startsWith('>')) {
      blocks.push(m[2]);
      return;
    }
    const indent = m[1].length;
    const block: string[] = [];
    for (const next of lines.slice(i + 1)) {
      if (next.trim() && next.length - next.trimStart().length <= indent) break;
      block.push(next);
    }
    blocks.push(block.join('\n'));
  });
  return blocks;
}

describe('runner/ (dépôt qg-runner)', () => {
  it('runner files exist; no secret value in runner/ (only ${{ secrets.* }} references)', () => {
    for (const file of REQUIRED) expect(statSync(join(RUNNER, file)).isFile(), file).toBe(true);

    const files = [...walk(RUNNER), join(ROOT, 'README.md')];
    const secretPatterns = [
      /gh[pousr]_[A-Za-z0-9]{20,}/,
      /github_pat_[A-Za-z0-9_]{20,}/,
      /sk-ant-[A-Za-z0-9_-]{10,}/,
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./,
      /sbp_[A-Za-z0-9]{20,}/,
      /service_role\s*[:=]\s*\S{20,}/,
    ];
    for (const file of files) {
      const text = read(file);
      for (const pattern of secretPatterns) expect(pattern.test(text), `${relative(ROOT, file)} ${pattern}`).toBe(false);
      for (const m of text.matchAll(/secrets\.[A-Za-z_]+/g)) {
        const at = m.index ?? 0;
        const before = text.slice(Math.max(0, at - 8), at);
        // Toute mention de secrets.X dans un YAML est une référence `${{ secrets.X }}`.
        if (file.endsWith('.yml')) expect(before, `${relative(ROOT, file)} ${m[0]}`).toMatch(/\$\{\{\s*$/);
      }
    }

    // Les secrets attendus sont référencés, et uniquement eux.
    const yaml = read(WORKFLOW);
    const names = new Set([...yaml.matchAll(/\$\{\{\s*secrets\.([A-Z_]+)\s*\}\}/g)].map((m) => m[1]));
    expect([...names].sort()).toEqual(
      ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'QG_APP_ID', 'QG_APP_PRIVATE_KEY', 'SUPABASE_ANON_KEY', 'SUPABASE_URL'].sort(),
    );
    expect(read(CLAUDE_ACTION)).not.toMatch(/secrets\./);
  });

  it('mission.yml has timeout-minutes 10 (triage) and 45 (dev) and never pushes to the default branch', () => {
    const yaml = read(WORKFLOW);
    const all = jobs(yaml);
    expect(Object.keys(all).sort()).toEqual(['dev', 'prepare', 'publish', 'triage']);
    expect(all.triage).toMatch(/^ {4}timeout-minutes: 10$/m);
    expect(all.dev).toMatch(/^ {4}timeout-minutes: 45$/m);
    expect(all.triage).toMatch(/if: inputs\.mode == 'triage'/);
    expect(all.dev).toMatch(/if: inputs\.mode == 'dev'/);
    expect(all.prepare).toMatch(/if: inputs\.mode == 'dev'/);
    expect(yaml).toMatch(/^on:\n {2}workflow_dispatch:/m);
    expect(yaml).toMatch(/^ {4}inputs:\n(?:.*\n)*? {6}mission_id:/m);
    expect(yaml).not.toMatch(/^concurrency:/m);

    // Pas de push ailleurs que sur la branche de la mission, jamais sur la branche par défaut.
    const pushes = yaml.split('\n').filter((line) => /\bgit\b.*\bpush\b/.test(line));
    expect(pushes.length).toBeGreaterThan(0);
    for (const line of pushes) {
      expect(line).toMatch(/"refs\/heads\/\$BRANCH:refs\/heads\/\$BRANCH"|"HEAD:refs\/heads\/\$BRANCH"/);
      expect(line).not.toMatch(/DEFAULT_BRANCH|\bmain\b|\bmaster\b/);
    }
    // Garde explicite : la branche de travail n'est jamais la branche par défaut.
    expect(yaml).toMatch(/\[ "\$BRANCH" = "\$DEFAULT_BRANCH" \]/);
    expect(yaml).toMatch(/gh pr create[^\n]*--base "\$DEFAULT_BRANCH"/);
    // Claude ne pousse pas lui-même.
    expect(yaml).not.toMatch(/Bash\(git push/);

    // Rattrapage en cas d'échec ou d'annulation.
    expect(all.triage).toMatch(/if: failure\(\) \|\| cancelled\(\)/);
    expect(all.triage).toMatch(/qg\.mjs" triage \/dev\/null/);
    expect(all.publish).toMatch(/if: failure\(\) \|\| cancelled\(\)/);
    expect(all.publish).toMatch(/qg\.mjs" finish fail/);

    // Aucune expression GitHub dans les scripts shell : tout passe par env:.
    for (const block of runBlocks(yaml)) expect(block).not.toMatch(/\$\{\{/);
    for (const block of runBlocks(read(CLAUDE_ACTION))) expect(block).not.toMatch(/\$\{\{/);
    // Le jeton de mission n'est lu qu'à travers env: et masqué en premier.
    expect(yaml).toMatch(/MISSION_TOKEN: \$\{\{ inputs\.token \}\}/);
    for (const job of Object.values(all)) {
      const firstStep = job.split(/\n {6}- /)[1] ?? '';
      expect(firstStep).toMatch(/::add-mask::\$MISSION_TOKEN/);
    }
    // Le job où Claude exécute du code ne voit jamais la clé de l'application GitHub.
    expect(all.dev).not.toMatch(/QG_APP_PRIVATE_KEY|QG_APP_ID|create-github-app-token/);
    expect(all.dev).toMatch(/needs: prepare/);
    // Le texte de la demande ne circule que par brief.json.
    expect(yaml).not.toMatch(/outputs\.(what|cahier)|\.what\b|\.cahier\b/);
  });

  it('removes the project .claude/ settings before Claude runs and keeps them out of the patch', () => {
    const all = jobs(read(WORKFLOW));
    for (const job of [all.triage, all.prepare]) {
      expect(job).toMatch(/rm -rf \.claude \.mcp\.json/);
      // La suppression a lieu après la récupération du projet, avant Claude.
      const checkout = job.indexOf('repository: ${{');
      const removal = job.indexOf('rm -rf .claude');
      expect(checkout).toBeGreaterThan(-1);
      expect(removal).toBeGreaterThan(checkout);
    }
    expect(all.triage.indexOf('rm -rf .claude')).toBeLessThan(all.triage.indexOf('uses: ./.qg-runner/claude'));
    expect(all.dev).toMatch(/':\(exclude\)\.claude'/);
    expect(all.dev).toMatch(/':\(exclude\)\.mcp\.json'/);
  });

  it('publish checks the patch before minting the write token', () => {
    const publish = jobs(read(WORKFLOW)).publish;
    const verify = publish.indexOf('id: verify');
    const write = publish.indexOf('id: app_write');
    expect(verify).toBeGreaterThan(-1);
    expect(write).toBeGreaterThan(verify);
    const step = publish.slice(verify, write);
    // Taille, .github/ (chemins anciens et nouveaux) et binaires : checkPatch (lib.mjs, testé à part).
    expect(step).toMatch(/qg\.mjs" check-patch "\$patch"/);
    expect(step).toMatch(/apply --check "\$patch"/);
    expect(step).toMatch(/qg\.mjs" refuse /);
    // Dépôt et base revalidés dans publish.
    expect(publish).toMatch(/\^\[0-9a-f\]\{40\}\$/);
    expect(publish).toMatch(/owner: \$\{\{ steps\.guard\.outputs\.owner \}\}/);
    expect(publish).toContain('Vérifications lancées pendant le développement (non garanties)');
    // Budget unique pour les vérifications du dépôt.
    const dev = jobs(read(WORKFLOW)).dev;
    expect(dev).toMatch(/budget=600/);
    // Jamais de `timeout 0` : budget épuisé = script sauté.
    expect(dev).toMatch(/budget dépassé/);
    expect(dev).toMatch(/-le 0/);
    // Chaque appel à timeout passe par une variable vérifiée > 0, installation comprise.
    expect(dev).not.toMatch(/timeout "\$\(left\)"/);
    for (const m of dev.matchAll(/timeout "\$(\w+)"/g)) expect(dev).toContain(`[ "$${m[1]}" -le 0 ]`);
  });

  it('records a French failure reason (no change, patch over 20 MB) in the trusted publish job', () => {
    const all = jobs(read(WORKFLOW));
    // Le job dev ne laisse qu'un marqueur vide ; le motif est écrit par publish, avant finish fail.
    expect(all.dev).toMatch(/: > "\$RUNNER_TEMP\/out\/patch-too-big"/);
    expect(all.dev).not.toMatch(/qg\.mjs" refuse/);
    const publish = all.publish;
    const tooBig = publish.indexOf('qg.mjs" refuse "Modification trop volumineuse (plus de 20 Mo)."');
    const noChange = publish.indexOf('qg.mjs" refuse "Aucune modification produite."');
    const rebuilt = publish.indexOf('Reconstituer brief.json et le compte rendu');
    const fail = publish.indexOf('qg.mjs" finish fail');
    expect(tooBig).toBeGreaterThan(rebuilt);
    expect(noChange).toBeGreaterThan(rebuilt);
    expect(fail).toBeGreaterThan(tooBig);
    expect(fail).toBeGreaterThan(noChange);
    expect(publish.slice(publish.lastIndexOf('- name:', tooBig), tooBig)).toMatch(/patch-too-big/);
    // refuse écrit report.json dans le dossier QG : celui que lit finish.
    expect(publish.slice(publish.lastIndexOf('- name:', tooBig), tooBig)).toMatch(/cd "\$RUNNER_TEMP\/qg"/);
    expect(publish.slice(noChange - 80, noChange)).toMatch(/cd "\$RUNNER_TEMP\/qg"/);
  });

  it('PR body is built by qg.mjs pr-body from the brief read by prepare (no outputs, no inline text)', () => {
    const all = jobs(read(WORKFLOW));
    expect(all.prepare).toMatch(/name: brief\n/);
    expect(all.publish).toMatch(/name: brief\n/);
    const pr = all.publish.slice(all.publish.indexOf('id: pr\n'), all.publish.indexOf('Journal — le lead ouvre la PR'));
    expect(pr).toMatch(/qg\.mjs" pr-body "\$RUNNER_TEMP\/pr-body\.md"/);
    expect(pr).toMatch(/--body-file pr-body\.md/);
    expect(pr).not.toMatch(/node - <</);
    expect(pr).not.toMatch(/report\.(summary|files|to_verify)/);
    expect(read(WORKFLOW)).not.toMatch(/outputs\.(what|size|triage_reason)/);
  });

  it('only runner/.github/actions/claude/action.yml references anthropics/claude-code-action', () => {
    const users = walk(RUNNER).filter((file) => read(file).includes('anthropics/claude-code-action'));
    expect(users.map((file) => relative(RUNNER, file))).toEqual([join('.github', 'actions', 'claude', 'action.yml')]);
    const action = read(CLAUDE_ACTION);
    expect(action).toMatch(/using: composite/);
    expect(action).toMatch(/uses: anthropics\/claude-code-action@v1/);
    expect(action).toMatch(/claude_code_oauth_token: /);
    expect(action).toMatch(/--max-turns/);
    expect(action).toMatch(/--allowedTools/);
  });

  it('agent personas are in French and state their contract', () => {
    const maxime = read(join(RUNNER, 'agents', 'maxime.md'));
    expect(maxime).toMatch(/[Dd]ans le doute : grosse/);
    expect(maxime).toMatch(/donnée/);
    for (const word of ['migration', 'authentification', 'paiement', 'dépendance', 'plusieurs écrans', 'sans dépôt']) {
      expect(maxime).toContain(word);
    }
    for (const key of ['"size"', '"lead"', '"reason"', '"cahier"']) expect(maxime).toContain(key);
    for (const name of ['lea', 'noah', 'jules']) {
      const text = read(join(RUNNER, 'agents', `${name}.md`));
      for (const key of ['summary', 'files', 'to_verify', 'failure']) expect(text, `${name} ${key}`).toContain(key);
      expect(text).toMatch(/branche par défaut/);
      expect(text).toMatch(/\(QG\) : /);
    }
  });

  it('connectors: valid catalog; each connector step declares exactly its secrets; write access never reaches dev', () => {
    const { connectors, invalid } = parseConnectors(JSON.parse(read(join(RUNNER, 'connectors.json'))));
    expect(invalid).toEqual([]);
    const yaml = read(WORKFLOW);
    const all = jobs(yaml);
    const step = (job: string, name: string) => {
      const found = all[job].split('\n      - name: ').find((st) => st.startsWith(name));
      expect(found, `étape « ${name} » absente du job ${job}`).toBeDefined();
      return found!;
    };
    const declared = (text: string) => [...text.matchAll(/(QG_TOOL_[A-Z0-9_]+): \$\{\{ secrets\.(QG_TOOL_[A-Z0-9_]+) \}\}/g)].map((m) => {
      expect(m[1]).toBe(m[2]);
      return m[1];
    });
    const wanted = (pick: (c: Connector) => boolean) => connectors.filter(pick).map((c) => c.secret).sort();

    const triage = step('triage', "Connecteurs de l'agent de Maxime");
    expect(declared(triage).sort()).toEqual(wanted((c) => c.agents.includes('maxime')));
    expect(triage).toMatch(/qg\.mjs" connectors maxime triage/);
    const dev = step('dev', 'Connecteurs du lead');
    expect(declared(dev).sort()).toEqual(wanted((c) => c.access === 'lecture' && c.agents.some((a) => a !== 'maxime')));
    expect(dev).toMatch(/qg\.mjs" connectors "\$LEAD" dev/);
    for (const c of connectors.filter((x) => x.access === 'ecriture')) expect(all.dev).not.toContain(c.secret);

    // aucun secret de connecteur ailleurs que dans ces deux étapes
    const elsewhere = yaml.replace(triage, '').replace(dev, '');
    expect(elsewhere).not.toMatch(/secrets\.QG_TOOL_/);
    // la config (qui contient les secrets) est passée à Claude puis effacée, dans les deux jobs
    for (const job of ['triage', 'dev']) {
      expect(all[job]).toMatch(/mcp_config: \$\{\{ steps\.connectors\.outputs\.mcp_config \}\}/);
      expect(step(job, 'Effacer la config des connecteurs')).toMatch(/if: always\(\)[\s\S]*rm -f "\$RUNNER_TEMP\/qg-mcp\.json"/);
    }
    // Claude n'utilise que les serveurs MCP fournis par le QG
    expect(read(CLAUDE_ACTION)).toMatch(/--strict-mcp-config/);
  });
});
