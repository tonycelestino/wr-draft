// O perfil mora no `user_metadata` da própria conta, em chaves nossas: o login com Google reescreve
// `name` e `avatar_url` a cada entrada, e o que a pessoa escolheu não pode sumir com isso.
import { champIcon, LANES, RANKS } from '../data';
import type { Lane, Meta, Rank } from '../types';

export type AvatarChoice = 'google' | 'initials' | `champ:${string}`;

export interface ProfilePatch {
  display_name?: string;
  avatar?: AvatarChoice;
  main_lane?: Lane;
  rank?: Rank;
}

export interface Account {
  id: string;
  email: string;
  name: string;
  /** Foto da conta Google, quando há. */
  photo?: string;
  avatar?: AvatarChoice;
  lane?: Lane;
  rank?: Rank;
  /** Entra com e-mail e senha: dá para trocar a senha por aqui. */
  password?: boolean;
}

/** O que se lê de um usuário do Supabase. */
export interface AuthUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
  app_metadata?: { providers?: unknown };
}

export const MAX_NAME = 40;

const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_NAME) : '');
// O metadata é escrito pelo próprio usuário: o que não for um valor conhecido é ignorado
const lane = (v: unknown) => LANES.find((l) => l.id === v)?.id;
const rank = (v: unknown) => RANKS.find((r) => r.id === v)?.id;
const avatar = (v: unknown) =>
  v === 'google' || v === 'initials' || (typeof v === 'string' && /^champ:\w+$/.test(v)) ? (v as AvatarChoice) : undefined;
const web = (v: unknown) => (typeof v === 'string' && v.startsWith('https://') ? v : undefined);

/** `pending`: o que foi mudado neste aparelho e ainda não chegou à conta; vale por cima do que veio dela. */
export function toAccount(user: AuthUser, pending: ProfilePatch = {}): Account {
  const meta: Record<string, unknown> = { ...user.user_metadata, ...pending };
  const email = user.email ?? '';
  const providers = user.app_metadata?.providers;
  return {
    id: user.id,
    email,
    name: text(meta.display_name) || text(meta.name) || text(meta.full_name) || email.split('@')[0] || 'Invocador',
    photo: web(meta.avatar_url) ?? web(meta.picture),
    avatar: avatar(meta.avatar),
    lane: lane(meta.main_lane),
    rank: rank(meta.rank),
    password: Array.isArray(providers) && providers.includes('email'),
  };
}

/** A conta já com a mudança, antes de o servidor responder. */
export function applyPatch(account: Account, patch: ProfilePatch): Account {
  return {
    ...account,
    name: text(patch.display_name) || account.name,
    avatar: patch.avatar ?? account.avatar,
    lane: patch.main_lane ?? account.lane,
    rank: patch.rank ?? account.rank,
  };
}

/** O que continua pendente depois de um envio: o que mudou de novo enquanto ele estava a caminho. */
export function dropSent(pending: ProfilePatch, sent: ProfilePatch): ProfilePatch {
  return Object.fromEntries(Object.entries(pending).filter(([k, v]) => sent[k as keyof ProfilePatch] !== v));
}

/** Sem escolha feita, vale a foto do Google quando há; senão, as iniciais. */
export const avatarChoice = (account: Account): AvatarChoice => account.avatar ?? (account.photo ? 'google' : 'initials');

/** A imagem do avatar, ou null para mostrar as iniciais. */
export function avatarSrc(account: Account, meta: Meta, choice = avatarChoice(account)): string | null {
  if (choice === 'google') return account.photo ?? null;
  if (choice === 'initials') return null;
  const champ = meta.champions[choice.slice('champ:'.length)];
  return champ ? champIcon(meta, champ) : null;
}
