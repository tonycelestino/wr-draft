import { useEffect, useMemo, useState } from 'react';
import { champIcon, LANES } from '../data';
import type { Lane, Meta, Rank } from '../types';
import { FavBox } from './Fav';
import { IconBan, IconClose, IconSearch, LaneIcon } from './Icons';

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

interface Props {
  meta: Meta;
  rank: Rank;
  title: string;
  taken: string[];
  /** Favoritos a marcar na grade, para achá-los de relance. */
  favorites?: string[];
  /** Rota já filtrada ao abrir. */
  lane?: Lane;
  /** Com um destino já escolhido (um espaço do time, a lista de bans): o toque coloca o campeão e fecha. */
  onPick?: (id: string) => void;
  /**
   * Sem destino: o toque escolhe o campeão e a barra de baixo pergunta o lado. A tela fica aberta para o próximo.
   * `free` diz quantas vagas restam em cada lado.
   */
  onPlace?: (id: string, side: Side) => void;
  free?: Record<Side, number>;
  onClose: () => void;
}

export type Side = 'allies' | 'enemies' | 'bans';
const SIDES: { id: Side; label: string; done: string }[] = [
  { id: 'allies', label: 'Aliado', done: 'entrou no seu time' },
  { id: 'enemies', label: 'Inimigo', done: 'entrou nos inimigos' },
  { id: 'bans', label: 'Ban', done: 'foi para os bans' },
];

export function Picker({ meta, title, taken, favorites = NONE, lane: startLane, onPick, onPlace, free, onClose }: Props) {
  const [q, setQ] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [last, setLast] = useState('');
  const [lane, setLane] = useState<Lane | null>(startLane ?? null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const all = useMemo(() => Object.values(meta.champions).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [meta]);
  const needle = fold(q);
  const starts = (c: (typeof all)[number]) => fold(c.name).startsWith(needle) || fold(c.id).startsWith(needle);
  const list = all
    // quem digita um nome quer achar o campeão, esteja ele na rota filtrada ou não
    .filter((c) => (needle ? fold(c.name).includes(needle) || fold(c.id).includes(needle) : !lane || c.lanes.includes(lane) || !!c.stats[lane]))
    // quem começa com o texto digitado vem antes de quem só o contém
    .sort((a, b) => (needle ? Number(starts(b)) - Number(starts(a)) : 0));

  const tap = (id: string) => (onPick ? onPick(id) : setChosen(chosen === id ? null : id));
  const picked = chosen && !taken.includes(chosen) ? meta.champions[chosen] : null;
  const send = (side: Side) => {
    if (!picked || !onPlace) return;
    onPlace(picked.id, side);
    setLast(`${picked.name} ${SIDES.find((s) => s.id === side)!.done}.`);
    setChosen(null);
    setQ('');
  };

  return (
    <div className={`sheet sheet--picker ${onPlace ? 'sheet--place' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet__bar">
        <h2>{title}</h2>
        <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>
      </div>
      <div className="search">
        <IconSearch />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar campeão" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          onKeyDown={(e) => { if (e.key === 'Enter' && list.length && !taken.includes(list[0].id)) tap(list[0].id); }} />
      </div>
      <div className="chips">
        {LANES.map((l) => (
          <button key={l.id} className={lane === l.id ? 'on' : ''} onClick={() => setLane(lane === l.id ? null : l.id)} aria-pressed={lane === l.id} aria-label={l.label}>
            <LaneIcon lane={l.id} size={18} />
          </button>
        ))}
      </div>
      <div className="grid">
        {list.map((c) => (
          <button key={c.id} disabled={taken.includes(c.id)} onClick={() => tap(c.id)} className={chosen === c.id ? 'on' : ''} aria-pressed={onPlace ? chosen === c.id : undefined}>
            <FavBox fav={favorites.includes(c.id)}><img src={champIcon(meta, c)} alt="" loading="lazy" /></FavBox>
            <span>{c.name}</span>
          </button>
        ))}
        {!list.length && <p className="muted empty">Nenhum campeão encontrado.</p>}
      </div>
      {onPlace && (
        <div className="place">
          <p className="place__who" aria-live="polite">
            {picked ? (
              <><img src={champIcon(meta, picked)} alt="" /><span><b>{picked.name}</b> vai para:</span></>
            ) : (
              <span className="muted">{last ? `${last} Toque no próximo, ou feche.` : 'Toque em um campeão e depois escolha o lado.'}</span>
            )}
          </p>
          <div className="place__sides">
            {SIDES.map((s) => (
              <button key={s.id} className={`place__btn place__btn--${s.id}`} disabled={!picked || !free?.[s.id]} onClick={() => send(s.id)}>
                {s.id === 'bans' && <IconBan size={14} />}{s.label}
                {free && !free[s.id] && <small>cheio</small>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const NONE: string[] = [];
