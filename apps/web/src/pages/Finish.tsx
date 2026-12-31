// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Ending a migration (ADR-0026) — the cutover checklist, not a button.
 *
 * Finishing stops the shadow sync: the mapping is unscheduled, so copying stops
 * and so do drift, deletion and move reporting. It changes nothing on either
 * side — what is on the new system stays exactly as it is.
 *
 * **But the ORDER is the whole safety argument, and a bare "Finish" button
 * destroys it.** While a mapping is active, items arriving on the old system
 * keep flowing to the new one. Finishing stops that. So if somebody finishes
 * before mail delivery has actually moved, every message that arrives at the
 * old system afterwards is never copied — and the tool has stopped watching,
 * so nothing reports it. That is silent data loss produced by pressing the
 * right button in the wrong order.
 *
 * The runbook's sequence is therefore the screen: prove the copy is complete →
 * clear the decision queues → run a final pass → move delivery → finish. Step
 * four happens outside this tool — MX/DNS and client reconfiguration — so it
 * is the one step the operator still attests to with a tick. Since alpha.20
 * it is read as far as it can be (workplan 0171 T10, `DeliveryMoves`): the
 * addresses that receive mail at the old provider, and MX checked on a button
 * against three public resolvers. The tick stays (D8 (a)): DNS differs between
 * resolvers for a day. Everything above it is checked, not taken on trust.
 *
 * TWO MODES, one checklist (workplan 0019 T5). Without a route param this is
 * the appliance's whole-appliance view, driven by `/status` (which managed
 * does not serve). With `mappings/:mappingId/finish` it is a per-mapping
 * screen for EITHER edition: the lifecycle and the failure count come from the
 * queue envelopes themselves, the links stay inside the mapping, and the
 * final-pass button speaks each edition's temporal shape (the appliance runs
 * the pass and answers when it finishes; managed queues the job and says so).
 *
 * THE ENDING IS CHOSEN PER DATA TYPE (workplan 0128 T3, T5 slice 7b; the
 * owner's D3 and D8). The last step lists the migration's data types, each
 * with its own *End* and *Keep copying*, where one button for the whole
 * migration stood: mail can end on the day the old mailbox closes while the
 * files keep copying. Step 4 asks for mail only, and only mail waits for it.
 * Past its cutover (`done` or `continuous`) the same list is where a data
 * type ended is kept copying again, or one kept is ended; the migration is
 * done once every data type has ended.
 *
 * ONLY THE LAST 90 DAYS IS NOT SWITCHED OVER (workplan 0170, D8: *"no, not
 * before"*). While a migration copies only the last 90 days
 * (`window.recentOnly`), the server refuses its switch-over, so this page
 * offers none: no step 4, no *End* or *Keep copying*. In their place it says
 * that the switch-over comes after *Copy everything*, and links to where that
 * is chosen: the migration's page on managed, the guide's section on the
 * mapping file on the appliance. Once broadened, the page is as it was. Past
 * its cutover the list has no presses for the same reason, and says it too: in
 * the continuous lane *Copy everything* comes first, and a finished migration
 * copies nothing more, so everything takes a new one (2026-12-23).
 */

import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { AlertCircle, AlertTriangle, Check, Loader2, Circle } from 'lucide-react';
import type { DomainStatusReport, MappingLifecycle, MigrationWindowView, PathEndingChoice } from '@openmig/shared';
import { A_TEST_IS_NOT_FINISHED, leastAdvancedStage, stageOf } from '@openmig/shared';
import {
  fetchDeletions,
  fetchFailures,
  fetchMappingDataTypes,
  fetchMoves,
  fetchStatus,
  fetchVerifyReport,
  requestFinalPass,
} from '../services/operating-service.ts';
import { useT, useFormatters, useLocale } from '../i18n/index.tsx';
import { formatNumber } from '../i18n/datetime.ts';
import { DOMAIN_STRING_KEY } from '../i18n/domain-words.ts';
import { VERDICT_KEY } from '../i18n/verdict-words.ts';
import { Hint } from '../components/Hint.tsx';
import MappingHubLink from '../components/MappingHubLink.tsx';
import StateChip from '../components/StateChip.tsx';
import { StoppedUnconfirmed } from '../components/StoppedUnconfirmed.tsx';
import PermissionsHandover from '../components/finish/PermissionsHandover.tsx';
import CompletionReportDownload from '../components/CompletionReportDownload.tsx';
import EachDataTypeEnds, { type CheckSaid } from '../components/finish/EachDataTypeEnds.tsx';
import { GuideLink } from '../components/GuideLink.tsx';
import DeliveryMoves from '../components/finish/DeliveryMoves.tsx';
import { WhoWritesEntry } from '../components/WhoWritesEntry.tsx';
import type { StringKey } from '../i18n/index.tsx';
import { serverMessage } from '../services/api.ts';
import { isSelfHost } from '../services/edition.ts';

type PassState = 'running' | 'finished' | 'queued' | { readonly failed: string };

/** Where *Copy everything* is: on the migration's page, or, on the appliance, in its mapping file. */
const WhereCopyEverythingIs: React.FC<{ mappingId: string; onItsPage: boolean }> = ({ mappingId, onItsPage }) => {
  const t = useT();
  return onItsPage ? (
    <Link to={`/mappings/${encodeURIComponent(mappingId)}`} className={PROSE_LINK}>
      {t('finish.recentOnly.link')}
    </Link>
  ) : (
    <Link to="/docs/start#self-hosted" className={PROSE_LINK}>
      {t('finish.recentOnly.link.selfHost')}
    </Link>
  );
};

/** What each lifecycle's line says; a paused one that never ran has a line of its own (`neverStarted`). */
const LIFECYCLE_NOTE_KEY: Record<MappingLifecycle, StringKey> = {
  paused: 'finish.note.paused',
  active: 'finish.note.active',
  cutover: 'finish.note.cutover',
  done: 'finish.note.done',
  continuous: 'finish.note.continuous',
};

/**
 * One line of the checklist. `done` is what the tool can verify itself.
 *
 * Its state is said in words beside the icon (0145 T2): the icons are hidden
 * from a screen reader, which heard the step and nothing about whether it was
 * done.
 */
const Step: React.FC<{
  n: number;
  title: string;
  done?: boolean;
  children: React.ReactNode;
}> = ({ n, title, done, children }) => {
  const t = useT();
  return (
    <li className="flex gap-3 py-3 border-b border-gray-100 last:border-0">
      <span className="flex-shrink-0 mt-0.5">
        {done === true ? (
          <Check className="w-5 h-5 text-emerald-600" />
        ) : done === false ? (
          <AlertTriangle className="w-5 h-5 text-amber-600" />
        ) : (
          <Circle className="w-5 h-5 text-gray-300" />
        )}
        <span className="sr-only">
          {t(done === true ? 'finish.state.done' : done === false ? 'finish.state.attention' : 'finish.state.notYet')}
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-gray-900">
          {n}. {title}
        </p>
        <div className="mt-1 text-sm text-gray-600">{children}</div>
      </div>
    </li>
  );
};

/** A link inside a step's sentence: underlined, so it is not told apart by colour alone. */
const PROSE_LINK = 'text-blue-700 underline underline-offset-2 hover:text-blue-900';

/** What one mapping's checklist needs to know, whichever mode supplied it. */
interface FinishRow {
  readonly id: string;
  readonly lifecycle: MappingLifecycle;
  readonly needingDecision: number;
  /**
   * The data types stopped after copying: switched off in the mapping file
   * (0125 T7), or stopped by their owner (0128 T4). Step 3 names each one:
   * its copies stay as they were, and the final pass leaves it out.
   */
  readonly stopped: ReadonlyArray<Pick<DomainStatusReport, 'domain' | 'itemsSynced' | 'stoppedByOwner'>>;
  /**
   * Each data type's ending as the last step offers it (0128 T5, slice 7b),
   * or undefined when the server sent none: then no ending is offered.
   */
  readonly endings: ReadonlyArray<PathEndingChoice> | undefined;
  /**
   * The migration's window (0170 §5.2), or undefined when the server sent
   * none. Only `recentOnly` is read here: such a migration is not switched
   * over before *Copy everything* (D8).
   */
  readonly window: MigrationWindowView | undefined;
  /**
   * Paused, and nothing of it ever ran, as its stage reads it (`stageOf`).
   * A draft and a migration paused half way share the word `paused`, and this
   * page told both that they were never started, and to remove the migration
   * (2026-12-23). Undefined while its data types are on their way; false where
   * they could not be read, since *not known* is not *never*.
   */
  readonly neverStarted: boolean | undefined;
  /** The day it stopped because nobody confirmed it for a year (terms §8; 0189 T21), or undefined. */
  readonly stoppedUnconfirmed?: string | undefined;
}

const stoppedIn = (domains: readonly DomainStatusReport[] | undefined) =>
  (domains ?? []).filter((d) => d.state === 'stopped');

const nothingRan = (domains: readonly DomainStatusReport[] | undefined): boolean =>
  leastAdvancedStage(
    (domains ?? []).map((d) => stageOf({ phase: 'paused', domainState: d.state, completedOnce: Boolean(d.lastSyncedAt) })),
  ) === 'not_started';

const Finish: React.FC = () => {
  const queryClient = useQueryClient();
  const t = useT();
  const { dateTime } = useFormatters();
  const { locale } = useLocale();
  const { mappingId: routeMappingId } = useParams<{ mappingId: string }>();
  const [deliveryMoved, setDeliveryMoved] = React.useState<Record<string, boolean>>({});
  const [pass, setPass] = React.useState<Record<string, PassState>>({});
  /*
   * AFTER A PRESS THAT WENT THROUGH, WHAT THE PAGE NOW SAYS TAKES FOCUS
   * (workplan 0189 T17, finding F35). The question is gone by then, and focus
   * fell to the top of the page with it, so a screen reader said nothing.
   * A press that finished the migration: its own line, *Finished. Nothing is
   * copied any more…*, with what is left to do right under it. Any other: the
   * data type's line, which `EachDataTypeEnds` draws. Which of the two is
   * decided here, in one place, because the list is drawn in another part of
   * the page once a migration is finished.
   */
  const [landed, setLanded] = React.useState<{
    readonly id: string;
    readonly domain: string;
    /** What the migration was when the press was made. */
    readonly was: FinishRow['lifecycle'];
    readonly count: number;
  } | null>(null);
  const notes = React.useRef(new Map<string, HTMLParagraphElement>());
  const finishedByThePress = (id: string, now: FinishRow['lifecycle']) =>
    landed?.id === id && now === 'done' && landed.was !== 'done';

  // Whole-appliance mode only: `/status` answers for every configured mapping
  // and the managed edition does not serve it. Per-mapping mode never asks.
  const status = useQuery({
    queryKey: ['status'],
    queryFn: fetchStatus,
    refetchOnWindowFocus: true,
    enabled: !routeMappingId,
  });
  // The queue counts, so step 2 is checked rather than asserted. Cheap DB
  // reads, unlike /verify — which is why that one stays behind its own button.
  // With a route param these are scoped to the one mapping (which is also what
  // the managed edition requires); without one the appliance answers for all.
  const failures = useQuery({
    queryKey: ['failures', routeMappingId],
    queryFn: () => fetchFailures(routeMappingId),
  });
  const moves = useQuery({
    queryKey: ['moves', routeMappingId],
    queryFn: () => fetchMoves(routeMappingId),
  });
  const deletions = useQuery({
    queryKey: ['deletions', routeMappingId],
    queryFn: () => fetchDeletions(routeMappingId),
  });
  // Per-mapping mode only: this migration's data types, from whichever payload
  // its edition serves them on, so step 3 can name a stopped one (0125 T7) and
  // the last step can end or keep each (0128 T5, slice 7b). The
  // whole-appliance mode already has them, in `/status`.
  const mappingDomains = useQuery({
    queryKey: ['mapping-domains', routeMappingId],
    queryFn: () => fetchMappingDataTypes(routeMappingId!),
    enabled: Boolean(routeMappingId),
    refetchOnWindowFocus: true,
  });
  // Step 1's claim, finally checked (0038 T3): the report endpoint is a
  // documented safe status read — it starts nothing. Both editions serve it.
  const verifyOutcome = useQuery({
    queryKey: ['verify-report', routeMappingId],
    queryFn: () => fetchVerifyReport(routeMappingId),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const doPass = (mappingId: string) => {
    setPass((p) => ({ ...p, [mappingId]: 'running' }));
    void requestFinalPass(mappingId)
      .then((how) => setPass((p) => ({ ...p, [mappingId]: how })))
      .catch((err: unknown) =>
        // Keep the server's words (0038 T2): on the appliance the request can
        // time out while the single-flight pass keeps running, so "nothing
        // ran" was a claim this catch could not make.
        setPass((p) => ({
          ...p,
          [mappingId]: { failed: serverMessage(err) },
        })),
      )
      .finally(() => {
        void queryClient.invalidateQueries();
      });
  };

  // The rows the checklist renders, whichever mode supplied them.
  const perMapping = Boolean(routeMappingId);
  const loading = perMapping ? failures.isLoading : status.isLoading;
  const loadError = perMapping ? failures.error : status.error;

  let rows: FinishRow[] = [];
  let unknownMapping = false;
  if (perMapping) {
    const env = failures.data?.[routeMappingId!];
    if (failures.data && !env) {
      // Loaded, and the mapping is not in the answer: say so rather than
      // rendering an empty checklist that looks like "nothing to do".
      unknownMapping = true;
    } else if (env) {
      rows = [
        {
          id: routeMappingId!,
          lifecycle: env.migrationStatus,
          needingDecision: env.needsDecision.length,
          stopped: stoppedIn(mappingDomains.data?.domains),
          endings: mappingDomains.data?.endings,
          window: mappingDomains.data?.window,
          neverStarted: mappingDomains.isPending ? undefined : nothingRan(mappingDomains.data?.domains),
          stoppedUnconfirmed: mappingDomains.data?.stoppedUnconfirmed,
        },
      ];
    }
  } else {
    rows = (status.data?.mappings ?? []).map((m) => ({
      id: m.mappingId,
      lifecycle: m.migrationStatus,
      needingDecision: m.domains.reduce((n, d) => n + d.itemsNeedingDecision, 0),
      stopped: stoppedIn(m.domains),
      endings: m.endings,
      window: m.window,
      neverStarted: nothingRan(m.domains),
    }));
  }

  // Where the checklist's links live: inside the mapping when we are inside a
  // mapping, at the appliance's top level otherwise.
  const linkBase = perMapping ? `/mappings/${routeMappingId}` : '';

  // Once for each press that landed, on the page as it is drawn then (F35).
  const landedOn = landed ? rows.find((row) => row.id === landed.id)?.lifecycle : undefined;
  React.useLayoutEffect(() => {
    if (landed && landedOn !== undefined && finishedByThePress(landed.id, landedOn)) notes.current.get(landed.id)?.focus();
    // `landedOn` is read as it was drawn for this press; a later change of it is nobody's press.
  }, [landed]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        {t('common.loading')}
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex items-start gap-2 p-4 rounded-lg bg-red-50 text-red-800 text-sm">
        <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-medium">
            {perMapping ? t('finish.readError.one') : t('finish.readError.many')}
          </p>
          <p className="mt-1">
            {serverMessage(loadError)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900">{t('finish.title')}</h2>
      <p className="mt-1 mb-4 text-sm text-gray-600">{t('finish.intro')}</p>

      {/* WHAT SWITCHING OVER MEANS, before the first step and once on the page
          (workplan 0189 T1, F19). The card says *Ready to switch* for weeks,
          and this is the page where it happens: only where something here can
          still switch. */}
      {rows.some((m) => m.lifecycle === 'active' || m.lifecycle === 'cutover') && (
        <div data-finish-switch className="mb-4 p-3 bg-blue-50 border border-blue-100 rounded-lg text-sm text-gray-800">
          <p className="font-medium text-gray-900">{t('finish.switch.title')}</p>
          <p className="mt-1">{t('finish.switch.body')}</p>
        </div>
      )}

      {unknownMapping && (
        <p className="text-sm text-amber-800">
          {t('finish.unknown.pre')} {routeMappingId} {t('finish.unknown.post')}
        </p>
      )}
      {!perMapping && rows.length === 0 && (
        <div className="text-sm text-gray-500 space-y-2">
          <p>{t('confirm.noMappings')}</p>
          <p>{t('confirm.noMappings.how')}</p>
        </div>
      )}

      {rows.map((m) => {
        const id = m.id;
        // What `EachDataTypeEnds` is told of a press, wherever on the page it is drawn.
        const afterAPress = {
          onLanded: (domain: string) =>
            setLanded((last) => ({ id, domain, was: m.lifecycle, count: (last?.count ?? 0) + 1 })),
          focusDomain: landed?.id === id && !finishedByThePress(id, m.lifecycle) ? landed.domain : undefined,
          focusCount: landed?.count,
        };
        const finishable = m.lifecycle === 'active' || m.lifecycle === 'cutover';
        // Step 4 is asked for mail only, while mail is before its cutover:
        // either of its presses is its cutover (D3, D8).
        // Only the last 90 days (0170 D8): no switch-over before Copy
        // everything, so neither step 4 nor the endings are offered.
        const recentOnly = m.window?.recentOnly === true;
        const copyEverythingOnItsPage = perMapping && !isSelfHost();
        const mailWaits =
          !recentOnly && (m.endings?.some((e) => e.domain === 'email' && e.phase === 'active') ?? false);
        const needingDecision = m.needingDecision;
        const openMoves = moves.data?.[id]?.open.length ?? 0;
        const openDeletions = deletions.data?.[id]?.confirmed.length ?? 0;
        const queuesClear = needingDecision === 0 && openMoves === 0 && openDeletions === 0;
        // What a migration without mail is told about the permissions: it has
        // no delivery to move. Unread endings keep the delivery words.
        const carriesMail = m.endings ? m.endings.some((e) => e.domain === 'email') : true;
        // Failed reads surface as failures, never as eternal "Reading…"
        // (0038 T3) — a failed read shown as loading, at the moment the
        // operator decides the queues are clear, is the masking hard rule 9
        // forbids. The finish button stays usable: the server re-checks.
        const queueReadErrors = [failures.error, moves.error, deletions.error].filter(
          (e): e is Error => e != null,
        );
        const queuesKnown =
          failures.data !== undefined && moves.data !== undefined && deletions.data !== undefined;
        const passState = pass[id];
        // What the check said, for the question of the last step (F20). Not
        // read is not failed, and a test migration is never finished anyway.
        const checked = verifyOutcome.data;
        const checkReport = checked?.state === 'done' ? checked.report[id] : undefined;
        const check: CheckSaid | undefined =
          verifyOutcome.error != null || checked === undefined
            ? undefined
            : checked.state === 'running'
              ? 'running'
              : checkReport === undefined
                ? 'noRun'
                : checkReport.testMarker !== undefined
                  ? undefined
                  : checkReport.canProceedToCutover
                    ? 'passed'
                    : checkReport.overallStatus === 'FAIL'
                      ? 'failed'
                      : 'notEnough';

        return (
          <section key={id} className="mb-6 p-4 bg-white border border-gray-200 rounded-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-gray-900"><MappingHubLink mappingId={id} /></h3>
              {/* The state in words, as every other screen says it (0153 T1 (d)). */}
              <StateChip entity="lifecycle" state={m.lifecycle} />
            </div>
            {(m.lifecycle !== 'paused' || m.neverStarted !== undefined) && (
              <p
                ref={(el) => {
                  if (el) notes.current.set(id, el);
                  else notes.current.delete(id);
                }}
                tabIndex={-1}
                className="mt-1 rounded text-sm text-gray-600 outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {t(m.lifecycle === 'paused' && m.neverStarted ? 'finish.note.neverStarted' : LIFECYCLE_NOTE_KEY[m.lifecycle])}
              </p>
            )}
            <StoppedUnconfirmed
              className="mt-2 text-sm text-gray-700"
              mappingId={id}
              stoppedFrom={m.stoppedUnconfirmed}
              afterTheSwitch={m.lifecycle === 'done'}
              onTheFinishPage
            />

            {/* The take-away documents survive the finish (0038 T2): the
                handover names the post-cutover Monday morning as its purpose,
                and until now it VANISHED the moment the migration reached
                'done' — including on a reload right after success. */}
            {m.lifecycle === 'done' && (
              <div className="mt-3">
                {/* WHAT IS LEFT TO DO, AND THE OLD ACCOUNT (F21). The moment
                    of greatest doubt: the page said one grey word here. The
                    report that says how access is taken back is in the list
                    below. */}
                <div data-finish-done className="mb-3 text-sm text-gray-700 space-y-1">
                  {carriesMail && (
                    <>
                      <p>{t('finish.done.mail')}</p>
                      <GuideLink handle="new-address#tell-them" className="block text-blue-700 underline underline-offset-2 hover:text-blue-900" />
                    </>
                  )}
                  <p>{t('finish.done.oldAccount')}</p>
                </div>
                <PermissionsHandover
                  mappingId={id}
                  sourceKind={failures.data?.[id]?.sourceKind}
                  carriesMail={carriesMail}
                />
                <div className="mt-3 text-sm">
                  <p className="font-medium text-gray-900">{t('finish.aftermath.title')}</p>
                  <ul className="mt-1 list-disc pl-5 text-gray-600">
                    <li>
                      {/* The report itself first (2026-12-30), in the reader's
                          language: the mail that says a migration is finished
                          sends them to this page for it, and it names what was
                          not copied. Only its file was here, in English. */}
                      <Link to={`/mappings/${encodeURIComponent(id)}/report`} className="text-blue-700 hover:underline">
                        {t('migrationReport.open')}
                      </Link>
                    </li>
                    <li>
                      <Link to={`${linkBase}/verify`} className="text-blue-700 hover:underline">
                        {t('finish.aftermath.verify')}
                      </Link>
                    </li>
                    <li>
                      <Link
                        to={`/mappings/${encodeURIComponent(id)}`}
                        className="text-blue-700 hover:underline"
                      >
                        {t('finish.aftermath.runs')}
                      </Link>
                    </li>
                    <li>
                      {/* The closing document (workplan 0047), where closing
                          happens: generated NOW, with the verdict the queues
                          allow — which after a finish is the whole point. */}
                      <CompletionReportDownload mappingId={id} />
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {/* PAST ITS CUTOVER, EACH DATA TYPE (0128 T5, slice 7b): where the
                lane's Keep and its End stood for the whole migration, each data
                type ended can be kept copying again, and each kept can be
                ended. The migration is done once every one has ended. */}
            {(m.lifecycle === 'done' || m.lifecycle === 'continuous') && m.endings && m.endings.length > 0 && (
              <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded">
                <p className="text-sm font-medium text-gray-900">{t('finish.each.title')}</p>
                {/* Only the last 90 days (0170, D8): why the list has no press. */}
                {recentOnly && (
                  <div data-finish-recent-only className="mt-1 text-sm text-gray-700">
                    <p>{t(m.lifecycle === 'done' ? 'finish.recentOnly.done' : 'finish.recentOnly.lane')}</p>
                    {m.lifecycle !== 'done' && (
                      <p className="mt-1">
                        <WhereCopyEverythingIs mappingId={id} onItsPage={copyEverythingOnItsPage} />
                      </p>
                    )}
                  </div>
                )}
                <EachDataTypeEnds mappingId={id} endings={m.endings} deliveryMoved {...afterAPress} />
              </div>
            )}

            {!finishable ? null : (
              <>
              {/*
                A PANEL, not a numbered step (workplan 0029 T4). The numbered
                steps are things this tool can check or make you attest to;
                this is a document you take away and work through on systems
                it never touches. Numbering it would put it in a list of
                things somebody could reasonably expect to be ticked off.

                Above the steps because of WHEN it is needed: the list is
                read from the old account, before the switch, and worked
                right after it (ADR-0032).
              */}
              <PermissionsHandover
                mappingId={id}
                sourceKind={failures.data?.[id]?.sourceKind}
                carriesMail={carriesMail}
              />
              <ol className="mt-4">
                <Step
                  n={1}
                  title={t('finish.step1.title')}
                  done={
                    verifyOutcome.data?.state === 'done'
                      ? (verifyOutcome.data.report[id]?.canProceedToCutover ?? undefined) === true
                        ? true
                        : verifyOutcome.data.report[id]
                          ? false
                          : undefined
                      : undefined
                  }
                >
                  {t('finish.step1.pre')}{' '}
                  <Link to={`${linkBase}/verify`} className={PROSE_LINK}>
                    {t('finish.step1.link')}
                  </Link>
                  {t('finish.step1.post')}
                  {/* The verify OUTCOME, read instead of trusted (0038 T3):
                      the header claims "checked, not taken on trust", and
                      until now this circle stayed gray over a FAIL report. */}
                  {verifyOutcome.error != null ? (
                    <p className="mt-1 text-amber-800">
                      {t('finish.step1.readFailed')}{' '}
                      {serverMessage(verifyOutcome.error)}
                    </p>
                  ) : verifyOutcome.data?.state === 'done' && verifyOutcome.data.report[id] ? (
                    verifyOutcome.data.report[id]!.testMarker !== undefined ? (
                      // A test migration is never finished (workplan 0162
                      // T3), however the check went: its report carries the
                      // marker, and the step says why in the reader's
                      // language. Its End and Keep are refused the same way.
                      <p className="mt-1 text-amber-800">
                        {A_TEST_IS_NOT_FINISHED[locale]}
                        {verifyOutcome.data.finishedAt && (
                          <span className="text-gray-500">
                            {' '}
                            ({t('verify.checkedAt')} {dateTime(verifyOutcome.data.finishedAt)})
                          </span>
                        )}
                      </p>
                    ) : verifyOutcome.data.report[id]!.canProceedToCutover ? (
                      <p className="mt-1 text-emerald-700">
                        {t('finish.step1.passed')}
                        {/* WHAT THE CHECK PASSED ON. This is the screen before
                            the irreversible press, and "The check passed" in
                            green over a run that could not compare a single
                            item is the reading `contentEvidence` exists to
                            prevent — the verdict is unchanged, and the basis
                            for it is said out loud. */}
                        {verifyOutcome.data.report[id]!.contentEvidence === 'none' && (
                          <span className="text-amber-800"> {t('verify.countsOnly')}</span>
                        )}
                        {verifyOutcome.data.finishedAt && (
                          <span className="text-gray-500">
                            {' '}
                            ({t('verify.checkedAt')} {dateTime(verifyOutcome.data.finishedAt)})
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="mt-1 text-amber-800">
                        {/* The verdict in Verify's word (the owner, 2026-10-18);
                            the server's token stays in the title, to quote.
                            A FAIL is said once, as a sentence: "did not pass:
                            Did not pass" said it twice. Any other verdict that
                            holds finishing back (a WARN under the score
                            finishing needs, a type not checked) follows a lead
                            that does not contradict it, where "did not pass:
                            Passed, with warnings" did. */}
                        {verifyOutcome.data.report[id]!.overallStatus === 'FAIL' ? (
                          <span title={verifyOutcome.data.report[id]!.overallStatus}>
                            {t('finish.step1.failed')}
                          </span>
                        ) : (
                          <>
                            {t('finish.step1.notPassed')}{' '}
                            <span title={verifyOutcome.data.report[id]!.overallStatus}>
                              {t(VERDICT_KEY[verifyOutcome.data.report[id]!.overallStatus])}
                            </span>
                          </>
                        )}
                        {verifyOutcome.data.finishedAt && (
                          <span className="text-gray-500">
                            {' '}
                            ({t('verify.checkedAt')} {dateTime(verifyOutcome.data.finishedAt)})
                          </span>
                        )}
                      </p>
                    )
                  ) : verifyOutcome.data?.state === 'running' ? (
                    <p className="mt-1 text-gray-600">{t('finish.step1.running')}</p>
                  ) : verifyOutcome.data ? (
                    <p className="mt-1 text-gray-600">{t('finish.step1.noRun')}</p>
                  ) : null}
                </Step>

                {/* Only items that could not be copied hold up finishing (the
                    ending door refuses over them alone), so only they make
                    this step need attention; open deletions and moves leave
                    it not yet. */}
                <Step
                  n={2}
                  title={t('finish.step2.title')}
                  done={
                    queueReadErrors.length > 0
                      ? false
                      : !queuesKnown
                        ? undefined
                        : needingDecision > 0
                          ? false
                          : openDeletions + openMoves > 0
                            ? undefined
                            : true
                  }
                >
                  {queueReadErrors.length > 0 ? (
                    <span className="text-amber-800">
                      {queueReadErrors.map((e, i) => (
                        <span key={i} className="block">
                          {t('finish.step2.readFailed')} {serverMessage(e)} {t('finish.step2.notSameAsClear')}
                        </span>
                      ))}
                    </span>
                  ) : !queuesKnown ? (
                    t('finish.step2.reading')
                  ) : queuesClear ? (
                    t('finish.step2.clear')
                  ) : (
                    <span>
                      {needingDecision > 0 && (
                        <>
                          <Link to={`${linkBase}/failures`} className={PROSE_LINK}>
                            {needingDecision}{' '}
                            {t(needingDecision === 1 ? 'finish.step2.failures.one' : 'finish.step2.failures.many')}
                          </Link>
                          {(openDeletions > 0 || openMoves > 0) && ', '}
                        </>
                      )}
                      {openDeletions > 0 && (
                        <>
                          <Link to={`${linkBase}/deletions`} className={PROSE_LINK}>
                            {openDeletions} {t('finish.step2.deletions')}
                          </Link>
                          {openMoves > 0 && ', '}
                        </>
                      )}
                      {openMoves > 0 && (
                        <Link to={`${linkBase}/moves`} className={PROSE_LINK}>
                          {openMoves} {t('finish.step2.moves')}
                        </Link>
                      )}
                      {/* What really holds up finishing, said only where it
                          applies: failures do, deletions and moves do not. */}
                      .
                      {needingDecision > 0 && <> {t('finish.step2.blocks')}</>}
                      {openDeletions + openMoves > 0 && <> {t('finish.step2.doNotBlock')}</>}
                    </span>
                  )}
                </Step>

                <Step
                  n={3}
                  title={t('finish.step3.title')}
                  done={passState === 'finished' || passState === 'queued' ? true : undefined}
                >
                  {t('finish.step3.body')}
                  {/* The step's one action, on its own line and the size of
                      step 5's buttons, not a chip at the end of a sentence. */}
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => doPass(id)}
                      disabled={passState === 'running'}
                      className="inline-flex items-center gap-1 px-3 py-1 text-sm rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      {passState === 'running' && <Loader2 className="w-4 h-4 animate-spin" />}
                      {passState === 'finished' || passState === 'queued'
                        ? t('finish.step3.runAgain')
                        : t('finish.step3.run')}
                    </button>
                  </div>
                  {/* Each edition's own temporal shape, said rather than blurred:
                      the appliance answered when the pass FINISHED; managed
                      queued a job that lands in the run history. */}
                  {passState === 'finished' && (
                    <p className="mt-1 text-emerald-700">{t('finish.step3.finished')}</p>
                  )}
                  {passState === 'queued' && (
                    <p className="mt-1 text-gray-600">{t('finish.step3.queued')}</p>
                  )}
                  {/* THE DATA TYPES THIS PASS LEAVES OUT (0125 T7). The step
                      promises the new system reflects the old one as of now,
                      and a stopped data type is the exception: its copies
                      stay as they were when it was switched off. Named here,
                      so nobody finishes believing those copies are current. */}
                  {m.stopped.map((d) => (
                    <Hint
                      key={d.domain}
                      className="mt-1"
                      tone="caution"
                      text={t(
                        d.itemsSynced === 1 ? 'finish.step3.stopped.one' : 'finish.step3.stopped.many',
                        {
                          kind: t(DOMAIN_STRING_KEY[d.domain]),
                          count: formatNumber(d.itemsSynced, locale),
                        },
                      )}
                      // Whose stop it is decides the way back (0128 T4): Resume
                      // on the migration's page, or the mapping file.
                      why={t(d.stoppedByOwner ? 'finish.step3.stoppedByYou.why' : 'finish.step3.stopped.why')}
                    />
                  ))}
                  {perMapping && mappingDomains.error != null && (
                    // Unread is not "none stopped" (rule 9): this is the
                    // screen where believing that costs the most.
                    <p className="mt-1 text-amber-800">
                      {t('finish.step3.stoppedUnread')}{' '}
                      {serverMessage(mappingDomains.error)}
                    </p>
                  )}
                  {typeof passState === 'object' && (
                    <p className="mt-1 text-amber-800">
                      {t('finish.step3.failedFramed')}{' '}
                      <span className="font-mono text-xs">{passState.failed}</span>
                    </p>
                  )}
                </Step>

                {/*
                  The step that makes the difference between finishing and
                  losing mail. It is MX/DNS and client reconfiguration, outside
                  the tool, so it is still asked; the addresses and MX are read
                  for it (0171 T10), and the consequence is spelled out instead
                  of assumed understood.
                */}
                {mailWaits && (
                <Step n={4} title={t('finish.step4.title')} done={deliveryMoved[id]}>
                  <DeliveryMoves mappingId={id} />
                  {/* Who still writes to the old address (0188 §6): only where
                      the mailbox is the reader's own and the list is on. */}
                  <WhoWritesEntry mappingIds={[id]} as="lines" />
                  <p className="mt-1 text-amber-800">
                    <b>{t('finish.step4.warn.pre')}</b>
                    {t('finish.step4.warn.post')}
                  </p>
                  <label className="mt-2 flex items-center gap-2 text-gray-800">
                    <input
                      type="checkbox"
                      checked={deliveryMoved[id] ?? false}
                      onChange={(e) =>
                        setDeliveryMoved((d) => ({ ...d, [id]: e.target.checked }))
                      }
                    />
                    {t('finish.step4.checkbox')}
                  </label>
                </Step>
                )}

                {recentOnly ? (
                  // Where the switch-over would be, what comes first: Copy
                  // everything, chosen on the migration's page (managed) or in
                  // the mapping file (the appliance, as its guide says).
                  <Step n={4} title={t('finish.recentOnly.title')}>
                    <div data-finish-recent-only>
                      <p>{t('finish.recentOnly.body')}</p>
                      <p className="mt-1">
                        <WhereCopyEverythingIs mappingId={id} onItsPage={copyEverythingOnItsPage} />
                      </p>
                    </div>
                  </Step>
                ) : (
                <Step n={mailWaits ? 5 : 4} title={t('finish.step5.title')}>
                  <p className="mb-2">
                    <b>{t('finish.step5.nothingChanges.pre')}</b>
                    {t('finish.step5.nothingChanges.post')}
                  </p>
                  <EachDataTypeEnds
                    mappingId={id}
                    endings={m.endings}
                    deliveryMoved={deliveryMoved[id] ?? false}
                    check={check}
                    {...afterAPress}
                  />
                </Step>
                )}
              </ol>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default Finish;
