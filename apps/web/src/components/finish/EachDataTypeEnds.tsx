// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * EACH DATA TYPE ENDED, OR KEPT COPYING (workplan 0128 T3, T5 slice 7b; the
 * owner's D3 and D8: *"the ending is chosen per data type"*).
 *
 * Where a migration ends, each data type it carries has its own *End* and its
 * own *Keep copying*: mail ended on the day the old mailbox closes, while the
 * files keep copying. The migration is done once every data type has ended.
 *
 * ## The rows decide nothing
 *
 * `endings` comes from the ending door's own rule (`pathEndingChoices`), so
 * a button shown is a press the door accepts. End is offered without counting
 * the data type's open failures: the door refuses over them with its own
 * sentence, shown verbatim, and only that refusal offers the force. A test
 * migration's data types are offered neither (`pathEndingChoices` reads its
 * marker, workplan 0162 T1): each is listed where it is, with no button, and
 * the page's banner says why. Should a press reach the managed door anyway, it
 * refuses in both languages (T3), and the reader's half is shown.
 *
 * ## Mail waits for its delivery (D3, D8)
 *
 * Step 4 asks for mail only. Before its cutover, mail's End and Keep wait
 * for step 4's tick, because either press is its cutover: ending it before
 * delivery has moved loses what arrives afterwards. No other data type has a
 * delivery to move, so none waits. Why they wait is text under the row, which
 * both buttons point at, never a tooltip a phone cannot open (0145 T7 (a)). The
 * second press waits as the first does: with the question open, taking the tick
 * off again left its button to press (2026-12-23).
 *
 * ## Each is two presses
 *
 * The first opens the sentence and the second acts, one of the two at a time.
 *
 * Keep copying, as the lane's door always has: a data type kept copying holds
 * its slot, so the tier does not fall the way ending makes it fall, and
 * somebody has to meet that sentence before they enter (ADR-0014's
 * amendment). The appliance bills nothing, and says so.
 *
 * End since 2026-12-23. It was one press, and it is the one nobody takes back:
 * it is the data type's cutover, and a rollback refuses what is `done`
 * (`rollbackTransition`). Keep copying after it copies new items again, under
 * the after-cutover rules, which is what the sentence offers and no more.
 *
 * ## What ends is the copying, and the buttons say so (workplan 0189 T1)
 *
 * *End email* read as ending the mail, to somebody afraid of losing mail. Each
 * press names what it does to the copying: *End copying email*, *Keep copying
 * email*. *End* stays the word for the press nobody takes back: *Stop* is a
 * data type its owner stopped and can resume, and a person's own *Stop
 * copying* on their progress page.
 *
 * ## The question says what the check said (F20; the owner, 2026-12-27)
 *
 * The door ends a data type whatever its check said: it refuses over open
 * failures, a pause, a stop and the 90-day window, and over nothing else. So
 * somebody could end one whose check had failed or had never run, on the
 * same sentence as after a pass. The owner's answer: *say it, no block*. Where
 * the page knows that the check did not pass, is not enough to finish, runs
 * or never ran, the question opens with that, and its yes is *End copying …
 * anyway*, outlined and not filled. A check the page could not read says
 * nothing here: not known is not failed, and step 1 says that it could not be
 * read.
 *
 * ## An ending says what stays (F21)
 *
 * After the press one grey word changed, *Ended*. A data type whose copying
 * has ended now says under its row that what was copied stays and that
 * nothing was deleted in the old account.
 *
 * ## A grace period that ended says so (D7)
 *
 * A data type still in its cutover when its grace period ended stopped
 * copying then, and nobody chose. Its row says when, beside the two presses
 * that are its owner's to make (slice 7c); the digest says the same.
 */
import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Flag, Loader2, Repeat } from 'lucide-react';
import type { PathEndingChoice } from '@openmig/shared';
import { endOrKeepDataType, PathEndingRefusedError } from '../../services/operating-service.ts';
import { serverMessage } from '../../services/api.ts';
import { isSelfHost } from '../../services/edition.ts';
import { useFormatters, useLocale, type StringKey } from '../../i18n/index.tsx';
import { DOMAIN_STRING_KEY } from '../../i18n/domain-words.ts';
import { Hint } from '../Hint.tsx';
import { isAlpha } from '../AlphaNote.tsx';

/** A data type's phase in words; one outside these says nothing. */
const PHASE_KEY: Readonly<Record<string, StringKey>> = {
  active: 'finish.ending.phase.active',
  cutover: 'finish.ending.phase.cutover',
  done: 'finish.ending.phase.done',
  continuous: 'finish.ending.phase.continuous',
};

