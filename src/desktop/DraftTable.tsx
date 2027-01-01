import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent as KeyPress } from 'react';
import { champIcon, fmtBar, fmtMove, laneLabel, LANES } from '../data';
import { draftScore, draftSpots, emptyDraft, moveLane, prune, rankPool, recommend, setMyLane, suggestPoolBans, SYNERGY_LABEL, THREAT_LABEL, verdict, type DraftScore, type PoolEntry, type Spot, type Suggestion } from '../engine';
import { IconBan, IconClose, IconPlus, IconSearch, LaneIcon } from '../components/Icons';
import { LaneChips } from '../components/LaneChips';
import { along, factorSide, TICKS, useMove } from '../components/Scoreboard';
import { FavBox } from '../components/Fav';
import { PickName, PickWhy } from '../components/PickCard';
import { QuotaLine } from '../components/QuotaLine';
import { Icon } from '../icons/Icon';
import { useQuota } from '../quota';
import type { Session } from '../session';
import { deliver, draftCard } from '../share';
import { playedDraft } from '../matches/plan';
import { cached, draftKey } from '../strategy';
import type { Champion, DraftState, Lane } from '../types';
import { defenseHint, duel, profile, type Profile } from './insight';
import { cycle, keyOf, shiftDigit, step, useKeys, vacated, type Place } from './keys';
import { Face, Key, order, Panel, useMedia } from './parts';
import { ChampArt } from '../components/ChampArt';

export type PulseKind = 'ally' | 'enemy' | 'ban' | 'pick';
type Side = 'allies' | 'enemies';
/** Para onde vai o próximo campeão escolhido na grade. */
type Target = Place;

const MAX_BANS = 10;
const DRAG = 'text/x-wr-champion';
const STATE: Record<Exclude<PoolEntry['state'], 'open'>, string> = { banned: 'Banido', enemy: 'Pick do inimigo', ally: 'Pick de um aliado' };
const MODES: { side: Target['side']; label: string; key: string }[] = [
  { side: 'bans', label: 'Ban', key: 'B' },
  { side: 'allies', label: 'Aliado', key: 'A' },
  { side: 'enemies', label: 'Inimigo', key: 'I' },
  { side: 'pick', label: 'Meu pick', key: 'P' },
];

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const firstEmpty = (list: (string | null)[]) => list.findIndex((x) => !x);

/** Onde o próximo campeão deve cair depois de uma mudança: segue no mesmo lado enquanto houver vaga. */
function follow(draft: DraftState, prefer: Target['side']): Target {
  const order: Target['side'][] = [prefer, 'enemies', 'allies', 'pick'];
  for (const side of order) {
    if (side === 'bans') {
      if (draft.bans.length < MAX_BANS) return { side };
    } else if (side === 'pick') {
      if (!draft.pick) return { side };
    } else {
      const index = firstEmpty(draft[side]);
      if (index >= 0) return { side, index };
    }
  }
  return { side: 'bans' };
}

function ProfileLine({ p, side }: { p: Profile; side: Side }) {
  if (!p.count) return <p className="dk-prof dk-prof--empty">{side === 'allies' ? 'O perfil do seu time aparece aqui.' : 'O perfil do time inimigo aparece aqui.'}</p>;
  const ad = Math.round(p.physical * 100);
  const hint = side === 'enemies' ? defenseHint(p) : null;
  return (
    <div className="dk-prof">
      <div className="dk-prof__bar" role="img" aria-label={`Dano: ${ad}% físico, ${100 - ad}% mágico`}>
        <i style={{ width: `${ad}%` }} />
      </div>
      <p>
        <span><Icon name="dano-fisico" size={14} /> {ad}% físico</span>
        <span><Icon name="dano-magico" size={14} /> {100 - ad}% mágico</span>
        <span className={p.frontline ? '' : 'warn'}><Icon name="tanque" size={14} /> {p.frontline ? `${p.frontline} na frente` : 'sem linha de frente'}</span>
      </p>
      {hint && <p className="dk-prof__hint">{hint}</p>}
    </div>
  );
}

/** Transforma o draft em imagem (a mesma do celular) e entrega pela folha de compartilhar ou como download. */
function ShareButton({ s, board }: { s: Session; board: DraftScore }) {
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle');
  const share = async () => {
    setState('busy');
    try {
      const site = `${location.host}${location.pathname}`.replace(/\/$/, '');
      const blob = await draftCard({ meta: s.meta, rank: s.rank, draft: s.draft, score: board, site });
      const how = await deliver(blob, `wr-draft-${s.draft.pick ?? s.draft.lane}.png`.toLowerCase(), 'Meu draft no WR Draft');
      setState(how === 'downloaded' ? 'saved' : 'idle');
    } catch {
      setState('failed');
    }
  };
  // O aviso some sozinho: o botão volta a oferecer a ação
  useEffect(() => {
    if (state !== 'saved' && state !== 'failed') return;
    const t = setTimeout(() => setState('idle'), 4000);
    return () => clearTimeout(t);
  }, [state]);
  const label = { idle: 'Compartilhar', busy: 'Montando a imagem…', saved: 'Imagem salva nos downloads', failed: 'Não deu agora. Tentar de novo' }[state];
  return (
    <button className="link dk-share" disabled={!board.seats.length || state === 'busy'} onClick={share} title={board.seats.length ? 'Gera uma imagem do draft com a previsão' : 'Disponível depois do primeiro pick'}>
      <span role="status">{label}</span>
    </button>
  );
}

