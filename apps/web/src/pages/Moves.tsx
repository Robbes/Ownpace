// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The moves queue (ADR-0026): items the source has relocated since we copied
 * them.
 *
 * TWO ACTIONS, and only one of them is offered on most rows.
 *
 * `keep` accepts the target's layout and changes nothing on either side. It is
 * the only thing available for a move that kept the item's natural key — every
 * mail and calendar move — because making the target follow one of those would
 * mean deleting the copy from where it sits, which hard rule 2 forbids.
 *
 * `apply` appears only on a RELOCATION: a file whose move or rename changed its
 * key, whose bytes are therefore already on the target under the new one
 * (ADR-0030). Removing the old copy there loses nothing, and that is checked
 * again server-side at the moment of removal. `mayOfferRelocationApply` decides
 * what is SHOWN; `applyRelocation` on the server decides what happens.
 *
 * BOTH EDITIONS offer it, with the same success-shape split as Deletions: the
 * appliance answers synchronously, the managed edition queues a job
 * (`run-apply-relocation`) and the outcome arrives on a RECEIPT this screen
 * polls — the relocation's own receipt, because the same item can have a
 * deletion receipt open at the same time (migration 0010).
 *
 * A row with no apply button gets no disabled one either, for the reason
 * Deletions records: a greyed-out button invites somebody to find out how to
 * enable it, and here there is no answer to that question.
 *
 * AND ONE PRESS THAT LEAVES THEM ALL (workplan 0164 T6). A folder that got
 * another name is a row for each file in it, and every row asked for a press
 * of its own. It changes nothing on either side.
 *
 * AND ONE THAT REMOVES ALL OLD COPIES (workplan 0058 T31), for the files of
 * which the old account's own number says that both copies are the same one.
 * An order that the passes carry out (`OldCopiesPanel`): while one goes, no row
 * here has a button.
 */

import React from 'react';
import { useParams } from 'react-router';
import { ArrowRight } from 'lucide-react';
import {
  mayOfferRelocationApply,
  oldCopiesOf,
  type ApplyReceipt,
  type DecisionEffectFields,
  type ItemMove,
  type MovesQueue,
} from '@openmig/shared';
import { refusedReceiptFor, refusedRemovalWords } from '../components/queues/DeleteAllPanel.tsx';
import { KeepAllPress } from '../components/queues/KeepAllPress.tsx';
import { OLD_COPIES_POLL_MS, OldCopiesStatus, RemoveOldCopies, useOldCopies } from '../components/queues/OldCopiesPanel.tsx';
import { QueueScreen, type ItemOutcome } from '../components/queues/QueueScreen.tsx';
import {
  ActionButton,
  AfterCutoverNote,
  DestructiveButton,
  DomainTag,
  GuidancePanel,
  HashChip,
  ItemRow,
  PathText,
  QueueSection,
  fileAt,
  ReceiptStatus,
  Refused,
  Resolved,
  RowAnswer,
  ServedEffect,
  servedOf,
} from '../components/queues/primitives.tsx';
import {
  applyMove,
  fetchMoveApplyReceipt,
  fetchMoves,
  keepMove,
  keepMoves,
  DecisionRefusedError,
} from '../services/operating-service.ts';
import { useLocale, useT, useFormatters, type StringKey } from '../i18n/index.tsx';
import { serverMessage } from '../services/api.ts';

/**
 * What a decided move did on the new system (workplan 0159 §6 item 6), from
 * the server's `decided`. The ledger closes a move the same way for *Leave it
 * where it is* and for *Remove the old copy*, so the heading stays the
 * owner's *Already decided* and each row says which; with the automatic
 * removal of moved files' old copies on, a removal can be one nobody pressed.
 */
const DECIDED: Record<NonNullable<ItemMove['decided']>, StringKey> = {
  kept: 'moves.decided.kept',
  applied: 'moves.decided.applied',
};

/**
 * Why the old copy was not removed, by the refusal's stable code, in the
 * reader's words (2026-12-24). The gates say it in English
 * (`packages/core/src/apply-deletion.ts`), and a Dutch reader read that. Every
 * code of `APPLY_REFUSAL_CODES` but a deletion's two about its evidence, and
 * the doors' `item_not_found`. What is not here (a hold, a closed account, a
 * fault of ours) comes with its Dutch, or with the words an operator typed.
 */
