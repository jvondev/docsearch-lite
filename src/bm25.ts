import type { Chunk, SearchHit } from './types.ts';

/**
 * TODO: your turn.
 *
 * Turn a string into search tokens. Think about: lower case, punctuation, hyphens in
 * Indonesian reduplication ("kata-kata"), numbers, and whether to strip stopwords.
 * Whatever you choose, write the reason in the README. English and Bahasa Indonesia
 * both have to work.
 */
export function tokenize(text: string): string[] {
  throw new Error('TODO: implement tokenize in src/bm25.ts (see test/bm25.test.ts)');
}

/**
 * TODO: your turn.
 *
 * Build a BM25 index over the chunks and answer queries with the top-k chunks.
 * Contract, enforced by test/bm25.test.ts:
 *
 * 1. A chunk containing a query term outranks a chunk without it.
 * 2. A rare term outranks a term that appears in every chunk (IDF has to matter).
 * 3. Never return more than k results, and do not return zero-score noise.
 * 4. Every hit has docId, fileName, snippet, score, start and end, where start and end
 *    are the chunk offsets so the caller can highlight the source.
 *
 * BM25 is required by the brief: term frequency saturation and document length
 * normalisation are the two ideas that make it better than raw word counting.
 * Keep the parameters (k1, b) named constants and explain them in the README.
 */
export class Bm25Index {
  private readonly chunks: Chunk[];

  constructor(chunks: Chunk[]) {
    this.chunks = chunks;
  }

  search(query: string, k: number): SearchHit[] {
    void query;
    void k;
    throw new Error('TODO: implement Bm25Index.search in src/bm25.ts (see test/bm25.test.ts)');
  }
}
