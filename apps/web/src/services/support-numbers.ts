// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The numbers on Support's first screen, from the browser (workplans 0183 and
 * 0184; `GET /api/support/numbers`, `apps/api/src/routes/support.ts`).
 *
 * Counts only: the website's visits a day for the 28 days ending today (UTC),
 * and the service's own counts as `operator.sh numbers` makes them. Like every
 * call of the support surface, the database decides who may read it: somebody
 * who is no platform operator is answered 404, and the screen says the numbers
 * could not be read. It writes no `support_read` row: these are counts of
 * nobody.
 *
 * The shapes are the route's own (`SupportNumbers` there), written out again
 * because the web app imports nothing from the API; `support-numbers.unit.test.ts`
 * holds the route to them.
 */

import apiClient from './api.ts';

/** One state of one kind: how many in all, and how many of those fall in the last 30 and 7 days. */
export interface SupportStateCount {
  readonly state: string;
  readonly all: number;
  readonly last30: number;
  readonly last7: number;
}

/** One day of the website's visits, in UTC. */
export interface SupportSiteDay {
  readonly day: string;
  readonly visits: number;
  readonly pageViews: number;
  readonly notFound: number;
  /** Last counted before the day ended: a count so far. */
  readonly soFar: boolean;
}

export interface SupportNumbers {
  readonly readAt: string;
  readonly site: {
    /** The first and the last day of the window, `YYYY-MM-DD`: the 28 days ending today, in UTC. */
    readonly from: string;
    readonly to: string;
    /** Oldest first; a day never counted has no entry. */
    readonly days: ReadonlyArray<SupportSiteDay>;
    /** When the site was last counted; null on a deployment that never counts it. */
    readonly lastCountedAt: string | null;
  };
  readonly app: {
    readonly accessRequests: ReadonlyArray<SupportStateCount>;
    readonly organisations: ReadonlyArray<SupportStateCount>;
    readonly organisationsWithAnOperator: number;
    readonly members: ReadonlyArray<SupportStateCount>;
    readonly operatorMemberships: number;
    readonly runs: ReadonlyArray<SupportStateCount>;
    readonly checks: ReadonlyArray<SupportStateCount>;
  };
}

export async function getSupportNumbers(): Promise<SupportNumbers> {
  const response = await apiClient.get<SupportNumbers>('/support/numbers');
  return response.data;
}
