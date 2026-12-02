// Bibliothèque du runner QG : Node 22, aucune dépendance npm.
// Toutes les E/S passent par des dépendances injectables (fetchFn, fs, execFile) pour les tests.
// Les bornes de la base (0002_missions.sql) et de reportSchema (src/data/missions.ts) sont
// appliquées ici : un appel refusé laisserait la mission bloquée « en_cours ».

export const SIZES = ['correction', 'petite', 'grosse'];
export const LEADS = ['lea', 'noah', 'jules'];

export const LIMITS = {
  event: 200,
  reason: 500,
  cahier: 4000,
  short: 280,
  reportText: 20000,
  summary: 2000,
  files: 100,
  file: 300,
  toVerify: 50,
  toVerifyItem: 500,
  failure: 2000,
  slug: 40,
  /** Discussion sur la fiche du CEO : question très courte, message court (0006_conversation.sql). */
  question: 120,
  message: 160,
};

const TRIAGE_FALLBACK = { size: 'grosse', lead: 'lea', reason: 'tri impossible', cahier: '' };
const MISSING_REPORT = 'compte rendu absent';
/** Bornes du balayage du tri : texte lu et caractères parcourus au total (jamais quadratique). */
const TRIAGE_MAX_INPUT = 200000;
const TRIAGE_SCAN_BUDGET = 2000000;

/** Retire les NUL et remplace les demi-substituts isolés par « � » (refusés par Postgres). */
function clean(value) {
  return String(value).toWellFormed().replace(/\u0000/g, '');
}

