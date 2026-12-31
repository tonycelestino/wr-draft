import { useMemo, useRef, useState } from 'react';
import { champIcon, fmtDate, fmtPct, laneLabel, LANES, RANKS, standings, wrTone } from '../data';
import { Delta } from '../components/Delta';
import { FavBox } from '../components/Fav';
import { LaneIcon } from '../components/Icons';
import { Icon } from '../icons/Icon';
import { hasFavs, isFav } from '../pool/favorites';
import type { Session } from '../session';
import type { Champion, Lane, Tier } from '../types';
import { series, weekOf, type Day } from '../history';
import { along, laneShift, LANE_IDS, median, pickAxis, winAxis } from './insight';
import { cycle, useKeys } from './keys';
import { Bar, Face, Key, order, Panel, Span, Spark, TierBadge, WinBar } from './parts';

type Sort = 'power' | 'wr' | 'pr' | 'br' | 'pos' | 'delta';
type Mode = 'lane' | 'board';
const TIERS: Tier[] = ['S+', 'S', 'A', 'B', 'C'];
const CLASS: Record<string, string> = { Fighter: 'Lutador', Tank: 'Tanque', Mage: 'Mago', Assassin: 'Assassino', Marksman: 'Atirador', Support: 'Suporte' };
const root = Math.sqrt;
const day = (date: string) => fmtDate(date).replace(/\.$/, '');

