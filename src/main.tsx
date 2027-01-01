import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/antonio';
import '@fontsource/permanent-marker';
import '@fontsource-variable/inter';
import './styles.css';
import { AuthProvider } from './auth/AuthProvider';
import { Root } from './Root';

// A abertura (src/intro) diz quando é hora: a atualização não a corta e a montagem não a atropela
const intro = window.wrIntro;
const reload = () => window.location.reload();
registerSW({ immediate: true, onNeedReload: () => (intro ? intro.reload(reload) : reload()) });

const mount = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </StrictMode>,
  );
if (intro) intro.formed.then(mount);
else mount();
