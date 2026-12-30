// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PAGE PER PERSON (workplan 0153 T5; drawn in `wf-person-page.svg`).
 *
 * `/people/:personId` keeps the code's name, as `/mappings/:id` does (D6). It
 * holds what the card on Migrations holds, and the person's steps before they
 * switch:
 *
 * - their name, where from and where to, one stage (the least advanced of
 *   their migrations', the owner's *"One stage per person"*), and what waits
 *   on them;
 * - on managed, *This is me*, or *This is not me* where the person is the
 *   signed-in member's own (`ThisIsMe`; ADR-0050, amended 2026-11-19);
 * - each migration's lines per data type, as the card draws them, with a link
 *   to the migration's own page as *Details*: its run history, its schedule,
 *   its settings and its controls stay there;
 * - *Before you switch*: the hub's seven steps as one ordered list, each
 *   summed across the person's migrations, with its state in words, and the
 *   check as it last ran (`CutoverSteps`, the list a migration's own page
 *   draws too; 0154 T4). A step opens each migration's own page for it, and
 *   on a queue's step each link carries that migration's own count, so the
 *   person sees which one the work is in;
 * - *Add a migration*.
 *
 * - *For {name}*: one grant link for all of their Google accounts (ADR-0035,
 *   amended 2026-09-29; 0153 T5 (b)), on managed, offered only when one of
 *   their migrations reads Google: for anybody else the server could only
 *   refuse it, so the page says why there is none, and keeps the progress link.
 *   A grant link of theirs that still works stays listed, to be revoked;
 * - beside a migration that waits for their grant, what the grant does to it
 *   when it lands: it starts by itself once their move runs, or the owner
 *   reviews and starts it, or it had run and gets its way in back (start when
 *   granted, per person; the owner, 2026-10-03). Managed only, as their links
 *   are. A failed read says so under the migrations, and claims nothing.
 *
 * ON THE APPLIANCE TOO (0153 T8; the owner's D5): the same page for its one
 * implicit person, which is its landing once every migration has started
 * (`landingPath` in `apps/selfhost`). It has no list of migrations (ADR-0034),
 * so each migration's row is read from the status every appliance page polls
 * (`rowsFromStatus`), named by its file or by where it goes. There is no
 * Migrations page to go back to, no *Add a migration*, and no links.
 *
 * EACH DATA TYPE'S LINE (0154 T1 (b) and (d)) has its own stage and the
 * sentence under it, from the progress read: the progress route on managed,
 * the status and the last check on the appliance. The person's stage is the
 * least advanced of their lines'.
 *
 * THREE READS, as on Migrations. A failed read of the people or the list is a
 * failure on screen (hard rule 9), with a way to read both again. A step whose
 * count could not be read says so, and claims no state.
 */
import React from 'react';
import { usePageNamesTheTab } from '../components/tab-title.tsx';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Clock, Plus } from 'lucide-react';
import {
  isPasswordKind,
  wizardTypeForConnectionKind,
  type Person as PersonShape,
  type StatusReport,
} from '@openmig/shared';
import { mappingApi, type MappingListItem } from '../services/mapping-service.ts';
import {
  fetchAttention,
  fetchPeople,
  fetchStatus,
  markMyself,
  unmarkMyself,
} from '../services/operating-service.ts';
import { referenceIn, serverMessage } from '../services/api.ts';
import { SendItToUs } from '../components/SendItToUs.tsx';
import { addedUp, canWait, waitingOn, whereItWaits } from '../services/needs-you.ts';
import { checksOf, readBacksOf } from '../services/cutover-steps.ts';
import StateChip from '../components/StateChip.tsx';
import { PaceLine } from '../components/PaceLine.tsx';
import { MigrationLines, MigrationTiles, lineChips, lineStages } from '../components/MigrationLines.tsx';
import { KeepOrFinish } from '../components/KeepOrFinish.tsx';
import { TestBadge } from '../components/TestMigration.tsx';
import { CutoverSteps } from '../components/CutoverSteps.tsx';
import { fetchProgress } from '../services/progress-service.ts';
import { progressRefetchInterval } from '../services/progress-poll.ts';
import { leastAdvancedChip, linesProgressOf } from '../services/stage-line.ts';
import { useBroughtIntoView } from '../components/BroughtIntoView.tsx';
import { JustStarted } from '../components/JustStarted.tsx';
import { DeleteThisPerson } from '../components/DeleteThisPerson.tsx';
import { FOR_THEM_ANCHOR } from '../components/SignInEnded.tsx';
import { providerName } from '../components/ProviderTile.tsx';
import { PersonGrantLinkSection, PersonViewLinkSection, isGoogleKind } from '../components/MappingLinksPanel.tsx';
import { personLinkApi, type AwaitingGrant, type WaitingAccount } from '../services/grant-link-service.ts';
import { isSelfHost } from '../services/edition.ts';
import { AddressChanges } from '../components/AddressChanges.tsx';
import { WhoWritesEntry } from '../components/WhoWritesEntry.tsx';
import { useT, useFormatters, useLocale, type StringKey } from '../i18n/index.tsx';
import type { Locale } from '../i18n/strings.ts';

