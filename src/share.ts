// O draft em uma imagem para compartilhar: 1080×1350 (4:5), desenhada em canvas com a identidade do app.
import { artOffset, FOCUS } from './art';
import { champIcon, champSplash, laneLabel, RANKS } from './data';
import type { DraftScore } from './engine';
import type { Champion, DraftState, Meta, Rank } from './types';

const W = 1080;
const H = 1350;
const C = { bg: '#0b0a14', panel: '#15131f', line: 'rgba(201,164,92,0.35)', text: '#efe6d2', soft: '#a9a4ba', gold: '#c9a45c', goldHi: '#f2dda4', ally: '#4ccbf5', enemy: '#f5539f' };
const DISPLAY = '"Antonio Variable", "Arial Narrow", sans-serif';
const BODY = '"Inter Variable", system-ui, sans-serif';

/**
 * O endereço que o canvas pede. As telas mostram os retratos sem CORS, e o cache do app instalado guarda essa cópia:
 * entregue a um pedido com CORS no mesmo endereço, ela falha. A marca faz do pedido do canvas um endereço à parte.
 */
export function canvasSrc(src: string): string {
  if (!/^https?:\/\//i.test(src)) return src;
  const url = new URL(src);
  if (typeof location !== 'undefined' && url.origin === location.origin) return src;
  url.searchParams.set('cors', '1');
  return url.href;
}

/** Imagem de outro domínio só entra no canvas com CORS; sem isso (ou sem rede) o desenho segue sem ela. */
export function loadImage(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = canvasSrc(src);
  });
}

function spaced(ctx: CanvasRenderingContext2D, em: number, size: number) {
  // letterSpacing no canvas ainda não existe em todo navegador; onde falta, o texto sai sem o espaçamento
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${em * size}px`;
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut}…`;
}

export interface CardInput {
  meta: Meta;
  rank: Rank;
  draft: DraftState;
  score: DraftScore | null;
  /** Endereço do app, impresso no rodapé. */
  site: string;
}

