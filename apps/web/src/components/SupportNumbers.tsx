// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE NUMBERS ON SUPPORT'S FIRST SCREEN (workplans 0183 and 0184; the owner,
 * 2026-12-21: *"Also do a small stats in the UI: i need it before golive to
 * have some idea of number of visitors."*, and *"I want live stats, not just
 * with each deploy."*).
 *
 * Two blocks, counts only, from `GET /api/support/numbers`:
 *
 *  - **The website's visits** a day, for the 28 days ending today (UTC), from
 *    the day totals `site-visits.sh` writes into live's database: every day
 *    once a day, and today and yesterday every ten minutes from the box
 *    checks. Today so far and the last 7 and 28 days in words, a bar a day
 *    (plain CSS, the numbers in the table under it), and a table of the days
 *    counted, newest first. A day counted before it ended says *so far*, and
 *    the line above says when the site was last counted. A day never counted
 *    keeps its place among the bars with no bar, and has no row: it is not a
 *    zero. A deployment that never counts its site (the OTA stack, where
 *    `site-visits.sh` refuses) says so in words, never as an empty chart.
 *  - **The service's own counts**, the blocks `operator.sh numbers` prints:
 *    each state in all, in the last 30 days and in the last 7, a sum where
 *    there is more than one, and the operators' own beside them.
 *
 * Read when the screen opens, never on a timer or on focus; coming back to the
 * screen reads it again (`refetchOnMount`, since the app keeps an answer for
 * five minutes), which is how the count of today moves on. An answer
 * that could not be read is said, never shown as zeros. English only, as every
 * operator screen (`operator-strings.ts`).
 */

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  getSupportNumbers,
  type SupportNumbers as Numbers,
  type SupportSiteDay,
  type SupportStateCount,
} from '../services/support-numbers.ts';
import { useFormatters, useLocale, useOperatorT, type OperatorScreenKey } from '../i18n/index.tsx';

const DAY_MS = 86_400_000;

/** A `YYYY-MM-DD` day, that many days after another (UTC). */
const dayAfter = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The blocks `operator.sh numbers` prints, in its order, with each one's heading. */
const BLOCKS: ReadonlyArray<{
  readonly kind: 'accessRequests' | 'organisations' | 'members' | 'runs' | 'checks';
  readonly title: OperatorScreenKey;
}> = [
  { kind: 'accessRequests', title: 'support.numbers.accessRequests' },
  { kind: 'organisations', title: 'support.numbers.organisations' },
  { kind: 'members', title: 'support.numbers.members' },
  { kind: 'runs', title: 'support.numbers.runs' },
  { kind: 'checks', title: 'support.numbers.checks' },
];

const CELL = 'px-2 py-1 text-right tabular-nums';
const HEAD = 'px-2 py-1 text-right font-normal';

export const SupportNumbers: React.FC = () => {
  const t = useOperatorT();
  const query = useQuery({
    queryKey: ['support', 'numbers'],
    queryFn: getSupportNumbers,
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });
  return (
    <section aria-labelledby="support-numbers" className="mb-6 rounded-md border border-gray-200 bg-white p-3 text-sm">
      <h2 id="support-numbers" className="mb-1 font-semibold text-gray-900">
        {t('support.numbers.title')}
      </h2>
      <p className="mb-3 text-gray-600">{t('support.numbers.private')}</p>
      {query.isLoading && <p className="text-gray-500">{t('common.loading')}</p>}
      {query.isError && <p className="text-red-700">{t('support.numbers.unread')}</p>}
      {query.data && (
        <>
          <SiteVisits site={query.data.site} />
          <ServiceCounts app={query.data.app} />
        </>
      )}
    </section>
  );
};

