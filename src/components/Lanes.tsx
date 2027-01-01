import { LANES } from '../data';
import type { Lane } from '../types';
import { LaneIcon } from './Icons';

interface Props {
  /** Sem valor, nenhuma vem marcada. */
  value?: Lane;
  onChange: (lane: Lane) => void;
  label?: string;
  /** Mostra só estas rotas (as demais ficam de fora, e as que sobram dividem a linha). */
  only?: Lane[];
  /** Uma linha pequena embaixo do nome da rota. */
  note?: (lane: Lane) => string;
  /** Rota que aparece, mas não pode ser escolhida. */
  blocked?: Lane;
}

/** Seletor de rota, usado no Início, no Draft e no Meta. */
export function Lanes({ value, onChange, label = 'Sua rota', only, note, blocked }: Props) {
  const list = only ? LANES.filter((l) => only.includes(l.id)) : LANES;
  return (
    <div className={`lanes ${only ? 'lanes--fit' : ''}`} role="radiogroup" aria-label={label}>
      {list.map((l) => (
        <button key={l.id} role="radio" aria-checked={value === l.id} className={value === l.id ? 'on' : ''} disabled={l.id === blocked} onClick={() => onChange(l.id)}>
          <LaneIcon lane={l.id} />
          <span>{l.label}</span>
          {note && <small>{note(l.id)}</small>}
        </button>
      ))}
    </div>
  );
}