/** What a person's grant does to a migration that waits for it, in words. */
const ONCE_GRANTED_WORDS: Readonly<Record<AwaitingGrant['then'], StringKey>> = {
  starts_by_itself: 'person.awaiting.startsByItself',
  review_and_start: 'person.awaiting.reviewAndStart',
  ran_before: 'person.awaiting.ranBefore',
};

/** One line under a migration, about one account it waits for (workplan 0174 §4.6). */
interface WaitingLine {
  readonly key: string;
  readonly kind: 'destination' | 'tries' | 'locked';
  readonly words: StringKey;
  readonly account: string;
  readonly n?: number;
  readonly left?: number;
}

/**
 * WHAT THE OWNER IS TOLD ABOUT ONE ACCOUNT A MIGRATION WAITS FOR (0174 §4.6),
 * under the line that says what the grant does to it: the destination by
 * name, since the tiles name only its provider; a password's wrong tries on
 * the person's live link; and a card locked after five, with the remedy, a
 * new link. The count only, never the server's own words: the account is the
 * person's (ADR-0035 decision 5). A source by sign-in, or one not yet tried,
 * says nothing more than the line above it.
 */
export function waitingLines(w: WaitingAccount): WaitingLine[] {
  const lines: WaitingLine[] = [];
  const at = `${w.role}:${w.account}`;
  if (w.role === 'target') {
    lines.push({ key: `${at}:destination`, kind: 'destination', words: 'person.awaiting.destination', account: w.account });
  }
  if (w.tries?.locked === true) {
    lines.push({ key: `${at}:locked`, kind: 'locked', words: 'person.awaiting.locked', account: w.account });
  } else if (w.tries !== undefined && w.tries.refused > 0) {
    lines.push({
      key: `${at}:tries`,
      kind: 'tries',
      words: 'person.awaiting.tries',
      account: w.account,
      n: w.tries.refused,
      left: w.tries.left,
    });
  }
  return lines;
}

/**
 * The sources a grant link can connect (the API's `isGrantableSourceKind`: a
 * Google account, Gmail, Google Calendar, Google Contacts, Google Drive, and
 * since alpha.20 a Microsoft account, workplan 0171, and since alpha.21
 * Dropbox, 0174 §6), as
 * `wizardTypeForConnectionKind` names the list's connection kinds.
 */
const GRANTABLE: ReadonlySet<string> = new Set([
  'google',
  'gmail',
  'google-calendar',
  'google-contacts',
  'google-drive',
  'microsoft',
  'dropbox',
]);

/**
 * Whether a link could ask for this source: a sign-in source above, or, since
 * 0174, any password source (`isPasswordKind`), which the person types
 * themselves. A destination the person connects is known from what waits
 * (`awaitingTheirGrant`), which the section reads too.
 */
