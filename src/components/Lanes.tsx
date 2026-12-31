import { LANES } from '../data';
import type { Lane } from '../types';
import { LaneIcon } from './Icons';

/** Seletor de rota, usado no Início, no Draft e no Meta. */
export function Lanes({ value, onChange, label = 'Sua rota' }: { value: Lane; onChange: (lane: Lane) => void; label?: string }) {
  return (
    <div className="lanes" role="radiogroup" aria-label={label}>
      {LANES.map((l) => (
        <button key={l.id} role="radio" aria-checked={value === l.id} className={value === l.id ? 'on' : ''} onClick={() => onChange(l.id)}>
          <LaneIcon lane={l.id} />
          <span>{l.label}</span>
        </button>
      ))}
    </div>
  );
}
