// Mixagem do Reel de dicas: narração + trilha + efeitos, nos tempos de promo/reel/erros.js.
// A narração é cortada nos silêncios e cada trecho entra no seu corte. A trilha segue a curva de volume de
// MUSIC.level (baixa durante a fala) e ainda cede um pouco mais quando há voz (sidechain).
//
//   node promo/tools/reel-mix.mjs          só o áudio, em promo/out/reel-erros.m4a
//   node promo/tools/reel-mix.mjs --mux    junta com promo/out/reel-erros-video.mp4 em promo/out/wr-draft-reel-5-erros.mp4 (+ legenda .txt)
//   node promo/tools/reel-mix.mjs --stems  grava também a voz e a base separadas (para medir uma contra a outra)

import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TOTAL, VOICE, SPEECH, MUSIC, CUES, CAPTION } from '../reel/erros.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const VOICE_GAIN = 2.9; // leva a narração a cerca de -16 LUFS
const run = (args) => {
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
};
const loud = (file) => spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' })
  .stderr.split('\n').filter((l) => /I:|Peak:|LRA:/.test(l)).slice(-3).map((l) => l.trim()).join(' · ');
mkdirSync(`${root}out`, { recursive: true });

const names = [...new Set(CUES.map((c) => c[0]))];
const inputs = ['-i', `${root}audio/music-a.mp3`, '-i', `${root}${VOICE}`, ...names.flatMap((n) => ['-i', `${root}audio/${n}.mp3`])];
const ST = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';
const ms = (t) => Math.max(0, Math.round(t * 1000));
/** Curva de volume em linha quebrada, como expressão do ffmpeg. */
const curve = (pts) => pts.slice(1).map(([b, vb], i) => {
  const [a, va] = pts[i];
  return `gte(t,${a})*lt(t,${b})*(${va}+(${(vb - va).toFixed(4)})*(t-${a})/${(b - a).toFixed(4)})`;
}).join('+');
const chain = [
  `[0:a]${ST},atrim=${MUSIC.from}:${MUSIC.from + TOTAL},asetpts=PTS-STARTPTS,volume='${curve(MUSIC.level)}':eval=frame[bed]`,
  // Narração: cada trecho com uma rampa curta nas pontas, no seu lugar.
  `[1:a]${ST},highpass=f=70,asplit=${SPEECH.length}${SPEECH.map((_, i) => `[v${i}]`).join('')}`,
  ...SPEECH.map(([a, b, at], i) => `[v${i}]atrim=${a}:${b},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st=${(b - a - 0.05).toFixed(3)}:d=0.05,adelay=${ms(at)}|${ms(at)}[w${i}]`),
  `${SPEECH.map((_, i) => `[w${i}]`).join('')}amix=inputs=${SPEECH.length}:normalize=0:duration=longest,acompressor=threshold=0.1:ratio=2.5:attack=6:release=120,volume=${VOICE_GAIN},alimiter=limit=0.84:attack=3:release=60:level=disabled,apad=whole_dur=${TOTAL},asplit=2[vox][key]`,
];
const counts = Object.fromEntries(names.map((n) => [n, CUES.filter((c) => c[0] === n).length]));
names.forEach((n, i) => chain.push(`[${i + 2}:a]${ST},asplit=${counts[n]}${CUES.filter((c) => c[0] === n).map((_, k) => `[${n}${k}]`).join('')}`));
const used = {};
const fx = CUES.map(([n, t, v], i) => {
  const k = (used[n] = (used[n] ?? -1) + 1);
  chain.push(`[${n}${k}]adelay=${ms(t)}|${ms(t)},volume=${v.toFixed(2)}[s${i}]`);
  return `[s${i}]`;
});
chain.push(`${fx.join('')}amix=inputs=${fx.length}:normalize=0:duration=longest[sfx]`,
  // A trilha e os efeitos cedem espaço para a voz e voltam nas pausas.
  '[bed][sfx]amix=inputs=2:normalize=0:duration=longest[base0]', '[base0][key]sidechaincompress=threshold=0.05:ratio=3:attack=15:release=300[duck]');

const stems = process.argv.includes('--stems');
const tail = `afade=t=out:st=${TOTAL - 1.3}:d=1.3,atrim=0:${TOTAL}`;
if (stems) chain.push('[vox]asplit=2[vox1][vox2]', '[duck]asplit=2[duck1][duck2]', `[duck2]${tail}[base]`, `[vox2]atrim=0:${TOTAL}[voz]`);
const s = stems ? '1' : '';
chain.push(`[duck${s}][vox${s}]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.89:attack=3:release=60:level=disabled,${tail}[a]`);

const wav = `${root}out/reel-erros.wav`;
const out = ['-map', '[a]', '-ar', '48000', '-ac', '2', wav];
if (stems) out.push('-map', '[voz]', '-ar', '48000', `${root}out/reel-erros-voz.wav`, '-map', '[base]', '-ar', '48000', `${root}out/reel-erros-base.wav`);
run([...inputs, '-filter_complex', chain.join(';'), ...out]);
run(['-i', wav, '-c:a', 'aac', '-b:a', '256k', `${root}out/reel-erros.m4a`]);
console.log(`mix   ${loud(wav)}`);
if (stems) console.log(`voz   ${loud(`${root}out/reel-erros-voz.wav`)}\nbase  ${loud(`${root}out/reel-erros-base.wav`)}`);

if (process.argv.includes('--mux')) {
  const file = `${root}out/wr-draft-reel-5-erros.mp4`;
  run(['-i', `${root}out/reel-erros-video.mp4`, '-i', `${root}out/reel-erros.m4a`, '-map', '0:v', '-map', '1:a',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-maxrate', '14M', '-bufsize', '28M', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'copy', '-shortest', '-movflags', '+faststart', file]);
  writeFileSync(file.replace('.mp4', '.txt'), `${CAPTION}\n`);
  console.log(file);
}
