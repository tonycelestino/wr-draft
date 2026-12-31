import { useCallback } from 'react';

/** Onde está o rosto na ilustração, em fração da largura e da altura. */
export type Focus = readonly [x: number, y: number];

/** Por id do campeão. Sem entrada, vale o enquadramento do CSS. */
export const FOCUS: Record<string, Focus> = {
  Aatrox: [0.64, 0.23], Ahri: [0.59, 0.22], Akali: [0.54, 0.17], Akshan: [0.72, 0.42], Alistar: [0.58, 0.45], Ambessa: [0.49, 0.14],
  Amumu: [0.68, 0.33], Annie: [0.78, 0.34], Aphelios: [0.55, 0.23], Ashe: [0.68, 0.27], AurelionSol: [0.6, 0.25], Aurora: [0.55, 0.18],
  Bard: [0.6, 0.25], Blitzcrank: [0.71, 0.33], Brand: [0.76, 0.24], Braum: [0.78, 0.18], Caitlyn: [0.73, 0.2], Camille: [0.81, 0.19],
  Chogath: [0.63, 0.33], Corki: [0.67, 0.29], Darius: [0.62, 0.22], Diana: [0.67, 0.32], DrMundo: [0.51, 0.2], Draven: [0.73, 0.28],
  Ekko: [0.63, 0.24], Evelynn: [0.49, 0.17], Ezreal: [0.63, 0.3], Fiddlesticks: [0.53, 0.3], Fiora: [0.66, 0.14], Fizz: [0.82, 0.24],
  Galio: [0.49, 0.14], Garen: [0.8, 0.32], Gnar: [0.71, 0.58], Gragas: [0.57, 0.24], Graves: [0.74, 0.18], Gwen: [0.5, 0.2],
  Hecarim: [0.7, 0.15], Heimerdinger: [0.63, 0.3], Hwei: [0.59, 0.19], Irelia: [0.5, 0.14], Janna: [0.83, 0.32], JarvanIV: [0.72, 0.24],
  Jax: [0.69, 0.3], Jayce: [0.54, 0.22], Jhin: [0.6, 0.23], Jinx: [0.56, 0.2], KSante: [0.34, 0.22], Kaisa: [0.5, 0.19],
  Kalista: [0.62, 0.24], Karma: [0.73, 0.17], Kassadin: [0.62, 0.26], Katarina: [0.63, 0.37], Kayle: [0.72, 0.23], Kayn: [0.45, 0.38],
  Kennen: [0.74, 0.33], Khazix: [0.72, 0.36], Kindred: [0.75, 0.36], KogMaw: [0.66, 0.58], LeeSin: [0.61, 0.17], Leona: [0.73, 0.16],
  Lillia: [0.44, 0.24], Lissandra: [0.68, 0.22], Lucian: [0.72, 0.36], Lulu: [0.68, 0.34], Lux: [0.6, 0.28], Malphite: [0.66, 0.62],
  Maokai: [0.62, 0.38], MasterYi: [0.8, 0.27], Mel: [0.5, 0.17], Milio: [0.49, 0.24], MissFortune: [0.72, 0.29], MonkeyKing: [0.66, 0.29],
  Mordekaiser: [0.48, 0.13], Morgana: [0.73, 0.26], Nami: [0.77, 0.3], Nasus: [0.64, 0.28], Nautilus: [0.74, 0.24], Nidalee: [0.72, 0.19],
  Nilah: [0.59, 0.22], Nocturne: [0.6, 0.4], Nunu: [0.62, 0.32], Olaf: [0.61, 0.27], Orianna: [0.75, 0.16], Ornn: [0.5, 0.3],
  Pantheon: [0.53, 0.18], Poppy: [0.66, 0.27], Pyke: [0.49, 0.31], Rakan: [0.53, 0.14], Rammus: [0.62, 0.4], RekSai: [0.49, 0.45],
  Rell: [0.45, 0.18], Renekton: [0.55, 0.24], Rengar: [0.66, 0.26], Riven: [0.76, 0.24], Rumble: [0.7, 0.29], Ryze: [0.79, 0.3],
  Samira: [0.57, 0.19], Senna: [0.53, 0.23], Seraphine: [0.45, 0.18], Sett: [0.49, 0.12], Shen: [0.77, 0.13], Shyvana: [0.5, 0.2],
  Singed: [0.63, 0.29], Sion: [0.66, 0.23], Sivir: [0.57, 0.14], Skarner: [0.46, 0.6], Smolder: [0.47, 0.25], Sona: [0.68, 0.18],
  Soraka: [0.53, 0.17], Swain: [0.68, 0.16], Sylas: [0.49, 0.3], Syndra: [0.48, 0.21], Taliyah: [0.77, 0.21], Talon: [0.66, 0.34],
  Teemo: [0.55, 0.29], Thresh: [0.6, 0.19], Tristana: [0.69, 0.23], Tryndamere: [0.68, 0.25], TwistedFate: [0.72, 0.21], Twitch: [0.67, 0.38],
  Urgot: [0.57, 0.14], Varus: [0.54, 0.18], Vayne: [0.76, 0.24], Veigar: [0.66, 0.3], Velkoz: [0.6, 0.4], Vex: [0.68, 0.27],
  Vi: [0.4, 0.25], Viego: [0.75, 0.15], Viktor: [0.48, 0.28], Vladimir: [0.76, 0.23], Volibear: [0.62, 0.22], Warwick: [0.52, 0.31],
  Xayah: [0.65, 0.32], XinZhao: [0.49, 0.2], Yasuo: [0.77, 0.34], Yone: [0.59, 0.17], Yunara: [0.65, 0.2], Yuumi: [0.44, 0.24],
  Zed: [0.63, 0.2], Zeri: [0.58, 0.29], Ziggs: [0.7, 0.43], Zilean: [0.6, 0.24], Zoe: [0.55, 0.26], Zyra: [0.71, 0.18],
};

