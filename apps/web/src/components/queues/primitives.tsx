// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Shared pieces for the three decision-queue screens (ADR-0026).
 *
 * The queues differ in what they list and what can be done about each item, but
 * they are the same kind of screen: a per-mapping list of things waiting on a
 * person, with what it means and what can be done about it. Kept together so
 * the three cannot drift into three different idioms for the same idea.
 */

import React from 'react';
import { AlertCircle, AlertTriangle, Check, Info, Loader2, Trash2 } from 'lucide-react';
import { decisionEffectText, queueGuidance, type ApplyReceipt, type DecisionEffectFields, type DeletionEvidence, type GuidedQueue, type MappingLifecycle, withoutEither } from '@openmig/shared';
import { useLocale, useT } from '../../i18n/index.tsx';
import type { StringKey } from '../../i18n/index.tsx';
import { confirmGuard } from './confirm-guard.ts';

// Client-authored strings here go through the dictionary (workplan 0024 T2);
// SERVER prose (refusal reasons, effects) renders verbatim as ever —
// translating it is drift (rule 2/ADR-0026). The queues' guidance is the
// customer's version from @openmig/shared, in both languages (the owner,
// 2026-10-18); the operator's stays on the API. What a press did is the
// server's too, which says it in both languages (`ServedEffect`).

const DOMAIN_KEY: Record<string, StringKey> = {
  email: 'domain.email',
  calendar: 'domain.calendar',
  contact: 'domain.contact',
  file: 'domain.file',
  task: 'domain.task',
};

export const DomainTag: React.FC<{ domain: string }> = ({ domain }) => {
  const t = useT();
  const key = DOMAIN_KEY[domain];
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
      {key ? t(key) : domain}
    </span>
  );
};

/**
 * The natural-key hash, shortened, and folded under *ID* (0154 T6).
 *
 * Shortened for reading, never for use: the full value is the handle every
 * action posts, and it stays in the `title` so an operator can copy it into a
 * ticket. §17 is why the KEY never travels in its place — it is a Message-ID,
 * an iCal UID or a file path — and why a row names its item only by what the
 * ledger already holds for it (`displayName`, read by `nameOnRow`).
 *
 * Folded because nobody recognises an item by twelve hex digits: the row
 * says what it is and where, and the digits are for a support ticket.
 */
export const HashChip: React.FC<{ hash: string }> = ({ hash }) => {
  const t = useT();
  return (
    <details className="text-xs text-gray-500">
      {/* Padded to a target a finger can hit (at least 24 px tall); the
          negative margin keeps the word where it was. Left a list item, the
          display that draws the fold's triangle: inline-block hid it. */}
      <summary className="cursor-pointer select-none py-1 px-1 -mx-1">{t('queue.itemId')}</summary>
      <code className="font-mono" title={hash}>
        {hash.slice(0, 12)}
      </code>
    </details>
  );
};

/**
 * How we know an item is gone — the field ADR-0024 says to read first.
 *
 * Coloured by what it LICENSES, not by severity: the two positive kinds share
 * one treatment because they are believed on sight and may be acted on, and
 * `inferred` gets a visibly different one because it may not, however long it
 * has been missing. Someone scanning this list should be able to see which
 * items could ever have an apply button without reading a word.
 *
 * THE WORD IS THE CLIENT'S, THE TOKEN STAYS IN THE TITLE (the owner,
 * 2026-10-18). The chip said the server's token, *reported*, *trashed* or
 * *inferred*, in English on a Dutch screen. It says the client's word now,
 * and the token closes the title, the way a refused receipt's code follows its
 * reason (`ReceiptStatus`), so a support thread can still quote it. The API
 * and its downloads keep the token.
 */
const EVIDENCE_WORDS: Record<DeletionEvidence, { word: StringKey; title: StringKey }> = {
  reported: { word: 'evidence.reported', title: 'evidence.reported.title' },
  trashed: { word: 'evidence.trashed', title: 'evidence.trashed.title' },
  inferred: { word: 'evidence.inferred', title: 'evidence.inferred.title' },
};

