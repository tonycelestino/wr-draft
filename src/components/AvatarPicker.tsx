import { useEffect, useMemo, useState } from 'react';
import { avatarChoice, type Account, type AvatarChoice } from '../auth/profile';
import { champIcon } from '../data';
import type { Meta } from '../types';
import { Avatar } from './Avatar';
import { IconClose, IconSearch } from './Icons';
import { fold } from './Picker';

interface Props {
  meta: Meta;
  account: Account;
  /** Aparecem primeiro na grade. */
  favorites: string[];
  onSave: (choice: AvatarChoice) => void;
  onClose: () => void;
}

/** Escolha do avatar: a foto do Google, um campeão ou as iniciais. */
export function AvatarPicker({ meta, account, favorites, onSave, onClose }: Props) {
  const now = avatarChoice(account);
  const [kind, setKind] = useState<'google' | 'champ' | 'initials'>(now === 'google' || now === 'initials' ? now : 'champ');
  const [champ, setChamp] = useState(now.startsWith('champ:') ? now.slice(6) : (favorites[0] ?? ''));
  const [q, setQ] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const all = useMemo(() => {
    const rank = (id: string) => (favorites.includes(id) ? 0 : 1);
    return Object.values(meta.champions).sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [meta, favorites]);
  const needle = fold(q);
  const list = needle ? all.filter((c) => fold(c.name).includes(needle) || fold(c.id).includes(needle)) : all;
  const chosen = meta.champions[champ];
  const choice: AvatarChoice | null = kind !== 'champ' ? kind : chosen ? `champ:${chosen.id}` : null;

  const option = (id: typeof kind, label: string, preview: AvatarChoice | null) => (
    <button role="radio" aria-checked={kind === id} className={kind === id ? 'on' : ''} onClick={() => setKind(id)}>
      <span className="avatar-pick__face">{preview && <Avatar account={account} meta={meta} choice={preview} />}</span>
      <span>{label}</span>
    </button>
  );

  return (
    <div className="sheet sheet--picker avatar-pick" role="dialog" aria-modal="true" aria-label="Seu avatar">
      <div className="sheet__bar">
        <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>
        <span className="eyebrow">Seu avatar</span>
        <span className="setup__gap" />
      </div>

      <div className="avatar-pick__kinds" role="radiogroup" aria-label="Tipo de avatar">
        {account.photo && option('google', 'Foto do Google', 'google')}
        {option('champ', 'Campeão', chosen ? `champ:${chosen.id}` : null)}
        {option('initials', 'Iniciais', 'initials')}
      </div>

      {kind === 'champ' && (
        <>
          <label className="search">
            <IconSearch />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar campeão" aria-label="Buscar campeão" />
          </label>
          {favorites.length > 0 && !needle && <p className="eyebrow avatar-pick__hint">Seus favoritos primeiro</p>}
        </>
      )}
      <div className="avatar-pick__list">
        {kind === 'champ' && (
          <div className="grid">
            {list.map((c) => (
              <button key={c.id} className={champ === c.id ? 'on' : ''} aria-pressed={champ === c.id} onClick={() => setChamp(c.id)}>
                <img src={champIcon(meta, c)} alt="" loading="lazy" />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        )}
        {kind === 'champ' && !list.length && <p className="muted note">Nenhum campeão encontrado.</p>}
      </div>

      <div className="avatar-pick__foot">
        {kind === 'champ' && chosen && <p className="muted">Escolhido: <b>{chosen.name}</b></p>}
        <button className="paint" disabled={!choice} onClick={() => choice && onSave(choice)}>Salvar avatar</button>
      </div>
    </div>
  );
}
