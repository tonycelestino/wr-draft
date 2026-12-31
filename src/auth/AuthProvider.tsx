import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { configured, returning } from './config';

// A biblioteca de login vem num arquivo à parte, baixado depois que a tela já abriu.
const client = () => import('./supabase').then((m) => m.supabase);

export interface Account {
  id: string;
  email: string;
  name: string;
}

interface AuthState {
  status: 'loading' | 'in' | 'out';
  account: Account | null;
  /** O usuário chegou por um link de redefinição de senha. */
  recovery: boolean;
  endRecovery: () => void;
  signOut: () => Promise<void>;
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
const toAccount = (u: User): Account => {
  const meta = u.user_metadata ?? {};
  const email = u.email ?? '';
  return { id: u.id, email, name: meta.name || meta.full_name || email.split('@')[0] || 'Invocador' };
};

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
          else if (session?.user) set(toAccount(session.user));
        });
        off = () => data.subscription.unsubscribe();
        supabase.auth.getSession().then(({ data: { session }, error }) => {
          if (session?.user) set(toAccount(session.user));
          // Sem sessão e sem erro: saiu de verdade. Com erro (ex.: offline), mantém o que estava.
          else if (!error) set(null);
          setChecked(true);
        });
      },
      // Não deu para baixar a biblioteca (sem rede): segue com o que o aparelho lembra.
      () => setChecked(true),
    );
    return () => {
      gone = true;
      off();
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
        await supabase?.auth.signOut().catch(() => {});
        remember(null);
        setAccount(null);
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
