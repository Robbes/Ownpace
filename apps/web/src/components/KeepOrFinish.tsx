// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * KEEP IT, OR FINISH IT? (terms §8, *you answer in one click*; ADR-0014;
 * workplan 0189 T21; the owner, 2026-12-30.)
 *
 * Nothing is left to do in a migration, and it still holds its place. The
 * server says on which one the question stands, why and since when
 * (`keepOrFinish` on `GET /api/attention`), and this draws it: on the
 * migration's own page, on its person's, and under *Needs you*.
 *
 * TWO BUTTONS, AND WHAT EACH DOES BESIDE IT, never folded: where the month costs
 * something *Keep* is also the confirmation terms §8 speak of, and somebody has
 * to have read that before they press it.
 *
 * *KEEP* IS THE ONE CLICK. It asks nothing back, because nothing changes by it
 * and the question comes again. The button goes with the question, so the
 * sentence that says what was answered takes focus where the button had it
 * (0189 T17, F35). *FINISH* is a link: ending a migration has an order that keeps
 * mail from being lost, and its page takes the person through it.
 *
 * THE CARD STAYS WHILE ITS ANSWER IS BEING READ. The press reads the list again,
 * and the question is gone from it. So the page goes on drawing this, with no
 * question, and it says the answer until the page is left, or shows another
 * migration: an answer belongs to the one it was given for.
 *
 * WITH A DAY ON IT (terms §8, the second commitment): nobody confirmed it for a
 * year, so without an answer it stops on that day. The card is amber then, says
 * the day and why, and stands also where something is still left to do.
 *
 * Hosted only, and no page has to ask: an appliance's list carries no question.
 */
import React from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import type { KeepOrFinishQuestion, WhyAsked } from '@openmig/shared';
import { mappingApi } from '../services/mapping-service.ts';
import { serverMessage } from '../services/api.ts';
import { tierName } from '../i18n/tier-name.ts';
import { useFormatters, useT, type StringKey } from '../i18n/index.tsx';

const WHY: Readonly<Record<WhyAsked, StringKey>> = {
  copied: 'keepOrFinish.why.copied',
  recent_copied: 'keepOrFinish.why.recent_copied',
  kept_copying: 'keepOrFinish.why.kept_copying',
  paused: 'keepOrFinish.why.paused',
  a_year: 'keepOrFinish.why.a_year',
};

/**
 * What *Finish* comes to. The Finish page refuses a paused migration until it
 * runs again, and one of the last 90 days until everything is copied (0170 D8).
 * So the card says what comes first, and nobody presses to be sent back.
 */
const FINISH: Readonly<Record<WhyAsked, StringKey>> = {
  copied: 'keepOrFinish.finish.does',
  kept_copying: 'keepOrFinish.finish.does',
  recent_copied: 'keepOrFinish.finish.does.recent_copied',
  paused: 'keepOrFinish.finish.does.paused',
  a_year: 'keepOrFinish.finish.does.a_year',
};

/** What *Keep* does: where something is left to do, nothing asks again before the next year is over. */
const keepDoes = (question: KeepOrFinishQuestion): StringKey =>
  question.plan === undefined
    ? 'keepOrFinish.keep.does'
    : question.why === 'a_year'
      ? 'keepOrFinish.keep.confirmsOnly'
      : 'keepOrFinish.keep.confirms';

/** Why nothing is left to do, since when, in the reader's language. */
export function useWhyNothingIsLeft(): (question: KeepOrFinishQuestion) => string {
  const t = useT();
  const { dayOf } = useFormatters();
  return (question) => t(WHY[question.why], { since: dayOf(question.since) });
}

/** The page the *Finish* answer opens. */
const finishPage = (mappingId: string): string => `/mappings/${encodeURIComponent(mappingId)}/finish`;

interface Asked {
  mappingId: string;
  /** The migration by its name, so that a screen reader hears which one is asked about. */
  name: string;
  /** The question as the server says it; undefined where none stands. */
  question: KeepOrFinishQuestion | undefined;
  /** Told that it was answered here, by a list that would otherwise drop the row with its answer. */
  onKept?: ((mappingId: string) => void) | undefined;
  className?: string;
}

/** The question on one migration, and the answer given to it here. */
export const KeepOrFinish: React.FC<Asked> = (asked) => <Card key={asked.mappingId} {...asked} />;