const REFUSED: Readonly<Record<string, StringKey>> = {
  target_cannot_remove: 'moves.refused.targetCannotRemove',
  target_cannot_confirm: 'moves.refused.targetCannotConfirm',
  not_found: 'moves.refused.notFound',
  item_not_found: 'moves.refused.notFound',
  not_relocated: 'moves.refused.notRelocated',
  relocation_unconfirmed: 'moves.refused.relocationUnconfirmed',
  not_ours: 'moves.refused.notOurs',
  already_applied: 'moves.refused.alreadyApplied',
  already_kept: 'moves.refused.alreadyKept',
  after_cutover: 'moves.refused.afterCutover',
  edited_on_target: 'moves.refused.editedOnTarget',
  version_unknown: 'moves.refused.versionUnknown',
  kept_for_guests: 'moves.refused.keptForGuests',
  another_migrations_too: 'moves.refused.anotherMigrationsToo',
  mass_deletion_suspected: 'moves.refused.massDeletionSuspected',
  mass_relocation_suspected: 'moves.refused.massRelocationSuspected',
  removed_not_recorded: 'moves.refused.removedNotRecorded',
  removed_record_pending: 'moves.refused.removedRecordPending',
};

const refusalKey = (code: string): StringKey | undefined =>
  Object.prototype.hasOwnProperty.call(REFUSED, code) ? REFUSED[code] : undefined;

/** A removal's receipt; what the job refused, in the reader's language, with its code. */
const MoveReceipt: React.FC<{ receipt: ApplyReceipt }> = ({ receipt }) => {
  const { t, locale } = useLocale();
  return <ReceiptStatus receipt={refusedReceiptFor(receipt, locale, t, refusalKey)} />;
};

/**
 * A move that changed the item's NAME without changing its folder.
 *
 * The two folders being equal is not enough on its own — a mail move within one
 * mailbox would look the same — so the relocation key is what says the item's
 * identity changed.
 */
const renamedInPlace = (mv: ItemMove): boolean =>
  mv.toNaturalKeyHash !== undefined && mv.to === mv.from;

/**
 * Where the target has the item, and where the source lists it now, as a row
 * says them (found 2026-11-19, on a row that read *Files / renamed* and named
 * nothing a decision could be made on).
 *
 * A FILE's name is part of its place, so a named file reads as its path:
 * `/Docs/report.pdf → /Archive/report.pdf`. Anything else keeps its folders,
 * and its name, when the row has one, leads the line as a label (`label`). A
 * name the ledger did not record is not guessed: that side keeps its folder.
 */
function placesOf(mv: ItemMove): { label?: string; was: string; now: string } {
  if (mv.domain !== 'file') {
    return { ...(mv.displayName !== undefined ? { label: mv.displayName } : {}), was: mv.from, now: mv.to };
  }
  const was = mv.displayName !== undefined ? fileAt(mv.from, mv.displayName) : mv.from;
  // A relocation is named by its new copy's row. A move that kept its key (a
  // file never does, but a row is not a promise) keeps its name.
  const newName = mv.toNaturalKeyHash !== undefined ? mv.toDisplayName : mv.displayName;
  return { was, now: newName !== undefined ? fileAt(mv.to, newName) : mv.to };
}

/**
 * A file whose two places are one, but for capitals or for how an accent is written (0058 T31). Nobody need have moved it:
 * until the end of 2026 we could copy a file from Dropbox into a folder whose name had other capitals (0055 T4).
 */
function onlyCapitalsDiffer(mv: ItemMove): boolean {
  if (mv.domain !== 'file' || mv.displayName === undefined || mv.toDisplayName === undefined) return false;
  const { was, now } = placesOf(mv);
  const asOne = (path: string) => path.normalize('NFC').toLowerCase();
  return was !== now && asOne(was) === asOne(now);
}