export const EvidenceBadge: React.FC<{ evidence: DeletionEvidence }> = ({ evidence }) => {
  const t = useT();
  const style =
    evidence === 'inferred'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-emerald-50 text-emerald-800 border-emerald-200';
  const words = EVIDENCE_WORDS[evidence];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${style}`}
      title={`${t(words.title)} (${evidence})`}
    >
      {t(words.word)}
    </span>
  );
};

/**
 * Shown above a finished migration's queues, in place of nagging. In the
 * reader's language (the owner, 2027-01-01): the server's sentence,
 * `REPORTING_CLOSED`, is English alone, and a Dutch page printed it as it came.
 * It stays what says THAT a migration is finished.
 */
export const ClosedBanner: React.FC = () => {
  const t = useT();
  return (
    <div className="flex items-start gap-2 p-3 mb-4 rounded-lg bg-gray-100 text-gray-700 text-sm">
      <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
      <span>{t('queue.reportingClosed')}</span>
    </div>
  );
};

/**
 * What a queue means and what can be done about it, in the reader's language.
 *
 * It showed the server's `whatThisMeans` and `howToResolve` verbatim, which
 * are the operator's: `POST /mappings/{mappingId}/moves/…/keep` and
 * `toNaturalKeyHash`, in English under a Dutch heading (the UX sweep,
 * 2026-10-17). The owner chose words for the person reading it (2026-10-18):
 * they live in `@openmig/shared` (`queue-guidance.ts`), English and Dutch
 * beside each other, the way `DELETE_BY_HAND_WARNING_NL` does, and this only
 * PICKS the language, never rephrases. The API keeps serving the operator's.
 *
 * Each option is said as one line, the button's name and then what it does,
 * so the reader finds the button the sentence is about.
 */
export const GuidancePanel: React.FC<{ queue: GuidedQueue }> = ({ queue }) => {
  const { locale, t } = useLocale();
  const guidance = queueGuidance(queue, locale);
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-gray-600 hover:text-gray-900">
        {t('guidance.summary')}
      </summary>
      <div className="mt-2 p-4 rounded-lg bg-gray-50 space-y-2">
        {guidance.meaning && <p className="text-gray-800">{guidance.meaning}</p>}
        <dl className="space-y-2">
          {guidance.options.map((option) => (
            <div key={option.label}>
              <dt className="inline font-medium text-gray-900">{option.label}:</dt>{' '}
              <dd className="inline text-gray-700">{option.text}</dd>
            </div>
          ))}
        </dl>
        {guidance.closing && <p className="text-gray-700">{guidance.closing}</p>}
      </div>
    </details>
  );
};

/**
 * A path that breaks at its slashes on a narrow screen.
 *
 * Each part stays a text node directly under the caller's element, so the
 * path still reads, and is still found, as one text (`INBOX/Projects`); the
 * `<wbr>` after each slash only says where a line may end.
 */
/**
 * A file's place, as its folder and its name, from the top of the drive:
 * `/Docs/report.pdf`, and `/report.pdf` for a file at the top, whose folder
 * alone read `/` beside a hash (found 2026-11-19). The folder is a row's
 * `collection`, root-relative and `/` at the root; the name is its
 * `displayName`.
 */
export const fileAt = (folder: string, name: string): string => {
  const inside = withoutEither(folder, '/');
  return inside === '' ? `/${name}` : `/${inside}/${name}`;
};

export const PathText: React.FC<{ path: string }> = ({ path }) => (
  <>
    {path.split('/').map((part, i) => (
      <React.Fragment key={i}>
        {i > 0 && (
          <>
            /<wbr />
          </>
        )}
        {part}
      </React.Fragment>
    ))}
  </>
);

export const QueueSection: React.FC<{
  title: string;
  count: number;
  /** Shown when the section is empty, instead of an empty list. */
  empty: string;
  /**
   * What is said above the rows: a hint, a line explaining them, a button for
   * all of them. Never inside the list, which holds its rows only (axe
   * 'list'), and only when there are rows to say it about.
   */
  lead?: React.ReactNode;
  /**
   * What stands under the rows, and is drawn with or without them: an answer
   * for all of them that is final, which a reader meets after the rows it is
   * about and not before (workplan 0189 T14, finding F17).
   */
  after?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, count, empty, lead, after, children }) => (
  <div className="mb-6" data-queue-section>
    {/* Takes focus when the last row with buttons was answered (`RowAnswer`). */}
    <h4
      tabIndex={-1}
      className="text-sm font-semibold text-gray-900 mb-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
    >
      {title} <span className="text-gray-500 font-normal">({count})</span>
    </h4>
    {/* A lead that has nothing to say right now takes no room. */}
    {count > 0 && lead !== undefined && <div className="mb-2 empty:hidden">{lead}</div>}
    {count === 0 ? (
      <p className="text-sm text-gray-500">{empty}</p>
    ) : (
      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg">{children}</ul>
    )}
    {after !== undefined && <div className="mt-3 empty:hidden">{after}</div>}
  </div>
);

export const ItemRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">{children}</li>
);

/**
 * WORKING, AND STILL IN FOCUS (workplan 0189 T17, finding F35). A button that
 * is `disabled` loses the focus it had, in every browser, and the person who
 * pressed it with a keyboard is at the top of the page. So a press that is on
 * its way is said with `aria-disabled`, drawn pale as before, and the button
 * itself is what ignores a second press.
 */
const whileWorking = (pending: boolean | undefined) => (pending ? ({ 'aria-disabled': true } as const) : {});

export const ActionButton: React.FC<{
  onClick: () => void;
  pending?: boolean;
  title?: string;
  children: React.ReactNode;
}> = ({ onClick, pending, title, children }) => (
  <button
    onClick={() => {
      if (!pending) onClick();
    }}
    {...whileWorking(pending)}
    title={title}
    className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded border border-gray-300 text-gray-700 hover:bg-gray-50 aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
  >
    {pending && <Loader2 className="w-3 h-3 animate-spin" />}
    {children}
  </button>
);

export { CONFIRM_GUARD_MS } from './confirm-guard.ts';

/**
 * The apply button, which is not like the others.
 *
 * Two-step by construction: the first click arms it and the second does it.
 * Not a modal, because a modal trains people to click through — this makes the
 * consequence appear only after somebody has already chosen once, in the place
 * their cursor already is, and it is taken back when they walk away.
 *
 * THE QUESTION WAITS FOR THE PERSON (workplan 0189 T17, finding F35). It took
 * itself back after five seconds, which is less than some people need to read
 * the new label and press again, and nothing made that longer (WCAG 2.2.1).
 * Walking away is now what the person does: leaving the button, Escape, a
 * press anywhere else, or the tab going out of sight. The press elsewhere is
 * for a phone, where a tap gives a button no focus to lose.
 *
 * The label changes on a button that keeps focus, and a screen reader says
 * nothing of that by itself. The question is said in a line beside it.
 *
 * THE ARMING AND THE DRESSING ARE DIFFERENT QUESTIONS, and conflating them
 * put a red button with a **trash can on it** under "create a share" — which
 * the owner read, correctly, as a delete. The ceremony is owed by anything
 * hard to take back; the red and the bin are owed only by what destroys. A
 * share is outward-facing and cannot be unsent, so it keeps the two presses
 * and loses the funeral.
 *
 * `tone` picks the dressing, `icon` the glyph. `DestructiveButton` below is
 * the destructive preset, so every caller that really does destroy something
 * reads exactly as it did.
 *
 * A DOUBLE CLICK IS ONE DECISION, NOT TWO (workplan 0173 T0). The second
 * click of a double click (`event.detail > 1`) and any click within
 * `CONFIRM_GUARD_MS` of arming are ignored, as *Delete N* in `DeleteAllPanel`
 * does since 2026-11-21. Since alpha.21 these two presses are the only
 * consent a delete by hand asks for (ADR-0024, amended 2026-11-25: no switch
 * to turn on first), and a double click used to be both.
 */
export const ConfirmButton: React.FC<{
  onClick: () => void;
  pending?: boolean;
  label: string;
  armedLabel: string;
  tone?: 'destructive' | 'outward';
  icon?: React.ReactNode;
  /** Told at the first press, the one that only arms it (workplan 0189 T14). */
  onArm?: () => void;
}> = ({ onClick, pending, label, armedLabel, tone = 'destructive', icon, onArm }) => {
  const [armed, setArmed] = React.useState(false);
  const armedAt = React.useRef(0);
  const button = React.useRef<HTMLButtonElement>(null);

  // Taken back by a press anywhere else, and when the tab goes out of sight.
  React.useEffect(() => {
    if (!armed) return;
    const elsewhere = (event: PointerEvent) => {
      if (event.target instanceof Node && button.current?.contains(event.target)) return;
      setArmed(false);
    };
    const outOfSight = () => {
      if (document.visibilityState === 'hidden') setArmed(false);
    };
    document.addEventListener('pointerdown', elsewhere, true);
    document.addEventListener('visibilitychange', outOfSight);
    return () => {
      document.removeEventListener('pointerdown', elsewhere, true);
      document.removeEventListener('visibilitychange', outOfSight);
    };
  }, [armed]);

  // ANSWERED, SO IT ASKS AGAIN (workplan 0189 T17, F35). A press that is
  // refused can leave its button where it was, with focus (the sharing
  // checklist). It stood there with its question still asked, and the next
  // press would have acted at once.
  const wasPending = React.useRef(false);
  React.useEffect(() => {
    if (wasPending.current && !pending) setArmed(false);
    wasPending.current = Boolean(pending);
  }, [pending]);

  const dressing =
    tone === 'destructive'
      ? armed
        ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
        : 'border-red-300 text-red-700 hover:bg-red-50'
      : armed
        ? 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800'
        : 'border-sky-300 text-sky-800 hover:bg-sky-50';

  return (
    <>
      <button
        ref={button}
        onClick={(event) => {
          // Working: neither asked nor done again (`whileWorking`).
          if (pending) return;
          if (!armed) {
            armedAt.current = Date.now();
            setArmed(true);
            onArm?.();
            return;
          }
          if (event.detail > 1 || Date.now() - armedAt.current < confirmGuard.ms) return;
          onClick();
        }}
        onBlur={() => setArmed(false)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && armed) setArmed(false);
        }}
        {...whileWorking(pending)}
        className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded border aria-disabled:opacity-50 ${dressing}`}
      >
        {pending ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          (icon ?? <Trash2 className="w-3 h-3" />)
        )}
        {armed ? armedLabel : label}
      </button>
      {/* There from the start and empty, so that what is put in it is said. */}
      <span aria-live="polite" className="sr-only">
        {armed ? armedLabel : ''}
      </span>
    </>
  );
};

