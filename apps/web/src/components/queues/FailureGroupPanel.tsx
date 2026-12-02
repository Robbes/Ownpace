// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * One decision over a GROUP of failures (2026-09-12).
 *
 * A connector bug parks items by the dozen, and **its fix parks nothing** —
 * parking is a stored attempt count, and deploying a fix does not lower it.
 * Live 2026-09-11: a non-recursive MKCOL refused every file in a subfolder, the
 * fix landed, and 82 files stayed exactly where they were with the migration
 * reporting itself complete over the hole. Clearing them meant 82 presses or
 * SQL against the ledger.
 *
 * ## What this panel is for, and what the per-row buttons are for
 *
 * "Migrate without all of these" above the list already presses `accept` on
 * every undecided row, in a loop. That is the right shape for a screenful of
 * items a person has just read. This is the other case: a wording shared by
 * items the screen may not even be showing all of, and a `retry` — which is
 * TWO things, zeroing the attempts AND clearing the mapping's cursors
 * (ADR-0020). A loop pays for the second one once per item.
 *
 * ## The count is shown before the press, and it is the SAME count
 *
 * The queue is already in the browser, so the panel can say how many rows a
 * match reaches before anybody presses anything. That number must be the
 * number the server changes, which is why the caller passes BOTH sections:
 * `needsDecision` and `retrying` are both `status = 'failed'` rows, and a
 * preview drawn from the parked half alone would promise three and do four.
 * (The repo has been here: a digest that said four pointing at a queue showing
 * three sent the owner hunting for an item that did not exist.)
 *
 * The filter here mirrors the server's exactly — `===` on the domain and
 * `String.includes` on the error. The substring is LITERAL on both sides: `%`
 * and `_` are LIKE's own wildcards, and PgLedger escapes them precisely so a
 * needle out of a real filename (`(50%).pdf`) means what it looks like.
 *
 * ## It refuses to press with nothing selected
 *
 * The server answers 400 to a match that narrows on neither field, and this
 * disables the buttons for the same reason rather than a different one: the
 * queue also holds policy refusals, which re-park the moment they are seen
 * again, so "retry everything" costs a refetch per undecidable item and
 * changes nothing about them. The disabled state is a courtesy, not the
 * boundary — if it were bypassed the server would still refuse, and that
 * refusal is shown verbatim like every other one on this surface.
 */

import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { DecisionEffectFields, DiscoveryDomain, FailureCategory, ItemFailure } from '@openmig/shared';
import { useT } from '../../i18n/index.tsx';
import { Hint } from '../Hint.tsx';
import { ActionButton, Refused, ServedEffect, servedOf } from './primitives.tsx';
import { DecisionRefusedError, decideFailureGroup } from '../../services/operating-service.ts';
import { DOMAIN_STRING_KEY } from '../../i18n/domain-words.ts';
// The same sentences the rows print, chosen the same way, by category and by
// the migration's source (0150 D9): the group and its members have to be
// called one thing.
import { remedyKey } from '../../i18n/failure-key.ts';
import { SendItToUs } from '../SendItToUs.tsx';
import { serverMessage } from '../../services/api.ts';

/**
 * The server's match, applied to the rows already on screen.
 *
 * Exported so the guard can hold it against the SQL's behaviour without
 * rendering anything — the two have to agree about `%`, about an empty
 * substring, and about which rows a domain-only match reaches.
 */
export function matchingFailures(
  failures: readonly ItemFailure[],
  match: {
    readonly domain?: string;
    readonly category?: string;
    readonly errorContains?: string;
  },
): readonly ItemFailure[] {
  const needle = match.errorContains ?? '';
  return failures.filter(
    (f) =>
      (!match.domain || f.domain === match.domain) &&
      // EXACT, and a row with NO category is reached by no category match —
      // `f.category` is undefined there, and the SQL's `=` never matches its
      // NULL either. The two have to agree about this or the count promised
      // here is not the count the server changes.
      (!match.category || f.category === match.category) &&
      // Literal, exactly as the ledger's escaped LIKE is.
      (needle === '' || f.lastError.includes(needle)),
  );
}

