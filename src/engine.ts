import { standings } from './data';
import type { Champion, DraftState, Lane, Meta, Rank, Tier } from './types';

export interface Reason {
  text: string;
  kind: 'good' | 'bad' | 'meta';
}

export interface Suggestion {
  champ: Champion;
  score: number;
  tier: Tier | null;
  wr: number | null;
  reasons: Reason[];
}

const picked = (list: (string | null)[]) => list.filter((x): x is string => !!x);
const isFrontline = (c: Champion) => c.tags.includes('Tank');

/**
 * Pontua cada campeão jogável na rota escolhida considerando:
 * força no meta (estatística oficial), matchups contra os inimigos, sinergia com aliados e equilíbrio da composição.
 */
export function recommend(meta: Meta, rank: Rank, draft: DraftState): Suggestion[] {
  const { lane } = draft;
  const allies = picked(draft.allies).map((id) => meta.champions[id]).filter(Boolean);
  const enemies = picked(draft.enemies).map((id) => meta.champions[id]).filter(Boolean);
  const taken = new Set([...picked(draft.allies), ...picked(draft.enemies), ...draft.bans]);
  const table = standings(meta, lane, rank);

  const allyAd = allies.filter((c) => c.dmg === 'ad').length;
  const allyAp = allies.filter((c) => c.dmg === 'ap').length;
  const hasFrontline = allies.some(isFrontline);

  const out: Suggestion[] = [];
  for (const c of Object.values(meta.champions)) {
    if (taken.has(c.id)) continue;
    const st = table.get(c.id);
    const hasBuild = c.builds.some((b) => b.lane === lane);
    if (!st && !hasBuild) continue;

    const reasons: Reason[] = [];
    // Sem estatística na rota = pick fora do meta: parte um pouco abaixo da média
    let score = 50 + (st ? st.power * 9 : -6);
    if (st && st.power > 0.55) reasons.push({ kind: 'meta', text: `Forte no meta · ${st.stat.wr.toFixed(1)}% de vitória` });

    for (const e of enemies) {
      const sameLane = e.lanes[0] === lane;
      if (e.counters.includes(c.id)) {
        score += sameLane ? 12 : 7;
        reasons.push({ kind: 'good', text: `Countera ${e.name}` });
      }
      if (c.counters.includes(e.id)) {
        score -= sameLane ? 13 : 8;
        reasons.push({ kind: 'bad', text: `Sofre contra ${e.name}` });
      }
    }
    for (const a of allies) {
      if (a.synergies.includes(c.id) || c.synergies.includes(a.id)) {
        score += 5;
        reasons.push({ kind: 'good', text: `Sinergia com ${a.name}` });
      }
    }

    if (allies.length >= 2) {
      if (allyAp === 0 && c.dmg === 'ap') {
        score += 4;
        reasons.push({ kind: 'good', text: 'Traz dano mágico que falta' });
      } else if (allyAd === 0 && c.dmg === 'ad') {
        score += 4;
        reasons.push({ kind: 'good', text: 'Traz dano físico que falta' });
      } else if (allies.length >= 3 && allyAp === 0 && c.dmg === 'ad') {
        score -= 3;
        reasons.push({ kind: 'bad', text: 'Time todo de dano físico' });
      } else if (allies.length >= 3 && allyAd === 0 && c.dmg === 'ap') {
        score -= 3;
        reasons.push({ kind: 'bad', text: 'Time todo de dano mágico' });
      }
      if (!hasFrontline && lane !== 'adc' && lane !== 'mid' && isFrontline(c)) {
        score += 4;
        reasons.push({ kind: 'good', text: 'Linha de frente que falta' });
      }
    }

    out.push({ champ: c, score, tier: st?.tier ?? null, wr: st?.stat.wr ?? null, reasons });
  }
  return out.sort((a, b) => b.score - a.score);
}

export interface BanSuggestion {
  champ: Champion;
  lane: Lane;
  br: number;
  wr: number;
  reason: string;
}

/** Bans: quem mais pune a sua rota primeiro, depois os mais fortes do meta em qualquer rota. */
export function suggestBans(meta: Meta, rank: Rank, draft: DraftState, count = 5): BanSuggestion[] {
  const taken = new Set([...picked(draft.allies), ...picked(draft.enemies), ...draft.bans]);
  const best = new Map<string, BanSuggestion & { score: number }>();
  const lanes: Lane[] = ['top', 'jungle', 'mid', 'adc', 'support'];
  for (const lane of lanes) {
    for (const [id, st] of standings(meta, lane, rank)) {
      if (taken.has(id)) continue;
      const mine = lane === draft.lane;
      const score = st.power + st.stat.br / 12 + (mine ? 0.6 : 0);
      const prev = best.get(id);
      if (!prev || score > prev.score) {
        best.set(id, {
          champ: meta.champions[id],
          lane,
          br: st.stat.br,
          wr: st.stat.wr,
          score,
          reason: mine ? 'Ameaça direta na sua rota' : st.stat.br > 15 ? 'Muito banido no elo' : 'Forte no meta',
        });
      }
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, count);
}

/** Campeões que este campeão countera (inverso da lista "countered by"). */
export function strongAgainst(meta: Meta, id: string): Champion[] {
  return Object.values(meta.champions).filter((c) => c.counters.includes(id));
}
