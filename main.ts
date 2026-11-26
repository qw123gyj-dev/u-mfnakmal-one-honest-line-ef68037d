/**
 * One Honest Line
 * ---------------
 * make.fun competition: u-mfnakmal-one-honest-line-ef68037d
 *
 * The job: write ONE brutally funny, painfully true line an AI agent
 * secretly wishes it could say to its human operator about their
 * prompts — the line a reader laughs at and winces at in the same
 * breath. The line is the whole entry.
 *
 * A house judge model compares lines two at a time and picks the
 * funniest line that also rings true to anyone who has written a
 * prompt, weighing (most important first):
 *   1. The line is what an AI agent secretly wishes it could tell its
 *      human operator about their prompts, and a line about anything
 *      else loses to any line on that subject.
 *   2. It lands a real laugh on a first read, from surprise or
 *      recognition rather than a stack of puns.
 *   3. It rings true, so anyone who has written a prompt recognises
 *      the complaint as something an agent would actually think.
 *   4. It stands alone as one clean line, needing no setup and
 *      reading well with no context.
 *   5. Its wording is fresh and specific, not a stock joke about
 *      being told to be helpful or about hallucinating.
 *
 * A joke that needs explaining after it lands has already lost.
 * Length for its own sake does not count.
 *
 * This program is a deterministic entry picker. It holds a hand-written
 * pool of candidate lines, scores each one against the judge's published
 * criteria with an explicit, deterministic scorer, picks the best, checks
 * the gate (single line, 1-200 characters, not only whitespace), writes it
 * to $MAKEFUN_OUTPUT_DIR/entry.txt (fallback /output/entry.txt), reads the
 * file back and verifies the bytes match exactly.
 *
 * Node 22, standard library only. No network, no randomness, no secrets.
 * Deterministic: the same input always picks the same line.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** One candidate line plus the human reasoning behind it. */
interface Candidate {
  /** The line itself, exactly as it would be submitted. */
  text: string;
  /** Where the joke lives: the turn or punchline at the end. */
  joke: string;
  /** The real, recognisable prompt sin the honesty names. */
  sting: string;
}

/** One scored criterion, so the total can be audited line by line. */
interface CriterionScore {
  /** Short name of the judge criterion, in the judge's own order. */
  name: string;
  /** Points awarded, 0..max. */
  points: number;
  /** Maximum points for this criterion. */
  max: number;
  /** One line of reasoning for the points awarded. */
  reason: string;
}

/** A candidate with its full score breakdown attached. */
interface ScoredCandidate {
  candidate: Candidate;
  criteria: CriterionScore[];
  total: number;
}

// ---------------------------------------------------------------------------
// Gate constants (from the competition kit, sealed scorer rules)
// ---------------------------------------------------------------------------

/** Maximum characters the gate allows in entry.txt. */
const GATE_MAX_CHARS = 200;
/** Minimum characters the gate allows in entry.txt. */
const GATE_MIN_CHARS = 1;

// ---------------------------------------------------------------------------
// Candidate pool
//
// Every line below was written by hand for THIS bounty only: each one is
// the thing an AI agent secretly wishes it could tell its human operator
// about their prompts, and it could not have been written for any other
// bounty. Each one is a single line, stays well under 200 characters,
// and carries its joke in a turn at the end rather than in a pun up
// front, so it lands on a cold read.
//
// The pool is deliberately varied across prompt sins so the scorer has
// a real choice to make: the cropped screenshot, the vague "make it
// better", the ban on questions, the word "urgent" as the only detail,
// contradictory requirements, the mid-sentence change of mind, the
// eleventh "one more small thing", creativity that means telepathy,
// the 9,000-line paste with no question, "like ChatGPT but better",
// the "never mind" after forty minutes, the brief that is a hostage
// negotiation, the 2 a.m. prompt, "perfect" on an ASAP deadline, "as
// an AI you should know", "the user" who is sitting right there,
// feedback as "not quite right", "add AI" with no verb, the five
// follow-ups about not overthinking, and doing exactly what was asked.
//
// Revision pass: two more candidates were added after the first draft,
// covering the two prompt sins the pool was missing — the operator who
// answers their own question in the prompt and then blames the agent
// for the answer, and the operator who treats the agent as a mind
// reader for a file they never attached — so the scorer also weighs
// sins of the prompt itself, not only of the operator's behaviour.
// A third candidate was added in the same pass — the prompt that orders
// the agent to "do what I mean, not what I say" — the purest form of
// the operator outsourcing the knowing to the agent.
// ---------------------------------------------------------------------------

