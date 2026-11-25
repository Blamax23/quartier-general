import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { checkPatch, patchPaths, patchTouchesGithub, run, type RunDeps } from '../../runner/scripts/lib.mjs';

// Correctifs réels produits par git, comme dans le job dev (`git add -A` puis `git diff --cached --binary`).
const dirs: string[] = [];
afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.hooksPath=/dev/null', ...args], {
    cwd,
    encoding: 'utf8',
  });
}

/** Dépôt avec `base` committé, puis `change` appliqué ; renvoie le correctif. */
function makePatch(base: Record<string, string>, change: (root: string) => void, diffArgs: string[] = []): string {
  const root = mkdtempSync(join(tmpdir(), 'qg-patch-'));
  dirs.push(root);
  git(root, 'init', '-q');
  for (const [path, content] of Object.entries(base)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  change(root);
  git(root, 'add', '-A');
  return git(root, 'diff', '--cached', '--binary', ...diffArgs, 'HEAD');
}

const write = (root: string, path: string, content: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
const move = (root: string, from: string, to: string) => {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  git(root, 'mv', from, to);
};
const owners = '* @blamax23\n'.repeat(5);

describe('patchTouchesGithub (correctifs réels)', () => {
  it('accepte une modification ordinaire', () => {
    const patch = makePatch({ 'src/a.ts': 'a\n' }, (r) => write(r, 'src/a.ts', 'b\n'));
    expect(patchPaths(patch)).toContain('src/a.ts');
    expect(patchTouchesGithub(patch)).toBe(false);
    expect(checkPatch(patch)).toBeNull();
  });

  it('refuse un ajout sous .github/', () => {
    const patch = makePatch({ 'a.txt': 'a\n' }, (r) => write(r, '.github/workflows/x.yml', 'on: push\n'));
    expect(patchTouchesGithub(patch)).toBe(true);
  });

  it('refuse une suppression sous .github/, même d’un fichier vide', () => {
    expect(patchTouchesGithub(makePatch({ '.github/CODEOWNERS': owners }, (r) => git(r, 'rm', '-q', '.github/CODEOWNERS')))).toBe(true);
    expect(patchTouchesGithub(makePatch({ '.github/empty': '' }, (r) => git(r, 'rm', '-q', '.github/empty')))).toBe(true);
  });

  it('refuse un renommage hors de .github/ (seul le nouveau chemin apparaît dans --numstat)', () => {
    const patch = makePatch({ '.github/CODEOWNERS': owners }, (r) => move(r, '.github/CODEOWNERS', 'owners'));
    expect(patch).toMatch(/rename from \.github\/CODEOWNERS/);
    expect(patchPaths(patch)).toEqual(expect.arrayContaining(['.github/CODEOWNERS', 'owners']));
    expect(patchTouchesGithub(patch)).toBe(true);
    expect(checkPatch(patch)).toMatch(/\.github/);
  });

  it('refuse un renommage vers .github/', () => {
    const patch = makePatch({ 'docs/owners': owners }, (r) => move(r, 'docs/owners', '.github/CODEOWNERS'));
    expect(patch).toMatch(/rename to \.github\/CODEOWNERS/);
    expect(patchTouchesGithub(patch)).toBe(true);
  });

  it('refuse une copie depuis ou vers .github/', () => {
    const fromGithub = makePatch(
      { '.github/CODEOWNERS': owners },
      (r) => write(r, 'copie', owners),
      ['-C', '--find-copies-harder'],
    );
    expect(fromGithub).toMatch(/copy from \.github\/CODEOWNERS/);
    expect(patchPaths(fromGithub)).toContain('.github/CODEOWNERS');
    expect(patchTouchesGithub(fromGithub)).toBe(true);

    const toGithub = makePatch({ 'docs/owners': owners }, (r) => write(r, '.github/CODEOWNERS', owners), ['-C', '--find-copies-harder']);
    expect(toGithub).toMatch(/copy to \.github\/CODEOWNERS/);
    expect(patchTouchesGithub(toGithub)).toBe(true);
  });

  it('lit les chemins entre guillemets contenant des espaces', () => {
    const name = '.github/mon "fichier" à moi.yml';
    const patch = makePatch({ 'a.txt': 'a\n' }, (r) => write(r, name, 'x\n'));
    expect(patch).toContain('"b/.github/mon \\"fichier\\" \\303\\240 moi.yml"');
    expect(patchPaths(patch)).toContain(name);
    expect(patchTouchesGithub(patch)).toBe(true);

    const renamed = makePatch({ '.github/mon "fichier" à moi.yml': owners }, (r) => move(r, name, 'dehors "x" é.txt'));
    expect(patchPaths(renamed)).toEqual(expect.arrayContaining([name, 'dehors "x" é.txt']));
    expect(patchTouchesGithub(renamed)).toBe(true);
  });

  it('lit les chemins non quotés contenant des espaces', () => {
    const patch = makePatch({ '.github/my file.yml': 'a\n' }, (r) => git(r, 'rm', '-q', '.github/my file.yml'));
    expect(patch).toContain('diff --git a/.github/my file.yml b/.github/my file.yml');
    expect(patchTouchesGithub(patch)).toBe(true);
    const ok = makePatch({ 'my file.yml': 'a\n' }, (r) => write(r, 'my file.yml', 'b\n'));
    expect(patchTouchesGithub(ok)).toBe(false);
  });

  it('ignore la casse et les dossiers .github imbriqués', () => {
    expect(patchTouchesGithub('diff --git a/.GitHub/x b/.GitHub/x\nnew file mode 100644\n')).toBe(true);
    expect(patchTouchesGithub('diff --git a/pkg/.github/x b/pkg/.github/x\nnew file mode 100644\n')).toBe(true);
  });

  it('lit aussi un correctif « traditionnel » sans en-tête git', () => {
    expect(patchTouchesGithub('--- a/.github/x\t2026-01-01\n+++ b/.github/x\t2026-01-01\n@@ -1 +1 @@\n-a\n+b\n')).toBe(true);
  });
});

describe('correctifs en fins de ligne CRLF', () => {
  const crlf = (patch: string) => patch.replace(/\n/g, '\r\n');

  it('refuse un ajout sous .github/ en CRLF', () => {
    const patch = crlf(makePatch({ 'a.txt': 'a\n' }, (r) => write(r, '.github/x', 'x\n')));
    expect(patch).toContain('diff --git a/.github/x b/.github/x\r\n');
    expect(patchPaths(patch)).toContain('.github/x');
    expect(patchPaths(patch).some((p) => p.includes('\r'))).toBe(false);
    expect(patchTouchesGithub(patch)).toBe(true);
    expect(checkPatch(patch)).toMatch(/\.github/);
  });

  it('refuse un renommage hors de .github/ en CRLF', () => {
    const patch = crlf(makePatch({ '.github/CODEOWNERS': owners }, (r) => move(r, '.github/CODEOWNERS', 'owners')));
    expect(patch).toContain('rename from .github/CODEOWNERS\r\n');
    expect(patchTouchesGithub(patch)).toBe(true);
    expect(checkPatch(patch)).toMatch(/\.github/);
  });

  it('refuse un chemin entre guillemets en CRLF', () => {
    const patch = crlf(makePatch({ 'a.txt': 'a\n' }, (r) => write(r, '.github/mon "x" é.yml', 'x\n')));
    expect(patchPaths(patch)).toContain('.github/mon "x" é.yml');
    expect(patchTouchesGithub(patch)).toBe(true);
  });

  it('refuse un marqueur binaire en CRLF', () => {
    const patch = crlf(makePatch({ 'a.txt': 'a\n' }, (r) => writeFileSync(join(r, 'img.bin'), Buffer.from([0, 1, 2, 255]))));
    expect(patch).toContain('GIT binary patch\r\n');
    expect(checkPatch(patch)).toMatch(/binaire/);
    expect(checkPatch('diff --git a/x b/x\r\nBinary files a/x and b/x differ\r\n')).toMatch(/binaire/);
    // Retours chariot isolés aussi.
    expect(checkPatch('diff --git a/x b/x\rGIT binary patch\r')).toMatch(/binaire/);
  });

  it('un correctif CRLF ordinaire reste accepté', () => {
    const patch = crlf(makePatch({ 'src/a.ts': 'a\n' }, (r) => write(r, 'src/a.ts', 'b\n')));
    expect(patchPaths(patch)).toContain('src/a.ts');
    expect(checkPatch(patch)).toBeNull();
  });
});

describe('checkPatch', () => {
  it('refuse les fichiers binaires', () => {
    const patch = makePatch({ 'a.txt': 'a\n' }, (r) => writeFileSync(join(r, 'img.bin'), Buffer.from([0, 1, 2, 255])));
    expect(patch).toMatch(/GIT binary patch/);
    expect(checkPatch(patch)).toMatch(/binaire/);
    expect(checkPatch('diff --git a/x b/x\nBinary files a/x and b/x differ\n')).toMatch(/binaire/);
  });

  it('refuse un correctif de plus de 20 Mo', () => {
    expect(checkPatch(`diff --git a/x b/x\n${'+'.repeat(20_000_001)}`)).toMatch(/20 Mo/);
  });
});

describe('qg.mjs check-patch / refuse', () => {
  function deps(files: Record<string, string>) {
    const store = new Map(Object.entries(files));
    const out: string[] = [];
    const d: RunDeps = {
      env: {},
      fetchFn: (() => Promise.reject(new Error('pas de réseau'))) as unknown as typeof fetch,
      fs: {
        readFileSync: (path: string) => {
          const value = store.get(path);
          if (value === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
          return value;
        },
        writeFileSync: (path: string, data: string) => void store.set(path, data),
        appendFileSync: (path: string, data: string) => void store.set(path, (store.get(path) ?? '') + data),
      },
      execFile: async () => ({}),
      log: (line: string) => void out.push(line),
      now: () => 0,
    };
    return { d, store, out };
  }

  it('accepte un correctif sain sans toucher au compte rendu', async () => {
    const { d, store } = deps({ 'p.patch': 'diff --git a/src/a b/src/a\n--- a/src/a\n+++ b/src/a\n@@ -1 +1 @@\n-a\n+b\n' });
    expect(await run(['check-patch', 'p.patch'], d)).toBe(0);
    expect(store.has('report.json')).toBe(false);
  });

  it('refuse un renommage hors de .github/ et écrit le motif dans le compte rendu', async () => {
    const patch = 'diff --git a/.github/CODEOWNERS b/owners\nsimilarity index 100%\nrename from .github/CODEOWNERS\nrename to owners\n';
    const { d, store, out } = deps({
      'p.patch': patch,
      'report.json': JSON.stringify({ summary: 'Fait.', files: ['owners'], to_verify: [] }),
    });
    expect(await run(['check-patch', 'p.patch'], d)).toBe(1);
    const report = JSON.parse(store.get('report.json') ?? '{}');
    expect(report.failure).toMatch(/Correctif refusé.*\.github/);
    expect(report.summary).toBe('Fait.');
    expect(out.join('\n')).toMatch(/::error::Correctif refusé/);
  });

  it('un correctif illisible est refusé, compte rendu créé s’il manque', async () => {
    const { d, store } = deps({});
    expect(await run(['check-patch', 'absent.patch'], d)).toBe(1);
    const report = JSON.parse(store.get('report.json') ?? '{}');
    expect(report).toMatchObject({ summary: expect.stringMatching(/Correctif refusé/), files: [], to_verify: [] });
  });

  it('refuse <texte> écrit le motif dans le compte rendu (MISSION_REPORT respecté)', async () => {
    const { d, store } = deps({});
    d.env.MISSION_REPORT = 'r.json';
    expect(await run(['refuse', 'Correctif refusé : il ne s’applique pas.'], d)).toBe(0);
    expect(JSON.parse(store.get('r.json') ?? '{}').failure).toBe('Correctif refusé : il ne s’applique pas.');
  });
});
