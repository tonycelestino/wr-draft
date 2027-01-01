// Mixagem: trilha + efeitos nos tempos de src/cues.js. Entre 46 e 48 s a trilha "afunda" num filtro
// (some o agudo e o volume) para o final entrar com tudo. Gera promo/out/audio.m4a.
//
//   node promo/tools/mix.mjs                 só o áudio
//   node promo/tools/mix.mjs --mux           junta com promo/out/video.mp4 em promo/out/wr-draft-promo-16x9.mp4
//   node promo/tools/mix.mjs --mux --v 9x16  o mesmo para promo/out/video-9x16.mp4

import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CUES } from '../src/cues.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TOTAL = 54;
const run = (args) => {
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stderr;
};
mkdirSync(`${root}out`, { recursive: true });

const names = [...new Set(CUES.map((c) => c[0]))];
const inputs = ['-i', `${root}audio/music-a.mp3`, ...names.flatMap((n) => ['-i', `${root}audio/${n}.mp3`])];
// d(t): 0 fora do mergulho, sobe de 0 a 1 entre 46,4 e 47,9 s.
const d = 'if(between(t,46.4,48),min(1,(t-46.4)/1.5),0)';
const chain = [
  '[0:a]aresample=48000,asplit=2[m1][m2]',
  `[m1]volume='0.86*(1-${d})':eval=frame[dry]`,
  `[m2]lowpass=f=380,volume='0.5*${d}*(1-0.55*${d})':eval=frame[wet]`,
];
const counts = Object.fromEntries(names.map((n) => [n, CUES.filter((c) => c[0] === n).length]));
names.forEach((n, i) => chain.push(`[${i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,asplit=${counts[n]}${CUES.filter((c) => c[0] === n).map((_, k) => `[${n}${k}]`).join('')}`));
const used = {};
const outs = CUES.map(([n, t, v], i) => {
  const k = (used[n] = (used[n] ?? -1) + 1);
  const ms = Math.max(0, Math.round(t * 1000));
  chain.push(`[${n}${k}]adelay=${ms}|${ms},volume=${v.toFixed(2)}[s${i}]`);
  return `[s${i}]`;
});
chain.push(`[dry][wet]${outs.join('')}amix=inputs=${outs.length + 2}:normalize=0:duration=longest,alimiter=limit=0.89:attack=3:release=60,volume=0.86,afade=t=out:st=52.4:d=1.6,atrim=0:${TOTAL}[a]`);

const wav = `${root}out/audio.wav`;
run([...inputs, '-filter_complex', chain.join(';'), '-map', '[a]', '-ar', '48000', '-ac', '2', wav]);
run(['-i', wav, '-c:a', 'aac', '-b:a', '256k', `${root}out/audio.m4a`]);
const r = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
console.log(r.stderr.split('\n').filter((l) => /I:|Peak:|LRA:/.test(l)).slice(-3).join('\n'));

if (process.argv.includes('--mux')) {
  const tall = process.argv.includes('9x16');
  const out = `${root}out/wr-draft-promo-${tall ? '9x16' : '16x9'}.mp4`;
  // O render sai quase sem compressão (uns 550 MB); aqui ele vira o arquivo de entrega.
  // Para uma versão mais leve para o site, troque para '-crf', '24', '-maxrate', '8M', '-bufsize', '16M'.
  run(['-i', `${root}out/video${tall ? '-9x16' : ''}.mp4`, '-i', `${root}out/audio.m4a`, '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-maxrate', '14M', '-bufsize', '28M', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'copy', '-shortest', '-movflags', '+faststart', out]);
  console.log(out);
}
