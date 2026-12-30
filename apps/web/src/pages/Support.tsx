// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The three screens an operator gets (workplan 0110 T4).
 *
 * ## Nothing here authorises anything
 *
 * Every call is decided by the `EXISTS (… platform_operator …)` inside the
 * views the API reads. A non-operator asking for the list gets `[]`, and asking
 * for an organisation gets a 404 — because to the database those rows are
 * invisible, and "not found" is the honest answer about a row you cannot see.
 * `Me.operator` decides whether the nav OFFERS these screens; a typed URL
 * reaches them and shows nothing, which is exactly right.
 *
 * The same shape `AccessRequests.tsx` uses, and for the same reason: a
 * client-side gate would be a second, weaker copy of a rule the database
 * already enforces, and the weaker copy is the one that rots.
 *
 * ## Why the screens say out loud that they are recorded
 *
 * The owner chose standing, disclosed support access over a consent switch on
 * 2026-08-27. That removed the thing a customer could have pointed at, so the
 * accountability moved to the other end: `support_read` records what was
 * actually looked at, by whom, when.
 *
 * A record nobody is told about is surveillance with paperwork. So the line
 * sits at the top of every one of these screens, addressed to the operator —
 * *this is written down against your name* — rather than buried in a policy.
 * The customer-facing half of the same disclosure is 0110 T6.
 *
 * ## Metadata, and the boundary is not this file's
 *
 * These screens render what the API sends, and the API sends what the views
 * select. There is no message, event, contact or file here and there cannot be
 * one: widening that means editing a migration, in a diff somebody reads. The
 * screens say so, because an operator who does not know where the boundary is
 * will go looking for a page that should not exist.
 *
 * What is shown of a failure is the CATEGORY, rendered with the same remedy
 * sentence the customer sees — one map, in `i18n/failure-key.ts`. The owner's
 * reason for wanting this surface was "people expect me to be able to see what
 * they see", and two copies of those six sentences would make that false the
 * first time one was edited.
 */

import React from 'react';
import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  fetchPlatformPause,
  startPlatformPause,
  endPlatformPause,
} from '../services/platform-service.ts';
import { Link, useParams, useSearchParams } from 'react-router';
import { LifeBuoy, ArrowLeft, AlertTriangle, Clock, ScrollText, ReceiptText, HandCoins, ExternalLink } from 'lucide-react';
import {
  CLOSE_WINDOWS_DAYS,
  DEFAULT_TEST_MARKER,
  FAILURE_CATEGORIES,
  isFailureCategory,
  isFailureSide,
  type CloseWindowDays,
} from '@openmig/shared';
import {
  listSupportTenants,
  getSupportTenant,
  getSupportMigration,
  listRetainedInvoices,
  type SupportTenant,
  type SupportTenantUsage,
  type SupportTenantMember,
  type SupportPerson,
  searchSupportPeople,
  recordPersonOpened,
  type SupportMigrationDomain,
  type SupportErasedInvoiceNumbers,
  type SupportRetainedInvoice,
  type SupportInvoice,
  getSupportPlatform,
  type PlatformStatus,
  readSupportLog,
  type SupportLogEntry,
  type SupportLogFilters,
  type SupportLogPage,
  listMoneyToGiveBack,
  markMoneyGivenBack,
  type MoneyToGiveBack,
  closeSupportTenant,
  reopenSupportTenant,
  type SupportClosedAccount,
  setSupportTestMarker,
  clearSupportTestMarker,
} from '../services/support.ts';
import { readApplianceLog } from '../services/operating-service.ts';
import { idpConsoleUserUrl, localSubjectKind } from '../services/idp-console.ts';
import { serverMessage } from '../services/api.ts';
import { useOperatorT, useFormatters, useLocale, type OperatorScreenKey } from '../i18n/index.tsx';
import { formatDateTime, formatTime } from '../i18n/datetime.ts';
import { Hint } from '../components/Hint.tsx';
import { AuditExportDownload } from '../components/AuditExportDownload.tsx';
import { CeilingLine } from '../components/CeilingLine.tsx';
import { SupportNumbers } from '../components/SupportNumbers.tsx';
import { OrganisationHoldCard } from '../components/OrganisationHoldCard.tsx';
import { listAllGifts } from '../services/gifts.ts';
import { FAILURE_KEY, FAILURE_SIDE_KEY } from '../i18n/failure-key.ts';

/**
 * One fetch per screen, and no refetching.
 *
 * Every call writes a `support_read` row. A screen that refetched on window
 * focus would fill the record with reads nobody made, and the log's whole value
 * is that a row in it means somebody looked.
 */
const ONCE = {
  refetchOnWindowFocus: false,
  refetchOnMount: false,
  refetchInterval: false,
  staleTime: Infinity,
} as const;

/**
 * A link drawn as this screen's second kind of button is (*Show more*), for
 * one that opens another screen: a button to the eye, a link to a screen
 * reader, since following it is all it does. The filled colour stays for what
 * acts (*Hold new passes*, *Find*).
 */
const OPENS_A_SCREEN =
  'inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

/** The line every one of these screens carries, first. */
const Disclosure: React.FC = () => {
  const t = useOperatorT();
  return (
    <Hint
      className="mb-4 rounded-md bg-amber-50 px-3 py-2"
      tone="caution"
      text={t('support.recorded')}
      why={t('support.recorded.why')}
    />
  );
};

const Heading: React.FC<{ title: string; back?: { to: string; label: string } }> = ({
  title,
  back,
}) => (
  <div className="mb-4">
    {back && (
      <Link
        to={back.to}
        className="mb-2 inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {back.label}
      </Link>
    )}
    <h1 className="flex items-center gap-2 text-2xl font-semibold text-gray-900">
      <LifeBuoy className="h-6 w-6 text-gray-400" aria-hidden="true" />
      {title}
    </h1>
  </div>
);

/** A `count(*)` arrives as a string over JSON when it is a bigint. */
const asCount = (value: number | string): number => Number(value ?? 0);

/**
 * A table wider than a phone scrolls inside its own box. The box takes the
 * focus and its section's name, so a keyboard can scroll it too (axe's
 * scrollable-region-focusable), as the guides' tables do.
 */
const Section: React.FC<{ title: string; empty: string; rows: number; children: React.ReactNode }> =
  ({ title, empty, rows, children }) => (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">{title}</h2>
      {rows === 0 ? (
        <p className="text-sm text-gray-500">{empty}</p>
      ) : (
        <div
          className="overflow-x-auto rounded-md border border-gray-200 bg-white"
          tabIndex={0}
          role="region"
          aria-label={title}
        >
          {children}
        </div>
      )}
    </section>
  );

/**
 * *Show more*, under a list the API serves a page at a time (workplan 0006
 * §P; the owner, 2026-11-24: a plain maximum would hide rows from the
 * operator). Shown only while the last page fetched said there is more, so
 * a list of one page looks as it always did; pressed, it fetches the next
 * page and adds it below. Each press is a read the log records, which is why
 * it waits to be pressed rather than loading on scroll.
 */
const ShowMore: React.FC<{
  query: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    fetchNextPage: () => Promise<unknown>;
  };
}> = ({ query }) => {
  const t = useOperatorT();
  if (!query.hasNextPage) return null;
  return (
    <div className="mt-3 mb-6 flex flex-wrap items-center gap-3 text-sm">
      <button
        type="button"
        className="rounded-md border border-gray-300 bg-white px-3 py-1.5 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        disabled={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      >
        {query.isFetchingNextPage ? t('common.loading') : t('support.more')}
      </button>
      {query.isFetchNextPageError && <span className="text-red-700">{t('common.requestFailed')}</span>}
    </div>
  );
};

/**
 * THE PLATFORM STATUS THE CUSTOMER SEES (workplan 0110 T5, the last half), on
 * the tenant screen because §5 put it there: the first question on a support
 * call is "is it us", and this answers it from the same two sources the
 * customer's own page reads — readiness and the status page. Its own fetch,
 * so a slow or absent page cannot hold the tenant's facts; ONCE like every
 * read here, though this one writes no log row (it is of nobody).
 *
 * The group names are the page's own (`gatus.yaml`) and render as they are:
 * they are what the customer sees, and translating them here would make the
 * two screens disagree.
 */
const PLATFORM_STATE_KEY: Readonly<Record<'up' | 'down' | 'off' | 'unchecked', OperatorScreenKey>> = {
  up: 'support.platform.state.up',
  down: 'support.platform.state.down',
  off: 'support.platform.state.off',
  unchecked: 'support.platform.state.unchecked',
};

type PageEndpoint = Extract<PlatformStatus['statusPage'], { state: 'up' }>['endpoints'][number];

const Platform: React.FC = () => {
  const t = useOperatorT();
  const { relativeToNow } = useFormatters();
  const query = useQuery({
    queryKey: ['support', 'platform'],
    queryFn: getSupportPlatform,
    retry: false,
    ...ONCE,
  });
  const word = (state: keyof typeof PLATFORM_STATE_KEY) => t(PLATFORM_STATE_KEY[state]);
  const tone = (state: 'up' | 'down' | 'off' | 'unchecked') =>
    state === 'down' ? 'text-red-700' : state === 'up' ? 'text-gray-800' : 'text-gray-500';

  const groups = (data: PlatformStatus): Array<[string, PageEndpoint[]]> => {
    if (data.statusPage.state !== 'up') return [];
    const byGroup = new Map<string, PageEndpoint[]>();
    for (const e of data.statusPage.endpoints) {
      const list = byGroup.get(e.group) ?? [];
      list.push(e);
      byGroup.set(e.group, list);
    }
    return [...byGroup.entries()];
  };
  const newestCheck = (data: PlatformStatus): string | null =>
    data.statusPage.state === 'up'
      ? data.statusPage.endpoints.reduce<string | null>(
          (newest, e) => (e.checkedAt && (!newest || e.checkedAt > newest) ? e.checkedAt : newest),
          null,
        )
      : null;

  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t('support.platform')}
      </h2>
      {query.isLoading && <p className="text-sm text-gray-500">{t('common.loading')}</p>}
      {query.isError && <p className="text-sm text-gray-500">{t('support.platform.unread')}</p>}
      {query.data && (
        <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm">
          <p>
            <span className="font-medium">{t('support.platform.database')}</span>{' '}
            <span className={tone(query.data.ready.database)}>{word(query.data.ready.database)}</span>
            {' · '}
            <span className="font-medium">{t('support.platform.signIn')}</span>{' '}
            <span className={tone(query.data.ready.signIn)}>{word(query.data.ready.signIn)}</span>
          </p>
          {query.data.statusPage.state === 'off' && (
            <p className="text-gray-500">{t('support.platform.page.off')}</p>
          )}
          {query.data.statusPage.state === 'unreachable' && (
            <p className="text-amber-800">{t('support.platform.page.unreachable')}</p>
          )}
          {groups(query.data).map(([group, endpoints]) => (
            <p key={group}>
              <span className="font-medium">{group}:</span>{' '}
              {endpoints.map((e, i) => (
                <React.Fragment key={e.name}>
                  {i > 0 && ' · '}
                  <span className={tone(e.state)}>
                    {e.name} {word(e.state)}
                  </span>
                </React.Fragment>
              ))}
            </p>
          ))}
          {newestCheck(query.data) && (
            <p className="text-xs text-gray-500">
              {t('support.platform.checked', { when: relativeToNow(newestCheck(query.data) as string) })}
            </p>
          )}
        </div>
      )}
    </section>
  );
};

