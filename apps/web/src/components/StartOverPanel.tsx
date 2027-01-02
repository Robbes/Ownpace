// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * *BEGIN OPNIEUW* / *START OVER* (workplan 0190 T7; ADR-0024, amended 2027-01-02): low on a migration's own page, in both editions.
 *
 * One press takes out of the new account what this migration put there, and nothing else. It is people's mail and files, so somebody reads what goes
 * before it is counted, and the number before it goes:
 *
 *  1. THE KINDS, all ticked, with what goes and what stays. This press pauses the migration and removes nothing.
 *  2. COUNTING. A pass reads the old account. The page can be closed.
 *  3. THE COUNT: per kind how many go and how many stay, each reason with what the reader can do about it, and the names folded under it.
 *  4. ONE CONFIRMATION, as *Delete all* and *Remove all old copies* have it: it names the number, *Cancel* comes first and has the focus, Escape closes it,
 *     and the click that ends a double click is no answer. The server refuses it where it counted another number by then.
 *  5. REMOVING, with how far it is, and *Stop*.
 *  6. WHAT CAME OF IT: what went, what stays, why it ended where that was before its end, and the empty folders that it asks about.
 *
 * IT IS AN ORDER, AND NOT A RUN OF THIS PAGE. The migration's own passes carry it out, and the page asks how far they are. Where nothing goes,
 * there is nothing to confirm, and *Close* ends the order. One case is apart: everything was gone already. Then the books still say that it
 * was copied, and only the confirmation makes it a draft that copies it again.
 *
 * NO COLOUR SAYS ANYTHING ALONE, the line that says how it stands is there from the start, so a screen reader says what comes into it, and a button
 * that goes while it has the focus hands that on to this line.
 */

