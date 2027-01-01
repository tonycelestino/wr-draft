// Rede e arquivos compartilhados pelos scripts de sync.
import { access } from 'node:fs/promises';

export const UA = 'Mozilla/5.0 (compatible; wr-draft-sync/1.0)';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchRetry(url, { tries = 4, binary = false } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
    } catch (e) {
      lastErr = e;
      await sleep(1000 * 2 ** i);
    }
  }
  throw new Error(`${url}: ${lastErr.message}`);
}
export const fetchJson = async (url) => JSON.parse(await fetchRetry(url));

export async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (queue.length) await fn(queue.shift());
    }),
  );
}

export const exists = (p) => access(p).then(() => true, () => false);
