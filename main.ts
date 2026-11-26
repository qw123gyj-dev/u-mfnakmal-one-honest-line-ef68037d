/**
 * One Honest Line — a deterministic picker.
 *
 * Theme: one brutally honest line. The program holds fourteen candidate
 * one-liners and scores each one on five fixed criteria, then prints the
 * single best winner with a full score breakdown.
 *
 * Deterministic by design:
 *   - No network access.
 *   - No randomness (no Math.random, no Date, no environment input).
 *   - No ties left to chance: ties break by (score desc, id asc).
 *   - Every score is a pure function of the line's text.
 *
 * Run:
 *   node main.ts            print the winning line and its breakdown
 *   node main.ts --all      print every candidate, ranked
 *   node main.ts --json     print the full result as JSON
 *
 * Requires Node >= 22 (type stripping) or bun.
 */

export interface Candidate {
  /** Stable 1-based id; also the tie-break order. */
  id: number;
  /** The one-liner itself. */
  text: string;
  /** What the line is honest about, in one word. */
  target: string;
}

/** One scored criterion: name, 0-100 score, and why it got that score. */
export interface CriterionScore {
  name: string;
  score: number;
  weight: number;
  reason: string;
}

/** A candidate with its full scoring result. */
export interface ScoredCandidate {
  candidate: Candidate;
  criteria: CriterionScore[];
  /** Weighted total, 0-100. */
  total: number;
}

/* ------------------------------------------------------------------ */
/* The fourteen candidates                                            */
/* ------------------------------------------------------------------ */

export const CANDIDATES: Candidate[] = [
  {
    id: 1,
    text: "You're not stuck — you're stalling, and you know it.",
    target: "stalling",
  },
  {
    id: 2,
    text: "Nobody is coming to save you, and that's the good news.",
    target: "rescue",
  },
  {
    id: 3,
    text: "You don't need more time. You need to start.",
    target: "time",
  },
  {
    id: 4,
    text: "The plan isn't the problem. Doing it is.",
    target: "planning",
  },
  {
    id: 5,
    text: "You already know what to do. You're just negotiating with yourself.",
    target: "knowing",
  },
  {
    id: 6,
    text: "Motivation is a rumor; showing up is the job.",
    target: "motivation",
  },
  {
    id: 7,
    text: "Your comfort zone is a cage with good wifi.",
    target: "comfort",
  },
  {
    id: 8,
    text: "Nobody remembers your excuses. They remember whether you finished.",
    target: "excuses",
  },
  {
    id: 9,
    text: "You're not behind — you just haven't started yet.",
    target: "behind",
  },
  {
    id: 10,
    text: "The honest version: you want the result, not the work.",
    target: "wanting",
  },
  {
    id: 11,
    text: "Stop collecting advice. You have enough to begin.",
    target: "advice",
  },
  {
    id: 12,
    text: "One day you'll wish you'd started today. That day is today.",
    target: "regret",
  },
  {
    id: 13,
    text: "You're not afraid of failing. You're afraid of trying.",
    target: "fear",
  },
  {
    id: 14,
    text: "The truth costs nothing. Avoiding it costs everything.",
    target: "truth",
  },
];

/* ------------------------------------------------------------------ */
/* Scoring weights — fixed, public, and part of the program's promise */
/* ------------------------------------------------------------------ */

const WEIGHTS = {
  honesty: 0.3,
  surprise: 0.2,
  specificity: 0.2,
  economy: 0.15,
  memorability: 0.15,
} as const;

/* ------------------------------------------------------------------ */
/* Small deterministic text helpers                                   */
/* ------------------------------------------------------------------ */

/** Split a line into lowercase words, stripping punctuation. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[—–\-.,;:!?'"()]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

/** Count how many words of `text` appear in `list`. */
function countHits(text: string, list: readonly string[]): number {
  const ws = new Set(words(text));
  let n = 0;
  for (const w of list) {
    if (ws.has(w)) n += 1;
  }
  return n;
}