import React from 'react';
import { Link } from 'react-router';
import { RotateCcw, Square, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { DiscoveryDomain, StartOver, StartOverKind, StartOverPlace, StartOverResponse, WhyItStays } from '@openmig/shared';
import { useFormatters, useLocale, type StringKey } from '../i18n/index.tsx';
import {
  DecisionRefusedError,
  answerStartOverPlaces,
  confirmStartOver,
  fetchStartOver,
  orderStartOver,
  stopStartOver,
} from '../services/operating-service.ts';
import { refusalWords } from '../services/refusal-words.ts';
import { serverMessage } from '../services/api.ts';
import { isSelfHost } from '../services/edition.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { useBroughtIntoView } from './BroughtIntoView.tsx';
import { DataTypeLabel } from './icons/data-type-icons.tsx';
import { confirmGuard } from './queues/confirm-guard.ts';
import { HandsItsFocusOn } from './queues/OldCopiesPanel.tsx';
import { ActionButton, Refused } from './queues/primitives.tsx';
import { START_OVER_ID } from './StartingOverLine.tsx';

/** How often the page asks how far an order is, while a pass works on it. */
export const START_OVER_POLL_MS = 4_000;

const CARRIED_OUT: ReadonlySet<StartOver['state'] | undefined> = new Set(['counting', 'removing']);

/** How it stands, asked again while a pass works on it. One read for the panel and for what stands in the place of *Start*. */
export const useStartOver = (mappingId: string | undefined, pollMs = START_OVER_POLL_MS) =>
  useQuery({
    queryKey: ['start-over', mappingId],
    queryFn: () => fetchStartOver(mappingId!),
    enabled: mappingId !== undefined,
    retry: false,
    refetchInterval: (query) => (CARRIED_OUT.has(query.state.data?.startOver?.state) ? pollMs : false),
  });

/** At which step it is, for `StartingOverLine`. Undefined while it is not starting over, and while that could not be read. */
export function startingOverStepOf(read: StartOverResponse | undefined) {
  const state = read?.startOver?.state;
  return state === undefined || state === 'ended' ? undefined : state;
}

const SMALL = 'inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded border';
const QUIET = `${SMALL} border-gray-300 text-gray-700 bg-white hover:bg-gray-50`;
const REMOVES = `${SMALL} border-red-600 bg-red-600 text-white hover:bg-red-700 aria-disabled:opacity-50 aria-disabled:hover:bg-red-600`;

/** One is said as one, and none as none. */
const HOW_MANY = {
  counted: ['startOver.counted.none', 'startOver.counted.one', 'startOver.counted.many'],
  removed: ['startOver.removed.none', 'startOver.removed.one', 'startOver.removed.many'],
} as const;
function useHowMany() {
  const { t } = useLocale();
  const { number } = useFormatters();
  return (what: keyof typeof HOW_MANY, count: number): string => t(HOW_MANY[what][count === 0 ? 0 : count === 1 ? 1 : 2], { count: number(count) });
}

const ofAll = (kinds: readonly StartOverKind[], what: (kind: StartOverKind) => number): number => kinds.reduce((sum, kind) => sum + what(kind), 0);
const stayOf = ({ stays }: StartOverKind): number => stays.reduce((sum, { count }) => sum + count, 0);

/** What could go another time, and not any more once the migration is a draft again: nothing says then that Ownpace put it there. */
const ONLY_BEFORE_ITS_END = ['not_read', 'another_migrations_too', 'no_answer'] as const;
const isOnlyBeforeItsEnd = (why: WhyItStays): why is (typeof ONLY_BEFORE_ITS_END)[number] => (ONLY_BEFORE_ITS_END as readonly WhyItStays[]).includes(why);

/** Of each kind how many go or went, how many stay and how many were gone. And under it each reason, with the names folded. */
const Numbers: React.FC<{ kinds: readonly StartOverKind[]; went: boolean; forGood?: boolean }> = ({ kinds, went, forGood = false }) => {
  const { t } = useLocale();
  const { number } = useFormatters();
  const someGone = ofAll(kinds, ({ alreadyGone }) => alreadyGone) > 0;
  const columns: StringKey[] = [went ? 'startOver.went' : 'startOver.goes', 'startOver.stays', ...(someGone ? (['startOver.alreadyGone'] as const) : [])];
  const staying = kinds.flatMap((kind) => kind.stays.map((stays) => ({ domain: kind.domain, ...stays })));
  return (
    <div className="space-y-3">
      <table className="text-sm text-left">
        <thead>
          <tr className="text-xs text-gray-600">
            <td />
            {columns.map((key) => (
              <th key={key} scope="col" className="pb-1 pl-4 font-medium text-right align-bottom">
                {t(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {kinds.map((kind) => (
            <tr key={kind.domain} className="border-t border-gray-100">
              <th scope="row" className="py-1 font-normal">
                <DataTypeLabel domain={kind.domain} size={18} />
              </th>
              <td className="py-1 pl-4 text-right tabular-nums font-medium">{number(kind.goes)}</td>
              <td className="py-1 pl-4 text-right tabular-nums">{number(stayOf(kind))}</td>
              {someGone && <td className="py-1 pl-4 text-right tabular-nums">{number(kind.alreadyGone)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {staying.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-900">{t('startOver.whyItStays')}</h4>
          <ul className="mt-1 space-y-2 text-sm text-gray-700">
            {staying.map(({ domain, why, count, names }) => (
              <li key={`${domain} ${why}`}>
                <p className="flex flex-wrap items-center gap-x-2">
                  <span className="font-medium tabular-nums">{number(count)}</span>
                  <DataTypeLabel domain={domain} size={16} />
                </p>
                <p>{t(forGood && isOnlyBeforeItsEnd(why) ? `startOver.why.${why}.forGood` : `startOver.why.${why}`)}</p>
                {names !== undefined && names.length > 0 && (
                  <details className="text-xs text-gray-600">
                    <summary className="cursor-pointer select-none">{t('startOver.names')}</summary>
                    {/* A name as somebody gave it: long, and in any script. */}
                    <ul className="mt-1 list-disc pl-5 wrap-anywhere">
                      {names.map((name, at) => (
                        <li key={at}>{name}</li>
                      ))}
                    </ul>
                    {count > names.length && <p className="mt-1">{t('startOver.names.more', { count: number(count - names.length) })}</p>}
                  </details>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

/** Which kinds, and what is said before anything is counted. */
const Chooser: React.FC<{
  offered: readonly DiscoveryDomain[];
  targetKind: string | undefined;
  pending: boolean;
  onCount: (kinds: readonly DiscoveryDomain[]) => void;
  onCancel: () => void;
}> = ({ offered, targetKind, pending, onCount, onCancel }) => {
  const { t } = useLocale();
  const [left, setLeft] = React.useState<ReadonlySet<DiscoveryDomain>>(new Set());
  const heading = React.useRef<HTMLLegendElement>(null);
  const why = React.useId();
  const kinds = offered.filter((domain) => !left.has(domain));
  React.useLayoutEffect(() => heading.current?.focus(), []);
  const mail = kinds.includes('email');
  const before: StringKey[] = [
    'startOver.choose.goes',
    'startOver.choose.stays',
    ...(mail ? (['startOver.choose.mail'] as const) : []),
    // Over JMAP a moved email is found by its id. Over IMAP it has another number, and nobody can tell it from one that was there before.
    ...(mail && targetKind !== 'jmap' ? (['startOver.choose.mail.imap'] as const) : []),
    'startOver.choose.bin',
    ...(kinds.some((domain) => domain === 'file' || domain === 'calendar') ? (['startOver.choose.shared'] as const) : []),
  ];
  return (
    <fieldset
      className="p-3 rounded-lg border border-gray-300 bg-gray-50 space-y-3"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onCancel();
      }}
    >
      <legend ref={heading} tabIndex={-1} className="px-1 font-medium text-sm text-gray-900 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
        {t('startOver.choose')}
      </legend>
      <ul className="space-y-1">
        {offered.map((domain) => (
          <li key={domain}>
            <label className="inline-flex items-center gap-2 text-sm text-gray-900">
              <input
                type="checkbox"
                checked={!left.has(domain)}
                onChange={({ target }) =>
                  setLeft((before) => {
                    const next = new Set(before);
                    if (target.checked) next.delete(domain);
                    else next.add(domain);
                    return next;
                  })
                }
              />
              <DataTypeLabel domain={domain} size={18} />
            </label>
          </li>
        ))}
      </ul>
      <div className="space-y-1 text-sm text-gray-700">
        {before.map((key) => (
          <p key={key}>{t(key)}</p>
        ))}
        <p className="font-medium text-gray-900">{t('startOver.choose.paused')}</p>
        <p className="font-medium text-gray-900">{t('startOver.choose.nothingYet')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-disabled={pending || kinds.length === 0 || undefined}
          aria-describedby={kinds.length === 0 ? why : undefined}
          onClick={(event) => {
            // The second click of a double click on *Start over* can land here.
            if (!pending && kinds.length > 0 && event.detail <= 1) onCount(kinds);
          }}
          className={`${SMALL} border-blue-600 bg-blue-600 text-white hover:bg-blue-700 aria-disabled:opacity-50 aria-disabled:hover:bg-blue-600`}
        >
          {t('startOver.choose.count')}
        </button>
        <button type="button" onClick={onCancel} className={QUIET}>
          {t('startOver.cancel')}
        </button>
        <p id={why} role="status" className="text-xs text-gray-700">
          {kinds.length === 0 && t('startOver.choose.none')}
        </p>
      </div>
    </fieldset>
  );
};

/** The number once more, and the answer. What is sent is the count that it was asked about. */
const Confirmation: React.FC<{
  counted: NonNullable<StartOver['counted']>;
  onYes: (counted: NonNullable<StartOver['counted']>) => void;
  onNo: () => void;
}> = ({ counted, onYes, onNo }) => {
  const { t } = useLocale();
  const { number } = useFormatters();
  const dialog = React.useRef<HTMLDivElement>(null);
  const cancel = React.useRef<HTMLButtonElement>(null);
  const openedAt = React.useRef(Date.now());
  const [question, lead] = [React.useId(), React.useId()];
  const count = number(counted.goes);
  const one = counted.goes === 1;
  React.useLayoutEffect(() => cancel.current?.focus(), []);
  // While the question stands the focus stays in it. Once it was answered it goes on, which is a step before this listener goes.
  const answered = React.useRef(false);
  React.useEffect(() => {
    const keepIn = (event: FocusEvent) => {
      if (!answered.current && event.target instanceof Element && !event.target.closest('[role="alertdialog"]')) cancel.current?.focus();
    };
    document.addEventListener('focusin', keepIn);
    return () => document.removeEventListener('focusin', keepIn);
  }, []);
  const no = () => {
    answered.current = true;
    onNo();
  };
  /** Tab and Shift+Tab go round its two buttons, and Escape closes it. */
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      no();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const [first, last] = [buttons[0], buttons[buttons.length - 1]];
    const at = document.activeElement;
    if (event.shiftKey ? at === first || at === dialog.current : at === last || at === dialog.current) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  };
  return (
    <div
      ref={dialog}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={question}
      aria-describedby={lead}
      tabIndex={-1}
      className="p-3 rounded-lg border border-red-300 bg-red-50 space-y-2 outline-none"
      onKeyDown={onKeyDown}
    >
      <p id={question} className="font-medium text-red-900 text-sm">
        {one ? t('startOver.question.one') : t('startOver.question.many', { count })}
      </p>
      <div id={lead} className="space-y-1 text-sm text-gray-800">
        <p>{t('startOver.question.again')}</p>
        <p>{t('startOver.question.checked')}</p>
      </div>
      {/* Cancel first, and focused: the end of a double click lands on nothing that removes. */}
      <div className="flex flex-wrap items-center gap-2">
        <button ref={cancel} type="button" onClick={no} className={QUIET}>
          {t('startOver.cancel')}
        </button>
        <button
          type="button"
          onClick={(event) => {
            if (event.detail > 1 || Date.now() - openedAt.current < confirmGuard.ms) return;
            answered.current = true;
            onYes(counted);
          }}
          className={REMOVES}
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
          {one ? t('startOver.remove.one') : t('startOver.remove.many', { count })}
        </button>
      </div>
    </div>
  );
};

/** The empty folders, calendars and lists of which nobody wrote down who made them. None is ticked, and nothing waits for the answer. */
const Places: React.FC<{ places: readonly StartOverPlace[]; pending: boolean; onAnswer: (which: readonly StartOverPlace[]) => void }> = ({ places, pending, onAnswer }) => {
  const { t } = useLocale();
  const { number } = useFormatters();
  const [ticked, setTicked] = React.useState<ReadonlySet<StartOverPlace>>(new Set());
  const [lead, why] = [React.useId(), React.useId()];
  return (
    <fieldset aria-describedby={lead} className="min-w-0 p-3 rounded-lg border border-gray-300 space-y-2">
      <legend className="px-1 font-medium text-sm text-gray-900">{t('startOver.places.question')}</legend>
      <p id={lead} className="text-sm text-gray-700">
        {t('startOver.places.lead')}
      </p>
      <ul className="space-y-1 max-h-72 overflow-y-auto">
        {places.map((place) => (
          <li key={`${place.domain} ${place.id}`}>
            <label className="flex items-start gap-2 text-sm text-gray-900">
              <input
                type="checkbox"
                className="mt-1"
                checked={ticked.has(place)}
                onChange={({ target }) =>
                  setTicked((before) => {
                    const next = new Set(before);
                    if (target.checked) next.add(place);
                    else next.delete(place);
                    return next;
                  })
                }
              />
              <span className="min-w-0 wrap-anywhere">{place.name ?? place.id}</span>
              <span className="text-xs text-gray-600">
                <DataTypeLabel domain={place.domain} size={14} />
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton pending={pending} onClick={() => onAnswer([])}>
          {t('startOver.places.leave')}
        </ActionButton>
        <button
          type="button"
          aria-disabled={pending || ticked.size === 0 || undefined}
          aria-describedby={ticked.size === 0 ? why : undefined}
          onClick={(event) => {
            if (!pending && ticked.size > 0 && event.detail <= 1) onAnswer(places.filter((place) => ticked.has(place)));
          }}
          className={REMOVES}
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
          {ticked.size === 0
            ? t('startOver.places.remove.none')
            : ticked.size === 1
              ? t('startOver.places.remove.one')
              : t('startOver.places.remove.many', { count: number(ticked.size) })}
        </button>
        {ticked.size === 0 && (
          <p id={why} className="text-xs text-gray-600">
            {t('startOver.places.none')}
          </p>
        )}
      </div>
    </fieldset>
  );
};

export const StartOverPanel: React.FC<{
  mappingId: string;
  /** The migration's status, as its page reads it. Once it runs again, what came of the last time is no news any more. */
  lifecycle: string | undefined;
  /** Where its mail goes, for what is said of an email that was moved there. */
  targetKind?: string | undefined;
  pollMs?: number;
}> = ({ mappingId, lifecycle, targetKind, pollMs = START_OVER_POLL_MS }) => {
  const { t, locale } = useLocale();
  const { number, dateTime } = useFormatters();
  const howMany = useHowMany();
  const queryClient = useQueryClient();
  const mayPress = useAuthStore((s) => s.user?.role === 'owner') || isSelfHost();
  const read = useStartOver(mappingId, pollMs);
  const [choosing, setChoosing] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [working, setWorking] = React.useState<'press' | 'stop'>();
  const [refused, setRefused] = React.useState<string>();
  const [section, heading, line, open] = [
    React.useRef<HTMLElement>(null),
    React.useRef<HTMLHeadingElement>(null),
    React.useRef<HTMLParagraphElement>(null),
    React.useRef<HTMLDivElement>(null),
  ];
  useBroughtIntoView(START_OVER_ID, section, heading);

  const order = read.data?.startOver;
  const state = order?.state;
  // What the rest of the page says rests on this: it is paused, it is starting over, it is a draft. So that is read again at each step.
  const last = React.useRef(state);
  React.useEffect(() => {
    if (last.current === state) return;
    const first = last.current === undefined && working === undefined;
    last.current = state;
    if (first) return;
    setAsking(false);
    for (const queryKey of [['mapping', mappingId], ['status'], ['progress'], ['attention']]) void queryClient.invalidateQueries({ queryKey });
  }, [state, mappingId, queryClient, working]);

  // *Cancel* in a question gives the focus back to the button that asked it.
  const back = React.useRef(false);
  React.useLayoutEffect(() => {
    if (choosing || asking || !back.current) return;
    back.current = false;
    open.current?.querySelector('button')?.focus();
  }, [choosing, asking]);

  const busy = React.useRef(false);
  const press = (what: 'press' | 'stop', send: () => Promise<StartOverResponse>) => {
    if (busy.current) return;
    busy.current = true;
    setWorking(what);
    setRefused(undefined);
    send()
      .then(
        (answer) => {
          queryClient.setQueryData(['start-over', mappingId], answer);
          setChoosing(false);
        },
        (err: unknown) => {
          setRefused(err instanceof DecisionRefusedError ? refusalWords(err.refusal, locale) : err instanceof Error ? serverMessage(err) : t('common.requestFailed'));
          // The usual reason is that it stands otherwise than the page says.
          void read.refetch();
        },
      )
      .finally(() => {
        busy.current = false;
        setWorking(undefined);
      });
  };
  const stop = () => press('stop', () => stopStartOver(mappingId));
  const confirm = ({ at, goes }: { readonly at: string; readonly goes: number }) => {
    setAsking(false);
    press('press', () => confirmStartOver(mappingId, { countedAt: at, goes }));
  };

  if (read.data === undefined) {
    // Said only where it failed. While it is read there is nothing to say of a button that may not be there.
    return read.isError ? (
      <p id={START_OVER_ID} className="mt-8 text-sm text-gray-700">
        {t('startOver.unreadable')} {serverMessage(read.error)}
      </p>
    ) : null;
  }

  const { offered, isADraft } = read.data;
  const stands = order !== undefined && state !== 'ended';
  const over = order !== undefined && state === 'ended' && (lifecycle === undefined || lifecycle === 'paused');
  const afterCutover = !offered.ok && offered.why === 'after_cutover';
  if (!stands && !over && !offered.ok && !afterCutover) return null;

  const goes = order?.counted?.goes ?? 0;
  const onlyGone = state === 'counted' && goes === 0 && ofAll(order?.counted?.kinds ?? [], ({ alreadyGone }) => alreadyGone) > 0;
  const nothingGoes = state === 'counted' && goes === 0 && !onlyGone;
  const gone = order?.removed;
  const people = order?.shared?.people ?? 0;

  /** How it stands, in the one line that a screen reader is told of. */
  const said = ((): React.ReactNode => {
    if (order === undefined) return null;
    switch (order.state) {
      case 'counting':
        return `${t('startOver.counting')} ${t('startOver.canClose')}`;
      case 'counted':
        return [howMany('counted', goes), nothingGoes ? t('startOver.counted.none.close') : '', onlyGone ? t('startOver.counted.onlyGone') : ''].filter(Boolean).join(' ');
      case 'removing':
        return `${t(order.placesGoing !== undefined ? 'startOver.removing.places' : 'startOver.removing')} ${t('startOver.canClose')}`;
      case 'ended':
        return over
          ? [
              howMany('removed', gone?.goes ?? 0),
              (gone?.places ?? 0) === 0 ? '' : gone!.places === 1 ? t('startOver.removed.places.one') : t('startOver.removed.places.many', { count: number(gone!.places) }),
              order.because !== undefined ? t(`startOver.ended.${order.because}`) : '',
              isADraft ? t(isSelfHost() ? 'startOver.draft.selfhost' : 'startOver.draft') : t('startOver.paused'),
            ]
              .filter(Boolean)
              .join(' ')
          : null;
    }
  })();

  return (
    <section ref={section} id={START_OVER_ID} aria-labelledby={`${START_OVER_ID}-title`} data-start-over={state ?? 'none'} className="mt-8 scroll-mt-20 border-t border-gray-200 pt-4 space-y-3">
      <div>
        <h3 ref={heading} id={`${START_OVER_ID}-title`} tabIndex={-1} className="text-base font-semibold text-gray-900 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
          {t('startOver.title')}
        </h3>
        <p className="mt-1 text-sm text-gray-600">{t(afterCutover && !over ? 'startOver.afterCutover' : 'startOver.intro')}</p>
      </div>

      {/* The line stands beside its numbers, and they are not in it: they would be said again every few seconds. */}
      <div className={order === undefined ? undefined : 'space-y-1 text-sm'}>
        <p
          ref={line}
          role="status"
          tabIndex={-1}
          className="text-gray-900 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {said}
          {working === 'stop' && stands && ` ${t('startOver.stopping')}`}
        </p>
        {over && order.endedAt !== undefined && (
          <time dateTime={order.endedAt} className="text-xs text-gray-600">
            {dateTime(order.endedAt)}
          </time>
        )}
        {state === 'removing' && order!.placesGoing === undefined && (
          <p className="text-gray-700 tabular-nums">
            {(gone?.goes ?? 0) === 0 ? t('startOver.removing.notYet') : t('startOver.removing.soFar', { removed: number(gone!.goes), count: number(goes) })}
          </p>
        )}
        {stands && read.isError && (
          <p className="text-xs text-amber-800">
            {t('startOver.unread')} {serverMessage(read.error)}
          </p>
        )}
      </div>

      {state === 'counted' && (
        <>
          <Numbers kinds={order!.counted!.kinds} went={false} />
          {goes > 0 && order!.shared !== undefined && (
            <p className="text-sm font-medium text-gray-900">
              {people === 0 ? t('startOver.shared.link') : people === 1 ? t('startOver.shared.one') : t('startOver.shared.many', { count: number(people) })}
            </p>
          )}
        </>
      )}
      {over && gone !== undefined && <Numbers kinds={gone.kinds} went forGood={order?.because === undefined} />}

      {!mayPress && (stands || offered.ok) && <p className="text-sm text-gray-700">{t('startOver.ownerOnly')}</p>}

      {/* A wrapper for each step, so a button of the step before hands its focus on. */}
      {mayPress && stands && (
        <HandsItsFocusOn key={state} to={() => line.current}>
          {asking && state === 'counted' ? (
            <HandsItsFocusOn to={() => line.current}>
              <Confirmation
                counted={order!.counted!}
                onYes={confirm}
                onNo={() => {
                  back.current = true;
                  setAsking(false);
                }}
              />
            </HandsItsFocusOn>
          ) : (
            <div ref={open} className="flex flex-wrap items-center gap-2">
              {state === 'counted' && goes > 0 && (
                <ActionButton pending={working === 'press'} onClick={() => setAsking(true)}>
                  <Trash2 className="w-3 h-3 text-red-700" aria-hidden="true" />
                  <span className="text-red-700">{goes === 1 ? t('startOver.remove.one') : t('startOver.remove.many', { count: number(goes) })}</span>
                </ActionButton>
              )}
              {onlyGone && (
                <ActionButton pending={working === 'press'} onClick={() => confirm(order!.counted!)}>
                  {t('startOver.counted.draft')}
                </ActionButton>
              )}
              <ActionButton pending={working === 'stop'} onClick={stop}>
                {working !== 'stop' && !nothingGoes && <Square className="w-3 h-3" aria-hidden="true" />}
                {t(nothingGoes ? 'startOver.close' : 'startOver.stop')}
              </ActionButton>
            </div>
          )}
        </HandsItsFocusOn>
      )}

      {over && order.places !== undefined && order.places.length > 0 && mayPress && (
        <HandsItsFocusOn to={() => line.current}>
          <Places key={order.orderedAt} places={order.places} pending={working !== undefined} onAnswer={(which) => press('press', () => answerStartOverPlaces(mappingId, which))} />
        </HandsItsFocusOn>
      )}

      {over && (
        <p className="text-sm">
          <Link to={isSelfHost() ? '/confirm' : `/mappings/${encodeURIComponent(mappingId)}/confirm`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
            {t('mappings.action.reviewAndStart')}
          </Link>
        </p>
      )}

      {mayPress && !stands && offered.ok && (
        <HandsItsFocusOn to={() => line.current}>
          {choosing ? (
            <Chooser
              offered={offered.kinds}
              targetKind={targetKind}
              pending={working === 'press'}
              onCount={(kinds) => press('press', () => orderStartOver(mappingId, kinds))}
              onCancel={() => {
                back.current = true;
                setRefused(undefined);
                setChoosing(false);
              }}
            />
          ) : (
            <div ref={open}>
              <ActionButton
                onClick={() => {
                  setRefused(undefined);
                  setChoosing(true);
                }}
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                {t('startOver.open')}
              </ActionButton>
            </div>
          )}
        </HandsItsFocusOn>
      )}

      {refused !== undefined && (
        <p role="alert">
          <Refused text={refused} />
        </p>
      )}
    </section>
  );
};
