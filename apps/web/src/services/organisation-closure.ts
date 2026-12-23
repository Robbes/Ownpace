// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHETHER THE ORGANISATION IS CLOSED, AND THE TWO PRESSES THAT CHANGE IT
 * (workplan 0144 T8).
 *
 * One read for the two places that show it, under one query key: the line at
 * the top of every signed-in page (`OrganisationClosedBanner`) and the owner's
 * section on the Team page (`CloseOrganisation`). So neither can say something
 * the other does not, and a close or a reopen is seen in both at once.
 *
 * The days and the sentences are the API's, in both languages, the same ones
 * the close answered with (`organisationClosure`, `apps/api/src/close-account.ts`).
 * Nothing here reckons a day again.
 *
 * Managed only. The appliance has no organisation to close, and no such route.
 */

import { useQuery } from '@tanstack/react-query';
import type { CloseWindowDays, OutlivingAccess } from '@openmig/shared';
import { z } from 'zod';
import apiClient from './api.ts';
import { isSelfHost } from './edition.ts';

/** The same thing in the two languages the API writes it in. */
const inBoth = <T extends z.ZodType>(said: T) => z.object({ en: said, nl: said });

const OutlivingSchema: z.ZodType<OutlivingAccess> = z.object({
  id: z.string(),
  category: z.enum(['consent', 'credential']),
  heading: z.string(),
  body: z.string(),
  where: z.string(),
});

/** What a close promised: what its answer says, and what the read says after it. */
const PromiseSchema = z.object({
  /** The day the live service stops holding the data. */
  purgeAfter: z.string(),
  windowDays: z.number(),
  /** The day the last backup that could hold it has aged out. */
  backupsExpireAt: z.string(),
  backupRetentionDays: z.number(),
  erasureCompletesText: inBoth(z.string()),
  /** Until when its owner can reopen it, or null for a window of 0. */
  canReopenUntil: z.string().nullable(),
  /** Access they gave, or made, that only they can end, and where. */
  outlivingAccess: inBoth(z.array(OutlivingSchema)),
  /** What an erasure never touches: paragraphs, with an empty line between them. */
  neverTouched: inBoth(z.string()),
});
export type ClosePromise = z.infer<typeof PromiseSchema>;

const ClosureSchema = z.union([
  z.object({ closed: z.literal(false) }),
  PromiseSchema.extend({ closed: z.literal(true), closedAt: z.string().nullable() }),
  // Closed with no closure row: it was given no day, so none is shown.
  z.object({ closed: z.literal(true), closedAt: z.string().nullable(), purgeAfter: z.null() }),
]);
export type OrganisationClosureState = z.infer<typeof ClosureSchema>;

/** The one key both places read under. */
export const closureKey = (tenantId: string | null | undefined) => ['organisation-closure', tenantId] as const;

const path = (tenantId: string, rest: string) => `/tenants/${encodeURIComponent(tenantId)}/${rest}`;

export async function fetchClosure(tenantId: string): Promise<OrganisationClosureState> {
  if (isSelfHost()) return { closed: false };
  const response = await apiClient.get(path(tenantId, 'closure'));
  return ClosureSchema.parse(response.data);
}

/** Close it: no new work starts from now on, and its data is erased when the window ends. */
export async function closeOrganisation(tenantId: string, windowDays: CloseWindowDays): Promise<ClosePromise> {
  const response = await apiClient.post(path(tenantId, 'close'), { windowDays });
  return PromiseSchema.parse(response.data);
}

/** Take the close back, while its window is open. */
export async function reopenOrganisation(tenantId: string): Promise<void> {
  await apiClient.post(path(tenantId, 'reopen'), {});
}

/**
 * Whether this organisation is closed. Read once by every page, and again
 * every five minutes, so a colleague's screen left open says it too.
 */
export function useOrganisationClosure(tenantId: string | null | undefined) {
  return useQuery({
    queryKey: closureKey(tenantId),
    queryFn: () => fetchClosure(tenantId as string),
    enabled: Boolean(tenantId),
    // A failed read is no news of a close, so nothing is shown and nothing is
    // asked twice: the next one is five minutes away.
    retry: false,
    refetchInterval: 5 * 60_000,
  });
}
