// O que dá para tirar dos prints no próprio aparelho antes de chamar a IA. Qualquer falha aqui só devolve menos coisa.
import { loadAtlas, pixels } from './image';
import { readFaces, readGraph, type Faces, type Graph } from './vision';

export interface Look {
  /** Os campeões reconhecidos pelos retratos; null onde não deu. */
  faces: (string | null)[] | null;
  graph: Graph | null;
  /** Qual dos prints é o gráfico: ele não precisa ir para a IA. */
  graphAt: number | null;
}

const known = (f: Faces | null) => f?.ids.filter(Boolean).length ?? 0;

export async function look(files: Blob[], signal?: AbortSignal): Promise<Look> {
  const atlas = await loadAtlas(signal).catch(() => null);
  let faces: Faces | null = null;
  const out: Look = { faces: null, graph: null, graphAt: null };
  for (const [i, file] of files.entries()) {
    try {
      const img = await pixels(file);
      const graph = out.graph ? null : readGraph(img);
      if (graph) {
        out.graph = graph;
        out.graphAt = i;
        continue;
      }
      if (!atlas || known(faces) === 10) continue;
      const found = readFaces(img, atlas);
      if (known(found) > known(faces)) faces = found;
    } catch {
      // Este print segue só para a leitura por IA
    }
  }
  out.faces = faces?.ids ?? null;
  return out;
}
