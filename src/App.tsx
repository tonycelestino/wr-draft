import { useEffect, useState } from 'react';
import { cachedMeta, fetchMeta, fmtDate, RANKS } from './data';
import type { DraftState, Meta, Rank } from './types';
import { Draft } from './components/Draft';
import { MetaList } from './components/MetaList';
import { ChampionSheet } from './components/ChampionSheet';
import { Home } from './components/Home';
import { IconDraft, IconHome, IconMeta } from './components/Icons';
import { useAuth } from './auth/AuthProvider';

const EMPTY: DraftState = { lane: 'mid', allies: [null, null, null, null], enemies: [null, null, null, null, null], bans: [] };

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

export function App() {
  const [meta, setMeta] = useState<Meta | null>(cachedMeta);
  const [error, setError] = useState(false);
  const [prefs, setPrefs] = usePersisted<{ rank: Rank }>('wr-draft:prefs', { rank: 'diamond' });
  const [draft, setDraft] = usePersisted<DraftState>('wr-draft:draft', EMPTY);
  const [tab, setTab] = useState<'home' | 'draft' | 'meta'>('home');
  const [menu, setMenu] = useState(false);
  const { account, signOut } = useAuth();
  const [open, setOpen] = useState<{ id: string; lane?: DraftState['lane'] } | null>(null);

  useEffect(() => {
    fetchMeta().then(setMeta, () => setError(true));
  }, []);

  if (!meta) {
    return (
      <div className="splash">
        <img src="./icons/logo.svg" alt="" />
        <p>{error ? 'Sem conexão e sem dados salvos. Conecte-se e abra de novo.' : 'Carregando o meta…'}</p>
      </div>
    );
  }

  const dirty = [...draft.allies, ...draft.enemies, ...draft.bans].some(Boolean);
  const go = (next: typeof tab) => {
    setTab(next);
    window.scrollTo(0, 0);
  };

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
              {account.name.slice(0, 1)}
            </button>
            {menu && (
              <div className="account__menu">
                <div>
                  <strong>{account.name}</strong>
                  <span>{account.email}</span>
                </div>
                <button onClick={signOut}>Sair da conta</button>
              </div>
            )}
          </div>
        )}
        </div>
      </header>

      <main>
        {tab === 'home' ? (
          <Home meta={meta} rank={prefs.rank} lane={draft.lane} dirty={dirty} onLane={(lane) => setDraft({ ...draft, lane })} onStart={() => go('draft')} onOpen={(id, lane) => setOpen({ id, lane })} />
        ) : tab === 'draft' ? (
          <Draft meta={meta} rank={prefs.rank} draft={draft} setDraft={setDraft} onReset={() => setDraft({ ...EMPTY, lane: draft.lane })} onOpen={(id, lane) => setOpen({ id, lane })} />
        ) : (
          <MetaList meta={meta} rank={prefs.rank} initialLane={draft.lane} onOpen={(id, lane) => setOpen({ id, lane })} />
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
      </nav>

      {open && meta.champions[open.id] && (
        <ChampionSheet meta={meta} rank={prefs.rank} champ={meta.champions[open.id]} lane={open.lane} onClose={() => setOpen(null)} onOpen={(id) => setOpen({ id })} />
      )}
    </div>
  );
}
