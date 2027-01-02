// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE state vocabulary, one chip (workplan 0035 T1).
 *
 * Before this component the same underlying facts rendered as four dialects:
 * RunsPanel said "Succeeded" where the live strip said "Completed" for the
 * same idea, and the lifecycle words (`active`/`paused`/`cutover`/`done`)
 * leaked RAW — untranslated enum values in the gray corners of QueueScreen,
 * Confirm, and the hub, and `{invoice.status}` verbatim on Billing. The
 * canonical table below is the whole fix: one word per state per entity, in
 * BOTH languages (the dictionary's `state.*`, `runs.status.*`,
 * `confirm.state.*`, `decisionStatus.*` families), one colour per state, and
 * the text is always the signal — colour never carries meaning alone.
 *
 * ## The prose boundary (the rule, written down — ADR-0024)
 *
 * Two kinds of words render on these screens, and only one belongs here:
 *
 * - **Client states** — enum values the CLIENT chooses how to present:
 *   mapping lifecycle, domain pass state, run status, decision status,
 *   invoice status. These are translated and unified, and they render
 *   through this component. Different entities MAY keep different words
 *   (run `success` → "Succeeded", domain `completed` → "Completed"); what
 *   is banned is same-entity drift and unchosen raw enums.
 * - **Server tokens and prose** — verification statuses (`PASS`/`FAIL`),
 *   evidence words (`reported`/`trashed`/`inferred`), refusal/effect prose,
 *   error text. These are the server's own claims and never render through
 *   this component. The prose renders VERBATIM; a token is shown as the
 *   client's word with the token kept in its title (apps/web/src/i18n/
 *   GLOSSARY.md, the owner, 2026-10-18). If you are about to add a PASS
 *   entry to the table below, stop — that word is a finding, not a state.
 *
 * Each call site names its entity, which types the accepted states — a
 * server-vocabulary word does not compile.
 */
import React from 'react';
import type { ChipStage } from '../services/stage-line.ts';
import { useT } from '../i18n/index.tsx';
import type { StringKey } from '../i18n/index.tsx';
import { usePersonsPage } from './persons-page.tsx';

type Tone = 'gray' | 'muted' | 'blue' | 'green' | 'emerald' | 'yellow' | 'red' | 'void';

const TONE_CLASS: Record<Tone, string> = {
  gray: 'bg-gray-100 text-gray-700',
  muted: 'bg-gray-100 text-gray-500',
  // Sky, not the app's blue: blue is the site's teal since the app took the
  // paper and teal (2026-10-05), and a copying phase must not look like
  // green's *Kept in step*, nor like a button.
  blue: 'bg-sky-100 text-sky-800',
  green: 'bg-green-100 text-green-800',
  emerald: 'bg-emerald-100 text-emerald-800',
  yellow: 'bg-yellow-100 text-yellow-800',
  red: 'bg-red-100 text-red-800',
  void: 'bg-gray-100 text-gray-500 line-through',
};

/** The canonical state table — EN and NL columns live in the dictionary
 *  under the keys named here. Exported for the vocabulary tests. */
