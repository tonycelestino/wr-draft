import { describe, expect, it } from 'vitest';
import { favLanes, hasFavs, isFav } from '../src/pool/favorites';
import type { Pool } from '../src/types';

const pool: Pool = { mid: ['Akali', 'Lux'], top: ['Akali'], support: [] };

describe('favoritos do usuário', () => {
  it('com rota, só vale o pool daquela rota', () => {
    expect(isFav(pool, 'Lux', 'mid')).toBe(true);
    // Lux também joga de Suporte, mas ali não é favorita
    expect(isFav(pool, 'Lux', 'support')).toBe(false);
    expect(isFav(pool, 'Lux', 'adc')).toBe(false);
  });

  it('sem rota, vale o favorito de qualquer uma', () => {
    expect(isFav(pool, 'Lux')).toBe(true);
    expect(isFav(pool, 'Lux', null)).toBe(true);
    expect(isFav(pool, 'Garen')).toBe(false);
  });

  it('lista as rotas do favorito na ordem do mapa', () => {
    expect(favLanes(pool, 'Akali')).toEqual(['top', 'mid']);
    expect(favLanes(pool, 'Garen')).toEqual([]);
  });

  it('pool vazio ou só com rotas vazias não tem favoritos', () => {
    expect(hasFavs(pool)).toBe(true);
    expect(hasFavs({})).toBe(false);
    expect(hasFavs({ support: [] })).toBe(false);
  });
});