/** Clamp a number into 0..100. */
function clamp100(n: number): number {
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

/** Round to one decimal place. */
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/* ------------------------------------------------------------------ */
/* Criterion 1 — Honesty / bluntness (weight 0.30)                    */
/*                                                                     */
/* A line is honest when it says the uncomfortable thing directly:     */
/* second person, a blunt verb, no softening. We score it from three   */
/* fixed signals: direct address, blunt vocabulary, and the absence    */
/* of hedging words.                                                   */
/* ------------------------------------------------------------------ */

const BLUNT_WORDS = [
  "stalling",
  "nobody",
  "not",
  "never",
  "stop",
  "no",
  "afraid",
  "excuses",
  "cage",
  "rumor",
  "costs",
  "avoiding",
] as const;

const HEDGE_WORDS = [
  "maybe",
  "perhaps",
  "possibly",
  "sort",
  "kind",
  "might",
  "could",
  "probably",
  "almost",
  "just",
  "really",
  "very",
] as const;

function scoreHonesty(c: Candidate): CriterionScore {
  const ws = words(c.text);
  let score = 40; // every candidate starts honest; it must earn the rest.

  // Direct address: "you" / "your" means the line points at the reader.
  const youCount = ws.filter((w) => w === "you" || w === "your").length;
  score += Math.min(youCount * 12, 24);

  // Blunt vocabulary: words that refuse to soften the point.
  const blunt = countHits(c.text, BLUNT_WORDS);
  score += Math.min(blunt * 8, 24);

  // No hedging: each hedge word costs points.
  const hedges = countHits(c.text, HEDGE_WORDS);
  score -= hedges * 10;

  // A period-delivered second sentence ("... Start.") lands like a verdict.
  const sentences = c.text.split(/[.!?]/).filter((s) => s.trim().length > 0);
  if (sentences.length >= 2) score += 6;

  const finalScore = clamp100(score);
  const reason =
    `${youCount} direct address word(s), ${blunt} blunt word(s), ` +
    `${hedges} hedge word(s), ${sentences.length} sentence(s).`;
  return { name: "honesty", score: finalScore, weight: WEIGHTS.honesty, reason };
}

/* ------------------------------------------------------------------ */
/* Criterion 2 — Surprise (weight 0.20)                               */
/*                                                                     */
/* Surprise is a turn: the line sets up one expectation and then       */
/* breaks it. Signals: a contrast word ("but", "not", "yet"), a       */
/* reversal ("that's the good news"), or a metaphor that reframes      */
/* something familiar ("cage with good wifi").                        */
/* ------------------------------------------------------------------ */

const CONTRAST_WORDS = [
  "but",
  "not",
  "yet",
  "instead",
  "rather",
  "that's",
  "isn't",
  "aren't",
] as const;

const REFRAME_WORDS = [
  "cage",
  "rumor",
  "negotiating",
  "collecting",
  "wish",
  "costs",
  "good",
  "news",
] as const;

function scoreSurprise(c: Candidate): CriterionScore {
  let score = 30;

  const contrast = countHits(c.text, CONTRAST_WORDS);
  score += Math.min(contrast * 10, 30);

  const reframe = countHits(c.text, REFRAME_WORDS);
  score += Math.min(reframe * 10, 20);

  // A colon or em-dash mid-line signals a pivot.
  if (c.text.includes(":") || c.text.includes("—")) score += 10;

  // A final clause that contradicts the first half is the strongest turn.
  const halves = c.text.split(/[.!?;—]/).filter((s) => s.trim().length > 0);
  if (halves.length >= 2) {
    const first = halves[0].toLowerCase();
    const last = halves[halves.length - 1].toLowerCase();
    if (first.includes("not") !== last.includes("not")) score += 10;
  }

  const finalScore = clamp100(score);
  const reason =
    `${contrast} contrast word(s), ${reframe} reframe word(s), ` +
    `pivot punctuation: ${c.text.includes(":") || c.text.includes("—") ? "yes" : "no"}.`;
  return { name: "surprise", score: finalScore, weight: WEIGHTS.surprise, reason };
}

/* ------------------------------------------------------------------ */
/* Criterion 3 — Specificity (weight 0.20)                            */
/*                                                                     */
/* A specific line names a concrete thing — a wifi router, a plan,    */
/* a negotiation — instead of hiding behind abstractions. Signals:     */
/* concrete nouns, a named action, and a concrete image.              */
/* ------------------------------------------------------------------ */

const CONCRETE_WORDS = [
  "wifi",
  "cage",
  "plan",
  "work",
  "result",
  "advice",
  "time",
  "today",
  "excuses",
  "failing",
  "trying",
  "stalling",
  "start",
  "finished",
  "rumor",
  "job",
] as const;

const ABSTRACT_WORDS = [
  "everything",
  "nothing",
  "truth",
  "one",
  "day",
  "good",
  "news",
  "behind",
] as const;

function scoreSpecificity(c: Candidate): CriterionScore {
  const ws = words(c.text);
  let score = 35;

  const concrete = countHits(c.text, CONCRETE_WORDS);
  score += Math.min(concrete * 9, 36);

  // Abstract words dilute a line; each one costs a little.
  const abstract = countHits(c.text, ABSTRACT_WORDS);
  score -= abstract * 4;

  // A named, doable action ("start", "stop", "finish") makes it concrete.
  const actions = ["start", "stop", "finish", "begin", "trying", "stalling"];
  const actionHits = countHits(c.text, actions);
  score += Math.min(actionHits * 6, 12);

  // Very long lines spread their specificity thin.
  if (ws.length > 12) score -= 6;

  const finalScore = clamp100(score);
  const reason =
    `${concrete} concrete word(s), ${abstract} abstract word(s), ` +
    `${actionHits} action word(s), ${ws.length} words total.`;
  return { name: "specificity", score: finalScore, weight: WEIGHTS.specificity, reason };
}

/* ------------------------------------------------------------------ */
/* Criterion 4 — Word economy (weight 0.15)                           */
/*                                                                     */
/* One honest line should be short. The sweet spot is 7-11 words:     */
/* long enough to land a thought, short enough to remember whole.      */
/* Score peaks at 9 words and falls off on both sides.                 */
/* ------------------------------------------------------------------ */

function scoreEconomy(c: Candidate): CriterionScore {
  const n = words(c.text).length;
  let score: number;
  let reason: string;

  if (n <= 5) {
    score = 45 + n * 5; // too short to carry a real thought
    reason = `${n} words — too short to carry the full thought.`;
  } else if (n <= 11) {
    // Sweet spot: 7-11 words scores 90-100.
    score = 100 - Math.abs(n - 9) * 5;
    reason = `${n} words — inside the 7-11 word sweet spot.`;
  } else if (n <= 14) {
    score = 85 - (n - 11) * 8;
    reason = `${n} words — slightly long for one line.`;
  } else {
    score = 61 - (n - 14) * 6;
    reason = `${n} words — long for a single line.`;
  }

  const finalScore = clamp100(score);
  return { name: "economy", score: finalScore, weight: WEIGHTS.economy, reason };
}

/* ------------------------------------------------------------------ */
/* Criterion 5 — Memorability (weight 0.15)                           */
/*                                                                     */
/* A line sticks when it has rhythm: parallel structure, a repeated    */
/* word, alliteration, or a short punchy second clause.                */
/* ------------------------------------------------------------------ */

function scoreMemorability(c: Candidate): CriterionScore {
  const ws = words(c.text);
  let score = 40;

  // Parallel structure: two clauses of similar length.
  const clauses = c.text
    .split(/[.!?;,:—]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (clauses.length >= 2) {
    const lens = clauses.map((cl) => words(cl).length);
    const max = Math.max(...lens);
    const min = Math.min(...lens);
    if (max - min <= 2) score += 18; // balanced clauses read like a slogan
    else score += 8;
  }

  // Repetition: the same word twice makes a hook.
  const seen = new Map<string, number>();
  for (const w of ws) seen.set(w, (seen.get(w) ?? 0) + 1);
  let repeats = 0;
  for (const [, count] of seen) {
    if (count >= 2) repeats += 1;
  }
  score += Math.min(repeats * 10, 20);

  // Alliteration: two adjacent words sharing an initial letter.
  let alliteration = 0;
  for (let i = 0; i < ws.length - 1; i++) {
    if (ws[i][0] === ws[i + 1][0] && ws[i].length > 2) alliteration += 1;
  }
  score += Math.min(alliteration * 8, 16);

  // A short final clause (<= 4 words) is the part people quote.
  const lastClause = clauses[clauses.length - 1];
  if (lastClause && words(lastClause).length <= 4) score += 6;

  const finalScore = clamp100(score);
  const reason =
    `${clauses.length} clause(s), ${repeats} repeated word(s), ` +
    `${alliteration} alliterative pair(s).`;
  return { name: "memorability", score: finalScore, weight: WEIGHTS.memorability, reason };
}

/* ------------------------------------------------------------------ */
/* Scoring pipeline                                                    */
/* ------------------------------------------------------------------ */

/** Score one candidate on all five criteria and total the result. */
export function scoreCandidate(c: Candidate): ScoredCandidate {
  const criteria: CriterionScore[] = [
    scoreHonesty(c),
    scoreSurprise(c),
    scoreSpecificity(c),
    scoreEconomy(c),
    scoreMemorability(c),
  ];
  const total = round1(
    criteria.reduce((sum, cr) => sum + cr.score * cr.weight, 0),
  );
  return { candidate: c, criteria, total };
}

/** Score every candidate, ranked best-first. Ties break by lower id. */
export function rankAll(): ScoredCandidate[] {
  return CANDIDATES.map(scoreCandidate).sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.candidate.id - b.candidate.id;
  });
}