export const STATE_TABLE = {
  /** mailbox_mapping lifecycle (the DB CHECK's five words).
   *
   *  `continuous` is BLUE rather than the green `active` wears, and the
   *  choice is about what the reader has to tell apart. Both run; only one
   *  ends. Blue is already this table's colour for "past the copying phase"
   *  (`cutover`), which is exactly where a continuous lane sits — it is
   *  entered after cutover and never leaves on its own. Painting it green
   *  would make the migration that stops and the one that does not look
   *  identical on a list of twenty. */
  lifecycle: {
    active: { key: 'state.lifecycle.active', tone: 'green' },
    paused: { key: 'state.lifecycle.paused', tone: 'yellow' },
    cutover: { key: 'state.lifecycle.cutover', tone: 'blue' },
    done: { key: 'state.lifecycle.done', tone: 'emerald' },
    continuous: { key: 'state.lifecycle.continuous', tone: 'blue' },
  },
  /** Where a migration is, in a person's words (workplan 0154 T1 (a)),
   *  from `stageOf` in shared. The lifecycle above stays the operator's.
   *
   *  The colours follow the lifecycle's where the two meet: paused is
   *  yellow, the copying phases blue, and the ends emerald. *Kept in step*
   *  is the green of a lane that runs. *Not started* is grey, because
   *  nothing is wrong with it. *Failed* is the pass's own word and red, from
   *  the table below: the card on the migration's page says it already.
   *
   *  *Needs you* is no stage of the server's. It is the chip of a `failed`
   *  stage whose only cause is a sign-in that ended (`chipOf`; workplan 0189
   *  T2, the owner, 2026-12-27), in the yellow of what is held and waits. */
  stage: {
    not_started: { key: 'state.stage.not_started', tone: 'gray' },
    failed: { key: 'confirm.state.failed', tone: 'red' },
    needs_you: { key: 'state.stage.needs_you', tone: 'yellow' },
    paused: { key: 'state.stage.paused', tone: 'yellow' },
    // Nor is this one (workplan 0190 T7): a migration that starts over is paused, and that word would have the reader press *Start*.
    starting_over: { key: 'state.stage.starting_over', tone: 'yellow' },
    copying: { key: 'state.stage.copying', tone: 'blue' },
    kept_in_step: { key: 'state.stage.kept_in_step', tone: 'green' },
    ready_to_switch: { key: 'state.stage.ready_to_switch', tone: 'emerald' },
    switching: { key: 'state.stage.switching', tone: 'blue' },
    done: { key: 'state.stage.done', tone: 'emerald' },
  },
  /** Per-domain pass state (migration_status.state).
   *
   *  `stopped` is YELLOW, the colour of a paused migration, and never the
   *  muted grey `skipped` wears (0125 T7). Both are switched off, but a
   *  stopped data type has copies on the target that no longer follow the
   *  source, and grey is the colour this table gives to what needs nothing. */
  domain: {
    pending: { key: 'confirm.state.pending', tone: 'gray' },
    in_progress: { key: 'confirm.state.in_progress', tone: 'blue' },
    completed: { key: 'confirm.state.completed', tone: 'green' },
    failed: { key: 'confirm.state.failed', tone: 'red' },
    skipped: { key: 'confirm.state.skipped', tone: 'muted' },
    stopped: { key: 'confirm.state.stopped', tone: 'yellow' },
  },
  /** Run status (RunReport.status). `success` keeps "Succeeded".
   *
   *  `cut_off` is no status of the server's: a run whose process ended before
   *  it was done is stored as `failed`, and the report says beside it that it
   *  was cut off (`RunReport.cutOff`). Its word is not *Failed* (GLOSSARY.md),
   *  and it is grey: nothing the reader can act on went wrong. */
  run: {
    pending: { key: 'runs.status.pending', tone: 'gray' },
    running: { key: 'runs.status.running', tone: 'blue' },
    success: { key: 'runs.status.success', tone: 'green' },
    failed: { key: 'runs.status.failed', tone: 'red' },
    cancelled: { key: 'runs.status.cancelled', tone: 'muted' },
    cut_off: { key: 'runs.status.cutOff', tone: 'gray' },
  },
  /** §11.1 decision status. Dismissed is set-aside, not rejected — gray,
   *  not the green the old hand-rolled chip gave every answered state. */
  decision: {
    resolved: { key: 'decisionStatus.resolved', tone: 'green' },
    auto_resolved: { key: 'decisionStatus.auto_resolved', tone: 'green' },
    dismissed: { key: 'decisionStatus.dismissed', tone: 'muted' },
  },
  /** Grant-link state (workplan 0108, derived by `linkState` rather than
   *  stored, so one definition serves every surface).
   *
   *  `expired` is YELLOW and never `void`, which is the one deliberate
   *  departure from how this table treats endings elsewhere. A link only
   *  reads as expired when it was never used — somebody was asked and never
   *  managed to answer — and greying that away hides the single row on the
   *  screen that wants the owner to do something (re-issue). `used` is the
   *  ending that actually finished, and `revoked` is the owner's own
   *  decision, so those two are the quiet ones. */
  link: {
    live: { key: 'state.link.live', tone: 'green' },
    used: { key: 'state.link.used', tone: 'emerald' },
    revoked: { key: 'state.link.revoked', tone: 'muted' },
    expired: { key: 'state.link.expired', tone: 'yellow' },
  },
  /** Invoice status (the DB enum — Mollie's words, workplan 0039).
   *  Overdue is the one demanding action. */
  invoice: {
    draft: { key: 'state.invoice.draft', tone: 'gray' },
    sent: { key: 'state.invoice.sent', tone: 'blue' },
    paid: { key: 'state.invoice.paid', tone: 'green' },
    overdue: { key: 'state.invoice.overdue', tone: 'red' },
    void: { key: 'state.invoice.void', tone: 'void' },
  },
} as const satisfies Record<string, Record<string, { key: StringKey; tone: Tone }>>;