/** Drawn once for thousands of rows: while an order goes its count changes every few seconds, and no row does. */
const Row = React.memo(function Row({
  mv,
  outcome,
  actions,
}: {
  mv: ItemMove;
  outcome?: ItemOutcome;
  actions?: React.ReactNode;
}) {
  const t = useT();
  const { relativeToNow, dateTime } = useFormatters();
  const { label, was, now } = placesOf(mv);
  return (
  <ItemRow>
    <DomainTag domain={mv.domain} />
    {/*
      `from` is where the target has it; `to` is where the source lists it now.
      Both are folder paths and both are necessary: a queue that says "12 items
      moved" without saying where is not one anybody can act on. And WHICH item:
      a file by its path, anything else by its name before the folders, both
      from what the ledger already holds (`nameOnRow`).
    */}
    {/* At least 12rem, so on a phone the pair takes a line of its own and
        wraps at the slashes, instead of shrinking beside the chips to a
        letter or two (the UX sweep, 2026-10-17). */}
    <span className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[12rem] text-gray-900">
      {label !== undefined && <span className="min-w-0 break-words font-medium">{label}</span>}
      <span className="min-w-0 break-words" title={was}>
        <PathText path={was} />
      </span>
      {renamedInPlace(mv) && mv.toDisplayName !== undefined && mv.displayName !== undefined ? (
        /*
          A RENAME, by both names: `/Docs/report.pdf → report-final.pdf`. The
          folder is said once, because it did not change.
        */
        <>
          <ArrowRight className="w-3.5 h-3.5 flex-shrink-0 text-gray-400" />
          <span className="min-w-0 break-words" title={now}>
            {mv.toDisplayName}
          </span>
        </>
      ) : renamedInPlace(mv) && mv.toDisplayName === undefined ? (
        /*
          A RENAME whose new name the ledger did not record. "Docs → Docs" would
          say nothing about what changed, and `toNaturalKeyHash` is a SHA-256 of
          the new path (`fileNaturalKeyHash`), not the path: it was once printed
          here, and the row read `Docs → 3f9a2b1c…`. The new name comes only from
          the row its key names (`toDisplayName`); where that row holds none, the
          honest thing to say is that it was renamed. The item's own chip below
          is the handle every action takes.
        */
        <span className="text-gray-500 italic flex-shrink-0">{t('moves.renamedTo')}</span>
      ) : (
        <>
          <ArrowRight className="w-3.5 h-3.5 flex-shrink-0 text-gray-400" />
          <span className="min-w-0 break-words" title={now}>
            <PathText path={now} />
          </span>
        </>
      )}
    </span>
    <HashChip hash={mv.naturalKeyHash} />
    {/*
      How long this report has sat (migration 0013) — the triage column. A
      report from five minutes ago is probably still in motion; one from three
      weeks ago is a decision nobody has made. Absent only for rows recorded
      before the column existed.
    */}
    {mv.recordedAt && (
      // The day and time beside the age, where they were its hover text
      // (0145 T7 (b)).
      <span className="text-xs text-gray-500 flex-shrink-0">
        {relativeToNow(mv.recordedAt)} <time dateTime={mv.recordedAt}>({dateTime(mv.recordedAt)})</time>
      </span>
    )}
    {/* What a press did is said and keeps focus in the list (0189 T17, F35). */}
    <RowAnswer
      about={label ?? was}
      said={
        outcome?.state === 'done' ? (
          <ServedEffect served={outcome.served} />
        ) : outcome?.state === 'refused' ? (
          <Refused text={outcome.text} />
        ) : outcome?.state === 'receipt' ? (
          <MoveReceipt receipt={outcome.receipt} />
        ) : null
      }
      leaves={outcome?.state === 'done' || (outcome?.state === 'receipt' && outcome.receipt.state === 'applied')}
      decided={mv.decided ? <Resolved effect={t(DECIDED[mv.decided])} /> : undefined}
    >
      {actions}
    </RowAnswer>
  </ItemRow>
  );
});

const isTerminal = (r: ApplyReceipt): boolean =>
  r.state === 'applied' || r.state === 'refused' || r.state === 'failed';

