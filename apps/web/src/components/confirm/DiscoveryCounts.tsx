// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * What discovery found, and the two things about it the customer must be told
 * before they press start (ADR-0026).
 *
 * This existed TWICE before: once as hand-rolled HTML in
 * `apps/selfhost/src/confirm-page.ts` and once as JSX in
 * `ConfirmMigration.tsx`. Same table, same two warnings, same reasoning,
 * maintained in two languages — and they had already drifted, because the
 * server-rendered copy learned about the adoption count and the React one was
 * typed against a stale local `DiscoveryRecord` that silently dropped it. One
 * component, both flows.
 *
 * The two warnings are not decoration. Each says we will change something the
 * customer did not ask us to change, and the confirm screen is the last moment
 * they can object.
 */

import React from 'react';
import { Loader2 } from 'lucide-react';
import { domainsCountedBeforeTheirError, type DiscoveryDomain, type DiscoveryRecord } from '@openmig/shared';
import { useFormatters, useLocale } from '../../i18n/index.tsx';
import { formatBytes } from '../../i18n/bytes.ts';
// The dictionary's own domain words — the old local map silently bypassed
// them, so the table said "Email" beside screens saying the translated word.
// Moved to `i18n/domain-words.ts` (workplan 0113 T5): it was one of four
// copies of the same map, and a fifth domain reached only whichever was
// remembered.
import { DOMAIN_STRING_KEY as DOMAIN_KEY } from '../../i18n/domain-words.ts';
import { nativeKindKey } from '../../i18n/native-kind-key.ts';
import { refusedByKind } from './native-refusals.tsx';

// Moved to `i18n/bytes.ts` (2026-09-02) so the measured-volume line can share
// it; re-exported here for the importers this file already has.
export { formatBytes };

/**
 * Refused native files across every domain, by kind, biggest first and zeroes
 * dropped.
 *
 * Sorted so the number a person acts on leads. Zeroes dropped because `{}` and
 * `{presentation: 0}` mean the same thing to a reader and only one of them is
 * worth a line — and a domain that never looked contributes nothing at all,
 * which is the distinction the column's nullability exists to keep.
 */
/**
 * WHAT IS STILL COMING IS PART OF THE ANSWER (2026-09-07).
 *
 * `scanning` was a single boolean, and it was false the moment the FIRST
 * domain landed. From then on this table showed whatever had arrived so far
 * as though it were the whole answer. The owner's preflight over a four-domain
 * migration therefore read as a finished three-row table — three counts, no
 * fourth row, and nothing anywhere saying a fourth was on its way. He refreshed
 * by hand to find it.
 *
 * Discovery lands one domain at a time, because each opens its own connector
 * and walks its own provider, and a mailbox takes longer than a to-do list. A
 * screen that can only say "started" or "finished" cannot describe that, and
 * the failure mode is the worst one available: a number that looks complete
 * and is not.
 *
 * So the component is told what to EXPECT — the domains the migration carries
 * — and says which of them have not answered yet. Rows appear as they land,
 * and the sentence under them names the ones still counting.
 *
 * `expected` is optional and the fall-back is the old behaviour: a caller that
 * cannot know the selection (nothing today) still gets a table, just without
 * the sentence. It is not defaulted to every domain — that would put a
 * permanent "still counting: Email" under a migration that carries no mail,
 * which is the screen-side twin of the defect `resolveDiscoveryJob` removed.
 */