/** The destructive preset: red, a bin, and two presses. */
export const DestructiveButton: React.FC<{
  onClick: () => void;
  pending?: boolean;
  label: string;
  armedLabel: string;
  onArm?: () => void;
}> = (props) => <ConfirmButton {...props} tone="destructive" />;

/**
 * Why some rows of a queue have no remove button (2026-10-05): their data type
 * is past its cutover, the old system no longer decides what exists, and the
 * server refuses such an apply (`after_cutover`). Said once, above the rows,
 * naming only the data types of rows that would otherwise have offered one
 * (`withheld`), so a migration past its cutover with nothing waiting says
 * nothing; the rows themselves simply offer none, as an inferred deletion
 * offers none. The owner, asked whether such a press should be refused:
 * "Refuse after cutover (Recommended)".
 */
/**
 * WHERE A ROW'S BUTTONS STAND, AND WHAT A PRESS DID ONCE THEY ARE GONE
 * (workplan 0189 T17, finding F35).
 *
 * A press on a row takes its buttons away and draws what it did in their
 * place. Focus was on a button that went, so it fell to the top of the page,
 * and what the press did was plain text that no screen reader said.
 *
 * - **The line is there from the start, empty.** A screen reader says what is
 *   put into a line it already knew (`role="status"`), and not a line that
 *   arrives with its words. It is a status line from the row's own press on,
 *   which is before the answer comes. A row that *Delete all of these* or
 *   *Keep all copies* answers says nothing by itself: that run has one line
 *   of its own for all of them (`DeleteAllPanel`).
 * - **An answer that takes the row off the list** (`leaves`) moves focus on:
 *   to the next row that still has buttons, else the one before, else the
 *   list's heading. The list is read again a moment later and the row goes,
 *   and focus is then somewhere that stays.
 * - **Focus goes to a row's buttons as a group, named after their item**
 *   (`about`), and not to the first button. A key held down would otherwise
 *   answer row after row, and some of these answers are final.
 * - **An answer that keeps the row**, a refusal, takes focus itself: it is
 *   what there is to read, and the row has no button left. So does a removal
 *   that was queued. Once it is done the row leaves, and focus moves on then.
 * - **Only for the row that was pressed, while the person is still there.** A
 *   row answered by *Keep all copies*, or after its person went on to
 *   something else, moves nothing.
 */