/** The list of one migration. A component of its own, because the order that it may have going is followed here. */
const OneMigration: React.FC<{
  mappingId: string;
  queue: MovesQueue;
  act: (hash: string, run: () => Promise<Partial<DecisionEffectFields>>) => void;
  outcomes: Readonly<Record<string, ItemOutcome>>;
  setOutcomes: (hashes: readonly string[], outcome: ItemOutcome | undefined) => void;
  refresh: () => void;
  /** *Remove the old copy* on one row. */
  removeOne: (hash: string) => void;
  oldCopiesPollMs: number;
}> = ({ mappingId, queue, act, outcomes, setOutcomes, refresh, removeOne, oldCopiesPollMs }) => {
  const t = useT();
  const oldCopies = useOldCopies({
    mappingId,
    listed: queue.oldCopies,
    closed: queue.reportingClosed !== undefined,
    refresh,
    pollMs: oldCopiesPollMs,
    keyFor: refusalKey,
  });
  const untouched = ({ naturalKeyHash }: ItemMove) => outcomes[naturalKeyHash] === undefined;
  const busy = queue.open.some((mv) => outcomes[mv.naturalKeyHash]?.state === 'pending');
  const inCapitals = React.useMemo(() => queue.open.filter(onlyCapitalsDiffer).length, [queue.open]);
  return (
    <>
      {/* Only the rows whose button the cutover took away (2026-10-05). */}
      <AfterCutoverNote
        withheld={queue.open.filter(
          (mv) => mayOfferRelocationApply(mv, []) && !mayOfferRelocationApply(mv, queue.afterCutover),
        )}
      />
      <OldCopiesStatus here={oldCopies} paused={queue.migrationStatus === 'paused'} keyFor={refusalKey} />
      <QueueSection
        title={t('queue.waitingOnYou')}
        count={queue.open.length}
        empty={t('moves.empty.open')}
        lead={
          <>
            {inCapitals > 0 && (
              <p className="mb-2 text-sm text-gray-700">
                {inCapitals === 1 ? t('moves.capitals.one') : t('moves.capitals.many', { count: String(inCapitals) })}
              </p>
            )}
            {!oldCopies.going && (
              <>
                {/* Leaving is the answer that removes nothing, so it has one press for all of them. Only a file has a
                    second copy, where the old account lists it now: anything else has one, where we put it. */}
                <KeepAllPress
                  rows={queue.open.filter(untouched).map(({ naturalKeyHash }) => naturalKeyHash)}
                  busy={busy || oldCopies.sending}
                  label={(count) => t('moves.keepAll', { count: String(count) })}
                  line={t(queue.open.some((mv) => mv.domain === 'file') ? 'moves.safe.files' : 'moves.safe')}
                  keep={(rows, kept) => keepMoves(mappingId, rows, kept)}
                  setOutcomes={setOutcomes}
                  refresh={refresh}
                />
                {/* And removing has one for the files of which nothing is in doubt. None where no pass runs any more. */}
                {queue.reportingClosed === undefined && (
                  <RemoveOldCopies
                    here={oldCopies}
                    rows={oldCopiesOf(queue.open, { afterCutover: queue.afterCutover }).filter(untouched)}
                    busy={busy}
                  />
                )}
              </>
            )}
          </>
        }
      >
        {queue.open.map((mv) => (
          <Row
            key={mv.naturalKeyHash}
            mv={mv}
            outcome={outcomes[mv.naturalKeyHash]}
            actions={
              oldCopies.going ? undefined : (
                <>
                  <ActionButton
                    pending={outcomes[mv.naturalKeyHash]?.state === 'pending'}
                    onClick={() => act(mv.naturalKeyHash, () => keepMove(mappingId, mv.naturalKeyHash))}
                  >
                    {t('moves.keep')}
                  </ActionButton>
                  {/* Relocations only — a key-preserving move has no second
                      copy to point at, so nothing here may be removed. And
                      none for a kind past its cutover (2026-10-05). */}
                  {mayOfferRelocationApply(mv, queue.afterCutover) && (
                    <DestructiveButton
                      pending={outcomes[mv.naturalKeyHash]?.state === 'pending'}
                      label={t('moves.apply')}
                      armedLabel={t('moves.applyArmed')}
                      onClick={() => removeOne(mv.naturalKeyHash)}
                    />
                  )}
                </>
              )
            }
          />
        ))}
      </QueueSection>

      <QueueSection
        title={t('queue.alreadyDecided')}
        count={queue.acknowledged.length}
        empty={t('moves.empty.acknowledged')}
      >
        {queue.acknowledged.map((mv) => (
          <Row key={mv.naturalKeyHash} mv={mv} />
        ))}
      </QueueSection>

      <GuidancePanel queue="moves" />
    </>
  );
};