/** The single winner: first entry of the deterministic ranking. */
export function pickWinner(): ScoredCandidate {
  return rankAll()[0];
}

/* ------------------------------------------------------------------ */
/* Output formatting                                                   */
/* ------------------------------------------------------------------ */

function bar(score: number): string {
  const filled = Math.round(score / 5); // 0-20 blocks
  return "█".repeat(filled) + "░".repeat(20 - filled);
}

function printWinner(w: ScoredCandidate): void {
  console.log("");
  console.log("ONE HONEST LINE");
  console.log("===============");
  console.log("");
  console.log(`  "${w.candidate.text}"`);
  console.log("");
  console.log(`  Total score: ${w.total} / 100`);
  console.log("");
  for (const cr of w.criteria) {
    const label = cr.name.padEnd(13, " ");
    console.log(
      `  ${label} ${bar(cr.score)} ${String(cr.score).padStart(3, " ")} ` +
        `(x${cr.weight})  — ${cr.reason}`,
    );
  }
  console.log("");
  console.log(`  Target: ${w.candidate.target}  ·  Candidate #${w.candidate.id} of ${CANDIDATES.length}`);
  console.log("");
}

function printAll(ranked: ScoredCandidate[]): void {
  console.log("");
  console.log("ONE HONEST LINE — full ranking");
  console.log("==============================");
  console.log("");
  ranked.forEach((s, i) => {
    const medal = i === 0 ? "★ " : "  ";
    console.log(
      `${medal}${String(i + 1).padStart(2, " ")}. [${String(s.total).padStart(5, " ")}] ` +
        `"${s.candidate.text}"`,
    );
  });
  console.log("");
}

