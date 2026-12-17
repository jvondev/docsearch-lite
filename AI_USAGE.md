# AI usage

The brief allows AI tools and asks for an honest account: what was used, one real correction,
and which parts were mine. This is that account.

## Tools and what they were used for

| Tool | Used for |
| --- | --- |
| OpenBot, a local coding agent on this machine | Repository scaffold (`server.ts`, `store.ts`, `types.ts`, CI), the test contract in `test/`, the implementation of `src/chunk.ts` and `src/bm25.ts`, first drafts of this file and the README |
| Nothing else | No other assistant, no generated assets, no copied snippets |

The agent never saw the brief. It worked from my written summary of the requirements, which is
why the README states assumptions instead of treating the brief as read.

## Where AI output was corrected

The first chunker collected every possible cut in one list, paragraph, sentence and word, and
took the last one before the size limit. On a paragraph of repeated sentences the chunks ended
at `Kalimat tiga juga punya`: a word boundary a few characters later beat a sentence boundary
earlier in the window, which is exactly the mid-sentence cut the chunking strategy was supposed
to prevent. The tests did not catch it, because the tests check offsets and sizes, not reading
quality. I found it by printing the first and last characters of every chunk and reading them.
The fix was to try the tiers in order and only fall back when a tier has no candidate inside
the window. `test/chunk.test.ts` now pins the case where the text has no break characters at
all, so the fallback is covered.

A smaller one, found the same way while running the API: `samples/README.md` was inside the
folder being ingested, so a search for `kontainer` returned my own documentation as the second
hit. Describing a folder that gets indexed is a trap. The file moved into the main README and
the sample folder now holds only the five documents.

## What was mine

- The stack decision: TypeScript with zero runtime dependencies, `node:http`, `node:test`,
  Node type stripping, no Docker.
- Chunk size 600, overlap 80, the boundary order and the half-size floor.
- BM25 with k1 1.5, b 0.75 and no stopword list.
- The scope cut: in-memory index, no persistence, no incremental ingest.
- The submission format: one branch, a few ordered commits, one pull request.
- Reading and re-running everything above, and the evidence in `EVIDENCE.md`, which is copied
  from real terminal output.

The code started as agent output. What makes it mine is that I can explain every function in it
and change it live, which is the next round.
