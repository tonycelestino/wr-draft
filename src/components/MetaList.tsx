import { useMemo, useState } from 'react';
import { champIcon, fmtDate, fmtPct, laneLabel, standings } from '../data';
import { Icon } from '../icons/Icon';
import { hasFavs, isFav } from '../pool/favorites';
import type { Lane, Meta, Pool, Rank } from '../types';
import { Delta } from './Delta';
import { FavBox } from './Fav';
import { Lanes } from './Lanes';
import { MetaShift } from './MetaShift';

type Sort = 'power' | 'wr' | 'pr' | 'br';

export function MetaList({ meta, rank, pool, initialLane, onOpen }: { meta: Meta; rank: Rank; pool: Pool; initialLane: Lane; onOpen: (id: string, lane: Lane) => void }) {
  const [lane, setLane] = useState<Lane>(initialLane);
  const [sort, setSort] = useState<Sort>('power');
  // Holofote: traz os favoritos da rota para o topo e apaga os outros
  const [spot, setSpot] = useState(false);
  const mine = pool[lane]?.length ?? 0;
  const lit = spot && mine > 0;

  const rows = useMemo(() => {
    const list = [...standings(meta, lane, rank)].map(([id, s]) => ({ champ: meta.champions[id], ...s }));
    list.sort((a, b) => (sort === 'power' ? b.power - a.power : b.stat[sort] - a.stat[sort]));
    return lit ? [...list.filter((r) => isFav(pool, r.champ.id, lane)), ...list.filter((r) => !isFav(pool, r.champ.id, lane))] : list;
  }, [meta, lane, rank, sort, lit, pool]);

  const th = (key: Sort, label: string) => (
    <button className={sort === key ? 'on' : ''} onClick={() => setSort(sort === key ? 'power' : key)}>{label}</button>
  );

  return (
    <>
    <MetaShift meta={meta} rank={rank} pool={pool} onOpen={onOpen} />
    <section className="block">
      <div className="block__head">
        <h2>Tier list</h2>
        {hasFavs(pool) && (
          <button className={`spot ${spot ? 'on' : ''}`} onClick={() => setSpot(!spot)} aria-pressed={spot}>
            <Icon name="favorito" size={16} weight={2} accent="var(--gold-hi)" /> Meus favoritos
          </button>
        )}
      </div>
      <Lanes value={lane} onChange={setLane} label="Rota" />
      {spot && !mine && <p className="muted hint table__note">Você não tem favoritos em {laneLabel(lane)}.</p>}
      {meta.deltaFrom && <p className="muted hint table__note">Setas: variação da taxa de vitória desde {fmtDate(meta.deltaFrom).replace(/\.$/, '')}.</p>}
      <div className={`table ${lit ? 'table--spot' : ''}`}>
        <div className="table__head">
          <span>Campeão</span>
          {th('wr', 'Vitória')}
          {th('pr', 'Pick')}
          {th('br', 'Ban')}
        </div>
        {rows.map((r) => {
          const fav = isFav(pool, r.champ.id, lane);
          return (
          <button key={r.champ.id} className={`row ${fav ? 'is-fav' : ''}`} onClick={() => onOpen(r.champ.id, lane)}>
            <span className="row__champ">
              <i className={`tier tier--${r.tier.replace('+', 'p')}`}>{r.tier}</i>
              <FavBox fav={fav}><img src={champIcon(meta, r.champ)} alt="" loading="lazy" /></FavBox>
              <span>{r.champ.name}</span>
            </span>
            <span className="row__wr">
              <span className={r.stat.wr >= 52 ? 'up' : r.stat.wr < 49 ? 'down' : ''}>{fmtPct(r.stat.wr)}</span>
              {meta.deltaFrom && r.stat.d && <Delta value={r.stat.d[0]} tone />}
            </span>
            <span>{fmtPct(r.stat.pr)}</span>
            <span>{fmtPct(r.stat.br)}</span>
          </button>
          );
        })}
        {!rows.length && <p className="muted empty">Sem estatísticas para esta rota.</p>}
      </div>
    </section>
    </>
  );
}
