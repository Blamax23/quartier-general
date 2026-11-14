import { describe, expect, it } from 'vitest';
import { AGENTS, deskRect } from '@/data/agents';
import { PROFILES } from '@/data/profiles';
import { TOOLS } from '@/data/tools';
import { ROOMS } from '@/data/rooms';
import { FLOWS } from '@/data/flows';
import { SPOTS } from '@/data/spots';
import { PROPS } from '@/data/props';
import { ICONS, SIGNS } from '@/data/signs';

const REMOVED = ['WeTransfer', 'DJI Fly', 'Google Alerts', 'Ren’Py', 'Aseprite', 'CapCut'];

const OFFICIEL = [
  'github', 'vercel', 'supabase', 'stripe', 'notion', 'linear', 'sentry', 'figma', 'gmail',
  'google-drive', 'google-sheets', 'google-agenda', 'google-analytics', 'hugging-face', 'playwright',
  'frame-io', 'claude', 'claude-code',
];
const API = [
  'sendcloud', 'telegram', 'whatsapp', 'instagram', 'meta-business-suite', 'youtube-studio',
  'tiktok', 'linkedin', 'google-maps', 'openrouter', 'itch-io', 'adrille-rallye',
];
const COMMUNAUTAIRE = ['premiere-pro', 'photoshop', 'godot', 'jupyter'];
// Retirés parce que payants ou sans offre gratuite utilisable (décision du 12 novembre 2026).
const PAID = ['Perplexity', 'Feedly', 'Canva', 'DaVinci Resolve', 'Pennylane', 'Claude Console', 'Qonto', 'TestFlight'];

function allStrings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => allStrings(x, out));
  return out;
}

describe('données de l’entreprise', () => {
  it('compte 24 salles et 29 agents aux ids uniques', () => {
    expect(ROOMS).toHaveLength(24);
    expect(AGENTS).toHaveLength(29);
    expect(new Set(AGENTS.map((a) => a.id)).size).toBe(29);
    expect(new Set(ROOMS.map((r) => r.id)).size).toBe(24);
  });

  it('les deux CEO n’ont pas de responsable', () => {
    expect(PROFILES.maxime.boss).toBeNull();
    expect(PROFILES.adrien.boss).toBeNull();
    expect(AGENTS.find((a) => a.id === 'maxime')?.defaultName).toBe('Maxime');
  });

  it('chaque fiche existe et team est l’inverse exact de boss', () => {
    for (const a of AGENTS) expect(PROFILES[a.id], a.id).toBeDefined();
    for (const a of AGENTS) {
      const expected = AGENTS.filter((o) => PROFILES[o.id].boss === a.id).map((o) => o.id).sort();
      expect([...PROFILES[a.id].team].sort(), a.id).toEqual(expected);
    }
  });

  it('34 logiciels, tous cités existent, tous utilisés', () => {
    expect(TOOLS).toHaveLength(34);
    const ids = new Set(TOOLS.map((t) => t.id));
    expect(ids.size).toBe(34);
    const used = new Set<string>();
    for (const a of AGENTS) {
      for (const t of PROFILES[a.id].tools) {
        expect(ids.has(t), `${a.id} → ${t}`).toBe(true);
        used.add(t);
      }
    }
    for (const t of TOOLS) expect(used.has(t.id), t.id).toBe(true);
  });

  it('les 6 logiciels retirés n’apparaissent nulle part', () => {
    const names = TOOLS.map((t) => t.name);
    for (const r of REMOVED) expect(names).not.toContain(r);
    const text = allStrings([TOOLS, PROFILES, FLOWS, AGENTS]).join('\n');
    for (const r of REMOVED) expect(text).not.toContain(r);
    expect(text).not.toContain('(app)');
    expect(text).not.toContain('Boutique Adrille');
    expect(text).not.toContain('Planning des rallyes');
    expect(text).not.toContain('Console Anthropic');
  });

  it('les logiciels payants retirés n’apparaissent nulle part', () => {
    const text = allStrings([TOOLS, PROFILES, FLOWS, AGENTS]).join('\n');
    for (const r of PAID) expect(text, r).not.toContain(r);
    expect(TOOLS.map((t) => t.id)).not.toContain('x');
  });

  it('les badges de connecteur suivent le tableau 4.7', () => {
    const by = (k: string) => TOOLS.filter((t) => t.connector === k).map((t) => t.id).sort();
    expect(by('officiel')).toEqual([...OFFICIEL].sort());
    expect(by('api')).toEqual([...API].sort());
    expect(by('communautaire')).toEqual([...COMMUNAUTAIRE].sort());
    expect(by('officiel')).toHaveLength(18);
    expect(by('api')).toHaveLength(12);
    expect(by('communautaire')).toHaveLength(4);
  });

  it('les logos sont /logos/<id>.svg ou null', () => {
    const none = ['frame-io', 'sendcloud', 'adrille-rallye'];
    for (const t of TOOLS) expect(t.logo, t.id).toBe(none.includes(t.id) ? null : `/logos/${t.id}.svg`);
  });

  it('aucun libellé ni prénom n’est « Toi »', () => {
    const text = allStrings([ROOMS, AGENTS, PROFILES, TOOLS, FLOWS, SPOTS, PROPS, SIGNS, ICONS]);
    for (const s of text) expect(s).not.toMatch(/\bToi\b/);
    for (const a of AGENTS) expect(a.defaultName.toLowerCase()).not.toBe('toi');
  });

  it('chaque siège est dans sa salle avec une marge de 0,3', () => {
    for (const a of AGENTS) {
      const room = ROOMS.find((r) => r.id === a.room)!;
      const [x, y, w, h] = room.rect;
      expect(a.seat.x, a.id).toBeGreaterThanOrEqual(x + 0.3);
      expect(a.seat.x, a.id).toBeLessThanOrEqual(x + w - 0.3);
      expect(a.seat.y, a.id).toBeGreaterThanOrEqual(y + 0.3);
      expect(a.seat.y, a.id).toBeLessThanOrEqual(y + h - 0.3);
    }
  });

  it('deux bureaux ne se chevauchent jamais (arêtes communes permises)', () => {
    const rects = AGENTS.map((a) => ({ id: a.id, r: deskRect(a.seat) }));
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const [ax, ay, aw, ad] = rects[i].r;
        const [bx, by, bw, bd] = rects[j].r;
        const ox = Math.min(ax + aw, bx + bw) - Math.max(ax, bx);
        const oy = Math.min(ay + ad, by + bd) - Math.max(ay, by);
        expect(ox > 1e-9 && oy > 1e-9, `${rects[i].id} / ${rects[j].id}`).toBe(false);
      }
    }
  });

  it('ailes des salles et références croisées', () => {
    for (const r of ROOMS) {
      const wing = r.rect[0] < 18 ? 'video' : r.rect[0] < 30 ? 'common' : 'dev';
      expect(r.wing, r.id).toBe(wing);
    }
    for (const r of ROOMS) expect(SIGNS[r.id], r.id).toBeDefined();
    const ids = new Set(AGENTS.map((a) => a.id));
    for (const [a, b] of FLOWS) {
      expect(ids.has(a)).toBe(true);
      expect(ids.has(b)).toBe(true);
    }
    for (const s of SPOTS) expect(ROOMS.some((r) => r.id === s.room)).toBe(true);
    for (const s of Object.values(SIGNS)) if (s.i) expect(ICONS[s.i]).toBeDefined();
  });
});
