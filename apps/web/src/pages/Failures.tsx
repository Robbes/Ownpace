// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The failure queue (ADR-0026): items that could not be migrated.
 *
 * Split the way the server splits it, because the two halves want different
 * things from the reader. `retrying` is the tool still working and wants
 * nobody's attention. `needsDecision` will never move again until a person
 * says something — either because attempts ran out or because it was PARKED
 * on sight — and a cutover while it is non-empty leaves data behind, which is
 * the whole reason this queue exists.
 *
 * A parked row shows "waiting on you" INSTEAD of a try count. It was attempted
 * once; its stored count used to be the ceiling because parking was written
 * into that number, so the screen reported five attempts for one.
 *
 * `lastError` is rendered verbatim. It is the difference between a 507, a 403
 * and a parse error, and summarising it into "failed" would remove the only
 * thing that tells an operator whether `retry` has any chance of working.
 *
 * ABOVE it, since migration 0049, is the remedy for the item's CATEGORY — in
 * the reader's own language, from the map the domain strip and the operator's
 * support screen already share. The prose is always the provider's English and
 * always will be; a person deciding what to do needs a sentence they can act
 * on, and this queue is exactly where they are when they need it.
 *
 * Absent on a row with no category, which is every row written before that
 * migration: the prose shows alone, as it always did.
 */

import React from 'react';
import { Link, useParams } from 'react-router';
import { ListChecks } from 'lucide-react';
import { referenceInFaultOnOurSide, type FailuresQueue, type ItemFailure } from '@openmig/shared';
import { QueueScreen, type ItemOutcome } from '../components/queues/QueueScreen.tsx';
import {
  ActionButton,
  ConfirmButton,
  DomainTag,
  GuidancePanel,
  HashChip,
  ItemRow,
  QueueSection,
  Refused,
  RowAnswer,
  ServedEffect,
} from '../components/queues/primitives.tsx';
import { acceptFailure, fetchFailures, retryFailure } from '../services/operating-service.ts';
import { FailureGroupPanel } from '../components/queues/FailureGroupPanel.tsx';
import { useT } from '../i18n/index.tsx';
// One map, shared with the domain strip and the operator's support screen
// (0110 T4), so the person who phones and the person they phone read the same
// sentence. An item's category is the same nine-way vocabulary, and its remedy
// is chosen by the migration's source as well (0150 D9): `remedyKey`.
import { remedyKey } from '../i18n/failure-key.ts';
import { Hint } from '../components/Hint.tsx';
import { SendItToUs } from '../components/SendItToUs.tsx';

