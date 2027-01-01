import { useState } from 'react';
import { laneLabel, LANES } from '../data';
import { laneShare, type Spot } from '../engine';
import type { Champion, Lane, Rank } from '../types';
import { LaneIcon } from './Icons';

/** Abaixo desta fatia dos picks, a segunda rota não ganha botão próprio: fica nas reticências. */
const SECOND = 0.05;

interface Props {
  champ: Champion;
  rank: Rank;
  spot: Spot;
  /** Rota que não está em disputa neste time: a sua, para um aliado. */
  blocked?: Lane;
  onPick: (lane: Lane) => void;
}

/**
 * A rota de um campeão no draft. A provável já vem marcada e a segunda fica a um toque; as reticências abrem as cinco.
 * Tocar confirma a rota; tocar na confirmada devolve o palpite ao app.
 */
export function LaneChips({ champ, rank, spot, blocked, onPick }: Props) {
  const [all, setAll] = useState(false);
  const pick = (lane: Lane) => {
    setAll(false);
    onPick(lane);
  };
  // A ordem vem do campeão, não do palpite: os botões não trocam de lugar quando um é tocado
  const byShare = LANES.map((l) => l.id).sort((a, b) => laneShare(champ, b, rank) - laneShare(champ, a, rank));
  const short = byShare.slice(0, 2).filter((l, i) => !i || laneShare(champ, l, rank) >= SECOND);
  if (!short.includes(spot.lane)) short.splice(1, 1, spot.lane);
  const odds = (lane: Lane) => Math.round((spot.odds[lane] ?? 0) * 100);
  return (
    <div className={`lanechips ${all ? 'lanechips--all' : ''}`} role="group" aria-label={`Rota de ${champ.name}`}>
      {(all ? LANES.map((l) => l.id) : short).map((lane) => {
        const on = lane === spot.lane;
        const label = laneLabel(lane);
        const state = on ? (spot.locked ? 'confirmada' : `provável, ${odds(lane)}%`) : spot.locked ? '' : `${odds(lane)}%`;
        return (
          <button
            key={lane} className={`${on ? 'on' : ''} ${on && spot.locked ? 'sure' : ''}`} aria-pressed={on} disabled={lane === blocked} onClick={() => pick(lane)}
            aria-label={`${label}${state ? `, ${state}` : ''}`} title={lane === blocked ? `${label} é a sua rota` : on && spot.locked ? `${label}, confirmada` : `${champ.name}: ${label}`}
          >
            <LaneIcon lane={lane} size={16} />
            {!all && (spot.locked || short.length === 1 ? on && <span>{label}</span> : odds(lane) >= 1 && <span>{odds(lane)}%</span>)}
          </button>
        );
      })}
      <button className="lanechips__more" onClick={() => setAll(!all)} aria-expanded={all} aria-label={all ? 'Fechar as rotas' : 'Outra rota'} title={all ? 'Fechar' : 'Outra rota'}>{all ? '×' : '⋯'}</button>
    </div>
  );
}