/**
 * The groups the rows on screen actually fall into, biggest first.
 *
 * The owner, on being shown a box to type a substring into (2026-09-17):
 * *"why now detail groups that share sumilarities and offer those to pick from
 * to do bulk actions?"* Typing a needle is how somebody describes a group they
 * have already worked out; this is the product reading the groups off its own
 * rows and offering them.
 *
 * KIND CROSSED WITH CATEGORY, because those are the two words the row already
 * shows. The error prose is deliberately not a grouping key: it carries paths,
 * UIDs and status lines, so no two rows share it exactly and any scheme for
 * deciding they are "similar enough" would be this screen inventing a
 * similarity the server cannot then reproduce. The fold-out still takes a
 * substring for the cases a person can see and the categories cannot.
 *
 * A group with NO category is returned too, and is the one a caller must not
 * offer a bulk press for: it can only be described to the server as its domain,
 * which would reach every OTHER category in that domain as well. `pressable`
 * says so rather than leaving each caller to work it out.
 */
export function failureGroups(
  failures: readonly ItemFailure[],
): ReadonlyArray<{
  readonly domain: DiscoveryDomain;
  readonly category?: FailureCategory;
  readonly count: number;
  /**
   * How many of `count` are already queued to be tried again — the rows in
   * "Still trying" rather than "Waiting on you".
   *
   * `count` covers both on purpose: the group's buttons reach both, and a
   * total over half the rows it changes would misstate what a press does. But
   * a total that never moves makes a press that WORKED look like it did
   * nothing. The owner retried nine rows one by one on 2026-09-22, refreshed,
   * saw "20 items" and "13 items" exactly as before, and reasonably concluded
   * the buttons were broken — while "Waiting on you" had gone from 33 to 24.
   * The row now says how much of its total is already on its way.
   */
  readonly retrying: number;
  readonly pressable: boolean;
}> {
  const byKey = new Map<
    string,
    { domain: DiscoveryDomain; category?: FailureCategory; count: number; retrying: number }
  >();
  for (const f of failures) {
    const key = `${f.domain}\u0000${f.category ?? ''}`;
    // Parked means waiting on a person; anything else is queued for the next pass.
    const queued = f.needsDecision ? 0 : 1;
    const seen = byKey.get(key);
    if (seen) {
      seen.count += 1;
      seen.retrying += queued;
      continue;
    }
    byKey.set(key, {
      domain: f.domain,
      ...(f.category ? { category: f.category } : {}),
      count: 1,
      retrying: queued,
    });
  }
  return [...byKey.values()]
    .map((g) => ({ ...g, pressable: g.category !== undefined }))
    .sort((a, b) =>
      // Biggest first, then a stable order so the list does not reshuffle
      // between renders of the same queue.
      b.count - a.count ||
      a.domain.localeCompare(b.domain) ||
      (a.category ?? '').localeCompare(b.category ?? ''),
    );
}

type Outcome =
  | { readonly state: 'idle' }
  | { readonly state: 'pending' }
  // Both halves of what the press did, as served: the line follows the
  // reader's language (workplan 0159 §6 item 18).
  | { readonly state: 'done'; readonly served: Partial<DecisionEffectFields> }
  | { readonly state: 'refused'; readonly text: string };