/* ------------------------------------------------------------------ level 1 */

/**
 * FINDING A PERSON, which is the question an operator actually starts from.
 *
 * The organisation list answers "show me the customers"; nobody's support day
 * begins there. It begins with somebody making contact, and the first thing you
 * need is who they are and what they are on — which the per-organisation list
 * can only answer once you have guessed the organisation.
 *
 * ## It searches when asked, never as you type
 *
 * Every search is a read of every customer's people and writes a row into
 * `support_read` naming what was looked for. Searching per keystroke would put
 * six rows in that log for one question and make the record unreadable — the
 * opposite of what it is for. So: submit, one read, one row.
 *
 * ## An empty box is not a question
 *
 * The server refuses under two characters, and the button is disabled there
 * too. Not the same guard twice for its own sake: the disabled button says why
 * before you press it, and the server's refusal is the one that holds when
 * somebody calls the route directly.
 */
const FindAPerson: React.FC = () => {
  const t = useOperatorT();
  const [term, setTerm] = React.useState('');
  const [asked, setAsked] = React.useState<string | null>(null);

  const query = useQuery({
    queryKey: ['support', 'people', asked],
    queryFn: () => searchSupportPeople(asked as string),
    enabled: asked !== null,
    retry: false,
    ...ONCE,
  });

  const tooShort = term.trim().length < 2;

  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t('support.findPerson')}
      </h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!tooShort) setAsked(term.trim());
        }}
      >
        <label className="sr-only" htmlFor="support-person-search">
          {t('support.findPerson')}
        </label>
        <input
          id="support-person-search"
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder={t('support.findPersonHint')}
          className="w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={tooShort}
          className="rounded-md bg-blue-700 px-3 py-2 text-sm text-white disabled:bg-gray-300"
        >
          {t('support.find')}
        </button>
      </form>

      {/* Said once, next to the box, because this is the widest read here. */}
      <p className="mt-2 text-xs text-gray-500">{t('support.findPersonRecorded')}</p>

      {asked !== null && query.isLoading && (
        <p className="mt-3 text-sm text-gray-500">{t('common.loading')}</p>
      )}
      {asked !== null && query.isError && (
        <p className="mt-3 text-sm text-red-700">{serverMessage(query.error)}</p>
      )}
      {asked !== null && query.data && query.data.people.length === 0 && (
        <p className="mt-3 text-sm text-gray-500">{t('support.noPeopleFound')}</p>
      )}
      {asked !== null && query.data && query.data.people.length > 0 && (
        <div
          className="mt-3 overflow-x-auto rounded-md border border-gray-200 bg-white"
          tabIndex={0}
          role="region"
          aria-label={t('support.findPerson')}
        >
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">{t('support.col.email')}</th>
                <th className="px-3 py-2">{t('support.col.organisation')}</th>
                <th className="px-3 py-2">{t('support.col.role')}</th>
                <th className="px-3 py-2">{t('support.col.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {query.data.people.map((person: SupportPerson) => (
                <tr key={`${person.tenant_id}:${person.user_id}`}>
                  <td className="px-3 py-2">
                    <PersonLink
                      tenantId={person.tenant_id}
                      userId={person.user_id}
                      email={person.email}
                    />
                  </td>
                  <td className="px-3 py-2">
                    {/* The organisation is the other half of the answer, and it
                        is a link because "and what are they on" is the next
                        question every single time. */}
                    <Link
                      to={`/support/tenants/${person.tenant_id}`}
                      className="text-blue-700 hover:underline"
                    >
                      {person.tenant_name}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-gray-600">{person.role}</td>
                  <td className="px-3 py-2 text-gray-600">{person.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {/* A cap, not a page: a support answer is one person, and hitting the
          ceiling means the question was wrong rather than that there is more
          to fetch. */}
      {query.data && query.data.people.length >= query.data.limit && (
        <p className="mt-2 text-xs text-gray-500">{t('support.findPersonCapped')}</p>
      )}
    </section>
  );
};

/* ------------------------------------------------------------------ level 0 */

/**
 * THE DRAIN, WITH THE WORDS THAT GO WITH IT (managed migration 0023).
 *
 * On the operator's FIRST screen rather than beside a customer, because a hold
 * is not about a customer: it stops copying for all of them. The tenant
 * screen's `Platform` panel is the neighbouring thought — probed facts about
 * the stack — and this is the one thing on these screens that WRITES.
 *
 * ## The message is the point
 *
 * A hold that nobody explains reads, from a customer's side, exactly like a
 * migration that has died. The box is optional because a hold must never wait
 * on somebody finding the right sentence — the screen has a default — but the
 * default is generic, and the operator is the only one who knows whether this
 * is ten minutes or overnight.
 */
const PlatformHold: React.FC = () => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  const client = useQueryClient();
  const [message, setMessage] = React.useState('');

  const query = useQuery({
    queryKey: ['platform-pause'],
    queryFn: fetchPlatformPause,
    retry: false,
  });

  // Both mutations invalidate the SAME key the customer-facing banner reads,
  // so an operator who holds and then looks at a migration sees what a
  // customer sees rather than a stale screen of their own.
  const start = useMutation({
    mutationFn: () => startPlatformPause(message.trim() ? message.trim() : undefined),
    onSuccess: async () => {
      setMessage('');
      await client.invalidateQueries({ queryKey: ['platform-pause'] });
    },
  });
  const end = useMutation({
    mutationFn: endPlatformPause,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['platform-pause'] });
    },
  });

  const held = query.data?.held === true;
  const busy = start.isPending || end.isPending;

  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t('support.hold')}
      </h2>
      <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm">
        <Hint text={t('support.hold.hint')} why={t('support.hold.hint.why')} className="mb-2" />
        {held && query.data?.since ? (
          <>
            <p className="text-amber-800">
              {t('support.hold.on', { since: dateTime(query.data.since) })}
            </p>
            {query.data.message && (
              // Verbatim, and shown back: an operator must be able to read
              // what customers are reading without asking one of them.
              <p className="mt-1 text-gray-700">{query.data.message}</p>
            )}
            <button
              type="button"
              onClick={() => end.mutate()}
              disabled={busy}
              className="mt-2 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('support.hold.end')}
            </button>
          </>
        ) : (
          <>
            <p className="text-gray-700">{t('support.hold.off')}</p>
            <label className="mt-2 block" htmlFor="platform-hold-message">
              <span className="text-xs font-medium text-gray-700">
                {t('support.hold.message')}
              </span>
              <input
                id="platform-hold-message"
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('support.hold.message.placeholder')}
                className="mt-1 w-full rounded border border-gray-300 px-2 py-1 text-sm"
              />
            </label>
            <button
              type="button"
              onClick={() => start.mutate()}
              disabled={busy}
              className="mt-2 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('support.hold.start')}
            </button>
          </>
        )}
        {(start.isError || end.isError) && (
          <p className="mt-2 text-sm text-red-700">{t('common.requestFailed')}</p>
        )}
      </div>
    </section>
  );
};

/** What the list's filter offers (0139 T7 (b)). */
type TenantFilter = 'all' | 'unused' | 'closed';

/**
 * Why an OPEN organisation reads as not in use, from the counts the list has
 * (managed migration 0060): nobody signed in, or nothing connected and no
 * migration. Empty for one in use, and for one that is not open: a closed
 * organisation's question is when it goes, not whether anybody uses it.
 */
function notInUse(tenant: SupportTenant): OperatorScreenKey[] {
  if (tenant.tenant_status !== 'active') return [];
  const why: OperatorScreenKey[] = [];
  if (asCount(tenant.member_count) === 0) why.push('support.unused.nobody');
  if (asCount(tenant.connection_count) === 0 && asCount(tenant.migration_count) === 0) {
    why.push('support.unused.nothing');
  }
  return why;
}

/**
 * THE ALPHA'S OVERVIEW (workplan 0177 D17, §20.4). The owner, 2026-11-26:
 * *"(refuse a 51st): no, ik will count. But you add oversight on the operator
 * support page."* Nothing refuses the owner's own yes, so the owner keeps
 * count, and Support's first screen shows the three counts Gifts shows: the
 * people the owner let in and the people let in by a recommendation, each
 * against its number, and the cards not used yet. Read from the same answer
 * as Gifts and the queue (`GET /api/gifts/operator`), so no two screens can
 * disagree, and not a support read, so it writes nothing into the log. It
 * holds numbers and no names: the queue lists each request, and this screen
 * each organisation. At a number and past it a line stands out, in words too
 * (`CeilingLine`). Nothing is drawn until the answer is there, and an answer
 * that cannot be read leaves it out: Gifts says why.
 */
const AlphaOverview: React.FC = () => {
  const t = useOperatorT();
  const alpha = useQuery({ queryKey: ['gifts', 'operator'], queryFn: listAllGifts }).data?.alpha;
  if (!alpha) return null;
  const [before = '', after = ''] = t('support.alpha.line').split('{gifts}');
  return (
    <section aria-labelledby="support-alpha" className="mb-4 rounded-md border border-gray-200 bg-white p-3 text-sm">
      <h2 id="support-alpha" className="mb-2 font-semibold text-gray-900">
        {t('support.alpha.title')}
      </h2>
      <div className="space-y-1">
        <CeilingLine words={t('gifts.count.byOwner', { n: alpha.byOwner, max: alpha.ownerCeiling })} n={alpha.byOwner} max={alpha.ownerCeiling} />
        <CeilingLine
          words={t('gifts.count.byRecommendation', { n: alpha.byRecommendation, max: alpha.recommendationCeiling })}
          n={alpha.byRecommendation}
          max={alpha.recommendationCeiling}
        />
        <p className="text-gray-900">{t('gifts.count.unused', { n: alpha.unusedGifts })}</p>
      </div>
      <p className="mt-2 text-gray-700">
        {before}
        <Link to="/gifts" className="text-blue-700 underline hover:no-underline">
          {t('nav.gifts')}
        </Link>
        {after}
      </p>
    </section>
  );
};

