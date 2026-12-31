import { useMemo, useState } from 'react';
import { champIcon, fmtDate, fmtPct, standings } from '../data';
import type { Lane, Meta, Rank } from '../types';
import { Delta } from './Delta';
import { Lanes } from './Lanes';
import { MetaShift } from './MetaShift';

type Sort = 'power' | 'wr' | 'pr' | 'br';

export function MetaList({ meta, rank, initialLane, onOpen }: { meta: Meta; rank: Rank; initialLane: Lane; onOpen: (id: string, lane: Lane) => void }) {
  const [lane, setLane] = useState<Lane>(initialLane);
  const [sort, setSort] = useState<Sort>('power');

  const rows = useMemo(() => {
    const list = [...standings(meta, lane, rank)].map(([id, s]) => ({ champ: meta.champions[id], ...s }));
    return list.sort((a, b) => (sort === 'power' ? b.power - a.power : b.stat[sort] - a.stat[sort]));
  }, [meta, lane, rank, sort]);

  const th = (key: Sort, label: string) => (
    <button className={sort === key ? 'on' : ''} onClick={() => setSort(sort === key ? 'power' : key)}>{label}</button>
  );

  return (
    <>
    <MetaShift meta={meta} rank={rank} onOpen={onOpen} />
    <section className="block">
      <div className="block__head"><h2>Tier list</h2></div>
      <Lanes value={lane} onChange={setLane} label="Rota" />
      {meta.deltaFrom && <p className="muted hint table__note">Setas: variação da taxa de vitória desde {fmtDate(meta.deltaFrom).replace(/\.$/, '')}.</p>}
      <div className="table">
        <div className="table__head">
          <span>Campeão</span>
          {th('wr', 'Vitória')}
          {th('pr', 'Pick')}
          {th('br', 'Ban')}
        </div>
        {rows.map((r) => (
          <button key={r.champ.id} className="row" onClick={() => onOpen(r.champ.id, lane)}>
            <span className="row__champ">
              <i className={`tier tier--${r.tier.replace('+', 'p')}`}>{r.tier}</i>
              <img src={champIcon(meta, r.champ)} alt="" loading="lazy" />
              <span>{r.champ.name}</span>
            </span>
            <span className="row__wr">
              <span className={r.stat.wr >= 52 ? 'up' : r.stat.wr < 49 ? 'down' : ''}>{fmtPct(r.stat.wr)}</span>
              {meta.deltaFrom && r.stat.d && <Delta value={r.stat.d[0]} tone />}
            </span>
            <span>{fmtPct(r.stat.pr)}</span>
            <span>{fmtPct(r.stat.br)}</span>
          </button>
        ))}
        {!rows.length && <p className="muted empty">Sem estatísticas para esta rota.</p>}
      </div>
    </section>
    </>
  );
}
