import { useEffect, useState } from 'react';
import { useAuth } from './auth/AuthProvider';
import { AuthScreen, type AuthMode } from './auth/AuthScreen';
import { Landing } from './landing/Landing';

const HASH: Record<string, AuthMode> = { '#entrar': 'login', '#criar-conta': 'signup', '#recuperar': 'forgot' };
const read = (): AuthMode | null => HASH[window.location.hash] ?? null;

/** Tudo o que existe antes do login: a tela inicial e as telas de conta. */
export default function Gate() {
  const { recovery } = useAuth();
  const [mode, setMode] = useState<AuthMode | null>(read);

  useEffect(() => {
    const sync = () => {
      setMode(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const go = (m: AuthMode | null) => {
    const hash = m ? Object.keys(HASH).find((k) => HASH[k] === m)! : '';
    if (m && !mode) window.history.pushState(null, '', hash);
    else window.history.replaceState(null, '', hash || window.location.pathname + window.location.search);
    setMode(m);
    window.scrollTo(0, 0);
  };

  if (recovery || mode) return <AuthScreen mode={mode ?? 'login'} onMode={go} onBack={recovery ? undefined : () => go(null)} />;
  return <Landing />;
}
