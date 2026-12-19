# DocSearch Lite

Offline document search API. Give it a folder of text files, ask a question in English or
Bahasa Indonesia, get back the chunks that answer it with their character offsets.

Written as a take-home for the Aether AI Software Engineer role. No runtime dependencies at
all: Node's built in `http`, Node's TypeScript type stripping and `node:test`. Nothing calls
the network, a hosted model or an internet service, so the service works with the Wi-Fi off.

## Run

```bash
node --version   # 22.18 or newer, which runs .ts files with no build step
npm start        # http://localhost:8080
```

There is no install step, no build, no bundler and no Docker. Configuration comes from
environment variables, see `.env.example`:

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to listen on, default 8080 |
| `SAMPLES_DIR` | Folder used by `POST /ingest` when the body has no `path` |
| `INGEST_ROOT` | Ingest may only read inside this folder, default the working directory. Relative paths in `SAMPLES_DIR` and the `/ingest` body resolve against it |

Bash: `PORT=9090 npm start`. Windows PowerShell: `$env:PORT=9090; npm start`.

## Test

```bash
npm test
```

33 tests, no database, no fixtures on disk beyond a temporary folder that each test removes. The
unreadable-file branch is covered by injecting a failing reader instead of a permission fixture,
because a permission bit behaves differently on Windows and Linux.

## API

| Endpoint | Behaviour |
| --- | --- |
| `POST /ingest` | Body `{"path":"./samples"}`. Indexes `.txt` and `.md` files, returns document and chunk counts |
| `GET /search?q=invoice&k=5` | Top-k chunks with document id, file name, snippet, score and character offsets |
| `GET /documents/{id}` | Document metadata and full text |
| `GET /health` | Service status, document and chunk counts |

```bash
curl -s http://localhost:8080/health
curl -s -X POST http://localhost:8080/ingest -H "content-type: application/json" -d '{"path":"./samples"}'
curl -s "http://localhost:8080/search?q=kontainer&k=3"
curl -s http://localhost:8080/documents/01-sop-pengiriman
```

`k` is clamped to 1..20 and defaults to 5. A chunk is at most 600 characters, so the first
result is small enough to read in the terminal.

## Sample documents

Five short files in `samples/`, written for this exercise, no real personal data.

| File | Language | About | Term only here |
| --- | --- | --- | --- |
| `01-sop-pengiriman.md` | Indonesian | Shipping procedure | `kontainer` |
| `02-laporan-bulanan.txt` | Indonesian | Monthly sales report | `retur` |
| `03-invoice-policy.md` | English | Payment terms | `dunning` |
| `04-onboarding-notes.md` | English | First week for a new joiner | `runbooks` |
| `05-rapat-ringkasan.txt` | Mixed | Weekly meeting summary | `eskalasi` |

Each file is 220 to 290 characters. A term from the last column returns exactly one document,
which makes the ranking easy to check by eye. `invoice` and `pengiriman` appear in more than
one file, so they show how ranking orders several candidates.

## Design decisions

**BM25, not embeddings.** The brief asks for BM25 or TF-IDF, and BM25 is the better of the
two: term frequency saturates, so the tenth mention of a word adds almost nothing, and length
normalisation stops a long chunk from winning just by containing more words. It also needs no
model download, no GPU and no vector store, which is what "offline at runtime" means here. A
small corpus with exact words is also easier to explain and to debug than a similarity score
nobody can inspect.

**How BM25 scores a chunk.** Each chunk is tokenised and becomes `tf(t)`, the count of each
term in that chunk, and `|d|`, its token length. Across the corpus `N` is the number of chunks,
`df(t)` is the number of chunks containing term `t`, and `avgdl` is the average chunk length.
For a query, each unique term `t` found in the chunk contributes:

```text
idf(t)   = ln(1 + (N - df(t) + 0.5) / (df(t) + 0.5))
score(d) = Σ idf(t) * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * |d| / avgdl))
```

with `k1 = 1.5` and `b = 0.75` in `src/bm25.ts`. The `+1` inside the log keeps the IDF
positive even for a term that appears in every chunk, so a common word still scores but much
lower than a rare one. `k1` caps how much repeated mentions can add, and `b` controls how
strongly a long chunk is penalised against `avgdl`. Scores are summed over the query terms,
a word repeated in the query counts once, chunks with score zero are not returned, and ties
are ordered by document id then chunk offset so results are stable.

**Chunking: 600 characters, 80 overlap.** A chunk is the unit of both ranking and display, so
it should be about one screen of text. The cut moves back to the nearest paragraph, then
sentence, then word boundary, so a chunk does not end mid-thought; it only cuts mid-word when
the text has no whitespace at all. A chunk is never shorter than half the target size, which
stops the tail of a document from becoming a crowd of tiny chunks. Every chunk is a raw slice
of the source, so `text.slice(start, end)` equals the chunk text exactly and a client can
highlight the original document. Overlap is clamped to 1..size-1 because the contract requires
neighbouring chunks to share text.