export const RowAnswer: React.FC<{
  /** The row's item, by its name: what a screen reader says on reaching its buttons. */
  about: string;
  /** What a press did, drawn where the buttons stood. Null while they stand. */
  said: React.ReactNode | null;
  /** The answer takes the row off the list once the list is read again. */
  leaves: boolean;
  /** What stands there without a press and is not a button: a decision made earlier. */
  decided?: React.ReactNode;
  /** The row's buttons, or nothing for a row that offers none. */
  children?: React.ReactNode;
}> = ({ about, said, leaves, decided, children }) => {
  const slot = React.useRef<HTMLDivElement>(null);
  const line = React.useRef<HTMLSpanElement>(null);
  /** A press was made in this row, and its person has not gone on since. */
  const pressedHere = React.useRef(false);
  /** A press was made in this row at all: from then on its line is one that is said. */
  const [pressed, setPressed] = React.useState(false);
  const answered = said !== null;

  /** On to the next row that still has buttons, else the one before, else the list's heading. */
  const handFocusOn = React.useCallback(() => {
    const row = slot.current?.closest('li');
    const buttonsOf = (li: Element | null | undefined) => li?.querySelector<HTMLElement>('[data-row-buttons]') ?? null;
    let next = row?.nextElementSibling;
    while (next && !buttonsOf(next)) next = next.nextElementSibling;
    let before = row?.previousElementSibling;
    while (before && !buttonsOf(before)) before = before.previousElementSibling;
    (buttonsOf(next) ?? buttonsOf(before) ?? row?.closest('[data-queue-section]')?.querySelector<HTMLElement>('h4'))?.focus();
  }, []);
  /**
   * Focus is still in this row, on its working button or on what it said. Or
   * the press was this row's and focus is nowhere: a phone, and Safari on a
   * desk, give a pressed button none. Focus on anything else is a person who
   * has gone on, and nothing is taken from them.
   */
  const stillHere = () => {
    const active = document.activeElement;
    if (slot.current?.contains(active)) return true;
    return pressedHere.current && (active === null || active === document.body);
  };

  React.useEffect(() => {
    if (!answered) return;
    // A removal that was queued says so first, and takes the row off the list
    // later: then focus is on its line, and moves on from there.
    const here = stillHere();
    pressedHere.current = false;
    if (!here) return;
    if (leaves) handFocusOn();
    else line.current?.focus();
  }, [answered, leaves, handFocusOn]);

  // The row goes with its person still on it: the answer and the list read
  // again landed in one go, or the list was read again in between. A layout
  // effect's ending, because the row is still in the page then, beside the
  // rows that stay.
  React.useLayoutEffect(
    () => () => {
      if (stillHere()) handFocusOn();
    },
    [handFocusOn],
  );

  const focusRing = 'rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';
  return (
    <div
      ref={slot}
      className="flex items-center gap-2 ml-auto"
      onClickCapture={() => {
        pressedHere.current = true;
        setPressed(true);
      }}
    >
      {/* Empty, it takes no room: its own gap is taken back. */}
      <span ref={line} role={pressed ? 'status' : undefined} tabIndex={-1} className={`inline-flex empty:-mr-2 ${focusRing}`}>
        {said}
      </span>
      {!answered &&
        (decided ??
          (children !== undefined && children !== null && children !== false && (
            <span
              data-row-buttons
              role="group"
              aria-label={about}
              tabIndex={-1}
              className={`inline-flex items-center gap-2 ${focusRing}`}
            >
              {children}
            </span>
          )))}
    </div>
  );
};

