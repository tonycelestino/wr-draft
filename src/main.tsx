import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/antonio';
import '@fontsource/permanent-marker';
import '@fontsource-variable/inter';
import './styles.css';
import { AuthProvider } from './auth/AuthProvider';
import { Root } from './Root';

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <Root />
    </AuthProvider>
  </StrictMode>,
);
