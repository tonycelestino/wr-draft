import { useState } from 'react';
import { initials } from '../auth/initials';
import { avatarSrc, type Account, type AvatarChoice } from '../auth/profile';
import type { Meta } from '../types';

/** A imagem escolhida pela pessoa; sem imagem, ou se ela não carregar, as iniciais. */
export function Avatar({ account, meta, choice }: { account: Account; meta: Meta; choice?: AvatarChoice }) {
  const src = avatarSrc(account, meta, choice);
  const [broken, setBroken] = useState<string | null>(null);
  return src && broken !== src
    // o Google recusa a foto quando o pedido leva o endereço de quem pede
    ? <img className="avatar" src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} />
    : <span className="avatar">{initials(account.name)}</span>;
}
