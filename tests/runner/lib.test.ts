import { describe, expect, it, vi } from 'vitest';
import { reportSchema } from '../../src/data/missions';
import type { Classification, Question } from '../../runner/scripts/lib.mjs';
import {
  branchName,
  eventArgs,
  finishArgs,
  parseConnectors,
  parseTriage,
  planConnectors,
  pgJsonLength,
  prBody,
  readReport,
  rpc,
  run,
  type RunDeps,
} from '../../runner/scripts/lib.mjs';

const env = { SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_ANON_KEY: 'anon-key' };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Faux système de fichiers en mémoire. */
function memFs(files: Record<string, string> = {}) {
  const store = new Map(Object.entries(files));
  return {
    store,
    readFileSync: (p: string) => {
      const v = store.get(p);
      if (v === undefined) throw Object.assign(new Error(`ENOENT ${p}`), { code: 'ENOENT' });
      return v;
    },
    writeFileSync: (p: string, data: string) => void store.set(p, data),
    appendFileSync: (p: string, data: string) => void store.set(p, (store.get(p) ?? '') + data),
  };
}

function deps(over: Partial<RunDeps> & { files?: Record<string, string> } = {}) {
  const fs = memFs(over.files);
  const out: string[] = [];
  const d: RunDeps = {
    env: {
      MISSION_ID: '0123456789abcdef',
      MISSION_TOKEN: 'secret-token',
      ...env,
      GITHUB_OUTPUT: '/gh/output',
      ...over.env,
    },
    fetchFn: over.fetchFn ?? (vi.fn() as unknown as typeof fetch),
    fs,
    execFile: over.execFile ?? vi.fn(async () => ({ stdout: '', stderr: '' })),
    log: (line: string) => void out.push(line),
    now: over.now ?? (() => 1_000_000),
  };
  return { d, fs, out };
}

describe('rpc', () => {
  it('rpc posts to /rest/v1/rpc/<fn> with apikey and throws the Postgres message on 400', async () => {
    const ok = vi.fn(async () => jsonResponse(200, { a: 1 }));
    await expect(rpc(env, 'mission_brief', { p_id: 'i', p_token: 't' }, ok)).resolves.toEqual({ a: 1 });
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/mission_brief');
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.apikey).toBe('anon-key');
    expect(headers.Authorization).toBe('Bearer anon-key');
    expect(headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body as string)).toEqual({ p_id: 'i', p_token: 't' });

    const bad = vi.fn(async () =>
      jsonResponse(400, { code: 'P0001', message: 'Cette mission a déjà été triée.' }),
    );
    await expect(rpc(env, 'mission_triage', {}, bad)).rejects.toThrow('Cette mission a déjà été triée.');

    const empty = vi.fn(async () => jsonResponse(204, undefined));
    await expect(rpc(env, 'mission_event', {}, empty)).resolves.toBeNull();

    const crash = vi.fn(async () => new Response('<html>oops</html>', { status: 502 }));
    await expect(rpc(env, 'mission_event', {}, crash)).rejects.toThrow(/502/);
  });
});

