import { lazy, Suspense, useEffect, useState } from 'react';
import { cachedMeta, fetchMeta, fmtDate, RANKS } from './data';
import type { DraftState, Lane, Meta, Rank } from './types';
import { emptyDraft, type MyRecord } from './engine';
import { useKeepForecast, useMyRecord } from './useForecasts';
import { usePool } from './pool/usePool';
import { PoolSetup } from './components/PoolSetup';
import { Strategy } from './components/Strategy';
import { Draft } from './components/Draft';
import { MetaList } from './components/MetaList';
import { ChampionSheet } from './components/ChampionSheet';
import { Home } from './components/Home';
import { IconDraft, IconHome, IconMatches, IconMeta } from './components/Icons';
import { Matches } from './matches/Matches';
import type { PlayedDraft } from './matches/plan';
import { useAuth } from './auth/AuthProvider';
import { Avatar } from './components/Avatar';
import { AvatarPicker } from './components/AvatarPicker';
import { DeleteAccount } from './components/DeleteAccount';
import { Profile } from './components/Profile';
import type { Session, Tab } from './session';

// O painel de tela grande (e o WebGL dele) só é baixado por quem abre o app num computador ou num tablet deitado.
const Desktop = lazy(() => import('./desktop/Desktop'));
/** A partir daqui a tela comporta o painel; abaixo disso, vale a versão de uma coluna. */
const WIDE = '(min-width: 1000px) and (min-height: 600px)';

const EMPTY: DraftState = emptyDraft('mid');
const NONE: string[] = [];
const NO_RECORD: MyRecord = {};

function usePersisted<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...initial, ...JSON.parse(raw) } : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* sem persistência */
    }
  }, [key, value]);
  return [value, setValue] as const;
}

function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => {
    const mq = matchMedia(WIDE);
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return wide;
}