const Row: React.FC<{
  f: ItemFailure;
  /** The migration's source kind, from the queue, for the remedy (0150 D9). */
  sourceKind?: string;
  /** And its destination's (0160, T2b): a Cirrux account's name refusals. */
  targetKind?: string;
  outcome?: ItemOutcome;
  actions?: React.ReactNode;
  /**
   * Whether the row says the item is still in the old account (workplan 0189
   * T14, F17). True until the migration is finished: an item that was not
   * copied is where it was, and nothing here deletes in the old account. Not
   * said after *Finish*, when the old account may have been closed.
   */
  stillThere?: boolean;
}> = ({ f, sourceKind, targetKind, outcome, actions, stillThere = false }) => {
  const t = useT();
  return (
  <ItemRow>
    <DomainTag domain={f.domain} />
    {/* At least 12rem: on a phone the name and what to do take a line of
        their own and wrap, instead of a column a few letters wide (the UX
        sweep, 2026-10-17). */}
    <div className="flex-1 min-w-[12rem]">
      {/* WHOSE CARD, WHICH APPOINTMENT (the owner, 2026-09-17). This row used
          to lead with the collection and identify the item by a hash chip, so
          the queue whose whole purpose is being acted on could not say what it
          was asking about. The name leads now; the collection follows it in
          small type on the same line, so the row is no taller than it was. */}
      {(f.displayName ?? f.collection) !== undefined && (
        <div
          className="text-gray-900 break-words"
          title={[f.displayName, f.collection].filter(Boolean).join(' \u2014 ')}
        >
          {f.displayName ?? f.collection}
          {f.displayName !== undefined && f.collection !== undefined && (
            <span className="ml-2 text-xs text-gray-500">{f.collection}</span>
          )}
        </div>
      )}
      {/* First the fact that takes the worry away, then what to do about it. */}
      {stillThere && <div className="text-xs text-gray-700">{t('failures.stillThere')}</div>}
      {f.category && (
        // THE WAY OUT, FIRST — the same order the domain strip uses, and the
        // same sentence from the same map, so the customer and the operator who
        // takes their call read one thing (0110 T3, migration 0049).
        //
        // Until 2026-09-17 this row had only the line below: the provider's own
        // English, with no remedy in any language. A domain-level failure has
        // said what to do since August; the ITEM level — the common case, and
        // the whole reason this queue exists — said nothing.
        // Ordinary text, not red: it says what to do, and red made it read
        // as one more error.
        // A fault of ours keeps our sentence with its reference (0182 T10),
        // which its remedy asks to be sent with: the link carries it.
        <div className="text-xs text-gray-800">
          {t(remedyKey(f.category, sourceKind, { targetKind }))}{' '}
          <SendItToUs category={f.category} dataType={f.domain} reference={referenceInFaultOnOurSide(f.lastError)} />
        </div>
      )}
      {/*
        Verbatim, under the sentence above rather than instead of it: the
        category is coarse and actionable, this is precise. It is the difference
        between a 507, a 403 and a parse error, and summarising it away removes
        the only thing that says whether Retry has a chance. Framed and grey
        (the UX sweep, 2026-10-17): unlabelled red English under a Dutch
        remedy read as a second, louder error. The frame translates; the
        message stays word for word, in its own span.
      */}
      {f.lastError !== '' && (
        <div className="text-xs text-gray-500 break-words">
          {t('failures.technical')} <span className="font-mono">{f.lastError}</span>
        </div>
      )}
    </div>
    {/*
      A PARKED item is not a count. It was tried once — a policy that answers
      the same way every pass is not something to retry five times — and then
      set aside for a person. Printing `attempts` here claimed attempts against
      somebody's Google account that never happened (owner report, 2026-09-14),
      because parking used to be stored AS the attempt count.
    */}
    <span className="text-xs text-gray-500 whitespace-nowrap">
      {f.parkedAt
        ? t('failures.parked')
        : `${f.attempts} ${f.attempts === 1 ? t('failures.try.one') : t('failures.try.many')}`}
    </span>
    <HashChip hash={f.naturalKeyHash} />
    {/* What a press did is said and keeps focus in the list (0189 T17, F35). */}
    <RowAnswer
      about={f.displayName ?? f.collection ?? f.naturalKeyHash.slice(0, 12)}
      said={
        outcome?.state === 'done' ? (
          <ServedEffect served={outcome.served} />
        ) : outcome?.state === 'refused' ? (
          <Refused text={outcome.text} />
        ) : null
      }
      leaves={outcome?.state === 'done'}
    >
      {actions}
    </RowAnswer>
  </ItemRow>
  );
};