/**
 * Posição, em px, que leva o foco ao ponto `at` da caixa sem deixar borda vazia.
 * `zoom` 0 é `cover`; acima disso é a altura da arte em relação à caixa (`auto 128%`).
 */
export function artOffset(box: { w: number; h: number }, img: { w: number; h: number }, focus: Focus, at: Focus, zoom = 0) {
  const scale = zoom ? (box.h * zoom) / img.h : Math.max(box.w / img.w, box.h / img.h);
  const axis = (size: number, drawn: number, f: number, a: number) => {
    const room = size - drawn;
    // arte mais estreita que a caixa: fica no meio
    return room >= 0 ? room / 2 : Math.min(0, Math.max(room, size * a - drawn * f));
  };
  return { x: axis(box.w, img.w * scale, focus[0], at[0]), y: axis(box.h, img.h * scale, focus[1], at[1]) };
}

/** Ref para um elemento com a ilustração no fundo: mantém o rosto em `at` enquanto a caixa muda de tamanho. */
export function useArt(id: string | undefined, url: string | undefined, atX = 0.5, atY = 0.3, zoom = 0) {
  return useCallback(
    (el: HTMLElement | null) => {
      const focus = id ? FOCUS[id] : undefined;
      if (!el || !url || !focus) return;
      const img = new Image();
      const place = () => {
        if (!img.naturalWidth || !el.clientWidth) return;
        const p = artOffset({ w: el.clientWidth, h: el.clientHeight }, { w: img.naturalWidth, h: img.naturalHeight }, focus, [atX, atY], zoom);
        el.style.backgroundPosition = `${p.x}px ${p.y}px`;
      };
      const watch = new ResizeObserver(place);
      img.onload = place;
      img.src = url;
      watch.observe(el);
      return () => {
        watch.disconnect();
        img.onload = null;
        el.style.backgroundPosition = '';
      };
    },
    [id, url, atX, atY, zoom],
  );
}
