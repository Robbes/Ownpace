// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * MIGRATIONS: ONE CARD PER PERSON (workplan 0153 T3; ADR-0050, amended by the
 * owner on 2026-09-28).
 *
 * The page lists people, not rows. A card is a person's name, where their data
 * comes from and goes to, one line per data type with its stage in words (0154
 * T1), and a count of what needs them. A person's stage is the least advanced
 * of their migrations' (the owner, 2026-09-28: *"One stage per person"*); the
 * lifecycle words stay the operator's, on the migration's own page.
 *
 * A PERSON CHANGES NOTHING ABOUT A MIGRATION, so every migration keeps its own
 * controls here, as the table had them: *Sync now* or *Pause* while it runs,
 * *Review and start* for a draft, *Details*, and *Delete* in two presses. A
 * finished migration has no Sync now: no data type of it runs, so the press
 * did nothing. Each control says its word beside its icon at every width: a
 * title never shows on a phone, and two identical ▶ did different things.
 * The migration's own page has no Delete and no Sync now, so a list without
 * them would have taken away the only way to either.
 *
 * Migrations that belong to nobody, which is every one made before people
 * existed, are listed under the cards, each with one press to add it to a
 * person, and a person can be added there.
 *
 * THREE READS. The migrations and the people make the page: if either fails,
 * the page says so and shows neither cards nor an empty state (hard rule 9),
 * with a way to read both again and, where reports are taken, to send it to
 * us with the fault's reference.
 * What needs a person only counts: when that read fails, the counts say they
 * could not be taken, never zero.
 *
 * Each data type's line has its own stage and a sentence under it, from the
 * progress read (0154 T1 (b)): *18,234 of ~19,000 · last pass 2 minutes
 * ago*, or *The check passed yesterday*. A person's stage is the least
 * advanced of their lines'. While that read is loading, or where it failed,
 * the lines say what the list carries (`MigrationLines`).
 */
import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Plus, Play, Pause, Trash2, AlertCircle } from 'lucide-react';
import type { Person } from '@openmig/shared';
import { mappingApi, type MappingListItem } from '../services/mapping-service.ts';
import { forgetMappingLifecycle } from '../services/mapping-cache.ts';
import {
  addMigrationToPerson,
  createPerson,
  fetchAttention,
  fetchPeople,
} from '../services/operating-service.ts';
import { freePaceRefusal, referenceIn, serverMessage } from '../services/api.ts';
import { SendItToUs } from '../components/SendItToUs.tsx';
import StateChip from '../components/StateChip.tsx';
import { providerName } from '../components/ProviderTile.tsx';
import { MigrationLines, MigrationTiles, lineChips } from '../components/MigrationLines.tsx';
import { JustStarted } from '../components/JustStarted.tsx';
import { PersonGone } from '../components/DeleteThisPerson.tsx';
import { TestBadge } from '../components/TestMigration.tsx';
import { fetchProgress } from '../services/progress-service.ts';
import { progressRefetchInterval } from '../services/progress-poll.ts';
import { leastAdvancedChip, linesProgressOf } from '../services/stage-line.ts';
import { useT, useFormatters, useLocale, type StringKey } from '../i18n/index.tsx';
import type { Locale } from '../i18n/strings.ts';
import { Hint } from '../components/Hint.tsx';
import PaleBecause from '../components/PaleBecause.tsx';
import { optionalOn, waitingOn, whereItWaits } from '../services/needs-you.ts';