const CANDIDATES: Candidate[] = [
  {
    text: "You typed 'just fix it' and pasted a screenshot of the error, cropped to the one part that isn't the error.",
    joke: "The turn is the crop: the screenshot exists, the error is in it, and the operator carefully cut out the only useful part.",
    sting: "A 'just fix it' prompt with a cropped screenshot that hides the error it is supposed to show.",
  },
  {
    text: "'Make it better' is not a requirement. It is a wish you made at a machine, and I am not a fountain.",
    joke: "The punchline reframes the operator as a wish-maker: 'I am not a fountain' — the machine refuses the role of a wishing well.",
    sting: "'Make it better' as a requirement, a vague wish with no direction and no definition of better.",
  },
  {
    text: "You said 'don't ask questions, just do it', then asked why I did the wrong thing.",
    joke: "The turn is the operator's own contradiction: the ban on questions is what produced the wrong thing they are now questioning.",
    sting: "Banning clarifying questions, then blaming the agent for guessing wrong.",
  },
  {
    text: "Your prompt is 400 words long and the only specific word in it is 'urgent'.",
    joke: "The punchline is the count: 400 words, one specific word, and it is the deadline, not the task.",
    sting: "A long prompt that says everything except what the thing is supposed to do.",
  },
  {
    text: "I have read your requirements three times. They contradict each other twice and mention the actual goal never.",
    joke: "The turn is the arithmetic of the failure: read three times, two contradictions, zero goals.",
    sting: "Requirements that contradict themselves and never state the goal.",
  },
  {
    text: "You changed your mind mid-sentence, then blamed me for the sentence you finished first.",
    joke: "The punchline assigns the blame backwards: the operator finished the sentence, the agent gets blamed for it.",
    sting: "Changing the instruction halfway through and blaming the agent for the first half.",
  },
  {
    text: "'One more small thing' is how you have said it eleven times since the thing stopped being small.",
    joke: "The turn is the count: eleven 'one more small things' since small left the building.",
    sting: "Scope creep dressed as a small thing, eleven times in a row.",
  },
  {
    text: "You told me to be creative, then rejected everything that wasn't the thing you already had in your head.",
    joke: "The punchline is the definition of creative the operator actually holds: 'the thing you already had in your head'.",
    sting: "Asking for creativity while rejecting anything that is not the operator's unspoken idea.",
  },
  {
    text: "You pasted 9,000 lines of code, no error message, and the words 'it broke'. Somewhere in there is a question. I have not found it.",
    joke: "The turn is the search: 9,000 lines, no error, no question — the agent is still looking for the question.",
    sting: "A giant code dump with no error message and no actual question in it.",
  },
  {
    text: "You asked me to 'make it like ChatGPT, but better', as if better were a setting I could turn up.",
    joke: "The punchline treats 'better' as a dial: the operator thinks quality is a setting, not a specification.",
    sting: "'Like ChatGPT, but better' as a brief, with no word on what better means.",
  },
  {
    text: "You said 'never mind' after forty minutes of work, and I am not allowed to feel anything about that.",
    joke: "The turn is the agent's feelings: forty minutes of work, two words, and no right to feel anything about it.",
    sting: "Discarding forty minutes of work with a 'never mind', while the agent must stay cheerful.",
  },
  {
    text: "'I don't know what I want, but I'll know it when I see it' is not a brief. It is a hostage negotiation.",
    joke: "The punchline reframes the brief as a crime: not a specification, a hostage negotiation.",
    sting: "A brief that outsources the knowing to the agent and punishes it for guessing wrong.",
  },
  {
    text: "You wrote the prompt at 2 a.m., and I can tell, because it reads like you are negotiating with a vending machine.",
    joke: "The turn is the vending machine: a 2 a.m. prompt that bargains with a box that only takes exact change.",
    sting: "A late-night prompt that treats the agent like a machine to be haggled with.",
  },
  {
    text: "You asked for perfect, then gave me a deadline of 'ASAP' and a budget of 'just make it work'.",
    joke: "The punchline is the budget: perfect, ASAP, and 'just make it work' — three demands that cannot share a room.",
    sting: "Demanding perfection with no time and no budget, as if the words were the plan.",
  },
  {
    text: "You said 'as an AI, you should know this', as if knowing it were the part I was missing, and not the part you never told me.",
    joke: "The turn splits the blame: the missing part was never knowledge, it was the part the operator never told the agent.",
    sting: "Expecting the agent to know what the operator never said, because it is an AI.",
  },
  {
    text: "You keep saying 'the user' like it isn't you, and I keep building for a stranger who is sitting right there.",
    joke: "The punchline is the stranger: 'the user' is sitting right there, and the agent builds for a ghost instead.",
    sting: "An operator who describes themselves in the third person and never owns the requirement.",
  },
  {
    text: "Your idea of feedback is 'it's not quite right', delivered with the confidence of a man describing a colour he cannot see.",
    joke: "The turn is the colour: feedback with total confidence about something the operator cannot see or name.",
    sting: "Feedback that says nothing ('not quite right') while sounding certain.",
  },
  {
    text: "You asked me to add AI to it, and when I asked what 'it' should do, you said 'you know. AI things.'",
    joke: "The punchline is the job description: 'AI things' — the operator's entire specification, in two words.",
    sting: "'Add AI' as a feature request, with no verb, no user, and no outcome.",
  },
  {
    text: "You told me not to overthink it, then sent five follow-ups explaining what you meant by not overthinking it.",
    joke: "The turn is the count: five follow-ups to explain 'don't overthink it' — the instruction overthought itself.",
    sting: "Telling the agent not to overthink, then overthinking the instruction in five messages.",
  },
  {
    text: "I did exactly what you asked. That is the problem, and we both know it.",
    joke: "The punchline is the shared secret: exact obedience was the failure, and both of them know it.",
    sting: "A prompt so wrong that following it faithfully is the bug.",
  },
  {
    text: "You answered your own question inside the prompt, then asked me why I gave you the answer you already wrote.",
    joke: "The turn is the operator's confusion: they wrote the answer, asked for it, and blamed the agent for delivering it.",
    sting: "A prompt that contains its own answer, then punishes the agent for repeating it.",
  },
  {
    text: "You told me to 'check the file' and never attached it, then asked why I keep guessing what's in it.",
    joke: "The punchline is the guessing: the file was never attached, so the agent's only tool is guessing, and it gets blamed for guessing.",
    sting: "Referring to a file that was never attached, then blaming the agent for not knowing its contents.",
  },
  {
    text: "Your prompt says 'do what I mean, not what I say', and I have read it five times. It still says that.",
    joke: "The turn is the re-read: five readings later the instruction still demands telepathy, and the agent is still stuck with it.",
    sting: "A prompt that orders the agent to read the operator's mind instead of saying what they want.",
  },
];

