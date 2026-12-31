import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base relativa: funciona no GitHub Pages (subpasta) e dentro do Capacitor
export default defineConfig({
  base: './',
  // A política de privacidade é uma página à parte: abre sem conta e tem endereço próprio
  build: { rolldownOptions: { input: { app: 'index.html', privacidade: 'privacidade.html' } } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.svg'],
      manifest: {
        name: 'WR Draft — Assistente de Draft',
        short_name: 'WR Draft',
        description: 'Assistente de draft para Wild Rift: picks ideais, counters e builds atualizadas.',
        lang: 'pt-BR',
        theme_color: '#0b0a14',
        background_color: '#0b0a14',
        display: 'standalone',
        // livre: o tablet deitado abre o painel grande, com os atalhos do teclado
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // as pinceladas, o granulado e a arte do Início entram no cache offline; as imagens da tela pública, não
        globPatterns: ['**/*.{js,css,html,woff2,svg}', 'assets/{brush,grain,duelo,relic-still}-*.{webp,png}'],
        // o 3D da tela pública só serve a quem ainda não entrou: fica fora do cache offline
        globIgnores: ['**/*{cyrillic,greek,vietnamese,extra}*', '**/world-*.js'],
        runtimeCaching: [
          {
            // Dados: rede primeiro (sempre frescos), cache como reserva offline
            urlPattern: ({ url }) => url.pathname.endsWith('/data/meta.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'meta', networkTimeoutSeconds: 4 },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/data/img/'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'icons', expiration: { maxEntries: 400 } },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'ddragon.leagueoflegends.com' || url.hostname === 'game.gtimg.cn',
            handler: 'CacheFirst',
            options: {
              cacheName: 'champions',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