describe('parseTriage', () => {
  it('parseTriage accepts JSON wrapped in prose and code fences', () => {
    const text = [
      'Voici mon tri {pas du json} :',
      '```json',
      '{"size": "petite", "lead": "noah", "reason": "Une page {simple}", "cahier": "- faire \\"ça\\""}',
      '```',
      'Bonne journée {"size":"grosse"}',
    ].join('\n');
    expect(parseTriage(text)).toEqual({
      size: 'petite',
      lead: 'noah',
      reason: 'Une page {simple}',
      cahier: '- faire "ça"',
    });
  });

  it('parseTriage falls back to grosse/« tri impossible » on invalid JSON, unknown size or unknown lead', () => {
    const fallback = { size: 'grosse', lead: 'lea', reason: 'tri impossible', cahier: '' };
    expect(parseTriage('')).toEqual(fallback);
    expect(parseTriage('pas de json ici')).toEqual(fallback);
    expect(parseTriage('{"size": "petite", "lead": ')).toEqual(fallback);
    expect(parseTriage('{"size": "enorme", "lead": "lea", "reason": "x", "cahier": ""}')).toEqual(fallback);
    expect(parseTriage('{"size": "petite", "lead": "maxime", "reason": "x", "cahier": ""}')).toEqual(fallback);
    expect(parseTriage('[1, 2]')).toEqual(fallback);
    expect(parseTriage(null as unknown as string)).toEqual(fallback);
  });

  it('parseTriage reads a very short question (≤ 120, one line) or a short message (≤ 160)', () => {
    expect(parseTriage(JSON.stringify({ question: 'Visuel seul\n  ou page codée ?' }))).toEqual({ question: 'Visuel seul ou page codée ?' });
    expect((parseTriage(JSON.stringify({ question: 'q'.repeat(300) })) as Question).question).toHaveLength(120);
    expect(parseTriage('{"question": "   "}')).toEqual({ size: 'grosse', lead: 'lea', reason: 'tri impossible', cahier: '' });
    const t = parseTriage(JSON.stringify({ size: 'petite', lead: 'lea', reason: 'r', cahier: 'c', message: 'm'.repeat(400) })) as Classification;
    expect(t.message).toHaveLength(160);
    // un classement l'emporte sur une question glissée à côté
    expect(parseTriage('{"size":"petite","lead":"lea","question":"x ?"}')).toEqual({ size: 'petite', lead: 'lea', reason: '', cahier: '' });
  });

  it('parseTriage caps reason at 500 and cahier at 4000 characters', () => {
    const t = parseTriage(
      JSON.stringify({ size: 'correction', lead: 'jules', reason: 'r'.repeat(900), cahier: 'c'.repeat(9000) }),
    ) as Classification;
    expect(t.size).toBe('correction');
    expect(t.reason.length).toBe(500);
    expect(t.reason.endsWith('…')).toBe(true);
    expect(t.cahier.length).toBe(4000);
    const missing = parseTriage('{"size": "petite", "lead": "lea"}');
    expect(missing).toEqual({ size: 'petite', lead: 'lea', reason: '', cahier: '' });
  });
});

describe('branchName', () => {
  it('branchName: « Page « mes vidéos » pour les pilotes ! » → lea/page-mes-videos-pour-les-pilotes-<id6>, ≤ 40 + suffix', () => {
    expect(branchName('lea', 'Page « mes vidéos » pour les pilotes !', 'abcdef123456')).toBe(
      'lea/page-mes-videos-pour-les-pilotes-abcdef',
    );
    const long = branchName('noah', 'Ajouter un très long écran de réglages avancés pour tout le monde', 'f00ba7-x');
    const slug = long.slice('noah/'.length, -'-f00ba7'.length);
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(long.endsWith('-f00ba7')).toBe(true);
    expect(branchName('jules', '!!! ???', '123456789')).toBe('jules/mission-123456');
  });
});

