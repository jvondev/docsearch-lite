import test from 'node:test';
import assert from 'node:assert/strict';
import { Bm25Index, tokenize } from '../src/bm25.ts';
import type { Chunk } from '../src/types.ts';

function makeChunk(id: string, docId: string, text: string, start = 0): Chunk {
  return { id, docId, fileName: `${docId}.txt`, text, start, end: start + text.length };
}

const chunks: Chunk[] = [
  makeChunk('c1', 'doc-a', 'Invoice INV-2026 is due on Friday. This is umum for the finance team.'),
  makeChunk('c2', 'doc-b', 'Laporan bulanan: penjualan naik. Invoice terlambat dua minggu, ini umum.'),
  makeChunk('c3', 'doc-c', 'Notes on ranking. BM25 rewards rare terms. This section is umum.'),
];

const index = new Bm25Index(chunks);

test('tokenize lowercases and strips punctuation', () => {
  const tokens = tokenize('Invoice, DUE!');

  assert.ok(tokens.includes('invoice'));
  assert.ok(tokens.every((token) => token === token.toLowerCase()));
  assert.ok(tokens.every((token) => !/[,.!?;:]/.test(token)));
});

test('a chunk holding the query term outranks one that does not', () => {
  const results = index.search('invoice', 5);

  assert.ok(results.length > 0, 'a real term must produce a hit');
  assert.ok(['doc-a', 'doc-b'].includes(results[0].docId), `unexpected top hit: ${results[0].docId}`);
  assert.ok(
    results.every((hit) => hit.docId !== 'doc-c'),
    'a chunk with no matching term must not be returned'
  );
});

test('rare terms score higher than terms present in every chunk', () => {
  const rare = index.search('invoice', 5)[0];
  const common = index.search('umum', 5)[0];

  assert.ok(rare, 'rare term should return a hit');
  assert.ok((common?.score ?? 0) < rare.score, 'IDF must make the rare term stronger');
});

test('matching more query terms raises the score', () => {
  const ranked = index.search('invoice friday', 5);

  assert.equal(ranked[0].docId, 'doc-a', 'the chunk with both terms must win');
});

test('never returns more than k results', () => {
  assert.ok(index.search('umum', 1).length <= 1);
  assert.ok(index.search('umum', 2).length <= 2);
});

test('hits carry the chunk offsets and a usable snippet', () => {
  const hit = index.search('invoice', 5)[0];
  const chunk = chunks.find((candidate) => candidate.docId === hit.docId && candidate.start === hit.start);

  assert.ok(chunk, 'hit offsets must match a chunk in the index');
  assert.equal(hit.start, chunk.start);
  assert.equal(hit.end, chunk.end);
  assert.ok(hit.snippet.length > 0, 'snippet must not be empty');
  assert.ok(hit.snippet.length <= 300, 'snippet must stay short');
  assert.equal(hit.fileName, chunk.fileName);
});
