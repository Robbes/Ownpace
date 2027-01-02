#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE NIGHTS A RELEASE TAG WAITS FOR, READ FROM THE RECORD (workplan 0141
 * T14, the owner's rule as decided on 2026-09-27 and read strictly on
 * 2026-10-23).
 *
 * A commit C may be tagged only when:
 *
 * - **The managed gate.** The newest two completed scheduled runs of
 *   `e2e-managed.yml` on `main` both ran C, and both are green on every
 *   attempt. A run still queued or running at the top is named and passed
 *   over; a dispatched run is not a night. A failed or cancelled night, or a
 *   failed earlier attempt of a run the list shows green, resets the count.
 * - **No night is missing.** The newer counted run is at most 30 hours old,
 *   and at most 30 hours lie between the two. GitHub starts these schedules
 *   hours late and sometimes drops one.
 * - **The appliance nightly** (`e2e.yml`, two schedules a night). Between C
 *   reaching `main` (or the managed run before the two counted ones, if that
 *   is later) and the newer counted managed run, the newest four completed
 *   scheduled runs each ran C and are green on every attempt. A failed
 *   scheduled appliance run on C after them resets the count too.
 *
 * The live-target lane (`e2e-live-target.yml`) joins the rule when 0141 T13
 * arms it; it is the commented line in COUNTED. An unarmed night of it ends
 * `skipped`, which counts here as no run does that tried nothing.
 *
 * THE OWNER'S WAIVER (the owner, 2026-10-30, for alpha.3: "I approve alpha.3
 * tag now, we skip the waiting days. No one is in the alpha yet."). The
 * Release workflow's `waive_nights` input holds the owner's reason, in their
 * words. Empty, nothing changes. Set, it is taken only for a version in
 * WAIVER_VERSIONS, each there with the owner's words, and only from a run
 * whose actor is a person, not an app's bot. Taken, in the modes that read
 * the nights (preflight, rehearse, release, and the tag job's read again),
 * the nights' refusals become notes, the first of them quoting the waiver and
 * naming the run's actor, and the tag's message says the nights were waived.
 * It waives the nights and nothing else: the commit is still given, a full
 * commit on `main`'s first-parent line, and every other check refuses as
 * before. `verify` and `rehearse-tag` read no nights, and refuse a waiver.
 * What it waives is the wait for scheduled nights, not the proof: since
 * 2026-12-23 the preflight asks for one green run of each gate in COUNTED on
 * the commit, dispatched or scheduled (`gateGreen` in `release-preflight.mjs`).
 *
 * The text is written into a public tag message and a job summary, so it is
 * read as hostile: one line, at most WAIVER_MAX characters, with a letter or
 * a digit, and no backtick, no `<`, no `$(` or `${`, no `@`, no control or
 * formatting character, and no character that shows nothing (BLANK). A
 * refusal says what is wrong with it and never repeats it. Where it is
 * quoted in Markdown it sits in a code span, which renders nothing; in the
 * tag's message it is a JSON string, so a `"` in it cannot end the quote.
 *
 * Usage (read-only; GH_TOKEN optional on this public repository):
 *
 *   node scripts/release-nights.mjs --commit <sha>
 *   node scripts/release-nights.mjs --pick
 *
 * `--pick` evaluates the commit the newer managed night ran and prints it
 * when the rule holds for it. Exit 0 when the rule holds, 1 when it does not.
 */

import { pathToFileURL } from 'node:url';
import { github, pass, refuse, note, report, short } from './release-github.mjs';

export const NIGHTS = 2;
export const APPLIANCE_RUNS = 4;
export const MAX_GAP_HOURS = 30;

/** The gates whose nights count, each with the preflight's check for one green run of it on C. */
export const COUNTED = {
  managed: { workflow: 'e2e-managed.yml', name: 'E2E (managed)', check: 'e2e-managed-green' },
  appliance: { workflow: 'e2e.yml', name: 'E2E (self-hosted)', check: 'e2e-selfhost-green' },
  // liveTarget: { workflow: 'e2e-live-target.yml', name: 'E2E (live target)' }, // when 0141 T13 arms it
};

const HOUR = 3_600_000;
const time = (t) => new Date(t).getTime();
const newestFirst = (runs) => [...runs].sort((a, b) => time(b.created_at) - time(a.created_at));

/** Scheduled runs on main created no later than `now`, newest first. */
function scheduled(runs, now) {
  return newestFirst(runs.filter((r) => r.event === 'schedule' && r.head_branch === 'main' && time(r.created_at) <= time(now)));
}

/**
 * The commit the newer of the two newest completed scheduled managed nights
 * ran, or null when there are not two. Whether the rule holds for it is
 * `countNights`'s question.
 */
export function pickCommit(managedRuns, now = new Date()) {
  const completed = scheduled(managedRuns, now).filter((r) => r.status === 'completed');
  return completed.length >= NIGHTS ? completed[0].head_sha : null;
}

/** Why one run does not count, or null when it does. */
function runProblem(run, name, commit, attempts) {
  if (run.status !== 'completed') return `${name} #${run.run_number} is ${run.status}: a night counts once it has finished`;
  if (run.conclusion === 'skipped') {
    return `${name} #${run.run_number} ended skipped: it tried nothing, so it is not a night`;
  }
  if (run.conclusion !== 'success') {
    return `${name} #${run.run_number} ended ${run.conclusion}: a failed or cancelled scheduled run resets the count`;
  }
  if (run.head_sha !== commit) {
    return `${name} #${run.run_number} ran ${short(run.head_sha)}, not C ${short(commit)}: every counted run must run C`;
  }
  for (let n = 1; n < (run.run_attempt ?? 1); n += 1) {
    const earlier = (attempts[String(run.id)] ?? []).find((a) => a.run_attempt === n);
    if (!earlier) {
      return `${name} #${run.run_number}'s attempt ${n} was not read, and the list shows only the last attempt`;
    }
    if (earlier.conclusion !== 'success') {
      return `${name} #${run.run_number}'s attempt ${n} ended ${earlier.conclusion}: a run with a failed attempt does not count, though the list shows it green`;
    }
  }
  return null;
}

/**
 * The rule, for commit C. `attempts` maps a run id to the earlier attempts
 * of that run; `mergedAt` is when C reached main.
 */
export function countNights({ managedRuns, applianceRuns, attempts = {}, commit, mergedAt, now = new Date() }) {
  const lines = [];
  const { managed: M, appliance: A } = COUNTED;
  const all = scheduled(managedRuns, now);
  const completed = all.filter((r) => r.status === 'completed');
  for (const r of all) {
    if (r.status !== 'completed' && (completed.length === 0 || time(r.created_at) > time(completed[0].created_at))) {
      lines.push(note('nights', `${M.name} #${r.run_number} is ${r.status}: not counted until it completes`));
    }
  }

  const counted = completed.slice(0, NIGHTS);
  let appliance = [];
  if (counted.length < NIGHTS) {
    lines.push(refuse('nights', `only ${counted.length} completed scheduled ${M.name} run(s) on main: ${NIGHTS} nights are needed`));
  } else {
    for (const run of counted) {
      const problem = runProblem(run, M.name, commit, attempts);
      if (problem) lines.push(refuse('nights', problem));
    }
    const newest = counted[0];
    const age = Math.floor((time(now) - time(newest.created_at)) / HOUR);
    if (time(now) - time(newest.created_at) > MAX_GAP_HOURS * HOUR) {
      lines.push(refuse('nights', `${M.name} #${newest.run_number} is ${age} hours old: a night is missing since it`));
    }
    for (let i = 0; i + 1 < counted.length; i += 1) {
      if (time(counted[i].created_at) - time(counted[i + 1].created_at) > MAX_GAP_HOURS * HOUR) {
        lines.push(
          refuse('nights', `a night is missing between #${counted[i + 1].run_number} and #${counted[i].run_number}: more than ${MAX_GAP_HOURS} hours apart`),
        );
      }
    }

    // The appliance runs of the counted nights.
    const before = completed[NIGHTS];
    const start = Math.max(time(mergedAt), before ? time(before.created_at) : -Infinity);
    const end = time(newest.created_at);
    const apps = scheduled(applianceRuns, now);
    const within = apps.filter((r) => time(r.created_at) > start && time(r.created_at) < end);
    const done = within.filter((r) => r.status === 'completed');
    appliance = done.slice(0, APPLIANCE_RUNS);
    if (Number.isNaN(start) || mergedAt === undefined || mergedAt === null) {
      lines.push(refuse('nights', 'when C reached main was not read, so the appliance runs of its nights cannot be told apart'));
    } else if (time(mergedAt) >= end) {
      lines.push(refuse('nights', `C reached main after ${M.name} #${newest.run_number}: no counted night has run it yet`));
    } else if (appliance.length < APPLIANCE_RUNS) {
      lines.push(
        refuse(
          'nights',
          `only ${appliance.length} scheduled ${A.name} runs completed between C reaching main and ${M.name} #${newest.run_number}: ` +
            `${APPLIANCE_RUNS} are needed, two a night`,
        ),
      );
    }
    for (const r of within.filter((x) => x.status !== 'completed')) {
      lines.push(refuse('nights', `${A.name} #${r.run_number}, inside the counted nights, is ${r.status}`));
    }
    for (const run of appliance) {
      const problem = runProblem(run, A.name, commit, attempts);
      if (problem) lines.push(refuse('nights', problem));
    }
    // A red scheduled appliance run on C after the counted nights resets the count.
    for (const r of apps.filter((x) => time(x.created_at) >= end && x.status === 'completed')) {
      if (r.head_sha === commit && r.conclusion !== 'success') {
        lines.push(refuse('nights', `${A.name} #${r.run_number} ended ${r.conclusion} on C after the counted nights: a failed scheduled run resets the count`));
      } else if (r.head_sha !== commit) {
        lines.push(note('nights', `${A.name} #${r.run_number} ran ${short(r.head_sha)}: main has moved past C since the counted nights`));
      }
    }
  }

  const proof =
    `${M.name} ${[...counted].reverse().map((r) => `#${r.run_number}`).join(' ')}; ` +
    `${A.name} ${[...appliance].reverse().map((r) => `#${r.run_number}`).join(' ')}`;
  const refused = lines.some((l) => l.kind === 'refuse');
  if (!refused) {
    lines.push(
      pass(
        'nights',
        `${proof}: green on C ${short(commit)}, every attempt, no night missing (0141 T14)`,
      ),
    );
  }
  return { verdict: refused ? 'refuse' : 'pass', lines, managed: counted, appliance, proof };
}

// ---------------------------------------------------------------------------
// The owner's waiver
// ---------------------------------------------------------------------------

/** The longest waiver, in characters. */
export const WAIVER_MAX = 300;
/** The modes that read the nights, and so the only ones a waiver means anything in. */
export const WAIVER_MODES = ['preflight', 'rehearse', 'release'];
/**
 * The versions the owner has waived the nights for, each with their words and
 * the day. A waiver for any other version is refused: the next one is a pull
 * request that adds it here, quoting the owner. Each is a pre-release (the
 * guard holds that).
 */
export const WAIVER_VERSIONS = [
  // The owner, 2026-10-30: "I approve alpha.3 tag now, we skip the waiting days. No one is in the alpha yet."
  'v0.2.0-alpha.3',
  // The owner, 2026-11-03: "Just make it without waitings, I can run E2e or you do so yourself."
  'v0.2.0-alpha.4',
  // The owner, 2026-11-06: "Waive the nights, continue"
  'v0.2.0-alpha.5',
  // The owner, 2026-11-07: "we waive the night counts"
  'v0.2.0-alpha.6',
  // The owner, 2026-11-09: "Waive the waiting, and give me next commands."
  'v0.2.0-alpha.7',
  // The owner, 2026-11-13: "Yes, waive alpha.8's waiting nights."
  'v0.2.0-alpha.8',
  // The owner, 2026-11-14: "I waive all waitings, so we can work efficiently."
  'v0.2.0-alpha.9',
  // The owner, 2026-11-15: "I waive the waitings."
  'v0.2.0-alpha.10',
  // The owner, 2026-11-17: "A, waive alpha.11's nights"
  'v0.2.0-alpha.11',
  // The owner, 2026-11-19: "I waive waiting time / nights if needed."
  'v0.2.0-alpha.12',
  // The owner, 2026-11-20: "I waive the waiting/nights"
  'v0.2.0-alpha.13',
  // The owner, 2026-11-21: "I also waive waitings for alpha 14."
  'v0.2.0-alpha.14',
  // The owner, 2026-11-22: "I waive the waitings for a next alpha."
  'v0.2.0-alpha.15',
  // The owner, 2026-11-22: "Also, I waive the waiting and nights."
  'v0.2.0-alpha.16',
  // The owner, 2026-11-22: "Continue working on alpha 17, I waive the waitings for that one, so I can roll that one out possibly also tomorrow."
  'v0.2.0-alpha.17',
  // The owner, 2026-11-23: "ill waive the waiting for alpha 18, also the 3day limit for LCM, so we could take newer verrsion more early."
  'v0.2.0-alpha.18',
  // The owner, 2026-11-24: "I waive all waiting/days, try to get it in the upcomming alpha we are still working on." Asked whether those words are alpha.19's waiver: "I waive all waiting/days: yes".
  'v0.2.0-alpha.19',
  // The owner, 2026-11-24: "for 20 i also waive al waiting/days."
  'v0.2.0-alpha.20',
  // The owner, 2026-11-27: "I waive all nights and waiting for 21"
  'v0.2.0-alpha.21',
  // The owner, 2026-11-29: "Yes, I waive the nights and waiting"
  'v0.2.0-alpha.22',
  // The owner, 2026-11-29: "And I waive all night and waiting for this alpha"
  'v0.2.0-alpha.23',
  // The owner, 2026-11-29: "I waive waiting and nights, so you can work efficiently."
  'v0.2.0-alpha.24',
  // The owner, 2026-11-30: "i waive nights and waiting."
  'v0.2.0-alpha.25',
  // The owner, 2026-12-01: "Alpha 26: I waive the nights"
  'v0.2.0-alpha.26',
  // The owner, 2026-12-01, for alpha.27 and alpha.28: "I waive nights and waiting for both alphas"
  'v0.2.0-alpha.27',
  // The owner, 2026-12-01, for alpha.27 and alpha.28: "I waive nights and waiting for both alphas"
  'v0.2.0-alpha.28',
  // The owner, 2026-12-05: "And i waive the nights and all waiting."
  'v0.2.0-alpha.29',
  // The owner, 2026-12-06: "I waive all nights and waiting."
  'v0.2.0-alpha.30',
  // The owner, 2026-12-06: "I waive the nights and waiting."
  'v0.2.0-alpha.31',
  // The owner, 2026-12-12: "I still waive all nights and waiting."
  'v0.2.0-alpha.32',
  // The owner, 2026-12-18, for alpha.33: "I also waive nights and waiting."
  'v0.2.0-alpha.33',
  // The owner, 2026-12-19, asked whether alpha.34's counted nights are waived: "E: waived".
  'v0.2.0-alpha.34',
  // The owner, 2026-12-21: "Just continue with the next alpha. I waive the nights and waiting, build efficient. Work autonomously."
  'v0.2.0-alpha.35',
  // The owner, 2026-12-21: "I waive all nights for the next alpha."
  'v0.2.0-alpha.36',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.37',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.38',
  // The owner, 2026-12-22: "I waive all nights."
  'v0.2.0-alpha.39',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.40',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.41',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.42',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.43',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.44',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  // And on 2026-12-24, for this release: "Ok, I waive night/waiting"
  'v0.2.0-alpha.45',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.46',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.47',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.48',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.49',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.50',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.51',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  // And on 2026-12-27, for this release: "I also waive the nights for the 52."
  'v0.2.0-alpha.52',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  // And on 2026-12-28, for this release: "I waive the nights for this next alpha"
  'v0.2.0-alpha.53',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.54',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.55',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.56',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.57',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.58',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.59',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.60',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.61',
  // The owner, 2026-12-21: "For what it matters, ik waive all nights for alpha releases."
  'v0.2.0-alpha.62',
];
/** A GitHub login, as GITHUB_ACTOR gives it; an app's bot ends in `[bot]`. */
const LOGIN = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}(?:\[bot\])?$/;
/**
 * What shows nothing, yet is neither whitespace nor a control or formatting
 * character: private use, unassigned, a lone surrogate, the Hangul fillers and
 * the braille blank. In a public tag they make a quote that looks empty.
 */
