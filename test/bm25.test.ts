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

test('tokenize handles Indonesian reduplication and mixed case punctuation', () => {
  assert.deepEqual(tokenize('Kata-kata, INV-2026!'), ['kata', 'kata', 'inv', '2026']);
});

test('ranks Indonesian, English and mixed-language queries against the right chunks', () => {
  const bilingual = new Bm25Index([
    makeChunk('b1', 'sop-id', 'Setiap pesanan diperiksa sebelum masuk kontainer.'),
    makeChunk('b2', 'policy-en', 'A late payment receives a final dunning notice.'),
    makeChunk(
      'b3',
      'rapat-mixed',
      'Eskalasi dikirim jika vendor belum membalas. Next step: review the draft spec on Monday.'
    ),
  ]);

  assert.equal(bilingual.search('KONTAINER!', 3)[0].docId, 'sop-id', 'Indonesian query');
  assert.equal(bilingual.search('dunning', 3)[0].docId, 'policy-en', 'English query');
  assert.equal(bilingual.search('eskalasi', 3)[0].docId, 'rapat-mixed', 'mixed doc via Indonesian');
  assert.equal(bilingual.search('monday', 3)[0].docId, 'rapat-mixed', 'mixed doc via English');

  const mixed = bilingual.search('eskalasi monday', 3);
  assert.equal(mixed.length, 1, 'only the mixed chunk carries both terms');
  assert.ok(mixed[0].score > bilingual.search('eskalasi', 3)[0].score, 'both terms must raise the score');
});

test('a truncated snippet starts and ends on a whole word', () => {
  // The term sits 96 characters in, so the window opens 60 before it, four characters inside a
  // word: the old code returned the fragment "ran" and cut the tail mid-word as well. A
  // permission-free way to pin the bug that showed up as "iman Barang" in the sample folder.
  const padding = 'laporan '.repeat(12);
  const text = `${padding}kontainer ${'penjualan '.repeat(30)}`;
  const local = new Bm25Index([makeChunk('c9', 'doc-z', text)]);
  const hit = local.search('kontainer', 1)[0];

  assert.ok(hit, 'kontainer must be found');
  assert.ok(hit.snippet.includes('kontainer'), 'the term must stay inside the window');
  assert.ok(hit.snippet.startsWith('...'), 'a cut at the front must be marked');

  const vocabulary = new Set(tokenize(text));
  const words = tokenize(hit.snippet);

  assert.ok(vocabulary.has(words[0]), `snippet starts mid-word: "${hit.snippet.slice(0, 20)}"`);
  assert.ok(
    vocabulary.has(words[words.length - 1]),
    `snippet ends mid-word: "${hit.snippet.slice(-20)}"`
  );
});
