import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOOLS } from '../../src/data/tools';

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
    expect(readFileSync(file, 'utf8').trimStart().startsWith('<svg')).toBe(true);
  });

  it('aucun outil sans logo n’a de fichier', () => {
    for (const t of without) expect(existsSync(join(dir, `${t.id}.svg`))).toBe(false);
  });
});