const Failures: React.FC = () => {
  // Undefined on the appliance, which answers for every configured mapping;
  // required by the managed edition, which scopes each queue to one. See
  // `queuePath()` — the shapes are shared, the URLs are not.
  const { mappingId } = useParams<{ mappingId: string }>();
  const t = useT();
  return (
  <QueueScreen<FailuresQueue>
    title={t('failures.title')}
    intro={t('failures.intro')}
    queryKey="failures"
    fetcher={() => fetchFailures(mappingId)}
    renderMapping={(mappingId, queue, act, outcomes) => (
      <>
        {/* Failure diagnosis is what the runs panel exists for — say so and
            link the hub that carries it (0036 T3). */}
        <p className="mb-3 text-sm">
          <Link
            to={`/mappings/${encodeURIComponent(mappingId)}`}
            className="text-blue-700 hover:underline"
          >
            {t('failures.seeRuns')}
          </Link>
        </p>
        {/* One decision over a GROUP, above both sections because it reaches
            both: `needsDecision` and `retrying` are the same `status='failed'`
            rows to the server, so a panel sitting inside the parked section
            would be showing a count over half the rows it changes.

            Offered only when there is something to group. With one failure on
            screen the per-row buttons say it better, and a form that matches a
            single item is a form somebody has to read to dismiss. */}
        {queue.textWithheld && (
          // WHOSE DATA (ADR-0035 decision 5): the person connected this account
          // themselves, so the names and the provider's words stay with them.
          // Each row still says what kind of failure it is and what to do.
          <p className="mb-3 text-sm text-gray-700" role="note">
            {t('failures.withheld')}
          </p>
        )}
        {queue.needsDecision.length + queue.retrying.length > 1 && (
          <FailureGroupPanel
            mappingId={mappingId}
            failures={[...queue.needsDecision, ...queue.retrying]}
            {...(queue.sourceKind ? { sourceKind: queue.sourceKind } : {})}
            {...(queue.targetKind ? { targetKind: queue.targetKind } : {})}
            {...(queue.textWithheld ? { textWithheld: true } : {})}
          />
        )}
        {/* The hint and the button for every row stand ABOVE the list, as
            its lead: inside the <ul> they were not list items (axe 'list'),
            and sat flush against its border. */}
        <QueueSection
          title={t('queue.waitingOnYou')}
          count={queue.needsDecision.length}
          empty={t('failures.empty.needsDecision')}
          lead={
            <>
              {/* What retry costs, said before it is pressed (0036 T4) — the
                  sentence tracks domain-sync.ts's cursor comment. The section
                  draws its lead only when it has rows, so no guard here. */}
              <Hint className="mb-2" text={t('failures.retryCost')} why={t('failures.retryCost.why')} />
            </>
          }
          after={
            // THE ANSWER FOR EVERY ROW, UNDER THE ROWS, IN TWO PRESSES
            // (workplan 0189 T14, finding F17). A folder of Google Forms and
            // Maps parks a dozen items at once, each with the same answer,
            // and pressing "Migrate without it" twelve times on a phone is
            // how a decision that was already made gets postponed. So the
            // press for all of them stays. It stood above the rows and was
            // final at once, with *This cannot be undone* in a closed fold.
            // It now follows the rows it answers for, says that beside it,
            // and asks a second press. Blue and no bin: nothing is deleted,
            // and the two red presses stay for what deletes. Same action as
            // the per-item button, applied to every item still undecided: the
            // server still answers per item, so a refusal on one leaves the
            // others' outcomes intact.
            queue.needsDecision.length > 1 ? (
              <div className="space-y-1">
                <ConfirmButton
                  tone="outward"
                  icon={<ListChecks className="w-3 h-3" />}
                  pending={queue.needsDecision.some((f) => outcomes[f.naturalKeyHash]?.state === 'pending')}
                  label={t('failures.acceptAll', { count: String(queue.needsDecision.length) })}
                  armedLabel={t('failures.acceptAllArmed', { count: String(queue.needsDecision.length) })}
                  onClick={() => {
                    for (const f of queue.needsDecision) {
                      if (outcomes[f.naturalKeyHash]?.state === 'done') continue;
                      act(f.naturalKeyHash, () => acceptFailure(mappingId, f.naturalKeyHash));
                    }
                  }}
                />
                <p className="text-xs text-gray-600">{t('failures.acceptAll.final')}</p>
              </div>
            ) : undefined
          }
        >
          {queue.needsDecision.map((f) => {
            const pending = outcomes[f.naturalKeyHash]?.state === 'pending';
            return (
              <Row
                key={f.naturalKeyHash}
                f={f}
                {...(queue.sourceKind ? { sourceKind: queue.sourceKind } : {})}
                {...(queue.targetKind ? { targetKind: queue.targetKind } : {})}
                outcome={outcomes[f.naturalKeyHash]}
                stillThere={queue.migrationStatus !== 'done'}
                actions={
                  <>
                    <ActionButton
                      pending={pending}
                      title={t('failures.retryCost')}
                      onClick={() =>
                        act(f.naturalKeyHash, () => retryFailure(mappingId, f.naturalKeyHash))
                      }
                    >
                      {t('failures.retry')}
                    </ActionButton>
                    {/*
                      `accept` is permanent and excludes the item from the
                      verification gate, but it destroys nothing: the item was
                      never copied, and this only stops us counting it as
                      missing. So it is an ordinary button — the two-step
                      treatment is reserved for the one action that removes
                      data, and spending it here would dilute it there.
                    */}
                    <ActionButton
                      pending={pending}
                      onClick={() =>
                        act(f.naturalKeyHash, () => acceptFailure(mappingId, f.naturalKeyHash))
                      }
                    >
                      {t('failures.accept')}
                    </ActionButton>
                  </>
                }
              />
            );
          })}
        </QueueSection>

        <QueueSection
          title={t('failures.stillTrying')}
          count={queue.retrying.length}
          empty={t('failures.empty.retrying')}
        >
          {/*
            No actions: these are attempted again on every pass by themselves.
            Offering a retry for something already being retried would suggest
            the operator is holding it up.
          */}
          {queue.retrying.map((f) => (
            <Row
              key={f.naturalKeyHash}
              f={f}
              {...(queue.sourceKind ? { sourceKind: queue.sourceKind } : {})}
              {...(queue.targetKind ? { targetKind: queue.targetKind } : {})}
              stillThere={queue.migrationStatus !== 'done'}
            />
          ))}
        </QueueSection>

        {/* Why this queue has no "Already decided" section, said instead of
            left as an asymmetry (0036 T2): accepted items genuinely leave the
            ledger's failed set (resolveFailure sets left_behind; listFailures
            filters status='failed'). */}
        <p className="mt-2 text-xs text-gray-500">{t('failures.acceptedLeave')}</p>

        <GuidancePanel queue="failures" />
      </>
    )}
  />
  );
};

export default Failures;
