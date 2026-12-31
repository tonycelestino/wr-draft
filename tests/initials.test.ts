import { describe, expect, it } from 'vitest';
import { initials } from '../src/auth/initials';

describe('iniciais do avatar', () => {
  it('nome e sobrenome viram duas letras', () => {
    expect(initials('Tony Celestino')).toBe('TC');
  });
  it('com nomes do meio, vale o primeiro e o último', () => {
    expect(initials('  Antonio  da Silva  Celestino ')).toBe('AC');
  });
  it('um nome só fica com uma letra', () => {
    expect(initials('Tony')).toBe('T');
    expect(initials('')).toBe('');
  });
});