describe('readReport', () => {
  it('readReport: missing file → failure report; short capped at 280', () => {
    const fs = memFs();
    const missing = readReport('/w/report.json', 0, fs, () => 65_400);
    expect(missing.report.failure).toBe('compte rendu absent');
    expect(missing.report.duration_s).toBe(65);
    expect(missing.short).toBe('compte rendu absent');
    expect(reportSchema.safeParse(missing.report).success).toBe(true);

    fs.store.set('/w/bad.json', '{ pas du json');
    expect(readReport('/w/bad.json', 0, fs, () => 0).report.failure).toBe('compte rendu absent');

    fs.store.set('/w/report.json', JSON.stringify({ summary: 's'.repeat(1000), files: ['a.ts'], to_verify: [] }));
    const r = readReport('/w/report.json', 10_000, fs, () => 20_000);
    expect(r.short.length).toBe(280);
    expect(r.short.endsWith('…')).toBe(true);
    expect(r.report).toEqual({ summary: 's'.repeat(1000), files: ['a.ts'], to_verify: [], duration_s: 10 });
  });

  it('readReport uses an explicit short and clamps every field to reportSchema', () => {
    const fs = memFs({
      '/r.json': JSON.stringify({
        short: 'Page ajoutée',
        summary: 'x'.repeat(5000),
        files: [...Array.from({ length: 150 }, (_, i) => `f${i}`), 'y'.repeat(400), 42, null],
        to_verify: Array.from({ length: 80 }, () => 'v'.repeat(700)),
        failure: 'z'.repeat(3000),
        duration_s: -5,
        extra: 'ignored',
      }),
    });
    const { report, short } = readReport('/r.json', 0, fs, () => 3_000);
    expect(short).toBe('Page ajoutée');
    expect(reportSchema.safeParse(report).success).toBe(true);
    expect(report.summary.length).toBe(2000);
    expect(report.files.length).toBeLessThanOrEqual(100);
    expect(report.to_verify.every((v: string) => v.length <= 500)).toBe(true);
    expect(report.failure?.length).toBe(2000);
    expect(report.duration_s).toBe(3);
    expect('extra' in report).toBe(false);
    expect(pgJsonLength(report)).toBeLessThanOrEqual(20000);
  });

  it('readReport keeps the Postgres jsonb text form ≤ 20000 even with escapes', () => {
    const fs = memFs({
      '/r.json': JSON.stringify({
        summary: '\u0001'.repeat(2000),
        files: Array.from({ length: 100 }, () => '"'.repeat(300)),
        to_verify: Array.from({ length: 50 }, () => '\n'.repeat(500)),
      }),
    });
    const { report } = readReport('/r.json', 0, fs, () => 0);
    expect(reportSchema.safeParse(report).success).toBe(true);
    expect(pgJsonLength(report)).toBeLessThanOrEqual(20000);
    expect(report.summary).not.toContain('\u0000');
  });

  it('pgJsonLength matches the jsonb::text separators', () => {
    expect(pgJsonLength({ a: 1, b: ['x', 'y'] })).toBe('{"a": 1, "b": ["x", "y"]}'.length);
    expect(pgJsonLength({})).toBe(2);
  });
});

describe('finishArgs', () => {
  const report = { summary: 'ok', files: [], to_verify: [], duration_s: 1 };

  it('sanitizes URLs, PR number and short before mission_finish', () => {
    const a = finishArgs('m', 't', {
      ok: true,
      prNumber: '42',
      prUrl: 'https://github.com/Blamax23/ARWebsite/pull/42',
      previewUrl: 'https://ar-preview.vercel.app',
      report,
      short: 'court',
    });
    expect(a).toEqual({
      p_id: 'm',
      p_token: 't',
      p_ok: true,
      p_report: report,
      p_short: 'court',
      p_pr_number: 42,
      p_pr_url: 'https://github.com/Blamax23/ARWebsite/pull/42',
      p_preview_url: 'https://ar-preview.vercel.app',
    });

    const b = finishArgs('m', 't', {
      ok: false,
      prNumber: 'abc',
      prUrl: 'http://github.com/x',
      previewUrl: 'javascript:alert(1)',
      report,
      short: 's'.repeat(400),
    });
    expect(b.p_pr_number).toBeNull();
    expect(b.p_pr_url).toBeNull();
    expect(b.p_preview_url).toBeNull();
    expect(b.p_short.length).toBe(280);
    expect(b.p_ok).toBe(false);

    const c = finishArgs('m', 't', { ok: true, prUrl: 'https://gitlab.com/x', previewUrl: '', report, short: '' });
    expect(c.p_pr_url).toBeNull();
    expect(c.p_preview_url).toBeNull();
    expect(c.p_pr_number).toBeNull();
  });
});

