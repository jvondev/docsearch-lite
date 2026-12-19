import type { Chunk, SearchHit } from './types.ts';

/**
 * BM25 parameters.
 *
 * k1 = 1.5 limits how much a repeated term can keep adding to the score: the second
 * occurrence helps, the tenth almost does not. b = 0.75 controls length normalisation, so a
 * long chunk does not win just because it contains more words. These are the classic defaults
 * and there is no corpus here to justify tuning them.
 */
const K1 = 1.5;
const B = 0.75;

const SNIPPET_LENGTH = 240;
const SNIPPET_LEAD = 60;

/**
 * Turn a string into search tokens.
 *
 * Lowercase, accents folded to their base letter, then split on anything that is not a
 * letter or a digit. That handles "Invoice," and "INV-2026" without a rule for each, and
 * Indonesian reduplication ("kata-kata") becomes two tokens, which is what the language
 * means: the plural is the repetition.
 *
 * No stopword list on purpose. BM25's IDF already pushes down a term that appears in every
 * chunk, and a hand written stopword list in two languages is a good place to hide bugs.
 */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

interface Entry {
  chunk: Chunk;
  /** Number of tokens, which is the length that BM25 normalises by. */
  length: number;
  /** Token to count inside this chunk. */
  terms: Map<string, number>;
}

/**
 * Move a start position back to the beginning of the word it landed in, so a snippet never
 * opens on a fragment like "iman Barang" cut out of "Pengiriman Barang".
 */
function snapToWordStart(text: string, index: number): number {
  if (index <= 0) return 0;
  const space = text.lastIndexOf(' ', index);
  return space === -1 ? 0 : space + 1;
}

/** Move an end position to the end of the word it landed in, so a snippet never stops mid-word. */
function snapToWordEnd(text: string, index: number): number {
  if (index >= text.length) return text.length;
  const space = text.indexOf(' ', index);
  return space === -1 ? text.length : space;
}

/**
 * Short window around the first query term, so a hit can be judged without reading the
 * whole document. Whitespace is collapsed first so newlines do not waste the budget. Both
 * edges of the window move to a word boundary, because a fragment reads like a tokenizer
 * bug even when the index is correct.
 */
function makeSnippet(text: string, terms: string[]): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= SNIPPET_LENGTH) return flat;

  const lower = flat.toLowerCase();
  let first = -1;
  for (const term of terms) {
    const at = lower.indexOf(term);
    if (at !== -1 && (first === -1 || at < first)) first = at;
  }

  if (first === -1) {
    return `${flat.slice(0, snapToWordEnd(flat, SNIPPET_LENGTH - 3)).trimEnd()}...`;
  }

  const from = snapToWordStart(flat, Math.max(0, first - SNIPPET_LEAD));
  const to = snapToWordEnd(flat, Math.min(flat.length, from + SNIPPET_LENGTH));
  const prefix = from > 0 ? '...' : '';
  const suffix = to < flat.length ? '...' : '';
  return `${prefix}${flat.slice(from, to).trim()}${suffix}`;
}

/**
 * In-memory BM25 index over the chunks.
 *
 * The term counts, document frequencies and average length are built once in the
 * constructor, so a query is one linear pass over the chunks and does not touch the source
 * text again.
 */
export class Bm25Index {
  private readonly entries: Entry[] = [];
  private readonly documentFrequency = new Map<string, number>();
  private readonly averageLength: number;

  constructor(chunks: Chunk[]) {
    let totalLength = 0;

    for (const chunk of chunks) {
      const tokens = tokenize(chunk.text);
      const terms = new Map<string, number>();
      for (const token of tokens) terms.set(token, (terms.get(token) ?? 0) + 1);

      for (const term of terms.keys()) {
        this.documentFrequency.set(term, (this.documentFrequency.get(term) ?? 0) + 1);
      }

      totalLength += tokens.length;
      this.entries.push({ chunk, length: tokens.length, terms });
    }

    this.averageLength = chunks.length === 0 ? 0 : totalLength / chunks.length;
  }

  /** BM25 score of one chunk for a set of query terms. Zero means "no term matched". */
  private score(entry: Entry, terms: string[]): number {
    const total = this.entries.length;
    let score = 0;

    for (const term of terms) {
      const frequency = entry.terms.get(term);
      if (!frequency) continue;

      const df = this.documentFrequency.get(term) ?? 0;
      // The +1 keeps IDF positive even for a term that appears in every chunk.
      const idf = Math.log(1 + (total - df + 0.5) / (df + 0.5));

      const lengthRatio = this.averageLength === 0 ? 0 : entry.length / this.averageLength;
      const normalisation = K1 * (1 - B + B * lengthRatio);
      score += idf * ((frequency * (K1 + 1)) / (frequency + normalisation));
    }

    return score;
  }

  search(query: string, k: number): SearchHit[] {
    const limit = Math.trunc(k);
    if (!Number.isFinite(limit) || limit < 1 || this.entries.length === 0) return [];

    // A repeated word in the query must not count twice.
    const terms = [...new Set(tokenize(query))];
    if (terms.length === 0) return [];

    const scored: Array<{ entry: Entry; score: number }> = [];
    for (const entry of this.entries) {
      const score = this.score(entry, terms);
      if (score > 0) scored.push({ entry, score });
    }

    scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.entry.chunk.docId.localeCompare(b.entry.chunk.docId) ||
        a.entry.chunk.start - b.entry.chunk.start
    );

    return scored.slice(0, limit).map(({ entry, score }) => ({
      docId: entry.chunk.docId,
      fileName: entry.chunk.fileName,
      snippet: makeSnippet(entry.chunk.text, terms),
      score: Number(score.toFixed(6)),
      start: entry.chunk.start,
      end: entry.chunk.end,
    }));
  }
}