/** Observatório do meta: a tabela completa de uma rota ao lado do mapa de vitória por escolha, ou todas as rotas de uma vez. */
export function Observatory({ s, days, busy }: { s: Session; days: Day[]; busy: boolean }) {
  const { meta, rank } = s;
  const [lane, setLane] = useState<Lane>(s.draft.lane);
  const [mode, setMode] = useState<Mode>('lane');
  const [sort, setSort] = useState<Sort>('power');
  const [hover, setHover] = useState<string | null>(null);
  // Holofote: apaga quem não é favorito, para achar os seus de relance
  const [spot, setSpot] = useState(false);
  const pool = s.store.pool;
  const any = hasFavs(pool);
  const mine = pool[lane]?.length ?? 0;
  // Sem favorito à vista não há o que iluminar: a tela fica como está
  const lit = spot && (mode === 'board' ? any : mine > 0);
  const since = meta.deltaFrom ? fmtDate(meta.deltaFrom).replace(/\.$/, '') : null;
  const rankLabel = RANKS.find((r) => r.id === rank)!.label;

  const rows = useMemo(() => {
    const list = [...standings(meta, lane, rank)].map(([id, st]) => ({ champ: meta.champions[id], ...st })).filter((r) => r.champ);
    const by: Record<Sort, (r: (typeof list)[number]) => number> = {
      power: (r) => r.power,
      wr: (r) => r.stat.wr,
      pr: (r) => r.stat.pr,
      br: (r) => r.stat.br,
      // posição oficial: a menor é a melhor
      pos: (r) => -(r.stat.pos ?? 999),
      delta: (r) => r.stat.d?.[0] ?? -99,
    };
    // a posição é a da ordenação escolhida, e acompanha a linha mesmo quando o holofote a tira do lugar
    return list.sort((a, b) => by[sort](b) - by[sort](a)).map((r, i) => ({ ...r, n: i + 1 }));
  }, [meta, lane, rank, sort]);
  // Na tabela, o holofote também traz os favoritos para o topo: eles podem estar no fim de uma lista longa
  const table = useMemo(
    () => (lit ? [...rows.filter((r) => isFav(pool, r.champ.id, lane)), ...rows.filter((r) => !isFav(pool, r.champ.id, lane))] : rows),
    [rows, lit, pool, lane],
  );

  const maxPick = Math.max(1, ...rows.map((r) => r.stat.pr));
  const maxBan = Math.max(1, ...rows.map((r) => r.stat.br));
  const trend = days.length >= 3;
  const [span, setSpan] = useState<'day' | 'week'>('day');
  const week = useMemo(() => weekOf(days, meta.statsDate), [days, meta.statsDate]);
  const moved = useMemo(() => laneShift(meta, rank, lane, span === 'week' ? week : null), [meta, rank, lane, span, week]);

  // ---------- mapa: escolha (raiz) na horizontal, vitória na vertical, ban no tamanho ----------
  const map = useMemo(() => {
    const x = pickAxis(rows.map((r) => r.stat.pr));
    const y = winAxis(rows.map((r) => r.stat.wr));
    return { x, y, mx: median(rows.map((r) => r.stat.pr)), my: median(rows.map((r) => r.stat.wr)) };
  }, [rows]);
  const px = (v: number) => 4 + along(map.x, v, root) * 92;
  const py = (v: number) => 96 - along(map.y, v) * 92;

  const th = (key: Sort, label: string, title?: string) => (
    <button className={sort === key ? 'on' : ''} onClick={() => setSort(sort === key ? 'power' : key)} title={title} aria-pressed={sort === key}>{label}</button>
  );

  const tableBox = useRef<HTMLDivElement>(null);
  useKeys(!busy, (key, e) => {
    if (key === 'r' && mode === 'lane') setLane(cycle(LANES.map((l) => l.id), lane, e.shiftKey));
    else if (key === 'v') setMode(mode === 'lane' ? 'board' : 'lane');
    else if (key === 'f' && any) setSpot(!spot);
    else if ((key === 'ArrowDown' || key === 'ArrowUp') && tableBox.current) {
      // O foco anda de linha em linha: Enter abre a ficha, e ao fechá-la ele volta para a mesma linha
      e.preventDefault();
      const lines = [...tableBox.current.querySelectorAll<HTMLElement>('.dk-row')];
      const at = lines.indexOf(document.activeElement as HTMLElement);
      lines[at < 0 ? 0 : Math.max(0, Math.min(lines.length - 1, at + (key === 'ArrowDown' ? 1 : -1)))]?.focus();
    }
  });

  const board = useMemo(
    () => LANE_IDS.map((l) => {
      const by = new Map<Tier, Champion[]>();
      for (const [id, st] of [...standings(meta, l, rank)].sort((a, b) => b[1].power - a[1].power)) {
        const c = meta.champions[id];
        if (c) by.set(st.tier, [...(by.get(st.tier) ?? []), c]);
      }
      return { lane: l, by };
    }),
    [meta, rank],
  );

  return (
    <div className={`dk-view dk-meta ${lit ? 'dk-meta--spot' : ''}`}>
      <header className="dk-meta__bar" style={order(0)}>
        <div className="dk-tabs" role="radiogroup" aria-label="Visão">
          <button role="radio" aria-checked={mode === 'lane'} className={mode === 'lane' ? 'on' : ''} onClick={() => setMode('lane')}>Por rota</button>
          <button role="radio" aria-checked={mode === 'board'} className={mode === 'board' ? 'on' : ''} onClick={() => setMode('board')}>Panorama</button>
        </div>
        <Key>V</Key>
        {mode === 'lane' && (
          <div className="dk-lanetabs" role="radiogroup" aria-label="Rota">
            {LANES.map((l) => (
              <button key={l.id} role="radio" aria-checked={lane === l.id} className={lane === l.id ? 'on' : ''} onClick={() => setLane(l.id)}>
                <LaneIcon lane={l.id} size={20} /> {l.label}
              </button>
            ))}
          </div>
        )}
        {any && (
          <button
            className={`dk-spot ${spot ? 'on' : ''}`} onClick={() => setSpot(!spot)} aria-pressed={spot}
            title={spot && !lit ? `Você não tem favoritos em ${laneLabel(lane)}` : 'Traz os seus favoritos para a frente e apaga os outros campeões'}
          >
            <Icon name="favorito" size={18} accent="var(--gold-hi)" /> Meus favoritos <Key>F</Key>
          </button>
        )}
        <p className="muted">
          {rankLabel} · estatísticas de {fmtDate(meta.statsDate).replace(/\.$/, '')}
          {since && ` · setas: variação desde ${since}`}
        </p>
      </header>

      {mode === 'lane' ? (
        <>
          <Panel className={`dk-table ${trend ? 'dk-table--trend' : ''}`} icon="meta" title={`${laneLabel(lane)} · ${rows.length} campeões`} i={1} aside={<span className="muted">clique numa coluna para ordenar</span>}>
            <div className="dk-table__head">
              <span>#</span>
              {th('power', 'Campeão', 'Ordenar pela força no meta')}
              {th('wr', 'Vitória')}
              {th('delta', since ? 'Var.' : '—', since ? `Variação da vitória desde ${since}` : undefined)}
              {th('pr', 'Pick')}
              {th('br', 'Ban')}
              {th('pos', 'Oficial', 'Posição no ranking de força publicado pelo jogo')}
              {trend && <span>{days.length} dias</span>}
            </div>
            <div className="dk-scroll" ref={tableBox} onMouseLeave={() => setHover(null)}>
              {table.map((r) => {
                const fav = isFav(pool, r.champ.id, lane);
                return (
                <button
                  key={r.champ.id} className={`dk-row ${hover === r.champ.id ? 'hot' : ''} ${fav ? 'is-fav' : ''}`}
                  onClick={() => s.setOpen({ id: r.champ.id, lane })} onMouseEnter={() => setHover(r.champ.id)} onFocus={() => setHover(r.champ.id)}
                >
                  <span className="dk-row__n">{r.n}</span>
                  <span className="dk-row__champ">
                    <TierBadge tier={r.tier} />
                    <Face meta={meta} champ={r.champ} size={40} fav={fav} />
                    <span><strong>{r.champ.name}</strong><em>{r.champ.tags.map((t) => CLASS[t] ?? t).join(' · ')}</em></span>
                  </span>
                  <span className="dk-row__wr">
                    <b className={wrTone(r.stat.wr)}>{fmtPct(r.stat.wr)}</b>
                    <WinBar value={r.stat.wr} />
                  </span>
                  <span>{meta.deltaFrom && r.stat.d ? <Delta value={r.stat.d[0]} tone what="Vitória" /> : <i className="dk-none">—</i>}</span>
                  <span className="dk-row__bar"><b>{fmtPct(r.stat.pr)}</b><Bar value={r.stat.pr} max={maxPick} /></span>
                  <span className="dk-row__bar"><b>{fmtPct(r.stat.br)}</b><Bar value={r.stat.br} max={maxBan} tone="bad" /></span>
                  <span className="dk-row__pos">{r.stat.pos ? `${r.stat.pos}º` : '—'}</span>
                  {trend && <span><Spark points={series(days, rank, lane, r.champ.id)} pick={(p) => p.wr} width={92} height={28} label={`Vitória de ${r.champ.name} nos últimos ${days.length} dias`} /></span>}
                </button>
                );
              })}
              {!rows.length && <p className="muted empty">Sem estatísticas para esta rota.</p>}
            </div>
          </Panel>

          <Panel className="dk-map" icon="mapa" title="Mapa do meta" i={2} aside={<span className="muted">tamanho = taxa de ban</span>}>
            <div className="dk-plot" onMouseLeave={() => setHover(null)}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {map.y.ticks.map((t) => <line key={`y${t}`} x1="4" x2="96" y1={py(t)} y2={py(t)} className={t === 50 ? 'fifty' : ''} />)}
                {map.x.ticks.map((t) => <line key={`x${t}`} y1="4" y2="96" x1={px(t)} x2={px(t)} />)}
                <line className="mid" x1={px(map.mx)} x2={px(map.mx)} y1="4" y2="96" />
                <line className="mid" y1={py(map.my)} y2={py(map.my)} x1="4" x2="96" />
              </svg>
              {map.y.ticks.map((t) => <span key={`ly${t}`} className="dk-plot__y" style={{ top: `${py(t)}%` }}>{t}%</span>)}
              {map.x.ticks.map((t) => <span key={`lx${t}`} className="dk-plot__x" style={{ left: `${px(t)}%` }}>{String(t).replace('.', ',')}%</span>)}
              <span className="dk-plot__q dk-plot__q--tl">Joias escondidas</span>
              <span className="dk-plot__q dk-plot__q--tr">Fortes e populares</span>
              <span className="dk-plot__q dk-plot__q--bl">Fora do meta</span>
              <span className="dk-plot__q dk-plot__q--br">Populares, mas perdem</span>
              <span className="dk-plot__axis dk-plot__axis--y">Vitória</span>
              <span className="dk-plot__axis dk-plot__axis--x">Pick</span>
              {rows.map((r) => {
                const size = 26 + root(r.stat.br / maxBan) * 26;
                const fav = isFav(pool, r.champ.id, lane);
                return (
                  <button
                    key={r.champ.id} className={`dk-dot dk-dot--${r.tier.replace('+', 'p')} ${hover === r.champ.id ? 'hot' : ''} ${hover && hover !== r.champ.id ? 'cold' : ''} ${fav ? 'is-fav' : ''}`}
                    style={{ left: `${px(r.stat.pr)}%`, top: `${py(r.stat.wr)}%`, width: size, height: size }}
                    onMouseEnter={() => setHover(r.champ.id)} onFocus={() => setHover(r.champ.id)} onBlur={() => setHover(null)}
                    onClick={() => s.setOpen({ id: r.champ.id, lane })}
                    aria-label={`${r.champ.name}${fav ? ', seu favorito' : ''}: ${fmtPct(r.stat.wr)} de vitória, ${fmtPct(r.stat.pr)} de pick, ${fmtPct(r.stat.br)} de ban`}
                  >
                    <FavBox fav={fav}><img src={champIcon(meta, r.champ)} alt="" loading="lazy" draggable={false} /></FavBox>
                    <span className="dk-dot__tip">
                      <strong>{r.champ.name}{fav && <small>favorito</small>}</strong>
                      <em>{fmtPct(r.stat.wr)} vitória · {fmtPct(r.stat.pr)} pick · {fmtPct(r.stat.br)} ban</em>
                    </span>
                  </button>
                );
              })}
            </div>
            {moved.up.length + moved.down.length > 0 && (
              <div className="dk-map__movers">
                {week && meta.deltaFrom && <Span value={span} onChange={setSpan} day={day(meta.deltaFrom)} week={day(week.date)} />}
                {moved.up.length > 0 && (
                  <p><b className="up">Em alta</b>{moved.up.map((m) => <button key={m.champ.id} onClick={() => s.setOpen({ id: m.champ.id, lane })}><Face meta={meta} champ={m.champ} size={24} fav={isFav(pool, m.champ.id, lane)} /> {m.champ.name} <Delta value={m.dwr} tone /></button>)}</p>
                )}
                {moved.down.length > 0 && (
                  <p><b className="down">Em queda</b>{moved.down.map((m) => <button key={m.champ.id} onClick={() => s.setOpen({ id: m.champ.id, lane })}><Face meta={meta} champ={m.champ} size={24} fav={isFav(pool, m.champ.id, lane)} /> {m.champ.name} <Delta value={m.dwr} tone /></button>)}</p>
                )}
              </div>
            )}
          </Panel>
        </>
      ) : (
        <Panel className="dk-board" icon="tier" title="Panorama · todas as rotas" i={1} aside={<span className="muted">tier calculado pelas estatísticas oficiais, por rota</span>}>
          <div className="dk-scroll">
            <div className="dk-board__grid">
              <span />
              {LANES.map((l) => <h3 key={l.id}><LaneIcon lane={l.id} size={18} /> {l.label}</h3>)}
              {TIERS.map((tier) => (
                <div key={tier} className="dk-board__row" style={{ display: 'contents' }}>
                  <b className={`dk-board__tier tier tier--${tier.replace('+', 'p')}`}>{tier}</b>
                  {board.map(({ lane: l, by }) => (
                    <div key={l} className="dk-board__cell">
                      {(by.get(tier) ?? []).map((c) => {
                        const fav = isFav(pool, c.id, l);
                        return (
                          <button
                            key={c.id} className={fav ? 'is-fav' : ''} onClick={() => s.setOpen({ id: c.id, lane: l })}
                            title={`${c.name} · ${fmtPct(c.stats[l]?.[rank]?.wr ?? 0)} de vitória${fav ? ' · seu favorito' : ''}`}
                            aria-label={`${c.name}, tier ${tier} em ${laneLabel(l)}${fav ? ', seu favorito' : ''}`}
                          >
                            <Face meta={meta} champ={c} size={38} fav={fav} />
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
