// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * One migration's hub (workplan 0019 T4).
 *
 * Every per-mapping operating screen existed and was URL-reachable ONLY — a
 * managed operator could not reach the decision queues without typing an
 * address, which made §11.2's "the owner stays in control" a claim about
 * routes rather than about people. This page is the navigation: the queues,
 * the check, and the finish checklist for THIS mapping, in the runbook's
 * cutover order.
 *
 * The links are the deliverable and must not depend on anything loading —
 * the detail card above them is best-effort (managed has a mapping API; a
 * failure to read it degrades to the links, never to a dead end).
 *
 * THE STEPS, AS ONE LIST (workplan 0154 T4): the seven in cutover order, each
 * with its count, its state in words and what it is, as a person's page draws
 * them (`CutoverSteps`). The queues are counted by the read the queue pages
 * share, the check is what the progress read says it last did, and Finish
 * and Sharing rest on the migration's lifecycle. A count that could not be
 * read says so; one still being read says nothing.
 */

import React from 'react';
import axios from 'axios';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause } from 'lucide-react';
import { isSelfHost } from '../services/edition.ts';
import { MigrationAddresses } from '../components/MigrationAddresses.tsx';
import { KeepOrFinish } from '../components/KeepOrFinish.tsx';
import { StoppedUnconfirmed } from '../components/StoppedUnconfirmed.tsx';

// The strip's refresh rule, shared with a person's lines (0154 T1 (b)).
export { progressRefetchInterval, PROGRESS_POLL_ACTIVE_MS, PROGRESS_POLL_IDLE_MS } from '../services/progress-poll.ts';
import { progressRefetchInterval } from '../services/progress-poll.ts';
import { mappingApi } from '../services/mapping-service.ts';
import { forgetMappingLifecycle } from '../services/mapping-cache.ts';
import { fetchAllDiscovery, fetchAttention, fetchRuns, fetchStatus } from '../services/operating-service.ts';
import { fetchProgress } from '../services/progress-service.ts';
import { checksOf, readBacksOf } from '../services/cutover-steps.ts';
import { leastAdvancedChip, linesProgressOf, windowParts, type WindowPart } from '../services/stage-line.ts';
import { useT, useFormatters, useLocale, type StringKey } from '../i18n/index.tsx';
import type { Locale } from '../i18n/strings.ts';
import RunsPanel from '../components/RunsPanel.tsx';
import MappingLinksPanel from '../components/MappingLinksPanel.tsx';
import ExportPolicyPanel from '../components/ExportPolicyPanel.tsx';
import { SharedCalendars } from '../components/SharedCalendars.tsx';
import { RenameMigration } from '../components/RenameMigration.tsx';
import SchedulePanel from '../components/SchedulePanel.tsx';
import MigrationKindsPanel from '../components/MigrationKindsPanel.tsx';
import CompletionReportDownload from '../components/CompletionReportDownload.tsx';
import LiveProgress from '../components/LiveProgress.tsx';
import { StartOverPanel, startingOverStepOf, useStartOver } from '../components/StartOverPanel.tsx';
import { StartingOverLine } from '../components/StartingOverLine.tsx';
import { WaitsForItsTurn, lineChips, lineStages, stagesByDomain } from '../components/MigrationLines.tsx';
import StateChip from '../components/StateChip.tsx';
import { CopyEverything } from '../components/CopyEverything.tsx';
import { connectionKindName } from '../components/ProviderTile.tsx';
import { CutoverSteps } from '../components/CutoverSteps.tsx';
import { WhoWritesEntry } from '../components/WhoWritesEntry.tsx';
import { TimeBeforeStartLine } from '../components/TimeBeforeStartLine.tsx';
import { TimeWhileCopyingLine } from '../components/TimeWhileCopyingLine.tsx';
import { PaceLine } from '../components/PaceLine.tsx';
import {
  remainingItemsOf,
  timeBeforeStart,
  timeWhileCopying,
  type DiscoveryDomain,
  type Stage,
} from '@openmig/shared';
import { providerName } from '../components/ProviderTile.tsx';
import { serverMessage } from '../services/api.ts';
import { Hint } from '../components/Hint.tsx';

/**
 * ONE SIDE OF THE LINE: the connection's name, AND THE ACCOUNT IT SIGNS IN AS
 * (owner, 2026-09-17).
 *
 * *"in the migration overview or 'Migration Details' view ... it doesnt list
 * the username within the source and username within target ... please that
 * those in this overview."*
 *
 * The name is what somebody typed and can be anything — "G to Sov", "test",
 * the default. The address is the fact: which mailbox is being read, which
 * account is being written to. It was already on the wire (the detail route
 * returns it beside a masked password) and no screen printed it.
 *
 * Falls back exactly as the line did before: the connection's name if there is
 * one, the provider kind if there is not, and no parenthesis at all when the
 * account is unknown — an empty `()` would read as a connection with no
 * account rather than as a page that could not say.
 */