/** The names on one side of a person's migrations, once each, in the order met. */
function providerNames(
  migrations: readonly MappingListItem[],
  side: 'sourceType' | 'targetType',
  locale: Locale,
): string[] {
  const names: string[] = [];
  for (const m of migrations) {
    const kind = m[side];
    // The route's word for a connection it could not find: no name to say.
    if (kind === 'unknown') continue;
    const name = providerName(kind, side === 'sourceType' ? 'source' : 'target', locale);
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * What a press on a migration came to. `asked` and `paused` are what it did,
 * said under the migration (workplan 0189 T17, finding F35): *Sync now* said
 * nothing at all once it went through, and *Pause* only took its buttons away.
 */
type SyncOutcome = { state: 'pending' } | { state: 'failed'; text: string } | { state: 'asked' } | { state: 'paused' };

/**
 * A migration's control: its icon and its word, at least 24 pixels tall (WCAG
 * 2.5.8). Pale while its press is on its way, and still in focus then: a
 * button that is `disabled` loses the keyboard in every browser, so it says
 * `aria-disabled`, and its own press is what ignores a second one (F35).
 */
const ACTION =
  'inline-flex min-h-6 items-center gap-1 text-sm disabled:opacity-50 disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:cursor-not-allowed';

const Mappings: React.FC = () => {
  const t = useT();
  const { locale } = useLocale();
  const { list, dateTime } = useFormatters();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const mappingsQuery = useQuery({ queryKey: ['mappings'], queryFn: mappingApi.list });
  const peopleQuery = useQuery({ queryKey: ['people'], queryFn: fetchPeople });
  const attentionQuery = useQuery({ queryKey: ['attention'], queryFn: fetchAttention });
  // Where each data type is (0154 T1 (b)): each line's own stage and the
  // sentence under it. Only the lines read it, so a failed read leaves them
  // what the list carries, and refreshes at the migration page's own rate.
  const progressQuery = useQuery({
    queryKey: ['progress'],
    queryFn: fetchProgress,
    refetchInterval: (query) => progressRefetchInterval(query.state.data?.mappings.flatMap((m) => m.domains)),
  });

  /**
   * `?status=` — where the dashboard's counts land (workplan 0074). Filters
   * the migrations; a card with none left is not shown. An unknown status
   * filters to nothing rather than showing everything: an empty page under a
   * banner naming the filter is an answer, a full one under a filter that did
   * not apply is a lie.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const statusFilter = searchParams.get('status');

  // Per-migration sync outcome (0033 T3): a refusal renders under the
  // migration with the server's words, never only in the console.
  const [syncOutcomes, setSyncOutcomes] = React.useState<Record<string, SyncOutcome>>({});
  // What a press did is said in a line under its migration (F35). The line is
  // a status line from the migration's own press on, which is before the
  // answer comes: a screen reader says what is put into a line it already
  // knew. And where the press took its own buttons away, the line takes
  // focus, unless the person has gone on to something else by then.
  const [pressed, setPressed] = React.useState<ReadonlySet<string>>(new Set());
  const saidLines = React.useRef(new Map<string, HTMLParagraphElement>());
  const [focusSaid, setFocusSaid] = React.useState<{ readonly id: string; readonly count: number } | null>(null);
  React.useEffect(() => {
    if (!focusSaid) return;
    // Focus is nowhere: it was on a button that went. On anything else, it is
    // a person who has gone on, and nothing is taken from them.
    const active = document.activeElement;
    if (active === null || active === document.body) saidLines.current.get(focusSaid.id)?.focus();
  }, [focusSaid]);
  const pressOn = (mappingId: string) => setPressed((all) => (all.has(mappingId) ? all : new Set(all).add(mappingId)));
  // Delete arming (0037 T5): two presses, and the sentence between them says
  // what goes and what is not touched.
  const [deleteArm, setDeleteArm] = React.useState<{ id: string } | null>(null);
  const [deleteFailed, setDeleteFailed] = React.useState<string | null>(null);
  const [deletePending, setDeletePending] = React.useState(false);

  const refreshLists = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mappings'] }),
      queryClient.invalidateQueries({ queryKey: ['people'] }),
    ]);
  };

  const handleDelete = async (mappingId: string) => {
    setDeletePending(true);
    setDeleteFailed(null);
    try {
      await mappingApi.delete(mappingId);
      setDeleteArm(null);
      await refreshLists();
    } catch (error) {
      setDeleteFailed(serverMessage(error));
    } finally {
      setDeletePending(false);
    }
  };

  /**
   * Pause (0121). Refreshes this list AND the migration's own cached page
   * (2026-09-17): the list alone left `['mapping', id]` saying `active`, with
   * a Pause button offered on a paused migration.
   */
  const handlePause = async (mappingId: string) => {
    if (syncOutcomes[mappingId]?.state === 'pending') return;
    pressOn(mappingId);
    setSyncOutcomes((o) => ({ ...o, [mappingId]: { state: 'pending' } }));
    try {
      await mappingApi.pause(mappingId);
      // The lists are read first: the line then stands under a migration that
      // is drawn as paused, and takes focus where its two buttons went.
      await forgetMappingLifecycle(queryClient, mappingId);
      setSyncOutcomes((o) => ({ ...o, [mappingId]: { state: 'paused' } }));
      setFocusSaid((last) => ({ id: mappingId, count: (last?.count ?? 0) + 1 }));
    } catch (error) {
      setSyncOutcomes((o) => ({ ...o, [mappingId]: { state: 'failed', text: serverMessage(error) } }));
    }
  };

  const handleSync = async (mappingId: string, type: 'full' | 'delta') => {
    if (syncOutcomes[mappingId]?.state === 'pending') return;
    pressOn(mappingId);
    setSyncOutcomes((o) => ({ ...o, [mappingId]: { state: 'pending' } }));
    try {
      await mappingApi.triggerSync(mappingId, type);
      // Its button stays, with the keyboard on it: only the line changes.
      setSyncOutcomes((o) => ({ ...o, [mappingId]: { state: 'asked' } }));
      await refreshLists();
    } catch (error) {
      // Free's pace (0157 T2) in the reader's words and clock; any other
      // refusal in the server's.
      const pace = freePaceRefusal(error);
      const text = pace ? t('mappings.sync.freePace', { time: dateTime(pace.nextPassAt) }) : serverMessage(error);
      setSyncOutcomes((o) => ({ ...o, [mappingId]: { state: 'failed', text } }));
    }
  };

  if (mappingsQuery.isLoading || peopleQuery.isLoading) {
    // Heard as well as seen: a spinner alone says nothing to a screen reader.
    // Under the page's title (the UX sweep's follow-ups): the frame's bar is a
    // line of text here (`Layout`'s OWN_H1_PREFIXES), so without it the page
    // had no heading while it loaded.
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-gray-900">{t('mappings.title')}</h1>
        <div role="status" className="flex items-center justify-center h-64">
          <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <span className="sr-only">{t('common.loading')}</span>
        </div>
      </div>
    );
  }

  const failures = [
    ...(mappingsQuery.error != null ? [{ lead: t('mappings.loadFailed'), error: mappingsQuery.error }] : []),
    ...(peopleQuery.error != null ? [{ lead: t('people.loadFailed'), error: peopleQuery.error }] : []),
  ];

  const allMappings = mappingsQuery.data ?? [];
  const byId = new Map(allMappings.map((m) => [m.id, m]));
  const shown = (m: MappingListItem) => !statusFilter || m.status === statusFilter;
  const people = peopleQuery.data?.people ?? [];
  const attentionRead = attentionQuery.isSuccess;
  const attentionById = new Map((attentionQuery.data?.mappings ?? []).map((a) => [a.mappingId, a]));
  const linesOf = (m: MappingListItem) => linesProgressOf(progressQuery.data, m.id, attentionById.get(m.id), attentionRead);

  // Each person's migrations, as the list has them; one the list does not
  // have is not shown (the list is what exists).
  const cards = people.map((person) => ({
    person,
    migrations: person.migrations.map((pm) => byId.get(pm.id)).filter((m): m is MappingListItem => Boolean(m)),
  }));
  const grouped = new Set(cards.flatMap((c) => c.migrations.map((m) => m.id)));
  const withNobody = allMappings.filter((m) => !grouped.has(m.id));

  const needsOf = (migrations: readonly MappingListItem[]): number | undefined => {
    let total = 0;
    for (const m of migrations) {
      const n = waitingOn(attentionById.get(m.id), attentionRead);
      if (n === undefined) return undefined;
      total += n;
    }
    return total;
  };
  // What may be done and need not be: the deletions and moves that wait
  // (workplan 0189 T18, small finding d). Said beside the count, quieter.
  const optionalOf = (migrations: readonly MappingListItem[]): number | undefined => {
    let total = 0;
    for (const m of migrations) {
      const n = optionalOn(attentionById.get(m.id), attentionRead);
      if (n === undefined) return undefined;
      total += n;
    }
    return total;
  };

  const namedPeople = people.filter((p) => !p.implicit);
  const canAddPeople = !people.some((p) => p.implicit);
  const nothingAtAll = allMappings.length === 0 && people.length === 0;
  const needYou = cards.filter((c) => (needsOf(c.migrations) ?? 0) > 0).length;

  const migrationBlock = (m: MappingListItem, extra?: React.ReactNode) => {
    const outcome = syncOutcomes[m.id];
    return (
      <div key={m.id} className="py-3 border-t border-gray-100 first:border-t-0">
        {/* The whole migration opens it, as the table's row did (owner
            feedback 2026-08-11: a list where only a small icon navigates is
            a hunt). The name is also a real link, for a keyboard and a
            middle click, and the actions stop the click, so a button never
            doubles as the way in. */}
        <div
          data-migration={m.id}
          className="-mx-2 px-2 rounded-lg hover:bg-gray-50 cursor-pointer"
          onClick={() => navigate(`/mappings/${m.id}`)}
        >
          {/* The actions wrap onto their own line on a phone, rather than
              running off the edge (0073: a control that cannot be reached does
              not exist). */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              to={`/mappings/${m.id}`}
              onClick={(e) => e.stopPropagation()}
              className="text-sm font-medium text-gray-900 hover:underline"
            >
              {m.name}
              {/* A test migration (workplan 0162 T1), inside its name's link,
                  which keeps the name's row as it is; its page says why. */}
              <TestBadge marker={m.testMarker} />
            </Link>
            <MigrationTiles migration={m} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2" onClick={(e) => e.stopPropagation()}>
              {m.status === 'active' ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleSync(m.id, 'delta')}
                    aria-disabled={outcome?.state === 'pending' || undefined}
                    className={`${ACTION} text-blue-700 hover:text-blue-900`}
                    title={t('mappings.action.triggerSync')}
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>{t('mappings.action.triggerSync')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePause(m.id)}
                    aria-disabled={outcome?.state === 'pending' || undefined}
                    className={`${ACTION} text-amber-700 hover:text-amber-900`}
                    title={t('mappings.action.pause')}
                  >
                    <Pause className="w-4 h-4" aria-hidden="true" />
                    <span>{t('mappings.action.pause')}</span>
                  </button>
                </>
              ) : m.status === 'paused' ? (
                // A paused migration's green light lives on the confirm screen
                // (0037 T2); a Play here would post a sync the server refuses.
                <Link to={`/mappings/${m.id}/confirm`} className={`${ACTION} font-medium text-green-700 hover:text-green-900`}>
                  {t('mappings.action.reviewAndStart')}
                </Link>
              ) : m.status === 'done' ? null /* Finished: no data type runs, so a pass would do nothing. */ : (
                <button
                  type="button"
                  onClick={() => void handleSync(m.id, 'full')}
                  aria-disabled={outcome?.state === 'pending' || undefined}
                  className={`${ACTION} text-blue-700 hover:text-blue-900`}
                  title={t('mappings.action.startSync')}
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  <span>{t('mappings.action.startSync')}</span>
                </button>
              )}
              {/* The migration's own page, in the person page's words. */}
              <Link to={`/mappings/${m.id}`} className={`${ACTION} text-blue-700 hover:text-blue-900`}>
                {t('person.details')} →
              </Link>
              <button
                type="button"
                onClick={() => {
                  setDeleteFailed(null);
                  setDeleteArm((arm) => (arm?.id === m.id ? null : { id: m.id }));
                }}
                className={`${ACTION} text-red-700 hover:text-red-900`}
                title={t('mappings.action.delete')}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{t('mappings.action.delete')}</span>
              </button>
            </div>
          </div>
          <MigrationLines migration={m} progress={linesOf(m)} />
        </div>
        {extra}
        {deleteArm?.id === m.id && (
          <div className="mt-2 px-3 py-3 rounded-lg bg-red-50 text-sm text-red-900">
            <Hint className="" tone="body" label="more" text={t('mappings.delete.explain')} why={t('mappings.delete.more')} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                onClick={() => void handleDelete(m.id)}
                disabled={deletePending}
                className="px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t('mappings.delete.confirm')}
              </button>
              <button
                onClick={() => {
                  setDeleteArm(null);
                  setDeleteFailed(null);
                }}
                className="px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                {t('mappings.delete.cancel')}
              </button>
            </div>
            {deleteFailed !== null && (
              <p className="mt-2">
                <span className="font-medium">{t('mappings.delete.failed')}</span> {deleteFailed}
              </p>
            )}
          </div>
        )}
        {/* What a press did (F35). There once the migration was pressed, empty
            until the answer comes, so that what is put in it is said. */}
        {pressed.has(m.id) && (
          <p
            ref={(el) => {
              if (el) saidLines.current.set(m.id, el);
              else saidLines.current.delete(m.id);
            }}
            role="status"
            tabIndex={-1}
            className="mt-1 rounded text-sm text-gray-700 outline-none empty:mt-0 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            {outcome?.state === 'asked'
              ? t('mappings.sync.asked')
              : outcome?.state === 'paused'
                ? `${t('state.lifecycle.paused')}. ${t('people.line.paused')}`
                : null}
          </p>
        )}
        {outcome?.state === 'failed' && (
          <p role="alert" className="mt-2 px-3 py-2 rounded-lg bg-red-50 text-sm text-red-800">
            <span className="font-medium">{t('mappings.syncFailed')}</span> {outcome.text}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('mappings.title')}</h1>
          {failures.length === 0 && people.length > 0 && (
            <p className="text-gray-600 mt-1">
              {people.length === 1 ? t('people.count.one') : t('people.count.many', { n: people.length })}
              {attentionRead && needYou > 0 && (
                <>
                  {' · '}
                  {needYou === 1 ? t('people.needYou.one') : t('people.needYou.many', { n: needYou })}
                </>
              )}
            </p>
          )}
        </div>
        {/* Start a migration is the flow (0153 T4), and the one way in since
            the four-step wizard retired (D5). */}
        <Link
          to="/start"
          className="flex min-h-[44px] items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5 mr-2" />
          {t('mappings.new')}
        </Link>
      </div>

      {/* A start that landed here says so, once (workplan 0189 T3). */}
      <JustStarted />
      {/* A person deleted on their own page lands here, and it is said once (workplan 0189 T18, F31). */}
      <PersonGone />

      {statusFilter && failures.length === 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm bg-blue-50 border border-blue-200 rounded-lg px-4 py-2">
          <span className="text-blue-900">
            {t('mappings.filtered.lead')} {t(`state.lifecycle.${statusFilter}` as StringKey)}
          </span>
          <button type="button" onClick={() => setSearchParams({})} className="text-blue-700 underline hover:no-underline">
            {t('mappings.filtered.clear')}
          </button>
        </div>
      )}

      {failures.length > 0 ? (
        <div className="flex items-start gap-2 p-4 rounded-lg bg-red-50 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <div>
            {failures.map((f) => (
              <React.Fragment key={f.lead}>
                <p className="font-medium">{f.lead}</p>
                <p className="mt-1">{serverMessage(f.error)}</p>
              </React.Fragment>
            ))}
            {/* Not a dead end: read both again, or send it to us with the
                fault's reference (shown only where reports are taken). */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => {
                  void mappingsQuery.refetch();
                  void peopleQuery.refetch();
                }}
                disabled={mappingsQuery.isFetching || peopleQuery.isFetching}
                className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 disabled:opacity-50"
              >
                {t('common.tryAgain')}
              </button>
              <SendItToUs
                category="unknown"
                reference={failures.map((f) => referenceIn(f.error)).find((r) => r !== undefined)}
              />
            </div>
          </div>
        </div>
      ) : nothingAtAll ? (
        <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
          <ArrowRightLeft className="w-16 h-16 text-gray-400 mx-auto mb-4" aria-hidden="true" />
          {/* An h2: it sits straight under the page's h1. */}
          <h2 className="text-lg font-medium text-gray-900 mb-2">{t('mappings.empty.title')}</h2>
          <p className="text-gray-500 mb-6">{t('mappings.empty.hint')}</p>
          <Link
            to="/start"
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5 mr-2" />
            {t('mappings.empty.cta')}
          </Link>
        </div>
      ) : (
        <>
          {cards.map(({ person, migrations }) => {
            const visible = migrations.filter(shown);
            if (statusFilter && visible.length === 0) return null;
            // One chip a person: the least advanced, or *Needs you* where all
            // that holds them back is a sign-in that ended (workplan 0189 T2).
            const stage = leastAdvancedChip(migrations.flatMap((m) => lineChips(m, linesOf(m))));
            const needs = needsOf(migrations);
            const optional = optionalOf(migrations);
            const from = providerNames(migrations, 'sourceType', locale);
            const to = providerNames(migrations, 'targetType', locale);
            const headingId = `person-${person.id}`;
            return (
              <section key={person.id} aria-labelledby={headingId} className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 id={headingId} className="text-lg font-semibold text-gray-900">
                      {person.implicit ? (
                        t('people.implicit')
                      ) : (
                        // The person's own page (0153 T5): what waits on them,
                        // and their steps before they switch.
                        <Link to={`/people/${encodeURIComponent(person.id)}`} className="hover:underline">
                          {person.displayName}
                        </Link>
                      )}
                    </h2>
                    {stage && <StateChip entity="stage" state={stage} />}
                  </div>
                  {needs === undefined ? (
                    attentionQuery.isLoading ? null : <span className="text-sm text-gray-600">{t('people.needsUnknown')}</span>
                  ) : needs > 0 || (optional ?? 0) > 0 ? (
                    <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                      {needs > 0 && (
                        <Link
                          to={
                            person.implicit
                              ? '/decisions'
                              : `/people/${encodeURIComponent(person.id)}${whereItWaits(migrations.map((m) => attentionById.get(m.id)))}`
                          }
                          className="text-sm font-medium text-blue-700 hover:underline"
                        >
                          {t('people.needsYou', { n: needs })} →
                        </Link>
                      )}
                      {/* BESIDE IT, QUIETER (workplan 0189 T18, small finding d):
                          the deletions and moves that wait block nothing, and
                          are no part of the count. To the steps, where the two
                          rows say the same words. */}
                      {(optional ?? 0) > 0 && (
                        <Link
                          to={person.implicit ? '/decisions' : `/people/${encodeURIComponent(person.id)}#before-you-switch`}
                          className="text-sm text-gray-700 underline decoration-gray-400 underline-offset-2 hover:text-gray-900"
                        >
                          {t('people.optional', { n: optional! })}
                        </Link>
                      )}
                    </span>
                  ) : null}
                </div>
                {from.length > 0 && to.length > 0 && (
                  <p className="mt-1 text-sm text-gray-600">{t('people.fromTo', { from: list(from), to: list(to) })}</p>
                )}
                <div className="mt-3">
                  {visible.length === 0 ? (
                    <p className="text-sm text-gray-500">{t('people.noneYet')}</p>
                  ) : (
                    visible.map((m) => migrationBlock(m))
                  )}
                </div>
                {!person.implicit && (
                  <Link
                    to={`/start?person=${encodeURIComponent(person.id)}`}
                    className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline"
                  >
                    <Plus className="w-4 h-4" />
                    {t('people.addMigration')}
                  </Link>
                )}
              </section>
            );
          })}

          {withNobody.filter(shown).length > 0 && (
            <section aria-labelledby="people-unassigned" className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
              <h2 id="people-unassigned" className="text-lg font-semibold text-gray-900">
                {t('people.unassigned.title')}
              </h2>
              {namedPeople.length > 0 && <p className="mt-1 text-sm text-gray-600">{t('people.unassigned.hint')}</p>}
              <div className="mt-3">
                {withNobody
                  .filter(shown)
                  .map((m) =>
                    migrationBlock(
                      m,
                      namedPeople.length > 0 ? <AddToPerson mappingId={m.id} people={namedPeople} /> : undefined,
                    ),
                  )}
              </div>
            </section>
          )}

          {canAddPeople && !statusFilter && <NewPerson />}
        </>
      )}
    </div>
  );
};