const linkCanAsk = (sourceType: string): boolean => {
  const card = wizardTypeForConnectionKind(sourceType);
  return GRANTABLE.has(card) || isPasswordKind('source', card);
};

/**
 * What the page reads of each migration: the list's row on managed. The
 * appliance has no list (ADR-0034), so its rows come from the status it serves
 * (`rowsFromStatus`), where a migration has a name only if its file gives one.
 */
type PersonRow = Pick<MappingListItem, 'id' | 'sourceType' | 'targetType' | 'status' | 'domains' | 'lastSyncAt'> & {
  readonly name?: string;
  /** A test migration's own marker (workplan 0162 T1), for its *Test* badge. */
  readonly testMarker?: string;
};

/**
 * The appliance's rows (0153 T8): one per migration it is configured with,
 * from `/status`. Its data types are the ones the status reports, and its last
 * pass is the latest any of them completed.
 */
function rowsFromStatus(report: StatusReport): PersonRow[] {
  return report.mappings.map((m) => {
    let lastSyncAt: string | undefined;
    for (const d of m.domains) {
      if (d.lastSyncedAt && (lastSyncAt === undefined || d.lastSyncedAt > lastSyncAt)) lastSyncAt = d.lastSyncedAt;
    }
    return {
      id: m.mappingId,
      ...(m.name ? { name: m.name } : {}),
      // The contract's field, which the appliance never sets (0162 §3).
      ...(m.testMarker !== undefined ? { testMarker: m.testMarker } : {}),
      sourceType: m.sourceType ?? 'unknown',
      targetType: m.targetType ?? 'unknown',
      status: m.migrationStatus,
      domains: m.domains.map((d) => d.domain),
      lastSyncAt,
    };
  });
}

/**
 * THIS IS ME (ADR-0050, amended 2026-11-19): the signed-in member says this
 * person is them, so *Who is it for?* chooses them first, or that they are
 * not. Each member makes and undoes only their own: the server takes who they
 * are from the sign-in. Saying it of a second person moves it there. Managed
 * only, beside the head and outside it: the head is the home page's picture.
 */
