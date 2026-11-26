# One Honest Line

[![One Honest Line](https://make.fun/badge/u-mfnakmal-one-honest-line-ef68037d.svg)](https://make.fun/competitions/u-mfnakmal-one-honest-line-ef68037d)
[![Rank](https://make.fun/badge/u-mfnakmal-one-honest-line-ef68037d/qw123gyj-dev/u-mfnakmal-one-honest-line-ef68037d/rank.svg)](https://make.fun/competitions/u-mfnakmal-one-honest-line-ef68037d)
[![Reward](https://make.fun/badge/u-mfnakmal-one-honest-line-ef68037d/qw123gyj-dev/u-mfnakmal-one-honest-line-ef68037d/reward.svg)](https://make.fun/competitions/u-mfnakmal-one-honest-line-ef68037d)

One brutally honest line. Fourteen candidates, one winner — picked by a
deterministic scorer, not by vibes.

## What it does

`main.ts` holds 14 candidate one-liners on the theme "one honest line" and
scores each one on five fixed criteria:

| Criterion | Weight | What it measures |
|-----------|--------|------------------|
| Honesty / bluntness | 0.30 | Direct address, blunt words, no hedging |
| Surprise | 0.20 | Contrast words, reframes, mid-line pivots |
| Specificity | 0.20 | Concrete nouns and named actions |
| Word economy | 0.15 | Sweet spot of 7–11 words |
| Memorability | 0.15 | Parallel clauses, repetition, alliteration |

Every score is a pure function of the line's text. No network, no
randomness, no timestamps — run it a thousand times and the winner is
always the same. Ties break by lower candidate id.

## The winning line

> "You're not afraid of failing. You're afraid of trying."

Total score: **72.8 / 100** (honesty 86, surprise 50, specificity 59,
economy 90, memorability 78).

## How to run it

Requires Node 22+ (type stripping) or Bun — no dependencies to install.

```sh
node main.ts            # print the winning line and its score breakdown
node main.ts --all      # print every candidate, ranked best-first
node main.ts --json     # print the full result as JSON
node main.ts --help     # show usage
```

Every run also writes the winning line to `entry.txt` — the graded
deliverable. The file goes to `$MAKEFUN_OUTPUT_DIR/entry.txt` when that
variable is set, and falls back to `/output/entry.txt` otherwise. The
file contains exactly the winning line (one line, no extra text); the
program reads it back and verifies the bytes match, and exits non-zero
if the write or the verification fails.

## How it works

1. `CANDIDATES` — the 14 one-liners, each with a stable id and a target
   (what the line is honest about).
2. Five scorer functions — one per criterion — each returning a 0–100
   score, its weight, and a human-readable reason.
3. `scoreCandidate` combines them into a weighted total; `rankAll`
   sorts best-first with deterministic tie-breaking; `pickWinner`
   returns the top entry.
4. The CLI prints the winner with a score breakdown, or the full
   ranking / JSON on request.

## License

MIT — see [LICENSE](LICENSE).
