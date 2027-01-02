// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Review & confirm, for the appliance (ADR-0026).
 *
 * This replaces `apps/selfhost/src/confirm-page.ts` — 135 lines of hand-rolled
 * HTML that were the appliance's only screen. Folding it in was the last piece
 * of the ADR: until now the appliance ran two UI technologies, and the counts
 * table lived twice in two languages, which is how the React copy came to be
 * typed against a stale `DiscoveryRecord` that dropped the adoption count.
 *
 * It lists EVERY configured mapping, because the appliance's operator holds a
 * config directory rather than a wizard — the managed edition's confirm step is
 * about the one mapping just created, which is why that one stays its own
 * component with the same presentational pieces underneath.
 *
 * Nothing here has been copied yet. That is the sentence the whole screen
 * exists to make true and visible: discovery is read-only and body-free, and
 * pressing Start is the first thing that writes anything anywhere.
 */

import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2, Play } from 'lucide-react';
import { Link } from 'react-router';
import type { MappingLifecycle } from '@openmig/shared';
import { useT, useLocale } from '../i18n/index.tsx';
import { Hint } from '../components/Hint.tsx';
import { formatDateTime } from '../i18n/datetime.ts';
import type { StringKey } from '../i18n/index.tsx';
import DiscoveryCounts from '../components/confirm/DiscoveryCounts.tsx';
import { DestinationSpaceLines } from '../components/DestinationSpace.tsx';
import { SharedCalendarsInTheFile } from '../components/SharedCalendars.tsx';
import {
  RefusedNativeAcknowledgement,
  needsAcknowledgement,
} from '../components/confirm/native-refusals.tsx';
import ScopeManifestPanel from '../components/confirm/ScopeManifestPanel.tsx';
import { scopeFamilyOf, scopeManifestFor, timeBeforeStart } from '@openmig/shared';
import { TimeBeforeStartLine } from '../components/TimeBeforeStartLine.tsx';
import SharedAddresses from '../components/confirm/SharedAddresses.tsx';
import { AddressChanges } from '../components/AddressChanges.tsx';
import { WhereItGoes } from '../components/AddressStep.tsx';
// The live strip is shared with the managed hub (0033 T5) — one component,
// two data sources, same DomainStatusReport rows underneath.
import LiveProgress from '../components/LiveProgress.tsx';
import MappingHubLink from '../components/MappingHubLink.tsx';
import { StartingOverLine } from '../components/StartingOverLine.tsx';
import StateChip from '../components/StateChip.tsx';
import { serverMessage } from '../services/api.ts';
import {
  fetchAllDiscovery,
  fetchScopeManifest,
  fetchSharedAddresses,
  fetchStatus,
  startMigration,
} from '../services/operating-service.ts';

const LIFECYCLE_NOTE_KEY: Record<MappingLifecycle, StringKey | null> = {
  paused: null,
  active: 'confirm.note.active',
  cutover: 'confirm.note.cutover',
  done: 'confirm.note.done',
  continuous: 'confirm.note.continuous',
};