const ThisIsMe: React.FC<{ person: PersonShape }> = ({ person }) => {
  const t = useT();
  const queryClient = useQueryClient();
  const [pending, setPending] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  const press = async () => {
    setPending(true);
    setFailed(null);
    try {
      await (person.you ? unmarkMyself(person.id) : markMyself(person.id));
      await queryClient.invalidateQueries({ queryKey: ['people'] });
    } catch (error) {
      setFailed(serverMessage(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-3">
        {person.you && <span className="text-gray-900">{t('person.me.is')}</span>}
        <button
          type="button"
          onClick={() => void press()}
          disabled={pending}
          className="min-h-[44px] px-3 py-1 bg-white border border-gray-300 text-gray-800 rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          {t(person.you ? 'person.me.unmark' : 'person.me.mark')}
        </button>
      </div>
      <p className="mt-1 text-gray-600">{t('people.myself.hint')}</p>
      {failed !== null && (
        <p role="alert" className="mt-1 text-red-800">
          <span className="font-medium">{t('person.me.failed')}</span> {failed}
        </p>
      )}
    </div>
  );
};

/** The names on one side of a person's migrations, once each, in the order met. */
function names(migrations: readonly PersonRow[], side: 'sourceType' | 'targetType', locale: Locale): string[] {
  const out: string[] = [];
  for (const m of migrations) {
    if (m[side] === 'unknown') continue;
    const name = providerName(m[side], side === 'sourceType' ? 'source' : 'target', locale);
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

const Person: React.FC = () => {
  const { personId } = useParams<{ personId: string }>();
  const t = useT();
  const { locale } = useLocale();
  const { list } = useFormatters();

  const selfHost = isSelfHost();
  // Each migration's row: the list on managed, the status on the appliance.
  const listQuery = useQuery({ queryKey: ['mappings'], queryFn: mappingApi.list, enabled: !selfHost });
  const statusQuery = useQuery({ queryKey: ['status'], queryFn: fetchStatus, enabled: selfHost, select: rowsFromStatus });
  const rowsQuery = selfHost ? statusQuery : listQuery;
  const rows: readonly PersonRow[] | undefined = selfHost ? statusQuery.data : listQuery.data;
  const peopleQuery = useQuery({ queryKey: ['people'], queryFn: fetchPeople });
  // The pace their migrations run at (0157 T5): managed only, as tiers are.
  const paceQuery = useQuery({ queryKey: ['pace'], queryFn: mappingApi.pace, enabled: !selfHost });
  // Read again each time the page opens, as the migration's own page does and
  // for its reason: the steps say what was just done on a step's page.
  const attentionQuery = useQuery({ queryKey: ['attention'], queryFn: fetchAttention, refetchOnMount: 'always' });
  // Where each data type is (0154 T1 (b)), for each line's own stage and the
  // sentence under it: the progress route on managed, the status and the last
  // check on the appliance. A failed read leaves the lines what the rows carry.
  const progressQuery = useQuery({
    queryKey: ['progress'],
    queryFn: fetchProgress,
    refetchOnMount: 'always',
    refetchInterval: (query) => progressRefetchInterval(query.state.data?.mappings.flatMap((m) => m.domains)),
  });
  // Their one grant link (ADR-0035, amended 2026-09-29; 0153 T5 (b)). Managed
  // only: the appliance moves one implicit person and serves no links.
  const linksQuery = useQuery({
    queryKey: ['person-links', personId],
    queryFn: () => personLinkApi.list(personId!),
    enabled: Boolean(personId) && !selfHost,
    retry: false,
  });
  // Which of their migrations wait for their grant, and what it does to each.
  const awaitingQuery = useQuery({
    queryKey: ['person-awaiting-grant', personId],
    queryFn: () => personLinkApi.awaiting(personId!),
    enabled: Boolean(personId) && !selfHost,
    retry: false,
  });
  // The card that makes their link, which a sign-in that ended sends a member
  // to (`SignInEnded`, workplan 0189 T2): brought into view when the address
  // names it, from the Migrations page, from Accounts and from this page.
  const forThemCard = React.useRef<HTMLElement>(null);
  const forThemHeading = React.useRef<HTMLHeadingElement>(null);
  useBroughtIntoView(FOR_THEM_ANCHOR, forThemCard, forThemHeading);
  // The tab says whose page it is, once that is read (0189 T17, F37). Here,
  // before the page's first way out: a hook is called on every draw.
  const whose = peopleQuery.data?.people.find((p) => p.id === personId);
  usePageNamesTheTab(whose ? (whose.displayName ?? t('people.implicit')) : null);

  // ONE HEADING ON EVERY STATE (the UX sweep's follow-ups). The frame's bar
  // says Migrations as a line of text here, because this page draws its own
  // `<h1>` (`Layout`'s OWN_H1_PREFIXES); a state that has no person's name to
  // put in it says the bar's words, or the page had no heading at all.
  const untitled = <h1 className="text-2xl font-bold text-gray-900">{t('nav.mappings')}</h1>;

  if (rowsQuery.isLoading || peopleQuery.isLoading) {
    // Heard as well as seen: a spinner alone says nothing to a screen reader.
    return (
      <div className="space-y-4">
        {untitled}
        <div role="status" className="flex items-center justify-center h-64">
          <div aria-hidden="true" className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <span className="sr-only">{t('common.loading')}</span>
        </div>
      </div>
    );
  }

  // The appliance has no Migrations page to go back to: its menu leads here.
  // `inline-block`, or the page's `space-y-6` does not reach it: Tailwind 4
  // spaces children with a bottom margin, which an inline link ignores, and
  // the name sat 5 pixels under it.
  const back = selfHost ? null : (
    <Link to="/mappings" className="inline-block text-sm text-blue-700 hover:underline">
      {t('person.back')}
    </Link>
  );

  // Not on the failure and not-found states: there the h1 says Migrations, and
  // *← Migrations* just above it said the same word twice (workplan 0159 §6
  // item 11). The menu's Migrations is lit on this page.
  const failure = rowsQuery.error ?? peopleQuery.error;
  if (failure != null) {
    return (
      <div className="space-y-4">
        {untitled}
        <div className="flex items-start gap-2 p-4 rounded-lg bg-red-50 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">{t('person.loadFailed')}</p>
            <p className="mt-1">{serverMessage(failure)}</p>
            {/* Not a dead end: read both again, or send it to us with the
                fault's reference (shown only where reports are taken). */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={() => {
                  void rowsQuery.refetch();
                  void peopleQuery.refetch();
                }}
                disabled={rowsQuery.isFetching || peopleQuery.isFetching}
                className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 disabled:opacity-50"
              >
                {t('common.tryAgain')}
              </button>
              <SendItToUs category="unknown" reference={referenceIn(failure)} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const person = peopleQuery.data?.people.find((p) => p.id === personId);
  if (!person) {
    return (
      <div className="space-y-4">
        {untitled}
        <p className="text-gray-700">{t('person.notFound')}</p>
      </div>
    );
  }

  const byId = new Map((rows ?? []).map((m) => [m.id, m]));
  const migrations = person.migrations.map((pm) => byId.get(pm.id)).filter((m): m is PersonRow => Boolean(m));
  // A migration's name, or where it goes when its file gives none (the appliance).
  const label = (m: PersonRow): string =>
    m.name ?? t('person.rowName', { from: providerName(m.sourceType, 'source', locale), to: providerName(m.targetType, 'target', locale) });
  const attention = attentionQuery.isSuccess
    ? new Map(attentionQuery.data.mappings.map((a) => [a.mappingId, a]))
    : undefined;
  const linesOf = (m: PersonRow) =>
    linesProgressOf(progressQuery.data, m.id, attention?.get(m.id), attentionQuery.isSuccess);
  // One chip for the person: the least advanced, or *Needs you* where all that
  // holds them back is a sign-in that ended (workplan 0189 T2).
  const stage = leastAdvancedChip(migrations.flatMap((m) => lineChips(m, linesOf(m))));
  const awaiting = new Map((awaitingQuery.data ?? []).map((a) => [a.mappingId, a.then]));
  const waitsFor = new Map((awaitingQuery.data ?? []).map((a) => [a.mappingId, a.waitsFor]));
  const theirName = person.displayName ?? '';
  const from = names(migrations, 'sourceType', locale);
  const to = names(migrations, 'targetType', locale);

  const theirs = migrations.map((m) => attention?.get(m.id));
  const needs = addedUp(theirs, attentionQuery.isSuccess, waitingOn);
  const wait = addedUp(theirs, attentionQuery.isSuccess, canWait) ?? 0;

  return (
    <div className="space-y-6">
      {back}
      {/* `data-app-screen`: the head and the card below are what the public
          site's home page shows of the app (workplan 0152 T3), photographed by
          `scripts/shoot-the-app-screen.mjs`, and read again by the UI smoke so
          a word changed here fails until the photograph is taken again. */}
      <div data-app-screen="head">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-gray-900">{person.displayName ?? t('people.implicit')}</h1>
          {stage && <StateChip entity="stage" state={stage} />}
        </div>
        {from.length > 0 && to.length > 0 && (
          <p className="mt-1 text-gray-600">{t('people.fromTo', { from: list(from), to: list(to) })}</p>
        )}
        <PaceLine
          className="mt-1 text-sm text-gray-700"
          eachMigration
          leastMinutesBetweenPasses={paceQuery.data?.leastMinutesBetweenPasses}
        />
        {needs === undefined ? (
          attentionQuery.isLoading ? null : <p className="mt-1 text-sm text-gray-600">{t('people.needsUnknown')}</p>
        ) : needs > 0 ? (
          <a
            href={whereItWaits(theirs)}
            className="mt-1 inline-block text-sm font-medium text-blue-700 hover:underline"
          >
            {t('people.needsYou', { n: needs })} →
          </a>
        ) : null}
        {/* What stops nothing, apart from the number and quieter (workplan 0189 T18). */}
        {wait > 0 && (
          <p className="mt-1 text-sm">
            <a href="#before-you-switch" className="text-gray-600 underline underline-offset-2 hover:text-gray-900">
              {wait === 1 ? t('people.canWait.one') : t('people.canWait.many', { n: wait })} →
            </a>
          </p>
        )}
      </div>

      {/* A start that landed here says so, once (workplan 0189 T3). */}
      <JustStarted />

      {!selfHost && !person.implicit && <ThisIsMe person={person} />}

      <section
        id="migrations"
        data-app-screen="migrations"
        className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 scroll-mt-20"
      >
        {migrations.length === 0 ? (
          <p className="text-sm text-gray-500">{t('people.noneYet')}</p>
        ) : (
          migrations.map((m) => (
            <div key={m.id} data-migration={m.id} className="py-3 border-t border-gray-100 first:border-t-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-gray-900">
                  {label(m)}
                  {/* A test migration (workplan 0162 T1): its page says why. */}
                  <TestBadge marker={m.testMarker} />
                </span>
                <Link to={`/mappings/${encodeURIComponent(m.id)}`} className="text-sm text-blue-700 hover:underline">
                  {t('person.details')} →
                </Link>
              </div>
              <MigrationTiles migration={m} className="mt-1" />
              {awaiting.has(m.id) && (
                <p data-awaiting-grant={awaiting.get(m.id)} className="mt-1 flex items-start gap-1.5 text-sm text-gray-700">
                  <Clock className="w-4 h-4 mt-0.5 flex-shrink-0 text-gray-500" aria-hidden="true" />
                  <span>{t(ONCE_GRANTED_WORDS[awaiting.get(m.id)!], { name: theirName })}</span>
                </p>
              )}
              {(waitsFor.get(m.id) ?? []).flatMap(waitingLines).map((line) => (
                <p key={line.key} data-waits-for={line.kind} className="mt-1 pl-5 text-sm text-gray-700">
                  {t(line.words, { name: theirName, account: line.account, n: line.n ?? 0, left: line.left ?? 0 })}
                </p>
              ))}
              <MigrationLines migration={m} progress={linesOf(m)} />
              {/* Nothing is left to do in it: keep it, or finish it? (0189 T21.) */}
              <KeepOrFinish
                className="mt-2"
                mappingId={m.id}
                name={label(m)}
                question={attention?.get(m.id)?.keepOrFinish}
              />
            </div>
          ))
        )}
        {awaitingQuery.isError && migrations.length > 0 && (
          <p className="mt-2 text-sm text-gray-600">{t('person.awaiting.unread', { name: theirName })}</p>
        )}
        {!person.implicit && (
          // *Start a migration* for this person (0153 T4).
          <p className="mt-3">
            <Link
              to={`/start?person=${encodeURIComponent(person.id)}`}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline"
            >
              <Plus className="w-4 h-4" />
              {t('people.addMigration')}
            </Link>
          </p>
        )}
      </section>

      {/* Their report (0154 T5): each migration's, one section each. */}
      {migrations.length > 0 && (
        <p className="text-sm">
          <Link to={`/people/${encodeURIComponent(person.id)}/report`} className="text-blue-700 hover:underline">
            {t('migrationReport.open')} →
          </Link>
        </p>
      )}

      {migrations.length > 0 && (
        <section aria-labelledby="before-you-switch" className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
          <h2 id="before-you-switch" className="text-lg font-semibold text-gray-900 scroll-mt-20">
            {t('person.steps.title')}
          </h2>
          <p className="mt-1 text-sm text-gray-600">{t('person.steps.hint')}</p>
          <CutoverSteps
            migrations={migrations.map((m) => {
              const lines = linesOf(m);
              return {
                id: m.id,
                status: m.status,
                label: label(m),
                stages: lineStages(m, lines),
                domains: m.domains,
                ...(lines?.report.recentOnly === true ? { recentOnly: true } : {}),
              };
            })}
            attention={attention}
            checks={checksOf(progressQuery.data)}
            readBacks={readBacksOf(progressQuery.data)}
            pending={{ queues: attentionQuery.isPending, check: progressQuery.isPending, lifecycle: false }}
          />
        </section>
      )}

      {/* Addresses (0168 §6.3): this person's rows of the organisation's
          address changes. The appliance's one implicit person owns every
          row, so it shows the whole table, under the person page's own
          heading, read-only on its file door. */}
      <AddressChanges
        scope={
          person.implicit || selfHost
            ? { kind: 'implicit' }
            : { kind: 'person', personId: person.id, personName: person.displayName ?? '', you: person.you }
        }
        canWrite
        headingId="addresses"
      />

      {/* Who still writes to their old mailbox (0188 §6): drawn only for a
          mailbox the server says is the reader's own, so on a colleague's
          page, and where the list is switched off, nothing is here. */}
      <WhoWritesEntry mappingIds={migrations.map((m) => m.id)} />

      {/* For them (the drawing's "For Anna"): ONE LINK for the whole journey
          (workplan 0176 T4, §12; ADR-0035, amended 2026-12-29). It asks for
          each account of theirs once and is then their own page, so the two
          sections that stood here are one, *A link for {name}*, which also
          lists every link of theirs made before it. It is offered when one of
          their migrations can be asked for through a link, or while a link of
          theirs that asks still works (made before that migration was deleted
          or moved to somebody else), so it can still be seen and revoked.
          Where nothing of theirs can be asked for, a progress link is what
          there is to send, as before. */}
      {!person.implicit && !selfHost && migrations.length > 0 && (
        <section
          ref={forThemCard}
          aria-labelledby={FOR_THEM_ANCHOR}
          className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 scroll-mt-20"
        >
          <h2
            id={FOR_THEM_ANCHOR}
            ref={forThemHeading}
            tabIndex={-1}
            className="text-lg font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {t('person.links.title', { name: person.displayName ?? '' })}
          </h2>
          {migrations.some((m) => linkCanAsk(m.sourceType)) ||
          (awaitingQuery.data?.length ?? 0) > 0 ||
          linksQuery.data?.some((l) => l.purpose !== 'view' && l.state === 'live') ? (
            <PersonGrantLinkSection
              personId={person.id}
              personName={person.displayName ?? ''}
              links={linksQuery.data}
              loadFailed={linksQuery.error != null}
              // For the Alpha's lines where the link is made (0176 T8).
              asksGoogle={migrations.some((m) => isGoogleKind(wizardTypeForConnectionKind(m.sourceType)))}
              // How their pages speak to them, as chosen before (0176 T7).
              personVoice={person.voice ?? null}
            />
          ) : (
            // Nothing of theirs can be asked for through a link and no link of
            // theirs that asks still works, so a new one could only be refused
            // (`nothing_to_grant`); say why there is none, and offer the page
            // that only shows.
            <>
              <p className="mt-2 text-sm text-gray-600">
                {t('person.links.noGoogle', { name: person.displayName ?? '' })}
              </p>
              <PersonViewLinkSection
                personId={person.id}
                links={linksQuery.data}
                loadFailed={linksQuery.error != null}
              />
            </>
          )}
        </section>
      )}

      {/* The last card, and a quiet one: what the privacy policy says can be
          done, and no screen could (workplan 0189 T18, F31). Not on the
          appliance, which keeps no people: its one person is nobody anyone
          entered, and there is nothing of theirs to delete. */}
      {!person.implicit && !selfHost && (
        <DeleteThisPerson
          person={person}
          migrations={migrations.length}
          // A link that was revoked or ran out works no more. Not read yet, or not readable: it may.
          linksMayWork={linksQuery.data ? linksQuery.data.some((l) => l.state === 'live' || l.state === 'used') : true}
        />
      )}
    </div>
  );
};

export default Person;