export const AfterCutoverNote: React.FC<{ withheld: readonly { domain: string }[] }> = ({ withheld }) => {
  const t = useT();
  const dataTypes = [...new Set(withheld.map((row) => row.domain))];
  if (dataTypes.length === 0) return null;
  const named = dataTypes.map((domain) => {
    const key = DOMAIN_KEY[domain];
    return key ? t(key) : domain;
  });
  return <p className="mb-3 text-sm text-gray-600">{t('queue.afterCutover', { dataTypes: named.join(', ') })}</p>;
};

/**
 * A decision that went through, shown where the buttons were. `lang` marks a
 * line in another language than the page's, so a screen reader reads it as
 * that language.
 */
export const Resolved: React.FC<{ effect: string; lang?: string }> = ({ effect, lang }) => (
  <span className="inline-flex items-start gap-1 text-xs text-emerald-700" lang={lang}>
    <Check className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
    {effect}
  </span>
);

/** Both halves of an answer's line, and nothing else of the answer. */
export const servedOf = ({ effect, effectNl }: Partial<DecisionEffectFields>): Partial<DecisionEffectFields> => ({
  effect,
  effectNl,
});

/**
 * What a press just did, in the server's words (workplan 0159 §6 item 18).
 *
 * Both editions say it in English as `effect` and in Dutch as `effectNl`,
 * from `QUEUE_EFFECTS` in `@openmig/shared`, and the row says the half in its
 * reader's language with the Decisions page's own helper
 * (`decisionEffectText`). From a server that sent no Dutch it says the
 * English as served, marked `lang="en"`. Nothing served, nothing said.
 */
