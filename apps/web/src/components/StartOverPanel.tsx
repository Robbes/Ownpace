// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * *BEGIN OPNIEUW* / *START OVER* (workplan 0190 T7; ADR-0024, amended 2027-01-02): low on a migration's own page, in both editions.
 *
 * One press takes out of the new account what this migration put there, and nothing else. It is people's mail and files, so somebody reads what goes
 * before it is counted, and the number before it goes:
 *
 *  1. THE KINDS, all ticked, with what goes and what stays. This press pauses the migration and removes nothing. A kind that an appliance's mapping
 *     file has switched off is named there, and not offered.
 *  2. COUNTING. A pass reads the old account. The page can be closed.
 *  3. THE COUNT: per kind how many go and how many stay, what goes to a bin and what is gone for good, and each reason why something stays, with what
 *     the reader can do about it, and the names folded under it.
 *  4. ONE CONFIRMATION, as *Delete all* and *Remove all old copies* have it: it names the number, *Cancel* comes first and has the focus, Escape closes it,
 *     and the click that ends a double click is no answer. The server refuses it where it counted another number by then.
 *  5. REMOVING, with how far it is, and *Stop*.
 *  6. WHAT CAME OF IT: what went, what stays, why it ended where that was before its end, and the empty folders that it asks about.
 *
 * IT IS AN ORDER, AND NOT A RUN OF THIS PAGE. The migration's own passes carry it out, and the page asks how far they are. What the page says of the
 * work holds while none of them runs as well: an order waits for its turn, and for an account that gave no answer, and nobody tells the page which.
 *
 * WHERE NOTHING GOES there is nothing to confirm, and *Close* ends the order. One case is apart: some of it was gone already. Then the books still say
 * that it was copied, and only the confirmation has it copied again. That forgets what stays as well, and nothing ever takes that away after it. So
 * where something stays, it is asked as the removal is (0190 T10: one file that was gone beside five hundred that could not be read today said
 * *Everything was gone already*, and its one press gave up the five hundred without a question).
 *
 * WHAT WENT COMES AGAIN from the old account, and the page says so where that is known. Not where the two seem to be one account, nor where the old
 * one has far less by now: what went can be in neither, and whoever reads that it is copied again does not look in the bin while it is there.
 *
 * WHO. An owner orders and confirms. *Stop* is for whoever may pause the migration, and that is everybody who has this page.
 *
 * NO COLOUR SAYS ANYTHING ALONE, the line that says how it stands is there from the start, so a screen reader says what comes into it, and a button
 * that goes while it has the focus hands that on to this line.
 */

import React from 'react';
import { Link } from 'react-router';
import { RotateCcw, Square, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DISCOVERY_DOMAINS, type DiscoveryDomain, type StartOver, type StartOverKind, type StartOverPlace, type StartOverResponse, type WhyItStays } from '@openmig/shared';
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
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';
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
/** The name of a group of boxes stands in its frame, and not on it: on a phone one of two lines broke the line of the frame. */
const IN_ITS_BOX = 'float-left mb-2 w-full font-medium text-sm text-gray-900';
const GOES_ON = `${SMALL} border-blue-600 bg-blue-600 text-white hover:bg-blue-700 aria-disabled:opacity-50 aria-disabled:hover:bg-blue-600`;

/** One is said as one, and none as none. Of most of them none is never said: then there is nothing to ask. */
const HOW_MANY = {
  counted: ['startOver.counted.none', 'startOver.counted.one', 'startOver.counted.many'],
  wasGone: ['startOver.counted.none', 'startOver.counted.someGone.one', 'startOver.counted.someGone.many'],
  removed: ['startOver.removed.none', 'startOver.removed.one', 'startOver.removed.many'],
  question: ['startOver.counted.none', 'startOver.question.one', 'startOver.question.many'],
  remove: ['startOver.counted.none', 'startOver.remove.one', 'startOver.remove.many'],
  partForGood: ['startOver.question.toTheBin', 'startOver.question.partForGood.one', 'startOver.question.partForGood.many'],
  unsure: ['startOver.counted.none', 'startOver.question.unsure.one', 'startOver.question.unsure.many'],
  again: ['startOver.counted.none', 'startOver.again.question.one', 'startOver.again.question.many'],
} as const;
function useHowMany() {
  const { t } = useLocale();
  const { number } = useFormatters();
  return (what: keyof typeof HOW_MANY, count: number): string => t(HOW_MANY[what][count === 0 ? 0 : count === 1 ? 1 : 2], { count: number(count) });
}

