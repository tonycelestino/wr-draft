import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { configured, returning } from './config';
import { explain } from './explain';
import { applyPatch, dropSent, toAccount, type Account, type AuthUser, type ProfilePatch } from './profile';

export type { Account };

// A biblioteca de login vem num arquivo à parte, baixado depois que a tela já abriu.
const client = () => import('./supabase').then((m) => m.supabase);

interface AuthState {
  status: 'loading' | 'in' | 'out';
  account: Account | null;
  /** O usuário chegou por um link de redefinição de senha. */
  recovery: boolean;
  endRecovery: () => void;
  /** Sai só deste aparelho. */
  signOut: () => Promise<void>;
  /** Encerra a sessão em todos os aparelhos; false quando não deu para falar com o servidor. */
  signOutEverywhere: () => Promise<boolean>;
  /** Vale neste aparelho na hora; devolve se a conta já recebeu. O que não foi sobe quando der. */
  updateProfile: (patch: ProfilePatch) => Promise<boolean>;
  /** Devolve '' quando trocou, ou a explicação do que deu errado. */
  changePassword: (password: string) => Promise<string>;
}

const KEY = 'wr-draft:account';
const Ctx = createContext<AuthState | null>(null);

function remembered(): Account | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}
function remember(account: Account | null) {
  try {
    if (account) localStorage.setItem(KEY, JSON.stringify(account));
    else localStorage.removeItem(KEY);
  } catch {
    /* sem persistência */
  }
}

const pendingKey = (uid: string) => `wr-draft:profile:${uid}`;
function readPending(uid: string): ProfilePatch {
  try {
    return JSON.parse(localStorage.getItem(pendingKey(uid)) ?? '{}') ?? {};
  } catch {
    return {};
  }
}
function writePending(uid: string, patch: ProfilePatch) {
  try {
    if (Object.keys(patch).length) localStorage.setItem(pendingKey(uid), JSON.stringify(patch));
    else localStorage.removeItem(pendingKey(uid));
  } catch {
    /* sem persistência */
  }
}
const accountOf = (user: AuthUser) => toAccount(user, readPending(user.id));

async function send(uid: string): Promise<boolean> {
  const sent = readPending(uid);
  if (!Object.keys(sent).length) return true;
  try {
    const supabase = await client();
    if (!supabase) return false;
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== uid) return false;
    const { error } = await supabase.auth.updateUser({ data: sent });
    if (error) return false;
  } catch {
    return false;
  }
  writePending(uid, dropSent(readPending(uid), sent));
  return true;
}
// Um envio de cada vez: o mais novo não pode chegar antes do mais velho
let queue = Promise.resolve(true);
const flush = (uid: string) => (queue = queue.then(() => send(uid)));

export function AuthProvider({ children }: { children: ReactNode }) {
  // Quem já entrou neste aparelho abre o app na hora, inclusive offline; quem nunca entrou
  // vê a tela inicial na hora. A sessão é conferida em seguida e corrige o que for preciso.
  const [account, setAccount] = useState<Account | null>(() => (configured ? remembered() : null));
  const [checked, setChecked] = useState(() => !configured || !returning());
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!configured) return;
    let gone = false;
    let off = () => {};
    const set = (a: Account | null) => {
      remember(a);
      setAccount(a);
    };
    client().then(
      (supabase) => {
        if (!supabase || gone) return;
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === 'PASSWORD_RECOVERY') setRecovery(true);
          if (event === 'SIGNED_OUT') set(null);
          else if (session?.user) set(accountOf(session.user));
        });
        off = () => data.subscription.unsubscribe();
        supabase.auth.getSession().then(({ data: { session }, error }) => {
          if (session?.user) {
            const uid = session.user.id;
            set(accountOf(session.user));
            // Traz o que mudou em outro aparelho e envia o que ficou por enviar
            if (navigator.onLine) supabase.auth.refreshSession().then(() => flush(uid));
          }
          // Sem sessão e sem erro: saiu de verdade. Com erro (ex.: offline), mantém o que estava.
          else if (!error) set(null);
          setChecked(true);
        });
      },
      // Não deu para baixar a biblioteca (sem rede): segue com o que o aparelho lembra.
      () => setChecked(true),
    );
    const back = () => {
      const a = remembered();
      if (a) flush(a.id);
    };
    window.addEventListener('online', back);
    return () => {
      gone = true;
      off();
      window.removeEventListener('online', back);
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      status: account ? 'in' : checked ? 'out' : 'loading',
      account,
      recovery,
      endRecovery: () => setRecovery(false),
      signOut: async () => {
        const supabase = await client().catch(() => null);
        await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
        remember(null);
        setAccount(null);
      },
      signOutEverywhere: async () => {
        const supabase = await client().catch(() => null);
        if (!supabase) return false;
        const failed = await supabase.auth.signOut({ scope: 'global' }).then(({ error }) => !!error, () => true);
        if (failed) return false;
        remember(null);
        setAccount(null);
        return true;
      },
      updateProfile: (patch) => {
        if (!account) return Promise.resolve(false);
        writePending(account.id, { ...readPending(account.id), ...patch });
        setAccount((a) => {
          const next = a && applyPatch(a, patch);
          remember(next);
          return next;
        });
        return flush(account.id);
      },
      changePassword: async (password) => {
        try {
          const supabase = await client();
          if (!supabase) throw new Error('sem servidor');
          const { error } = await supabase.auth.updateUser({ password });
          if (error) throw error;
          return '';
        } catch (e) {
          return explain(e as { message?: string; code?: string });
        }
      },
    }),
    [account, checked, recovery],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fora do AuthProvider');
  return v;
}
