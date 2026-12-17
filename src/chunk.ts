import type { Chunk, ChunkOptions } from './types.ts';

export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = { size: 600, overlap: 80 };

/**
 * TODO: your turn.
 *
 * Split one document into overlapping chunks. Contract, enforced by test/chunk.test.ts:
 *
 * 1. The first chunk starts at 0 and the last one ends at text.length.
 * 2. No chunk is longer than options.size characters.
 * 3. Neighbouring chunks overlap by about options.overlap characters.
 * 4. `text.slice(chunk.start, chunk.end)` equals `chunk.text` exactly, so quote the
 *    source text and never rewrite it.
 * 5. Prefer breaking on a paragraph or a sentence or a word boundary near the target
 *    size, and say why in the README. A document shorter than options.size is one chunk.
 *
 * Both English and Bahasa Indonesia must work. Nothing in this file may call the network.
 */
export function chunkText(
  docId: string,
  fileName: string,
  text: string,
  options: ChunkOptions = DEFAULT_CHUNK_OPTIONS
): Chunk[] {
  throw new Error('TODO: implement chunkText in src/chunk.ts (see test/chunk.test.ts)');
}
