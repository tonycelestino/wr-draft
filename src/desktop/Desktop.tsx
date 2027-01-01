import { useCallback, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../components/Avatar';
import { AvatarPicker } from '../components/AvatarPicker';
import { DeleteAccount } from '../components/DeleteAccount';
import { Profile } from '../components/Profile';
import { fmtDate, RANKS } from '../data';
import type { DraftState } from '../types';
import { draftScore } from '../engine';
import { PoolSetup } from '../components/PoolSetup';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/library';
import type { Session, Tab } from '../session';
import { Briefing } from './Briefing';
import { Command } from './Command';
import { Dossier } from './Dossier';
import { DraftTable, type PulseKind } from './DraftTable';
import { EloMenu } from './EloMenu';
import { Atmosphere, FX_LABEL, type AtmosphereHandle, type Fx } from './fx/Atmosphere';
import { useHistory } from '../history';
import { Matches } from '../matches/Matches';
import { lean as leanOf } from './insight';
import { cycle, remember, useKeys } from './keys';
import { Observatory } from './Observatory';
import { Key } from './parts';
import { Shortcuts } from './Shortcuts';
import './desktop.css';

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Comando', icon: 'inicio' },
  { id: 'draft', label: 'Draft', icon: 'draft' },
  { id: 'meta', label: 'Meta', icon: 'meta' },
  { id: 'matches', label: 'Partidas', icon: 'luta' },
];
const FX_KEY = 'wr-draft:fx';
const FX_NEXT: Record<Fx, Fx> = { cinema: 'leve', leve: 'off', off: 'cinema' };
const FX_ICON: Record<Fx, IconName> = { cinema: 'cinema', leve: 'tela', off: 'tela-sem-efeitos' };
/** De onde parte a onda de luz de cada acontecimento do draft, e em que cor. */
const PULSE: Record<PulseKind, [[number, number, number], number]> = {
  ally: [[0.3, 0.8, 0.96], 0.12],
  enemy: [[0.96, 0.33, 0.62], 0.88],
  ban: [[1, 0.42, 0.3], 0.5],
  pick: [[0.95, 0.87, 0.64], 0.12],
};

function storedFx(): Fx {
  try {
    const v = localStorage.getItem(FX_KEY);
    return v === 'leve' || v === 'off' ? v : 'cinema';
  } catch {
    return 'cinema';
  }
}