export const SupportTenants: React.FC = () => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  const { locale } = useLocale();
  // A page at a time (workplan 0006 §P): the first as the screen always
  // showed it, and *Show more* for each next one, which the log records as
  // its own read.
  const query = useInfiniteQuery({
    queryKey: ['support', 'tenants'],
    queryFn: ({ pageParam }) => listSupportTenants(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
    ...ONCE,
  });
  // Filtered here, from the pages already read: a filter that asked the API
  // again would write a read into the log for each choice. So the counts in
  // the filter are of the organisations shown so far.
  const [filter, setFilter] = React.useState<TenantFilter>('all');

  const tenants: SupportTenant[] = query.data?.pages.flatMap((page) => page.tenants) ?? [];
  const unused = tenants.filter((tenant) => notInUse(tenant).length > 0);
  const closed = tenants.filter((tenant) => tenant.tenant_status !== 'active');
  const shown = filter === 'unused' ? unused : filter === 'closed' ? closed : tenants;
  // The day, so the columns stay narrow, and the time in small print under
  // it: it was a hover text, which a phone does not show (0145 T7 (b)).
  const dayOf = (iso: string) => formatDateTime(iso, locale, { timeStyle: undefined });

  return (
    <div>
      <Heading title={t('support.heading')} />
      <Disclosure />
      <Hint className="mb-4" text={t('support.metadataOnly')} why={t('support.metadataOnly.why')} />

      <AlphaOverview />

      {/* The website's visits a day, today so far among them, and the
          service's own counts (workplans 0183 and 0184; the owner,
          2026-12-21). Counts only, and no read the log records: they are of
          nobody. */}
      <SupportNumbers />

      {/* The three screens that read across every organisation, as buttons
          under a heading of their own, as the hold and the search stand. The
          owner, 2026-12-06, of the plain links that stood here: "I lacks
          buttons; the log, invoice and money give back are plain links.
          Please fit in the UX." Each is a link still, drawn as a button: it
          opens a screen, and a screen reader says so. */}
      <section aria-labelledby="support-records" className="mb-6">
        <h2 id="support-records" className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
          {t('support.records.heading')}
        </h2>
        <div className="flex flex-wrap gap-2 text-sm">
          {/* The log (0129 T2), across every organisation. Each organisation's
              and each migration's own page opens it filtered to them. */}
          <Link to="/support/log" className={OPENS_A_SCREEN}>
            <ScrollText className="h-4 w-4" aria-hidden="true" />
            {t('support.log.link')}
          </Link>
          {/* Reachable from here because it is reachable from nowhere else:
              the organisations it concerns have been erased, so no tenant row
              leads to it. A screen nobody can navigate to is the gap this
              closed. */}
          <Link to="/support/retained-invoices" className={OPENS_A_SCREEN}>
            <ReceiptText className="h-4 w-4" aria-hidden="true" />
            {t('support.retained.link')}
          </Link>
          {/* What the hourly invoice push asks the operator to give back by
              hand, or watch (0111; the owner, 2026-10-11). Its mail says to
              look here. */}
          <Link to="/support/money-to-give-back" className={OPENS_A_SCREEN}>
            <HandCoins className="h-4 w-4" aria-hidden="true" />
            {t('support.money.link')}
          </Link>
        </div>
      </section>

      <PlatformHold />

      <FindAPerson />

      {/* The organisations, under a heading of their own, and with them what
          is said while they load, when they cannot be read, and when there are
          none: that sentence stood above the hold, far from the list it is
          about. */}
      <h2 id="support-organisations" className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t('support.organisations.heading')}
      </h2>

      {query.isLoading && <p className="text-sm text-gray-500">{t('common.loading')}</p>}
      {query.isError && <p className="text-sm text-red-700">{t('common.requestFailed')}</p>}

      {!query.isLoading && !query.isError && tenants.length === 0 && (
        <p className="text-sm text-gray-500">{t('support.noOrganisations')}</p>
      )}

      {tenants.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="support-filter" className="text-gray-600">
            {t('support.filter.label')}
          </label>
          <select
            id="support-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value as TenantFilter)}
            className="rounded-md border border-gray-300 bg-white px-2 py-1 text-gray-900"
          >
            <option value="all">{t('support.filter.all', { count: tenants.length })}</option>
            <option value="unused">{t('support.filter.unused', { count: unused.length })}</option>
            <option value="closed">{t('support.filter.closed', { count: closed.length })}</option>
          </select>
        </div>
      )}
      {tenants.length > 0 && filter === 'unused' && (
        <p className="mb-2 text-sm text-gray-600">{t('support.filter.unused.why')}</p>
      )}
      {tenants.length > 0 && shown.length === 0 && (
        <p className="text-sm text-gray-500">{t('support.filter.none')}</p>
      )}

      {shown.length > 0 && (
        <div
          className="overflow-x-auto rounded-md border border-gray-200 bg-white"
          tabIndex={0}
          role="region"
          aria-labelledby="support-organisations"
        >
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">{t('support.col.organisation')}</th>
                <th className="px-3 py-2">{t('support.col.status')}</th>
                <th className="px-3 py-2">{t('support.col.joined')}</th>
                <th className="px-3 py-2">{t('support.col.people')}</th>
                <th className="px-3 py-2">{t('support.col.connections')}</th>
                <th className="px-3 py-2">{t('support.col.migrations')}</th>
                <th className="px-3 py-2">{t('support.col.lastPass')}</th>
                <th className="px-3 py-2">{t('support.col.failing')}</th>
                <th className="px-3 py-2">{t('support.col.waiting')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map((tenant) => {
                const failing = asCount(tenant.failing_domain_count);
                const waiting = asCount(tenant.pending_decision_count);
                const why = notInUse(tenant);
                return (
                  <tr key={tenant.tenant_id}>
                    <td className="px-3 py-2">
                      <Link
                        to={`/support/tenants/${tenant.tenant_id}`}
                        className="text-blue-700 hover:underline"
                      >
                        {tenant.tenant_name}
                      </Link>
                      {/* Held on its own (0143 T2d): the one state in which
                          nothing of theirs runs and nothing is wrong with it,
                          which no other column says. */}
                      {tenant.held_since && (
                        <span
                          data-held-badge
                          className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900"
                        >
                          {t('support.ownHold.badge')}
                        </span>
                      )}
                      {why.length > 0 && (
                        <span className="mt-0.5 block text-xs text-amber-800">
                          {why.map((key) => t(key)).join(' · ')}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-gray-600">
                      {tenant.tenant_status}
                      {tenant.purge_after && (
                        <span className="block whitespace-nowrap text-xs text-gray-500">
                          {t('support.status.erasedAfter', { day: dateTime(tenant.purge_after) })}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">
                      {dayOf(tenant.joined_at)}
                      <span className="block text-xs text-gray-500">{formatTime(tenant.joined_at, locale)}</span>
                    </td>
                    <td className="px-3 py-2 text-gray-600">{asCount(tenant.member_count)}</td>
                    <td className="px-3 py-2 text-gray-600">{asCount(tenant.connection_count)}</td>
                    <td className="px-3 py-2 text-gray-600">{asCount(tenant.migration_count)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-gray-600">
                      {tenant.last_pass_at ? (
                        <>
                          {dayOf(tenant.last_pass_at)}
                          <span className="block text-xs text-gray-500">{formatTime(tenant.last_pass_at, locale)}</span>
                        </>
                      ) : (
                        t('support.never')
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {failing > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 text-red-700">
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                          {failing}
                        </span>
                      ) : (
                        <span className="text-gray-500">0</span>
                      )}
                    </td>
                    {/* Failing and waiting are opposite support conversations
                        (workplan 0110 T5), which is why they are two columns
                        and not one "needs attention" number: a migration
                        stopped on a decision is not broken, it is waiting for
                        somebody who probably does not know it. */}
                    <td className="px-3 py-2">
                      {waiting > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-amber-800">
                          <Clock className="h-4 w-4" aria-hidden="true" />
                          {waiting}
                        </span>
                      ) : (
                        <span className="text-gray-500">0</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ShowMore query={query} />
    </div>
  );
};

/* ------------------------------------------------------------------ level 2 */

/**
 * `decided_by` is a closed vocabulary from the API; mapped to keys the same
 * way `FAILURE_KEY` maps categories, so `t()` stays typed over literal keys.
 */
const DECIDED_KEY = {
  paths: 'support.usage.decidedBy.paths',
  data: 'support.usage.decidedBy.data',
  both: 'support.usage.decidedBy.both',
} as const;

/**
 * The tier the month has earned so far, with its evidence (0109 T4 surfaced).
 *
 * Rendered exactly as the API derived it — this component adds no arithmetic,
 * because the point of the surface is to see what the INVOICE will see, and a
 * screen that recomputed would be a second copy that could drift. The state
 * tokens in the breakdown are product vocabulary, rendered raw like every
 * lifecycle and status column on these screens.
 */
const TenantUsage: React.FC<{ usage: SupportTenantUsage }> = ({ usage }) => {
  const t = useOperatorT();
  const { dateTime, number, currency } = useFormatters();
  const byState = Object.entries(usage.paths_by_state).sort(([a], [b]) => a.localeCompare(b));
  return (
    <Section title={t('support.usage')} empty="" rows={1}>
      <div className="px-3 py-2 text-sm">
        <p className="mb-1">
          <span className="font-medium text-gray-900">
            {usage.tier ? usage.tier.name : t('support.usage.beyondTable')}
          </span>
          {usage.tier && (
            <span className="text-gray-600">
              {' '}
              ·{' '}
              {usage.tier.monthly_cents === 0 && usage.tier.annual_cents === 0
                ? t('support.usage.free')
                : `${currency(usage.tier.monthly_cents, 'EUR')} ${t('support.usage.perMonth')}`}
            </span>
          )}
        </p>
        <p className="mb-3 text-gray-600">{t(DECIDED_KEY[usage.decided_by])}</p>
        <table className="min-w-full text-sm">
          <tbody className="divide-y divide-gray-100">
            <tr>
              <td className="py-1 pr-3 text-gray-500">{t('support.usage.peak')}</td>
              <td className="py-1 text-gray-900">
                {usage.recorded_peak_at ? (
                  <>
                    {usage.recorded_peak_paths}
                    <span className="text-gray-500"> — {dateTime(usage.recorded_peak_at)}</span>
                  </>
                ) : (
                  <span className="text-gray-500">{t('support.usage.noPeak')}</span>
                )}
              </td>
            </tr>
            <tr>
              <td className="py-1 pr-3 text-gray-500">{t('support.usage.now')}</td>
              <td className="py-1 text-gray-900">
                {usage.paths_now}
                {byState.length > 0 && (
                  <span className="text-gray-500">
                    {' '}
                    ({byState.map(([state, n]) => `${state} ${n}`).join(' · ')})
                  </span>
                )}
              </td>
            </tr>
            <tr>
              <td className="py-1 pr-3 text-gray-500">{t('support.usage.data')}</td>
              <td className="py-1 text-gray-900">{number(usage.evidence.gb_moved)} GB</td>
            </tr>
          </tbody>
        </table>
        <Hint className="mt-2" text={t('support.usage.note')} why={t('support.usage.why')} />
      </div>
    </Section>
  );
};

/**
 * WHO MAY ACT ON THIS ORGANISATION, and the way through to their account.
 *
 * The account-level things — a password nobody can reset, a second factor lost
 * with a phone, an account to disable — are the identity provider's job and
 * never Ownpace's (ADR-0042). So this does not offer to change anything: it
 * says who is there, and links to where the change is actually made.
 *
 * THE LINK IS CONFIGURATION, and absent is an ordinary answer. A deployment
 * that has not set `VITE_IDP_CONSOLE_USER_URL` renders the address as plain
 * text — no link and no broken one — which is the appliance, a stack
 * mid-upgrade, and any provider whose console is not addressable per user.
 *
 * `rel="noreferrer"` with `target="_blank"`: this leaves the product for an
 * administrative console, and the page it lands on has no business being
 * handed a window handle or the address it came from.
 */
/**
 * An address that is a way through to the account, and says so when it is not.
 *
 * ONE COMPONENT, because there are two places a person is shown — an
 * organisation's own list and a search across all of them — and the recording
 * must not depend on which one somebody used. The first version of this had the
 * anchor written out twice; the second would have had the log written in one of
 * them.
 *
 * `target="_blank"` is what makes the click safe to record: the page is not
 * navigating, so an ordinary request finishes normally and nothing has to
 * survive an unload. `rel="noreferrer"` because the page it lands on has no
 * business being handed a window handle or the address it came from.
 */
const PersonLink: React.FC<{ tenantId: string; userId: string; email: string }> = ({
  tenantId,
  userId,
  email,
}) => {
  const t = useOperatorT();
  // Where the link opens, as its description rather than its name: the name
  // stays the address an operator reads out (0145 T7 (b)).
  const opensWhere = React.useId();
  const href = idpConsoleUserUrl(userId);
  if (!href) {
    // THREE reasons there is no link, and they are not the same answer. A
    // deployment with no console configured is a SETTING and says nothing here,
    // because there is nothing about the PERSON to say. Somebody who has not
    // signed in yet is a fact that changes by itself when they arrive. A demo
    // fixture is a fact that never changes, because there is no person. All
    // three render as plain text — there is nowhere to send anybody — but an
    // operator who reads an address they cannot click should not have to guess
    // whether the product is broken, and "not yet" beside a seeded row would be
    // the wrong answer rather than no answer.
    const local = localSubjectKind(userId);
    if (local !== null) {
      // Why it is not a link, said under it: it was a hover text (0145 T7 (b)).
      return (
        <span className="text-gray-500">
          {email}
          <span className="block text-xs">{t(local === 'pending' ? 'support.notArrivedYet' : 'support.seededDemoAccount')}</span>
        </span>
      );
    }
    return <>{email}</>;
  }
  // Where it opens, for every reader: an icon to see, and a description to
  // hear. It was a hover text (0145 T7 (b)).
  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="text-blue-700 hover:underline"
        aria-describedby={opensWhere}
        onClick={() => recordPersonOpened(tenantId, userId)}
      >
        {email}
        <ExternalLink className="ml-1 inline h-3 w-3 align-baseline" aria-hidden="true" />
      </a>
      {/* Hidden, and still the link's description: a screen reader says it
          with the link, and not a second time as text after it. */}
      <span id={opensWhere} hidden>
        {t('support.openAtProvider')}
      </span>
    </>
  );
};

const People: React.FC<{ tenantId: string; members: ReadonlyArray<SupportTenantMember> }> = ({
  tenantId,
  members,
}) => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  return (
    <Section title={t('support.people')} empty={t('support.noPeople')} rows={members.length}>
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="px-3 py-2">{t('support.col.email')}</th>
            <th className="px-3 py-2">{t('support.col.role')}</th>
            <th className="px-3 py-2">{t('support.col.status')}</th>
            <th className="px-3 py-2">{t('support.col.joined')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {members.map((m) => {
            return (
              <tr key={m.user_id}>
                <td className="px-3 py-2">
                  <PersonLink tenantId={tenantId} userId={m.user_id} email={m.email} />
                </td>
                <td className="px-3 py-2 text-gray-600">{m.role}</td>
                <td className="px-3 py-2 text-gray-600">{m.status}</td>
                <td className="px-3 py-2 text-gray-600">
                  {m.joined_at ? dateTime(m.joined_at) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
};

/**
 * The number the customer quotes from their own Billing page or PDF, kept
 * whole on one line (a number broken at a hyphen is a different-looking
 * number), and a credit note said as one. A draft has no number yet, nor has
 * an invoice from before the books.
 */
const InvoiceNumber: React.FC<{ invoice: SupportInvoice }> = ({ invoice }) => {
  const t = useOperatorT();
  if (!invoice.invoice_number) return <>—</>;
  const number = <span className="whitespace-nowrap">{invoice.invoice_number}</span>;
  if (invoice.kind !== 'credit_note') return number;
  // The sentence's own words around the number, which alone does not wrap.
  const [before = '', after = ''] = t('support.invoice.creditNote', { number: '\u0000' }).split('\u0000');
  return (
    <>
      {before}
      {number}
      {after}
    </>
  );
};

export const SupportTenantDetail: React.FC = () => {
  const t = useOperatorT();
  const { dateTime, day, currency } = useFormatters();
  const client = useQueryClient();
  const { tenantId } = useParams<{ tenantId: string }>();
  const query = useQuery({
    queryKey: ['support', 'tenant', tenantId],
    queryFn: () => getSupportTenant(tenantId as string),
    enabled: Boolean(tenantId),
    retry: false,
    ...ONCE,
  });

  const back = { to: '/support', label: t('support.back') };

  if (query.isLoading) {
    return (
      <div>
        <Heading title={t('support.heading')} back={back} />
        <p className="text-sm text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }
  if (query.isError || !query.data) {
    // A 404 and "you may not see this" are the same answer on purpose, so the
    // screen says the same thing for both. Telling them apart here would undo
    // the reason the API refuses to.
    return (
      <div>
        <Heading title={t('support.heading')} back={back} />
        <p className="text-sm text-gray-500">{t('support.notFound')}</p>
      </div>
    );
  }

  const { tenant, connections, migrations, invoices, usage, members, addressChanges, correspondents } = query.data;

  return (
    <div>
      <Heading title={tenant.tenant_name} back={back} />
      <Disclosure />
      <p className="mb-4 text-sm text-gray-600">
        {t('support.joinedOn')} {dateTime(tenant.joined_at)} · {tenant.tenant_status}
      </p>
      {/* First among what is said of it: everything below reads as an
          organisation whose copying died, unless this is read before it. */}
      {tenant.held_since && (
        <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-held-line>
          {t('support.ownHold.line', { since: dateTime(tenant.held_since) })}
        </p>
      )}
      <p className="mb-4 text-sm">
        <Link
          to={`/support/log?tenantId=${tenant.tenant_id}`}
          className="text-blue-700 hover:underline"
        >
          {t('support.log.forOrganisation')}
        </Link>
      </p>
      {/* Said as a sentence rather than left as a number in a table: the
          operator's next action differs, and "there are two things waiting for
          you on your decisions screen" is the first sentence of that call. */}
      <p className="mb-4 text-sm text-gray-600">
        {asCount(tenant.pending_decision_count) > 0
          ? t('support.waiting.some', { count: asCount(tenant.pending_decision_count) })
          : t('support.waiting.none')}
      </p>

      <Section
        title={t('support.connections')}
        empty={t('support.noConnections')}
        rows={connections.length}
      >
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2">{t('support.col.name')}</th>
              <th className="px-3 py-2">{t('support.col.role')}</th>
              <th className="px-3 py-2">{t('support.col.kind')}</th>
              <th className="px-3 py-2">{t('support.col.status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {connections.map((c) => (
              <tr key={c.connection_id}>
                <td className="px-3 py-2">{c.display_name ?? '—'}</td>
                <td className="px-3 py-2 text-gray-600">{c.role}</td>
                <td className="px-3 py-2 text-gray-600">{c.kind}</td>{/* kind-exempt: the operator's support view names the stored kind */}
                <td className="px-3 py-2 text-gray-600">{c.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <People tenantId={tenant.tenant_id} members={members} />

      <Section
        title={t('support.migrations')}
        empty={t('support.noMigrations')}
        rows={migrations.length}
      >
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2">{t('support.col.name')}</th>
              <th className="px-3 py-2">{t('support.col.lifecycle')}</th>
              <th className="px-3 py-2">{t('support.col.mode')}</th>
              <th className="px-3 py-2">{t('support.col.updated')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {migrations.map((m) => (
              <tr key={m.mapping_id}>
                <td className="px-3 py-2">
                  <Link
                    to={`/support/migrations/${m.mapping_id}`}
                    className="text-blue-700 hover:underline"
                  >
                    {m.name ?? m.mapping_id}
                  </Link>
                  {/* A test migration (workplan 0162 T1): its own marker, never its
                      organisation's. The marker itself is on the migration's own
                      page, one click on, not in a hover text (0145 T7 (b)). */}
                  {m.test_marker && (
                    <span
                      data-test-badge
                      className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900"
                    >
                      {t('support.test.badge')}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-gray-600">{m.lifecycle}</td>
                <td className="px-3 py-2 text-gray-600">{m.mode ?? '—'}</td>
                <td className="px-3 py-2 text-gray-600">{dateTime(m.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {usage && <TenantUsage usage={usage} />}

      {/* Their address changes, counted and never named (workplan 0168 D7):
          helping a family needs only how many, and how many are confirmed. */}
      {addressChanges && (
        <Section title={t('support.addressChanges')} empty={t('support.addressChanges.none')} rows={addressChanges.rows}>
          <p className="px-3 py-2 text-sm text-gray-700" data-address-change-counts>
            {t('support.addressChanges.counts', { rows: addressChanges.rows, confirmed: addressChanges.confirmed })}
          </p>
        </Section>
      )}

      {/* Their lists of who writes to a mailbox, counted and never named
          (workplan 0188 D4): only the person whose mailbox it is sees who. */}
      {correspondents && (
        <Section title={t('support.correspondents')} empty={t('support.correspondents.none')} rows={correspondents.lists}>
          <p className="px-3 py-2 text-sm text-gray-700" data-correspondent-counts>
            {t('support.correspondents.counts', { lists: correspondents.lists, senders: correspondents.senders })}
          </p>
        </Section>
      )}

      <Platform />
      <Section title={t('support.invoices')} empty={t('support.noInvoices')} rows={invoices.length}>
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            {/* What a call needs first: the number the customer quotes, then
                where it stands and what it is for. The period comes last, so
                on a phone it is the column that scrolls. */}
            <tr>
              <th className="px-3 py-2">{t('support.col.number')}</th>
              <th className="px-3 py-2">{t('support.col.status')}</th>
              <th className="px-3 py-2">{t('support.col.total')}</th>
              <th className="px-3 py-2">{t('support.col.period')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {invoices.map((i) => (
              <tr key={i.invoice_id}>
                <td className="px-3 py-2 text-gray-900">
                  <InvoiceNumber invoice={i} />
                </td>
                <td className="px-3 py-2 text-gray-600">{i.status}</td>
                {/* `total` is cents, as every money column holds it. */}
                <td className="whitespace-nowrap px-3 py-2 text-gray-600">{currency(Number(i.total), i.currency)}</td>
                {/* The days as the customer's Billing page says them; each day
                    stays on one line, so the period breaks only at the dash. */}
                <td className="px-3 py-2">
                  <span className="whitespace-nowrap">{day(i.period_start)} –</span>{' '}
                  <span className="whitespace-nowrap">{day(i.period_end)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {/* Keyed by the organisation, so what was typed for one, or what its
          close answered, is never shown on the next: the route keeps this page
          mounted from one organisation to another. One key over the three
          sections: siblings given the same key are one child to React, which
          then keeps the old one of them on the page beside the new. */}
      <React.Fragment key={tenant.tenant_id}>
        <OrganisationHoldCard tenant={tenant} readBack={() => readTheChangeBack(client, tenant.tenant_id)} />
        <TestOrganisation tenant={tenant} />
        <Closure tenant={tenant} />
      </React.Fragment>
    </div>
  );
};

/* ------------------------------------------------------- a test organisation */

/**
 * MARKING AN ORGANISATION AS A TEST, FROM ITS PAGE (workplan 0162 T1, §3; the
 * owner's §2 (b); ADR-0053).
 *
 * Built as the close and the reopen below are: the API decides who may (a
 * subject who is not an appointed operator gets "not found", and this section
 * is only reached from a page the same rule already served), the press is
 * armed and then confirmed, and the page reads the organisation again after
 * it. A refusal is the API's own sentence, shown as it says it: while the
 * organisation holds a migration it can be neither marked nor unmarked.
 *
 * The marker is offered, not assumed: the field starts at `[Ownpace-test]`
 * (`DEFAULT_TEST_MARKER`), or at the organisation's own marker, and the API
 * requires one and fills in none. The field sets no length of its own: the
 * API counts the marker once trimmed, by code point, and is the judge.
 *
 * An organisation that is not open is neither marked nor unmarked, as it is
 * neither closed nor reopened twice: the section says what it is, and offers
 * nothing.
 */
const TestOrganisation: React.FC<{ tenant: SupportTenant }> = ({ tenant }) => {
  const t = useOperatorT();
  const client = useQueryClient();
  const current = tenant.test_marker ?? null;
  const [marker, setMarker] = React.useState(current ?? DEFAULT_TEST_MARKER);
  const [armed, setArmed] = React.useState<'mark' | 'unmark' | null>(null);
  const [said, setSaid] = React.useState<string | null>(null);
  const mark = useMutation({
    mutationFn: () => setSupportTestMarker(tenant.tenant_id, marker.trim()),
    onSuccess: async (answer) => {
      setArmed(null);
      setSaid(
        answer.unchanged
          ? t('support.test.unchanged', { marker: answer.testMarker })
          : t('support.test.done', { marker: answer.testMarker }),
      );
      await readTheChangeBack(client, tenant.tenant_id);
    },
  });
  const unmark = useMutation({
    mutationFn: () => clearSupportTestMarker(tenant.tenant_id),
    onSuccess: async () => {
      setArmed(null);
      setMarker(DEFAULT_TEST_MARKER);
      setSaid(t('support.test.undone'));
      await readTheChangeBack(client, tenant.tenant_id);
    },
  });
  const pending = mark.isPending || unmark.isPending;
  const typed = marker.trim();
  const open = tenant.tenant_status === 'active';
  return (
    <section className="mb-6 rounded-md border border-amber-200 bg-white p-4" aria-labelledby="support-test-title">
      <h2 id="support-test-title" className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
        {t('support.test.title')}
      </h2>
      {said && (
        <p role="status" className="mb-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-gray-900">
          {said}
        </p>
      )}
      <div className="text-sm">
        <p className="mb-2 text-gray-700">{t('support.test.intro')}</p>
        <p className="mb-3 text-gray-600">{t('support.test.when')}</p>
        {current ? (
          <p className="mb-3 text-gray-900">
            {t('support.test.is')} <code className="rounded bg-amber-50 px-1 font-mono">{current}</code>
          </p>
        ) : (
          <p className="mb-3 text-gray-900">{t('support.test.isNot')}</p>
        )}
        {open ? (
          <>
            <label className="mb-3 block">
              <span className="block font-medium text-gray-900">{t('support.test.marker')}</span>
              <span className="block text-gray-600">{t('support.test.marker.hint')}</span>
              <input
                type="text"
                value={marker}
                disabled={armed !== null}
                onChange={(e) => setMarker(e.target.value)}
                className="mt-1 w-full max-w-md rounded-md border border-gray-300 px-2 py-1 font-mono"
              />
            </label>
            {armed === null ? (
              <span className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={typed === '' || typed === current}
                  onClick={() => {
                    setSaid(null);
                    setArmed('mark');
                  }}
                  className="rounded-md border border-amber-300 px-3 py-1 text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                >
                  {current ? t('support.test.change') : t('support.test.arm')}
                </button>
                {current && (
                  <button
                    type="button"
                    onClick={() => {
                      setSaid(null);
                      setArmed('unmark');
                    }}
                    className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
                  >
                    {t('support.test.unarm')}
                  </button>
                )}
              </span>
            ) : (
              <div className="rounded-md bg-amber-50 p-3">
                <p className="mb-2 font-medium text-gray-900">
                  {armed === 'mark'
                    ? t('support.test.confirm', { name: tenant.tenant_name, marker: typed })
                    : t('support.test.unconfirm', { name: tenant.tenant_name })}
                </p>
                <span className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => (armed === 'mark' ? mark.mutate() : unmark.mutate())}
                    className="rounded-md bg-amber-600 px-3 py-1 text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {armed === 'mark' ? t('support.test.yes') : t('support.test.unyes')}
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setArmed(null)}
                    className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
                  >
                    {t('common.cancel')}
                  </button>
                </span>
              </div>
            )}
            {mark.isError && (
              <p role="alert" className="mt-2 text-red-700">
                {t('support.test.failed', { message: serverMessage(mark.error) })}
              </p>
            )}
            {unmark.isError && (
              <p role="alert" className="mt-2 text-red-700">
                {t('support.test.unfailed', { message: serverMessage(unmark.error) })}
              </p>
            )}
          </>
        ) : (
          <p className="text-gray-600">{t('support.test.notOpen')}</p>
        )}
      </div>
    </section>
  );
};

/* -------------------------------------------------------------- the close */

/** The longest reference the API keeps on the audit row (`REFERENCE_MAX`, `close-account.ts`). */
const REFERENCE_MAX = 200;

/**
 * After a close, a reopen, a hold or its lift: the page reads again, and the
 * list is dropped so that it is read afresh when next opened. Invalidating it
 * would not do: the list never refetches on mount (`ONCE`), so an invalidated
 * list would come back showing the organisation as it was.
 */
async function readTheChangeBack(client: QueryClient, tenantId: string): Promise<void> {
  client.removeQueries({ queryKey: ['support', 'tenants'], exact: true });
  await client.invalidateQueries({ queryKey: ['support', 'tenant', tenantId] });
}

/**
 * CLOSING AN ORGANISATION FROM ITS PAGE (workplan 0139 T7 (b)).
 *
 * The close `operator.sh close` makes, through the same function on the API
 * (`closeAccount`): for somebody who asked us to end their account rather than
 * press Close themselves (0144 T8, `CloseOrganisation`), or an organisation
 * nobody uses. The API decides who may: a subject who is not an
 * operator gets "not found", and this section is only reached from a page the
 * same rule already served.
 *
 * Arming, as the money mark and the owner's own screen do (0144 T8): choose a
 * window, name the request, press Close, then confirm. A window of 0 cannot be
 * undone, so its confirmation also asks for the organisation's name.
 *
 * The answer is the close's own, kept on screen after the page reads the
 * organisation again: both dates, and what to tell them, in English and in
 * Dutch, from the same sentences the owner's Close answers with.
 */
const Closure: React.FC<{ tenant: SupportTenant }> = ({ tenant }) => {
  const t = useOperatorT();
  const [answer, setAnswer] = React.useState<SupportClosedAccount | null>(null);
  return (
    <section className="mb-6 rounded-md border border-red-200 bg-white p-4" aria-labelledby="support-close-title">
      <h2
        id="support-close-title"
        className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500"
      >
        {t('support.close.title')}
      </h2>
      {answer && <ClosedAnswer answer={answer} />}
      {tenant.tenant_status === 'active' ? (
        <CloseForm tenant={tenant} onClosed={setAnswer} />
      ) : tenant.tenant_status === 'closed' ? (
        <ClosedState tenant={tenant} onReopened={() => setAnswer(null)} />
      ) : (
        <p className="text-sm text-gray-600">{t('support.closed.erasing')}</p>
      )}
    </section>
  );
};

const CloseForm: React.FC<{
  tenant: SupportTenant;
  onClosed: (answer: SupportClosedAccount) => void;
}> = ({ tenant, onClosed }) => {
  const t = useOperatorT();
  const client = useQueryClient();
  const [windowDays, setWindowDays] = React.useState<CloseWindowDays | null>(null);
  const [reference, setReference] = React.useState('');
  const [armed, setArmed] = React.useState(false);
  const [typed, setTyped] = React.useState('');
  const close = useMutation({
    mutationFn: (days: CloseWindowDays) =>
      closeSupportTenant(tenant.tenant_id, { windowDays: days, reference: reference.trim() }),
    onSuccess: async (answer) => {
      onClosed(answer);
      setArmed(false);
      setTyped('');
      await readTheChangeBack(client, tenant.tenant_id);
    },
  });
  const ready = windowDays !== null && reference.trim() !== '';
  const confirmed = windowDays !== 0 || typed.trim() === tenant.tenant_name.trim();
  return (
    <div className="text-sm">
      <p className="mb-2 text-gray-700">{t('support.close.intro')}</p>
      <p className="mb-3 text-gray-600">{t('support.close.effect')}</p>
      <fieldset className="mb-3" disabled={armed}>
        <legend className="mb-1 font-medium text-gray-900">{t('support.close.window')}</legend>
        {CLOSE_WINDOWS_DAYS.map((days) => (
          <label key={days} className="flex items-start gap-2 py-0.5 text-gray-700">
            <input
              type="radio"
              name="support-close-window"
              value={days}
              checked={windowDays === days}
              onChange={() => setWindowDays(days)}
              className="mt-1"
            />
            <span>{days === 0 ? t('support.close.window.0') : t('support.close.window.n', { days })}</span>
          </label>
        ))}
      </fieldset>
      <label className="mb-3 block">
        <span className="block font-medium text-gray-900">{t('support.close.reference')}</span>
        <span className="block text-gray-600">{t('support.close.reference.hint')}</span>
        <input
          type="text"
          value={reference}
          maxLength={REFERENCE_MAX}
          disabled={armed}
          onChange={(e) => setReference(e.target.value)}
          className="mt-1 w-full max-w-md rounded-md border border-gray-300 px-2 py-1"
        />
      </label>
      {!armed ? (
        <button
          type="button"
          disabled={!ready}
          onClick={() => setArmed(true)}
          className="rounded-md border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50 disabled:opacity-50"
        >
          {t('support.close.arm')}
        </button>
      ) : (
        <div className="rounded-md bg-red-50 p-3">
          <p className="mb-2 font-medium text-red-900">
            {windowDays === 0
              ? t('support.close.confirm.0', { name: tenant.tenant_name })
              : t('support.close.confirm', { name: tenant.tenant_name, days: windowDays ?? '' })}
          </p>
          {windowDays === 0 && (
            <label className="mb-2 block">
              <span className="block text-red-900">{t('support.close.typeName')}</span>
              <input
                type="text"
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
                className="mt-1 w-full max-w-md rounded-md border border-red-300 px-2 py-1"
              />
            </label>
          )}
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!confirmed || close.isPending}
              onClick={() => windowDays !== null && close.mutate(windowDays)}
              className="rounded-md bg-red-600 px-3 py-1 text-white hover:bg-red-700 disabled:opacity-50"
            >
              {t('support.close.yes')}
            </button>
            <button
              type="button"
              disabled={close.isPending}
              onClick={() => {
                setArmed(false);
                setTyped('');
              }}
              className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
            >
              {t('common.cancel')}
            </button>
          </span>
        </div>
      )}
      {close.isError && (
        <p role="alert" className="mt-2 text-red-700">
          {t('support.close.failed', { message: serverMessage(close.error) })}
        </p>
      )}
    </div>
  );
};

/** What the close answered: the dates, whether its people were mailed, and the sentences, in both languages. */
const ClosedAnswer: React.FC<{ answer: SupportClosedAccount }> = ({ answer }) => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  return (
    <div role="status" className="mb-4 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-gray-900">
      <p className="font-medium">{t('support.close.done')}</p>
      <p>{t('support.close.done.purge', { when: dateTime(answer.purgeAfter) })}</p>
      <p>{t('support.close.done.backups', { when: dateTime(answer.backupsExpireAt) })}</p>
      <p>
        {answer.canReopenUntil
          ? t('support.close.done.reopen', { when: dateTime(answer.canReopenUntil) })
          : t('support.close.done.final')}
      </p>
      <p>{t('support.close.done.passes', { count: answer.passesStopped })}</p>
      <h3 className="mt-3 font-medium">{t(answer.notified === 'sent' ? 'support.close.told' : 'support.close.tell')}</h3>
      {/* Whether it is still the operator's to do (0189 T22). */}
      {answer.notified !== undefined && <p>{t(`support.close.mailed.${answer.notified}`)}</p>}
      {(['en', 'nl'] as const).map((language) => (
        <div key={language} className="mt-2">
          <p className="text-gray-600">
            {t(language === 'en' ? 'support.close.tell.en' : 'support.close.tell.nl')}
          </p>
          {/* Their words, in their language, which a screen reader on this
              English page should read as that language. */}
          <div lang={language}>
            <p>{answer.erasureCompletesText[language]}</p>
            {answer.outlivingAccess[language].length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {answer.outlivingAccess[language].map((access) => (
                  <li key={access.heading}>
                    <span className="font-medium">{access.heading}</span>: {access.body} ({access.where})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ))}
      <p className="mt-3 text-gray-600">{t('support.close.idp')}</p>
    </div>
  );
};

/**
 * A closed organisation: when, until when, and the Reopen while the window is
 * open. The window is read from the clock here only to decide whether to
 * offer the reopen; the API decides whether it happens (`reopenTenant`).
 */
const ClosedState: React.FC<{ tenant: SupportTenant; onReopened: () => void }> = ({
  tenant,
  onReopened,
}) => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  const reopenable = tenant.purge_after !== null && Date.parse(tenant.purge_after) > Date.now();
  return (
    <div className="text-sm">
      {tenant.closed_at && tenant.purge_after && (
        <p className="mb-2 text-gray-700">
          {t('support.closed.on', {
            closed: dateTime(tenant.closed_at),
            purge: dateTime(tenant.purge_after),
          })}
        </p>
      )}
      {reopenable ? (
        <ReopenForm tenant={tenant} onReopened={onReopened} />
      ) : (
        <p className="text-gray-600">{t('support.closed.final')}</p>
      )}
    </div>
  );
};

const ReopenForm: React.FC<{ tenant: SupportTenant; onReopened: () => void }> = ({
  tenant,
  onReopened,
}) => {
  const t = useOperatorT();
  const client = useQueryClient();
  const [reference, setReference] = React.useState('');
  const [armed, setArmed] = React.useState(false);
  const reopen = useMutation({
    mutationFn: () => reopenSupportTenant(tenant.tenant_id, reference.trim()),
    onSuccess: async () => {
      setArmed(false);
      onReopened();
      await readTheChangeBack(client, tenant.tenant_id);
    },
  });
  return (
    <div>
      <p className="mb-2 text-gray-600">{t('support.closed.reopenable')}</p>
      <label className="mb-3 block">
        <span className="block font-medium text-gray-900">{t('support.close.reference')}</span>
        <span className="block text-gray-600">{t('support.reopen.reference.hint')}</span>
        <input
          type="text"
          value={reference}
          maxLength={REFERENCE_MAX}
          disabled={armed}
          onChange={(e) => setReference(e.target.value)}
          className="mt-1 w-full max-w-md rounded-md border border-gray-300 px-2 py-1"
        />
      </label>
      {!armed ? (
        <button
          type="button"
          disabled={reference.trim() === ''}
          onClick={() => setArmed(true)}
          className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {t('support.reopen.arm')}
        </button>
      ) : (
        <div className="rounded-md bg-blue-50 p-3">
          <p className="mb-2 font-medium text-gray-900">
            {t('support.reopen.confirm', { name: tenant.tenant_name })}
          </p>
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={reopen.isPending}
              onClick={() => reopen.mutate()}
              className="rounded-md bg-blue-600 px-3 py-1 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('support.reopen.yes')}
            </button>
            <button
              type="button"
              disabled={reopen.isPending}
              onClick={() => setArmed(false)}
              className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
            >
              {t('common.cancel')}
            </button>
          </span>
        </div>
      )}
      {reopen.isError && (
        <p role="alert" className="mt-2 text-red-700">
          {t('support.reopen.failed', { message: serverMessage(reopen.error) })}
        </p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ level 3 */

/** The remedy sentence, or nothing — never a category name on its own. */
const Remedy: React.FC<{ domain: SupportMigrationDomain }> = ({ domain }) => {
  const t = useOperatorT();
  // Read back through the guard rather than cast: the column is `text` with no
  // CHECK, so a value written by an older or newer build must not become a
  // category this screen has no sentence for.
  if (!isFailureCategory(domain.last_error_category)) return null;
  return (
    <p className="mt-1 text-sm text-gray-700">
      {t(FAILURE_KEY[domain.last_error_category])}
      {/* And the side, when the pass could tell (0094 T5, second slice) — the
          same map the customer's screen reads, so the two agree. */}
      {isFailureSide(domain.failed_side) && <> {t(FAILURE_SIDE_KEY[domain.failed_side])}</>}
    </p>
  );
};

export const SupportMigrationDetail: React.FC = () => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  const { mappingId } = useParams<{ mappingId: string }>();
  const query = useQuery({
    queryKey: ['support', 'migration', mappingId],
    queryFn: () => getSupportMigration(mappingId as string),
    enabled: Boolean(mappingId),
    retry: false,
    ...ONCE,
  });

  const back = { to: '/support', label: t('support.back') };

  if (query.isLoading) {
    return (
      <div>
        <Heading title={t('support.heading')} back={back} />
        <p className="text-sm text-gray-500">{t('common.loading')}</p>
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div>
        <Heading title={t('support.heading')} back={back} />
        <p className="text-sm text-gray-500">{t('support.notFound')}</p>
      </div>
    );
  }

  const { migration, domains } = query.data;
  const backToTenant = migration.tenant_id
    ? { to: `/support/tenants/${migration.tenant_id}`, label: t('support.backToOrganisation') }
    : back;

  return (
    <div>
      <Heading title={migration.name ?? migration.mapping_id} back={backToTenant} />
      <Disclosure />
      <p className="mb-4 text-sm">
        <Link
          to={`/support/log?mappingId=${migration.mapping_id}`}
          className="text-blue-700 hover:underline"
        >
          {t('support.log.forMigration')}
        </Link>
      </p>
      <p className="mb-4 text-sm text-gray-600">
        {migration.lifecycle}
        {migration.schedule ? ` · ${migration.schedule}` : ''}
      </p>
      {/* A test migration (workplan 0162 T1): its own marker, which it was made with. */}
      {migration.test_marker && (
        <p data-test-migration className="mb-4 text-sm text-gray-900">
          {t('support.test.migration')} <code className="rounded bg-amber-50 px-1 font-mono">{migration.test_marker}</code>
        </p>
      )}
      <p className="mb-4 text-sm text-gray-600">
        {asCount((migration.pending_decision_count ?? 0) as number | string) > 0
          ? t('support.waiting.some', { count: asCount((migration.pending_decision_count ?? 0) as number | string) })
          : t('support.waiting.none')}
      </p>

      <Section title={t('support.domains')} empty={t('support.noDomains')} rows={domains.length}>
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2">{t('support.col.domain')}</th>
              <th className="px-3 py-2">{t('support.col.state')}</th>
              <th className="px-3 py-2">{t('support.col.updated')}</th>
              <th className="px-3 py-2">{t('support.col.whatToDo')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {domains.map((d) => (
              <tr key={d.domain}>
                <td className="px-3 py-2">{d.domain}</td>
                <td className="px-3 py-2 text-gray-600">{d.state}</td>
                <td className="px-3 py-2 text-gray-600">{dateTime(d.updated_at)}</td>
                <td className="px-3 py-2">
                  <Remedy domain={d} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {/* Said on the screen, not only in a comment: an operator who does not
          know where the boundary is will go looking for a page that should not
          exist, and asking somebody for a screenshot of their inbox instead. */}
      <p className="text-sm text-gray-500">{t('support.noFourthLevel')}</p>
    </div>
  );
};

/* --------------------------------------------- not a level: what an erasure kept */

/**
 * What an erasure kept of the invoices, which no tenant page can reach.
 *
 * The books keep the invoices (workplan 0111 T10): a purge deletes our copy of
 * each one they hold and keeps its Moneybird number, listed first, to look up
 * there. An issued invoice the books do not hold is the only record of itself,
 * so the purge detaches it instead — `tenant_id` to NULL, `billed_to_name`
 * stamped — and it is listed second. Every other screen here filters by
 * tenant, and the tenant is gone, so before this what was kept for an
 * administrative obligation was readable only from a database prompt.
 *
 * Grouped by `tenant_ref`, the sha256 the erasure record holds so that it
 * cannot be turned back into a list of former customers. The hash is shown
 * TRUNCATED and only as a grouping handle: it is here so two invoices from the
 * same erasure can be seen to belong together, not so anybody can look one up.
 */
export const SupportRetainedInvoices: React.FC = () => {
  const t = useOperatorT();
  const { dateTime, day, currency } = useFormatters();
  // A page at a time (workplan 0006 §P). One *Show more* for both lists: the
  // next page carries rows for whichever of the two has more.
  const query = useInfiniteQuery({
    queryKey: ['support', 'retained-invoices'],
    queryFn: ({ pageParam }) => listRetainedInvoices(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next ?? undefined,
    ...ONCE,
  });

  const pages = query.data?.pages ?? [];
  const invoices: SupportRetainedInvoice[] = pages.flatMap((page) => page.invoices);
  const numbers: SupportErasedInvoiceNumbers[] = pages.flatMap((page) => page.numbers);

  return (
    <div>
      <Heading
        title={t('support.retained.heading')}
        back={{ to: '/support', label: t('support.back') }}
      />
      <Disclosure />
      <p className="mb-4 text-sm text-gray-600">{t('support.retained.why')}</p>

      {query.isLoading && <p className="text-sm text-gray-500">{t('common.loading')}</p>}
      {query.isError && <p className="text-sm text-red-700">{t('common.requestFailed')}</p>}

      {!query.isLoading && !query.isError && (
        // The books keep the invoices (0111 T10): an erasure leaves their
        // numbers, to look up there, and keeps here only an issued invoice
        // the books do not hold.
        <Section
          title={t('support.retained.numbers.heading')}
          empty={t('support.retained.numbers.none')}
          rows={numbers.length}
        >
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">{t('support.retained.col.numbers')}</th>
                <th className="px-3 py-2">{t('support.retained.col.erased')}</th>
                <th className="px-3 py-2">{t('support.retained.col.erasure')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {numbers.map((n) => (
                <tr key={n.tenant_ref}>
                  <td className="px-3 py-2 text-gray-900">{n.invoice_numbers.join(', ')}</td>
                  <td className="px-3 py-2 text-gray-600">
                    {n.purged_at ? dateTime(n.purged_at) : t('support.retained.notPurged')}
                  </td>
                  <td className="px-3 py-2">
                    <code className="text-xs text-gray-500">{n.tenant_ref.slice(0, 12)}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {!query.isLoading && !query.isError && (
        <Section
          title={t('support.retained.kept.heading')}
          empty={t('support.retained.none')}
          rows={invoices.length}
        >
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">{t('support.retained.col.billedTo')}</th>
                <th className="px-3 py-2">{t('support.col.period')}</th>
                <th className="px-3 py-2">{t('support.col.status')}</th>
                <th className="px-3 py-2">{t('support.col.total')}</th>
                <th className="px-3 py-2">{t('support.retained.col.erased')}</th>
                <th className="px-3 py-2">{t('support.retained.col.erasure')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {invoices.map((i) => (
                <tr key={i.invoice_id}>
                  <td className="px-3 py-2 text-gray-900">
                    {/* The purge stamps this. A row without one is an invoice
                        issued before `billed_to_name` existed, and saying so
                        beats rendering an empty cell that reads as a bug. */}
                    {i.billed_to_name ?? (
                      <span className="text-gray-500">{t('support.retained.noName')}</span>
                    )}
                  </td>
                  {/* Days, not midnight timestamps; money from cents. */}
                  <td className="px-3 py-2 text-gray-600">
                    <span className="whitespace-nowrap">{day(i.period_start)} –</span>{' '}
                    <span className="whitespace-nowrap">{day(i.period_end)}</span>
                  </td>
                  <td className="px-3 py-2 text-gray-600">{i.status}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-600">{currency(Number(i.total), i.currency)}</td>
                  <td className="px-3 py-2 text-gray-600">
                    {i.purged_at ? dateTime(i.purged_at) : t('support.retained.notPurged')}
                  </td>
                  <td className="px-3 py-2">
                    <code className="text-xs text-gray-500">{i.tenant_ref.slice(0, 12)}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <ShowMore query={query} />
    </div>
  );
};

/* ----------------------------------------------------- money to give back */

/**
 * MONEY TO GIVE BACK (workplan 0111; the owner, 2026-10-11): the credit notes
 * whose money the operator gives back by hand, and the refunds to watch. The
 * hourly invoice push writes each down once and mails it to `NOTIFY_TO`; this
 * is where it stays until done, because the mail can be missed and the run's
 * own output goes with its container.
 *
 * A row paid back by hand gets a mark: by transfer, and for a failed refund
 * booked in the books, its payment taken off the credit note. Two presses,
 * because the mark is written once and never taken back. A late refund takes
 * no mark: it leaves the list when Mollie ends it.
 */
const MONEY_REASON_KEY: Record<MoneyToGiveBack['reason'], OperatorScreenKey> = {
  by_hand: 'support.money.reason.by_hand',
  refund_failed: 'support.money.reason.refund_failed',
  refund_canceled: 'support.money.reason.refund_canceled',
  refund_late: 'support.money.reason.refund_late',
};

const MoneyRow: React.FC<{ item: MoneyToGiveBack }> = ({ item }) => {
  const t = useOperatorT();
  const { currency } = useFormatters();
  const { locale } = useLocale();
  // The day is what the 14 days count; the time in small print under it,
  // where it was a hover text (0145 T7 (b)).
  const day = (iso: string) => formatDateTime(iso, locale, { timeStyle: undefined });
  const client = useQueryClient();
  const [asking, setAsking] = React.useState(false);
  const mark = useMutation({
    mutationFn: () => markMoneyGivenBack(item.creditNoteId),
    onSuccess: async () => {
      setAsking(false);
      await client.invalidateQueries({ queryKey: ['support', 'money-to-give-back'] });
    },
  });
  const late = item.reason === 'refund_late';
  return (
    <tr>
      <td className="px-3 py-2 text-gray-900">
        <Link to={`/support/tenants/${item.tenantId}`} className="text-blue-700 hover:underline">
          {item.organisation}
        </Link>
      </td>
      {/* The action (or when it was given back) second, right after whose it
          is: at a phone's width the columns after it are off-screen, and this
          is the page's only thing to do. */}
      <td className="px-3 py-2">
        {item.givenBackAt ? (
          <span className="whitespace-nowrap text-gray-600">
            {day(item.givenBackAt)}
            <span className="block text-xs text-gray-500">{formatTime(item.givenBackAt, locale)}</span>
            <span className="block text-xs text-gray-500">
              {t('support.money.givenBackBy', { who: item.givenBackBy ?? t('support.money.someone') })}
            </span>
          </span>
        ) : late ? (
          <span className="text-gray-500">{t('support.money.watching')}</span>
        ) : asking ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-gray-900">{t('support.money.mark.confirm')}</span>
            <button
              type="button"
              disabled={mark.isPending}
              onClick={() => mark.mutate()}
              className="whitespace-nowrap rounded-md bg-blue-600 px-3 py-1 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('support.money.mark.yes')}
            </button>
            <button
              type="button"
              disabled={mark.isPending}
              onClick={() => setAsking(false)}
              className="rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
            >
              {t('common.cancel')}
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="whitespace-nowrap rounded-md border border-gray-300 px-3 py-1 text-gray-700 hover:bg-gray-50"
          >
            {t('support.money.mark')}
          </button>
        )}
        {mark.isError && (
          <p role="alert" className="mt-1 text-red-700">
            {t('support.money.mark.failed', { message: serverMessage(mark.error) })}
          </p>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-gray-600">
        <div>{item.creditNoteNumber}</div>
        {item.invoiceNumber && (
          <div className="text-xs text-gray-500">{t('support.money.onInvoice', { number: item.invoiceNumber })}</div>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-gray-900">{currency(item.cents, item.currency)}</td>
      <td className="min-w-[12rem] px-3 py-2 text-gray-600">
        {t(MONEY_REASON_KEY[item.reason], {
          refund: item.refundId ?? '',
          status: item.refundStatus ?? '',
        })}
        {item.refundInTheBooks && !late && item.reason !== 'by_hand' && (
          <> {t('support.money.reason.inTheBooks')}</>
        )}
      </td>
      {!item.givenBackAt && (
        <td className="whitespace-nowrap px-3 py-2 text-gray-600">
          {day(item.saidAt)}
          <span className="block text-xs text-gray-500">{formatTime(item.saidAt, locale)}</span>
        </td>
      )}
    </tr>
  );
};

const MoneyTable: React.FC<{ items: MoneyToGiveBack[]; done: boolean }> = ({ items, done }) => {
  const t = useOperatorT();
  return (
    <table className="min-w-full text-sm">
      <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
        <tr>
          <th className="px-3 py-2">{t('support.money.col.organisation')}</th>
          <th className="px-3 py-2">{done ? t('support.money.col.givenBack') : t('support.money.col.action')}</th>
          <th className="px-3 py-2">{t('support.money.col.creditNote')}</th>
          <th className="px-3 py-2">{t('support.money.col.amount')}</th>
          <th className="px-3 py-2">{t('support.money.col.what')}</th>
          {!done && <th className="px-3 py-2">{t('support.money.col.since')}</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {items.map((item) => (
          <MoneyRow key={item.creditNoteId} item={item} />
        ))}
      </tbody>
    </table>
  );
};

export const SupportMoneyToGiveBack: React.FC = () => {
  const t = useOperatorT();
  const query = useQuery({
    queryKey: ['support', 'money-to-give-back'],
    queryFn: listMoneyToGiveBack,
    ...ONCE,
  });
  const items: MoneyToGiveBack[] = query.data ?? [];
  const open = items.filter((i) => i.givenBackAt === null);
  const done = items.filter((i) => i.givenBackAt !== null);

  return (
    <div>
      <Heading title={t('support.money.heading')} back={{ to: '/support', label: t('support.back') }} />
      <Disclosure />
      <Hint className="mb-4" text={t('support.money.lead')} why={t('support.money.lead.why')} />

      {query.isLoading && <p className="text-sm text-gray-500">{t('common.loading')}</p>}
      {query.isError && <p className="text-sm text-red-700">{t('common.requestFailed')}</p>}

      {!query.isLoading && !query.isError && (
        <>
          <Section title={t('support.money.open.heading')} empty={t('support.money.open.none')} rows={open.length}>
            <MoneyTable items={open} done={false} />
          </Section>
          <Section title={t('support.money.done.heading')} empty={t('support.money.done.none')} rows={done.length}>
            <MoneyTable items={done} done={true} />
          </Section>
        </>
      )}
    </div>
  );
};

/* ----------------------------------------------------------------- the log */

/** The filters the page keeps in its address, so a search is a link. */
const LOG_FILTER_KEYS = [
  'level',
  'tenantId',
  'mappingId',
  'event',
  'category',
  'reference',
  'since',
  'before',
  'beforeId',
] as const;

const LOG_LEVEL_KEY: Record<SupportLogEntry['level'], OperatorScreenKey> = {
  error: 'support.log.level.error',
  warn: 'support.log.level.warn',
  info: 'support.log.level.info',
};

const DAY_MS = 86_400_000;

/** A date field's day, as the first instant of it in UTC. */
const startOfDay = (day: string): string => `${day}T00:00:00Z`;

/** A date field's day, as the first instant AFTER it: the log's `before` is exclusive. */
const endOfDay = (day: string): string =>
  new Date(Date.parse(startOfDay(day)) + DAY_MS).toISOString();

/** The day a `before` bound closes, for the date field; nothing for an address somebody mangled. */
const lastDayBefore = (before: string): string => {
  const at = Date.parse(before);
  return Number.isNaN(at) ? '' : new Date(at - DAY_MS).toISOString().slice(0, 10);
};

/** Where a log page reads from, and where it lives (0129 T2, and D5 for the appliance). */
interface LogPageProps {
  /** One page of the log, for these filters. */
  readonly read: (filters: SupportLogFilters) => Promise<SupportLogPage>;
  /** The page's own address: its filters and its cursor are kept in the query. */
  readonly path: string;
  /**
   * The managed operator's screen: every fetch is a recorded support read, so
   * it says so first, and it sits under Support. The appliance's owner reads
   * their own log, which records nothing and has no Support to return to.
   */
  readonly operator: boolean;
}

/**
 * The log (workplan 0129 T2): the audit log and the application's errors and
 * warnings, newest first, a hundred rows a page. Metadata only, as the reader
 * serves it; what an audit event changed is not on this screen.
 *
 * The filters live in the address, so a search is a link: an organisation's
 * page and a migration's page open this one filtered to them, and "Older" is
 * the same page with a cursor. On the managed edition every fetch is recorded
 * as a search (managed migration 0025), so a page is fetched once and never
 * again behind the operator's back (`ONCE`).
 */
const LogPage: React.FC<LogPageProps> = ({ read, path, operator }) => {
  const t = useOperatorT();
  const { dateTime } = useFormatters();
  const [params, setParams] = useSearchParams();
  // Checked by the API, which answers a malformed one with a sentence naming it.
  const filters = Object.fromEntries(
    LOG_FILTER_KEYS.flatMap((key) => {
      const value = params.get(key);
      return value ? [[key, value]] : [];
    }),
  ) as SupportLogFilters;
  const query = useQuery({
    queryKey: ['log', path, filters],
    queryFn: () => read(filters),
    retry: false,
    ...ONCE,
  });

  // What the form holds until the operator presses Search. A `before` with no
  // `beforeId` is a date the operator chose; with one, it is a page's cursor.
  const chosenBefore = filters.before && !filters.beforeId ? filters.before : undefined;
  const [level, setLevel] = React.useState<string>(filters.level ?? '');
  const [event, setEvent] = React.useState(filters.event ?? '');
  const [category, setCategory] = React.useState(filters.category ?? '');
  const [reference, setReference] = React.useState(filters.reference ?? '');
  const [from, setFrom] = React.useState(filters.since?.slice(0, 10) ?? '');
  const [to, setTo] = React.useState(chosenBefore ? lastDayBefore(chosenBefore) : '');

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (filters.tenantId) next.set('tenantId', filters.tenantId);
    if (filters.mappingId) next.set('mappingId', filters.mappingId);
    if (level) next.set('level', level);
    if (event.trim()) next.set('event', event.trim());
    if (category) next.set('category', category);
    if (reference.trim()) next.set('reference', reference.trim());
    if (from) next.set('since', startOfDay(from));
    if (to) next.set('before', endOfDay(to));
    setParams(next);
  };

  /** This page's address with some filters changed, and the cursor dropped. */
  const withFilters = (changes: Record<string, string | null>): string => {
    const next = new URLSearchParams(params);
    next.delete('beforeId');
    if (!chosenBefore) next.delete('before');
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const q = next.toString();
    return q ? `${path}?${q}` : path;
  };

  const page = query.data;
  const entries = page?.entries ?? [];
  // The name an organisation or a migration filter is shown by: from a row
  // that carries it, or the id when no row on this page does.
  const organisation =
    filters.tenantId &&
    (entries.find((e) => e.tenant_id === filters.tenantId)?.tenant_name ?? filters.tenantId);
  const migration =
    filters.mappingId &&
    (entries.find((e) => e.mapping_id === filters.mappingId)?.migration_name ?? filters.mappingId);

  const label = 'block text-xs font-medium text-gray-600 mb-1';
  const field =
    'block w-full rounded-md border border-gray-300 px-2 py-1 text-sm text-gray-900 ' +
    'focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500';

  return (
    <div>
      <Heading
        title={t('support.log.heading')}
        {...(operator ? { back: { to: '/support', label: t('support.back') } } : {})}
      />
      {operator && <Disclosure />}
      <Hint
        className="mb-4"
        text={t('support.log.lead')}
        why={t(operator ? 'support.log.lead.why' : 'log.lead.why')}
      />

      <form className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4" onSubmit={search}>
        <div>
          <label htmlFor="log-level" className={label}>
            {t('support.log.level')}
          </label>
          <select id="log-level" className={field} value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">{t('support.log.level.any')}</option>
            {(['error', 'warn', 'info'] as const).map((l) => (
              <option key={l} value={l}>
                {t(LOG_LEVEL_KEY[l])}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="log-event" className={label}>
            {t('support.log.event')}
          </label>
          <input id="log-event" className={field} value={event} onChange={(e) => setEvent(e.target.value)} />
        </div>
        <div>
          <label htmlFor="log-category" className={label}>
            {t('support.log.category')}
          </label>
          <select
            id="log-category"
            className={field}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">{t('support.log.category.any')}</option>
            {FAILURE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="log-reference" className={label}>
            {t('support.log.reference')}
          </label>
          <input
            id="log-reference"
            className={field}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="log-from" className={label}>
            {t('support.log.from')}
          </label>
          <input id="log-from" type="date" className={field} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="log-to" className={label}>
            {t('support.log.to')}
          </label>
          <input id="log-to" type="date" className={field} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            {t('support.log.search')}
          </button>
        </div>
      </form>

      {(organisation || migration) && (
        <p className="mb-4 flex flex-wrap gap-2 text-sm">
          {organisation && (
            <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5">
              {t('support.log.organisation', { name: organisation })}
              <Link to={withFilters({ tenantId: null })} aria-label={t('support.log.remove')}>
                ×
              </Link>
            </span>
          )}
          {migration && (
            <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5">
              {t('support.log.migration', { name: migration })}
              <Link to={withFilters({ mappingId: null })} aria-label={t('support.log.remove')}>
                ×
              </Link>
            </span>
          )}
        </p>
      )}

      {query.isLoading && <p className="text-sm text-gray-500">{t('common.loading')}</p>}
      {query.isError && <p className="text-sm text-red-700">{serverMessage(query.error)}</p>}

      {page && (
        <Section title={t('support.log.heading')} empty={t('support.log.none')} rows={entries.length}>
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">{t('support.log.col.time')}</th>
                <th className="px-3 py-2">{t('support.log.col.level')}</th>
                <th className="px-3 py-2">{t('support.log.col.organisation')}</th>
                <th className="px-3 py-2">{t('support.log.col.migration')}</th>
                <th className="px-3 py-2">{t('support.log.col.event')}</th>
                <th className="px-3 py-2">{t('support.log.col.category')}</th>
                <th className="px-3 py-2">{t('support.log.col.reference')}</th>
                <th className="px-3 py-2">{t('support.log.col.actor')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-600">{dateTime(e.at)}</td>
                  <td
                    className={`px-3 py-2 ${
                      e.level === 'error' ? 'text-red-700' : e.level === 'warn' ? 'text-amber-700' : 'text-gray-600'
                    }`}
                  >
                    {t(LOG_LEVEL_KEY[e.level])}
                  </td>
                  <td className="px-3 py-2">
                    {e.tenant_id ? (
                      <Link to={withFilters({ tenantId: e.tenant_id })} className="text-blue-700 hover:underline">
                        {e.tenant_name ?? e.tenant_id}
                      </Link>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {e.mapping_id ? (
                      <Link to={withFilters({ mappingId: e.mapping_id })} className="text-blue-700 hover:underline">
                        {e.migration_name ?? e.mapping_id}
                      </Link>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <code className="text-xs text-gray-900">{e.event}</code>
                  </td>
                  <td className="px-3 py-2">
                    {e.category && <code className="text-xs text-gray-600">{e.category}</code>}
                  </td>
                  <td className="px-3 py-2">
                    {e.reference && <code className="text-xs text-gray-600">{e.reference}</code>}
                  </td>
                  {/* A long address wraps inside its column instead of pushing the table past its box. No
                      min-width floor: at 1280px the other columns are already at their narrowest, so a
                      9rem floor pushed this column out of the box, which is worse than a narrow column. */}
                  <td className="wrap-anywhere px-3 py-2 text-gray-600">
                    {e.actor ?? (e.source === 'app' ? t('support.log.byTheService') : '—')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {page && (page.next || filters.beforeId) && (
        <p className="flex gap-4 text-sm">
          {filters.beforeId && (
            <Link to={withFilters({})} className="text-blue-700 hover:underline">
              {t('support.log.newest')}
            </Link>
          )}
          {page.next && (
            <Link
              to={withFilters({ before: page.next.before, beforeId: page.next.beforeId })}
              className="text-blue-700 hover:underline"
            >
              {t('support.log.older')}
            </Link>
          )}
        </p>
      )}
    </div>
  );
};

/**
 * The managed operator's log, under Support: every page served is a recorded
 * read. Below it, the audit export's download (0129 T4), which the managed API
 * serves to an operator's own session and to nothing else.
 */
export const SupportLog: React.FC = () => (
  <>
    <LogPage read={readSupportLog} path="/support/log" operator />
    <AuditExportDownload />
  </>
);

/** The appliance's log, for its own owner (0129 D5: "same page"). */
export const ApplianceLog: React.FC = () => (
  <LogPage read={readApplianceLog} path="/log" operator={false} />
);