const SiteVisits: React.FC<{ site: Numbers['site'] }> = ({ site }) => {
  const t = useOperatorT();
  const { dateTime, number } = useFormatters();
  const { locale } = useLocale();
  const label = (day: string): string =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
      new Date(`${day}T00:00:00Z`),
    );

  const heading = (
    <h3 id="support-numbers-site" className="mb-1 font-medium text-gray-900">
      {t('support.numbers.site')}
    </h3>
  );
  if (site.lastCountedAt === null) {
    return (
      <div className="mb-4">
        {heading}
        <p className="text-gray-600">{t('support.numbers.site.never')}</p>
      </div>
    );
  }

  const counted = new Map(site.days.map((d) => [d.day, d]));
  const since = (from: string, pick: (d: SupportSiteDay) => number): number =>
    site.days.filter((d) => d.day >= from).reduce((n, d) => n + pick(d), 0);
  const weekFrom = dayAfter(site.to, -6);
  const today = counted.get(site.to);
  const span = Math.round((Date.parse(`${site.to}T00:00:00Z`) - Date.parse(`${site.from}T00:00:00Z`)) / DAY_MS) + 1;
  const slots = Array.from({ length: Math.max(span, 0) }, (_, i) => dayAfter(site.from, i));
  const most = Math.max(1, ...site.days.map((d) => d.visits));

  return (
    <div className="mb-4">
      {heading}
      <p className="text-gray-600">{t('support.numbers.site.counted', { when: dateTime(site.lastCountedAt) })}</p>
      {site.days.length === 0 ? (
        <p className="mt-1 text-gray-600">{t('support.numbers.site.none28')}</p>
      ) : (
        <>
          <div className="mt-1 space-y-0.5 text-gray-900">
            {today && (
              <p>{t('support.numbers.site.today', { visits: number(today.visits), views: number(today.pageViews) })}</p>
            )}
            <p>
              {t('support.numbers.site.last7', {
                visits: number(since(weekFrom, (d) => d.visits)),
                views: number(since(weekFrom, (d) => d.pageViews)),
              })}
            </p>
            <p>
              {t('support.numbers.site.last28', {
                visits: number(since(site.from, (d) => d.visits)),
                views: number(since(site.from, (d) => d.pageViews)),
              })}
            </p>
          </div>
          {/* A bar a day, oldest on the left; the table below holds the same numbers in words. */}
          <div className="mt-2 flex h-16 items-end gap-px border-b border-gray-300" aria-hidden="true">
            {slots.map((day) => {
              const d = counted.get(day);
              return (
                <div
                  key={day}
                  data-day={day}
                  className="flex h-full min-w-0 flex-1 items-end"
                  title={
                    d
                      ? t('support.numbers.site.bar', { day: label(day), visits: number(d.visits) })
                      : t('support.numbers.site.noCount', { day: label(day) })
                  }
                >
                  {d && (
                    <div
                      data-bar=""
                      className={`w-full rounded-t-sm ${d.soFar ? 'bg-blue-300' : 'bg-blue-600'}`}
                      style={{ height: `${Math.max((d.visits / most) * 100, d.visits > 0 ? 4 : 1)}%` }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div
            className="mt-2 max-h-64 overflow-auto rounded-md border border-gray-200"
            tabIndex={0}
            role="region"
            aria-label={t('support.numbers.site.days')}
          >
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th scope="col" className="px-2 py-1 text-left font-normal">
                    {t('support.numbers.col.day')}
                  </th>
                  <th scope="col" className={HEAD}>
                    {t('support.numbers.col.visits')}
                  </th>
                  <th scope="col" className={HEAD}>
                    {t('support.numbers.col.views')}
                  </th>
                  <th scope="col" className={HEAD}>
                    {t('support.numbers.col.notFound')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {[...site.days].reverse().map((d) => (
                  <tr key={d.day}>
                    <th scope="row" className="whitespace-nowrap px-2 py-1 text-left font-normal text-gray-700">
                      {label(d.day)}
                      {d.soFar && (
                        <>
                          {' '}
                          <span className="ml-1 text-xs text-amber-800">{t('support.numbers.site.soFar')}</span>
                        </>
                      )}
                    </th>
                    <td className={CELL}>{number(d.visits)}</td>
                    <td className={CELL}>{number(d.pageViews)}</td>
                    <td className={CELL}>{number(d.notFound)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

const ServiceCounts: React.FC<{ app: Numbers['app'] }> = ({ app }) => {
  const t = useOperatorT();
  const { number } = useFormatters();
  const line = (label: string, c: Pick<SupportStateCount, 'all' | 'last30' | 'last7'>, key: string) => (
    <tr key={key}>
      <th scope="row" className="px-2 py-1 pl-4 text-left font-normal text-gray-700">
        {label}
      </th>
      <td className={CELL}>{number(c.all)}</td>
      <td className={CELL}>{number(c.last30)}</td>
      <td className={CELL}>{number(c.last7)}</td>
    </tr>
  );
  const note = (text: string) => (
    <tr>
      <td colSpan={4} className="px-2 py-1 pl-4 text-xs text-gray-600">
        {text}
      </td>
    </tr>
  );
  return (
    <div>
      <h3 id="support-numbers-app" className="mb-1 font-medium text-gray-900">
        {t('support.numbers.app')}
      </h3>
      <p className="mb-1 text-xs text-gray-500">{t('support.numbers.app.note')}</p>
      <div
        className="overflow-x-auto rounded-md border border-gray-200"
        tabIndex={0}
        role="region"
        aria-labelledby="support-numbers-app"
      >
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th scope="col" className="px-2 py-1 text-left font-normal">
                {t('support.col.state')}
              </th>
              <th scope="col" className={HEAD}>
                {t('support.numbers.col.all')}
              </th>
              <th scope="col" className={HEAD}>
                {t('support.numbers.col.last30')}
              </th>
              <th scope="col" className={HEAD}>
                {t('support.numbers.col.last7')}
              </th>
            </tr>
          </thead>
          {BLOCKS.map(({ kind, title }) => {
            const counts = app[kind];
            const sum = (pick: (c: SupportStateCount) => number) => counts.reduce((n, c) => n + pick(c), 0);
            return (
              <tbody key={kind} className="border-t border-gray-200">
                <tr>
                  <th scope="rowgroup" colSpan={4} className="px-2 pt-2 pb-1 text-left font-medium text-gray-900">
                    {t(title)}
                  </th>
                </tr>
                {counts.length === 0 && note(t('support.numbers.noneYet'))}
                {counts.map((c) => line(c.state, c, c.state))}
                {counts.length > 1 &&
                  line(
                    t('support.numbers.together'),
                    { all: sum((c) => c.all), last30: sum((c) => c.last30), last7: sum((c) => c.last7) },
                    'together',
                  )}
                {kind === 'organisations' &&
                  counts.length > 0 &&
                  note(t('support.numbers.withAnOperator', { n: number(app.organisationsWithAnOperator) }))}
                {kind === 'members' &&
                  counts.length > 0 &&
                  note(t('support.numbers.operatorMemberships', { n: number(app.operatorMemberships) }))}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
};
