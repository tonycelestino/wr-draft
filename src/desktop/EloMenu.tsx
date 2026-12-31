import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { RANKS } from '../data';
import { Icon } from '../icons/Icon';
import type { Rank } from '../types';

/**
 * O elo numa caixa suspensa: muda pouco e não precisa ocupar a barra inteira.
 * Não é um <select> porque ele fica com o foco depois da escolha e calaria os atalhos do teclado.
 */
export function EloMenu({ rank, onChange }: { rank: Rank; onChange: (rank: Rank) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const label = RANKS.find((r) => r.id === rank)?.label ?? rank;

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', outside);
    return () => window.removeEventListener('pointerdown', outside);
  }, [open]);

  // Com a lista aberta, o Esc e as setas são dela, e não da sala
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [...box.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
      const i = items.indexOf(document.activeElement as HTMLElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  };

  return (
    <div className="dk-elo" ref={box} onKeyDown={onKeyDown} onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button ref={button} className="dk-elo__btn" aria-haspopup="menu" aria-expanded={open} aria-label={`Elo: ${label}. Trocar`} title="Trocar o elo (E)" onClick={() => setOpen(!open)}>
        <Icon name="elo" size={18} />
        <span>{label}</span>
        <Icon name="avancar" size={14} weight={2.2} className="dk-elo__arrow" />
      </button>
      {open && (
        <div className="dk-elo__list" role="menu" aria-label="Elo">
          {RANKS.map((r) => (
            <button key={r.id} role="menuitemradio" aria-checked={rank === r.id} className={rank === r.id ? 'on' : ''} onClick={() => { onChange(r.id); close(); }}>{r.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