/** Coupe à `max` unités UTF-16 avec « … », sans couper une paire de substitution. */
export function truncate(value, max) {
  const text = clean(value);
  if (text.length <= max) return text;
  let cut = text.slice(0, max - 1);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** Appel RPC Supabase (REST) ; lève le message Postgres si statut ≥ 400. */
export async function rpc(env, fn, args, fetchFn = fetch) {
  const base = String(env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  const key = String(env.SUPABASE_ANON_KEY ?? '');
  const res = await fetchFn(`${base}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (res.status >= 400) {
    const message = data && typeof data.message === 'string' ? data.message : `HTTP ${res.status}`;
    throw Object.assign(new Error(`${fn} : ${message}`), { status: res.status, code: data?.code });
  }
  return data;
}

/** Tous les objets JSON équilibrés du texte, dans l'ordre (chaînes et échappements respectés). */
function* jsonObjects(text) {
  let budget = TRIAGE_SCAN_BUDGET;
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      if (--budget < 0) return;
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) {
        try {
          const value = JSON.parse(text.slice(start, i + 1));
          if (value && typeof value === 'object' && !Array.isArray(value)) yield value;
        } catch {
          // pas du JSON : on essaie l'accolade suivante
        }
        break;
      }
    }
  }
}

/** Texte d'une ligne : espaces normalisés, borné ; vide si ce n'est pas une chaîne. */
function line(value, max) {
  return typeof value === 'string' ? truncate(value.replace(/\s+/g, ' ').trim(), max) : '';
}

/**
 * Tri de Maxime : premier objet JSON du texte. Soit une question très courte
 * (`{"question": "…"}`), soit un classement (`size`, `lead`, `reason`, `cahier`, et un
 * `message` court facultatif) ; sinon repli « grosse / tri impossible ».
 */
export function parseTriage(text) {
  if (typeof text !== 'string') return { ...TRIAGE_FALLBACK };
  for (const obj of jsonObjects(text.slice(0, TRIAGE_MAX_INPUT))) {
    // Une question n'a ni taille ni lead : la mission attendra la réponse de l'auteur.
    if (!Object.hasOwn(obj, 'size') && !Object.hasOwn(obj, 'lead') && Object.hasOwn(obj, 'question')) {
      const question = line(obj.question, LIMITS.question);
      if (question) return { question };
      return { ...TRIAGE_FALLBACK };
    }
    // Les enveloppes (ex. {"type":"system"}) sans size ni lead sont ignorées.
    if (!Object.hasOwn(obj, 'size') || !Object.hasOwn(obj, 'lead')) continue;
    if (!SIZES.includes(obj.size) || !LEADS.includes(obj.lead)) return { ...TRIAGE_FALLBACK };
    const t = {
      size: obj.size,
      lead: obj.lead,
      reason: typeof obj.reason === 'string' ? truncate(obj.reason, LIMITS.reason) : '',
      cahier: typeof obj.cahier === 'string' ? truncate(obj.cahier, LIMITS.cahier) : '',
    };
    const message = line(obj.message, LIMITS.message);
    return message ? { ...t, message } : t;
  }
  return { ...TRIAGE_FALLBACK };
}

/* ---------- connecteurs (runner/connectors.json) ---------- */

/** Agents réels qui peuvent recevoir un connecteur. */
export const CONNECTOR_AGENTS = ['maxime', 'lea', 'noah', 'jules'];
const SECRET_PLACEHOLDER = '${SECRET}';
const isStringMap = (v) =>
  v !== null && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, x]) => /^[A-Za-z0-9_-]{1,64}$/.test(k) && typeof x === 'string');

/** Motif de rejet d'une entrée du catalogue, ou null si elle est valide. */
function connectorProblem(c) {
  if (!c || typeof c !== 'object') return 'entrée invalide';
  if (typeof c.tool !== 'string' || !/^[a-z0-9-]{1,40}$/.test(c.tool)) return 'tool invalide';
  if (typeof c.secret !== 'string' || !/^QG_TOOL_[A-Z0-9_]{1,40}$/.test(c.secret)) return `${c.tool} : secret invalide (QG_TOOL_…)`;
  if (c.access !== 'lecture' && c.access !== 'ecriture') return `${c.tool} : access doit valoir lecture ou ecriture`;
  if (!Array.isArray(c.agents) || c.agents.length === 0 || !c.agents.every((a) => CONNECTOR_AGENTS.includes(a))) {
    return `${c.tool} : agents parmi ${CONNECTOR_AGENTS.join(', ')}`;
  }
  const s = c.server;
  if (!s || typeof s !== 'object') return `${c.tool} : server manquant`;
  if (s.type === 'stdio') {
    if (typeof s.command !== 'string' || !/^[A-Za-z0-9._-]{1,40}$/.test(s.command)) return `${c.tool} : command invalide`;
    if (s.args !== undefined && (!Array.isArray(s.args) || s.args.length > 30 || !s.args.every((a) => typeof a === 'string'))) {
      return `${c.tool} : args invalides`;
    }
    if (s.env !== undefined && !isStringMap(s.env)) return `${c.tool} : env invalide`;
  } else if (s.type === 'http') {
    if (typeof s.url !== 'string' || !/^https:\/\/[^\s]+$/.test(s.url)) return `${c.tool} : url https invalide`;
    if (s.headers !== undefined && !isStringMap(s.headers)) return `${c.tool} : headers invalides`;
  } else {
    return `${c.tool} : server.type doit valoir stdio ou http`;
  }
  return null;
}

/** Catalogue lu : entrées valides (sans doublon d'outil) et motifs des entrées écartées. */
export function parseConnectors(json) {
  const list = json && Array.isArray(json.connectors) ? json.connectors : [];
  const connectors = [];
  const invalid = [];
  const seen = new Set();
  for (const c of list) {
    const problem = connectorProblem(c) ?? (seen.has(c.tool) ? `${c.tool} : doublon` : null);
    if (problem) invalid.push(problem);
    else {
      seen.add(c.tool);
      connectors.push(c);
    }
  }
  if (json && !Array.isArray(json.connectors)) invalid.push('connectors.json : liste « connectors » absente');
  return { connectors, invalid };
}

/** Remplace ${SECRET} dans une chaîne, un tableau ou un dictionnaire de chaînes. */
function withSecret(value, secret) {
  if (typeof value === 'string') return value.split(SECRET_PLACEHOLDER).join(secret);
  if (Array.isArray(value)) return value.map((v) => withSecret(v, secret));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withSecret(v, secret)]));
  return value;
}

/**
 * Connecteurs d'un agent pour un job : seuls ceux qui lui sont attribués, jamais un connecteur en
 * écriture dans le job dev (Claude y exécute du code influencé par la demande), et seulement si
 * leur secret est présent. Renvoie la config MCP, les outils à autoriser, et ce qui est branché
 * (`seen`) ou attendu sans secret (`missing`).
 */
export function planConnectors(connectors, agent, job, env) {
  const servers = {};
  const tools = [];
  const seen = [];
  const missing = [];
  for (const c of connectors) {
    if (!c.agents.includes(agent)) continue;
    if (job === 'dev' && c.access !== 'lecture') continue;
    const secret = String(env[c.secret] ?? '').trim();
    if (!secret) {
      missing.push(c.tool);
      continue;
    }
    const { type, ...rest } = c.server;
    servers[c.tool] = type === 'http' ? { type: 'http', ...withSecret(rest, secret) } : withSecret(rest, secret);
    tools.push(`mcp__${c.tool}`);
    seen.push(c.tool);
  }
  return { servers, tools, seen, missing };
}

/** Branche de travail : `${lead}/${slug}-${id6}`, slug ASCII minuscule ≤ 40 caractères. */
export function branchName(lead, what, missionId) {
  const slug =
    String(what)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, LIMITS.slug)
      .replace(/-+$/, '') || 'mission';
  return `${lead}/${slug}-${String(missionId).slice(0, 6)}`;
}

/** Longueur de `jsonb::text` (séparateurs « , » et « : » de Postgres). */
export function pgJsonLength(value) {
  const text = (v) => {
    if (Array.isArray(v)) return `[${v.map(text).join(', ')}]`;
    if (v && typeof v === 'object') {
      return `{${Object.entries(v)
        .filter(([, x]) => x !== undefined)
        .map(([k, x]) => `${JSON.stringify(k)}: ${text(x)}`)
        .join(', ')}}`;
    }
    return JSON.stringify(v);
  };
  return text(value).length;
}

function stringList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x) => typeof x === 'string')
    .slice(0, maxItems)
    .map((x) => truncate(x, maxLength));
}

/** Rétrécit le compte rendu jusqu'à tenir dans la borne jsonb de la base. */
function fitReport(report) {
  while (pgJsonLength(report) > LIMITS.reportText) {
    if (report.files.length > 0 && report.files.length >= report.to_verify.length) report.files.pop();
    else if (report.to_verify.length > 0) report.to_verify.pop();
    else if (report.failure && report.failure.length > 1) report.failure = truncate(report.failure, Math.floor(report.failure.length / 2));
    else report.summary = truncate(report.summary, Math.floor(report.summary.length / 2));
  }
  return report;
}

/** Lit le report.json écrit par Claude, le complète (duration_s) et le borne à reportSchema. */
export function readReport(path, startedAt, fs, now = Date.now) {
  const duration_s = Math.max(0, Math.round((now() - startedAt) / 1000)) || 0;
  let raw = null;
  try {
    raw = JSON.parse(String(fs.readFileSync(path, 'utf8')));
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      report: { summary: MISSING_REPORT, files: [], to_verify: [], failure: MISSING_REPORT, duration_s },
      short: MISSING_REPORT,
      missing: true,
    };
  }
  const report = {
    summary: typeof raw.summary === 'string' ? truncate(raw.summary, LIMITS.summary) : '',
    files: stringList(raw.files, LIMITS.files, LIMITS.file),
    to_verify: stringList(raw.to_verify, LIMITS.toVerify, LIMITS.toVerifyItem),
    duration_s,
  };
  if (typeof raw.failure === 'string' && raw.failure.trim()) report.failure = truncate(raw.failure, LIMITS.failure);
  fitReport(report);
  const shortSource =
    typeof raw.short === 'string' && raw.short.trim() ? raw.short : report.summary || report.failure || '';
  return { report, short: truncate(shortSource.trim(), LIMITS.short), missing: false };
}

/** Paramètres de mission_finish, bornés aux contraintes de la base. */
export function finishArgs(id, token, { ok, prNumber, prUrl, previewUrl, report, short }) {
  const n = Number.parseInt(String(prNumber ?? ''), 10);
  const url = (value, pattern) => {
    const text = typeof value === 'string' ? value.trim() : '';
    return pattern.test(text) && !/\s/.test(text) ? clean(text) : null;
  };
  return {
    p_id: id,
    p_token: token,
    p_ok: ok === true,
    p_report: report,
    p_short: truncate(short ?? '', LIMITS.short),
    p_pr_number: Number.isSafeInteger(n) && n > 0 && n <= 2147483647 && /^\d+$/.test(String(prNumber).trim()) ? n : null,
    p_pr_url: url(prUrl, /^https:\/\/github\.com\//),
    p_preview_url: url(previewUrl, /^https:\/\//),
  };
}

/** Paramètres de mission_event : texte de 1 à 200 caractères. */
export function eventArgs(id, token, agent, text) {
  const t = truncate(String(text ?? '').trim(), LIMITS.event);
  return { p_id: id, p_token: token, p_agent: String(agent ?? ''), p_text: t || '…' };
}

// ——— Contrôle du correctif (job publish, avant tout jeton d'écriture) ———

const PATCH_MAX_BYTES = 20000000;

/** Chemin git entre guillemets (style C : \", \\, \t, \n, octal UTF-8) → texte. */
function unquoteGitPath(quoted) {
  const bytes = [];
  for (let i = 1; i < quoted.length; i++) {
    const ch = quoted[i];
    if (ch === '"') break;
    if (ch !== '\\') {
      bytes.push(...Buffer.from(ch, 'utf8'));
      continue;
    }
    const next = quoted[++i] ?? '';
    const octal = /^[0-7]{3}/.exec(quoted.slice(i, i + 3));
    if (octal) {
      bytes.push(Number.parseInt(octal[0], 8));
      i += 2;
    } else {
      const map = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v' };
      bytes.push(...Buffer.from(map[next] ?? next, 'utf8'));
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

/** Fin de la chaîne entre guillemets commençant à `start` (index du guillemet fermant). */
function closingQuote(text, start) {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '"') return i;
  }
  return text.length;
}

/** Valeur d'un en-tête (« rename from X », « --- a/X ») : guillemets retirés, horodatage ignoré. */
function headerPath(value) {
  if (value.startsWith('"')) return unquoteGitPath(value.slice(0, closingQuote(value, 0) + 1));
  return value.replace(/\t.*$/, '');
}

/** Chemin sans son premier composant (comme `git apply -p1`). */
function stripComponent(path) {
  const at = path.indexOf('/');
  return at === -1 ? path : path.slice(at + 1);
}

/** Chemins candidats de « diff --git a/X b/Y » (toutes les coupures possibles si non quotés). */
function diffGitPaths(rest) {
  if (rest.startsWith('"')) {
    const end = closingQuote(rest, 0);
    const second = rest.slice(end + 1).trimStart();
    return [unquoteGitPath(rest.slice(0, end + 1)), headerPath(second)];
  }
  const quotedSecond = rest.indexOf(' "');
  if (quotedSecond !== -1) return [rest.slice(0, quotedSecond), headerPath(rest.slice(quotedSecond + 1))];
  // « a/x y b/x y » est ambigu : on garde chaque découpe possible (refus plus large, jamais plus étroit).
  const paths = [rest];
  for (let i = rest.indexOf(' '); i !== -1; i = rest.indexOf(' ', i + 1)) paths.push(rest.slice(0, i), rest.slice(i + 1));
  return paths;
}

/**
 * Tous les chemins qu'un correctif peut toucher, anciens et nouveaux : en-têtes `diff --git`,
 * `rename from/to`, `copy from/to`, `---`/`+++` (premier composant a/ ou b/ retiré).
 * Lecture volontairement large : un chemin en trop ne fait que refuser le correctif.
 */
export function patchPaths(text) {
  const paths = new Set();
  const add = (path, strip) => {
    path = String(path ?? '').replace(/\r+$/, '');
    if (!path || path === '/dev/null') return;
    paths.add(path);
    if (strip) paths.add(stripComponent(path));
  };
  // Fins de ligne CRLF ou CR : on lit les deux découpes (LF seul, et CRLF/CR), pour ne rien manquer.
  const source = String(text);
  const lines = new Set([...source.split('\n'), ...source.split(/\r\n|\r|\n/)]);
  for (const raw of lines) {
    const line = raw.replace(/\r+$/, '');
    let m;
    if ((m = /^diff --git ([\s\S]*)$/.exec(line))) diffGitPaths(m[1]).forEach((p) => add(p, true));
    else if ((m = /^(?:rename|copy) (?:from|to) ([\s\S]*)$/.exec(line))) add(headerPath(m[1]), false);
    else if ((m = /^(?:---|\+\+\+) ([\s\S]*)$/.exec(line))) add(headerPath(m[1]), true);
  }
  return [...paths];
}

/** Vrai si un chemin, ancien ou nouveau, passe par un dossier `.github` (casse ignorée). */
export function patchTouchesGithub(text) {
  return patchPaths(text).some((path) =>
    path
      .replace(/\\/g, '/')
      .split('/')
      .some((part) => part.trim().toLowerCase() === '.github'),
  );
}

/** Motif de refus du correctif en français, ou null s'il est acceptable. */
export function checkPatch(text) {
  const patch = String(text);
  if (Buffer.byteLength(patch, 'utf8') > PATCH_MAX_BYTES) return 'Correctif refusé : il dépasse 20 Mo.';
  if (patchTouchesGithub(patch)) return 'Correctif refusé : il touche le dossier .github/ du projet.';
  if (/^(?:GIT binary patch|Binary files [\s\S]*? differ)$/m.test(patch.replace(/\r\n?/g, '\n'))) return 'Correctif refusé : il contient des fichiers binaires.';
  return null;
}

/** Inscrit un motif d'échec dans le compte rendu (créé s'il manque), sans toucher au reste. */
function writeFailure(d, reason) {
  const path = d.env.MISSION_REPORT || 'report.json';
  let report = readJson(d.fs, path);
  if (!report || typeof report !== 'object' || Array.isArray(report)) report = {};
  const text = truncate(reason, LIMITS.failure);
  report.failure = text;
  if (typeof report.summary !== 'string' || !report.summary.trim()) report.summary = truncate(reason, LIMITS.summary);
  if (!Array.isArray(report.files)) report.files = [];
  if (!Array.isArray(report.to_verify)) report.to_verify = [];
  d.fs.writeFileSync(path, JSON.stringify(report));
}

// ——— Corps de la PR (job publish) ———

const LEAD_NAMES = { lea: 'Léa', noah: 'Noah', jules: 'Jules' };

/** Durée lisible en français : « 12 min 34 s » ou « 8 s ». */
function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m} min ${s} s` : `${s} s`;
}

/**
 * Corps de la PR, en Markdown : demande, tri (taille et raison), durée, compte rendu.
 * `brief` et `report` sont lus de fichiers : tout champ absent ou mal typé est ignoré, le texte est borné.
 */
export function prBody({ brief, report, now }) {
  const b = brief && typeof brief === 'object' && !Array.isArray(brief) ? brief : {};
  const r = report && typeof report === 'object' && !Array.isArray(report) ? report : {};
  const text = (value, max) => (typeof value === 'string' ? truncate(value.trim(), max) : '');
  const list = (items, maxItems, max) => stringList(items, maxItems, max);
  const name = LEADS.includes(b.lead) ? LEAD_NAMES[b.lead] : '';

  const lines = [name ? `Mission du QG, travail de ${name}.` : 'Mission du QG.', ''];
  const what = text(b.what, 2000);
  if (what) lines.push('## Demande', '', ...what.split(/\r?\n/).map((l) => (l.trim() ? `> ${l}` : '>')), '');
  const facts = [];
  if (SIZES.includes(b.size)) {
    const reason = text(b.triage_reason, LIMITS.reason).replace(/\s+/g, ' ');
    facts.push(`- Taille : ${b.size}${reason ? ` — ${reason}` : ''}`);
  }
  const started = Number(b.started_at);
  if (Number.isFinite(started) && started > 0) {
    facts.push(`- Durée : ${formatDuration(Math.max(0, Math.round((now - started) / 1000)) || 0)}`);
  }
  if (facts.length) lines.push(...facts, '');
  lines.push('## Compte rendu', '', text(r.summary, LIMITS.summary) || '_Compte rendu absent._', '');
  const files = list(r.files, LIMITS.files, LIMITS.file);
  if (files.length) lines.push('## Fichiers touchés', '', ...files.map((f) => `- \`${f.replace(/[`\r\n]/g, "'")}\``), '');
  const toVerify = list(r.to_verify, LIMITS.files, LIMITS.toVerifyItem);
  if (toVerify.length) lines.push('## À vérifier par un humain', '', ...toVerify.map((t) => `- [ ] ${t.replace(/[\r\n]+/g, ' ')}`), '');
  lines.push('---', `_${name ? `${name} (QG)` : 'QG'}. Cette PR n'est jamais fusionnée automatiquement._`);
  return `${lines.join('\n')}\n`;
}