const ofAll = (kinds: readonly StartOverKind[], what: (kind: StartOverKind) => number): number => kinds.reduce((sum, kind) => sum + what(kind), 0);
const stayOf = ({ stays }: StartOverKind): number => stays.reduce((sum, { count }) => sum + count, 0);

/** What Ownpace could not check today. It can another time, and not any more once the migration forgot what it copied. */
const COULD_NOT_CHECK: readonly WhyItStays[] = ['not_read', 'no_answer'];
const unsureOf = ({ stays }: StartOverKind): number => stays.reduce((sum, { why, count }) => (COULD_NOT_CHECK.includes(why) ? sum + count : sum), 0);
/** What the reader can do about it: before they confirm, after an end that came too early, and once it was forgotten. */
type AboutTheUnsure = 'now' | 'later' | 'forGood';

/** Ends after which nobody can say that the old account still has what went. */
const CAN_BE_IN_NEITHER: readonly (StartOver['because'])[] = ['one_account', 'old_account_has_less'];

/** Why there is no button, where somebody can do something with that. Of the others there is nothing to say. */
const WHY_THERE_IS_NO_BUTTON: Readonly<Partial<Record<string, StringKey>>> = {
  after_cutover: 'startOver.afterCutover',
  switch_under_way: 'startOver.switchUnderWay',
  grant_withdrawn: 'startOver.ended.grant_withdrawn',
};

/** *Folders*, *folders and calendars*: what a writer makes for these kinds, each once. */
function usePlacesOf() {
  const { t } = useLocale();
  const { list } = useFormatters();
  return (kinds: readonly DiscoveryDomain[]): string => list([...new Set(kinds.map((domain) => t(`startOver.placesOf.${domain}`)))]);
}
/** *Email (1,180) and Files (4)*, of those of which there is any. */
function useKindsWithNumbers() {
  const { t } = useLocale();
  const { list, number } = useFormatters();
  return (of: ReadonlyArray<readonly [DiscoveryDomain, number]>): string =>
    list(of.filter(([, count]) => count > 0).map(([domain, count]) => `${t(DOMAIN_STRING_KEY[domain])} (${number(count)})`));
}

/**
 * Whether what goes lies in the bin of the new account then, or is gone for good: as its writer said of each when they were counted. Of one kind
 * in a few words, and of all of them in a sentence. Where it is not said, it is for good.
 */
function useWhereItGoes() {
  const { t } = useLocale();
  const { number } = useFormatters();
  const howMany = useHowMany();
  return {
    of: ({ goes, forGood = goes }: StartOverKind): string | undefined =>
      goes === 0
        ? undefined
        : forGood === 0
          ? t('startOver.toTheBin')
          : forGood === goes
            ? t('startOver.forGood')
            : t('startOver.partForGood', { count: number(forGood) }),
    ofAll: (kinds: readonly StartOverKind[]): string => {
      const [all, forGood] = [ofAll(kinds, ({ goes }) => goes), ofAll(kinds, ({ goes, forGood: many = goes }) => many)];
      return forGood === 0 ? t('startOver.question.toTheBin') : forGood === all ? t('startOver.question.forGood') : howMany('partForGood', forGood);
    },
  };
}

