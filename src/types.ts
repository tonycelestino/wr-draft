export type Lane = 'top' | 'jungle' | 'mid' | 'adc' | 'support';
export type Rank = 'diamond' | 'master' | 'challenger' | 'peak';
export type Tier = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface Stat {
  wr: number;
  pr: number;
  br: number;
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
  counters: string[];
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
  patch: string | null;
  ddragon: string;
  champions: Record<string, Champion>;
  items: Record<string, Asset>;
  runes: Record<string, Asset>;
  spells: Record<string, Asset>;
}

export interface DraftState {
  lane: Lane;
  allies: (string | null)[];
  enemies: (string | null)[];
  bans: string[];
}
