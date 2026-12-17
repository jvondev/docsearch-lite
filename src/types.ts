/**
 * Shared types for the service.
 *
 * Offsets in a Chunk are character offsets into the source document text,
 * so `document.text.slice(chunk.start, chunk.end) === chunk.text` must hold.
 */

export interface SourceDocument {
  id: string;
  fileName: string;
  text: string;
  size: number;
}

export interface Chunk {
  id: string;
  docId: string;
  fileName: string;
  text: string;
  start: number;
  end: number;
}

export interface ChunkOptions {
  /** Maximum characters in one chunk. */
  size: number;
  /** Characters of overlap between neighbouring chunks. */
  overlap: number;
}

export interface SearchHit {
  docId: string;
  fileName: string;
  snippet: string;
  score: number;
  start: number;
  end: number;
}

export interface IngestResult {
  documents: number;
  chunks: number;
}
