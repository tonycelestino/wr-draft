// Um PDF de páginas-imagem, montado no aparelho: cada página é um JPEG que ocupa a folha inteira.
// O formato aceita o JPEG como ele é (filtro DCTDecode), então não há biblioteca nem recompressão aqui.

export interface PdfPage {
  jpeg: Uint8Array;
  /** Tamanho da imagem em pixels. */
  width: number;
  height: number;
}

export interface PdfInfo {
  title: string;
  created: Date;
}

/** A4 em pé, em pontos (1/72 de polegada). */
export const A4 = { w: 595.28, h: 841.89 } as const;

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);

/** Texto do PDF em UTF-16, escrito em hexadecimal: é o jeito de levar acento sem depender da codificação do leitor. */
function hexText(s: string): string {
  let out = 'FEFF';
  for (let i = 0; i < s.length; i++) out += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${out}>`;
}

function stamp(d: Date): string {
  const p = (n: number, size = 2) => String(n).padStart(size, '0');
  return `(D:${p(d.getUTCFullYear(), 4)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z)`;
}

/** Monta o arquivo: uma folha por imagem, todas do tamanho `sheet`. */
export function pdfFromJpegs(pages: PdfPage[], info: PdfInfo, sheet: { w: number; h: number } = A4): Uint8Array {
  if (!pages.length) throw new Error('pdf: sem páginas');
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let size = 0;
  const push = (part: Uint8Array | string) => {
    const bytes = typeof part === 'string' ? ascii(part) : part;
    chunks.push(bytes);
    size += bytes.length;
  };
  /** Abre o objeto `id` anotando onde ele começa, que é o que a tabela do fim do arquivo lista. */
  const open = (id: number) => {
    offsets[id] = size;
    push(`${id} 0 obj\n`);
  };

  // A segunda linha tem bytes altos de propósito: avisa a quem transporta o arquivo que ele é binário
  push('%PDF-1.4\n');
  push(Uint8Array.of(0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a));

  const first = 4;
  const pageId = (i: number) => first + i * 3;
  const w = sheet.w.toFixed(2);
  const h = sheet.h.toFixed(2);

  open(1);
  push('<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) >>\nendobj\n');
  open(2);
  push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(' ')}] >>\nendobj\n`);
  open(3);
  push(`<< /Title ${hexText(info.title)} /Creator (WR Draft) /Producer (WR Draft) /CreationDate ${stamp(info.created)} >>\nendobj\n`);

  pages.forEach((page, i) => {
    const id = pageId(i);
    const draw = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    open(id);
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>\nendobj\n`);
    open(id + 1);
    push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream\nendobj\n`);
    open(id + 2);
    push(`<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`);
    push(page.jpeg);
    push('\nendstream\nendobj\n');
  });

  const count = first + pages.length * 3;
  const xref = size;
  // Cada linha da tabela tem exatamente 20 bytes; o leitor conta com isso para achar um objeto sem ler o arquivo todo
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
