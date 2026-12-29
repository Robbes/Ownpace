// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Shared API Types
 *
 * Type definitions used across the API server.
 * Placed in a separate file to avoid circular dependencies.
 */

import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  tenantId?: string;
  userId?: string;
  userRole?: string;
  /**
   * The `email` claim, carried through so `GET /api/me` can answer with an
   * address rather than a subject id. `userId` is `sub`, which for most issuers
   * is an opaque identifier — showing it where a person expects their own email
   * is not an identity, it is a serial number.
   */
  userEmail?: string;
  /**
   * Whether the issuer said it VERIFIED `userEmail` (OIDC Core §5.1).
   *
   * Carried because one thing depends on it — binding an invitation addressed
   * to that address (migration 0006) — and a route that wanted to check it
   * would otherwise have to re-decode the token the middleware already
   * verified.
   */
  emailVerified?: boolean;
  /** The tenant named in `X-Ownpace-Tenant`, if the caller named one. */
  requestedTenantId?: string;
}

/**
 * What a verified MIGRATOR LINK attaches (workplan 0108 T2, ADR-0035).
 *
 * A separate interface rather than more optional fields on
 * `AuthenticatedRequest`, deliberately: a link holder is **not a user**. They
 * have no `userId`, no role and no session, and a shape that could carry one
 * invites a route to read a field the link never fills. The one thing this
 * says is which mapping the bearer may act on.
 */
export interface MappingLinkRequest extends Request {
  mappingLink?: {
    readonly linkId: string;
    readonly mappingId: string;
    readonly tenantId: string;
    readonly purpose: 'grant' | 'view';
    /**
     * When the link stops working. A property of the CREDENTIAL, not of a
     * person, which is why it may sit here without breaking the rule above:
     * it says nothing about who the bearer is.
     *
     * Carried because workplan 0108 requires the grant page to state its own
     * validity in plain words *before* the button — "an expiry should never
     * land as a surprise mid-intention" — and the middleware has just verified
     * the row that knows it. Re-reading it in the route would be a second
     * query for a fact one line above already proved.
     */
    readonly expiresAt: Date;
  };
}

/**
 * What a PERSON'S link attaches (ADR-0035, amended 2026-09-29; workplan 0153
 * T5 (b)): which person the bearer may grant for, and on whose behalf. As with
 * a migration's link, no user, no role and no session: the bearer is not a
 * user. A route built for both kinds reads whichever the middleware set.
 */
export interface PersonLinkRequest extends MappingLinkRequest {
  personLink?: {
    readonly linkId: string;
    readonly personId: string;
    readonly tenantId: string;
    readonly purpose: 'grant' | 'view';
    /** When the link stops working, for the page to say before the button. */
    readonly expiresAt: Date;
    /**
     * The migrations a grant link asks to connect again, made while every
     * account of the person's was connected (managed migration 0036), or null.
     */
    readonly asksAgain: readonly string[] | null;
    /**
     * Until when the one link asks (workplan 0176 T4; managed migration
     * 0082), or null for a link with no such date. On the doors that take a
     * link that asks, a link with a date is the one link, whose `purpose` is
     * a page's and whose `expiresAt` is when that page ends.
     */
    readonly asksUntil: Date | null;
  };
}

/**
 * What a refusal is written to: an express `Response`, or the recorder
 * `scripts/live-pass.ts` answers into when *Sync now* is pressed at the machine
 * for live's pass check (workplan 0132 T9). A `Response` is one as it stands.
 */
export interface Answerable {
  status(code: number): { json(body: unknown): unknown };
}

// JwtPayload lives in ../middleware/auth.ts, next to the code that verifies it.
// It was declared here too, with `tenantId` and `role` REQUIRED, which stopped
// being true at ADR-0042 — and a duplicate that contradicts the real one is
// worse than no type at all, because it is the one `index.ts` re-exported.
export type { JwtPayload } from '../middleware/auth.ts';
