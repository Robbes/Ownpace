// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHETHER AN OPERATOR HOLDS THIS ORGANISATION, as its members read it
 * (workplan 0143 T2d; managed migration 0075).
 *
 * The platform's hold (`platform-service.ts`) is everybody's. This one is on
 * one organisation while every other goes on, and the two are begun and lifted
 * apart, so each has a read of its own.
 *
 * Read by the line at the top of every page (`OrganisationHeldBanner`) and by
 * the screen that counts again once a hold is lifted (`ConfirmMigration`),
 * under one key. The operator's own card reads it with the organisation
 * (`services/support.ts`).
 *
 * Managed only. The appliance's operator is its user, and has no such route.
 */

import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import apiClient from './api.ts';
import { isSelfHost } from './edition.ts';

const OrganisationHoldSchema = z.object({
  held: z.boolean(),
  since: z.string().optional(),
  /** The operator's own words, shown as they typed them; absent when they typed none. */
  message: z.string().optional(),
});
export type OrganisationHoldState = z.infer<typeof OrganisationHoldSchema>;

/** The one key every reader of it reads under. */
export const organisationHoldKey = (tenantId: string | null | undefined) => ['organisation-hold', tenantId] as const;

/** Is this organisation held? `held: false` on the appliance, without asking. */
export async function fetchOrganisationHold(tenantId: string): Promise<OrganisationHoldState> {
  if (isSelfHost()) return { held: false };
  const response = await apiClient.get(`/tenants/${encodeURIComponent(tenantId)}/hold`);
  return OrganisationHoldSchema.parse(response.data);
}

/**
 * The hold on this organisation, read again every minute, as the platform's
 * is: the tick runs at that pace, so the line goes at about the moment copying
 * starts again. A read that failed says nothing and is not tried twice: "we
 * could not ask" is not "we are holding".
 */
export function useOrganisationHold(tenantId: string | null | undefined, { when = true }: { when?: boolean } = {}) {
  return useQuery({
    queryKey: organisationHoldKey(tenantId),
    queryFn: () => fetchOrganisationHold(tenantId as string),
    enabled: when && Boolean(tenantId),
    retry: false,
    refetchInterval: 60_000,
  });
}
