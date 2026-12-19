import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Bm25Index } from './bm25.ts';
import { DocumentStore } from './store.ts';

const MAX_BODY_BYTES = 1024 * 1024;
const DEFAULT_K = 5;
const MAX_K = 20;

/**
 * Ingest is only allowed inside this folder, so a caller cannot ask the service to read
 * /etc or a home directory. Defaults to the working directory; set INGEST_ROOT to widen
 * or narrow it.
 */
const INGEST_ROOT = resolve(process.env.INGEST_ROOT ?? process.cwd());

function isInsideRoot(root: string, target: string): boolean {
  const compare = (value: string) => (process.platform === 'win32' ? value.toLowerCase() : value);
  const base = compare(root);
  const candidate = compare(target);
  return candidate === base || candidate.startsWith(base + sep);
}

function resolveIngestPath(folder: string): string {
  // Relative paths are resolved against INGEST_ROOT, not the process working directory,
  // so setting INGEST_ROOT to another folder keeps SAMPLES_DIR=./samples meaningful.
  const resolved = resolve(INGEST_ROOT, folder);
  if (!isInsideRoot(INGEST_ROOT, resolved)) {
    throw new Error(`path must be inside the ingest root: ${INGEST_ROOT}`);
  }
  return resolved;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const parts: Buffer[] = [];
  let total = 0;

  for await (const part of req) {
    const buffer = part as Buffer;
    total += buffer.length;
    if (total > MAX_BODY_BYTES) throw new Error('request body too large');
    parts.push(buffer);
  }

  if (total === 0) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(parts).toString('utf-8'));
  } catch {
    throw new Error('invalid JSON body');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('request body must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

function parseK(raw: string | null): number {
  if (raw === null) return DEFAULT_K;
  const value = Number(raw);
  if (!Number.isFinite(value)) return DEFAULT_K;
  return Math.min(Math.max(Math.trunc(value), 1), MAX_K);
}

export function createAppServer(store = new DocumentStore()) {
  let index: Bm25Index | null = null;

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname;

      if (req.method === 'GET' && path === '/health') {
        sendJson(res, 200, {
          status: 'ok',
          documents: store.documents.size,
          chunks: store.chunks.length,
        });
        return;
      }

      if (req.method === 'POST' && path === '/ingest') {
        const body = await readJsonBody(req);
        const requested = typeof body.path === 'string' && body.path.trim() ? body.path : process.env.SAMPLES_DIR;

        if (!requested) {
          sendJson(res, 400, { error: 'path is required' });
          return;
        }

        const result = await store.ingestFolder(resolveIngestPath(requested));
        index = new Bm25Index(store.chunks);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && path === '/search') {
        const query = (url.searchParams.get('q') ?? '').trim();
        if (!query) {
          sendJson(res, 400, { error: 'q must not be empty' });
          return;
        }

        if (!index) index = new Bm25Index(store.chunks);
        const k = parseK(url.searchParams.get('k'));
        sendJson(res, 200, { query, k, results: index.search(query, k) });
        return;
      }

      if (req.method === 'GET' && path.startsWith('/documents/')) {
        let id: string;
        try {
          id = decodeURIComponent(path.slice('/documents/'.length));
        } catch {
          sendJson(res, 400, { error: 'invalid document id encoding' });
          return;
        }
        const document = store.documents.get(id);
        if (!document) {
          sendJson(res, 404, { error: 'document not found', id });
          return;
        }
        sendJson(res, 200, {
          id: document.id,
          fileName: document.fileName,
          size: document.size,
          text: document.text,
        });
        return;
      }

      sendJson(res, 404, { error: 'not found', path });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unexpected error';
      const status = /not a directory|ENOENT|body|JSON|ingest root|too large|unreadable/i.test(message) ? 400 : 500;
      sendJson(res, status, { error: message });
    }
  });
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  const port = Number(process.env.PORT ?? 8080);
  createAppServer().listen(port, () => {
    console.log(`DocSearch Lite listening on http://localhost:${port}`);
  });
}