const Confirm: React.FC = () => {
  const queryClient = useQueryClient();
  const t = useT();
  const { locale } = useLocale();

  // Refetched while the page is open: an operator watching an active
  // migration should see the numbers move without pressing F5.
  const status = useQuery({ queryKey: ['status'], queryFn: fetchStatus, refetchInterval: 15_000 });
  const discovery = useQuery({
    queryKey: ['discovery'],
    queryFn: fetchAllDiscovery,
    // Discovery runs on startup and lands asynchronously. Poll until something
    // shows up, then stop — an idle appliance should not be talking to itself.
    refetchInterval: (query) =>
      Object.values(query.state.data ?? {}).some((d) => d.length > 0) ? false : 2000,
  });
  const manifest = useQuery({ queryKey: ['scope-manifest'], queryFn: fetchScopeManifest });
  // Read separately from discovery: a failure here must not hide the counts,
  // and an empty result means something different from an unread one.
  const sharedAddresses = useQuery({
    queryKey: ['shared-addresses'],
    queryFn: fetchSharedAddresses,
  });

  // WHICH MAPPINGS THE PERSON HAS READ THE REFUSALS FOR. A set rather than a
  // boolean: this page lists every mapping at once, and acknowledging one
  // Drive's refusals says nothing about another's.
  const [acked, setAcked] = React.useState<ReadonlySet<string>>(new Set());

  // Whose destination is known to be too small: its Start reads *Start
  // anyway* (workplan 0171 T9, D4 (a)). Per mapping, as the tick is.
  const [spaceHeld, setSpaceHeld] = React.useState<ReadonlySet<string>>(new Set());
  const onSpaceHolds = React.useCallback(
    (id: string, holds: boolean) =>
      setSpaceHeld((prev) => {
        if (prev.has(id) === holds) return prev;
        const next = new Set(prev);
        if (holds) next.add(id);
        else next.delete(id);
        return next;
      }),
    [],
  );
  const start = useMutation({
    mutationFn: (mappingId: string) => startMigration(mappingId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['status'] });
    },
  });

  if (status.isLoading) {
    return (
      <div className="flex items-center gap-2 text-gray-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        {t('common.loading')}
      </div>
    );
  }

  if (status.error) {
    // Surfaced rather than replaced with "no mappings configured", which would
    // read as "nothing to do" when we simply could not ask (hard rule 9).
    return (
      <div className="flex items-start gap-2 p-4 rounded-lg bg-red-50 text-red-800 text-sm">
        <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-medium">{t('confirm.readError')}</p>
          <p className="mt-1">
            {serverMessage(status.error)}
          </p>
        </div>
      </div>
    );
  }

  const mappings = status.data?.mappings ?? [];

  // WHOSE PROMISES THIS BOX IS SHOWING. One manifest sits above every migration
  // on the appliance, so it is scoped to the UNION of what they actually leave:
  // every row shown is true of a migration here, and no row names a provider
  // that is not.
  //
  // A mapping whose row carries no `sourceType` (a payload from before the
  // field) contributes NOTHING rather than a guess, so the manifest narrows
  // toward the rows true of every source. Under-telling is the safe direction
  // and mis-telling is the bug this replaced.
  const families = [
    ...new Set(
      mappings.flatMap((m) => {
        const f = scopeFamilyOf(m.sourceType ?? '');
        return f ? [f] : [];
      }),
    ),
  ];

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900">{t('confirm.title')}</h2>
      {/* "Nothing has been copied yet" was rendered UNCONDITIONALLY until
          2026-08-09 -- above a migration that had copied 1149 items. The
          sentence this screen exists to make true is only true before the
          first start, so it now follows the lifecycle. */}
      <p className="mt-1 mb-2 text-sm text-gray-600">
        {t(
          mappings.some((m) => m.migrationStatus !== 'paused')
            ? 'confirm.introStarted'
            : 'confirm.intro',
        )}
      </p>

      {/* Once something is running, say what comes next and in what order
          (0034 T4) — the appliance nav lists these screens in cutover order,
          but nothing ever said the list IS a sequence. Same numbered framing
          as the hub. */}
      {mappings.some((m) => m.migrationStatus !== 'paused') && (
        <p className="mb-6 text-sm text-gray-600">
          {t('confirm.nextSteps')}{' '}
          {(
            [
              ['/deletions', 'nav.deletions'],
              ['/moves', 'nav.moves'],
              ['/failures', 'nav.failures'],
              ['/verify', 'nav.check'],
              ['/finish', 'nav.finish'],
            ] as const
          ).map(([href, key], i) => (
            <span key={href}>
              {i > 0 && ' → '}
              <Link to={href} className="text-blue-700 underline underline-offset-2 hover:text-blue-900">
                {i + 1}. {t(key)}
              </Link>
            </span>
          ))}
        </p>
      )}

      {/* The literal first screen of a fresh install (release-readiness,
          2026-08-10): a bare "no mappings" here left a new operator with no
          next step — the config-directory model is not guessable from a UI
          that deliberately has no create form (standing decision 6). */}
      {mappings.length === 0 && (
        <div className="text-sm text-gray-500 space-y-2">
          <p>{t('confirm.noMappings')}</p>
          <Hint className="" label="more" text={t('confirm.noMappings.how')} why={t('confirm.noMappings.more')} />
        </div>
      )}

      {mappings.map((m) => {
        const domains = discovery.data?.[m.mappingId] ?? [];
        const noteKey = LIFECYCLE_NOTE_KEY[m.migrationStatus];
        return (
          <section
            key={m.mappingId}
            className="mb-8 p-4 bg-white border border-gray-200 rounded-lg"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold text-gray-900"><MappingHubLink mappingId={m.mappingId} /></h3>
              <StateChip entity="lifecycle" state={m.migrationStatus} />
            </div>

            {m.migrationStatus !== 'paused' && <LiveProgress domains={m.domains} />}

            {m.startingOver !== undefined ? (
              // Its copies go from the new account, and a start is refused until that is over (workplan 0190 T7).
              <StartingOverLine mappingId={m.mappingId} step={m.startingOver} className="text-sm text-gray-700" />
            ) : m.migrationStatus === 'paused' ? (
              // Before the start, the scan IS the decision input -- prominent.
              //
              // NO `expected` HERE, and `m.domains` is the trap that makes it
              // look easy (2026-09-07). This page's `domains` are
              // `DomainStatusReport[]` — built by `buildDomainStatusReports`
              // from `migration_status` rows, which describe what a PASS did.
              // A paused mapping has never run, so that list is EMPTY, and
              // mapping it to names would tell the component "nothing is
              // pending" at the one moment everything is. On a partly-run
              // mapping it would be worse than useless: it would name the
              // domains that have SYNCED as the ones still being counted.
              //
              // The customer's confirm screen has the honest source —
              // `syncConfig.domains`, the scope selection — and uses it. Here
              // the component falls back to its old behaviour, which is what
              // this page had anyway.
              <>
                <DiscoveryCounts domains={domains} />
                {/* Free space at the destination, once a count is in (0171 T9). */}
                <DestinationSpaceLines mappingId={m.mappingId} enabled={domains.length > 0} counted={domains} onHolds={onSpaceHolds} />
                {/* HOW LONG (0154 T3 (a)), once a count is in: the data types
                    are the ones the count answered for, since the appliance's
                    status names none before a first pass. */}
                {domains.length > 0 && (
                  <TimeBeforeStartLine
                    className="mt-2 text-sm text-gray-700"
                    time={timeBeforeStart({
                      source: m.sourceType,
                      domains: domains.map((d) => d.domain),
                      mailBytes: domains.find((d) => d.domain === 'email' && d.lastError === undefined)?.bytes,
                    })}
                  />
                )}
                <RefusedNativeAcknowledgement
                  domains={domains}
                  checked={acked.has(m.mappingId)}
                  onChange={(next) =>
                    setAcked((prev) => {
                      const copy = new Set(prev);
                      if (next) copy.add(m.mappingId);
                      else copy.delete(m.mappingId);
                      return copy;
                    })
                  }
                  id={m.mappingId}
                />
                {/* What stays behind unless its mapping file says so (0171 T6). */}
                <SharedCalendarsInTheFile domains={domains} />
              </>
            ) : (
              // After the start it is a historical snapshot: the source keeps
              // changing and these numbers do not. Folded, labelled with WHEN
              // it was taken, and explained -- an operator comparing it
              // against live ledger counts (2026-08-09: 510 vs 1149) should
              // find the answer here, not in a support round trip.
              <details className="mt-1">
                <summary className="cursor-pointer text-sm text-gray-500 select-none">
                  {t('confirm.snapshot.heading')}
                  {domains[0]?.discoveredAt
                    ? ` — ${formatDateTime(domains[0].discoveredAt, locale)}`
                    : ''}
                </summary>
                <p className="mt-1 mb-2 text-xs text-gray-500">{t('confirm.snapshot.more')}</p>
                {/* No `expected` here: this is a HISTORICAL snapshot, and
                    "still counting" would be false about a run that finished
                    long ago. A domain missing from an old snapshot is missing
                    from the record, not in flight. */}
                <DiscoveryCounts domains={domains} />
                <SharedCalendarsInTheFile domains={domains} />
              </details>
            )}

            <div className="mt-4">
              {m.startingOver !== undefined ? null : m.migrationStatus === 'paused' ? (
                <button
                  onClick={() => start.mutate(m.mappingId)}
                  // PER MAPPING, because this page shows several and one
                  // person's answer about one Drive says nothing about another.
                  disabled={
                    (start.isPending && start.variables === m.mappingId) ||
                    (needsAcknowledgement(domains) && !acked.has(m.mappingId))
                  }
                  className="inline-flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {start.isPending && start.variables === m.mappingId ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  {t(spaceHeld.has(m.mappingId) ? 'start.check.space.startAnyway' : 'confirm.start')}
                </button>
              ) : (
                <p className="text-sm text-gray-700">
                  {noteKey && t(noteKey)}{' '}
                  {m.migrationStatus === 'active' && (
                    <Link to="/deletions" className="text-blue-700 underline underline-offset-2 hover:text-blue-900">
                      {t('confirm.openConsole')}
                    </Link>
                  )}
                </p>
              )}
              {start.isError && start.variables === m.mappingId && (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  {t('confirm.startError')}{' '}
                  {serverMessage(start.error)}
                </p>
              )}
            </div>
          </section>
        );
      })}

      {/*
        Shared addresses (workplan 0027 T4). TENANT-level, so it sits beside
        the manifest rather than inside a mapping's card: info@ is the
        organisation's address, not any one mapping's. Shown here because this
        is the screen that answers "what am I actually getting" BEFORE
        anything is copied — the §14.1 promises are made two panels below.
      */}
      <section className="mb-8 p-4 bg-white border border-gray-200 rounded-lg">
        <h3 className="font-semibold text-gray-900 mb-3">{t('sharedAddresses.heading')}</h3>
        {sharedAddresses.isLoading ? (
          <p className="text-sm text-gray-500">{t('common.loading')}</p>
        ) : (
          <SharedAddresses
            addresses={sharedAddresses.data?.addresses ?? []}
            // A failed read must not render as "nothing found": one means we
            // could not look, the other is a claim about the organisation.
            unreadable={sharedAddresses.isError}
          />
        )}
      </section>

      {/* A NEW ADDRESS (workplan 0168 §7, ADR-0034's doors): the appliance's
          one table, before anything is copied. On its own page a row written
          here is confirmed by its operator; with `address-changes.json` in
          its config directory the list is that file's, read-only, and named. */}
      <div className="mb-8 space-y-3">
        <AddressChanges scope={{ kind: 'organisation' }} canWrite headingId="address-changes" />
        <details className="p-4 bg-white border border-gray-200 rounded-lg text-sm text-gray-700">
          <summary className="cursor-pointer font-medium text-gray-900">{t('addresses.whereMore')}</summary>
          <div className="mt-3 space-y-6">
            <WhereItGoes oldAddress={t('addresses.theOld')} newAddress={t('addresses.theNew')} />
          </div>
        </details>
      </div>

      {manifest.data && (
        <section className="p-4 bg-white border border-gray-200 rounded-lg">
          <h3 className="font-semibold text-gray-900 mb-3">{t('confirm.whatMigrates')}</h3>
          <ScopeManifestPanel manifest={scopeManifestFor(manifest.data, families)} />
        </section>
      )}
    </div>
  );
};

export default Confirm;
