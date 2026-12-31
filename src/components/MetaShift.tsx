import { useEffect, useMemo, useState } from 'react';
import { champIcon, fetchHistoryDates, fetchSnapshot, fmtDate, fmtPct, laneLabel } from '../data';
import { metaShift, weekBase, type Mover, type Snapshot } from '../shift';
import { isFav } from '../pool/favorites';
import type { Lane, Meta, Pool, Rank } from '../types';
import { Delta } from './Delta';
import { FavBox } from './Fav';
import { LaneIcon } from './Icons';

type Tab = 'up' | 'down' | 'fresh';
const TABS: { id: Tab; label: string }[] = [
  { id: 'up', label: 'Subiram' },
  { id: 'down', label: 'Caíram' },
  { id: 'fresh', label: 'Novos' },
];
const EMPTY: Record<Tab, string> = {
  up: 'Ninguém subiu nesse período.',
  down: 'Ninguém caiu nesse período.',
  fresh: 'Nenhum campeão novo em rota nesse período.',
};
const short = (date: string) => fmtDate(date).replace(/\.$/, '');

/** O que mudou no meta, em todas as rotas: desde o dia anterior e, havendo histórico, desde a semana passada. */
export function MetaShift({ meta, rank, pool, onOpen }: { meta: Meta; rank: Rank; pool: Pool; onOpen: (id: string, lane: Lane) => void }) {
  const [tab, setTab] = useState<Tab>('up');
  const [week, setWeek] = useState<Snapshot | null>(null);
  const [span, setSpan] = useState<'day' | 'week'>('day');

  // A semana só aparece se o histórico tiver um dia perto de sete dias atrás
  useEffect(() => {
    let alive = true;
    setWeek(null);
    setSpan('day');
    fetchHistoryDates()
      .then((dates) => weekBase(dates, meta.statsDate))
      .then((date) => (date ? fetchSnapshot<Snapshot>(date) : null))
      .then((snap) => alive && snap?.ranks && setWeek(snap));
    return () => {
      alive = false;
    };
  }, [meta.statsDate]);

  const shift = useMemo(() => metaShift(meta, rank, span === 'week' ? week : null), [meta, rank, span, week]);
  if (!shift) {
    return (
      <section className="block shift" aria-label="O que mudou no meta">
        <div className="block__head"><h2>O que mudou</h2></div>
        <p className="muted note">Ainda não há um dia anterior para comparar. As mudanças aparecem a partir do segundo dia de dados.</p>
      </section>
    );
  }
  const rows: Mover[] = shift[tab];

  return (
    <section className="block shift" aria-label="O que mudou no meta">
      <div className="block__head">
        <h2>O que mudou</h2>
        {week ? (
          <div className="shift__span" role="radiogroup" aria-label="Período">
            <button role="radio" aria-checked={span === 'day'} className={span === 'day' ? 'on' : ''} onClick={() => setSpan('day')}>Desde {short(meta.deltaFrom ?? shift.from)}</button>
            <button role="radio" aria-checked={span === 'week'} className={span === 'week' ? 'on' : ''} onClick={() => setSpan('week')}>Desde {short(week.date)}</button>
          </div>
        ) : (
          <span className="muted">desde {short(shift.from)}</span>
        )}
      </div>
      <div className="shift__tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}<i>{shift[t.id].length}</i>
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {rows.map((m) => (
          <button key={`${m.champ.id}:${m.lane}`} className="shift__row" onClick={() => onOpen(m.champ.id, m.lane)}>
            <FavBox fav={isFav(pool, m.champ.id, m.lane)}><img src={champIcon(meta, m.champ)} alt="" loading="lazy" /></FavBox>
            <span className="shift__who">
              <b>{m.champ.name}</b>
              <small><LaneIcon lane={m.lane} size={14} />{laneLabel(m.lane)}</small>
            </span>
            <span className="shift__wr">{fmtPct(m.stat.wr)}</span>
            {tab === 'fresh' ? <span className="shift__new">novo</span> : <Delta value={m.dwr} tone what="Vitória" />}
          </button>
        ))}
        {!rows.length && <p className="muted empty">{EMPTY[tab]}</p>}
      </div>
      <p className="muted hint">Taxa de vitória neste elo, em todas as rotas. Só entra quem tem pelo menos 1% de pick.</p>
    </section>
  );
}