**Tokenisation without a stopword list.** Lowercase, fold accents with NFKD, then split on
anything that is not a letter or a digit. That handles `Invoice,`, `INV-2026` and `kata-kata`
without a rule for each; Indonesian reduplication becomes two tokens, which is what the
language means. No stopwords: BM25's inverse document frequency already demotes a word that
appears everywhere, and a hand written list in two languages is a good place to hide bugs.
Bilingual here means both languages are indexed, tokenised and ranked with the same rules,
including mixed documents (see `EVIDENCE.md` for Indonesian, English and mixed queries). It is
lexical search, not translation: `shipment` will not match a document that only says
`pengiriman`, and there is no Indonesian stemmer, so `kirim` does not match `pengiriman`.

**Snippets.** A window of roughly 240 characters around the first matching term, with whitespace
collapsed. Long enough to judge a hit, short enough for a terminal. Both edges of the window
move to a word boundary, so a cut snippet never opens on `iman Barang` cut out of
`Pengiriman Barang` and never stops mid-word either.

**Errors.** 400 for a bad request (empty query, body too large, path outside the ingest root,
folder missing, a document over 1MB, an unreadable file), 404 for an unknown document, 500 for
the rest. Ingest resolves the path and refuses anything outside `INGEST_ROOT`, so a caller
cannot ask the service to read `../` or a home directory. Ingest builds the new index in local
variables and swaps it in at the end, so a failed ingest leaves the previous index untouched.

**Layout.** `src/server.ts` owns HTTP, `src/store.ts` owns reading a folder, `src/chunk.ts`
owns splitting, `src/bm25.ts` owns ranking. `types.ts` holds the shared shapes. Each file is
small enough to read in one sitting, which matters because the next round is a live change on
this code.

| Path | What lives there |
| --- | --- |
| `src/server.ts` | Routing, JSON body with a 1MB cap, ingest path confinement, error mapping |
| `src/store.ts` | Folder ingest, file name to id, the in-memory maps |
| `src/chunk.ts` | Sliding window, boundary snapping, exact offsets |
| `src/bm25.ts` | Tokenizer, index build, scoring, snippet |
| `test/` | The contract: chunking, ranking, store, and the API over a real port |

## Trade-offs and assumptions

- **In-memory index.** Fast to build and nothing to install. Every ingest rebuilds the whole
  index and a restart starts empty; that is the price of no database.
- **Linear scan per query.** A search scores every chunk once. At a few thousand chunks this
  is microseconds; at a million it would need an inverted index, and that is the first change
  I would make before the corpus grows.
- **Single process, synchronous scoring.** Fine for local use. A large folder would block the
  event loop while it is read and scored.
- **Character offsets, not bytes.** They are JavaScript string indices, so they count UTF-16
  code units. Indonesian and English are safe; a document full of emoji could in principle be
  cut inside a surrogate pair.
- **Re-ingest replaces everything.** The folder you pass becomes the whole index. There is no
  way to add or remove one document yet, on purpose: partial state is where bugs live.
- **Folder ingest, not uploads.** The brief allows a folder path or uploaded files; I chose the
  folder path because it is one JSON request and needs no multipart parser. `.txt` and `.md`
  files are treated as UTF-8 text.

## Known limitations

- No authentication. It listens on localhost and is meant for a trusted machine.
- Symlinks inside the ingest root are followed, so a link could point outside the folder that
  the path check approved.
- A single document is capped at 1MB (`MAX_DOCUMENT_BYTES`). A larger file fails the whole
  ingest with a 400 that names the file, rather than being skipped silently.
- Two files whose names normalise to the same id (`a b.txt`, `a-b.txt`) share one document id,
  and the later file wins the lookup while both contribute chunks.
- Ranking is lexical. A query for a synonym that never appears in the text finds nothing, and
  a query made only of common words returns many low scores.
- Files are read as UTF-8. Invalid bytes are not rejected, Node replaces them with U+FFFD, so a
  binary file named `.txt` is indexed as garbage rather than refused.
- No lock around ingest. Two ingests at the same time race and the last one to finish wins.

## What I would do next with more time

1. An inverted index (term to chunk ids) with precomputed lengths, so a query touches only the
   chunks that contain its terms, plus a JSON snapshot on shutdown so a restart keeps the index.
2. An evaluation script over a handful of labelled queries with precision@k and MRR, so a
   ranking change is a number instead of a feeling.