export function App() {
  const [meta, setMeta] = useState<Meta | null>(cachedMeta);
  const [error, setError] = useState(false);
  const [prefs, setPrefs] = usePersisted<{ rank: Rank }>('wr-draft:prefs', { rank: 'diamond' });
  const [draft, setDraft] = usePersisted<DraftState>('wr-draft:draft', EMPTY);
  const [tab, setTab] = useState<Tab>('home');
  const wide = useWide();
  const [menu, setMenu] = useState(false);
  const { account, signOut, updateProfile } = useAuth();
  const store = usePool(account?.id ?? null);
  const [editing, setEditing] = useState<Lane | boolean>(false);
  const [strategy, setStrategy] = useState(false);
  const [played, setPlayed] = useState<PlayedDraft | null>(null);
  const [open, setOpen] = useState<{ id: string; lane?: DraftState['lane'] } | null>(null);
  const [profile, setProfile] = useState<Session['profile']>(null);
  const ongoing = [...draft.allies, ...draft.enemies, ...draft.bans, draft.pick].some(Boolean);
  // O elo e a rota principal acompanham a conta, de um aparelho para outro
  const rank = account?.rank ?? prefs.rank;
  const setRank = (next: Rank) => {
    setPrefs({ rank: next });
    if (account) updateProfile({ rank: next });
  };
  // Busca de novo ao trocar de aba: a partida importada agora há pouco já entra no próximo draft
  const known = useMyRecord(account?.id ?? null, tab);
  const record = known ?? NO_RECORD;
  useKeepForecast(account?.id ?? null, meta, rank, draft, known);
  const main = account?.lane;
  useEffect(() => {
    // Sem draft em andamento, o app parte da rota principal
    if (main && !ongoing && draft.lane !== main) setDraft(emptyDraft(main));
  }, [main]);

  useEffect(() => {
    fetchMeta().then(setMeta, () => setError(true));
  }, []);

  if (!meta || store.status === 'loading') {
    return (
      <div className={`splash ${error && !meta ? 'splash--error' : ''}`}>
        <img src="./icons/logo.svg" alt="" />
        <p>{error && !meta ? 'Sem conexão e sem dados salvos. Conecte-se e abra de novo.' : 'Carregando o meta…'}</p>
      </div>
    );
  }

  const go = (next: Tab) => {
    setProfile(null);
    setPlayed(null);
    setTab(next);
    window.scrollTo(0, 0);
  };
  const importPlayed = (from: PlayedDraft) => {
    go('matches');
    setPlayed(from);
  };
  const lanes = Object.keys(store.pool);
  // Quem acabou de criar a conta monta o pool antes de qualquer coisa
  const first = store.status === 'ready' && !lanes.length;

  if (wide) {
    const session: Session = {
      meta, stale: error, rank, setRank, profile, setProfile, draft, setDraft, record, tab, go, account, signOut, store, first, ongoing,
      editing, setEditing, strategy, setStrategy, played, setPlayed, importPlayed, open, setOpen,
    };
    return (
      <Suspense fallback={<div className="splash"><img src="./icons/logo.svg" alt="" /></div>}>
        <Desktop s={session} />
      </Suspense>
    );
  }

  return (
    <div className="app">
      <header className={`top ${tab === 'home' ? 'top--clear' : ''}`}>
        <span className="wordmark"><img src="./icons/logo.svg" alt="" /><span><b>WR</b>Draft</span></span>
        <div className="top__tools">
        <label className="rank">
          <span className="sr">Elo</span>
          <select value={rank} onChange={(e) => setRank(e.target.value as Rank)}>
            {RANKS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </label>
        {account && (
          <div className="account">
            <button className="account__btn" aria-haspopup="true" aria-expanded={menu} aria-label="Sua conta" onClick={() => setMenu(!menu)}>
              <Avatar account={account} meta={meta} />
            </button>
            {menu && (
              <div className="account__menu">
                <div>
                  <strong>{account.name}</strong>
                  <span>{account.email}</span>
                </div>
                <button onClick={() => { setMenu(false); setProfile('view'); }}>Meu perfil</button>
                <button onClick={() => { setMenu(false); setEditing(true); }}>Meus favoritos</button>
                <button onClick={signOut}>Sair da conta</button>
              </div>
            )}
          </div>
        )}
        </div>
      </header>

      <main>
        {tab === 'home' ? (
          <Home
            // As rotas do usuário mudaram (acabou de montar ou editar o pool): a tela recomeça já na rota dele
            key={`${lanes.join()}:${draft.lane}`}
            meta={meta} rank={rank} pool={store.pool} lane={draft.lane} ongoing={ongoing} offline={store.status === 'offline'}
            onStart={(lane) => { setDraft(emptyDraft(lane)); go('draft'); }}
            onResume={() => go('draft')}
            onEdit={setEditing}
            onRetry={store.retry}
            onOpen={(id, lane) => setOpen({ id, lane })}
          />
        ) : tab === 'draft' ? (
          <Draft
            meta={meta} rank={rank} draft={draft} setDraft={setDraft} record={record} favorites={store.pool[draft.lane] ?? NONE}
            onReset={() => setDraft(emptyDraft(draft.lane))}
            onOpen={(id, lane) => setOpen({ id, lane })}
            onEditPool={() => setEditing(draft.lane)}
            onStrategy={() => setStrategy(true)}
            onImport={importPlayed}
          />
        ) : tab === 'meta' ? (
          <MetaList meta={meta} rank={rank} pool={store.pool} initialLane={draft.lane} onOpen={(id, lane) => setOpen({ id, lane })} />
        ) : (
          <Matches meta={meta} rank={rank} uid={account?.id ?? null} played={played} onPlayed={() => setPlayed(null)} />
        )}
        <footer className="foot">
          <p>
            Patch {meta.patch ?? '?'} · estatísticas de {fmtDate(meta.statsDate)} · sincronizado {fmtDate(meta.updatedAt)}
            {error && ' · offline'}
          </p>
          <p>
            Estatísticas oficiais da Riot/Tencent (servidor CN). Builds e matchups:{' '}
            <a href="https://www.wildriftfire.com" target="_blank" rel="noreferrer">WildRiftFire</a>. Projeto de fã, sem vínculo com a Riot Games.
          </p>
        </footer>
      </main>

      <nav className="tabs" aria-label="Abas">
        <button className={tab === 'home' ? 'on' : ''} aria-current={tab === 'home' ? 'page' : undefined} onClick={() => go('home')}><IconHome /><span>Início</span></button>
        <button className={tab === 'draft' ? 'on' : ''} aria-current={tab === 'draft' ? 'page' : undefined} onClick={() => go('draft')}><IconDraft /><span>Draft</span></button>
        <button className={tab === 'meta' ? 'on' : ''} aria-current={tab === 'meta' ? 'page' : undefined} onClick={() => go('meta')}><IconMeta /><span>Meta</span></button>
        <button className={tab === 'matches' ? 'on' : ''} aria-current={tab === 'matches' ? 'page' : undefined} onClick={() => go('matches')}><IconMatches /><span>Partidas</span></button>
      </nav>

      {strategy && draft.pick && meta.champions[draft.pick] && (
        <Strategy meta={meta} rank={rank} draft={draft} onClose={() => setStrategy(false)} />
      )}

      {profile && account && (
        <div className="sheet">
          <Profile meta={meta} account={account} pool={store.pool} rank={rank} setRank={setRank} covered={profile !== 'view' || !!editing}
            onAvatar={() => setProfile('avatar')} onDelete={() => setProfile('delete')} onEditPool={() => setEditing(true)} onClose={() => setProfile(null)} />
        </div>
      )}

      {profile === 'avatar' && account && (
        <AvatarPicker meta={meta} account={account} favorites={Object.values(store.pool).flat()} onClose={() => setProfile('view')}
          onSave={(avatar) => { updateProfile({ avatar }); setProfile('view'); }} />
      )}

      {profile === 'delete' && account && <DeleteAccount pool={store.pool} onClose={() => setProfile('view')} />}

      {(first || editing) && (
        <PoolSetup meta={meta} rank={rank} onRank={setRank} onMain={(main_lane) => updateProfile({ main_lane })} initial={store.pool} first={first} name={account?.name} focus={typeof editing === 'string' ? editing : undefined} onSave={store.save} onClose={() => setEditing(false)} />
      )}

      {open && meta.champions[open.id] && (
        <ChampionSheet meta={meta} rank={rank} champ={meta.champions[open.id]} lane={open.lane} pool={store.pool} onRank={setRank} onClose={() => setOpen(null)} onOpen={(id) => setOpen({ id })} />
      )}
    </div>
  );
}
