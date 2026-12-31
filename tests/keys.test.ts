import { describe, expect, it } from 'vitest';
import { cycle, keyOf, remember, shiftDigit, step, vacated } from '../src/desktop/keys';
import { emptyDraft } from '../src/engine';

const press = (key: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}, altGr = false) => ({
  key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods, getModifierState: (k: string) => altGr && k === 'AltGraph',
});

describe('leitura das teclas', () => {
  it('letra vale igual com Caps Lock, e combinação do navegador é ignorada', () => {
    expect(keyOf(press('B'))).toBe('b');
    expect(keyOf(press('r', { ctrlKey: true }))).toBeNull();
    expect(keyOf(press('ArrowLeft', { altKey: true }))).toBeNull();
  });
  it('Ctrl+Z e Cmd+Z desfazem; com Shift, não', () => {
    expect(keyOf(press('z', { ctrlKey: true }))).toBe('undo');
    expect(keyOf(press('z', { metaKey: true }))).toBe('undo');
    expect(keyOf(press('Z', { ctrlKey: true, shiftKey: true }))).toBeNull();
  });
  it('a barra com AltGr (notebook brasileiro) continua abrindo a busca', () => {
    expect(keyOf(press('/', { ctrlKey: true, altKey: true }, true))).toBe('/');
    expect(keyOf(press('/', { ctrlKey: true }))).toBeNull();
  });
  it('Shift+número sai da posição da tecla, não do caractere', () => {
    const e = { code: 'Digit2', shiftKey: true, ctrlKey: false, metaKey: false, altKey: false };
    expect(shiftDigit(e)).toBe(2);
    expect(shiftDigit({ ...e, shiftKey: false })).toBeNull();
    expect(shiftDigit({ ...e, code: 'Digit0' })).toBeNull();
  });
});

describe('andar pelas opções', () => {
  it('dá a volta nos dois sentidos', () => {
    expect(cycle(['a', 'b', 'c'], 'c')).toBe('a');
    expect(cycle(['a', 'b', 'c'], 'a', true)).toBe('c');
  });
  it('pula campeão que já está no draft e para na borda', () => {
    const free = [true, false, true, true, false, false];
    expect(step(free, 0, 1)).toBe(2);
    expect(step(free, 3, -2)).toBe(0);
    expect(step(free, 3, 1)).toBe(3);
    expect(step(free, 0, -3)).toBe(0);
  });
});

describe('desfazer', () => {
  const base = emptyDraft('mid');
  it('não guarda mudança que não muda nada', () => {
    expect(remember([], base, { ...base })).toHaveLength(0);
    expect(remember([], base, { ...base, bans: ['Zed'] })).toEqual([base]);
  });
  it('guarda só as últimas mudanças', () => {
    let past = [base];
    for (let i = 0; i < 100; i++) past = remember(past, { ...base, bans: [`${i}`] }, base);
    expect(past).toHaveLength(60);
    expect(past.at(-1)!.bans).toEqual(['99']);
  });
  it('o destino volta para o lugar que ficou vago', () => {
    const enemies = [null, 'Zed', null, null, null];
    expect(vacated({ ...base, enemies }, base)).toEqual({ side: 'enemies', index: 1 });
    expect(vacated({ ...base, pick: 'Lux' }, base)).toEqual({ side: 'pick' });
    expect(vacated({ ...base, bans: ['Zed'] }, base)).toEqual({ side: 'bans' });
    expect(vacated(base, { ...base, enemies })).toBeNull();
  });
});
