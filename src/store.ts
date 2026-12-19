import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { chunkText, DEFAULT_CHUNK_OPTIONS } from './chunk.ts';
import type { Chunk, IngestResult, SourceDocument } from './types.ts';

const TEXT_EXTENSIONS = new Set(['.txt', '.md']);

/**
 * One document, not the whole folder. Above this the service refuses the ingest and says
 * which file is too big, instead of filling memory with a file nobody meant to index.
 */
export const MAX_DOCUMENT_BYTES = 1024 * 1024;

/** Stable id from a file name: "SOP Pengiriman.md" becomes "sop-pengiriman". */
export function documentId(fileName: string): string {
  return basename(fileName, extname(fileName))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface DocumentStoreOptions {
  /**
   * How a file becomes text. Injectable so the unreadable-file branch can be tested with a
   * reader that throws, instead of a permission fixture that behaves differently on Windows
   * and Linux. Defaults to reading the file as UTF-8.
   */
  readText?: (path: string) => Promise<string>;
}

/**
 * In-memory store: documents plus their chunks.
 *
 * Limits worth naming in the README: re-ingesting a folder replaces the index instead of
 * merging it, and the index lives in memory, so a restart starts empty. Both are fine for
 * a take-home and both are honest limitations.
 */
export class DocumentStore {
  readonly documents = new Map<string, SourceDocument>();
  chunks: Chunk[] = [];
  private readonly readText: (path: string) => Promise<string>;

  constructor(options: DocumentStoreOptions = {}) {
    this.readText = options.readText ?? ((path) => readFile(path, 'utf-8'));
  }

  async ingestFolder(folder: string): Promise<IngestResult> {
    const info = await stat(folder).catch(() => null);
    if (!info || !info.isDirectory()) {
      throw new Error(`not a directory: ${folder}`);
    }

    const entries = (await readdir(folder)).sort();
    const indexed: Chunk[] = [];
    const documents = new Map<string, SourceDocument>();

    for (const entry of entries) {
      if (!TEXT_EXTENSIONS.has(extname(entry).toLowerCase())) continue;

      const fullPath = join(folder, entry);
      const fileInfo = await stat(fullPath);
      if (!fileInfo.isFile()) continue;
      if (fileInfo.size > MAX_DOCUMENT_BYTES) {
        throw new Error(
          `document too large: ${entry} is ${fileInfo.size} bytes, the limit is ${MAX_DOCUMENT_BYTES}`
        );
      }

      let text: string;
      try {
        text = await this.readText(fullPath);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code ?? 'unknown error';
        throw new Error(`unreadable file: ${entry} (${code})`);
      }

      const id = documentId(entry);
      if (!id) continue;

      const document: SourceDocument = {
        id,
        fileName: entry,
        text,
        size: Buffer.byteLength(text, 'utf-8'),
      };
      documents.set(id, document);
      indexed.push(...chunkText(id, entry, text, DEFAULT_CHUNK_OPTIONS));
    }

    // Re-ingest replaces the previous contents: both the document map and the chunks come
    // from the same folder, so a lookup can never return a document with no chunks.
    this.documents.clear();
    for (const [id, document] of documents) this.documents.set(id, document);
    this.chunks = indexed;

    return { documents: documents.size, chunks: indexed.length };
  }
}