export type StateEntity = keyof typeof STATE_TABLE;
export type StateOf<E extends StateEntity> = keyof (typeof STATE_TABLE)[E] & string;

/**
 * A STAGE IN A PERSON'S OWN WORDS (workplan 0176 D14 (a), the owner,
 * 2026-11-26; `GLOSSARY.md`'s Stage row). On a person's own page a stage has a
 * word of its own: *Ligt stil* where the member reads *Gepauzeerd*, about
 * the same numbers. The member read *Wordt gemigreerd* where a person read
 * *Wordt gekopieerd* until workplan 0189 T8, and both read *Wordt gekopieerd*
 * now. Total, so a new stage says nothing on that page until it has a
 * person's word too. The colours are the table's.
 */
export const PERSON_STAGE_KEY: Readonly<Record<ChipStage, StringKey>> = {
  not_started: 'view.person.stage.not_started',
  // A person's page says what happened in a line of its own (*renew*, below the
  // title); its chip says that nothing is being copied now, in its own words.
  failed: 'view.person.stage.paused',
  // Their page is given the server's stage, which is `failed` for this too.
  needs_you: 'view.person.stage.paused',
  starting_over: 'view.person.stage.paused',
  paused: 'view.person.stage.paused',
  copying: 'view.person.stage.copying',
  kept_in_step: 'view.person.stage.kept_in_step',
  ready_to_switch: 'view.person.stage.ready_to_switch',
  switching: 'view.person.stage.switching',
  done: 'view.person.stage.done',
};

function StateChip<E extends StateEntity>({
  entity,
  state,
}: {
  entity: E;
  state: StateOf<E>;
}): React.ReactElement {
  const t = useT();
  // A person's own page: its own words for a stage, and 16 pixels at the
  // least (workplan 0176 D14, T9). The member's screens are unchanged.
  const personsPage = usePersonsPage() !== null;
  const size = personsPage ? 'px-2.5 py-1 text-base' : 'px-2 py-0.5 text-xs';
  const entry = (STATE_TABLE[entity] as Record<string, { key: StringKey; tone: Tone }>)[state];
  if (!entry) {
    // Defensive only — the types make this unreachable from checked call
    // sites. An unknown value renders raw and neutral rather than crashing
    // a screen over a word (hard rule 9's spirit: show what arrived).
    return (
      <span className={`inline-block rounded font-medium ${size} ${TONE_CLASS.gray}`}>
        {state}
      </span>
    );
  }
  const key = personsPage && entity === 'stage' ? PERSON_STAGE_KEY[state as ChipStage] : entry.key;
  return (
    <span
      className={`inline-block rounded font-medium ${size} ${TONE_CLASS[entry.tone]}`}
    >
      {t(key)}
    </span>
  );
}

export default StateChip;
