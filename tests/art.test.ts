import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { artOffset, FOCUS } from '../src/art';
import type { Meta } from '../src/types';

const live = JSON.parse(readFileSync(new URL('../public/data/meta.json', import.meta.url), 'utf8')) as Meta;
const splash = { w: 1215, h: 717 };

describe('enquadramento das artes', () => {
  it('leva o rosto ao meio de um painel estreito', () => {
    const box = { w: 400, h: 900 };
    const { x, y } = artOffset(box, splash, FOCUS.Shen, [0.5, 0.3]);
    const drawn = splash.w * (box.h / splash.h);
    expect(x + drawn * FOCUS.Shen[0]).toBeCloseTo(box.w / 2);
    expect(y).toBeCloseTo(0);
  });

  it('não deixa borda vazia quando o rosto está no canto', () => {
    const box = { w: 400, h: 900 };
    const { x } = artOffset(box, splash, [0.99, 0.5], [0.5, 0.3]);
    expect(x).toBeCloseTo(box.w - splash.w * (box.h / splash.h));
  });

  it('centraliza a arte mais estreita que a caixa', () => {
    // 128% de 200 px de altura dá 434 px de largura, numa caixa de 600
    const { x } = artOffset({ w: 600, h: 200 }, splash, [0.8, 0.2], [0.5, 0.36], 1.28);
    expect(x).toBeCloseTo((600 - (splash.w * 256) / splash.h) / 2);
  });

  it('só marca campeões que existem', () => {
    expect(Object.keys(FOCUS).filter((id) => !live.champions[id])).toEqual([]);
  });
});