/**
 * What the page knows of this migration's check when a data type is ended:
 * `passed`, `failed` (a FAIL), `notEnough` (any other verdict that holds
 * finishing back), `running`, or `noRun`. Undefined where it could not be
 * read, and for a test migration, which is never finished.
 */
export type CheckSaid = 'passed' | 'failed' | 'notEnough' | 'running' | 'noRun';

/** The sentence the question opens with, for each check that is not a pass. */
const CHECK_KEY: Readonly<Record<Exclude<CheckSaid, 'passed'>, StringKey>> = {
  failed: 'finish.ending.check.failed',
  notEnough: 'finish.ending.check.notEnough',
  running: 'finish.ending.check.running',
  noRun: 'finish.ending.check.noRun',
};

type Said =
  | { readonly state: 'pending' }
  /**
   * The door refused and said why; the force only where it said it is
   * forceable. A refusal the door also said in Dutch (a test migration's,
   * workplan 0162 T3) is shown in its reader's half.
   */
  | { readonly state: 'refused'; readonly message: string; readonly messageNl?: string; readonly forceable: boolean }
  /** Anything else: the server's words, and never a force. */
  | { readonly state: 'failed'; readonly message: string };

const EachDataTypeEnds: React.FC<{
  mappingId: string;
  /** Each data type's ending, off the payload this edition serves; undefined when it sent none. */
  endings: ReadonlyArray<PathEndingChoice> | undefined;
  /** Step 4's tick: mail before its cutover waits on it. */
  deliveryMoved: boolean;
  /** What the check said, where an ending before the cutover is asked (F20); undefined says nothing of it. */
  check?: CheckSaid | undefined;
  /**
   * Told once a press went through and every read of the page is fresh (F35).
   * The page then says where focus goes: to the migration's own line where
   * the press finished it, else back here, to the data type's line.
   */
  onLanded?: ((domain: string) => void) | undefined;
  /** The data type whose line takes focus, and the count that says "now". */
  focusDomain?: string | undefined;
  focusCount?: number | undefined;
}> = ({ mappingId, endings, deliveryMoved, check, onLanded, focusDomain, focusCount }) => {
  const { t, locale } = useLocale();
  const { dateTime } = useFormatters();
  const queryClient = useQueryClient();
  const [said, setSaid] = React.useState<Readonly<Record<string, Said>>>({});
  /** The press that waits for its second: which data type, and which ending. */
  const [asked, setAsked] = React.useState<{ readonly domain: string; readonly ending: 'end' | 'keep' } | null>(null);
  // The appliance's all-migrations Finish draws one of these per migration:
  // the reason's id must not repeat across them.
  const uid = React.useId();

  /*
   * A QUESTION THAT IS HEARD BEFORE ITS YES (workplan 0189 T17, finding F35).
   * The first press takes its own button away, and focus went with it to the
   * top of the page: a screen reader said nothing, and its user could reach
   * the yes without having heard *You cannot undo this.* Built as the question
   * on *Close this organisation* is. The question takes focus when it is
   * asked, and is named by all that it says. *Not now* and a refusal give
   * focus back to the button that asked. A press that went through moves it
   * to what the page now says, which the page decides (`onLanded`).
   */
  const question = React.useRef<HTMLDivElement>(null);
  const askers = React.useRef(new Map<string, HTMLButtonElement>());
  /** What a data type is now: its name and phase, and the sentence under it once its copying has ended. */
  const lines = React.useRef(new Map<string, HTMLElement>());
  const endeds = React.useRef(new Map<string, HTMLElement>());
  const wasAsked = React.useRef<typeof asked>(null);
  /** One press at a time, also between two renders. */
  const working = React.useRef(false);
  React.useLayoutEffect(() => {
    const was = wasAsked.current;
    wasAsked.current = asked;
    if (asked) question.current?.focus();
    else if (was) askers.current.get(`${was.domain}:${was.ending}`)?.focus();
  }, [asked]);
  // The sentence that says what happened, where there is one: it names the
  // data type itself. Else the data type's name with what it is now.
  React.useLayoutEffect(() => {
    if (focusDomain !== undefined) (endeds.current.get(focusDomain) ?? lines.current.get(focusDomain))?.focus();
  }, [focusDomain, focusCount]);

  if (!endings || endings.length === 0) return null;

  const busy = Object.values(said).some((s) => s.state === 'pending');

  const press = async (domain: string, ending: 'end' | 'keep', force = false) => {
    if (working.current) return;
    working.current = true;
    setSaid((s) => ({ ...s, [domain]: { state: 'pending' } }));
    try {
      await endOrKeepDataType(mappingId, domain, ending, force);
      // Every read the page makes: the data type's phase, the migration's
      // lifecycle once it rolls up, and the queues its steps count. The
      // question stays, working, until the page has read what it now is: it
      // then has something to say, and a second press has nothing to send.
      await queryClient.invalidateQueries();
      // Not back to the button that asked: to what the page now says.
      wasAsked.current = null;
      setAsked(null);
      setSaid((s) => {
        const { [domain]: _gone, ...rest } = s;
        return rest;
      });
      onLanded?.(domain);
    } catch (err) {
      // The refusal takes the question's place: it says what holds End back,
      // and offers the force where one goes over it.
      if (ending === 'end') setAsked(null);
      setSaid((s) => ({
        ...s,
        [domain]:
          err instanceof PathEndingRefusedError
            ? {
                state: 'refused',
                message: err.refusal.message,
                ...(err.refusal.messageNl !== undefined ? { messageNl: err.refusal.messageNl } : {}),
                forceable: err.refusal.forceable === true,
              }
            : { state: 'failed', message: serverMessage(err) },
      }));
    } finally {
      working.current = false;
    }
  };

  /** A button the page finds again: the one that asked, or a data type's line. */
  const keep =
    <E extends HTMLElement>(among: Map<string, E>, key: string) =>
    (el: E | null) => {
      if (el) among.set(key, el);
      else among.delete(key);
    };
  /**
   * WORKING, AND STILL IN FOCUS. A button that is `disabled` loses the focus
   * it had, in every browser. So a press that is on its way is said with
   * `aria-disabled`, and the press itself is what ignores a second one.
   */
  const whileWorking = busy ? ({ 'aria-disabled': true } as const) : {};

  return (
    <ul className="divide-y divide-gray-100">
      {endings.map((e) => {
        const kind = t(DOMAIN_STRING_KEY[e.domain]);
        // Mid-sentence the data type is a word, not a name: 'End copying
        // email', not 'End copying Email'. The Dutch Keep starts with it and
        // keeps {kind}.
        const kindWord = kind.toLocaleLowerCase(locale);
        const phaseKey = PHASE_KEY[e.phase];
        const waitsForDelivery = e.domain === 'email' && e.phase === 'active' && !deliveryMoved;
        const showsWhy = waitsForDelivery && (e.offers.includes('end') || e.offers.includes('keep'));
        const whyId = `${uid}-waits-${e.domain}`;
        const ids = { warns: `${uid}-warns-${e.domain}`, asks: `${uid}-asks-${e.domain}` };
        const s = said[e.domain];
        const pending = s?.state === 'pending';
        const asks = asked?.domain === e.domain && e.offers.includes(asked.ending) ? asked.ending : null;
        // Ended against the check: only before the data type's own cutover,
        // which is what the check is the gate of.
        const againstCheck = check !== undefined && check !== 'passed' && e.phase === 'active' ? check : null;
        return (
          <li key={e.domain} className="py-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* What this data type is now. It takes focus after a press
                  that changed it, and a screen reader then reads it. No role:
                  a named group would be read twice by whoever reads the list. */}
              <span
                ref={keep(lines.current, e.domain)}
                tabIndex={-1}
                className="inline-flex flex-wrap items-center gap-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <span className="font-medium text-gray-900">{kind}</span>
                {phaseKey && <span className="text-xs text-gray-500">{t(phaseKey)}</span>}
              </span>
              {/* On a phone every row's buttons start at the left, on their
                  own line under the data type; beside it from sm up. */}
              <span className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
                {e.offers.includes('end') && asks !== 'end' && (
                  <button
                    ref={keep(askers.current, `${e.domain}:end`)}
                    type="button"
                    onClick={() => setAsked({ domain: e.domain, ending: 'end' })}
                    disabled={busy || waitsForDelivery}
                    aria-describedby={showsWhy ? whyId : undefined}
                    className="inline-flex items-center gap-1 px-3 py-1 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {pending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Flag className="w-3 h-3" />}
                    {t('finish.ending.end', { kind, kindWord })}
                  </button>
                )}
                {e.offers.includes('keep') && asks !== 'keep' && (
                  <button
                    ref={keep(askers.current, `${e.domain}:keep`)}
                    type="button"
                    onClick={() => setAsked({ domain: e.domain, ending: 'keep' })}
                    disabled={busy || waitsForDelivery}
                    aria-describedby={showsWhy ? whyId : undefined}
                    className="inline-flex items-center gap-1 px-3 py-1 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Repeat className="w-3 h-3" />
                    {t('finish.ending.keep', { kind, kindWord })}
                  </button>
                )}
              </span>
            </div>

            {/* Why mail's two buttons wait, where a finger can read it. */}
            {showsWhy && (
              <p id={whyId} role="status" className="mt-1 text-sm text-amber-800">
                {t('finish.button.disabledTitle')}
              </p>
            )}

            {/* Its grace period ended and nobody chose: it no longer copies (D7). */}
            {e.graceEndedAt && (
              <p className="mt-1 text-sm text-amber-800">
                {t('finish.ending.graceEnded', { kind, date: dateTime(e.graceEndedAt) })}
              </p>
            )}

            {/* Stopped by its owner: ended, or kept once it is resumed. */}
            {e.stopped && !e.offers.includes('keep') && (
              <p className="mt-1 text-sm text-gray-600">{t('finish.ending.stopped', { kind })}</p>
            )}

            {/* Its copying has ended: what stays, where one grey word stood (F21). */}
            {e.phase === 'done' && (
              <p
                ref={keep(endeds.current, e.domain)}
                tabIndex={-1}
                className="mt-1 rounded text-sm text-gray-600 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {t('finish.ending.ended', { kind, kindWord })}
              </p>
            )}

            {asks === 'end' && (
              <div
                ref={question}
                role="group"
                tabIndex={-1}
                aria-labelledby={againstCheck ? `${ids.warns} ${ids.asks}` : ids.asks}
                className="mt-2 p-3 bg-gray-50 border border-gray-200 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {againstCheck && (
                  <p className="mb-2 flex items-start gap-2 text-sm text-amber-800">
                    <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                    <span id={ids.warns}>{t(CHECK_KEY[againstCheck])}</span>
                  </p>
                )}
                <p id={ids.asks} className="text-sm text-gray-700">{t('finish.ending.end.ask', { kind, kindWord })}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={waitsForDelivery}
                    {...whileWorking}
                    aria-describedby={showsWhy ? whyId : undefined}
                    onClick={() => void press(e.domain, 'end')}
                    className={
                      againstCheck
                        ? 'inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded border border-amber-600 text-amber-800 hover:bg-amber-50 disabled:opacity-50 aria-disabled:opacity-50'
                        : 'inline-flex items-center gap-1 px-3 py-1.5 text-sm rounded bg-blue-700 text-white disabled:opacity-50 aria-disabled:opacity-50'
                    }
                  >
                    {pending && <Loader2 className="w-3 h-3 animate-spin" />}
                    {t(againstCheck ? 'finish.ending.end.anyway' : 'finish.ending.end.confirm', { kindWord })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAsked(null)}
                    className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
                  >
                    {t('lane.cancel')}
                  </button>
                </div>
              </div>
            )}

            {asks === 'keep' && (
              <div
                ref={question}
                role="group"
                tabIndex={-1}
                aria-labelledby={ids.asks}
                className="mt-2 p-3 bg-gray-50 border border-gray-200 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Hint
                  id={ids.asks}
                  text={t('lane.intro')}
                  why={t(isSelfHost() ? 'lane.selfhost.why' : isAlpha() ? 'lane.alpha.why' : 'lane.why')}
                  tone="body"
                  open
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={waitsForDelivery}
                    {...whileWorking}
                    aria-describedby={showsWhy ? whyId : undefined}
                    onClick={() => void press(e.domain, 'keep')}
                    className="px-3 py-1.5 text-sm rounded bg-blue-700 text-white disabled:opacity-50 aria-disabled:opacity-50"
                  >
                    {t(isSelfHost() ? 'lane.selfhost.confirm' : isAlpha() ? 'lane.alpha.confirm' : 'lane.confirm')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAsked(null)}
                    className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
                  >
                    {t('lane.cancel')}
                  </button>
                </div>
              </div>
            )}

            {s?.state === 'refused' && (
              <div className="mt-2 text-sm">
                <p role="alert" className="flex items-start gap-2 text-amber-800">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                  {locale === 'nl' && s.messageNl !== undefined ? s.messageNl : s.message}
                </p>
                {/* Only after the refusal has said what it costs, and only
                    for the refusal a forced End can satisfy (0038 T1). */}
                {s.forceable && (
                  <button
                    type="button"
                    disabled={waitsForDelivery}
                    {...whileWorking}
                    aria-describedby={showsWhy ? whyId : undefined}
                    onClick={() => void press(e.domain, 'end', true)}
                    className="mt-2 inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded border border-amber-600 text-amber-800 hover:bg-amber-50 disabled:opacity-50 aria-disabled:opacity-50"
                  >
                    <Flag className="w-3 h-3" />
                    {t('finish.ending.forceButton', { kind, kindWord })}
                  </button>
                )}
              </div>
            )}
            {s?.state === 'failed' && (
              <p role="alert" className="mt-2 text-sm text-red-800">
                {t('finish.ending.failed')} {s.message}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export default EachDataTypeEnds;