const BLANK = /[\p{Co}\p{Cn}\p{Cs}\u115F\u1160\u3164\uFFA0\u2800]/u;

/** What makes the text unfit for the record, one phrase each; empty when it is fit. */
export function waiverProblems(text) {
  const problems = [];
  if (!/[\p{L}\p{N}]/u.test(text.replace(new RegExp(BLANK.source, 'gu'), ''))) problems.push('says nothing: it has no letter or digit');
  if (text.length > WAIVER_MAX) problems.push(`is ${text.length} characters long, more than ${WAIVER_MAX}`);
  if (/[\n\r\u0085\u2028\u2029]/.test(text)) problems.push('is more than one line');
  else if (/[\p{Cc}\p{Cf}]/u.test(text)) problems.push('holds a control or formatting character');
  if (BLANK.test(text)) problems.push('holds a character that shows nothing');
  if (text.includes('`')) problems.push('holds a backtick');
  if (text.includes('<')) problems.push('holds a "<"');
  if (/\$[({]/.test(text)) problems.push('holds "$(" or "${"');
  if (text.includes('@')) problems.push('holds an "@"');
  return problems;
}

/** The waiver as a line quotes it: the reason in a code span, which Markdown renders as nothing but text. */
export const waivedBy = ({ reason, actor }) => `the counted nights are waived by ${actor}, in their words: \`${reason}\``;

/**
 * The waiver from the `waive_nights` input's text, the mode, the version and
 * the run's actor. `waiver` is `{ reason, actor }`, or null. `lines` is empty
 * when the text is, a note that it was given when it is taken, and a refusal
 * that does not repeat the text when it is not. Only `waiveNights` says the
 * nights are waived, once they were read and did not hold.
 */
export function readWaiver({ text, mode, actor, version }) {
  if (text === undefined || text === null || text === '') return { waiver: null, lines: [] };
  const said = String(text);
  if (!WAIVER_MODES.includes(mode)) {
    const which = ['verify', 'rehearse-tag'].includes(mode) ? `${mode} mode` : 'this mode';
    return { waiver: null, lines: [refuse('waiver', `waive_nights is set, and ${which} reads no nights: dispatch it again with waive_nights empty`)] };
  }
  if (!WAIVER_VERSIONS.includes(version)) {
    return {
      waiver: null,
      lines: [
        refuse(
          'waiver',
          `waive_nights is set, and the owner waived the nights for ${WAIVER_VERSIONS.join(', ')} only, not for this version: ` +
            'dispatch it again with waive_nights empty, or first add the version to WAIVER_VERSIONS with the owner’s words',
        ),
      ],
    };
  }
  const problems = waiverProblems(said);
  if (problems.length > 0) {
    return {
      waiver: null,
      lines: [
        refuse(
          'waiver',
          `waive_nights ${problems.join(', ')}. It is written into the tag’s message and the run’s summary, ` +
            `so it is one line of at most ${WAIVER_MAX} characters, with a letter or a digit, ` +
            'and no backtick, "<", "$(", "${", "@" or character that shows nothing. It is not repeated here',
        ),
      ],
    };
  }
  if (typeof actor !== 'string' || !LOGIN.test(actor)) {
    return { waiver: null, lines: [refuse('waiver', 'the run’s actor could not be read, and a waiver names who gave it')] };
  }
  if (actor.endsWith('[bot]')) {
    return {
      waiver: null,
      lines: [refuse('waiver', 'the run’s actor is an app’s bot, and the tag would credit the owner’s words to it: the owner dispatches a waiver from their own account')],
    };
  }
  const waiver = { reason: said.trim(), actor };
  return {
    waiver,
    lines: [
      note(
        'waiver',
        `a waiver of the counted nights is given by ${actor}, in their words: \`${waiver.reason}\`. The nights are still read: ` +
          'if they hold it is not used, and if not, their refusals are notes. It waives nothing else (docs/release.md, “When the owner waives the nights”)',
      ),
    ],
  };
}

/**
 * The nights' verdict under a waiver. With none, it is returned as it is.
 * Nights that hold are kept, with a note that the waiver was not used.
 * Nights that do not hold: the verdict is `waived`, each refusal becomes a
 * note, the first line quotes the waiver, and there is no proof of nights.
 */
export function waiveNights(nights, waiver) {
  if (!waiver) return nights;
  if (nights.verdict === 'pass') {
    return { ...nights, waived: false, lines: [...nights.lines, note('nights', 'the nights hold, so the waiver was not used')] };
  }
  return {
    ...nights,
    verdict: 'waived',
    waived: true,
    proof: '',
    lines: [
      note('nights', `the refusals below are notes in this run: ${waivedBy(waiver)}`),
      ...nights.lines.map((l) => (l.kind === 'refuse' ? note('nights', `waived: ${l.sentence}`) : l)),
    ],
  };
}

/** Every run's earlier attempts, for the runs that have them. */
async function earlierAttempts(client, runs) {
  const attempts = {};
  for (const run of runs) {
    for (let n = 1; n < (run.run_attempt ?? 1); n += 1) {
      const a = await client.get(`actions/runs/${run.id}/attempts/${n}`, { allow404: true });
      if (a) (attempts[String(run.id)] ??= []).push(a);
    }
  }
  return attempts;
}

/** When a commit reached main: its committer date, which GitHub sets when it merges. */
export async function mergedAtOf(client, commit) {
  const c = await client.get(`commits/${commit}`, { allow404: true });
  return c?.commit?.committer?.date ?? null;
}

/**
 * The rule read from the API, for `commit`, or for the commit the nights
 * pick when `commit` is null. `commit` in the answer is the one evaluated.
 */
export async function readNights(client, { commit = null, now = new Date() } = {}) {
  const runs = async (workflow, perPage) =>
    (await client.get(`actions/workflows/${workflow}/runs?event=schedule&branch=main&per_page=${perPage}`)).workflow_runs ?? [];
  const managedRuns = await runs(COUNTED.managed.workflow, 30);
  const applianceRuns = await runs(COUNTED.appliance.workflow, 40);
  const candidate = commit ?? pickCommit(managedRuns, now);
  if (!candidate) {
    return {
      commit: null,
      verdict: 'refuse',
      lines: [refuse('nights', `no two completed scheduled ${COUNTED.managed.name} runs on main to pick a commit from`)],
      managed: [],
      appliance: [],
      proof: '',
    };
  }
  const attempts = await earlierAttempts(
    client,
    [...managedRuns, ...applianceRuns].filter((r) => (r.run_attempt ?? 1) > 1),
  );
  const mergedAt = await mergedAtOf(client, candidate);
  return { commit: candidate, ...countNights({ managedRuns, applianceRuns, attempts, commit: candidate, mergedAt, now }) };
}

async function main(argv) {
  const at = argv.indexOf('--commit');
  const commit = at >= 0 ? argv[at + 1] : null;
  if (!commit && !argv.includes('--pick')) {
    console.error('usage: node scripts/release-nights.mjs --commit <sha> | --pick');
    return 2;
  }
  const verdict = await readNights(github(), { commit });
  report(verdict.lines);
  if (argv.includes('--pick') && verdict.verdict === 'pass') console.log(`picked ${verdict.commit}`);
  return verdict.verdict === 'pass' ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => (process.exitCode = code),
    (err) => {
      console.log(`refuse nights: the record could not be read: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    },
  );
}