/** Desenha o cartão do draft e devolve o PNG. */
export async function draftCard({ meta, rank, draft, score, site }: CardInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');

  const byId = (id: string | null) => (id ? meta.champions[id] ?? null : null);
  const me = byId(draft.pick);
  const some = (list: (Champion | null)[]) => list.filter((c): c is Champion => !!c);
  const mine = some([me, ...draft.allies.map(byId).filter((c) => c?.id !== me?.id)]).slice(0, 5);
  const theirs = some(draft.enemies.map(byId)).slice(0, 5);

  await Promise.all([
    document.fonts.load(`700 96px ${DISPLAY}`),
    document.fonts.load(`600 34px ${BODY}`),
  ]).catch(() => undefined);
  const hero = me ?? mine[0] ?? null;
  const [splash, logo, ...icons] = await Promise.all([
    loadImage(hero ? champSplash(hero) : undefined),
    loadImage('./icons/logo.svg'),
    ...[...mine, ...theirs].map((c) => loadImage(champIcon(meta, c))),
  ]);

  // Fundo e arte do pick, escurecida para o texto ler
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  const heroH = 520;
  if (splash) {
    const scale = Math.max(W / splash.width, heroH / splash.height);
    const [sw, sh] = [W / scale, heroH / scale];
    const focus = hero && FOCUS[hero.id];
    const at = focus && artOffset({ w: W, h: heroH }, { w: splash.width, h: splash.height }, focus, [0.5, 0.36]);
    const [sx, sy] = at ? [-at.x / scale, -at.y / scale] : [(splash.width - sw) / 2, Math.max(0, (splash.height - sh) * 0.2)];
    ctx.drawImage(splash, sx, sy, sw, sh, 0, 0, W, heroH);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, heroH);
  shade.addColorStop(0, 'rgba(11,10,20,0.55)');
  shade.addColorStop(0.45, 'rgba(11,10,20,0.25)');
  shade.addColorStop(1, C.bg);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, heroH + 2);

  // Marca
  ctx.textBaseline = 'alphabetic';
  if (logo) ctx.drawImage(logo, 56, 48, 72, 72);
  ctx.font = `700 38px ${DISPLAY}`;
  spaced(ctx, 0.14, 38);
  ctx.fillStyle = C.goldHi;
  ctx.fillText('WR', 146, 98);
  const wr = ctx.measureText('WR ').width;
  ctx.fillStyle = C.text;
  ctx.fillText('DRAFT', 146 + wr, 98);

  // Título: rota, elo e o pick
  const rankLabel = RANKS.find((r) => r.id === rank)?.label ?? '';
  ctx.font = `600 28px ${DISPLAY}`;
  spaced(ctx, 0.22, 28);
  ctx.fillStyle = C.gold;
  ctx.fillText(`DRAFT · ${laneLabel(draft.lane)} · ${rankLabel}`.toUpperCase(), 56, heroH - 128);
  ctx.font = `700 104px ${DISPLAY}`;
  spaced(ctx, 0.02, 104);
  ctx.fillStyle = C.text;
  ctx.fillText(fit(ctx, (me?.name ?? 'Draft em andamento').toUpperCase(), W - 112), 56, heroH - 24);

  // Os dois times
  const colW = (W - 56 * 2 - 40) / 2;
  const top = heroH + 44;
  const rowH = 96;
  const team = (list: (Champion | null)[], x: number, title: string, color: string, offset: number) => {
    ctx.font = `600 26px ${DISPLAY}`;
    spaced(ctx, 0.22, 26);
    ctx.fillStyle = color;
    ctx.fillText(title, x, top);
    ctx.fillRect(x, top + 14, colW, 3);
    list.forEach((c, i) => {
      const y = top + 40 + i * rowH;
      const img = icons[offset + i];
      ctx.fillStyle = C.panel;
      ctx.fillRect(x, y, colW, rowH - 12);
      if (c && c.id === me?.id) {
        ctx.strokeStyle = C.goldHi;
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, colW - 3, rowH - 15);
      }
      if (img) ctx.drawImage(img, x + 10, y + 10, 64, 64);
      else {
        ctx.strokeStyle = C.line;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 11, y + 11, 62, 62);
      }
      ctx.font = `600 32px ${BODY}`;
      spaced(ctx, 0, 32);
      ctx.fillStyle = c ? C.text : C.soft;
      ctx.fillText(fit(ctx, c?.name ?? '—', colW - 104), x + 92, y + 53);
    });
  };
  const five = (list: Champion[]): (Champion | null)[] => [...list, ...Array<null>(5).fill(null)].slice(0, 5);
  team(five(mine), 56, 'SEU TIME', C.ally, 0);
  team(five(theirs), 56 + colW + 40, 'INIMIGOS', C.enemy, mine.length);

  // Placar
  const sy = top + 40 + 5 * rowH + 24;
  if (score) {
    ctx.fillStyle = C.panel;
    ctx.fillRect(56, sy, W - 112, 132);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(57, sy + 1, W - 114, 130);
    ctx.font = `700 92px ${DISPLAY}`;
    spaced(ctx, 0, 92);
    ctx.fillStyle = C.ally;
    ctx.fillText(String(score.mine), 92, sy + 100);
    ctx.fillStyle = C.enemy;
    ctx.textAlign = 'right';
    ctx.fillText(String(score.theirs), W - 92, sy + 100);
    ctx.textAlign = 'center';
    ctx.font = `600 34px ${DISPLAY}`;
    spaced(ctx, 0.14, 34);
    ctx.fillStyle = score.lead === 'even' ? C.soft : C.goldHi;
    const verdict = score.lead === 'mine' ? 'SEU TIME SAI NA FRENTE' : score.lead === 'theirs' ? 'INIMIGOS SAEM NA FRENTE' : 'DRAFT EQUILIBRADO';
    ctx.fillText(verdict, W / 2, sy + 62);
    ctx.font = `500 22px ${BODY}`;
    spaced(ctx, 0, 22);
    ctx.fillStyle = C.soft;
    ctx.fillText('força modelada, não chance de vitória', W / 2, sy + 100);
    ctx.textAlign = 'left';
  }

  // Rodapé
  ctx.font = `500 24px ${BODY}`;
  spaced(ctx, 0, 24);
  ctx.fillStyle = C.soft;
  ctx.fillText(`Patch ${meta.patch ?? '?'}`, 56, H - 48);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.gold;
  ctx.fillText(site, W - 56, H - 48);
  ctx.textAlign = 'left';

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'));
}

/** O aparelho abre a folha de compartilhar para um arquivo deste tipo (no computador, em geral não). */
export function canShareFile(type: string): boolean {
  try {
    return !!navigator.canShare?.({ files: [new File([''], `arquivo.${type.split('/')[1] ?? 'bin'}`, { type })] });
  } catch {
    return false;
  }
}

/**
 * Entrega o arquivo (imagem ou PDF): pela folha de compartilhar do aparelho quando ela aceita arquivo, senão como download.
 * Devolve como foi entregue; 'cancelled' quando a pessoa fechou a folha.
 */
export async function deliver(blob: Blob, name: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
      // A folha falhou por outro motivo: cai no download
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
