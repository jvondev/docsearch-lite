import type { Chunk, ChunkOptions } from './types.ts';

export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = { size: 600, overlap: 80 };

/**
 * Split one document into overlapping chunks.
 *
 * The chunk is always a slice of the source text, never rewritten, so
 * `text.slice(chunk.start, chunk.end) === chunk.text` holds for every chunk.
 *
 * The cut is moved back to the nearest paragraph, then sentence, then word boundary so a
 * chunk does not start or end mid-thought. The chunk still stays under `size`, and a chunk
 * is never shorter than half the target size, which keeps the tail of a document from
 * turning into a crowd of tiny chunks.
 *
 * Offsets are JavaScript string indices, so they count UTF-16 code units, not bytes.
 */

const SIZE_FLOOR = 2;
const PARAGRAPH_BREAK = '\n\n';

/** Sentence enders and single line breaks, both are decent places to stop. */
const SENTENCE_OR_LINE = /[.!?…](?=\s|$)|\n/g;

/**
 * Cut inside a window at the last paragraph, sentence or word boundary that is still at
 * or after `minimum` characters. The tiers are tried in that order, so a sentence boundary
 * wins over a word boundary that happens to sit a little later.
 *
 * Each tier only needs its last candidate: candidates grow to the right, so if the last one
 * is before `minimum`, every earlier one is too.
 *
 * Falls back to the full window when the text has no whitespace at all, which is the only
 * case where a chunk is cut mid-word.
 */
function breakOffset(window: string, minimum: number): number {
  const paragraph = window.lastIndexOf(PARAGRAPH_BREAK);
  if (paragraph !== -1) {
    const end = paragraph + PARAGRAPH_BREAK.length;
    if (end >= minimum) return end;
  }

  let sentence = -1;
  SENTENCE_OR_LINE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = SENTENCE_OR_LINE.exec(window)) !== null) {
    const end = match.index + match[0].length;
    if (end >= minimum) sentence = end;
  }
  if (sentence !== -1) return sentence;

  // A word break is the whitespace position itself, so the space stays out of the chunk.
  for (let i = window.length - 1; i >= 0; i -= 1) {
    if (/\s/.test(window[i])) {
      if (i >= minimum) return i;
      break;
    }
  }

  return window.length;
}

export function chunkText(
  docId: string,
  fileName: string,
  text: string,
  options: ChunkOptions = DEFAULT_CHUNK_OPTIONS
): Chunk[] {
  const size = Math.max(SIZE_FLOOR, Math.trunc(Number.isFinite(options.size) ? options.size : DEFAULT_CHUNK_OPTIONS.size));
  // The contract requires neighbouring chunks to share text, so overlap is clamped to
  // 1..size-1. Overlap 0 still shares one character; it is the cheapest honest way to keep
  // the "no gaps" guarantee without producing a one character chunk.
  const overlap = Math.min(Math.max(Math.trunc(options.overlap) || 0, 1), size - 1);
  // A chunk must be longer than the overlap, otherwise the next chunk would not advance.
  const minimum = Math.max(overlap + 1, Math.ceil(size / 2));

  const chunks: Chunk[] = [];
  let start = 0;

  while (start < text.length) {
    // An overlap that lands on whitespace would make the chunk start with a space. Skip it,
    // but never past the previous chunk's end, so the overlap guarantee still holds.
    const previous = chunks[chunks.length - 1];
    if (previous) {
      while (start < previous.end && /\s/.test(text[start])) start += 1;
      // Skipping whitespace must not remove the overlap: keep one shared character.
      if (start >= previous.end) start = previous.end - 1;
    }

    let end: number;

    if (text.length - start <= size) {
      end = text.length;
    } else {
      end = start + breakOffset(text.slice(start, start + size), minimum);
    }

    chunks.push({
      id: `${docId}:${start}`,
      docId,
      fileName,
      text: text.slice(start, end),
      start,
      end,
    });

    if (end >= text.length) break;
    start = end - overlap;
  }

  return chunks;
}
