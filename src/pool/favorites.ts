import type { Lane, Pool } from '../types';

const LANES: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];

/**
 * O campeão é favorito do usuário? Com rota, só vale o pool dela: favorito do Meio não é favorito
 * quando aparece na lista do Suporte. Sem rota (grades e listas que misturam rotas), vale qualquer uma.
 */
export const isFav = (pool: Pool, id: string, lane?: Lane | null): boolean =>
  lane ? !!pool[lane]?.includes(id) : LANES.some((l) => pool[l]?.includes(id));

/** As rotas em que o campeão é favorito, na ordem do mapa. */
export const favLanes = (pool: Pool, id: string): Lane[] => LANES.filter((l) => pool[l]?.includes(id));

/** Há algum favorito, em qualquer rota? */
export const hasFavs = (pool: Pool): boolean => LANES.some((l) => pool[l]?.length);
