import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from '../src/chunk.ts';

const options = { size: 300, overlap: 50 };

test('covers the document from the first character to the last', () => {
  const text = 'Kalimat pendek tentang pengiriman. '.repeat(60);
  const chunks = chunkText('doc-1', 'doc-1.txt', text, options);

  assert.ok(chunks.length > 1, 'a long document must produce more than one chunk');
  assert.equal(chunks[0].start, 0);
  assert.equal(chunks[chunks.length - 1].end, text.length);

  for (let i = 1; i < chunks.length; i += 1) {
    assert.ok(
      chunks[i].start < chunks[i - 1].end,
      `chunk ${i} starts at ${chunks[i].start}, previous ended at ${chunks[i - 1].end}: overlap is required`
    );
  }
});

test('no chunk exceeds the size limit and offsets slice back to the text', () => {
  const text = 'Laporan bulanan: penjualan naik dua puluh persen. Invoice terlambat dua minggu. '.repeat(20);
  const chunks = chunkText('doc-2', 'doc-2.txt', text, options);

  for (const chunk of chunks) {
    assert.ok(chunk.text.length <= options.size, `chunk length ${chunk.text.length} exceeds ${options.size}`);
    assert.equal(text.slice(chunk.start, chunk.end), chunk.text, 'offsets must map to the chunk text');
    assert.equal(chunk.docId, 'doc-2');
    assert.equal(chunk.fileName, 'doc-2.txt');
  }
});

test('a short document becomes exactly one chunk', () => {
  const text = 'Halo, selamat pagi. Today we ship the invoice.';
  const chunks = chunkText('doc-3', 'doc-3.txt', text, options);

  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].start, 0);
  assert.equal(chunks[0].end, text.length);
  assert.equal(chunks[0].text, text);
});

test('keeps newlines and mixed languages intact', () => {
  const text = 'Halo, selamat pagi.\n\nToday we ship the invoice. Persetujuan dari manajer sudah ada.';
  const chunks = chunkText('doc-4', 'doc-4.md', text, { size: 1000, overlap: 0 });

  assert.equal(chunks.length, 1);
  assert.equal(text.slice(chunks[0].start, chunks[0].end), text);
});

test('empty text produces no chunks', () => {
  assert.deepEqual(chunkText('doc-5', 'doc-5.txt', '', options), []);
});

test('no character is lost, even when the text has no place to break', () => {
  const text = 'x'.repeat(1000);
  const chunks = chunkText('doc-6', 'doc-6.txt', text, { size: 120, overlap: 20 });

  assert.ok(chunks.length > 1);

  const covered = new Set<number>();
  for (const chunk of chunks) {
    assert.ok(chunk.text.length <= 120, `chunk length ${chunk.text.length} exceeds 120`);
    for (let i = chunk.start; i < chunk.end; i += 1) covered.add(i);
  }
  assert.equal(covered.size, text.length, 'every character must appear in at least one chunk');
});

test('a whitespace run at a chunk edge does not drop the overlap', () => {
  const text = 'word '.repeat(50) + ' '.repeat(200) + 'tail';
  const chunks = chunkText('doc-8', 'doc-8.txt', text, { size: 100, overlap: 20 });

  assert.ok(chunks.length > 1);
  for (let i = 1; i < chunks.length; i += 1) {
    assert.ok(
      chunks[i].start < chunks[i - 1].end,
      `chunk ${i} starts at ${chunks[i].start}, previous ended at ${chunks[i - 1].end}: overlap was lost`
    );
  }
});

test('an overlap of zero still leaves neighbours overlapping', () => {
  const text = 'One sentence here. Another sentence there. A third one follows. '.repeat(12);
  const chunks = chunkText('doc-7', 'doc-7.txt', text, { size: 100, overlap: 0 });

  assert.ok(chunks.length > 1);
  for (let i = 1; i < chunks.length; i += 1) {
    assert.ok(chunks[i].start < chunks[i - 1].end, 'the contract requires shared text');
  }
});
