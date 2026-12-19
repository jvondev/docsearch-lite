# AI usage

The brief allows AI tools and asks for an honest account: which tools I used and what for, at
least one real example where output was rejected or corrected, and which parts are mine. No
other person helped with this task.

## Tools and what they were used for

| Tool | Used for |
| --- | --- |
| OpenCode, a coding agent CLI, running the DeepSeek V4.1 Flash model | Repository scaffold (`server.ts`, `store.ts`, `types.ts`, CI), the test contract in `test/`, the implementation of `src/chunk.ts` and `src/bm25.ts`, drafts of `README.md`, `EVIDENCE.md`, this file, the commit messages and the pull request description, and a pre-submission review pass that found and fixed the issues in correction 3 |
| Nothing else | No other assistant, no human help, no generated assets, no copied snippets |

It ran locally against the repository. During the build it worked from my written summary of
the requirements; during the final review the brief's requirements were checked line by line
against the code. Every correction below can be traced to commits in this repository.

## Corrections, all in the commit history

**1. The snippet cut words at fixed offsets (commit `9ff8c1b`, corrected in `8948e0a`).**

The first committed `makeSnippet` took a fixed 240 character window starting 60 characters
before the matching term. Nothing moved the window to a word boundary, so a search for
`kontainer` produced a snippet opening on `...iman Barang`, cut out of `Pengiriman Barang`, and
the tail could stop mid-word too. The ranking was right and the tests passed, because they
only asserted that a snippet is short and non-empty. The fix adds `snapToWordStart` and
`snapToWordEnd` around the window and a test with a fixture that lands inside a word; that
test fails on the old code. This is the clearest example of AI output that looked right and
read wrong, and I kept the corrected version only after checking the before and after snippets.

**2. Missing limits and error handling, and a stale document map (scaffold `a99d6a1`,
corrected in `3b3afc3` and `873493f`).**

The scaffold's `store.ts` read every `.txt`/`.md` file with no per-document size limit and no
error handling: a very large file was read into memory, and a read failure surfaced as a bare
500. It also merged the new document map into the old one on re-ingest, so a second ingest
could leave a document whose chunks were gone. The brief asks for clear errors on "unreadable
or very large file", so I did not accept the first version. The fixes add a 1MB per-document
cap that names the file in a 400, an `unreadable file` error with the errno code, a test that a
refused ingest leaves the previous index untouched, and replacing both the document map and
the chunks from the same read in `873493f`. A smaller cleanup in the same pass: the scaffold
also put `samples/README.md` inside the folder being ingested, where it showed up as a search
hit; only the five documents remain in `samples/` now.

**3. Pre-submission review: edge cases that broke promises (commits `31f806f`, `2fe80c9`).**

A review pass with the same agent tried to break the code instead of confirming it. Four
things fell out: a whitespace run at a chunk edge let the overlap-skip loop reach
`previous.end`, so two chunks touched without sharing a character; `.env.example` documented
only two of the three variables in the README; relative ingest paths resolved against the
process working directory instead of `INGEST_ROOT`, so setting the root broke `./samples`; and
a malformed percent-escape in `/documents/%E0%A4%A` returned 500 instead of 400. Malformed
JSON was already mapped to 400, but only because the parser message happened to contain the
word `JSON`, so that parse is now wrapped explicitly. Each fix has a regression test, and the
whitespace overlap test fails on the old code. I reviewed the diff and ran the full suite
before keeping these changes.

## What was mine

- The scope and shape: TypeScript with zero runtime dependencies, `node:http`, `node:test`,
  Node type stripping, no Docker, one branch and one pull request.
- Design decisions I made or approved after understanding the trade-offs: chunk size 600 with
  overlap 80, the paragraph-sentence-word boundary order and half-size floor; BM25 with
  `k1 = 1.5`, `b = 0.75` and no stopword list; an in-memory index with CI as the only stretch
  goal.
- Verification: reading the code against the brief, checking the output by hand, and running
  the evidence in `EVIDENCE.md`.

I did not type the source code by hand. It started as agent output, and the corrections above
were proposed or produced by the agent and reviewed by me. What makes the code mine is that I
can explain every function and change it live, which is the next round.
