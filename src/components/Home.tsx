import { useMemo } from 'react';
import duelo from '../assets/duelo.webp';
import { fmtDate, laneLabel } from '../data';
import { recommend } from '../engine';
import type { Lane, Meta, Rank } from '../types';
import { Lanes } from './Lanes';
import { PickCard } from './PickCard';

interface Props {
  meta: Meta;
  rank: Rank;
  lane: Lane;
  /** Já existe um draft em andamento. */
  dirty: boolean;
  onLane: (lane: Lane) => void;
  onStart: () => void;
  onOpen: (id: string, lane: Lane) => void;
}

/** Tela de entrada: escolhe a rota, mostra os melhores picks pelo meta e leva ao draft. */
export function Home({ meta, rank, lane, dirty, onLane, onStart, onOpen }: Props) {
  const top = useMemo(() => recommend(meta, rank, { lane, allies: [], enemies: [], bans: [] }).slice(0, 3), [meta, rank, lane]);

  return (
    <>
      <section className="duel">
        <img src={duelo} alt="" width={780} height={700} />
        <div className="duel__text">
          <p className="eyebrow">Patch {meta.patch ?? '—'} · estatísticas de {fmtDate(meta.statsDate)}</p>
          <h1>Escolha sua rota</h1>
        </div>
      </section>

      <section className="block block--lift">
        <Lanes value={lane} onChange={onLane} />
        <button className="paint" onClick={onStart}>{dirty ? 'Continuar draft' : 'Começar draft'}</button>
      </section>

      <section className="block">
        <div className="block__head">
          <h2>Melhores picks</h2>
          <span className="muted">{laneLabel(lane)} · pelo meta atual</span>
        </div>
        <ol className="picks">
          {top.map((s, i) => (
            <li key={s.champ.id}><PickCard meta={meta} pick={s} index={i} onOpen={() => onOpen(s.champ.id, lane)} /></li>
          ))}
        </ol>
        {!top.length && <p className="muted empty">Sem estatísticas para esta rota.</p>}
      </section>
    </>
  );
}
