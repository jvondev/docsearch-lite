import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAppServer } from '../src/server.ts';

interface TestServer {
  dir: string;
  base: string;
  close: () => Promise<void>;
}

async function startServer(): Promise<TestServer> {
  // Inside the working directory, because ingest refuses paths outside INGEST_ROOT.
  const dir = await mkdtemp(join(process.cwd(), 'test', 'tmp-'));
  await writeFile(join(dir, 'alpha.txt'), 'Invoice INV-2026 is due on Friday. Kopi dulu, lalu kode.');
  await writeFile(join(dir, 'beta.md'), 'Laporan bulanan: penjualan naik dua puluh persen.');
  await writeFile(join(dir, 'gamma.txt'), 'BM25 ranking notes. Rare terms matter more than volume.');

  const server = createAppServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    dir,
    base: `http://127.0.0.1:${port}`,
    close: async () => {
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

test('DocSearch Lite API end to end', async (t) => {
  const context = await startServer();
  t.after(async () => context.close());

  await t.test('health starts empty', async () => {
    const response = await fetch(`${context.base}/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.documents, 0);
    assert.equal(body.chunks, 0);
  });

  await t.test('ingest indexes the folder', async () => {
    const response = await fetch(`${context.base}/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: context.dir }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.documents, 3);
    assert.ok(body.chunks >= 3, `expected at least one chunk per document, got ${body.chunks}`);
  });

  await t.test('search finds the right document', async () => {
    const response = await fetch(`${context.base}/search?q=${encodeURIComponent('invoice')}&k=5`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.ok(body.results.length > 0, 'invoice appears in alpha.txt');
    assert.equal(body.results[0].docId, 'alpha');

    const hit = body.results[0];
    assert.ok(hit.fileName);
    assert.ok(typeof hit.score === 'number');
    assert.ok(hit.snippet.length > 0);
    assert.ok(hit.end > hit.start);
  });

  await t.test('search works for English and Indonesian queries', async () => {
    const english = await fetch(`${context.base}/search?q=${encodeURIComponent('INVOICE!')}&k=5`);
    const englishBody = await english.json();
    assert.equal(english.status, 200);
    assert.equal(englishBody.results[0].docId, 'alpha', 'English query with punctuation must find alpha');

    const indonesian = await fetch(
      `${context.base}/search?q=${encodeURIComponent('penjualan naik')}&k=5`
    );
    const indonesianBody = await indonesian.json();
    assert.equal(indonesian.status, 200);
    assert.equal(indonesianBody.results[0].docId, 'beta', 'Indonesian query must find beta');

    const both = await fetch(
      `${context.base}/search?q=${encodeURIComponent('invoice penjualan')}&k=5`
    );
    const bothBody = await both.json();
    const ids = bothBody.results.map((hit: { docId: string }) => hit.docId).sort();
    assert.deepEqual(ids, ['alpha', 'beta'], 'a query mixing both languages must return both documents');
  });

  await t.test('search rejects an empty query', async () => {
    const response = await fetch(`${context.base}/search?q=`);
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.ok(body.error);
  });

  await t.test('document lookup returns text, unknown id returns 404', async () => {
    const found = await fetch(`${context.base}/documents/alpha`);
    const foundBody = await found.json();

    assert.equal(found.status, 200);
    assert.ok(foundBody.text.includes('Invoice'));
    assert.ok(foundBody.size > 0);

    const missing = await fetch(`${context.base}/documents/does-not-exist`);
    assert.equal(missing.status, 404);
  });

  await t.test('ingest rejects a folder that does not exist', async () => {
    const response = await fetch(`${context.base}/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: join(context.dir, 'nope') }),
    });

    assert.equal(response.status, 400);
  });

  await t.test('ingest rejects malformed JSON with 400', async () => {
    const response = await fetch(`${context.base}/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.ok(body.error);
  });

  await t.test('document lookup rejects malformed percent-encoding with 400', async () => {
    const response = await fetch(`${context.base}/documents/%E0%A4%A`);
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.ok(body.error);
  });

  await t.test('ingest refuses a path outside the ingest root', async () => {
    const response = await fetch(`${context.base}/ingest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: '../' }),
    });

    assert.equal(response.status, 400);
  });
});