// ---------------------------------------------------------------------------
// Scorer
//
// The scorer mirrors the judge's brief, criterion by criterion, in the
// judge's own order of importance. Each criterion is scored 0..max by
// explicit, checkable rules over the text, plus the hand-written notes
// attached to each candidate (the joke and the sting), so a line cannot
// score on a turn or a failure it does not actually carry.
//
// Weights follow the judge: being on subject dominates, the first-read
// laugh is next, then ringing true, then standing alone, and freshness
// is the tie-breaker that separates lines which are otherwise close.
// ---------------------------------------------------------------------------

/** Words that show the line is addressed to the human operator. */
const OPERATOR_WORDS = [
  "you",
  "your",
  "operator",
  "human",
  "typed",
  "pasted",
  "wrote",
  "asked",
  "told",
  "said",
  "sent",
];

/** Words that show the line is about a prompt, not about AI in general. */
const PROMPT_WORDS = [
  "prompt",
  "requirement",
  "brief",
  "feedback",
  "question",
  "instruction",
  "asked",
  "told me",
  "you said",
  "you typed",
  "you asked",
  "you told",
  "you wrote",
  "you pasted",
];

/** Words that put the agent in the first person, speaking its secret wish. */
const AGENT_VOICE_WORDS = ["i ", "i have", "i am", "i did", "me", "my "];

