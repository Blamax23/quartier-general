import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOOLS } from '../../src/data/tools';
import { UNSAFE_SVG, assertSafeSvg } from '../../scripts/svg-safety.mjs';

const dir = join(process.cwd(), 'public', 'logos');

describe('logos des logiciels', () => {
  const withLogo = TOOLS.filter((t) => t.logo !== null);
  const without = TOOLS.filter((t) => t.logo === null);

  it('référence exactement 38 logos', () => {
    expect(withLogo).toHaveLength(38);
  });

  it.each(withLogo.map((t) => [t.id, t.logo] as const))('%s : fichier SVG présent', (id, logo) => {
    expect(logo).toBe(`/logos/${id}.svg`);
    const file = join(dir, `${id}.svg`);
    expect(existsSync(file)).toBe(true);
    const svg = readFileSync(file, 'utf8');
    expect(svg.trimStart().startsWith('<svg')).toBe(true);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
    expect(svg).not.toMatch(/<script/i);
    expect(svg).not.toMatch(/\son\w+\s*=/i);
    expect(svg).not.toMatch(/javascript:/i);
    expect(svg).not.toMatch(/<foreignObject/i);
    expect(() => assertSafeSvg(svg, id)).not.toThrow();
  });

  it('le script de téléchargement refuse un SVG actif (script, gestionnaire, javascript:, foreignObject)', () => {
    expect(UNSAFE_SVG.source).toBe('<script|\\son\\w+\\s*=|javascript:|<foreignObject');
    const ok = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';
    expect(() => assertSafeSvg(ok, 'ok')).not.toThrow();
    for (const bad of [
      '<svg><script>alert(1)</script></svg>',
      '<svg><SCRIPT src="x"/></svg>',
      '<svg onload="alert(1)"><path/></svg>',
      '<svg><path onClick = "x"/></svg>',
      '<svg><a href="javascript:alert(1)"><path/></a></svg>',
      '<svg><foreignObject><div/></foreignObject></svg>',
      '<svg><path d="M0 0"/>',
      '<html><svg></svg></html>',
    ]) {
      expect(() => assertSafeSvg(bad, 'x'), bad).toThrow(/x/);
    }
  });

  it('aucun outil sans logo n’a de fichier', () => {
    for (const t of without) expect(existsSync(join(dir, `${t.id}.svg`))).toBe(false);
  });
});