function sideLabel(
  name: string | null | undefined,
  kind: string,
  account: string | undefined,
  locale: Locale,
): string {
  const known = account !== undefined && account !== '';
  // A NAME MADE FROM WHAT IT CONNECTS TO says nothing the provider and the
  // address do not (0154 T6): the wizard named an account it was not given a
  // name for `gmail · anna@gmail.com`, and the line read *From gmail ·
  // anna@gmail.com (anna@gmail.com)*. Such a name, or none, is the provider
  // card's own: *From Gmail (anna@gmail.com)*. A name somebody chose stays.
  const provider = connectionKindName(kind, locale) ?? kind;
  const made = name == null || name === kind || name === provider || (known && name.includes(account));
  const head = made ? provider : name;
  return known ? `${head} (${account})` : head;
}

/** The source kinds whose files start from a folder, by the key they keep it under. */
const FOLDER_KEY_OF_KIND: Readonly<Record<string, 'rootFolderId' | 'rootPath'>> = {
  google: 'rootFolderId',
  google_drive: 'rootFolderId',
  box: 'rootFolderId',
  dropbox: 'rootPath',
};

/**
 * WHERE A MIGRATION'S FILES START (0153 open question 5, item 4): one folder,
 * chosen under *Only one folder* on *Start a migration*, or all of the
 * account. Undefined where the migration moves no files, or reads them from a
 * source that has no folder to start from. A Google folder is named by its id,
 * which is all the migration holds.
 */
export function filesFromLine(
  t: ReturnType<typeof useT>,
  m: {
    readonly sourceConnection?: { readonly kind: string } | null | undefined;
    readonly sourceConfig: { readonly rootFolderId?: string | undefined; readonly rootPath?: string | undefined };
    readonly syncConfig: { readonly domains: ReadonlyArray<string> };
  },
  locale: Locale,
): string | undefined {
  const kind = m.sourceConnection?.kind;
  const key = kind === undefined ? undefined : FOLDER_KEY_OF_KIND[kind];
  if (key === undefined || !m.syncConfig.domains.includes('file')) return undefined;
  const folder = m.sourceConfig[key];
  if (folder) return t(key === 'rootPath' ? 'hub.filesFrom.path' : 'hub.filesFrom.id', { folder });
  const place = kind === 'google' || kind === 'google_drive' ? t('start.place.myDrive') : (connectionKindName(kind!, locale) ?? kind!);
  return t('hub.filesFrom.all', { place });
}

/** The window line's words, part by part (workplan 0170 §7.3). */
const WINDOW_WORDS: Readonly<Record<WindowPart['kind'], StringKey>> = {
  keptForRecent: 'people.line.keptForRecent',
  recentFirst: 'people.line.recentFirst',
  recentIn: 'people.line.recentIn',
  olderComing: 'people.line.olderComing',
};

/**
 * The latest pass any of its data types completed: what the list carries as a
 * migration's last pass, and what a person's card reads before the progress
 * read has it (`listStage`).
 */
function latestPass(rows: readonly { readonly lastSyncedAt?: string }[] | undefined): string | undefined {
  let latest: string | undefined;
  for (const d of rows ?? []) {
    if (d.lastSyncedAt && (latest === undefined || d.lastSyncedAt > latest)) latest = d.lastSyncedAt;
  }
  return latest;
}

const MappingDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const t = useT();
  const { locale } = useLocale();
  const { dateTime } = useFormatters();

  // A VISIT BRINGS BACK THE HOUR (workplan 0157 T7): a migration with no
  // schedule of its own looks every hour again for 14 days once somebody opens
  // it. Sent as the page opens; the server moves it at most once an hour.
  // Managed only, as the schedule is. A visit that is not recorded changes
  // nothing on this page, and the server logs its own faults, so the page
  // never waits for it and a failed request is not shown; any other failure
  // is this page's own, and is thrown. Its answer names the slower step it
  // ended, once said by the morning mail, and the page says so under the pace
  // (`broughtBackFrom`), on this visit alone.
  const [broughtBackFrom, setBroughtBackFrom] = React.useState<'six-hourly' | 'daily' | null>(null);
  React.useEffect(() => {
    setBroughtBackFrom(null);
    if (!id || isSelfHost()) return;
    let current = true;
    mappingApi
      .recordVisit(id)
      .then((answer) => {
        if (current) setBroughtBackFrom(answer?.broughtBackFrom ?? null);
      })
      .catch((err: unknown) => {
        if (!axios.isAxiosError(err)) throw err;
      });
    return () => {
      current = false;
    };
  }, [id]);

  // Best-effort context; managed-only (the appliance has no mapping API and
  // its operators reach the queues from the top-level nav anyway).
  const detail = useQuery({
    queryKey: ['mapping', id],
    queryFn: () => mappingApi.get(id!),
    enabled: Boolean(id) && !isSelfHost(),
    retry: false,
    // MANAGED'S HALF OF THE STRIP HAD NO INTERVAL AT ALL, so the panel headed
    // "Live progress" sat on the number it was born with until somebody
    // pressed F5. Live 2026-09-22, on a running Google migration: "Calendar
    // Syncing 439 synced, last active 1 minute ago", unmoved. The selfhost
    // half below polled, which is why this survived — the strip is one
    // component and it was live on the edition its author was looking at.
    refetchInterval: (query) => progressRefetchInterval(query.state.data?.domainStatus),
  });

  // Pause, from the page the operator is actually looking at when a
  // migration misbehaves (live 2026-09-11: a looping migration, and the
  // only stop was `docker stop` on the worker). Same call as the list row.
  const startingOver = startingOverStepOf(useStartOver(id).data);
  const queryClient = useQueryClient();
  const [pauseFailed, setPauseFailed] = React.useState<string | null>(null);
  const [pausing, setPausing] = React.useState(false);
  // A PRESS THAT SAYS WHAT IT DID, AND KEEPS THE KEYBOARD (workplan 0189 T17,
  // finding F35). Pause went pale and lost focus, and then took itself away:
  // focus fell to the top of the page, and only a chip changed its word. The
  // button keeps focus while it works. Once the page has read the migration
  // as paused, a line says so, with what paused means, and takes focus where
  // the button went, unless the person has gone on to something else.
  const [pausedHere, setPausedHere] = React.useState(false);
  const pausedLine = React.useRef<HTMLParagraphElement>(null);
  React.useLayoutEffect(() => {
    if (!pausedHere) return;
    const active = document.activeElement;
    if (active === null || active === document.body) pausedLine.current?.focus();
  }, [pausedHere]);
  const pause = async () => {
    if (!id || pausing) return;
    setPausing(true);
    setPauseFailed(null);
    try {
      await mappingApi.pause(id);
      // Both screens, from one place (2026-09-17). This page had it right and
      // the other two lifecycle writes did not, which is why it is a helper
      // now rather than a habit.
      await forgetMappingLifecycle(queryClient, id);
      setPausedHere(true);
    } catch (err) {
      setPauseFailed(serverMessage(err));
    } finally {
      setPausing(false);
    }
  };

  // The live per-domain strip (0033 T5): one component, two data sources.
  // Selfhost reads the appliance-wide /status and filters to this mapping;
  // managed reads it off the detail payload above. Both are
  // DomainStatusReport rows built by the same shared function, so the strip
  // cannot mean different things per edition.
  const status = useQuery({
    queryKey: ['status'],
    queryFn: fetchStatus,
    enabled: Boolean(id) && isSelfHost(),
    // The same rule as managed above, from the same function: a strip that
    // cannot mean different things per edition must not REFRESH differently
    // per edition either. This was a flat 30s, which is the idle rate — a
    // running migration now moves at the same ten seconds on both.
    refetchInterval: (query) =>
      progressRefetchInterval(query.state.data?.mappings.find((m) => m.mappingId === id)?.domains),
  });

  // The steps' counts (0154 T4): the queues from the read the queue pages and
  // the menu share, and the check from the progress read a person's lines
  // read, under the same keys, so the three pages agree and share a refresh.
  // Both are read again each time this page opens, since a person comes back
  // here from a step's page and the list has to say what they did there. The
  // app keeps an answer for five minutes.
  const attentionQuery = useQuery({
    queryKey: ['attention'],
    queryFn: fetchAttention,
    enabled: Boolean(id),
    refetchOnMount: 'always',
  });
  const progressQuery = useQuery({
    queryKey: ['progress'],
    queryFn: fetchProgress,
    enabled: Boolean(id),
    refetchOnMount: 'always',
    refetchInterval: (query) => progressRefetchInterval(query.state.data?.mappings.flatMap((m) => m.domains)),
  });

  // HOW LONG, UNTIL ANYTHING IS COPIED (0154 T3 (a)): from the count, as the
  // review screen said it. Read while the migration's own read says nothing
  // was copied yet, and not after, when the passes' own pace is the better
  // answer (T3 (b)). WHAT WAS COPIED decides, not a completed pass: a first
  // copy cut short at a pass's deadline completes nothing for days, and the
  // count's estimate stood all that time (UX sweep, 2026-10-17). Items left as
  // they already were, and a pass that completed, count as copying done too.
  const copiedAny = (
    (isSelfHost()
      ? status.data?.mappings.find((m) => m.mappingId === id)?.domains
      : detail.data?.domainStatus) ?? []
  ).some(
    (d) =>
      d.state !== 'skipped' && (d.itemsSynced > 0 || (d.itemsAdopted ?? 0) > 0 || d.lastSyncedAt !== undefined),
  );
  // AND FOR THE CALENDARS SOMEBODY ELSE SHARES (0171 T6), which stand in the
  // count's rows with what this migration does with each: read on after
  // copying began, while a pass still reads its calendars, because the choice
  // may change until then.
  const calendarsMove =
    detail.data !== undefined &&
    detail.data.status !== 'done' &&
    detail.data.syncConfig.domains.includes('calendar') &&
    !(detail.data.endingChoices ?? []).some((e) => e.domain === 'calendar' && e.phase === 'done');
  const mappingDiscovery = useQuery({
    queryKey: ['mapping-discovery', id],
    queryFn: () => mappingApi.getDiscovery(id!),
    enabled: Boolean(id) && !isSelfHost() && detail.isSuccess && (!copiedAny || calendarsMove),
    retry: false,
  });
  const allDiscovery = useQuery({
    queryKey: ['discovery'],
    queryFn: fetchAllDiscovery,
    enabled: Boolean(id) && isSelfHost() && status.isSuccess && !copiedAny,
    retry: false,
  });

  // HOW LONG, DURING THE COPY (0154 T3 (b)): from the last passes' own pace,
  // once something was copied. The run history's own query, so the panel
  // below and this line share one read.
  const runs = useQuery({
    queryKey: ['runs', id],
    queryFn: () => fetchRuns(id!),
    enabled: Boolean(id) && copiedAny,
    refetchInterval: 30_000,
  });

  if (!id) {
    return <p className="text-sm text-amber-800">{t('hub.noId')}</p>;
  }

  const progressDomains = isSelfHost()
    ? status.data?.mappings.find((m) => m.mappingId === id)?.domains
    : detail.data?.domainStatus;
  // Where this migration is in its life, for the steps that rest on it: the
  // detail read on managed, the status on the appliance.
  const lifecycleRead = isSelfHost() ? status : detail;
  const counted = isSelfHost() ? allDiscovery.data?.[id] : mappingDiscovery.data?.domains;
  const timeBefore =
    copiedAny || counted === undefined || counted.length === 0
      ? undefined
      : timeBeforeStart({
          source: isSelfHost() ? status.data?.mappings.find((m) => m.mappingId === id)?.sourceType : detail.data?.sourceType,
          ...(detail.data?.sourceConfig.host ? { sourceHost: detail.data.sourceConfig.host } : {}),
          domains: isSelfHost() ? counted.map((d) => d.domain) : (detail.data?.syncConfig.domains ?? []),
          mailBytes: counted.find((d) => d.domain === 'email' && d.lastError === undefined)?.bytes,
        });
  const sourceType = isSelfHost()
    ? status.data?.mappings.find((m) => m.mappingId === id)?.sourceType
    : detail.data?.sourceType;
  const lifecycle = isSelfHost()
    ? status.data?.mappings.find((m) => m.mappingId === id)?.migrationStatus
    : detail.data?.status;
  // WHERE IT IS, IN A PERSON'S WORDS (0154 T1, the migration's own page): what
  // a person's card says of this migration, from the same facts and the same
  // functions (`MigrationLines.tsx`). Its data types are the card's: its
  // selection on managed, as the list carries it, and the status's rows on the
  // appliance, as its person's page reads them. Once the progress read has this
  // migration, each row of the strip says its own stage, and the header the
  // least advanced; before, the header says what the card says then.
  const lineFacts =
    lifecycle === undefined
      ? undefined
      : {
          status: lifecycle,
          domains: isSelfHost() ? (progressDomains ?? []).map((d) => d.domain) : (detail.data?.syncConfig.domains ?? []),
          lastSyncAt: latestPass(progressDomains),
        };
  const lines = linesProgressOf(
    progressQuery.data,
    id,
    attentionQuery.data?.mappings.find((a) => a.mappingId === id),
    attentionQuery.isSuccess,
  );
  // THE LAST 90 DAYS FIRST (workplan 0170 §7.2, §7.3, §5.4): the detail read
  // on managed, the status on the appliance, which carry the same `window`. A
  // migration of only the last 90 days is never *Ready to switch* (D8): its
  // progress says so, and each line reads it there, as the list and the
  // person's page do. Managed's header offers *Copy everything* instead; on the
  // appliance that is its mapping file's, as the guide's section the chip opens
  // says.
  const migrationWindow = isSelfHost()
    ? status.data?.mappings.find((m) => m.mappingId === id)?.window
    : detail.data?.window;
  const recentOnly = migrationWindow?.recentOnly === true;
  const stages: Partial<Record<DiscoveryDomain, Stage>> = lineFacts && lines ? stagesByDomain(lineFacts, lines) : {};
  const everyStage = lineFacts ? lineStages(lineFacts, lines) : [];
  // What the chip beside the name says of it: the least advanced stage, or
  // *Needs you* where all that holds it back is a sign-in that ended (workplan
  // 0189 T2), as a person's card says it.
  const migrationChip = lineFacts ? leastAdvancedChip(lineChips(lineFacts, lines)) : undefined;
  const leftOut = (progressDomains ?? []).filter((d) => d.leftOut).map((d) => d.domain);
  const windowLine = windowParts(migrationWindow, lineFacts?.domains ?? [], stages, leftOut as DiscoveryDomain[])
    .map((part) => t(WINDOW_WORDS[part.kind]))
    .join(' ');

  // What is left, and whether the provider slowed it: from the rows still in
  // their FIRST COPY, the totals T2 set each count against. Kept in step has
  // no time left (GLOSSARY, T3 (b)): the gap between what the count found and
  // what a completed pass copied is not a copy still to come, and the passes
  // that keep a migration in step are far too small to divide it by. So a row
  // counts only while its stage is Copying, or, before the progress read has
  // it, while the migration runs and no pass over the row has completed and
  // nobody stopped it. Only while the migration runs: held, switching or done,
  // there is nothing to wait for. A data type with no total leaves it
  // unknown, and the line says nothing (hard rule 9).
  const copyingRows = (progressDomains ?? []).filter((d) => {
    if (d.state === 'skipped') return false;
    const stage = stages[d.domain as DiscoveryDomain];
    if (stage !== undefined) return stage === 'copying';
    return lifecycle === 'active' && d.lastSyncedAt === undefined && d.state !== 'stopped' && !d.stoppedByOwner;
  });
  const timeWhile =
    copiedAny && lifecycle === 'active' && runs.data
      ? timeWhileCopying({
          remainingItems: remainingItemsOf(copyingRows),
          passes: runs.data.runs,
          slowed: copyingRows.some((d) => d.lastErrorCategory === 'rate_limited'),
        })
      : undefined;
  // The data types it carries, for Finish's words: the selection on managed,
  // the status's rows on the appliance (a skipped row is one it never had).
  const carried = isSelfHost()
    ? progressDomains?.filter((d) => d.state !== 'skipped').map((d) => d.domain)
    : detail.data?.syncConfig.domains;

  // A MIGRATION THAT IS NOT HERE (workplan 0189 T16, finding F33). The door
  // answers 404 for a migration that was deleted, one of another organisation,
  // and an id that names none, alike: it does not say which, and neither does
  // this. The page said *Could not read this migration's details. Try again*
  // and went on offering its report, its rename and its seven steps. There is
  // nothing to try again and nothing to offer, so it says what is so, that
  // nothing was changed, and the way back.
  if (axios.isAxiosError(detail.error) && detail.error.response?.status === 404) {
    return (
      <div data-migration-not-here>
        <h2 className="text-lg font-semibold text-gray-900">{t('hub.fallbackTitle')}</h2>
        <p role="alert" className="mt-3 text-sm text-gray-900">
          {t('hub.notHere')}
        </p>
        <p className="mt-3">
          <Link to="/mappings" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">
            {t('hub.notHere.back')}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {/* *Rename* beside the title (0153 open question 5, item 4), where the
            detail read is in: managed only, as the appliance's names are its
            mapping files'. */}
        <RenameMigration
          mappingId={id}
          name={detail.data?.name}
          fallback={t('hub.fallbackTitle')}
          editable={Boolean(detail.data) && !isSelfHost()}
        />
        <div className="ml-auto flex items-center gap-3">
          {/* Active only (0128). A migration in the continuous lane is
              after its cutover, and no update brings it back before one: the
              pause it offered was refused every time it was pressed. The lane
              is ended on the Finish page. */}
          {detail.data?.status === 'active' && (
            <button
              onClick={() => void pause()}
              // Not `disabled`: a browser takes focus from a button that is.
              aria-disabled={pausing || undefined}
              className="inline-flex items-center gap-1 px-3 py-1 text-sm font-medium rounded border border-amber-300 text-amber-800 hover:bg-amber-50 aria-disabled:opacity-50"
            >
              <Pause className="w-4 h-4" />
              {t('mappings.action.pause')}
            </button>
          )}
          {detail.data?.status === 'paused' && id && startingOver === undefined && (
            <Link
              to={`/mappings/${encodeURIComponent(id)}/confirm`}
              className="text-sm font-medium text-green-700 hover:underline"
            >
              {t('mappings.action.reviewAndStart')}
            </Link>
          )}
          {/* ONLY THE LAST 90 DAYS (0170 §7.2): its one way to everything,
              where a switch-over would be, and its chip beside the stage,
              which opens the guide's section on it. Not of a finished one:
              no pass runs over it, and the server refuses it (2026-12-23). */}
          {recentOnly && !isSelfHost() && lifecycle !== 'done' && <CopyEverything mappingId={id} />}
          {recentOnly && (
            <Link
              to={isSelfHost() ? '/docs/start#self-hosted' : '/docs/start#last-90-days-only'}
              data-chip="last-90-days"
              className="text-xs font-medium rounded-full px-2 py-0.5 bg-blue-50 text-blue-800 hover:underline"
            >
              {t('hub.window.chip')}
            </Link>
          )}
          {migrationChip ? (
            <StateChip entity="stage" state={migrationChip} />
          ) : (
            detail.data?.status && <StateChip entity="lifecycle" state={detail.data.status} />
          )}
        </div>
      </div>
      {pauseFailed && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {pauseFailed}
        </p>
      )}
      {/* IT STARTS OVER (workplan 0190 T7): why there is no *Review and start*, and the way to the panel that says how far it is. */}
      {startingOver !== undefined && <StartingOverLine mappingId={id} step={startingOver} className="mt-1 text-sm text-gray-700" />}
      {/* What the press did, in the sentence a paused card has (F35): only
          after a pause made here, and while the migration is paused. */}
      {pausedHere && detail.data?.status === 'paused' && startingOver === undefined && (
        <p
          ref={pausedLine}
          role="status"
          tabIndex={-1}
          className="mt-1 rounded text-sm text-gray-700 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {t('state.lifecycle.paused')}. {t('people.line.paused')}
        </p>
      )}
      {/* What Pause does, while it is offered: one sentence, the rest folded
          (0118 T1). It was the button's hover text (0145 T7 (b)). */}
      {detail.data?.status === 'active' && (
        <Hint text={t('mappings.action.pause.hint')} why={t('mappings.action.pause.why')} />
      )}
      {/* NOTHING IS LEFT TO DO: keep it, or finish it? (terms §8; workplan
          0189 T21.) Above what the page says about the migration, since the
          mail that asks this opens here. */}
      <KeepOrFinish
        className="mt-3"
        mappingId={id}
        name={detail.data?.name ?? id}
        question={attentionQuery.data?.mappings.find((a) => a.mappingId === id)?.keepOrFinish}
      />
      {/* It stopped because nobody confirmed it for a year (terms §8). */}
      <StoppedUnconfirmed
        className="mt-3 text-sm text-gray-700"
        mappingId={id}
        stoppedFrom={detail.data?.stoppedUnconfirmed}
        afterTheSwitch={detail.data?.status === 'done'}
      />
      {/* THE MILESTONE (0170 §7.3): the last 90 days first, then the rest. */}
      {windowLine && (
        <p className="mt-1 text-sm text-gray-700" data-window-line>
          {windowLine}
        </p>
      )}
      {/* WHICH accounts, by name — the mapping's own, not the tenant's first
          (the API read the wrong ones until 2026-09-11). A migration named
          "G to Sov" that is in fact wired to the Nextcloud target is a fact
          this line makes readable without a database. */}
      {detail.data && (detail.data.sourceConnection || detail.data.targetConnection) && (
        <p className="mt-1 text-sm text-gray-600">
          {t('hub.connections', {
            source: sideLabel(
              detail.data.sourceConnection?.name,
              detail.data.sourceType,
              detail.data.sourceConfig.username,
              locale,
            ),
            target: sideLabel(
              detail.data.targetConnection?.name,
              detail.data.targetType,
              detail.data.targetConfig.username,
              locale,
            ),
          })}
        </p>
      )}
      {/* THE NEW ADDRESS (0168 §6.3, D5): used here where this migration's
          copies carry a change, the last pass's count, and past the switch, a
          press where copies wait for it. In both editions, from each one's own
          read of the last pass: the detail on managed, the status on the
          appliance, which never reads the detail (the screens' review S3). */}
      {progressDomains !== undefined && (
        <MigrationAddresses
          mappingId={id}
          lifecycle={lifecycle}
          endings={
            isSelfHost() ? status.data?.mappings.find((m) => m.mappingId === id)?.endings : detail.data?.endingChoices
          }
          domains={isSelfHost() ? progressDomains.map((d) => d.domain) : (detail.data?.syncConfig.domains ?? [])}
          domainStatus={progressDomains}
        />
      )}
      {/* WHERE THE COPIES LAND (0153 open question 5, item 4): the folder
          chosen as *Put it in a folder of its own*, or the destination's own
          folders. Said, never offered for change: once anything is copied, a
          move would leave the copies behind. Only where the read says. */}
      {detail.data && detail.data.targetFolderPrefix !== undefined && (
        <p className="mt-1 text-sm text-gray-600">
          {detail.data.targetFolderPrefix
            ? t('hub.lands.folder', { folder: detail.data.targetFolderPrefix })
            : t('hub.lands.merged')}
        </p>
      )}
      {/* WHERE ITS FILES START (0153 open question 5, item 4), said the same
          way: once anything is copied, another folder would be another
          migration. */}
      {detail.data && filesFromLine(t, detail.data, locale) !== undefined && (
        <p className="mt-1 text-sm text-gray-600">{filesFromLine(t, detail.data, locale)}</p>
      )}
      {/* A GRANT THE PERSON TOOK BACK (workplan 0108 T8 (c)), said before
          anything that reads as progress: the status can still say Active,
          and this migration copies nothing until they grant it again. The
          new link is the person's (ADR-0035, amended 2026-09-29): the links
          panel below points to their page, or asks who this is for. */}
      {detail.data?.grantWithdrawnAt && (
        <div className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p>{t('hub.grantWithdrawn', { date: dateTime(detail.data.grantWithdrawnAt) })}</p>
          <p className="mt-1">{t('hub.grantWithdrawn.next')}</p>
        </div>
      )}
      {/* THE MIGRATION'S ID, folded under *Details* (0154 T6): it is for a
          support ticket, not for reading, and it sat under the title. */}
      <details className="mt-1 text-sm text-gray-500">
        <summary className="cursor-pointer select-none">{t('hub.details')}</summary>
        <p className="mt-1">
          {t('hub.migrationId')} <code className="font-mono select-all">{id}</code>
        </p>
      </details>
      {/* The completion report (workplan 0047): every number on it already
          lives on some screen below — this is the ONE document version, for
          handing over. Since 0154 T5 a page too, in the reader's language. */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link to={`/mappings/${encodeURIComponent(id)}/report`} className="text-sm text-blue-700 hover:underline">
          {t('migrationReport.open')} →
        </Link>
        <CompletionReportDownload mappingId={id} />
      </div>
      {detail.error != null && (
        <p className="mt-1 text-sm text-amber-800">
          {/* WHICH CAUSE (workplan 0189 T16, F33): the server's own sentence
              after ours. A fault on our side carries a reference to quote,
              and no network is the reader's own to mend. The one sentence
              that stood here said neither. */}
          {t('hub.detailError')} {serverMessage(detail.error)}
          {/* The read comes again by itself within half a minute; this is
              the way to ask now, rather than an amber sentence to wait on. */}
          <button
            type="button"
            onClick={() => void detail.refetch()}
            className="ml-2 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900"
          >
            {t('hub.detailError.retry')}
          </button>
        </p>
      )}

      {progressDomains && progressDomains.length > 0 && (
        <div className="mt-4">
          <LiveProgress
            domains={progressDomains}
            stages={stages}
            headingLevel={3}
            {...(detail.data?.targetType ? { targetKind: detail.data.targetType } : {})}
          />
        </div>
      )}

      {timeBefore && <TimeBeforeStartLine className="mt-4 text-sm text-gray-700" time={timeBefore} />}
      {timeWhile && (
        <TimeWhileCopyingLine
          className="mt-4 text-sm text-gray-700"
          time={timeWhile}
          provider={providerName(sourceType ?? '', 'source', locale)}
        />
      )}
      {/* Due, and waiting for a free pass (2026-12-23): why nothing moves. */}
      <WaitsForItsTurn className="mt-2 text-sm text-gray-700" progress={lines} />
      {/* Free's pace, and this migration's next pass by it (0157 T5). */}
      <PaceLine
        className="mt-2 text-sm text-gray-700"
        leastMinutesBetweenPasses={detail.data?.pace?.leastMinutesBetweenPasses}
        nextPassAt={detail.data?.pace?.nextPassAt}
      />
      {/* The slower step this visit ended (0157 T7), said once, as the
          morning mail said the step itself. */}
      {broughtBackFrom && (
        <p className="mt-2 text-sm text-gray-700" data-cadence="brought-back">
          {t(broughtBackFrom === 'daily' ? 'cadence.broughtBack.daily' : 'cadence.broughtBack.sixHourly')}{' '}
          {t('cadence.broughtBack.keep')}
        </p>
      )}

      {/* The list IS a sequence (0034 T4), and since 0154 T4 one list with a
          person's page: each step with its count, its state in words, and
          what it is, in cutover order with its number. No wizard and no
          gating: the screens gate themselves (Finish refuses over open
          failures). The names link whatever loads. */}
      <section aria-labelledby="before-you-switch" className="mt-6">
        <h3 id="before-you-switch" className="text-base font-semibold text-gray-900">
          {t('person.steps.title')}
        </h3>
        <p className="mt-1 text-sm text-gray-600">{t('hub.orderIntro')}</p>
        <CutoverSteps
          migrations={[
            {
              id,
              status: lifecycle,
              label: detail.data?.name ?? id,
              stages: everyStage,
              ...(recentOnly ? { recentOnly: true } : {}),
              ...(carried !== undefined ? { domains: carried } : {}),
            },
          ]}
          attention={
            attentionQuery.isSuccess ? new Map(attentionQuery.data.mappings.map((a) => [a.mappingId, a])) : undefined
          }
          checks={checksOf(progressQuery.data)}
          readBacks={readBacksOf(progressQuery.data)}
          pending={{
            queues: attentionQuery.isPending,
            check: progressQuery.isPending,
            lifecycle: lifecycleRead.isPending,
          }}
        />
      </section>

      {/* Who still writes to this migration's old mailbox (0188 §6): after
          the steps, since it is for after the switch. Drawn only for a
          mailbox the server says is the reader's own, where the list is on. */}
      <div className="mt-6">
        <WhoWritesEntry mappingIds={[id]} level={3} />
      </div>

      {/* WHAT HAPPENS TO THIS MIGRATION'S GOOGLE DOCS (0125 T3).
          The remedy on every `policy_refused` item says to set an export
          policy on the mapping, and until now there was nowhere to do it:
          `nativeFilePolicy` appeared in one file in the whole web app, the
          creation wizard. Here because this is the page the failures screen
          hangs off — the person reading that remedy is one link from this
          panel. Renders nothing for a migration with no Google files to
          decide about, and nothing at all until the detail read lands: a
          chooser built on a policy we could not read would show `refuse`
          about a migration that exports (hard rule 9). */}
      {detail.data && (
        <ExportPolicyPanel
          mappingId={id}
          sourceType={detail.data.sourceType}
          domains={detail.data.syncConfig.domains}
          current={detail.data.sourceConfig}
        />
      )}

      {/* HOW OFTEN THIS MIGRATION SYNCS (the owner, 2026-09-28: the schedule
          can be changed here, where it was fixed when the migration was
          made). Managed only, like the panel above: it renders on the detail
          read, which the appliance does not serve, and the appliance's
          schedule is its owner's mapping file. */}
      {detail.data && (
        <SchedulePanel
          mappingId={id}
          current={detail.data.syncConfig.schedule}
          leastMinutesBetweenPasses={detail.data.pace?.leastMinutesBetweenPasses}
        />
      )}

      {/* WHAT THIS MIGRATION COPIES, what it may still gain (0125 T6), and
          each data type's Stop and Resume (0128 T4, slice 3c). Beside the
          export format because all three are settings of a migration that is
          already running; renders nothing when there is nothing to add and
          nothing to stop, and nothing until its read lands. Both editions:
          the appliance's stops come off `/status`, as its strip does. */}
      {(detail.data || (isSelfHost() && status.data)) && (
        <MigrationKindsPanel
          mappingId={id}
          choices={detail.data?.kindChoices}
          stops={
            isSelfHost()
              ? status.data?.mappings.find((m) => m.mappingId === id)?.stops
              : detail.data?.stopChoices
          }
        />
      )}

      {/* CALENDARS SOMEBODY ELSE SHARES WITH THE ACCOUNT (0171 T6), as the
          last count found them, each with its *Copy anyway*: left to their
          owner's migration unless chosen, and the choice may still change.
          Managed only: the appliance's choice is its mapping file's, and its
          Confirm page lists them. */}
      {calendarsMove && (
        <SharedCalendars mappingId={id} domains={mappingDiscovery.data?.domains ?? []} place="page" />
      )}

      {/* Links (0108 T3, 0153 T5 (b)) — how the person being migrated gives
          access to their own account. Made on the person's page since the
          owner's answer of 2026-10-03 (*"yes, replace the per-migration
          links"*): this panel points there, asks who the migration is for, and
          lists the links it was given before. Above the run history because it
          is a thing to DO, and often the first: until somebody grants, there
          is nothing to run. Renders nothing on the appliance, which issues no
          links. */}
      <MappingLinksPanel mappingId={id} />

      {/* Run history (0026 T3 row 23) — what each pass did, errors verbatim.
          Below the links on purpose: the queues are decisions, this is the
          record. */}
      <RunsPanel mappingId={id} />

      {/* *START OVER* (workplan 0190 T7): last, and quiet. It takes out of the new account what this migration copied there. */}
      <StartOverPanel
        key={id}
        mappingId={id}
        lifecycle={lifecycle}
        targetKind={isSelfHost() ? status.data?.mappings.find((m) => m.mappingId === id)?.targetType : detail.data?.targetType}
      />
    </div>
  );
};

export default MappingDetail;