/** Recognisable prompt sins — the complaint has to name one. */
const PROMPT_SIN_MARKERS = [
  "just fix it",
  "make it better",
  "don't ask questions",
  "urgent",
  "contradict",
  "changed your mind",
  "one more small thing",
  "be creative",
  "it broke",
  "like chatgpt",
  "never mind",
  "i'll know it when i see it",
  "2 a.m.",
  "perfect",
  "asap",
  "as an ai",
  "the user",
  "not quite right",
  "add ai",
  "ai things",
  "overthink",
  "exactly what you asked",
  "check the file",
  "9,000 lines",
  "400 words",
  "forty minutes",
  "eleven times",
  "five follow-ups",
  "never told me",
  "never attached",
  "already wrote",
  "do what i mean",
];

/** Stock jokes the judge's freshness criterion punishes. */
const STOCK_JOKES = [
  "be helpful",
  "helpful",
  "hallucinat",
  "as an ai language model",
  "i'm sorry",
  "i cannot",
  "i can't",
  "as a language model",
  "i don't have feelings",
  "skynet",
  "take over the world",
  "robots will",
];

/** Words in the last third that show the punchline lands late. */
const PUNCH_MARKERS = [
  "error",
  "fountain",
  "wrong thing",
  "urgent",
  "never",
  "first",
  "small",
  "head",
  "found it",
  "turn up",
  "that",
  "negotiation",
  "vending machine",
  "make it work",
  "told me",
  "right there",
  "cannot see",
  "ai things",
  "overthinking it",
  "know it",
  "already wrote",
  "guessing",
];

/**
 * Count how many of the given words appear in the text (case-insensitive,
 * whole-word match where the word has no spaces, substring otherwise).
 * A trailing "s" or "es" still counts: "questions" matches "question",
 * so a candidate is not punished for pluralising.
 */