describe('eventArgs', () => {
  it('caps the event text to 1..200 characters with « … »', () => {
    expect(eventArgs('m', 't', 'lea', '  lit le code  ')).toEqual({
      p_id: 'm',
      p_token: 't',
      p_agent: 'lea',
      p_text: 'lit le code',
    });
    const long = eventArgs('m', 't', 'lea', 'é'.repeat(500)).p_text;
    expect(long.length).toBe(200);
    expect(long.endsWith('…')).toBe(true);
    expect(eventArgs('m', 't', 'lea', '   ').p_text).toBe('…');
    expect(eventArgs('m', 't', 'lea', '😀'.repeat(150)).p_text).not.toMatch(/[\uD800-\uDBFF]…$/);
  });
});

describe('run (qg.mjs)', () => {
  it('masks the token at startup', async () => {
    const { d, out } = deps({ fetchFn: vi.fn(async () => jsonResponse(204, undefined)) });
    await run(['event', 'lea', 'lit le code'], d);
    expect(out[0]).toBe('::add-mask::secret-token');
  });

  it('brief writes brief.json and the GitHub outputs', async () => {
    const brief = {
      what: 'Page « mes vidéos » pour les pilotes !',
      urgent: false,
      state: 'en_cours',
      author_agent: 'lea',
      project: { id: 'adrille-rallye', name: 'Adrille Rallye', repo: 'Blamax23/ARWebsite', default_branch: 'main' },
      size: 'petite',
      lead: 'lea',
      cahier: 'faire la page',
    };
    const fetchFn = vi.fn(async () => jsonResponse(200, brief));
    const { d, fs } = deps({ fetchFn });
    expect(await run(['brief'], d)).toBe(0);
    expect(JSON.parse(fs.store.get('brief.json')!)).toMatchObject(brief);
    expect(fs.store.get('/gh/output')).toBe(
      'repo=Blamax23/ARWebsite\ndefault_branch=main\nlead=lea\nbranch=lea/page-mes-videos-pour-les-pilotes-012345\n',
    );
  });

  it('brief in triage mode (no lead, no repo) leaves branch empty', async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse(200, {
        what: 'x\ny',
        project: { id: 's', name: 'S', repo: null, default_branch: 'main' },
        lead: null,
      }),
    );
    const { d, fs } = deps({ fetchFn });
    expect(await run(['brief'], d)).toBe(0);
    expect(fs.store.get('/gh/output')).toBe('repo=\ndefault_branch=main\nlead=\nbranch=\n');
  });

  it('event sends the capped text and never fails the step', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(400, { code: 'P0001', message: 'Agent inconnu.' }));
    const { d, out } = deps({ fetchFn });
    expect(await run(['event', 'bob', 'x'.repeat(300)], d)).toBe(0);
    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_text.length).toBe(200);
    expect(out.some((l) => l.startsWith('::warning::') && l.includes('Agent inconnu.'))).toBe(true);
  });

  it('triage parses the Claude output, calls mission_triage and writes next.json', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, [{ id: 'next-id', token: 'next-token' }]));
    const { d, fs } = deps({
      fetchFn,
      files: { '/out.txt': 'Tri : {"size":"petite","lead":"noah","reason":"simple","cahier":"c"}' },
    });
    expect(await run(['triage', '/out.txt'], d)).toBe(0);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/rpc\/mission_triage$/);
    expect(JSON.parse(init.body as string)).toEqual({
      p_id: '0123456789abcdef',
      p_token: 'secret-token',
      p_size: 'petite',
      p_lead: 'noah',
      p_reason: 'simple',
      p_cahier: 'c',
    });
    expect(JSON.parse(fs.store.get('next.json')!)).toEqual({ id: 'next-id', token: 'next-token' });
  });

  it('triage: a question calls mission_ask while questions are left, and starts nothing', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, null));
    const { d, fs } = deps({
      fetchFn,
      files: { '/out.txt': '{"question":"Visuel ou page codée ?"}', 'brief.json': JSON.stringify({ questions_left: 2 }) },
    });
    expect(await run(['triage', '/out.txt'], d)).toBe(0);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/rpc\/mission_ask$/);
    expect(JSON.parse(init.body as string)).toEqual({ p_id: '0123456789abcdef', p_token: 'secret-token', p_question: 'Visuel ou page codée ?' });
    expect(fs.store.get('next.json')).toBe('null');
  });

  it('triage: a question with no question left falls back to the grosse triage', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, []));
    const { d } = deps({
      fetchFn,
      files: { '/out.txt': '{"question":"Encore une ?"}', 'brief.json': JSON.stringify({ questions_left: 0 }) },
    });
    expect(await run(['triage', '/out.txt'], d)).toBe(0);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/rpc\/mission_triage$/);
    expect(JSON.parse(init.body as string)).toMatchObject({ p_size: 'grosse', p_reason: 'tri impossible' });
  });

  it('triage passes the short message to mission_triage', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, []));
    const { d } = deps({
      fetchFn,
      files: { '/out.txt': '{"size":"correction","lead":"lea","reason":"r","cahier":"c","message":"Compris, je confie à Léa."}' },
    });
    expect(await run(['triage', '/out.txt'], d)).toBe(0);
    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_message).toBe('Compris, je confie à Léa.');
  });

  it('triage on a missing file uses the fallback; RPC failure exits non-zero', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, []));
    const { d, fs } = deps({ fetchFn });
    expect(await run(['triage', '/dev/null-missing'], d)).toBe(0);
    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toMatchObject({ p_size: 'grosse', p_lead: 'lea', p_reason: 'tri impossible', p_cahier: '' });
    expect(fs.store.get('next.json')).toBe('null');

    const failing = deps({
      fetchFn: vi.fn(async () => jsonResponse(400, { code: 'P0001', message: 'Cette mission a déjà été triée.' })),
    });
    expect(await run(['triage', '/x'], failing.d)).not.toBe(0);
    expect(failing.out.some((l) => l.includes('Cette mission a déjà été triée.'))).toBe(true);
  });

  it('finish reads the report, sanitizes and writes next.json', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, [{ id: 'n2', token: 'k2' }]));
    const { d, fs } = deps({
      fetchFn,
      now: () => 50_000,
      files: {
        'brief.json': JSON.stringify({ started_at: 20_000 }),
        'report.json': JSON.stringify({ summary: 'fait', files: ['a'], to_verify: ['b'] }),
      },
    });
    expect(await run(['finish', 'ok', '7', 'https://github.com/o/r/pull/7', 'http://insecure'], d)).toBe(0);
    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body).toEqual({
      p_id: '0123456789abcdef',
      p_token: 'secret-token',
      p_ok: true,
      p_report: { summary: 'fait', files: ['a'], to_verify: ['b'], duration_s: 30 },
      p_short: 'fait',
      p_pr_number: 7,
      p_pr_url: 'https://github.com/o/r/pull/7',
      p_preview_url: null,
    });
    expect(JSON.parse(fs.store.get('next.json')!)).toEqual({ id: 'n2', token: 'k2' });
  });

  it('finish fail without report sends a failure report; RPC failure exits non-zero', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, []));
    const { d } = deps({ fetchFn });
    expect(await run(['finish', 'fail'], d)).toBe(0);
    const body = JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.p_ok).toBe(false);
    expect(body.p_report.failure).toBe('compte rendu absent');
    expect(body.p_pr_url).toBeNull();

    const failing = deps({ fetchFn: vi.fn(async () => jsonResponse(400, { message: 'pas en cours' })) });
    expect(await run(['finish', 'fail'], failing.d)).not.toBe(0);
  });

  it('next dispatches the queued mission through gh (no shell) after masking its token', async () => {
    const execFile = vi.fn(async () => ({ stdout: '', stderr: '' }));
    const { d, out } = deps({
      execFile,
      env: { GITHUB_REPOSITORY: 'Blamax23/qg-runner' },
      files: { 'next.json': JSON.stringify({ id: 'n3', token: 'tok3' }) },
    });
    expect(await run(['next'], d)).toBe(0);
    expect(out).toContain('::add-mask::tok3');
    expect(execFile).toHaveBeenCalledWith('gh', [
      'workflow',
      'run',
      'mission.yml',
      '--repo',
      'Blamax23/qg-runner',
      '-f',
      'mission_id=n3',
      '-f',
      'token=tok3',
      '-f',
      'mode=dev',
    ]);
  });

  it('next with an empty, null or missing next.json does nothing', async () => {
    const cases: Record<string, string>[] = [{ 'next.json': '' }, { 'next.json': 'null' }, { 'next.json': '[]' }, {}];
    for (const files of cases) {
      const execFile = vi.fn(async () => ({ stdout: '', stderr: '' }));
      const { d } = deps({ execFile, files });
      expect(await run(['next'], d)).toBe(0);
      expect(execFile).not.toHaveBeenCalled();
    }
  });

  it('unknown command or missing env exits non-zero', async () => {
    const { d } = deps();
    expect(await run(['nope'], d)).not.toBe(0);
    const noEnv = deps({ env: { MISSION_TOKEN: '' } });
    expect(await run(['brief'], noEnv.d)).not.toBe(0);
  });
});