/** O WR Draft em tela grande: um painel de tela cheia, com a atmosfera em WebGL por trás. */
export default function Desktop({ s: base }: { s: Session }) {
  // Todo draft que muda no desktop fica guardado para desfazer, inclusive o que um "Novo draft" apagou
  const past = useRef<DraftState[]>([]);
  const s: Session = {
    ...base,
    setDraft: (next) => {
      past.current = remember(past.current, base.draft, next);
      base.setDraft(next);
    },
  };
  const undo = () => {
    const prev = past.current.at(-1) ?? null;
    if (prev) {
      past.current = past.current.slice(0, -1);
      base.setDraft(prev);
    }
    return prev;
  };
  const { meta, rank, draft, record, tab, account } = s;
  const { updateProfile } = useAuth();
  const profile = account ? s.profile : null;
  const [fx, setFx] = useState<Fx>(storedFx);
  // A cena não roda nesta máquina: o painel segue com o fundo pintado, sem mudar a preferência guardada
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  // A sala das partidas abre as próprias janelas (importar, uma partida): com elas abertas, os atalhos se calam
  const [inWindow, setWindow] = useState(false);
  const atmo = useRef<AtmosphereHandle>(null);
  const days = useHistory();
  const overlay = !!s.open || !!s.editing || s.strategy || s.first || help || profile === 'avatar' || profile === 'delete' || (!profile && tab === 'matches' && inWindow);

  const lean = useMemo(() => leanOf(draftScore(meta, rank, draft, record)), [meta, rank, draft, record]);
  // A linha entre azul e magenta acompanha a barra do draft; fora dele, fica no meio e a fumaça ganha ouro
  const mood = useMemo(
    () => (tab === 'draft' ? { split: 0.5 + lean * 0.22, clash: 1, warm: 0.15 } : tab === 'meta' || tab === 'matches' ? { split: 0.5, clash: 0, warm: 0.3 } : { split: 0.5, clash: 0.25, warm: 0.75 }),
    [tab, lean],
  );
  const pulse = useCallback((kind: PulseKind) => atmo.current?.pulse(PULSE[kind][0], PULSE[kind][1], 0.5), []);
  const cycleFx = () => {
    const next = failed ? 'cinema' : FX_NEXT[fx];
    setFailed(false);
    setFx(next);
    try {
      localStorage.setItem(FX_KEY, next);
    } catch {
      /* sem persistência */
    }
  };

  useKeys(!overlay, (key, e) => {
    const hit = TABS[Number(key) - 1];
    if (hit) s.go(hit.id);
    else if (key === 'e') s.setRank(cycle(RANKS.map((r) => r.id), rank, e.shiftKey));
    else if (key === '?') setHelp(true);
  });

  const shown: Fx = failed ? 'off' : fx;

  return (
    <div className={`desk desk--${tab} desk--fx-${shown}`}>
      <Atmosphere ref={atmo} fx={shown} mood={mood} onFail={() => setFailed(true)} />
      <div className="dk-grain" aria-hidden="true" />

      <header className="dk-top">
        <span className="wordmark"><img src="./icons/logo.svg" alt="" /><span><b>WR</b>Draft</span></span>

        <nav className="dk-nav" aria-label="Salas">
          {TABS.map((t, i) => (
            <button key={t.id} className={!profile && tab === t.id ? 'on' : ''} aria-current={!profile && tab === t.id ? 'page' : undefined} onClick={() => s.go(t.id)}>
              <Icon name={t.icon} size={20} />
              <span>{t.label}</span>
              <Key>{i + 1}</Key>
            </button>
          ))}
        </nav>

        <div className="dk-tools">
          <EloMenu rank={rank} onChange={s.setRank} />
          <button className="dk-fx" onClick={cycleFx} title="Efeitos visuais: Cinema, Leve ou Desligados" aria-label={`Efeitos visuais: ${failed ? 'indisponíveis nesta máquina' : FX_LABEL[fx]}. Trocar`}>
            <Icon name={FX_ICON[shown]} size={20} />
            <span>{failed ? 'Sem 3D' : FX_LABEL[fx]}</span>
          </button>
          <button className="dk-help" onClick={() => setHelp(true)} title="Atalhos do teclado" aria-label="Atalhos do teclado" aria-keyshortcuts="?">?</button>
          {account && (
            <div className="account" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenu(false)}>
              <button className="account__btn" aria-haspopup="true" aria-expanded={menu} aria-label="Sua conta" onClick={() => setMenu(!menu)}>
                <Avatar account={account} meta={meta} />
              </button>
              {menu && (
                <div className="account__menu">
                  <div>
                    <strong>{account.name}</strong>
                    <span>{account.email}</span>
                  </div>
                  <button onClick={() => { setMenu(false); s.setProfile('view'); }}>Meu perfil</button>
                  <button onClick={() => { setMenu(false); s.setEditing(true); }}>Meus favoritos</button>
                  <button onClick={s.signOut}>Sair da conta</button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="dk-main" key={profile ? 'profile' : tab}>
        {profile && account ? (
          <div className="dk-view">
            <Profile wide meta={meta} account={account} pool={s.store.pool} rank={rank} setRank={s.setRank} covered={overlay}
              onAvatar={() => s.setProfile('avatar')} onDelete={() => s.setProfile('delete')} onEditPool={() => s.setEditing(true)} onClose={() => s.setProfile(null)} />
          </div>
        ) : tab === 'home' ? <Command key={draft.lane} s={s} days={days} busy={overlay} /> : tab === 'draft' ? <DraftTable s={s} busy={overlay} undo={undo} onPulse={pulse} /> : tab === 'meta' ? <Observatory s={s} days={days} busy={overlay} /> : <Matches meta={meta} rank={rank} uid={account?.id ?? null} played={s.played} onPlayed={() => s.setPlayed(null)} veil onOverlay={setWindow} />}
      </main>

      <footer className="dk-status">
        <p>
          <span className={`dk-status__dot ${s.stale ? 'off' : ''}`} />
          Patch {meta.patch ?? '?'} · estatísticas de {fmtDate(meta.statsDate)} · sincronizado {fmtDate(meta.updatedAt)}
          {s.stale && ' · offline, mostrando a última cópia'}
          {account && (s.store.synced ? ' · favoritos sincronizados' : ' · favoritos guardados neste computador')}
        </p>
        <p>
          Estatísticas oficiais da Riot/Tencent (servidor CN). Builds e matchups:{' '}
          <a href="https://www.wildriftfire.com" target="_blank" rel="noreferrer">WildRiftFire</a>. Projeto de fã, sem vínculo com a Riot Games.
        </p>
      </footer>

      {help && <Shortcuts onClose={() => setHelp(false)} />}

      {s.strategy && draft.pick && meta.champions[draft.pick] && (
        <Briefing meta={meta} rank={rank} draft={draft} record={record} onClose={() => s.setStrategy(false)} />
      )}

      {profile === 'avatar' && account && (
        <div className="dk-veil">
          <AvatarPicker meta={meta} account={account} favorites={Object.values(s.store.pool).flat()} onClose={() => s.setProfile('view')}
            onSave={(avatar) => { updateProfile({ avatar }); s.setProfile('view'); }} />
        </div>
      )}

      {profile === 'delete' && account && (
        <div className="dk-veil">
          <DeleteAccount pool={s.store.pool} onClose={() => s.setProfile('view')} />
        </div>
      )}

      {(s.first || s.editing) && (
        <div className="dk-veil">
          <PoolSetup meta={meta} rank={rank} onRank={s.setRank} onMain={(main_lane) => updateProfile({ main_lane })} initial={s.store.pool} first={s.first} name={account?.name} focus={typeof s.editing === 'string' ? s.editing : undefined} onSave={s.store.save} onClose={() => s.setEditing(false)} />
        </div>
      )}

      {s.open && meta.champions[s.open.id] && (
        <Dossier meta={meta} rank={rank} champ={meta.champions[s.open.id]} lane={s.open.lane} pool={s.store.pool} days={days} onRank={s.setRank} onClose={() => s.setOpen(null)} onOpen={(id) => s.setOpen({ id })} />
      )}
    </div>
  );
}