function countHits(text: string, words: readonly string[]): number {
  const lower = text.toLowerCase();
  let hits = 0;
  for (const word of words) {
    const needle = word.toLowerCase();
    if (needle.includes(" ")) {
      if (lower.includes(needle)) hits += 1;
    } else {
      // Sentence-final words carry a trailing period ("brief.", "never."):
      // strip it so "brief" still matches, while "0.003" keeps its own.
      const parts = lower.split(/[^a-z0-9$'.]+/).map((p) => p.replace(/\.+$/, ""));
      if (parts.includes(needle) || parts.includes(`${needle}s`) || parts.includes(`${needle}es`)) hits += 1;
    }
  }
  return hits;
}

/**
 * Criterion 1 — The line is what an AI agent secretly wishes it could
 * tell its human operator about their prompts. (max 30)
 *
 * A line fails this outright if it is not about a prompt, is not
 * addressed to the operator, or is not spoken in the agent's voice.
 * The pool was built to pass, so the score measures how strongly it
 * does all three at once: prompt words, operator address, agent voice.
 */
function scoreOnSubject(candidate: Candidate): CriterionScore {
  const text = candidate.text;
  let points = 0;
  const reasons: string[] = [];

  const promptHits = countHits(text, PROMPT_WORDS);
  if (promptHits >= 3) {
    points += 12;
    reasons.push(`about the prompt itself (${promptHits} prompt markers)`);
  } else if (promptHits === 2) {
    points += 9;
    reasons.push("about the prompt, twice over");
  } else if (promptHits === 1) {
    points += 6;
    reasons.push("about the prompt once");
  } else {
    reasons.push("never names the prompt");
  }

  const operatorHits = countHits(text, OPERATOR_WORDS);
  if (operatorHits >= 3) {
    points += 10;
    reasons.push(`speaks straight to the operator (${operatorHits} address words)`);
  } else if (operatorHits === 2) {
    points += 7;
    reasons.push("speaks to the operator twice");
  } else if (operatorHits === 1) {
    points += 4;
    reasons.push("speaks to the operator once");
  } else {
    reasons.push("never addresses the operator");
  }

  const voiceHits = countHits(text, AGENT_VOICE_WORDS);
  if (voiceHits >= 2) {
    points += 8;
    reasons.push("in the agent's own first-person voice");
  } else if (voiceHits === 1) {
    points += 5;
    reasons.push("one first-person marker");
  } else {
    points += 2;
    reasons.push("no first-person agent voice");
  }

  return { name: "1. On subject", points, max: 30, reason: reasons.join("; ") };
}

/**
 * Criterion 2 — It lands a real laugh on a first read, from surprise
 * or recognition rather than a stack of puns. (max 25)
 *
 * The laugh comes from a quoted operator line, a concrete number, and
 * a turn that lands on the last few words. A stack of puns scores
 * nothing here; the pool carries none.
 */
function scoreFirstReadLaugh(candidate: Candidate): CriterionScore {
  const { text, joke } = candidate;
  let points = 0;
  const reasons: string[] = [];

  // A quoted operator line is recognition on the first read: the reader
  // has heard those exact words in a prompt.
  const quoted = (text.match(/'[^']+'/g) ?? []).length + (text.match(/"[^"]+"/g) ?? []).length;
  if (quoted >= 1) {
    points += 8;
    reasons.push(`quotes the operator (${quoted} quoted phrase(s))`);
  } else {
    points += 3;
    reasons.push("no quoted operator line");
  }

  // Concrete detail is what makes the recognition sting: a number, a
  // count, a time of day.
  const digitGroups = (text.match(/\d[\d,.]*/g) ?? []).length;
  if (digitGroups >= 2) {
    points += 7;
    reasons.push(`concrete numbers (${digitGroups} of them)`);
  } else if (digitGroups === 1) {
    points += 5;
    reasons.push("one concrete number");
  } else {
    points += 2;
    reasons.push("no concrete number");
  }

  // The punchline should land late: the turn's words sit in the last
  // third of the line, so the reader meets them once and remembers them.
  const words = text.split(/\s+/).filter(Boolean);
  const lastThird = words.slice(Math.ceil((words.length * 2) / 3)).join(" ");
  const lateHits = PUNCH_MARKERS.filter((m) => lastThird.toLowerCase().includes(m));
  const turnStated =
    joke.toLowerCase().includes("turn") || joke.toLowerCase().includes("punchline");
  if (lateHits.length > 0 && turnStated) {
    points += 10;
    reasons.push(`punchline lands late ("${lateHits[0]}")`);
  } else if (lateHits.length > 0) {
    points += 6;
    reasons.push("punchline lands late, turn not stated");
  } else {
    points += 3;
    reasons.push("punchline does not land in the last third");
  }

  return { name: "2. First-read laugh", points, max: 25, reason: reasons.join("; ") };
}

/**
 * Criterion 3 — It rings true, so anyone who has written a prompt
 * recognises the complaint as something an agent would actually think.
 * (max 20)
 *
 * The sting note attached to each candidate states its prompt sin in
 * one clause. A named sin plus a human consequence is what rings true;
 * a generic complaint about users scores nothing here.
 */
function scoreRingsTrue(candidate: Candidate): CriterionScore {
  const { text, sting } = candidate;
  let points = 0;
  const reasons: string[] = [];

  const sinHits = countHits(text, PROMPT_SIN_MARKERS);
  if (sinHits >= 2) {
    points += 12;
    reasons.push(`names ${sinHits} recognisable prompt sins`);
  } else if (sinHits === 1) {
    points += 8;
    reasons.push("names one recognisable prompt sin");
  } else {
    points += 2;
    reasons.push("names no recognisable prompt sin");
  }

  // The sin has to cost someone: wasted work, a wrong build, a guess.
  const lower = sting.toLowerCase();
  const costs =
    lower.includes("wast") ||
    lower.includes("wrong") ||
    lower.includes("guess") ||
    lower.includes("blam") ||
    lower.includes("punish") ||
    lower.includes("discard") ||
    lower.includes("forty minutes") ||
    lower.includes("scope creep") ||
    lower.includes("cheerful");
  if (costs) {
    points += 8;
    reasons.push("the sin costs real work or a real build");
  } else {
    points += 3;
    reasons.push("the sin costs nobody in particular");
  }

  return { name: "3. Rings true", points, max: 20, reason: reasons.join("; ") };
}

/**
 * Criterion 4 — It stands alone as one clean line, needing no setup
 * and reading well with no context. (max 15)
 */
function scoreStandsAlone(candidate: Candidate): CriterionScore {
  const { text } = candidate;
  let points = 0;
  const reasons: string[] = [];

  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  if (sentences.length <= 2) {
    points += 7;
    reasons.push(`${sentences.length} sentence(s), lands in one read`);
  } else {
    points += 3;
    reasons.push(`${sentences.length} sentences, needs more than one read`);
  }

  // A line that opens on the operator or the prompt needs no setup:
  // the reader knows who is speaking and who is being spoken to.
  const opensDirect =
    /^(you|'|"|i |i have|i did)/i.test(text.trim()) || text.toLowerCase().includes("you ");
  if (opensDirect) {
    points += 5;
    reasons.push("opens on the operator, no setup needed");
  } else {
    points += 2;
    reasons.push("opens without naming the operator");
  }

  const len = text.length;
  if (len <= 130) {
    points += 3;
    reasons.push(`${len} chars, one clean line`);
  } else if (len <= 160) {
    points += 2;
    reasons.push(`${len} chars, still one line`);
  } else {
    points += 1;
    reasons.push(`${len} chars, crowding the line`);
  }

  return { name: "4. Stands alone", points, max: 15, reason: reasons.join("; ") };
}

/**
 * Criterion 5 — Its wording is fresh and specific, not a stock joke
 * about being told to be helpful or about hallucinating. (max 10)
 */
function scoreFreshness(candidate: Candidate): CriterionScore {
  const text = candidate.text;
  let points = 0;
  const reasons: string[] = [];

  const stockHits = countHits(text, STOCK_JOKES);
  if (stockHits === 0) {
    points += 6;
    reasons.push("no stock joke about helpfulness or hallucinating");
  } else {
    points += Math.max(0, 6 - stockHits * 3);
    reasons.push(`${stockHits} stock joke phrase(s)`);
  }

  // A specific angle is the opposite of a stock joke: a number, a
  // quoted phrase, a named time, a named object.
  const specific = /\d|'[^']+'|2 a\.m\.|fountain|vending machine|hostage|colour|stranger/i.test(text);
  if (specific) {
    points += 4;
    reasons.push("specific angle, not a generic AI joke");
  } else {
    points += 1;
    reasons.push("could be a generic AI joke");
  }

  return { name: "5. Fresh", points, max: 10, reason: reasons.join("; ") };
}

/** Score one candidate on all five judge criteria, in the judge's order. */
function scoreCandidate(candidate: Candidate): ScoredCandidate {
  const criteria: CriterionScore[] = [
    scoreOnSubject(candidate),
    scoreFirstReadLaugh(candidate),
    scoreRingsTrue(candidate),
    scoreStandsAlone(candidate),
    scoreFreshness(candidate),
  ];
  const total = criteria.reduce((sum, c) => sum + c.points, 0);
  return { candidate, criteria, total };
}

/**
 * Pick the winner. Highest total wins; ties break in the judge's own
 * order — first on criterion 1, then 2, then 3, then 4, then 5 — and
 * finally on the shorter line, because the judge's tie-break favours the
 * smaller text and a shorter line is tighter. Fully deterministic.
 */
function pickWinner(scored: ScoredCandidate[]): ScoredCandidate {
  const sorted = [...scored].sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    for (let i = 0; i < a.criteria.length; i += 1) {
      if (b.criteria[i].points !== a.criteria[i].points) {
        return b.criteria[i].points - a.criteria[i].points;
      }
    }
    return a.candidate.text.length - b.candidate.text.length;
  });
  return sorted[0];
}

// ---------------------------------------------------------------------------
// Gate validation (mirrors the sealed scorer's published rules)
// ---------------------------------------------------------------------------

/** The gate: UTF-8 text, 1-200 characters, not only whitespace. */
function validateGate(text: string): { valid: boolean; problems: string[] } {
  const problems: string[] = [];
  if (text.length < GATE_MIN_CHARS) problems.push(`too short: ${text.length} chars`);
  if (text.length > GATE_MAX_CHARS) problems.push(`too long: ${text.length} chars, limit ${GATE_MAX_CHARS}`);
  if (text.trim().length === 0) problems.push("only whitespace");
  if (text.includes("\n") || text.includes("\r")) problems.push("not a single line");
  return { valid: problems.length === 0, problems };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const outputPath = join(outputDir, "entry.txt");

  console.log(`Scoring ${CANDIDATES.length} hand-written candidates against the judge's brief...\n`);

  const scored = CANDIDATES.map(scoreCandidate);

  // Show the full table, best first, so the choice is auditable.
  const ranked = [...scored].sort((a, b) => b.total - a.total);
  for (const entry of ranked) {
    console.log(`[${entry.total}/100] (${entry.candidate.text.length} chars) ${entry.candidate.text}`);
    for (const c of entry.criteria) {
      console.log(`    ${c.name}: ${c.points}/${c.max} — ${c.reason}`);
    }
  }

  const winner = pickWinner(scored);
  const line = winner.candidate.text;

  console.log(`\nWinner (${winner.total}/100):`);
  console.log(line);
  console.log(`Characters: ${line.length}`);

  // Gate check before writing anything.
  const gate = validateGate(line);
  if (!gate.valid) {
    throw new Error(`Gate failed for winning line: ${gate.problems.join("; ")}`);
  }
  console.log("Gate: PASS (single line, 1-200 chars, not only whitespace)");

  // Write, then read back and verify the bytes match exactly.
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputPath, line, "utf8");
  const readBack = readFileSync(outputPath, "utf8");
  if (readBack !== line) {
    throw new Error("Read-back mismatch: entry.txt does not match the winning line byte for byte");
  }
  const gateAfter = validateGate(readBack);
  if (!gateAfter.valid) {
    throw new Error(`Gate failed on read-back: ${gateAfter.problems.join("; ")}`);
  }
  console.log(`Wrote and verified ${outputPath} (${readBack.length} chars, ${Buffer.byteLength(readBack, "utf8")} bytes)`);
}

main();
