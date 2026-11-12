// Télécharge les logos des logiciels (versions figées) dans public/logos.
// Exécuté uniquement sur la machine du développeur (`npm run logos`), jamais au runtime du site.
// Le contenu téléchargé est traité comme de la donnée : on n'exécute rien, et tout SVG actif est refusé.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSafeSvg } from './svg-safety.mjs';

const SIMPLE_ICONS = '16.30.0';
const ICONIFY = { logos: '1.2.4', devicon: '1.2.80', arcticons: '1.2.60' };

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'logos');

// id d'outil -> { set, name }  (set : 'logos' | 'devicon' | 'arcticons' | 'simple-icons')
const L = (name) => ({ set: 'logos', name });
const MAP = {
  github: L('github-icon'), vercel: L('vercel-icon'), supabase: L('supabase-icon'),
  claude: L('claude-icon'), 'claude-code': L('claude-icon'), 'claude-console': L('anthropic-icon'),
  notion: L('notion-icon'), linear: L('linear-icon'), sentry: L('sentry-icon'), figma: L('figma'),
  'google-drive': L('google-drive'), 'google-agenda': L('google-calendar'), gmail: L('google-gmail'),
  'google-maps': L('google-maps'), 'google-analytics': L('google-analytics'),
  whatsapp: L('whatsapp-icon'), telegram: L('telegram'), instagram: L('instagram-icon'),
  tiktok: L('tiktok-icon'), 'youtube-studio': L('youtube-icon'), 'meta-business-suite': L('meta-icon'),
  linkedin: L('linkedin-icon'), 'premiere-pro': L('adobe-premiere'), photoshop: L('adobe-photoshop'),
  'hugging-face': L('hugging-face-icon'), jupyter: L('jupyter'), godot: L('godot-icon'),
  playwright: L('playwright'), perplexity: L('perplexity-icon'),
  canva: { set: 'devicon', name: 'canva' },
  qonto: { set: 'arcticons', name: 'qonto' },
  stripe: { set: 'simple-icons', name: 'stripe' },
  'google-sheets': { set: 'simple-icons', name: 'googlesheets' },
  x: { set: 'simple-icons', name: 'x' },
  'davinci-resolve': { set: 'simple-icons', name: 'davinciresolve' },
  openrouter: { set: 'simple-icons', name: 'openrouter' },
  'itch-io': { set: 'simple-icons', name: 'itchdotio' },
  feedly: { set: 'simple-icons', name: 'feedly' },
};

async function getText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
  return res.text();
}

const sets = {};
async function iconifySet(set) {
  sets[set] ??= JSON.parse(await getText(`https://cdn.jsdelivr.net/npm/@iconify-json/${set}@${ICONIFY[set]}/icons.json`));
  return sets[set];
}

async function build({ set, name }) {
  if (set === 'simple-icons') {
    const svg = await getText(`https://cdn.jsdelivr.net/npm/simple-icons@${SIMPLE_ICONS}/icons/${name}.svg`);
    const d = /<path\s+d="([^"]+)"/.exec(svg)?.[1];
    if (!d) throw new Error(`simple-icons:${name} : tracé introuvable`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img"><path fill="#ffffff" d="${d}"/></svg>\n`;
  }
  const data = await iconifySet(set);
  const icon = data.icons?.[name];
  if (!icon) throw new Error(`${set}:${name} introuvable dans @iconify-json/${set}@${ICONIFY[set]}`);
  const left = icon.left ?? data.left ?? 0;
  const top = icon.top ?? data.top ?? 0;
  const width = icon.width ?? data.width ?? 16;
  const height = icon.height ?? data.height ?? 16;
  const style = set === 'arcticons' ? ' style="color:#ffffff"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${width} ${height}"${style}>${icon.body}</svg>\n`;
}

await mkdir(OUT, { recursive: true });
const failures = [];
let count = 0;
for (const [id, src] of Object.entries(MAP)) {
  try {
    const svg = await build(src);
    // refus bruyant : aucun logo avec script, gestionnaire on*, javascript: ou foreignObject
    assertSafeSvg(svg, `${id} (${src.set}:${src.name})`);
    await writeFile(join(OUT, `${id}.svg`), svg);
    count++;
  } catch (e) {
    failures.push(`${id} (${src.set}:${src.name}) : ${e.message}`);
  }
}
if (failures.length) {
  console.error(`ÉCHEC : ${failures.length} logo(s) manquant(s) :\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`${count} logos écrits dans public/logos`);
