/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_DATA_BASE?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** chave do arquivo da caixa 3D da tela inicial (64 dígitos hexadecimais); fica fora do repositório */
  readonly VITE_RELIC_KEY?: string;
}

/** Posto pela abertura (src/intro/intro.js) antes do app. */
interface Window {
  wrIntro?: { formed: Promise<void>; reload: (go: () => void) => void };
}
