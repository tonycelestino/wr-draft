import { useEffect, useMemo, useState } from 'react';
import { champIcon, LANES } from '../data';
import type { Lane, Meta, Rank } from '../types';
import { FavBox } from './Fav';
import { IconClose, IconSearch, LaneIcon } from './Icons';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

interface Props {
  meta: Meta;
  rank: Rank;
  title: string;
  taken: string[];
  /** Favoritos a marcar na grade, para achá-los de relance. */
  favorites?: string[];
  /** Rota já filtrada ao abrir. */
  lane?: Lane;
  onPick: (id: string) => void;
  onClose: () => void;
}

export function Picker({ meta, title, taken, favorites = NONE, lane: startLane, onPick, onClose }: Props) {
  const [q, setQ] = useState('');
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

  return (
    <div className="sheet sheet--picker" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sheet__bar">
        <h2>{title}</h2>
        <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>
      </div>
      <div className="search">
        <IconSearch />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar campeão" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
          onKeyDown={(e) => { if (e.key === 'Enter' && list.length && !taken.includes(list[0].id)) onPick(list[0].id); }} />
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
          <button key={c.id} disabled={taken.includes(c.id)} onClick={() => onPick(c.id)}>
            <FavBox fav={favorites.includes(c.id)}><img src={champIcon(meta, c)} alt="" loading="lazy" /></FavBox>
            <span>{c.name}</span>
          </button>
        ))}
        {!list.length && <p className="muted empty">Nenhum campeão encontrado.</p>}
      </div>
    </div>
  );
}

const NONE: string[] = [];
