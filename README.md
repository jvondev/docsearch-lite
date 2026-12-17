# DocSearch Lite

Offline document search API. Small take-home for the Aether AI Software Engineer role,
smaller cousin of the document intelligence software they ship.

No runtime dependencies at all: Node's built in `http`, TypeScript type stripping, and
`node:test`. Nothing here calls the network, a hosted model or an internet service.

## Run

```bash
node --version   # 22.18 or newer, which runs .ts files with no build step
npm start        # http://localhost:8080
```

TypeScript runs through Node's built in type stripping, so there is no build, no bundler and
no runtime dependency to install. Tests use `node:test`, and CI runs the same command.

Configuration comes from environment variables, see `.env.example`:

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to listen on, default 8080 |
| `SAMPLES_DIR` | Folder used by `POST /ingest` when the body has no `path` |
| `INGEST_ROOT` | Ingest may only read inside this folder, default the working directory |

Windows PowerShell: `$env:PORT=8080; npm start`. Bash: `PORT=8080 npm start`.

## Test

```bash
npm test
```

## API

| Endpoint | Behaviour |
| --- | --- |
| `POST /ingest` | Body `{"path": "./samples"}`. Indexes `.txt` and `.md` files, returns document and chunk counts |
| `GET /search?q=invoice&k=5` | Top-k chunks with document id, file name, snippet, score and character offsets |
| `GET /documents/{id}` | Document metadata and full text |
| `GET /health` | Service status, document and chunk counts |

## Design decisions

TODO (you write this): ranking choice and why BM25, chunk size and overlap, tokenisation and
stopwords, snippet rule, error handling, module layout.

## Trade-offs and assumptions

TODO (you write this): for example in-memory index instead of a database, re-ingest replaces
the index, no incremental indexing, single process.

## Known limitations

TODO (you write this): what a careful reviewer would find. List them honestly.

## What I would do next with more time

TODO (you write this): one or two items, not a wish list.