export const DiscoveryCounts: React.FC<{
  domains: ReadonlyArray<DiscoveryRecord>;
  /**
   * Every domain this migration carries. The rows still to come are these
   * minus the ones that have landed — a domain that answered with an error
   * HAS landed: `lastError` is a final answer, and waiting on it for ever
   * would be the same silence in a different place.
   */
  expected?: ReadonlyArray<DiscoveryDomain>;
  /**
   * The caller has stopped waiting (its poll hit its ceiling), so say the
   * longer sentence. Not an error: a domain that has not answered in five
   * minutes has not failed, it is slow, and a large mailbox genuinely is.
   */
  slow?: boolean;
}> = ({ domains, expected, slow }) => {
  const { t, locale } = useLocale();
  const { number, list } = useFormatters();
  const landed = new Set(domains.map((d) => d.domain));
  const pending = (expected ?? []).filter((d) => !landed.has(d));
  // Rows carrying BOTH a count and an error: the count is the last successful
  // pass's, the error is the latest attempt's, and the table on its own gives
  // the reader no way to tell. See `domainsCountedBeforeTheirError`.
  const countedEarlier = domainsCountedBeforeTheirError(domains);
  // A subset of `items`: these ARE migrated. Shown because we modify them.
  const generatedId = domains.reduce((sum, d) => sum + (d.generatedIdItems ?? 0), 0);
  // NOT a subset of `items`: messages the source could not list at all
  // (Microsoft 365 mail without an internetMessageId, read through Graph). They
  // stay behind, so the owner reads that before Start rather than finding it
  // out from a mailbox that came up short.
  const unlisted = domains.reduce((sum, d) => sum + (d.unlistedItems ?? 0), 0);
  // NOR A SUBSET OF `items`: the mail in Trash and Spam, which no pass copies
  // (2026-12-23). It was counted with the rest, so a person was promised it
  // here and missed it after the switch. Named by folder, as their own mailbox
  // names it, because that is where they would go and look.
  const leftOut = domains.flatMap((d) => (d.perCollection ?? []).filter((c) => c.excluded !== undefined && c.items > 0));
  const leftOutItems = leftOut.reduce((sum, c) => sum + c.items, 0);
  // An account the person connected themselves: its folders' names are not sent
  // to this page (ADR-0035 decision 5), so the reason stands in for them. The
  // count leaves out these two; any other would be said as the API words it.
  const leftOutFolder = (c: (typeof leftOut)[number]): string => {
    if (c.name !== '') return c.name;
    if (c.excluded === 'trash') return t('discovery.leftOut.trash');
    return c.excluded === 'junk' ? t('discovery.leftOut.junk') : (c.excluded ?? '');
  };
  // GMAIL'S OWN COUNT (the owner, 2026-11-24): All Mail's figure, read from
  // Gmail, beside what will be copied. The Check compares against it, so the
  // number a person approves here is the number a loss would fail.
  const sourceTotal = domains.find((d) => d.domain === 'email')?.sourceTotal;
  // Items the destination already holds under a key matching something in the
  // source: we keep the destination's copy. Non-destructive and the right
  // default, but it decides what the customer ends up with, so it belongs here
  // and not in a verification report after the fact.
  const colliding = domains.reduce((sum, d) => sum + (d.targetColliding ?? 0), 0);
  // Native editor files this migration's export policy will REFUSE — whether
  // for measured byte-instability (0042 T7, ADR-0046) or because the policy
  // exports nothing for them at all, `refuse` included. The person choosing
  // the policy needs the number here, while the choice is still open, and not
  // as a queue full of failure rows after the first pass. That was already the
  // rule; the default was the case it did not cover.
  //
  // Named by KIND rather than totalled. "3 items will not be copied" sends
  // somebody hunting through their Drive; "3 Google Slides" does not.
  const refused = refusedByKind(domains);
  /** Exactly one file is left behind, of one kind. */
  const refusedOne = refused.length === 1 && refused[0]![1] === 1;

  // THREE COLUMNS ARE DRAWN ONLY WHERE A ROW FILLS THEM. The one for a row's
  // error: an empty column with an empty header on every table said nothing to
  // anybody. And since 2027-01-02 the size, and what the new account holds
  // already. Where no row had either, they were two columns of dashes (the
  // owner: *"seems a bit empty"*).
  const sized = domains.some((d) => d.bytes != null);
  const existing = domains.some((d) => d.targetExisting != null);
  const problems = domains.some((d) => d.lastError || d.lastErrorWithheld);

  if (domains.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-gray-500" role="status">
        {/* SOMETHING THAT MOVES (owner, 2026-09-17: *"i dont see like an
            hourglass or indicator the website is working/in progress. Please
            add some indicator."*). The sentence was here and static, which on a
            first count over a real account — minutes, not seconds — is
            indistinguishable from a page that has stopped. */}
        <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" aria-hidden="true" />
        {t('discovery.scanning')}
      </p>
    );
  }

  return (
    <div>
      {/* A SCROLLER A KEYBOARD CAN REACH (the UX sweep, 2026-10-17): on a
          phone the table is wider than the screen, and a scroll area with
          nothing focusable in it cannot be scrolled from the keyboard. Named
          as the section it belongs to says it, and a group rather than a
          region: Review and start's section is a region by that same name,
          and two landmarks with one name tell a screen reader nothing.
          Collections, the column a person needs least, is left out below the
          `sm` width so the rest fits. */}
      <div
        className="overflow-x-auto rounded outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        tabIndex={0}
        role="group"
        aria-label={t('confirm.foundInSource')}
      >
        <table className="min-w-full text-sm">
          <thead>
            {/* NO "NEEDS AN ID" COLUMN (owner, 2026-09-17: *"what is that and
                why would a users have any interest in that? If it is not
                relevant for user, dont show it."*).
                It counted messages arriving with no Message-ID, which we add
                one to — a real disclosure, and the amber note below the table
                already makes it in words, only when there are any. As a column
                it printed a grey nought on every row of every migration,
                including the ones carrying no mail at all, and taught a reader
                to skip a table that has real numbers in it. */}
            <tr className="text-left text-gray-500">
              <th className="py-1 pr-2 sm:pr-4 font-medium">{t('discovery.th.type')}</th>
              <th className="hidden sm:table-cell py-1 pr-2 sm:pr-4 font-medium">{t('discovery.th.collections')}</th>
              <th className="py-1 pr-2 sm:pr-4 font-medium">{t('discovery.th.items')}</th>
              {sized && <th className="py-1 pr-2 sm:pr-4 font-medium">{t('discovery.th.size')}</th>}
              {existing && <th className="py-1 pr-2 sm:pr-4 font-medium">{t('discovery.th.existing')}</th>}
              {problems && (
                <th className="py-1 font-medium">
                  <span className="sr-only">{t('discovery.th.problem')}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {domains.map((d) => (
              <tr key={d.domain} className="border-t border-gray-100">
                <td className="whitespace-nowrap py-1 pr-2 sm:pr-4 font-medium text-gray-900">{t(DOMAIN_KEY[d.domain])}</td>
                <td className="hidden sm:table-cell whitespace-nowrap py-1 pr-2 sm:pr-4">{number(d.collections)}</td>
                <td className="whitespace-nowrap py-1 pr-2 sm:pr-4">{number(d.items)}</td>
                {sized && <td className="whitespace-nowrap py-1 pr-2 sm:pr-4">{formatBytes(d.bytes, locale)}</td>}
                {existing && (
                  <td className="whitespace-nowrap py-1 pr-2 sm:pr-4">
                    {/*
                      Absent, not zero, when the destination could not be
                      enumerated. Printing "0" would tell the customer their
                      destination is empty when we simply did not look
                      (hard rule 9).
                    */}
                    {d.targetExisting == null ? (
                      <span className="text-gray-400">&mdash;</span>
                    ) : d.targetColliding ? (
                      <span className="text-amber-700">
                        {number(d.targetExisting)} ({number(d.targetColliding)} {t('discovery.keptAsIs')})
                      </span>
                    ) : (
                      <span>{number(d.targetExisting)}</span>
                    )}
                  </td>
                )}
                {/* Verbatim, never summarised — §11.2's honest passthrough.
                    Unless the text is the person's to keep (ADR-0035
                    decision 5): then the row still says the count stopped. */}
                {problems && (
                  <td className="py-1 text-red-700">
                    {d.lastError ?? (d.lastErrorWithheld ? t('discovery.errorWithheld.cell') : '')}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/*
        Named, not counted. "1 more to go" tells somebody to wait without
        telling them what for; "Still counting: Files" lets them judge whether
        the number they are looking at is the one they care about.

        `role="status"` for the same reason the scanning line has it: this
        appears without the reader doing anything, and a screen reader that
        never announces it leaves them with the same finished-looking table
        this whole change exists to prevent.
      */}
      {pending.length > 0 && (
        <p className="mt-2 flex items-center gap-2 text-sm text-gray-500" role="status">
          {/* Moving, for the same reason as the scanning line above: a table
              with three rows and a static sentence about a fourth is the
              finished-looking page this whole component exists to prevent. */}
          <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" aria-hidden="true" />
          {t(slow ? 'discovery.stillCounting.slow' : 'discovery.stillCounting', {
            domains: pending.map((d) => t(DOMAIN_KEY[d])).join(', '),
          })}
        </p>
      )}

      {/*
        The numbers are real; they are just not this attempt's. Named for the
        same reason the pending line names its domains — "some of these are
        old" tells a reader to distrust the whole table, which is both more
        alarming and less true than saying which two rows it is.

        `role="note"` beside the two warnings below rather than `status` with
        the line above: this is a caveat about what the table means, not
        progress that is still moving.
      */}
      {countedEarlier.length > 0 && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {t('discovery.countedEarlier', {
            domains: countedEarlier.map((d) => t(DOMAIN_KEY[d])).join(', '),
          })}
        </p>
      )}

      {domains.some((d) => d.lastErrorWithheld) && (
        <p className="mt-2 text-sm text-gray-700" role="note">
          {t('discovery.errorWithheld')}
        </p>
      )}

      {generatedId > 0 && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {number(generatedId)}{' '}
          {t(generatedId === 1 ? 'discovery.generatedId.pre.one' : 'discovery.generatedId.pre.many')}{' '}
          <strong>{t('discovery.generatedId.strong')}</strong>{' '}
          {t('discovery.generatedId.post')}
        </p>
      )}

      {sourceTotal !== undefined && (
        <p className="mt-2 text-sm text-gray-700" role="note">
          {t('discovery.gmailTotal', { count: number(sourceTotal) })}
        </p>
      )}

      {leftOutItems > 0 && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {t(leftOutItems === 1 ? 'discovery.leftOut.one' : 'discovery.leftOut.many', {
            count: number(leftOutItems),
            folders: list(leftOut.map((c) => `${leftOutFolder(c)} (${number(c.items)})`)),
          })}{' '}
          {t('discovery.leftOut.how')}
        </p>
      )}

      {unlisted > 0 && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {number(unlisted)}{' '}
          {t(unlisted === 1 ? 'discovery.unlisted.pre.one' : 'discovery.unlisted.pre.many')}{' '}
          <strong>
            {t(unlisted === 1 ? 'discovery.unlisted.strong.one' : 'discovery.unlisted.strong.many')}
          </strong>{' '}
          {t('discovery.unlisted.post')}
        </p>
      )}

      {colliding > 0 && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {number(colliding)}{' '}
          {t(colliding === 1 ? 'discovery.colliding.pre.one' : 'discovery.colliding.pre.many')}{' '}
          <strong>{t('discovery.colliding.strong')}</strong>{' '}
          {t('discovery.colliding.post')}
        </p>
      )}

      {refused.length > 0 && (
        <p className="mt-2 text-sm text-amber-700" role="note">
          {/* One of a kind by its own name, and exactly one file in a
              sentence for one (workplan 0189 T18; the owner, 2026-12-29). */}
          {refused.map(([kind, n]) => `${number(n)} ${t(nativeKindKey(kind, n))}`).join(', ')}{' '}
          <strong>{t(refusedOne ? 'discovery.refusedNative.strong.one' : 'discovery.refusedNative.strong')}</strong>{' '}
          {t(refusedOne ? 'discovery.refusedNative.post.one' : 'discovery.refusedNative.post')}
        </p>
      )}
    </div>
  );
};

export default DiscoveryCounts;
