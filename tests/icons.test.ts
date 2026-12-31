import { describe, expect, it } from 'vitest';
import { GROUPS, ICONS, ICON_NAMES } from '../src/icons/library';

const KINDS = ['line', 'fill', 'accent', 'accent-line', 'dim'];
/** Todos os números de um caminho SVG, depois de tirar as letras de comando e os sinalizadores dos arcos. */
function coords(d: string): number[] {
  const out: number[] = [];
  for (const [, cmd, args] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const nums = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    // nos arcos, só raio e destino são medidas; rotação e os dois sinalizadores ficam de fora
    out.push(...(cmd.toLowerCase() === 'a' ? nums.filter((_, i) => i % 7 < 2 || i % 7 > 4) : nums));
  }
  return out;
}

describe('biblioteca de ícones', () => {
  it('todo ícone tem nome, grupo conhecido, uso e ao menos uma camada válida', () => {
    const groups = GROUPS.map((g) => g.id);
    for (const name of ICON_NAMES) {
      const icon = ICONS[name];
      expect(name, name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(icon.label && icon.use, name).toBeTruthy();
      expect(groups, name).toContain(icon.group);
      expect(icon.layers.length, name).toBeGreaterThan(0);
      for (const [kind, d] of icon.layers) {
        expect(KINDS, name).toContain(kind);
        expect(d, name).toMatch(/^M[\d\s.,a-zA-Z-]+$/);
      }
    }
  });

  it('nenhum desenho sai da grade de 24', () => {
    for (const name of ICON_NAMES) {
      for (const [, d] of ICONS[name].layers) {
        for (const v of coords(d)) expect(Math.abs(v), `${name}: ${d}`).toBeLessThanOrEqual(24);
      }
    }
  });

  it('os rótulos não se repetem e todo grupo tem ícones', () => {
    const labels = ICON_NAMES.map((n) => ICONS[n].label);
    expect(new Set(labels).size).toBe(labels.length);
    for (const g of GROUPS) expect(ICON_NAMES.some((n) => ICONS[n].group === g.id), g.id).toBe(true);
  });
});