const Moves: React.FC<{
  /** Test seam: the receipt poll interval. Production uses the default. */
  receiptPollMs?: number;
  /** The same for how far an order for all old copies is. */
  oldCopiesPollMs?: number;
}> = ({ receiptPollMs = 2000, oldCopiesPollMs = OLD_COPIES_POLL_MS }) => {
  // Undefined on the appliance, which answers for every configured mapping;
  // required by the managed edition, which scopes each queue to one. See
  // `queuePath()` — the shapes are shared, the URLs are not.
  const { mappingId } = useParams<{ mappingId: string }>();
  const { t, locale } = useLocale();

  // One timer per in-flight receipt; all cleared on unmount so an abandoned
  // page never keeps polling. (Server-side nothing is lost — the receipt is a
  // row, and reopening the page re-reads the queue.)
  const pollers = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());
  React.useEffect(() => {
    const timers = pollers.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const trackReceipt = React.useCallback(
    (
      mapping: string,
      hash: string,
      receipt: ApplyReceipt,
      setOutcome: (hash: string, outcome: ItemOutcome) => void,
      refresh: () => void,
    ) => {
      setOutcome(hash, { state: 'receipt', receipt });
      if (isTerminal(receipt)) {
        pollers.current.delete(hash);
        // An applied removal changes the queue itself; re-read rather than
        // guess what the server did to it.
        if (receipt.state === 'applied') refresh();
        return;
      }
      // `queued` (or, defensively, `none`): poll on. A missed poll keeps
      // polling — a transient read failure must not strand the outcome as
      // forever-queued when the job may have finished.
      const timer = setTimeout(() => {
        fetchMoveApplyReceipt(mapping, hash)
          .then((next) => trackReceipt(mapping, hash, next, setOutcome, refresh))
          .catch(() => trackReceipt(mapping, hash, receipt, setOutcome, refresh));
      }, receiptPollMs);
      pollers.current.set(hash, timer);
    },
    [receiptPollMs],
  );

  const startApply = React.useCallback(
    (
      mapping: string,
      hash: string,
      setOutcome: (hash: string, outcome: ItemOutcome) => void,
      refresh: () => void,
    ) => {
      setOutcome(hash, { state: 'pending' });
      applyMove(mapping, hash)
        .then((outcome) => {
          if (outcome.mode === 'immediate') {
            // The appliance's synchronous answer renders as it always has,
            // in the reader's language where it says both.
            setOutcome(hash, { state: 'done', served: servedOf(outcome.result) });
            refresh();
            return;
          }
          trackReceipt(mapping, hash, outcome.receipt, setOutcome, refresh);
        })
        .catch((err: unknown) => {
          // Same split as QueueScreen's act(): the gates' words when we have
          // them, in the reader's language, the transport error when we do not.
          setOutcome(hash, {
            state: 'refused',
            text:
              err instanceof DecisionRefusedError
                ? refusedRemovalWords(err.refusal, locale, t, refusalKey)
                : err instanceof Error
                  ? serverMessage(err)
                  : t('common.requestFailed'),
          });
        });
    },
    [trackReceipt, t, locale],
  );

  return (
  <QueueScreen<MovesQueue>
    title={t('moves.title')}
    intro={t('moves.intro')}
    more={t('moves.intro.more')}
    queryKey="moves"
    fetcher={() => fetchMoves(mappingId)}
    renderMapping={(mappingId, queue, act, outcomes, setOutcome, refresh, setOutcomes) => (
      <OneMigration
        mappingId={mappingId}
        queue={queue}
        act={act}
        outcomes={outcomes}
        setOutcomes={setOutcomes}
        refresh={refresh}
        removeOne={(hash) => startApply(mappingId, hash, setOutcome, refresh)}
        oldCopiesPollMs={oldCopiesPollMs}
      />
    )}
  />
  );
};

export default Moves;
