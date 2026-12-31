/** Um print pronto para a leitura: JPEG reduzido, em base64, e o endereço para mostrar a miniatura. */
export interface Shot {
  media: 'image/jpeg';
  data: string;
  preview: string;
}

/** A largura em que a leitura foi medida: os números saem iguais aos do print inteiro, com um quarto do custo. */
export const READ_WIDTH = 1200;
/** Os retratos do placar são pequenos: para dar nome aos campeões, o print vai maior. */
export const NAMES_WIDTH = 1800;

/** Reduz o print para a largura pedida (sem ampliar) e devolve JPEG. O arquivo original não sai do aparelho. */
export async function shrink(file: Blob, width = READ_WIDTH): Promise<Shot> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, width / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL('image/jpeg', 0.85);
    return { media: 'image/jpeg', data: preview.slice(preview.indexOf(',') + 1), preview };
  } finally {
    bitmap.close();
  }
}