export const ServedEffect: React.FC<{ served: Partial<DecisionEffectFields> }> = ({ served }) => {
  const { locale } = useLocale();
  const said = decisionEffectText(served, locale);
  if (!said) return null;
  return <Resolved effect={said.text} lang={said.lang !== locale ? said.lang : undefined} />;
};

/**
 * A refusal, shown where the buttons were.
 *
 * Amber rather than red, and kept alongside the item rather than raised as an
 * error: the gates refusing is the product working correctly, and the operator
 * needs to read why, not be told something broke.
 */
export const Refused: React.FC<{ text: string }> = ({ text }) => (
  <span className="inline-flex items-start gap-1 text-xs text-amber-800">
    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
    {text}
  </span>
);

/**
 * A job failure, which is NOT a refusal (workplan 0019 T2, hard rule 9).
 *
 * `Refused` is amber and carries the gates' own words — the product working.
 * This is red and carries the error, because the removal job CRASHED and
 * nobody knows the item's fate until someone looks. Softening one into the
 * other would either dress a failure up as an answer or bury an answer in an
 * error style nobody reads calmly.
 */
export const JobFailed: React.FC<{ error: string }> = ({ error }) => {
  const t = useT();
  return (
    <span className="inline-flex items-start gap-1 text-xs text-red-700">
      <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
      {t('receipt.failedPrefix')} {error}
    </span>
  );
};

/**
 * One apply receipt's lifecycle, rendered without softening (workplan 0019 T2).
 *
 * The managed edition's "apply" is queued → terminal, and every terminal state
 * keeps its own character: `applied` says how final the removal was (`binned`
 * targets may still hold a copy — reported, never inferred), `refused` renders
 * the gates' code and prose verbatim, `failed` is a failure with its reason.
 */
export const ReceiptStatus: React.FC<{ receipt: ApplyReceipt }> = ({ receipt }) => {
  const t = useT();
  switch (receipt.state) {
    case 'queued':
    case 'none':
      return (
        <span className="inline-flex items-start gap-1 text-xs text-gray-600">
          <Loader2 className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 animate-spin" />
          {t('receipt.queued')}
        </span>
      );
    case 'applied':
      return (
        <Resolved
          effect={
            receipt.kind === 'binned'
              ? t('receipt.applied.binned')
              : receipt.kind === 'deleted'
                ? t('receipt.applied.deleted')
                : t('receipt.applied.unknown')
          }
        />
      );
    // Refusals render the gates' code + prose VERBATIM (rule 2) — no t().
    case 'refused':
      return <Refused text={`${receipt.reason} (${receipt.code})`} />;
    case 'failed':
      return <JobFailed error={receipt.error} />;
  }
};

/** Dictionary keys for the lifecycle note (only `paused` has one today).
 *
 *  `continuous` has none for the same reason `active` has none: its queues are
 *  LIVE. The note exists to explain a queue that is empty because nothing has
 *  been copied yet (`paused`); a lane that keeps copying after cutover has
 *  ordinary queues and needs no apology for them. */
export const LIFECYCLE_NOTE_KEY: Record<MappingLifecycle, StringKey | undefined> = {
  paused: 'lifecycle.paused',
  active: undefined,
  cutover: undefined,
  done: undefined,
  continuous: undefined,
};
