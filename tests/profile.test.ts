import { describe, expect, it } from 'vitest';
import { applyPatch, avatarChoice, avatarSrc, dropSent, toAccount } from '../src/auth/profile';
import type { Meta } from '../src/types';

const google = {
  id: 'u1',
  email: 'ana@example.com',
  user_metadata: { name: 'Ana Souza', avatar_url: 'https://lh3.example.com/foto' },
  app_metadata: { providers: ['google'] },
};
const meta = { ddragon: '1.0.0', champions: { Lux: { id: 'Lux' } } } as unknown as Meta;

describe('conta a partir do usuário', () => {
  it('o nome escolhido no perfil vale sobre o que o Google reescreve', () => {
    expect(toAccount(google).name).toBe('Ana Souza');
    expect(toAccount({ ...google, user_metadata: { ...google.user_metadata, display_name: 'Ana Lima' } }).name).toBe('Ana Lima');
  });
  it('sem nome nenhum, usa o começo do e-mail', () => {
    expect(toAccount({ id: 'u2', email: 'bia@example.com' }).name).toBe('bia');
  });
  it('lê avatar, rota e elo, e ignora valor desconhecido', () => {
    const ok = toAccount({ ...google, user_metadata: { avatar: 'champ:Lux', main_lane: 'mid', rank: 'master' } });
    expect(ok).toMatchObject({ avatar: 'champ:Lux', lane: 'mid', rank: 'master' });
    const bad = toAccount({ ...google, user_metadata: { avatar: 'https://x', main_lane: 'bot', rank: 7, picture: 'javascript:1' } });
    expect([bad.avatar, bad.lane, bad.rank, bad.photo]).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('só quem entra com e-mail troca a senha', () => {
    expect(toAccount(google).password).toBe(false);
    expect(toAccount({ ...google, app_metadata: { providers: ['google', 'email'] } }).password).toBe(true);
  });
  it('o que ainda não subiu vale por cima do servidor', () => {
    expect(toAccount(google, { rank: 'peak', display_name: 'Ana L.' })).toMatchObject({ rank: 'peak', name: 'Ana L.' });
  });
});

describe('mudanças do perfil', () => {
  it('a mudança aparece na hora', () => {
    expect(applyPatch(toAccount(google), { main_lane: 'support' })).toMatchObject({ lane: 'support', name: 'Ana Souza' });
  });
  it('o que mudou de novo durante o envio continua pendente', () => {
    expect(dropSent({ rank: 'peak', main_lane: 'mid' }, { rank: 'master', main_lane: 'mid' })).toEqual({ rank: 'peak' });
  });
});

describe('avatar', () => {
  it('sem escolha, é a foto do Google; sem foto, as iniciais', () => {
    expect(avatarChoice(toAccount(google))).toBe('google');
    expect(avatarChoice(toAccount({ id: 'u2', email: 'bia@example.com' }))).toBe('initials');
  });
  it('dá a imagem do que foi escolhido', () => {
    const me = toAccount(google);
    expect(avatarSrc(me, meta)).toBe('https://lh3.example.com/foto');
    expect(avatarSrc(me, meta, 'champ:Lux')).toContain('/1.0.0/img/champion/Lux.png');
    expect(avatarSrc(me, meta, 'champ:Ninguem')).toBeNull();
    expect(avatarSrc(me, meta, 'initials')).toBeNull();
  });
});
