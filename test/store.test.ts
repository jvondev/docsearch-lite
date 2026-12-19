import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DocumentStore, MAX_DOCUMENT_BYTES, documentId } from '../src/store.ts';

async function tempFolder(): Promise<string> {
  return mkdtemp(join(process.cwd(), 'test', 'tmp-'));
}

test('documentId turns a file name into a stable id', () => {
  assert.equal(documentId('SOP Pengiriman.md'), 'sop-pengiriman');
  assert.equal(documentId('invoice policy.txt'), 'invoice-policy');
});

test('re-ingesting a folder replaces the previous documents', async () => {
  const first = await tempFolder();
  const second = await tempFolder();

  try {
    await writeFile(join(first, 'alpha.txt'), 'Invoice is due on Friday.');
    await writeFile(join(second, 'beta.txt'), 'Laporan bulanan penjualan.');

    const store = new DocumentStore();

    assert.deepEqual(await store.ingestFolder(first), { documents: 1, chunks: 1 });
    assert.deepEqual([...store.documents.keys()], ['alpha']);

    assert.deepEqual(await store.ingestFolder(second), { documents: 1, chunks: 1 });
    assert.deepEqual([...store.documents.keys()], ['beta'], 'the old folder must not leak into the new index');
    assert.equal(store.documents.has('alpha'), false);
  } finally {
    await rm(first, { recursive: true, force: true });
    await rm(second, { recursive: true, force: true });
  }
});

test('ingest refuses a path that is not a folder', async () => {
  const store = new DocumentStore();

  await assert.rejects(() => store.ingestFolder(join(process.cwd(), 'tests-do-not-exist')));
});

test('a document over the size limit is refused by name', async () => {
  const folder = await tempFolder();

  try {
    await writeFile(join(folder, 'huge.txt'), 'a'.repeat(MAX_DOCUMENT_BYTES + 1));

    const store = new DocumentStore();
    await assert.rejects(() => store.ingestFolder(folder), /document too large: huge\.txt/);
    assert.equal(store.chunks.length, 0, 'a refused ingest must not touch the index');
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test('an unreadable file is refused by name and leaves the index alone', async () => {
  const folder = await tempFolder();

  try {
    await writeFile(join(folder, 'locked.txt'), 'Invoice is due on Friday.');
    await writeFile(join(folder, 'fine.txt'), 'Laporan bulanan penjualan.');

    // A permission bit would behave differently on Windows and Linux, so the reader itself
    // fails here: the same error the filesystem would raise, raised on purpose.
    const store = new DocumentStore({
      readText: async (path) => {
        if (path.endsWith('locked.txt')) {
          throw Object.assign(new Error('access denied'), { code: 'EACCES' });
        }
        return readFile(path, 'utf-8');
      },
    });

    await assert.rejects(() => store.ingestFolder(folder), /unreadable file: locked\.txt \(EACCES\)/);
    assert.equal(store.documents.size, 0, 'a refused ingest must not touch the index');
    assert.equal(store.chunks.length, 0);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