/**
 * One press to add a migration that belongs to nobody to a person (ADR-0050
 * rule 2): to the signed-in member's own person, chosen already where one is
 * theirs (`you`; ADR-0050, amended 2026-11-19). Otherwise nobody is chosen,
 * and the press waits for a choice. Until then it chose the first person in
 * the list, so one press gave a migration, a shared mailbox's too, to whoever
 * came first: the reason *Who is this for?* has preset nobody since the UX
 * sweep of 2026-10-17.
 */
const AddToPerson: React.FC<{ mappingId: string; people: readonly Person[] }> = ({ mappingId, people }) => {
  const t = useT();
  const queryClient = useQueryClient();
  const id = React.useId();
  const [personId, setPersonId] = React.useState(people.find((p) => p.you)?.id ?? '');
  const [pending, setPending] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  const add = async () => {
    setPending(true);
    setFailed(null);
    try {
      await addMigrationToPerson(personId, mappingId);
      await queryClient.invalidateQueries({ queryKey: ['people'] });
    } catch (error) {
      setFailed(serverMessage(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor={id} className="text-gray-700">
          {t('people.addTo')}
        </label>
        <select
          id={id}
          value={personId}
          onChange={(e) => setPersonId(e.target.value)}
          className="px-2 py-1 border border-gray-300 rounded-lg"
        >
          <option value="" disabled>
            {t('migrationLinks.whoFor.choose')}
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.displayName}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void add()}
          disabled={pending || personId === ''}
          className="px-3 py-1 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          {t('people.addTo.submit')}
        </button>
      </div>
      {failed !== null && (
        <p role="alert" className="mt-1 text-sm text-red-800">
          <span className="font-medium">{t('people.addTo.failed')}</span> {failed}
        </p>
      )}
    </div>
  );
};

/**
 * A person to add migrations to: a name, an address for a grant link or none,
 * and whether it is *Myself* or *Someone else* (0153 T4's design line;
 * ADR-0050, amended 2026-11-19). *Myself* links the signed-in member's own
 * account, which the server takes from the sign-in, so *Who is it for?*
 * chooses this person first. *Someone else* is the default: a person is
 * nobody's account until somebody says it is theirs.
 */
const NewPerson: React.FC = () => {
  const t = useT();
  const queryClient = useQueryClient();
  const nameId = React.useId();
  const needsId = React.useId();
  const emailId = React.useId();
  const whoName = React.useId();
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [myself, setMyself] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setFailed(null);
    try {
      await createPerson({ displayName: name, email: email === '' ? null : email, ...(myself ? { myself: true } : {}) });
      setName('');
      setEmail('');
      setMyself(false);
      await queryClient.invalidateQueries({ queryKey: ['people'] });
    } catch (error) {
      setFailed(serverMessage(error));
    } finally {
      setPending(false);
    }
  };

  // Why the button is pale, while it is pale for that reason (0189 T7, g).
  const needsName = !pending && name.trim() === '';

  return (
    <form onSubmit={(e) => void submit(e)} className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
      <h2 className="text-lg font-semibold text-gray-900">{t('people.new.title')}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={nameId} className="block text-sm font-medium text-gray-700">
            {t('people.new.name')}
          </label>
          <input
            id={nameId}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={200}
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
        <div>
          <label htmlFor={emailId} className="block text-sm font-medium text-gray-700">
            {t('people.new.email')}
          </label>
          <input
            id={emailId}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            autoComplete="off"
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
      </div>
      <fieldset className="mt-3">
        <legend className="text-sm font-medium text-gray-700">{t('people.new.who')}</legend>
        <div className="mt-1 flex flex-wrap gap-x-6">
          <label className="flex min-h-[44px] items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name={whoName}
              checked={myself}
              onChange={() => setMyself(true)}
              className="h-4 w-4"
            />
            <span className="text-gray-900">{t('people.new.myself')}</span>
          </label>
          <label className="flex min-h-[44px] items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name={whoName}
              checked={!myself}
              onChange={() => setMyself(false)}
              className="h-4 w-4"
            />
            <span className="text-gray-900">{t('people.new.someoneElse')}</span>
          </label>
        </div>
        {myself && <p className="text-sm text-gray-600">{t('people.myself.hint')}</p>}
      </fieldset>
      <button
        type="submit"
        disabled={pending || name.trim() === ''}
        aria-describedby={needsName ? needsId : undefined}
        className="mt-3 px-4 py-2 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50 disabled:opacity-50"
      >
        {t('people.new.submit')}
      </button>
      <PaleBecause id={needsId} when={needsName}>
        {t('people.new.needs')}
      </PaleBecause>
      {failed !== null && (
        <p role="alert" className="mt-2 text-sm text-red-800">
          <span className="font-medium">{t('people.new.failed')}</span> {failed}
        </p>
      )}
    </form>
  );
};

export default Mappings;