/** Mesa de draft: seu time à esquerda, inimigos à direita, e no meio a barra, os bans, a recomendação e a grade. */
export function DraftTable({ s, busy, undo, onPulse }: { s: Session; busy: boolean; undo: () => DraftState | null; onPulse: (kind: PulseKind) => void }) {
  const { meta, rank, draft, setDraft, record } = s;
  const favorites = s.store.pool[draft.lane] ?? NONE;
  const [target, setTarget] = useState<Target>(() => follow(draft, draft.allies.some(Boolean) || draft.enemies.some(Boolean) ? 'enemies' : 'bans'));
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Lane | null>(null);
  const [limit, setLimit] = useState(6);
  const [over, setOver] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const tiles = useRef<HTMLDivElement>(null);
  // Campeão marcado na grade pelas setas; sem marca, vale o primeiro resultado da busca
  const [mark, setMark] = useState<string | null>(null);
  // O que acabou de acontecer, para conferir de relance sem procurar na tela
  const [said, setSaid] = useState('');

  const pool = useMemo(() => rankPool(meta, rank, draft, favorites), [meta, rank, draft, favorites]);
  const others = useMemo(() => recommend(meta, rank, draft, favorites), [meta, rank, draft, favorites]);
  const banHints = useMemo(() => suggestPoolBans(meta, rank, draft, favorites), [meta, rank, draft, favorites]);
  const board = useMemo(() => draftScore(meta, rank, draft, record), [meta, rank, draft, record]);
  const move = useMove(board);
  const started = board.seats.length > 0;
  const quota = useQuota();
  const played = playedDraft(draft);
  // Quantos pares aparecem na faixa da barra antes do "+N": em tela baixa, só o que cabe numa linha
  const maxEdges = useMedia('(max-height: 760px)') ? 4 : 7;
  // Em janela estreita só cabem duas sugestões de ban
  const maxHints = useMedia('(max-width: 1360px)') ? 2 : 3;

  const mine = draft.pick ? meta.champions[draft.pick] ?? null : null;
  const champs = (ids: (string | null)[]) => ids.map((id) => (id ? meta.champions[id] : null)).filter((c): c is Champion => !!c);
  const allies = champs(draft.allies);
  const enemies = champs(draft.enemies);
  const picks = allies.length + enemies.length;
  const dirty = picks > 0 || draft.bans.length > 0 || !!draft.pick;
  const open = pool.filter((p) => p.state === 'open');
  // Com o pick confirmado, ele sobe para o topo da lista: é sobre ele que a estratégia vai ser gerada
  const poolView = useMemo(() => (draft.pick ? [...pool].sort((a, b) => Number(b.champ.id === draft.pick) - Number(a.champ.id === draft.pick)) : pool), [pool, draft.pick]);
  // Sem favorito disponível, a lista geral deixa de ser plano B e vira a recomendação
  const fallback = !open.length;
  const shown = fallback ? Math.max(limit, 8) : limit;
  const allyProfile = useMemo(() => profile(mine ? [mine, ...allies] : allies), [mine, draft.allies, meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const enemyProfile = useMemo(() => profile(enemies), [draft.enemies, meta]); // eslint-disable-line react-hooks/exhaustive-deps
  // A rota de cada campeão, a mesma da barra e da Estratégia: a sua é sua, os aliados ficam com as outras quatro
  const spots = useMemo(() => draftSpots(meta, rank, draft), [meta, rank, draft]);

  const where = (id: string): 'ally' | 'enemy' | 'ban' | 'mine' | null =>
    draft.pick === id ? 'mine' : draft.bans.includes(id) ? 'ban' : draft.allies.includes(id) ? 'ally' : draft.enemies.includes(id) ? 'enemy' : null;

  const commit = (next: DraftState, kind: PulseKind, prefer: Target['side']) => {
    setDraft(next);
    setTarget(follow(next, prefer));
    setQ('');
    setMark(null);
    onPulse(kind);
  };
  /** Põe o campeão num lugar; se ele já estava em outro, sai de lá. */
  const put = (id: string, to: Target) => {
    // prune: quem troca de lugar perde a rota confirmada do lugar antigo
    const clean: DraftState = prune({
      ...draft,
      allies: draft.allies.map((v) => (v === id ? null : v)),
      enemies: draft.enemies.map((v) => (v === id ? null : v)),
      bans: draft.bans.filter((b) => b !== id),
      pick: draft.pick === id ? null : draft.pick,
    });
    if (to.side === 'bans') {
      if (clean.bans.length >= MAX_BANS) return;
      setSaid(`${meta.champions[id].name} banido`);
      commit({ ...clean, bans: [...clean.bans, id] }, 'ban', 'bans');
    } else if (to.side === 'pick') {
      setSaid(`${meta.champions[id].name} é o seu pick`);
      commit({ ...clean, pick: id }, 'pick', 'enemies');
    } else {
      setSaid(`${meta.champions[id].name} em ${to.side === 'allies' ? 'aliado' : 'inimigo'} ${to.index + 1}`);
      commit({ ...clean, [to.side]: clean[to.side].map((v, i) => (i === to.index ? id : v)) }, to.side === 'allies' ? 'ally' : 'enemy', to.side);
    }
  };
  const place = (id: string) => {
    if (where(id)) return;
    put(id, target);
  };
  const clear = (side: Side, index: number) => {
    const next = prune({ ...draft, [side]: draft[side].map((v, i) => (i === index ? null : v)) });
    setDraft(next);
    setTarget({ side, index });
  };
  const unban = (id: string) => setDraft({ ...draft, bans: draft.bans.filter((b) => b !== id) });
  const choose = (id: string | null) => {
    setDraft({ ...draft, pick: id });
    setSaid(id ? `${meta.champions[id].name} é o seu pick` : '');
    if (id) onPulse('pick');
    else setTarget({ side: 'pick' });
  };
  const arm = (side: Target['side']) => {
    if (side === 'bans' || side === 'pick') setTarget({ side });
    else {
      const index = firstEmpty(draft[side]);
      if (index >= 0) setTarget({ side, index });
    }
  };
  const reset = (lane = draft.lane) => {
    setDraft(emptyDraft(lane));
    setTarget({ side: 'bans' });
    setLimit(6);
    setQ('');
    setMark(null);
    if (dirty) setSaid('Novo draft');
  };
  const back = () => {
    const prev = undo();
    setSaid(prev ? 'Desfeito' : 'Nada para desfazer');
    if (prev) setTarget(vacated(draft, prev) ?? follow(prev, target.side));
  };
  const setLane = (lane: Lane) => {
    if (lane !== draft.lane) setDraft(setMyLane({ ...draft, pick: null }, lane));
  };
  const relane = (id: string) => (lane: Lane) => setDraft(moveLane(meta, rank, draft, id, lane));
  /** Quantos pontos o campeão move, com a conta na dica. O sinal é sempre do ponto de vista do seu time. */
  const points = (id: string) => {
    const seat = board.seats.find((x) => x.champ.id === id);
    if (!seat) return null;
    const v = Math.round(seat.points * 10) / 10;
    return (
      <small className={`dk-slot__pts ${v > 0 ? 'ally' : v < 0 ? 'enemy' : ''}`} title={seat.why.map((w) => `${w.text}: ${fmtMove(w.points)}`).join('\n')}>{fmtMove(v)}</small>
    );
  };

  // O alvo guardado pode ter deixado de existir (draft trocado em outra tela, vaga preenchida)
  useEffect(() => {
    const gone =
      (target.side === 'bans' && draft.bans.length >= MAX_BANS) ||
      (target.side === 'pick' && !!draft.pick) ||
      ((target.side === 'allies' || target.side === 'enemies') && !!draft[target.side][target.index]);
    if (gone) setTarget(follow(draft, target.side));
  }, [draft, target]);

  const all = useMemo(() => Object.values(meta.champions).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [meta]);
  const needle = fold(q);
  const list = useMemo(() => {
    const starts = (c: Champion) => fold(c.name).startsWith(needle) || fold(c.id).startsWith(needle);
    return all
      // quem digita um nome quer achar o campeão, esteja ele na rota filtrada ou não
      .filter((c) => (needle ? fold(c.name).includes(needle) || fold(c.id).includes(needle) : !filter || c.lanes.includes(filter) || !!c.stats[filter]))
      .sort((a, b) => (needle ? Number(starts(b)) - Number(starts(a)) : 0));
  }, [all, needle, filter]);
  // O campeão que o Enter coloca. Com a busca vazia e nada marcado não há nenhum: um Enter solto não registra nada
  const next = list.find((c) => c.id === mark && !where(c.id)) ?? (needle ? list.find((c) => !where(c.id)) : undefined);
  const nextId = next?.id;
  useEffect(() => {
    if (nextId) tiles.current?.querySelector('.dk-tile--next')?.scrollIntoView({ block: 'nearest' });
  }, [nextId]);

  // ---------- teclado ----------
  const banning = target.side === 'bans' && !mine;
  const hints = !picks && !mine ? banHints.slice(0, maxHints) : [];
  // As sugestões que Shift+número aceita, na ordem em que aparecem. Com o destino em Ban, o número registra que o campeão foi banido
  const offers: string[] = mine
    ? []
    : [...new Set([...(banning ? hints : []), ...poolView.filter((p) => p.state === 'open'), ...others.slice(0, shown)].map((p) => p.champ.id))].slice(0, 9);
  const offerKey = (id: string, on = true) => {
    const n = offers.indexOf(id);
    return on && n >= 0 ? <Key tone={banning ? 'ban' : undefined}>⇧{n + 1}</Key> : null;
  };
  const accept = (n: number) => {
    const id = offers[n - 1];
    if (!id) return;
    if (banning) put(id, { side: 'bans' });
    else choose(id);
  };
  const isFull = (side: Target['side']) =>
    side === 'bans' ? draft.bans.length >= MAX_BANS : side === 'pick' ? !!draft.pick : firstEmpty(draft[side]) < 0;
  /** Marca o destino e já abre a busca: a próxima tecla é o nome do campeão. */
  const aim = (side: Target['side']) => {
    if (side === 'pick' && draft.pick) choose(null);
    else if (isFull(side)) {
      setSaid(side === 'bans' ? 'Os bans já estão completos' : side === 'allies' ? 'Seu time já está completo' : 'O time inimigo já está completo');
      return;
    } else arm(side);
    search.current?.focus();
  };

  useKeys(!busy, (key, e) => {
    const n = shiftDigit(e);
    const mode = MODES.find((m) => m.key.toLowerCase() === key);
    if (n) accept(n);
    else if (key === '/' || key === ' ') search.current?.focus();
    else if (mode) aim(mode.side);
    else if (key === 'Backspace' || key === 'undo') back();
    else if (key === 'n') reset();
    else if (key === 'r') setLane(cycle(LANES.map((l) => l.id), draft.lane, e.shiftKey));
    else if (key === 'g' && mine) s.setStrategy(true);
    else return;
    e.preventDefault();
  });

  const onSearchKey = (e: KeyPress<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const key = keyOf(e.nativeEvent);
    const n = shiftDigit(e.nativeEvent);
    const arrow = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[key ?? ''];
    if (key === 'Escape') {
      if (q || mark) {
        setQ('');
        setMark(null);
      } else e.currentTarget.blur();
    } else if (n) {
      if (!e.repeat) accept(n);
    } else if (key === 'Enter') {
      if (!next || e.repeat) return;
      if (e.shiftKey) s.setOpen({ id: next.id });
      else place(next.id);
    } else if (arrow) {
      const wide = key === 'ArrowUp' || key === 'ArrowDown';
      if (!next && !wide) return;
      const cols = wide && tiles.current ? getComputedStyle(tiles.current).gridTemplateColumns.split(' ').length : 1;
      const free = list.map((c) => !where(c.id));
      const to = next ? step(free, list.indexOf(next), arrow * cols) : free.indexOf(true);
      if (list[to]) setMark(list[to].id);
    } else if (!q && key === ' ') {
      const open = MODES.map((m) => m.side).filter((side) => side === target.side || !isFull(side));
      if (!e.repeat) {
        arm(cycle(open, target.side, e.shiftKey));
        // o último aviso falava do destino anterior
        setSaid('');
      }
    } else if (!q && (key === 'Backspace' || key === 'undo')) {
      // tecla presa apagando a busca não pode sair apagando o draft
      if (!e.repeat) back();
    } else if (!q && (key === '1' || key === '2' || key === '3')) {
      s.go(key === '1' ? 'home' : key === '2' ? 'draft' : 'meta');
    } else if (!q && key === '/') {
      // já está na busca
    } else return;
    e.preventDefault();
  };

  // ---------- arrastar da grade para um lugar ----------
  const dragOver = (key: string) => (e: DragEvent) => {
    if (!e.dataTransfer.types.includes(DRAG)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (over !== key) setOver(key);
  };
  const dragLeave = (key: string) => () => setOver((o) => (o === key ? null : o));
  const drop = (to: Target) => (e: DragEvent) => {
    const id = e.dataTransfer.getData(DRAG);
    setOver(null);
    if (!id || !meta.champions[id]) return;
    e.preventDefault();
    put(id, to);
  };
  const dropProps = (key: string, to: Target) => ({ onDragOver: dragOver(key), onDragLeave: dragLeave(key), onDrop: drop(to) });

  const targetLabel =
    target.side === 'bans' ? 'os bans' : target.side === 'pick' ? 'o seu pick' : `${target.side === 'allies' ? 'aliado' : 'inimigo'} ${target.index + 1}`;

  const slot = (side: Side, index: number) => {
    const id = draft[side][index];
    const c = id ? meta.champions[id] : null;
    const key = `${side}:${index}`;
    const armed = target.side === side && target.index === index;
    const word = side === 'allies' ? 'Aliado' : 'Inimigo';
    if (!c) {
      return (
        <button key={key} className={`dk-slot ${armed ? 'armed' : ''} ${over === key ? 'over' : ''}`} onClick={() => { setTarget({ side, index }); search.current?.focus(); }} aria-pressed={armed} {...dropProps(key, { side, index })}>
          <IconPlus />
          <span>{word} {index + 1}</span>
        </button>
      );
    }
    const spot: Spot = spots[side].get(c.id) ?? { lane: c.lanes[0] ?? draft.lane, locked: false, odds: {} };
    return (
      <div key={key} className={`dk-slot dk-slot--full ${over === key ? 'over' : ''}`} {...dropProps(key, { side, index })}>
        <ChampArt className="dk-slot__art" champ={c} atX={side === 'enemies' ? 0.32 : 0.68} atY={0.4} />
        <button className="dk-slot__main" onClick={() => s.setOpen({ id: c.id, lane: spot.lane })} aria-label={`${word} ${index + 1}: ${c.name}. Abrir ficha`}>
          <strong>{c.name}</strong>
          {points(c.id)}
        </button>
        <LaneChips champ={c} rank={rank} spot={spot} blocked={side === 'allies' ? draft.lane : undefined} onPick={relane(c.id)} />
        <button className="dk-slot__x" onClick={() => clear(side, index)} aria-label={`Remover ${c.name}`}><IconClose /></button>
      </div>
    );
  };

  const versusStrip = (p: Suggestion) =>
    enemies.length > 0 && (
      <span className="dk-vs" aria-hidden="true">
        {enemies.map((e) => {
          const v = duel(p.champ, draft.lane, e, spots.enemies.get(e.id)?.lane ?? e.lanes[0] ?? draft.lane);
          return <img key={e.id} className={v} src={champIcon(meta, e)} alt="" title={v === 'wins' ? `Leva vantagem sobre ${e.name}` : v === 'loses' ? `Sofre contra ${e.name}` : `Sem vantagem registrada contra ${e.name}`} />;
        })}
      </span>
    );

  return (
    <div className="dk-view dk-draft">
      {/* ---------- seu time ---------- */}
      <aside className="dk-team dk-team--ally" style={order(0)} aria-label="Seu time">
        <header>
          <h2 className="ally">Seu time</h2>
          <span className="dk-num">{allies.length + (mine ? 1 : 0)}/5</span>
        </header>
        <div className="dk-slots">
          {mine ? (
            <div className={`dk-slot dk-slot--full dk-slot--me ${over === 'pick' ? 'over' : ''}`} {...dropProps('pick', { side: 'pick' })}>
              <ChampArt className="dk-slot__art" champ={mine} atX={0.68} atY={0.4} />
              <button className="dk-slot__main" onClick={() => s.setOpen({ id: mine.id, lane: draft.lane })} aria-label={`Você: ${mine.name}. Abrir ficha`}>
                <strong>{mine.name}</strong>
                <em>Você {points(mine.id)}</em>
              </button>
              <LaneChips champ={mine} rank={rank} spot={{ lane: draft.lane, locked: true, odds: {} }} onPick={relane(mine.id)} />
              <button className="dk-slot__x" onClick={() => choose(null)} aria-label="Trocar o seu pick"><IconClose /></button>
            </div>
          ) : (
            <button className={`dk-slot dk-slot--me ${target.side === 'pick' ? 'armed' : ''} ${over === 'pick' ? 'over' : ''}`} onClick={() => { setTarget({ side: 'pick' }); search.current?.focus(); }} aria-pressed={target.side === 'pick'} {...dropProps('pick', { side: 'pick' })}>
              <LaneIcon lane={draft.lane} size={24} />
              <span>Você · {laneLabel(draft.lane)}</span>
            </button>
          )}
          {draft.allies.map((_, i) => slot('allies', i))}
        </div>
        <ProfileLine p={allyProfile} side="allies" />
      </aside>

      {/* ---------- centro ---------- */}
      <div className="dk-center">
        <section className="dk-panel dk-scale" style={order(1)}>
          <header className="dk-scale__head">
            <h2 className="lanetag"><LaneIcon lane={draft.lane} size={18} /> Draft · {laneLabel(draft.lane)}</h2>
            <div className="dk-laneswitch" role="radiogroup" aria-label="Sua rota neste draft">
              {LANES.map((l) => (
                <button key={l.id} role="radio" aria-checked={draft.lane === l.id} aria-label={l.label} title={l.label} className={draft.lane === l.id ? 'on' : ''} onClick={() => setLane(l.id)}>
                  <LaneIcon lane={l.id} size={18} />
                </button>
              ))}
            </div>
            <ShareButton s={s} board={board} />
            <button className="link" disabled={!dirty} onClick={() => reset()}>Novo draft <Key>N</Key></button>
          </header>
          <div className="dk-gauge" role="img" aria-label={`Previsão do draft: seu time ${fmtBar(board.mine)}, inimigos ${fmtBar(board.theirs)}`}>
            <b className="ally">{fmtBar(board.mine)}</b>
            <div className="dk-gauge__mid">
              <div className="dk-gauge__bar" style={{ '--split': `${along(board.mine)}%` } as CSSProperties}>
                <i className="dk-gauge__spark" />
              </div>
              <div className="dk-gauge__ticks" aria-hidden="true">{TICKS.map((t) => <span key={t} style={{ left: `${along(t)}%` }}>{t}</span>)}</div>
            </div>
            <b className="enemy">{fmtBar(board.theirs)}</b>
          </div>
          <p className="dk-scale__read" role="status">
            {started ? (
              <>
                <b className={board.lead === 'mine' ? 'ally' : board.lead === 'theirs' ? 'enemy' : ''}>{verdict(board)}</b>
                {move && <> · {move.text}: <b className={move.points > 0 ? 'ally' : move.points < 0 ? 'enemy' : ''}>{fmtMove(move.points)}</b></>}
                {board.partial && ' · parcial, faltam picks'} · estimativa só pelo draft
              </>
            ) : (
              'Começa meio a meio. Cada pick, dos dois lados, empurra a barra.'
            )}
          </p>
          {started && (
            <ul className="dk-factors" aria-label="De onde vêm os pontos">
              {board.factors.map((f) => {
                const { side, size, text } = factorSide(f);
                return (
                  <li key={f.key} className={side ?? ''} aria-label={`${f.label}: ${fmtMove(f.points)} para o seu time`} title={f.key === 'you' ? `Suas partidas com o seu pick, comparadas ao que se espera dele: ${fmtMove(f.points)}` : `${f.label}: ${fmtMove(f.points)} para o seu time`}>
                    <span className="dk-factor__label">{f.label}</span>
                    <span className="dk-factor__row" aria-hidden="true">
                      <b className="ally">{side === 'mine' && text}</b>
                      <span className="dk-factor__bar">{side === 'mine' && <i className="mine" style={{ width: `${size}%` }} />}</span>
                      <span className="dk-factor__bar">{side === 'theirs' && <i className="theirs" style={{ width: `${size}%` }} />}</span>
                      <b className="enemy">{side === 'theirs' && text}</b>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {board.edges.length > 0 && (
            <ul className="dk-edges" aria-label="De onde vêm os pontos de confronto e de sinergia">
              {board.edges.slice(0, maxEdges).map((e) => {
                const side = e.side === 'mine' ? 'ally' : 'enemy';
                return e.kind === 'counter' ? (
                  <li key={`c${e.from.id}-${e.to.id}`} className={side} title={`${e.from.name} countera ${e.to.name} · ${THREAT_LABEL[e.grade]}`}>
                    {e.from.name} <i>›</i> {e.to.name}
                  </li>
                ) : (
                  <li key={`s${e.from.id}-${e.to.id}`} className={`bond ${side}`} title={`Sinergia ${SYNERGY_LABEL[e.grade]} ${e.side === 'mine' ? 'no seu time' : 'no time inimigo'}: ${e.from.name} e ${e.to.name}`}>
                    <Icon name="sinergia" size={13} weight={2.2} /> {e.from.name} <i>+</i> {e.to.name}
                  </li>
                );
              })}
              {board.edges.length > maxEdges && <li className="rest" title={board.edges.slice(maxEdges).map((e) => `${e.from.name} ${e.kind === 'counter' ? '›' : '+'} ${e.to.name}`).join(' · ')}>+{board.edges.length - maxEdges}</li>}
            </ul>
          )}
        </section>

        <section className={`dk-panel dk-banbar ${target.side === 'bans' ? 'armed' : ''} ${over === 'bans' ? 'over' : ''}`} style={order(2)} {...dropProps('bans', { side: 'bans' })}>
          <h2><IconBan size={16} /> Bans</h2>
          <div className="bans">
            {draft.bans.map((id) => {
              const c = meta.champions[id];
              return c ? (
                <button key={id} className="ban" onClick={() => unban(id)} aria-label={`Remover ban de ${c.name}`} title={`${c.name}: clique para desfazer`}>
                  <img src={champIcon(meta, c)} alt="" />
                </button>
              ) : null;
            })}
            {draft.bans.length < MAX_BANS && (
              <button className="ban ban--add" onClick={() => { setTarget({ side: 'bans' }); search.current?.focus(); }} aria-label="Adicionar ban" aria-pressed={target.side === 'bans'}><IconPlus /></button>
            )}
          </div>
          {hints.length > 0 && (
            <ul className="dk-banhints" aria-label={fallback ? 'Os mais fortes do meta' : 'Sugestões para proteger seu pool'}>
              {hints.map((b) => (
                <li key={b.champ.id}>
                  <button onClick={() => put(b.champ.id, { side: 'bans' })} title={`Banir ${b.champ.name}`}>
                    <span className="ban ban--hint"><img src={champIcon(meta, b.champ)} alt="" /></span>
                    <span><strong>{b.champ.name} {offerKey(b.champ.id, banning)}</strong><em>{b.reason}</em></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(picks > 0 || mine) && !draft.bans.length && <span className="muted dk-banbar__hint">Registre aqui os bans dos dois times.</span>}
        </section>

        <div className="dk-work">
          <Panel className="dk-recs" icon="sugestao" title="Recomendação" i={3} aside={<span className="muted">{mine ? 'pick confirmado' : picks ? 'recalculada a cada pick' : 'pelo meta atual'}</span>}>
            <div className="dk-scroll">
              <h3 className="dk-sub">Seu pool</h3>
              {pool.length ? (
                <ol className="dk-reclist">
                  {poolView.map((p, i) => {
                    const best = !mine && p.state === 'open' && i === 0;
                    const chosen = draft.pick === p.champ.id;
                    return (
                      <li key={p.champ.id} className={`dk-rec ${best ? 'dk-rec--best' : ''} ${chosen ? 'dk-rec--mine' : ''} ${p.state !== 'open' ? 'dk-rec--out' : ''} ${mine && !chosen ? 'dk-rec--dim' : ''}`}>
                        {best && picks > 0 && <span className="pick__tag" aria-hidden="true">melhor pick!</span>}
                        <button className="dk-rec__main" onClick={() => s.setOpen({ id: p.champ.id, lane: draft.lane })}>
                          <span className="dk-offer"><Face meta={meta} champ={p.champ} size={52} />{offerKey(p.champ.id)}</span>
                          <span className="pick__body">
                            <PickName pick={p} />
                            {p.state === 'open' ? <PickWhy pick={p} /> : <span className="pick__why"><em className="bad">{STATE[p.state]}</em></span>}
                            {p.state === 'open' && versusStrip(p)}
                          </span>
                          {p.state === 'open' && <span className="pick__score">{Math.round(p.score)}</span>}
                        </button>
                        <div className="dk-rec__acts">
                          {p.state === 'banned' ? (
                            <button className="chip" onClick={() => unban(p.champ.id)}>Desfazer ban</button>
                          ) : p.state === 'open' && chosen ? (
                            <>
                              <span className="fav__tag">Seu pick</span>
                              <button className="chip" onClick={() => choose(null)}>Trocar</button>
                            </>
                          ) : p.state === 'open' ? (
                            <>
                              <button className="chip chip--ban" onClick={() => put(p.champ.id, { side: 'bans' })}><IconBan size={14} /> Foi banido</button>
                              <button className="chip chip--go" onClick={() => choose(p.champ.id)}>Escolhi este</button>
                            </>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="muted note">
                  Você ainda não tem favoritos em {laneLabel(draft.lane)}. <button className="link" onClick={() => s.setEditing(draft.lane)}>Escolher favoritos</button>
                </p>
              )}
              {pool.length > 0 && fallback && <p className="notice">Nenhum favorito sobrou. As melhores opções fora do seu pool estão logo abaixo.</p>}
              {mine && !favorites.includes(mine.id) && (
                <div className="dk-rec dk-rec--mine">
                  <button className="dk-rec__main" onClick={() => s.setOpen({ id: mine.id, lane: draft.lane })}>
                    <Face meta={meta} champ={mine} size={52} />
                    <span className="pick__body">
                      <span className="pick__name"><span>{mine.name}</span></span>
                      <span className="pick__why"><em className="meta">Fora do seu pool</em></span>
                    </span>
                  </button>
                  <div className="dk-rec__acts">
                    <span className="fav__tag">Seu pick</span>
                    <button className="chip" onClick={() => choose(null)}>Trocar</button>
                  </div>
                </div>
              )}

              <h3 className="dk-sub">{pool.length ? 'Fora do seu pool' : 'Melhores picks'}</h3>
              <ol className="dk-reclist dk-reclist--flat">
                {others.slice(0, shown).map((p, i) => {
                  const best = fallback && i === 0 && !mine;
                  return (
                    <li key={p.champ.id} className={`dk-rec ${best ? 'dk-rec--best' : ''}`}>
                      {best && picks > 0 && <span className="pick__tag" aria-hidden="true">melhor pick!</span>}
                      <button className="dk-rec__main" onClick={() => s.setOpen({ id: p.champ.id, lane: draft.lane })}>
                        <span className="dk-pick__rank">{i + 1}</span>
                        <span className="dk-offer"><Face meta={meta} champ={p.champ} size={44} />{offerKey(p.champ.id)}</span>
                        <span className="pick__body">
                          <PickName pick={p} />
                          <PickWhy pick={p} />
                          {versusStrip(p)}
                        </span>
                        <span className="pick__score">{Math.round(p.score)}</span>
                      </button>
                      <button className="dk-rec__go" onClick={() => choose(p.champ.id)} aria-label={`Escolhi ${p.champ.name}`} aria-pressed={draft.pick === p.champ.id}>Escolhi</button>
                    </li>
                  );
                })}
              </ol>
              {shown < others.length && <button className="more" onClick={() => setLimit(shown + 10)}>Ver mais</button>}
            </div>
            {mine && (
              <div className="dk-recs__cta">
                <button className="paint" onClick={() => s.setStrategy(true)}>Gerar estratégia <Key>G</Key></button>
                <QuotaLine quota={quota} saved={!!cached(draftKey(meta, rank, draft))} />
                {played && <p className="cta__after">Já jogou? <button className="link" onClick={() => s.importPlayed(played)}>Importar esta partida</button></p>}
              </div>
            )}
          </Panel>

          <Panel className="dk-grid" icon="escolha" title="Campeões" i={4} aside={<span className="muted">vai para <b>{targetLabel}</b></span>}>
            <div className="dk-modes" role="radiogroup" aria-label="Onde colocar o campeão escolhido">
              {MODES.map((m) => {
                const full =
                  (m.side === 'bans' && draft.bans.length >= MAX_BANS) ||
                  ((m.side === 'allies' || m.side === 'enemies') && firstEmpty(draft[m.side]) < 0);
                return (
                  <button key={m.side} role="radio" aria-checked={target.side === m.side} disabled={full} className={`${target.side === m.side ? 'on' : ''} dk-modes--${m.side}`} onClick={() => arm(m.side)}>
                    {m.label} <Key>{m.key}</Key>
                  </button>
                );
              })}
            </div>
            <div className="dk-find">
              <label className="search">
                <IconSearch />
                <span className="sr">Buscar campeão</span>
                <input
                  ref={search} value={q} onChange={(e) => { setQ(e.target.value); setMark(null); }} placeholder="Buscar campeão" autoComplete="off" autoCorrect="off" spellCheck={false}
                  onKeyDown={onSearchKey}
                />
                <Key>/</Key>
              </label>
              <div className="dk-find__lanes">
                {LANES.map((l) => (
                  <button key={l.id} className={filter === l.id ? 'on' : ''} onClick={() => setFilter(filter === l.id ? null : l.id)} aria-pressed={filter === l.id} aria-label={`Só ${l.label}`} title={`Só ${l.label}`}>
                    <LaneIcon lane={l.id} size={18} />
                  </button>
                ))}
              </div>
            </div>
            <p className="dk-hint">
              <span role="status">
                {next ? <><b>{next.name}</b> vai para {targetLabel}</> : needle ? 'Nenhum campeão livre com esse nome' : said}
              </span>
              <span className="dk-hint__keys" aria-hidden="true">
                {next ? <><Key>Enter</Key> coloca</> : needle ? <><Key>Esc</Key> limpa</> : <><Key>Espaço</Key> troca o destino <Key>Backspace</Key> desfaz</>}
              </span>
            </p>
            <div className="dk-scroll dk-tiles" ref={tiles}>
              {list.map((c) => {
                const at = where(c.id);
                return (
                  <div key={c.id} className={`dk-tile ${at ? `dk-tile--${at}` : ''} ${c === next ? 'dk-tile--next' : ''}`}>
                    <button
                      className="dk-tile__main" disabled={!!at} onClick={() => place(c.id)} draggable={!at}
                      onDragStart={(e) => { e.dataTransfer.setData(DRAG, c.id); e.dataTransfer.effectAllowed = 'copy'; }}
                      aria-label={`${c.name}${favorites.includes(c.id) ? ', seu favorito' : ''}${at ? ' (já está no draft)' : `: colocar em ${targetLabel}`}`}
                    >
                      <FavBox fav={favorites.includes(c.id)}><img src={champIcon(meta, c)} alt="" loading="lazy" draggable={false} /></FavBox>
                      <span>{c.name}</span>
                    </button>
                    <button className="dk-tile__info" onClick={() => s.setOpen({ id: c.id })} aria-label={`Ficha de ${c.name}`} title="Abrir a ficha"><Icon name="info" size={14} weight={2.2} /></button>
                  </div>
                );
              })}
              {!list.length && <p className="muted empty">Nenhum campeão encontrado.</p>}
            </div>
          </Panel>
        </div>
      </div>

      {/* ---------- inimigos ---------- */}
      <aside className="dk-team dk-team--enemy" style={order(5)} aria-label="Time inimigo">
        <header>
          <h2 className="enemy">Inimigos</h2>
          <span className="dk-num">{enemies.length}/5</span>
        </header>
        <div className="dk-slots">{draft.enemies.map((_, i) => slot('enemies', i))}</div>
        <ProfileLine p={enemyProfile} side="enemies" />
      </aside>
    </div>
  );
}

const NONE: string[] = [];