const Card: React.FC<Asked> = ({ mappingId, name, question, onKept, className }) => {
  const t = useT();
  const { day, dayOf } = useFormatters();
  const why = useWhyNothingIsLeft();
  const queryClient = useQueryClient();
  const uid = React.useId();
  const [said, setSaid] = React.useState<
    | { readonly state: 'asked' }
    | { readonly state: 'pending' }
    | { readonly state: 'failed'; readonly message: string }
    | { readonly state: 'kept'; readonly here: boolean; readonly askedAgainFrom: string | null }
  >({ state: 'asked' });
  /** One press at a time, also between two renders. */
  const working = React.useRef(false);
  const answer = React.useRef<HTMLParagraphElement>(null);
  const kept = said.state === 'kept';
  // In the same step as the sentence, so that focus is never nowhere in between.
  React.useLayoutEffect(() => {
    if (kept) answer.current?.focus();
  }, [kept]);

  const keep = async () => {
    if (working.current) return;
    working.current = true;
    setSaid({ state: 'pending' });
    try {
      const { kept: here, askedAgainFrom } = await mappingApi.keep(mappingId);
      onKept?.(mappingId);
      setSaid({ state: 'kept', here, askedAgainFrom });
      // Every page that draws the question reads this one list, the menu too.
      await queryClient.invalidateQueries({ queryKey: ['attention'] });
    } catch (err) {
      setSaid({ state: 'failed', message: serverMessage(err) });
    } finally {
      working.current = false;
    }
  };

  if (said.state === 'kept') {
    return (
      <p
        ref={answer}
        role="status"
        tabIndex={-1}
        data-kept
        className={[
          'rounded text-sm text-gray-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {said.askedAgainFrom === null
          ? t(said.here ? 'keepOrFinish.kept.noDay' : 'keepOrFinish.kept.already')
          : t('keepOrFinish.kept', { date: dayOf(said.askedAgainFrom) })}
      </p>
    );
  }
  if (question === undefined) return null;

  const pending = said.state === 'pending';
  const ids = { keeps: `${uid}-keeps`, finishes: `${uid}-finishes` };
  const button = 'inline-flex items-center justify-center gap-1 px-3 py-1.5 text-sm font-medium rounded border sm:w-28';
  const { stopsFrom } = question;
  return (
    <div
      role="group"
      aria-label={t('keepOrFinish.of', { name })}
      data-keep-or-finish={question.why}
      className={[
        'rounded-lg border p-3 text-sm text-gray-800',
        stopsFrom === undefined ? 'border-blue-100 bg-blue-50' : 'border-amber-200 bg-amber-50',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <p className="font-medium text-gray-900">{t('keepOrFinish.title')}</p>
      <p className="mt-1">
        {why(question)}{' '}
        {question.plan === undefined
          ? t('keepOrFinish.free')
          : t('keepOrFinish.counts', { plan: tierName(t, { id: question.plan, name: question.plan }) })}
      </p>
      {stopsFrom !== undefined && <p className="mt-1 font-medium">{t('keepOrFinish.stops', { date: day(stopsFrom) })}</p>}
      {/* Each answer with what it does beside it, and under it on a phone. */}
      <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <button
          type="button"
          onClick={() => void keep()}
          // Not `disabled`: a browser takes focus from a button that is.
          aria-disabled={pending || undefined}
          aria-describedby={ids.keeps}
          className={`${button} self-start border-blue-700 bg-white text-blue-800 hover:bg-blue-100 aria-disabled:opacity-50`}
        >
          {pending && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
          {t('keepOrFinish.keep')}
        </button>
        <p id={ids.keeps}>{t(keepDoes(question))}</p>
      </div>
      <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
        <Link
          to={finishPage(mappingId)}
          aria-describedby={ids.finishes}
          className={`${button} self-start border-blue-700 bg-white text-blue-800 hover:bg-blue-100`}
        >
          {t('keepOrFinish.finish')}
        </Link>
        <p id={ids.finishes}>{t(FINISH[question.why])}</p>
      </div>
      {said.state === 'failed' && (
        <p role="alert" className="mt-2 text-red-800">
          {t('finish.ending.failed')} {said.message}
        </p>
      )}
    </div>
  );
};

/**
 * The question as one line, on a page that lists everybody: why, and a link to
 * the migration's own page, where it is answered.
 */
export const KeepOrFinishLink: React.FC<{
  mappingId: string;
  name: string;
  question: KeepOrFinishQuestion | undefined;
  className?: string;
}> = ({ mappingId, name, question, className }) => {
  const t = useT();
  const { day } = useFormatters();
  const why = useWhyNothingIsLeft();
  if (question === undefined) return null;
  return (
    <p data-keep-or-finish-link className={['text-sm text-gray-700', className].filter(Boolean).join(' ')}>
      {why(question)}{' '}
      {question.stopsFrom !== undefined && (
        <span className="font-medium text-amber-800">{t('keepOrFinish.stops.short', { date: day(question.stopsFrom) })} </span>
      )}
      <Link
        to={`/mappings/${encodeURIComponent(mappingId)}`}
        aria-label={t('keepOrFinish.of', { name })}
        className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
      >
        {t('keepOrFinish.title')}
      </Link>
    </p>
  );
};