describe('review fixes', () => {
  it('R6: finish ok without report.json keeps ok only with a valid PR URL', async () => {
    const call = async (argv: string[]) => {
      const fetchFn = vi.fn(async () => jsonResponse(200, []));
      const { d } = deps({ fetchFn });
      expect(await run(argv, d)).toBe(0);
      return JSON.parse((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    };
    const withPr = await call(['finish', 'ok', '7', 'https://github.com/o/r/pull/7']);
    expect(withPr.p_ok).toBe(true);
    expect(withPr.p_report.failure).toBe('compte rendu absent');
    const noPr = await call(['finish', 'ok']);
    expect(noPr.p_ok).toBe(false);
    expect(noPr.p_report.failure).toBe('compte rendu absent');
    const badPr = await call(['finish', 'ok', '7', 'http://evil/x']);
    expect(badPr.p_ok).toBe(false);
    expect(readReport('/none', 0, memFs(), () => 0).missing).toBe(true);
  });

  it('replaces lone surrogates with « � »', () => {
    expect(eventArgs('m', 't', 'lea', 'a\uD800b\uDC00c').p_text).toBe('a�b�c');
    expect((parseTriage('{"size":"petite","lead":"lea","reason":"x\\ud800","cahier":""}') as Classification).reason).toBe('x�');
  });

  it('parseTriage stays fast on pathological input (capped at 200000 characters)', () => {
    const t0 = Date.now();
    expect((parseTriage('{'.repeat(1_000_000)) as Classification).reason).toBe('tri impossible');
    expect((parseTriage('{"a":"'.repeat(100_000)) as Classification).reason).toBe('tri impossible');
    expect(Date.now() - t0).toBeLessThan(3000);
    const late = ' '.repeat(200_001) + '{"size":"petite","lead":"lea"}';
    expect((parseTriage(late) as Classification).reason).toBe('tri impossible');
  });

  it('parseTriage skips envelopes without size and lead', () => {
    const text = '{"type":"system","session":"x"}\n{"size":"correction","lead":"jules","reason":"r","cahier":"c"}';
    expect(parseTriage(text)).toEqual({ size: 'correction', lead: 'jules', reason: 'r', cahier: 'c' });
    expect((parseTriage('{"type":"system"}') as Classification).reason).toBe('tri impossible');
    expect((parseTriage('{"type":"x"} {"size":"enorme","lead":"lea"}') as Classification).reason).toBe('tri impossible');
  });
});

describe('prBody / qg.mjs pr-body', () => {
  const brief = {
    what: 'Ajouter un export CSV\nsur la page des résultats',
    size: 'petite',
    lead: 'noah',
    triage_reason: 'Un composant et une route.',
    started_at: 1_000_000,
  };
  const report = {
    summary: 'Export CSV ajouté.',
    files: ['src/export.ts', 'a`b.ts'],
    to_verify: ['Ouvrir la page et cliquer sur Exporter'],
  };

  it('includes the request, the triage size and reason, the duration and the report', () => {
    const body = prBody({ brief, report, now: 1_000_000 + 754_000 });
    expect(body).toContain('Mission du QG, travail de Noah.');
    expect(body).toContain('## Demande');
    expect(body).toContain('> Ajouter un export CSV\n> sur la page des résultats');
    expect(body).toContain('Taille : petite');
    expect(body).toContain('Un composant et une route.');
    expect(body).toContain('Durée : 12 min 34 s');
    expect(body).toContain('Export CSV ajouté.');
    expect(body).toContain("- `a'b.ts`");
    expect(body).toContain('- [ ] Ouvrir la page et cliquer sur Exporter');
    expect(body).toContain("Cette PR n'est jamais fusionnée automatiquement.");
  });

  it('survives missing or malformed brief and report', () => {
    const body = prBody({ brief: null, report: 'x', now: 0 });
    expect(body).toContain('_Compte rendu absent._');
    expect(body).not.toContain('## Demande');
    expect(body).not.toContain('Durée');
    expect(body).toContain('Mission du QG.');
  });

  it('bounds untrusted text', () => {
    const body = prBody({ brief: { ...brief, what: 'w'.repeat(5000), triage_reason: 'r'.repeat(5000) }, report, now: 1_000_000 });
    expect(body).not.toContain('w'.repeat(2001));
    expect(body).not.toContain('r'.repeat(501));
    expect(body).toContain('Durée : 0 s');
  });

  it('pr-body <fichier> reads brief.json and report.json and writes the body', async () => {
    const { d, fs } = deps({
      files: { 'brief.json': JSON.stringify(brief), 'report.json': JSON.stringify(report) },
      now: () => 1_000_000 + 65_000,
    });
    expect(await run(['pr-body', '/tmp/pr-body.md'], d)).toBe(0);
    const body = fs.store.get('/tmp/pr-body.md')!;
    expect(body).toContain('Durée : 1 min 5 s');
    expect(body).toContain('Taille : petite');
    expect(body.endsWith('\n')).toBe(true);
    expect(await run(['pr-body'], d)).not.toBe(0);
  });

  it('pr-body falls back to the LEAD env when brief.json is missing', async () => {
    const { d, fs } = deps({ env: { LEAD: 'jules' } });
    expect(await run(['pr-body', 'out.md'], d)).toBe(0);
    expect(fs.store.get('out.md')).toContain('Mission du QG, travail de Jules.');
  });
});

describe('connecteurs', () => {
  const vercel = {
    tool: 'vercel', secret: 'QG_TOOL_VERCEL', access: 'lecture', agents: ['lea', 'maxime'],
    server: { type: 'http', url: 'https://mcp.example.com/vercel', headers: { Authorization: 'Bearer ${SECRET}' } },
  };
  const notion = {
    tool: 'notion', secret: 'QG_TOOL_NOTION', access: 'ecriture', agents: ['lea'],
    server: { type: 'stdio', command: 'npx', args: ['-y', 'serveur-notion@1.2.3'], env: { NOTION_TOKEN: '${SECRET}' } },
  };

  it('parseConnectors keeps valid entries and explains the rejected ones', () => {
    const { connectors, invalid } = parseConnectors({
      connectors: [
        vercel,
        notion,
        { ...vercel },
        { ...vercel, tool: 'x', secret: 'TOKEN' },
        { ...vercel, tool: 'y', secret: 'QG_TOOL_Y', agents: ['nina'] },
        { ...vercel, tool: 'z', secret: 'QG_TOOL_Z', server: { type: 'http', url: 'http://pas-https' } },
        { ...notion, tool: 'w', secret: 'QG_TOOL_W', server: { type: 'stdio', command: '/bin/sh -c x' } },
      ],
    });
    expect(connectors.map((c) => c.tool)).toEqual(['vercel', 'notion']);
    expect(invalid).toEqual([
      'vercel : doublon',
      'x : secret invalide (QG_TOOL_…)',
      'y : agents parmi maxime, lea, noah, jules',
      'z : url https invalide',
      'w : command invalide',
    ]);
    expect(parseConnectors(null)).toEqual({ connectors: [], invalid: [] });
  });

  it('planConnectors: agent only, secret required, write access never in dev, ${SECRET} substituted', () => {
    const list = parseConnectors({ connectors: [vercel, notion] }).connectors;
    const env = { QG_TOOL_VERCEL: 'v-secret', QG_TOOL_NOTION: 'n-secret' };
    const triage = planConnectors(list, 'lea', 'triage', env);
    expect(triage.tools).toEqual(['mcp__vercel', 'mcp__notion']);
    expect(triage.servers).toEqual({
      vercel: { type: 'http', url: 'https://mcp.example.com/vercel', headers: { Authorization: 'Bearer v-secret' } },
      notion: { command: 'npx', args: ['-y', 'serveur-notion@1.2.3'], env: { NOTION_TOKEN: 'n-secret' } },
    });
    expect(planConnectors(list, 'lea', 'dev', env).seen).toEqual(['vercel']);
    expect(planConnectors(list, 'jules', 'triage', env).tools).toEqual([]);
    const noSecret = planConnectors(list, 'lea', 'triage', { QG_TOOL_VERCEL: '  ' });
    expect(noSecret).toMatchObject({ tools: [], seen: [], missing: ['vercel', 'notion'] });
  });

  it('connectors command writes the MCP file (mode 600), sets outputs and reports to the QG', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, null));
    const { d, fs } = deps({
      fetchFn,
      env: { RUNNER_TEMP: '/tmp/r', GITHUB_OUTPUT: '/gh/output', QG_TOOL_VERCEL: 'v-secret' },
      files: { 'connectors.json': JSON.stringify({ connectors: [vercel, notion] }) },
    });
    expect(await run(['connectors', 'lea', 'dev'], d)).toBe(0);
    expect(JSON.parse(fs.store.get('/tmp/r/qg-mcp.json')!).mcpServers.vercel.headers.Authorization).toBe('Bearer v-secret');
    expect(fs.store.get('/gh/output')).toBe('mcp_config=/tmp/r/qg-mcp.json\nmcp_tools=mcp__vercel\n');
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/rpc\/mission_connectors$/);
    expect(JSON.parse(init.body as string)).toMatchObject({ p_seen: ['vercel'], p_missing: [] });
  });

  it('connectors command with nothing to plug writes nothing, reports nothing, never fails', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(500, { message: 'x' }));
    const { d, fs } = deps({ fetchFn, env: { GITHUB_OUTPUT: '/gh/output' }, files: { 'connectors.json': '{"connectors": []}' } });
    expect(await run(['connectors', 'maxime', 'triage'], d)).toBe(0);
    expect(fs.store.get('/gh/output')).toBe('mcp_config=\nmcp_tools=\n');
    expect(fetchFn).not.toHaveBeenCalled();
    const failing = deps({
      fetchFn,
      env: { GITHUB_OUTPUT: '/gh/output' },
      files: { 'connectors.json': JSON.stringify({ connectors: [vercel] }) },
    });
    expect(await run(['connectors', 'maxime', 'triage'], failing.d)).toBe(0);
    expect(failing.out.some((l) => l.startsWith('::warning::'))).toBe(true);
  });
});
