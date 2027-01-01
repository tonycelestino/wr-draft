export type Lane = 'top' | 'jungle' | 'mid' | 'adc' | 'support';
export type Rank = 'diamond' | 'master' | 'challenger' | 'peak';
export type Tier = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface Stat {
  wr: number;
  pr: number;
  br: number;
  /** Posição no ranking oficial da rota neste elo (1 = o mais forte). */
  pos?: number;
  /** Variação de vitória, pick e ban, em pontos percentuais, desde `Meta.deltaFrom`. */
  d?: [number, number, number];
}

/** Um counter ou uma sinergia registrada em um guia: quem é e em que rota joga. */
export interface Link {
  id: string;
  lane: Lane | null;
}

export interface Build {
  lane: Lane;
  tier: string | null;
  tags: string[];
  start: string[];
  core: string[];
  boots: string[];
  final: string[];
  situational: { label: string; items: string[] }[];
  spells: string[];
  runes: string[];
  abilities: string[];
  skillOrder: number[];
  skillPriority: number[];
  /** Quem countera este campeão quando ele joga nesta rota. Ausente em dados antigos. */
  counters?: Link[];
  /** Quem combina com este campeão quando ele joga nesta rota. Ausente em dados antigos. */
  synergies?: Link[];
}

export interface Champion {
  id: string;
  name: string;
  title: string;
  tags: string[];
  dmg: 'ad' | 'ap' | 'mix';
  lanes: Lane[];
  icon?: string;
  splash?: string;
  source?: string;
  stats: Partial<Record<Lane, Partial<Record<Rank, Stat>>>>;
  builds: Build[];
  /**
   * Quantas habilidades do campeão falam de [cura, escudo, controle de grupo], lidas dos textos do kit de PC.
   * Indica presença, não intensidade. Ausente em dados antigos e em campeões fora do Data Dragon.
   */
  kit?: [number, number, number];
  /** Todos os counters do campeão, de todas as rotas juntas. Para a leitura por rota use `Build.counters`. */
  counters: string[];
  /** Todas as sinergias, de todas as rotas juntas. Para a leitura por rota use `Build.synergies`. */
  synergies: string[];
}

export interface Asset {
  name: string;
  tree?: string;
  keystone?: boolean;
}

export interface Meta {
  updatedAt: string;
  statsDate: string;
  /** Dia com que as variações (`Stat.d`) foram comparadas. Ausente enquanto não há dia anterior guardado. */
  deltaFrom?: string;
  patch: string | null;
  ddragon: string;
  champions: Record<string, Champion>;
  items: Record<string, Asset>;
  runes: Record<string, Asset>;
  spells: Record<string, Asset>;
}

export interface DraftState {
  lane: Lane;
  /** Os outros quatro do seu time. */
  allies: (string | null)[];
  enemies: (string | null)[];
  bans: string[];
  /** O campeão que você escolheu neste draft. */
  pick: string | null;
  /** Rotas que o jogador confirmou, por campeão (aliados e inimigos). Os outros ficam na rota provável. */
  locks?: Record<string, Lane>;
}

/** Favoritos por rota, em ordem de preferência (até MAX_POOL por rota). Rota sem favoritos não aparece. */
export type Pool = Partial<Record<Lane, string[]>>;
export const MAX_POOL = 3;
