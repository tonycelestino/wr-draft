import { lazy, Suspense, useEffect } from 'react';
import { App } from './App';
import { useAuth } from './auth/AuthProvider';

// A vitrine e o login só são baixados por quem ainda não entrou.
const Gate = lazy(() => import('./Gate'));

const Splash = () => (
  <div className="splash">
    <img src="./icons/logo.svg" alt="" />
  </div>
);

// Só as rotas da própria vitrine; a volta de um login traz dados na URL que a biblioteca ainda vai ler.
const OWN = ['#entrar', '#criar-conta', '#recuperar'];

export function Root() {
  const { status, recovery } = useAuth();
  // Depois de entrar, a URL volta a ser a do app (sem #entrar), para que sair leve à tela inicial.
  useEffect(() => {
    if (status === 'in' && OWN.includes(window.location.hash)) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [status]);
  if (status === 'loading') return <Splash />;
  if (status === 'in' && !recovery) return <App />;
  return (
    <Suspense fallback={<Splash />}>
      <Gate />
    </Suspense>
  );
}