// ——— CLI (qg.mjs) ———

const BRIEF_FILE = 'brief.json';
const NEXT_FILE = 'next.json';
const CONNECTORS_FILE = 'connectors.json';

function oneLine(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ');
}

function readJson(fs, path) {
  try {
    const text = String(fs.readFileSync(path, 'utf8')).trim();
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function firstRow(rows) {
  const row = Array.isArray(rows) ? rows[0] : rows;
  return row && typeof row.id === 'string' && typeof row.token === 'string' ? { id: row.id, token: row.token } : null;
}

function mission(env) {
  const id = env.MISSION_ID;
  const token = env.MISSION_TOKEN;
  if (!id || !token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new Error('MISSION_ID, MISSION_TOKEN, SUPABASE_URL et SUPABASE_ANON_KEY sont requis.');
  }
  return { id, token };
}

const commands = {
  async brief(_args, d) {
    const { id, token } = mission(d.env);
    const brief = await rpc(d.env, 'mission_brief', { p_id: id, p_token: token }, d.fetchFn);
    if (!brief || typeof brief !== 'object') throw new Error('mission_brief : réponse vide.');
    d.fs.writeFileSync(BRIEF_FILE, `${JSON.stringify({ ...brief, started_at: d.now() }, null, 2)}\n`);
    const lead = LEADS.includes(brief.lead) ? brief.lead : '';
    const outputs = {
      repo: brief.project?.repo ?? '',
      default_branch: brief.project?.default_branch ?? '',
      lead,
      branch: lead ? branchName(lead, brief.what ?? '', id) : '',
    };
    const lines = Object.entries(outputs)
      .map(([k, v]) => `${k}=${oneLine(v)}\n`)
      .join('');
    if (d.env.GITHUB_OUTPUT) d.fs.appendFileSync(d.env.GITHUB_OUTPUT, lines);
    else d.log(lines.trimEnd());
    return 0;
  },

  /** Config MCP de l'agent pour ce job : fichier hors du dépôt, sorties mcp_config et mcp_tools. */
  async connectors([agent, job], d) {
    const { connectors, invalid } = parseConnectors(readJson(d.fs, CONNECTORS_FILE));
    for (const problem of invalid) d.log(`::warning::Connecteur écarté : ${oneLine(problem)}`);
    const plan = CONNECTOR_AGENTS.includes(agent) ? planConnectors(connectors, agent, job, d.env) : { servers: {}, tools: [], seen: [], missing: [] };
    let path = '';
    if (plan.tools.length > 0) {
      path = `${d.env.RUNNER_TEMP || '.'}/qg-mcp.json`;
      d.fs.writeFileSync(path, `${JSON.stringify({ mcpServers: plan.servers })}\n`, { mode: 0o600 });
    }
    d.log(`Connecteurs de ${agent} (${job}) : ${plan.seen.join(', ') || 'aucun'}${plan.missing.length ? ` ; sans secret : ${plan.missing.join(', ')}` : ''}`);
    const lines = `mcp_config=${path}\nmcp_tools=${plan.tools.join(',')}\n`;
    if (d.env.GITHUB_OUTPUT) d.fs.appendFileSync(d.env.GITHUB_OUTPUT, lines);
    else d.log(lines.trimEnd());
    // Le QG affiche l'état réel : un rapport raté ne doit jamais bloquer la mission.
    if (d.env.MISSION_ID && plan.seen.length + plan.missing.length > 0) {
      try {
        const { id, token } = mission(d.env);
        await rpc(d.env, 'mission_connectors', { p_id: id, p_token: token, p_seen: plan.seen, p_missing: plan.missing }, d.fetchFn);
      } catch (err) {
        d.log(`::warning::${oneLine(err instanceof Error ? err.message : err)}`);
      }
    }
    return 0;
  },

  async event([agent, text], d) {
    const { id, token } = mission(d.env);
    try {
      await rpc(d.env, 'mission_event', eventArgs(id, token, agent, text), d.fetchFn);
    } catch (err) {
      // Un événement est décoratif : il ne doit jamais faire échouer le travail.
      d.log(`::warning::${oneLine(err instanceof Error ? err.message : err)}`);
    }
    return 0;
  },

  async triage([file], d) {
    const { id, token } = mission(d.env);
    let text = '';
    try {
      text = file ? String(d.fs.readFileSync(file, 'utf8')) : '';
    } catch {
      text = '';
    }
    let t = parseTriage(text);
    if (t.question) {
      // Plus de question permise : il faut trier, et la question devient le repli.
      const left = Number(readJson(d.fs, BRIEF_FILE)?.questions_left);
      if (Number.isFinite(left) && left > 0) {
        await rpc(d.env, 'mission_ask', { p_id: id, p_token: token, p_question: t.question }, d.fetchFn);
        d.fs.writeFileSync(NEXT_FILE, JSON.stringify(null));
        return 0;
      }
      t = { ...TRIAGE_FALLBACK };
    }
    const args = { p_id: id, p_token: token, p_size: t.size, p_lead: t.lead, p_reason: t.reason, p_cahier: t.cahier };
    if (t.message) args.p_message = t.message;
    const rows = await rpc(d.env, 'mission_triage', args, d.fetchFn);
    d.fs.writeFileSync(NEXT_FILE, JSON.stringify(firstRow(rows)));
    return 0;
  },

  async finish([status, prNumber, prUrl, previewUrl], d) {
    const { id, token } = mission(d.env);
    const started = Number(readJson(d.fs, BRIEF_FILE)?.started_at);
    const startedAt = Number.isFinite(started) ? started : d.now();
    const { report, short, missing } = readReport(d.env.MISSION_REPORT || 'report.json', startedAt, d.fs, d.now);
    const args = finishArgs(id, token, { ok: status === 'ok', prNumber, prUrl, previewUrl, report, short });
    // Ruling R6 : sans compte rendu, « ok » n'est cru que si une PR valide a été ouverte.
    if (missing && args.p_pr_url === null) args.p_ok = false;
    const rows = await rpc(d.env, 'mission_finish', args, d.fetchFn);
    d.fs.writeFileSync(NEXT_FILE, JSON.stringify(firstRow(rows)));
    return 0;
  },

  /** Contrôle du correctif : 0 s'il est acceptable ; sinon motif dans le compte rendu et 1. */
  async 'check-patch'([file], d) {
    let text = null;
    try {
      text = String(d.fs.readFileSync(file ?? '', 'utf8'));
    } catch {
      text = null;
    }
    const reason = text === null ? 'Correctif refusé : correctif illisible.' : checkPatch(text);
    if (!reason) {
      d.log('Correctif accepté.');
      return 0;
    }
    writeFailure(d, reason);
    d.log(`::error::${oneLine(reason)}`);
    return 1;
  },

  /** Écrit le corps de la PR dans <fichier>, à partir de brief.json et du compte rendu. */
  async 'pr-body'([file], d) {
    if (!file) throw new Error('pr-body : fichier de sortie requis.');
    let brief = readJson(d.fs, BRIEF_FILE);
    if (!brief || typeof brief !== 'object' || Array.isArray(brief)) brief = {};
    // Lead validé par le job prepare (sortie) si brief.json ne le porte pas.
    if (!LEADS.includes(brief.lead) && LEADS.includes(d.env.LEAD)) brief = { ...brief, lead: d.env.LEAD };
    const body = prBody({
      brief,
      report: readJson(d.fs, d.env.MISSION_REPORT || 'report.json'),
      now: d.now(),
    });
    d.fs.writeFileSync(file, body);
    return 0;
  },

  /** Inscrit un motif de refus dans le compte rendu (le shell décide de l'échec). */
  async refuse([text], d) {
    writeFailure(d, String(text ?? '').trim() || 'Correctif refusé.');
    return 0;
  },

  async next(_args, d) {
    const row = firstRow(readJson(d.fs, NEXT_FILE));
    if (!row) return 0;
    d.log(`::add-mask::${row.token}`);
    const repo = d.env.GITHUB_REPOSITORY ? ['--repo', d.env.GITHUB_REPOSITORY] : [];
    await d.execFile('gh', [
      'workflow',
      'run',
      'mission.yml',
      ...repo,
      '-f',
      `mission_id=${row.id}`,
      '-f',
      `token=${row.token}`,
      '-f',
      'mode=dev',
    ]);
    return 0;
  },
};

/** Point d'entrée de qg.mjs ; renvoie le code de sortie. */
export async function run(argv, d) {
  if (d.env.MISSION_TOKEN) d.log(`::add-mask::${d.env.MISSION_TOKEN}`);
  const [name, ...args] = argv;
  const command = Object.hasOwn(commands, name ?? '') ? commands[name] : null;
  if (!command) {
    d.log('::error::usage : qg.mjs brief | connectors <agent> <job> | event <agent> <texte> | triage <fichier> | finish <ok|fail> [pr] [url] [aperçu] | next | check-patch <fichier> | refuse <texte> | pr-body <fichier>');
    return 2;
  }
  try {
    return await command(args, d);
  } catch (err) {
    d.log(`::error::${oneLine(err instanceof Error ? err.message : err)}`);
    return 1;
  }
}
