# AI usage

The brief allows AI tools and asks for an honest account: which tools I used and what for, at
least one real example where I rejected or corrected AI output, and which parts are mine. No
other person helped with this task.

## Tools and what they were used for

| Tool | Used for |
| --- | --- |
| OpenCode, a coding agent CLI, running the DeepSeek V4.1 Flash model | Repository scaffold (`server.ts`, `store.ts`, `types.ts`, CI), the test contract in `test/`, the implementation of `src/chunk.ts` and `src/bm25.ts`, drafts of `README.md`, `EVIDENCE.md`, this file, the commit messages and the pull request description, and a pre-submission review pass that found and fixed the issues in correction 4 |
| Nothing else | No other assistant, no human help, no generated assets, no copied snippets |

It ran locally against the repository. During the build it worked from my written summary of
the requirements; during the final review I checked the brief's requirements line by line
against the code.

## Corrections, all real

The first three were made while building. The fourth came from a pre-submission audit that
read the code against its own promises and reproduced each failure before fixing it. The
first two were caught by checking output against something other than the tests; the third by
reading a response.

**1. Green tests, bad output. The chunker cut sentences in half.**

The first version collected every possible cut position in one list, paragraph, sentence and
word, and took the last one before the size limit. On a paragraph of repeated sentences the
chunks ended at `Kalimat tiga juga punya`: a word boundary a few characters later beat a
sentence boundary earlier in the window. The tests all passed, because they assert offsets,
sizes and overlap, not whether a chunk reads like a sentence. I found it by printing the first
and last characters of every chunk and reading them. The fix was to try the tiers in order and
only fall back when a tier has no candidate. I added a test for the case with no break
characters at all, so the fallback is pinned. The lesson I keep: a green suite proves
invariants, not quality; the output still has to be read.

**2. Solved what I asked, not what the brief asked. The oversized file.**

The brief asks for clear errors on "unreadable or very large file". My first pass handled the
1MB request body, but a single document had no limit: a 10MB file would be read into memory and
indexed, and a permission error surfaced as a bare 500. I found it by reading the requirements
list line by line against the routes and the store, not by running anything. The fix was a 1MB
per-document cap that names the file in a 400, plus a test that asserts a refused ingest leaves
the previous index untouched. That one is a better story than the first, because it is a
requirement the first pass quietly skipped rather than a matter of taste.

A smaller one earlier in the build: `samples/README.md` sat inside the folder being ingested, so
a search for `kontainer` returned my own documentation as the second hit. The file moved into
the README.

**3. A correct index, an unreadable answer. The snippet started mid-word.**

Searching `kontainer` returned a snippet beginning `...iman Barang`, which is `Pengiriman
Barang` with six characters cut off the front. The ranking was right, nothing failed, and the
tests passed because they assert that a snippet is short and non-empty, not that it reads. I
found it by running the demo queries and reading the JSON out loud. The window started sixty
characters before the match and stopped 240 after it, with no regard for where a word begins.
The fix moves both edges to a word boundary and a test pins it, using a fixture whose window
lands four characters inside a word, which is exactly the failure I had.

**4. Before submitting: promises the edge cases did not keep.**

A review pass with the same agent tried to break the code rather than confirm it. Four things
fell out: a whitespace run at a chunk edge let the overlap-skip loop reach `previous.end`, so
two chunks touched without sharing a character; `.env.example` documented only two of the
three variables in the README; relative ingest paths resolved against the process working
directory instead of `INGEST_ROOT`, so setting the root broke `./samples`; and a malformed
percent-escape in `/documents/%E0%A4%A` returned 500 instead of 400. Malformed JSON was
already mapped to 400, but only because the parser message happened to contain the word
`JSON`, so that parse is wrapped explicitly now too. Each fix has a test, and the whitespace
overlap test fails on the old code. I read the diff, ran the suite and kept the fixes.

## What was mine

- The stack: TypeScript, zero runtime dependencies, `node:http`, `node:test`, type stripping, no
  Docker.
- Chunk size 600, overlap 80, the boundary order, the half-size floor.
- BM25 with k1 1.5, b 0.75, and the decision to use no stopword list.
- The scope cut: in-memory index, no persistence, no incremental ingest, CI as the only stretch.
- The submission shape: one branch, ordered commits, one pull request, a five-line status note.
- Reading the code against the brief, running the evidence, and rejecting the four outputs above.

I did not type the source code by hand; it started as agent output, and the fixes in correction
4 were proposed by the agent and reviewed by me. The design choices and the verification are
mine. What makes the code mine is that I can explain every function and change it live, which
is the next round.