/** Of each kind how many go or went, how many stay and how many were gone. And under it each reason, with the names folded. */
const Numbers: React.FC<{ kinds: readonly StartOverKind[]; went: boolean; unsure: AboutTheUnsure }> = ({ kinds, went, unsure }) => {
  const { t } = useLocale();
  const { number } = useFormatters();
  const placesOf = usePlacesOf();
  const whereItGoes = useWhereItGoes();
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
          {kinds.map((kind) => {
            const goesTo = went ? undefined : whereItGoes.of(kind);
            return (
              <tr key={kind.domain} className="border-t border-gray-100 align-top">
                <th scope="row" className="py-1 font-normal">
                  <DataTypeLabel domain={kind.domain} size={18} />
                  {goesTo !== undefined && <span className="block pl-6.5 text-xs text-gray-600">{goesTo}</span>}
                </th>
                <td className="py-1 pl-4 text-right tabular-nums font-medium">{number(kind.goes)}</td>
                <td className="py-1 pl-4 text-right tabular-nums">{number(stayOf(kind))}</td>
                {someGone && <td className="py-1 pl-4 text-right tabular-nums">{number(kind.alreadyGone)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!went && ofAll(kinds, ({ goes }) => goes) > 0 && (
        <p className="text-sm text-gray-700">{t('startOver.placesToo', { places: placesOf(kinds.map(({ domain }) => domain)) })}</p>
      )}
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
                <p>{[t(`startOver.why.${why}`), COULD_NOT_CHECK.includes(why) ? t(`startOver.unsure.${unsure}`) : ''].filter(Boolean).join(' ')}</p>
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
  switchedOff: string;
  targetKind: string | undefined;
  pending: boolean;
  onCount: (kinds: readonly DiscoveryDomain[]) => void;
  onCancel: () => void;
}> = ({ offered, switchedOff, targetKind, pending, onCount, onCancel }) => {
  const { t } = useLocale();
  const placesOf = usePlacesOf();
  const [left, setLeft] = React.useState<ReadonlySet<DiscoveryDomain>>(new Set());
  const heading = React.useRef<HTMLLegendElement>(null);
  const why = React.useId();
  const kinds = offered.filter((domain) => !left.has(domain));
  React.useLayoutEffect(() => heading.current?.focus(), []);
  const mail = kinds.includes('email');
  // Over JMAP a moved email is found by its id. Over IMAP it has another number, and nobody can tell it from one that was there before.
  const findsWhatMoved = targetKind === 'jmap';
  const lists: ReadonlyArray<readonly [StringKey, readonly string[]]> = [
    [
      'startOver.choose.goes',
      [
        t('startOver.choose.goes.copies'),
        ...(mail ? [t(findsWhatMoved ? 'startOver.choose.goes.mail.moved' : 'startOver.choose.goes.mail')] : []),
        ...(kinds.length > 0 ? [t('startOver.choose.goes.places', { places: placesOf(kinds) })] : []),
      ],
    ],
    [
      'startOver.choose.stays',
      [
        t('startOver.choose.stays.oldAccount'),
        t('startOver.choose.stays.before'),
        t('startOver.choose.stays.onlyCopy'),
        ...(mail && !findsWhatMoved ? [t('startOver.choose.stays.mail')] : []),
      ],
    ],
  ];
  return (
    <fieldset
      className="min-w-0 p-3 rounded-lg border border-gray-300 bg-gray-50 space-y-3"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onCancel();
      }}
    >
      <legend ref={heading} tabIndex={-1} className={`${IN_ITS_BOX} rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600`}>
        {t('startOver.choose')}
      </legend>
      <ul className="clear-both space-y-1">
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
      {switchedOff !== '' && <p className="text-sm text-gray-700">{switchedOff}</p>}
      {lists.map(([key, lines]) => (
        <div key={key} className="text-sm text-gray-700">
          <h4 className="font-medium text-gray-900">{t(key)}</h4>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ))}
      <div className="space-y-1 text-sm text-gray-700">
        {kinds.some((domain) => domain === 'file' || domain === 'calendar') && <p>{t('startOver.choose.shared')}</p>}
        <p>{t('startOver.choose.bin')}</p>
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
          className={GOES_ON}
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

/** The question once more, with what there is to know before the answer. `removes` is the one that takes something away. */
const Confirmation: React.FC<{
  question: string;
  lead: readonly string[];
  yes: string;
  removes: boolean;
  onYes: () => void;
  onNo: () => void;
}> = ({ question, lead, yes, removes, onYes, onNo }) => {
  const { t } = useLocale();
  const dialog = React.useRef<HTMLDivElement>(null);
  const cancel = React.useRef<HTMLButtonElement>(null);
  const openedAt = React.useRef(Date.now());
  const [asks, says] = [React.useId(), React.useId()];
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
      aria-labelledby={asks}
      aria-describedby={says}
      tabIndex={-1}
      className={`p-3 rounded-lg border space-y-2 outline-none ${removes ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50'}`}
      onKeyDown={onKeyDown}
    >
      <p id={asks} className={`font-medium text-sm ${removes ? 'text-red-900' : 'text-amber-900'}`}>
        {question}
      </p>
      <div id={says} className="space-y-1 text-sm text-gray-800">
        {/* The first is what nobody can take back. */}
        {lead.map((line) => (
          <p key={line} className="first:font-medium">
            {line}
          </p>
        ))}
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
            onYes();
          }}
          className={removes ? REMOVES : GOES_ON}
        >
          {removes && <Trash2 className="w-3 h-3" aria-hidden="true" />}
          {yes}
        </button>
      </div>
    </div>
  );
};

/** The empty folders, calendars and lists of which nobody wrote down who made them. None is ticked, and nothing waits for the answer. */
const Places: React.FC<{
  places: readonly StartOverPlace[];
  /** And how many more there are of a kind than the list has. */
  more: NonNullable<StartOver['morePlaces']>;
  pending: boolean;
  onAnswer: (which: readonly StartOverPlace[]) => void;
}> = ({ places, more, pending, onAnswer }) => {
  const { t } = useLocale();
  const { number } = useFormatters();
  const placesOf = usePlacesOf();
  const withNumbers = useKindsWithNumbers();
  const [ticked, setTicked] = React.useState<ReadonlySet<StartOverPlace>>(new Set());
  const [lead, why] = [React.useId(), React.useId()];
  const [some, all] = [ticked.size > 0, ticked.size === places.length];
  const unnamed = withNumbers(DISCOVERY_DOMAINS.map((domain) => [domain, more[domain] ?? 0]));
  return (
    <fieldset aria-describedby={lead} className="min-w-0 p-3 rounded-lg border border-gray-300 space-y-2">
      <legend className={IN_ITS_BOX}>{t('startOver.places.question', { places: placesOf(places.map(({ domain }) => domain)) })}</legend>
      <div id={lead} className="clear-both space-y-1 text-sm text-gray-700">
        <p>{t('startOver.places.lead')}</p>
        {unnamed !== '' && <p>{t('startOver.places.more', { kinds: unnamed })}</p>}
      </div>
      {places.length > 1 && (
        <label className="inline-flex items-start gap-2 text-sm font-medium text-gray-900">
          <input
            ref={(box) => {
              if (box) box.indeterminate = some && !all;
            }}
            type="checkbox"
            className="mt-1"
            checked={all}
            onChange={() => setTicked(new Set(all ? [] : places))}
          />
          {t('startOver.places.all', { count: number(places.length) })}
        </label>
      )}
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
          aria-disabled={pending || !some || undefined}
          aria-describedby={!some ? why : undefined}
          onClick={(event) => {
            if (!pending && some && event.detail <= 1) onAnswer(places.filter((place) => ticked.has(place)));
          }}
          className={REMOVES}
        >
          <Trash2 className="w-3 h-3" aria-hidden="true" />
          {!some
            ? t('startOver.places.remove.none')
            : ticked.size === 1
              ? t('startOver.places.remove.one')
              : t('startOver.places.remove.many', { count: number(ticked.size) })}
        </button>
        {!some && (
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
  const { number, dateTime, list } = useFormatters();
  const howMany = useHowMany();
  const placesOf = usePlacesOf();
  const withNumbers = useKindsWithNumbers();
  const whereItGoes = useWhereItGoes();
  const queryClient = useQueryClient();
  // Everybody who has this page may pause the migration, and so may stop this. The rest is an owner's.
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
  // What the rest of the page says rests on this: it is paused, it is starting over, it is as before its start. So that is read again at each step.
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
  /** What is sent is the count that it was asked about. */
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

  const { offered, isADraft, switchedOff = [] } = read.data;
  const stands = order !== undefined && state !== 'ended';
  const over = order !== undefined && state === 'ended' && (lifecycle === undefined || lifecycle === 'paused');
  const whyNot = offered.ok ? undefined : offered.why;
  const whyNoButton = whyNot === undefined ? undefined : WHY_THERE_IS_NO_BUTTON[whyNot];
  const kindsSwitchedOff = switchedOff.length === 0 ? '' : t('startOver.choose.switchedOff', { kinds: list(switchedOff.map((domain) => t(DOMAIN_STRING_KEY[domain]))) });
  if (!stands && !over && !offered.ok && whyNoButton === undefined && kindsSwitchedOff === '') return null;

  const counted = state === 'counted' ? order!.counted : undefined;
  const goes = order?.counted?.goes ?? 0;
  const kinds = counted?.kinds ?? [];
  const [stays, wasGone, unsure] = [ofAll(kinds, stayOf), ofAll(kinds, ({ alreadyGone }) => alreadyGone), ofAll(kinds, unsureOf)];
  /** What its owner can confirm of this count. Of what was gone already, that it may be copied again. */
  const canConfirm = counted === undefined ? undefined : goes > 0 ? 'removal' : wasGone > 0 ? 'again' : undefined;
  const nothingGoes = counted !== undefined && canConfirm === undefined;
  const gone = order?.removed;
  const people = order?.shared?.people ?? 0;
  /** The empty ones at its end: whether this reader is asked about them, and else how many of each kind there are, as far as anybody told. */
  const asksAboutPlaces = over && mayPress && (order.places?.length ?? 0) > 0;
  const left = over && !asksAboutPlaces ? DISCOVERY_DOMAINS.map((domain) => [domain, (order.morePlaces?.[domain] ?? 0) + (order.places ?? []).filter((one) => one.domain === domain).length] as const).filter(([, count]) => count > 0) : [];

  /** How it stands, in the one line that a screen reader is told of. */
  const said = ((): readonly string[] => {
    if (order === undefined) return [];
    switch (order.state) {
      case 'counting':
        return [t('startOver.counting'), t('startOver.canClose')];
      case 'counted':
        return [
          howMany('counted', goes),
          nothingGoes ? t('startOver.counted.none.close') : '',
          canConfirm !== 'again' ? '' : stays === 0 ? t('startOver.counted.allGone') : howMany('wasGone', wasGone),
        ];
      case 'removing':
        return [
          order.placesGoing !== undefined
            ? t('startOver.removing.places', { places: placesOf(order.kinds) })
            : goes === 0
              ? t('startOver.removing.again')
              : t('startOver.removing', { places: placesOf(order.kinds) }),
          t('startOver.canClose'),
        ];
      case 'ended': {
        if (!over) return [];
        const places = gone?.places ?? 0;
        // So far as it got: of what went, the books say no more that it was copied. Then a start copies it again, from the old account.
        const comesAgain = ofAll(gone?.kinds ?? [], (kind) => kind.goes + kind.alreadyGone) > 0 && !CAN_BE_IN_NEITHER.includes(order.because);
        // One went that is in no number, where that could not be written down. So it does not say then that nothing did.
        const isNone = (gone?.goes ?? 0) === 0 && order.because === 'not_written_down';
        return [
          isNone ? '' : howMany('removed', gone?.goes ?? 0),
          places === 0 ? '' : t('startOver.removed.places', { places: placesOf(order.kinds), count: number(places) }),
          order.because !== undefined ? t(`startOver.ended.${order.because}`) : '',
          isADraft ? t(isSelfHost() ? 'startOver.draft.selfhost' : 'startOver.draft') : t(comesAgain ? 'startOver.paused.again' : 'startOver.paused'),
        ];
      }
    }
  })();

  return (
    <section ref={section} id={START_OVER_ID} aria-labelledby={`${START_OVER_ID}-title`} data-start-over={state ?? 'none'} className="mt-8 scroll-mt-20 border-t border-gray-200 pt-4 space-y-3">
      <div>
        <h3 ref={heading} id={`${START_OVER_ID}-title`} tabIndex={-1} className="text-base font-semibold text-gray-900 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
          {t('startOver.title')}
        </h3>
        <p className="mt-1 text-sm text-gray-600">{t(whyNoButton !== undefined && !stands && !over ? whyNoButton : 'startOver.intro')}</p>
      </div>

      {/* The line stands beside its numbers, and they are not in it: they would be said again every few seconds. */}
      <div className={order === undefined ? undefined : 'space-y-1 text-sm'}>
        <p
          ref={line}
          role="status"
          tabIndex={-1}
          className="text-gray-900 rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {[...said, working === 'stop' && stands ? t('startOver.stopping') : ''].filter(Boolean).join(' ')}
        </p>
        {over && order.endedAt !== undefined && (
          <time dateTime={order.endedAt} className="text-xs text-gray-600">
            {dateTime(order.endedAt)}
          </time>
        )}
        {state === 'removing' && order!.placesGoing === undefined && goes > 0 && (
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

      {counted !== undefined && (
        <>
          <Numbers kinds={kinds} went={false} unsure={nothingGoes ? 'later' : 'now'} />
          {goes > 0 && order!.shared !== undefined && (
            <div className="space-y-1 text-sm text-gray-700">
              <p className="font-medium text-gray-900">
                {people === 0 ? t('startOver.shared.link') : people === 1 ? t('startOver.shared.one') : t('startOver.shared.many', { count: number(people) })}
              </p>
              <p>{t('startOver.shared.known')}</p>
            </div>
          )}
        </>
      )}
      {/* Back at the beginning also where somebody stopped it while its folders went: by then it has forgotten what it copied. */}
      {over && gone !== undefined && <Numbers kinds={gone.kinds} went unsure={order?.because === undefined || isADraft ? 'forGood' : 'later'} />}

      {!mayPress && !stands && offered.ok && <p className="text-sm text-gray-700">{t('startOver.ownerOnly')}</p>}
      {!mayPress && canConfirm !== undefined && <p className="text-sm text-gray-700">{t('startOver.ownerConfirms')}</p>}

      {/* A wrapper for each step, so a button of the step before hands its focus on. */}
      {stands && (
        <HandsItsFocusOn key={state} to={() => line.current}>
          {asking && mayPress && canConfirm !== undefined ? (
            <HandsItsFocusOn to={() => line.current}>
              <Confirmation
                {...(canConfirm === 'removal'
                  ? {
                      question: howMany('question', goes),
                      lead: [
                        whereItGoes.ofAll(kinds),
                        t('startOver.question.again'),
                        t('startOver.question.checked'),
                        ...(unsure > 0 ? [howMany('unsure', unsure)] : []),
                        t('startOver.question.others'),
                      ],
                      yes: howMany('remove', goes),
                      removes: true,
                    }
                  : { question: howMany('again', stays), lead: [t('startOver.again.lead'), t('startOver.again.gone')], yes: t('startOver.again'), removes: false })}
                onYes={() => confirm(counted!)}
                onNo={() => {
                  back.current = true;
                  setAsking(false);
                }}
              />
            </HandsItsFocusOn>
          ) : (
            <div ref={open} className="flex flex-wrap items-center gap-2">
              {mayPress && canConfirm === 'removal' && (
                <ActionButton pending={working === 'press'} onClick={() => setAsking(true)}>
                  <Trash2 className="w-3 h-3 text-red-700" aria-hidden="true" />
                  <span className="text-red-700">{howMany('remove', goes)}</span>
                </ActionButton>
              )}
              {mayPress && canConfirm === 'again' && (
                // Where nothing stays there is nothing to forget, and so nothing to ask.
                <ActionButton pending={working === 'press'} onClick={() => (stays > 0 ? setAsking(true) : confirm(counted!))}>
                  {t('startOver.again')}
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

      {left.length > 0 && <p className="text-sm text-gray-700">{t('startOver.places.left', { places: placesOf(left.map(([domain]) => domain)), kinds: withNumbers(left) })}</p>}
      {asksAboutPlaces && (
        <HandsItsFocusOn to={() => line.current}>
          <Places
            key={order.orderedAt}
            places={order.places!}
            more={order.morePlaces ?? {}}
            pending={working !== undefined}
            onAnswer={(which) => press('press', () => answerStartOverPlaces(mappingId, which))}
          />
        </HandsItsFocusOn>
      )}

      {over && (
        <p className="text-sm">
          <Link to={isSelfHost() ? '/confirm' : `/mappings/${encodeURIComponent(mappingId)}/confirm`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
            {t('mappings.action.reviewAndStart')}
          </Link>
        </p>
      )}

      {/* No button, and why: also under what came of the last time, where that does not say it already. */}
      {over && whyNoButton !== undefined && order.because !== whyNot && <p className="text-sm text-gray-700">{t(whyNoButton)}</p>}
      {!stands && !offered.ok && kindsSwitchedOff !== '' && <p className="text-sm text-gray-700">{kindsSwitchedOff}</p>}
      {mayPress && !stands && offered.ok && (
        <HandsItsFocusOn to={() => line.current}>
          {choosing ? (
            <Chooser
              offered={offered.kinds}
              switchedOff={kindsSwitchedOff}
              targetKind={targetKind}
              pending={working === 'press'}
              onCount={(chosen) => press('press', () => orderStartOver(mappingId, chosen))}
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
