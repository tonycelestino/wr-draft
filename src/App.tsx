import { lazy, Suspense, useEffect, useState } from 'react';
import { cachedMeta, fetchMeta, fmtDate, RANKS } from './data';
import type { DraftState, Lane, Meta, Rank } from './types';
import { emptyDraft } from './engine';
import { usePool } from './pool/usePool';
import { PoolSetup } from './components/PoolSetup';
import { Strategy } from './components/Strategy';
import { Draft } from './components/Draft';
import { MetaList } from './components/MetaList';
import { ChampionSheet } from './components/ChampionSheet';
import { Home } from './components/Home';
import { IconDraft, IconHome, IconMatches, IconMeta } from './components/Icons';
import { Matches } from './matches/Matches';
import { useAuth } from './auth/AuthProvider';
import { initials } from './auth/initials';
import type { Session, Tab } from './session';

// O painel de tela grande (e o WebGL dele) só é baixado por quem abre o app num computador ou num tablet deitado.
const Desktop = lazy(() => import('./desktop/Desktop'));
/** A partir daqui a tela comporta o painel; abaixo disso, vale a versão de uma coluna. */
const WIDE = '(min-width: 1000px) and (min-height: 600px)';

const EMPTY: DraftState = emptyDraft('mid');
const NONE: string[] = [];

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
  const { account, signOut } = useAuth();
  const store = usePool(account?.id ?? null);
  const [editing, setEditing] = useState<Lane | boolean>(false);
  const [strategy, setStrategy] = useState(false);
  const [open, setOpen] = useState<{ id: string; lane?: DraftState['lane'] } | null>(null);

  useEffect(() => {
    fetchMeta().then(setMeta, () => setError(true));
  }, []);

  if (!meta || store.status === 'loading') {
    return (
      <div className="splash">
        <img src="./icons/logo.svg" alt="" />
        <p>{error && !meta ? 'Sem conexão e sem dados salvos. Conecte-se e abra de novo.' : 'Carregando o meta…'}</p>
      </div>
    );
  }

  const go = (next: Tab) => {
    setTab(next);
    window.scrollTo(0, 0);
  };
  const lanes = Object.keys(store.pool);
  // Quem acabou de criar a conta monta o pool antes de qualquer coisa
  const first = store.status === 'ready' && !lanes.length;
  const ongoing = [...draft.allies, ...draft.enemies, ...draft.bans, draft.pick].some(Boolean);

  if (wide) {
    const session: Session = {
      meta, stale: error, rank: prefs.rank, setRank: (rank) => setPrefs({ rank }), draft, setDraft, tab, go, account, signOut, store, first, ongoing,
      editing, setEditing, strategy, setStrategy, open, setOpen,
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
          <select value={prefs.rank} onChange={(e) => setPrefs({ rank: e.target.value as Rank })}>
            {RANKS.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </label>
        {account && (
          <div className="account">
            <button className="account__btn" aria-haspopup="true" aria-expanded={menu} aria-label="Sua conta" onClick={() => setMenu(!menu)}>
              {initials(account.name)}
            </button>
            {menu && (
              <div className="account__menu">
                <div>
                  <strong>{account.name}</strong>
                  <span>{account.email}</span>
                </div>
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
            key={lanes.join()}
            meta={meta} rank={prefs.rank} pool={store.pool} lane={draft.lane} ongoing={ongoing} offline={store.status === 'offline'}
            onStart={(lane) => { setDraft(emptyDraft(lane)); go('draft'); }}
            onResume={() => go('draft')}
            onEdit={setEditing}
            onRetry={store.retry}
            onOpen={(id, lane) => setOpen({ id, lane })}
          />
        ) : tab === 'draft' ? (
          <Draft
            meta={meta} rank={prefs.rank} draft={draft} setDraft={setDraft} favorites={store.pool[draft.lane] ?? NONE}
            onReset={() => setDraft(emptyDraft(draft.lane))}
            onOpen={(id, lane) => setOpen({ id, lane })}
            onEditPool={() => setEditing(draft.lane)}
            onStrategy={() => setStrategy(true)}
          />
        ) : tab === 'meta' ? (
          <MetaList meta={meta} rank={prefs.rank} pool={store.pool} initialLane={draft.lane} onOpen={(id, lane) => setOpen({ id, lane })} />
        ) : (
          <Matches meta={meta} rank={prefs.rank} uid={account?.id ?? null} />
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
        <Strategy meta={meta} rank={prefs.rank} draft={draft} onClose={() => setStrategy(false)} />
      )}

      {(first || editing) && (
        <PoolSetup meta={meta} rank={prefs.rank} initial={store.pool} first={first} name={account?.name} focus={typeof editing === 'string' ? editing : undefined} onSave={store.save} onClose={() => setEditing(false)} />
      )}

      {open && meta.champions[open.id] && (
        <ChampionSheet meta={meta} rank={prefs.rank} champ={meta.champions[open.id]} lane={open.lane} pool={store.pool} onRank={(rank) => setPrefs({ rank })} onClose={() => setOpen(null)} onOpen={(id) => setOpen({ id })} />
      )}
    </div>
  );
}
