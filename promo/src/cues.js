// Efeitos sonoros: [arquivo em promo/audio, instante em segundos, volume]. Seguem os mesmos tempos das cenas.

const every = (name, from, step, n, vol) => Array.from({ length: n }, (_, i) => [name, from + i * step, typeof vol === 'function' ? vol(i) : vol]);

export const CUES = [
  // Gancho: as vagas travam, o relógio aperta.
  ['impact', 0, 0.8],
  ...every('lock', 0.5, 0.5, 4, 0.6),
  ...every('tick', 4, 0.5, 8, (i) => 0.45 + i * 0.06),
  ['tick', 7.25, 0.8], ['tick', 7.75, 0.95],
  // Duelo
  ['brush', 7.96, 0.8], ['impact', 8, 1], ['zap', 8, 0.6], ['whoosh', 9.8, 0.45], ['brush', 9.98, 0.45],
  // Elenco: uma pincelada por corte.
  ...every('brush', 11.98, 0.5, 7, 0.55),
  ['whoosh', 15.5, 0.6],
  // Marca
  ['impact', 16, 0.9], ['zap', 16, 0.55],
  ...every('tick', 17.5, 0.25, 5, 0.45),
  ['whoosh', 19.98, 0.7],
  // Bans
  ...every('stamp', 21, 0.5, 3, 0.75),
  // Melhor pick
  ...[24.5, 25, 25.5, 26, 27, 28.5, 29, 29.5, 30].map((t) => ['lock', t, 0.55]),
  ['zap', 27, 0.5], ['whoosh', 27.5, 0.4],
  ['stamp', 30.5, 0.9], ['zap', 30.5, 0.6], ['brush', 30.5, 0.7],
  // Transições a pincel
  ...[32, 36, 40, 44].flatMap((t) => [['brush', t - 0.2, 0.7], ['whoosh', t - 0.18, 0.45]]),
  ['tick', 32.95, 0.4], ['tick', 34.1, 0.4], ['tick', 35.15, 0.4],
  ['lock', 38, 0.5],
  ['lock', 40.5, 0.5], ['lock', 41, 0.5], ['zap', 42.5, 0.35],
  ...every('whoosh', 43.92, 0.5, 4, 0.35).slice(1),
  // Recapitulação e final
  ['riser', 45.78, 0.95],
  ...[46, 46.5, 47, 47.25, 47.5, 47.625, 47.75].map((t) => ['tick', t, 0.7]),
  ['brush', 47.8, 0.85], ['impact', 48, 1], ['zap', 48, 0.65],
  ['lock', 49, 0.4], ['stamp', 50, 0.55], ['brush', 50.48, 0.7], ['tick', 51, 0.5],
];
