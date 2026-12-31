// O teclado do desktop. Quem usa está com o celular ou o tablet numa mão: tudo aqui sai com a outra, sem mouse.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { DraftState } from '../types';

/** Quantas mudanças do draft dá para desfazer. */
const MAX_PAST = 60;

export const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
/** Um botão ou link em foco fica com o Espaço e o Enter dele. */
const pressable = (el: EventTarget | null) => el instanceof HTMLElement && !!el.closest('button, a, summary');

type Press = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'> & { getModifierState?: (k: string) => boolean };

/** O nome do atalho pedido, ou null quando a combinação é do navegador ou do sistema. */
export function keyOf(e: Press): string | null {
  // Em parte dos teclados brasileiros de notebook, / e ? saem com AltGr, que o Windows informa como Ctrl+Alt
  if ((e.key === '/' || e.key === '?') && e.getModifierState?.('AltGraph')) return e.key;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'z') return 'undo';
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}

/** O número de um Shift+1…9, pela posição da tecla: com Shift o caractere muda de um teclado para outro. */
export function shiftDigit(e: Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): number | null {
  if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return null;
  const m = /^Digit([1-9])$/.exec(e.code);
  return m ? Number(m[1]) : null;
}

/** Atalhos de uma sala. Ficam calados enquanto se digita, com uma janela aberta e com a tecla presa (menos as setas). */
export function useKeys(on: boolean, handle: (key: string, e: KeyboardEvent) => void) {
  const latest = useRef(handle);
  useEffect(() => {
    latest.current = handle;
  });
  // Layout effect: quando uma janela abre, o atalho se cala antes de ela ser desenhada
  useLayoutEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || typing(e.target)) return;
      if (e.repeat && !e.key.startsWith('Arrow')) return;
      const key = keyOf(e);
      if (!key || ((key === ' ' || key === 'Enter') && pressable(e.target))) return;
      latest.current(key, e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on]);
}

/** Janela por cima da sala: recebe o foco, fecha no Esc, rola pelas setas e devolve o foco a quem a abriu. */
export function useDialog(box: RefObject<HTMLElement | null>, body: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return close.current();
      const el = body.current;
      if (!el || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const page = el.clientHeight * 0.85;
      const by =
        e.key === 'ArrowDown' ? 80 : e.key === 'ArrowUp' ? -80 : e.key === 'PageDown' ? page : e.key === 'PageUp' ? -page
          : e.key === ' ' && !pressable(e.target) ? (e.shiftKey ? -page : page) : 0;
      if (!by) return;
      e.preventDefault();
      el.scrollBy({ top: by });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [box, body]);
}

/** O próximo de uma lista circular; `back` anda para trás. */
export function cycle<T>(list: readonly T[], current: T, back = false): T {
  const i = list.indexOf(current);
  return list[(i + (back ? -1 : 1) + list.length) % list.length];
}

/**
 * Para onde vai a marca na grade de resultados: anda `delta` casas e, se a casa estiver ocupada, segue até a próxima livre.
 * Fica onde está quando não há casa livre naquela direção.
 */
export function step(free: boolean[], from: number, delta: number): number {
  const dir = Math.sign(delta);
  for (let i = from + delta; i >= 0 && i < free.length; i += dir) if (free[i]) return i;
  return from;
}

/** Guarda o draft anterior para desfazer. Mudança que não muda nada não conta. */
export function remember(past: DraftState[], before: DraftState, after: DraftState): DraftState[] {
  return JSON.stringify(before) === JSON.stringify(after) ? past : [...past, before].slice(-MAX_PAST);
}

export type Place = { side: 'bans' } | { side: 'pick' } | { side: 'allies' | 'enemies'; index: number };

/** O lugar que ficou vago ao desfazer: é onde o próximo campeão costuma entrar. Null quando nada saiu. */
export function vacated(before: DraftState, after: DraftState): Place | null {
  if (before.pick && !after.pick) return { side: 'pick' };
  for (const side of ['allies', 'enemies'] as const) {
    const index = before[side].findIndex((id, i) => id && !after[side][i]);
    if (index >= 0) return { side, index };
  }
  return after.bans.length < before.bans.length ? { side: 'bans' } : null;
}