export const FailureGroupPanel: React.FC<{
  mappingId: string;
  /** EVERY failed row on this screen — both sections. See the docblock. */
  failures: readonly ItemFailure[];
  /** The migration's source kind, from the queue, for the remedy (0150 D9). */
  sourceKind?: string;
  /** And its destination's (0160, T2b): a Cirrux account's name refusals. */
  targetKind?: string;
  /**
   * The rows carry no provider text (ADR-0035 decision 5), so there is nothing
   * to match a substring against, and the server refuses one: the box goes.
   */
  textWithheld?: boolean;
}> = ({ mappingId, failures, sourceKind, targetKind, textWithheld = false }) => {
  const t = useT();
  const queryClient = useQueryClient();
  const [domain, setDomain] = React.useState('');
  const [errorContains, setErrorContains] = React.useState('');
  /**
   * One outcome, tagged with WHICH press it belongs to.
   *
   * There are now several buttons on this panel. A single untagged outcome
   * would put "82 items" under whichever group the reader happened to look at
   * next, which on a surface that decides what happens to somebody's data is
   * not a cosmetic mistake.
   */
  const [outcome, setOutcome] = React.useState<{
    readonly on: string;
    readonly result: Outcome;
  }>({ on: '', result: { state: 'idle' } });

  const needle = errorContains.trim();
  // Offered from the rows that are actually here, so the select cannot name a
  // domain with nothing in it and then report "nothing matched".
  const domains: readonly DiscoveryDomain[] = [...new Set(failures.map((f) => f.domain))].sort();
  const matched = matchingFailures(failures, {
    ...(domain ? { domain } : {}),
    ...(needle ? { errorContains: needle } : {}),
  }).length;
  const narrowed = domain !== '' || needle !== '';
  const manualMatch = {
    ...(domain ? { domain: domain as DiscoveryDomain } : {}),
    ...(needle ? { errorContains: needle } : {}),
  };
  const manual: Outcome = outcome.on === 'manual' ? outcome.result : { state: 'idle' };

  const press = (
    on: string,
    action: 'retry' | 'accept',
    match: {
      readonly domain?: DiscoveryDomain;
      readonly category?: FailureCategory;
      readonly errorContains?: string;
    },
  ) => {
    setOutcome({ on, result: { state: 'pending' } });
    void decideFailureGroup(mappingId, action, match)
      .then((r) => {
        setOutcome({ on, result: { state: 'done', served: servedOf(r) } });
        // Re-read rather than patch: the server decides what the decision did
        // to the queue, and guessing it here would be a second copy of rules
        // that already exist once.
        void queryClient.invalidateQueries({ queryKey: ['failures'] });
      })
      .catch((err: unknown) => {
        if (err instanceof DecisionRefusedError) {
          const { refusal } = err;
          setOutcome({
            on,
            // `message` on managed (workplan 0182 T3), `reason` or `hint` on the appliance.
            result: { state: 'refused', text: refusal.message ?? refusal.reason ?? refusal.hint ?? refusal.error },
          });
          return;
        }
        setOutcome({
          on,
          result: {
            state: 'refused',
            text: err instanceof Error ? serverMessage(err) : t('common.requestFailed'),
          },
        });
      });
  };

  /**
   * The groups this queue actually holds, biggest first, of two items or more.
   *
   * A group of one is not offered (the UX sweep, 2026-10-17: six groups of
   * one item each, every one repeating its row's remedy and its row's two
   * buttons). Its row already does exactly what its group would, and the
   * owner asked for groups that SHARE something (2026-09-17).
   * `failureGroups` still counts every row; only what is offered is narrowed.
   */
  const offered = failureGroups(failures).filter((g) => g.count >= 2);

  return (
    <div className="mb-4 p-3 border border-gray-200 rounded-lg bg-gray-50">
      {/* An h4: the card it sits in is headed by an h3 (axe 'heading-order'). */}
      <h4 className="text-sm font-semibold text-gray-900 mb-1">{t('failures.group.title')}</h4>
      <Hint className="mb-2" text={t('failures.group.hint')} why={t('failures.group.hint.why')} />

      {/*
        THE GROUPS, READ OFF THE ROWS (the owner, 2026-09-17: *"why now detail
        groups that share sumilarities and offer those to pick from to do bulk
        actions?"*). The box below still takes a substring, because a person
        can see a shared wording the categories cannot — but it is now the
        second answer, folded away, instead of the only one.
      */}
      {offered.length > 0 && (
        <>
          <p className="text-xs font-medium text-gray-700">{t('failures.group.found')}</p>
          <ul className="mt-1 mb-3 space-y-1">
            {offered.map((g) => {
              const key = `${g.domain}/${g.category ?? ''}`;
              const mine = outcome.on === key ? outcome.result : { state: 'idle' as const };
              return (
                <li
                  key={key}
                  className="flex flex-wrap items-center gap-2 p-2 bg-white border border-gray-200 rounded"
                >
                  <span className="text-xs font-medium text-gray-900">
                    {t(DOMAIN_STRING_KEY[g.domain])}
                  </span>
                  <span className="text-xs text-gray-700 flex-1 min-w-[10rem]">
                    {g.category ? (
                      <>
                        {t(remedyKey(g.category, sourceKind, { targetKind }))}{' '}
                        <SendItToUs category={g.category} dataType={g.domain} migrationId={mappingId} />
                      </>
                    ) : (
                      // NOT PRESSABLE, and it says why rather than sitting there
                      // greyed out. Its only description to the server would be
                      // its domain, which reaches every other category in that
                      // domain too — so the count above the button would be a
                      // promise the press does not keep.
                      <Hint
                        text={t('failures.group.noCategory')}
                        why={t('failures.group.noCategory.why')}
                      />
                    )}
                  </span>
                  <span className="text-xs text-gray-500 whitespace-nowrap tabular-nums">
                    {g.count === 1
                      ? t('failures.group.items.one')
                      : t('failures.group.items.many', { count: String(g.count) })}
                    {/* The same words as the section they are listed in, so the
                        reader knows where to find them. */}
                    {g.retrying > 0 && (
                      <>
                        {' \u00b7 '}
                        {g.retrying === 1
                          ? t('failures.group.stillTrying.one')
                          : t('failures.group.stillTrying.many', { count: String(g.retrying) })}
                      </>
                    )}
                  </span>
                  {g.pressable && (
                    <>
                      <ActionButton
                        pending={mine.state === 'pending'}
                        title={t('failures.retryCost')}
                        onClick={() =>
                          press(key, 'retry', {
                            domain: g.domain,
                            ...(g.category ? { category: g.category } : {}),
                          })
                        }
                      >
                        {t('failures.group.retry')}
                      </ActionButton>
                      <ActionButton
                        pending={mine.state === 'pending'}
                        onClick={() =>
                          press(key, 'accept', {
                            domain: g.domain,
                            ...(g.category ? { category: g.category } : {}),
                          })
                        }
                      >
                        {t('failures.group.accept')}
                      </ActionButton>
                    </>
                  )}
                  {mine.state === 'done' && <ServedEffect served={mine.served} />}
                  {mine.state === 'refused' && <Refused text={mine.text} />}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/*
        The typed match, kept and folded. It is the answer for a wording the
        nine categories cannot separate — one connector defect inside one
        category, which is the case this panel was built for in the first
        place (82 files behind a non-recursive MKCOL).
      */}
      <details className="text-xs">
        <summary className="cursor-pointer text-gray-700">{t('failures.group.manual')}</summary>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <label className="text-xs text-gray-700">
            <span className="block mb-1">{t('failures.group.domain')}</span>
            <select
              value={domain}
              onChange={(e) => {
                setDomain(e.target.value);
                setOutcome({ on: '', result: { state: 'idle' } });
              }}
              className="px-2 py-1 text-xs border border-gray-300 rounded bg-white"
            >
              <option value="">{t('failures.group.domain.any')}</option>
              {domains.map((d) => (
                <option key={d} value={d}>
                  {t(DOMAIN_STRING_KEY[d])}
                </option>
              ))}
            </select>
          </label>
          {!textWithheld && (
            <label className="text-xs text-gray-700 flex-1 min-w-[12rem]">
              <span className="block mb-1">{t('failures.group.error')}</span>
              <input
                type="text"
                value={errorContains}
                placeholder={t('failures.group.error.placeholder')}
                onChange={(e) => {
                  setErrorContains(e.target.value);
                  setOutcome({ on: '', result: { state: 'idle' } });
                }}
                className="w-full px-2 py-1 text-xs border border-gray-300 rounded bg-white"
              />
            </label>
          )}
        </div>
        <p className="mt-2 text-xs text-gray-600">
          {narrowed
            ? t('failures.group.matches', { count: String(matched), total: String(failures.length) })
            : t('failures.group.needsNarrowing')}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {/*
            Disabled until the match narrows, and while nothing matches: pressing
            either one would be a request the server answers with a refusal or a
            `matched: 0`, and offering a button whose only outcome is "nothing
            happened" is how somebody concludes the screen is broken.
          */}
          <ActionButton
            pending={manual.state === 'pending' || !narrowed || matched === 0}
            title={t('failures.retryCost')}
            onClick={() => press('manual', 'retry', manualMatch)}
          >
            {t('failures.group.retry')}
          </ActionButton>
          <ActionButton
            pending={manual.state === 'pending' || !narrowed || matched === 0}
            onClick={() => press('manual', 'accept', manualMatch)}
          >
            {t('failures.group.accept')}
          </ActionButton>
          {manual.state === 'done' && <ServedEffect served={manual.served} />}
          {manual.state === 'refused' && <Refused text={manual.text} />}
        </div>
      </details>
    </div>
  );
};
