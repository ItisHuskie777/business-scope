// Downloading with retries. Every source is saved to a file first and parsed
// from disk, so a 200 MB CSV never has to fit in one string.
import { createWriteStream } from 'node:fs';
import { mkdir, rename, stat, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import os from 'node:os';

const USER_AGENT = 'business-scope-data-pipeline';

// PIPELINE_CACHE_DIR keeps downloads between runs (useful while developing).
// Without it files go to a temporary directory and are fetched every time.
const cacheDir = process.env.PIPELINE_CACHE_DIR
  ? path.resolve(process.env.PIPELINE_CACHE_DIR)
  : path.join(os.tmpdir(), `business-scope-${process.pid}`);
const keepCache = Boolean(process.env.PIPELINE_CACHE_DIR);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Build a Socrata (SODA) query URL. */
export function soda(domain, id, params, format = 'csv') {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) q.set(`$${k}`, String(v));
  return `https://${domain}/resource/${id}.${format}?${q}`;
}

/** Download a URL to a local file and return its path. */
export async function download(url, { retries = 5, timeoutMs = 15 * 60_000 } = {}) {
  await mkdir(cacheDir, { recursive: true });
  const file = path.join(cacheDir, createHash('sha1').update(url).digest('hex'));
  if (keepCache) {
    const s = await stat(file).catch(() => null);
    if (s && s.size > 0) return file;
  }
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const tmp = `${file}.part`;
      await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
      await rename(tmp, file);
      return file;
    } catch (err) {
      lastError = err;
      if (attempt < retries) await sleep(2000 * 2 ** (attempt - 1));
    }
  }
  throw new Error(`Download failed after ${retries} attempts: ${url}\n${lastError}`);
}

export async function cleanup() {
  if (!keepCache) await rm(cacheDir, { recursive: true, force: true });
}