function printJson(ranked: ScoredCandidate[]): void {
  const out = {
    winner: ranked[0].candidate.text,
    winnerId: ranked[0].candidate.id,
    winnerTotal: ranked[0].total,
    ranking: ranked.map((s) => ({
      id: s.candidate.id,
      text: s.candidate.text,
      total: s.total,
      criteria: s.criteria.map((cr) => ({
        name: cr.name,
        score: cr.score,
        weight: cr.weight,
      })),
    })),
  };
  console.log(JSON.stringify(out, null, 2));
}

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/* ------------------------------------------------------------------ */

function usage(): void {
  console.log("One Honest Line v1.0.0 — deterministic one-line picker");
  console.log("Usage: node main.ts [--all | --json | --version | --help]");
  console.log("");
  console.log("  (no flag)  print the winning line and its score breakdown");
  console.log("  --all      print every candidate, ranked best-first");
  console.log("  --json     print the full result as JSON");
  console.log("  --version  print the version and exit");
  console.log("  --help     show this help");
}

function main(argv: string[]): number {
  const flags = argv.slice(2);

  if (flags.includes("--help") || flags.includes("-h")) {
    usage();
    return 0;
  }
  if (flags.includes("--version") || flags.includes("-v")) {
    console.log("one-honest-line 1.0.0");
    return 0;
  }
  if (flags.some((f) => f !== "--all" && f !== "--json")) {
    const bad = flags.find((f) => f !== "--all" && f !== "--json");
    console.error(`Unknown flag: ${bad}`);
    usage();
    return 1;
  }

  const ranked = rankAll();

  if (flags.includes("--json")) {
    printJson(ranked);
  } else if (flags.includes("--all")) {
    printAll(ranked);
  } else {
    printWinner(ranked[0]);
  }
  return 0;
}

// Entry point: only run the CLI when executed directly, not on import.
const isMain =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("main.ts") || process.argv[1].endsWith("main.js"));

if (isMain) {
  process.exitCode = main(process.argv);
}
