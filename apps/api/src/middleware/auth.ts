// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * JWT Authentication Middleware
 * 
 * Validates JWT tokens and extracts tenant context for RLS.
 * Supports both self-hosted (local JWT) and managed (Auth0/Clerk) providers.
 * 
 * SECURITY: Managed path uses jose with remote JWKS verification. Never decodes without verification.
 */

import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { jwtVerify, createRemoteJWKSet, decodeJwt, errors as joseErrors } from 'jose';
import type { AuthenticatedRequest, MappingLinkRequest, PersonLinkRequest } from '../types/api.ts';
import { Pool } from 'pg';
import { eq, and, asc, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import {
  withTenant as ledgerWithTenant,
  withSubject as ledgerWithSubject,
  withSubjectAndTenant as ledgerWithSubjectAndTenant,
  tenant as tenantTable,
  verifyMappingLink,
  type LedgerDriver,
  type PgDatabase,
  resilientPool,
} from '@openmig/ledger';
import { platformOperator, tenantMember } from '@openmig/managed/schema-managed';
import { endSignIn, isPersonLinkToken, signInWasEnded, verifyPersonLink } from '@openmig/managed';
import {
  INVITATION_UNANSWERED,
  LINK_CHECK_UNAVAILABLE,
  LINK_REFUSAL,
  NOT_A_MEMBER,
  SIGNED_IN_AS_HEADER,
  SOMEBODY_ELSE_SIGNED_IN,
  log,
  messagePair,
  withoutTrailing,
  whoInvitedFrom,
  type Bilingual,
  type WhoInvited,
  loggableWords,
} from '@openmig/shared';
import { IN_MORE_THAN_ONE } from '../one-organisation.ts';
import { leaveOwnOrganisation, ownOrganisation } from '../own-organisation-gives-way.ts';
import { configurationFault, serverFault } from '../server-fault.ts';
import { writeRefusal, type DoorFields, type Refusal } from '../write-refusal.ts';
import { NOT_TO_BE_KEPT, crossSiteRefusal, crossSiteSaid, sessionCookieOf } from '../session-cookie.ts';

/**
 * The refusals of the doors every signed-in request passes, in the one shape
 * (workplan 0182 T3, its last group): `error` a code, `message` the sentence
 * each already said. Each said a status's name in `error` before
 * (`Unauthorized`, `Forbidden`, `Bad Request`), or a sentence (`Tenant
 * required`).
 */

/**
 * No token, in the header or in the cookie: `not_signed_in`, every group's code
 * for a request nobody signed in. A person reads the sentence on the page after
 * a sign-in whose cookie the browser did not keep, so it says that, in both
 * languages; until 2026-12-23 it named a header.
 */
const NO_BEARER = {
  error: 'not_signed_in',
  message: 'You are not signed in. Please sign in again. If you see this again, allow cookies for this site.',
  messageNl: 'U bent niet aangemeld. Meld u opnieuw aan. Ziet u dit weer, sta dan cookies toe voor deze site.',
} as const;

/**
 * The token a request carries, and how (workplan 0158 T2): its `Authorization:
 * Bearer` header's, else the session cookie's (`session-cookie.ts`). The
 * header wins when a request carries both: a caller that names a token means
 * that one. An Authorization header that is not a bearer refuses, as before,
 * and the cookie is not read in its place.
 */
function tokenOf(req: Request): { readonly token: string; readonly via: 'header' | 'cookie' } | null {
  const header = req.headers.authorization;
  if (header !== undefined) {
    return header.startsWith('Bearer ') ? { token: header.substring(7), via: 'header' } : null;
  }
  const cookie = sessionCookieOf(req);
  return cookie ? { token: cookie, via: 'cookie' } : null;
}

/**
 * The token, or the refusal already written: none at all is a 401, and a
 * request signed in by the cookie that changes something and does not come
 * from this app's own pages is a 403 (`crossSiteRefusal`).
 */
function tokenOrRefusal(req: Request, res: Response): string | null {
  const carried = tokenOf(req);
  if (!carried) {
    writeRefusal(res, 401, NO_BEARER);
    return null;
  }
  if (carried.via === 'cookie') {
    // Kept by no cache, as an answer to a request that carried `Authorization`
    // is not; a refusal below included.
    res.setHeader('Cache-Control', NOT_TO_BE_KEPT);
    const why = crossSiteRefusal(req);
    if (why) {
      writeRefusal(res, 403, crossSiteSaid(why));
      return null;
    }
  }
  return carried.token;
}

/** A route reached with nobody, or no organisation, on the request. */
const NOT_AUTHENTICATED = { error: 'not_signed_in', message: 'Authentication required' } as const;

/**
 * A token refused, past its time or for any other reason, whichever verifier
 * read it: the local one (`jsonwebtoken`) or the issuer's (`jose`). The
 * sentence is the code's own, never the verifier's text (0182 §3): the
 * issuer's refusals said jose's words behind `Token verification failed: `
 * until 0182 T3's last group, and the log keeps them now
 * (`respondToAuthError`). In both languages: the page the sign-in service
 * sends the browser back to shows them.
 */
const TOKEN_EXPIRED = {
  error: 'token_expired',
  message: 'Token expired',
  messageNl: 'Het token is verlopen',
} as const;
const INVALID_TOKEN = {
  error: 'invalid_token',
  message: 'Invalid token',
  messageNl: 'Het token is ongeldig',
} as const;

/**
 * A token whose sign-in was ended by signing out (`SignInEndedError`). Its own
 * code: to a program this is neither a token past its time nor one that was
 * never good, and an operator reading a log of refusals can tell a copy of a
 * signed-out token being tried from a clock or a key. The web does with it
 * what it does with every 401: it asks the person to sign in.
 */
const SIGNED_OUT = {
  error: 'signed_out',
  message: 'This sign-in was ended by signing out. Please sign in again.',
  messageNl: 'Deze aanmelding is beëindigd door af te melden. Meld u opnieuw aan.',
} as const;

/**
 * Whoever asked is no member of this organisation: `not_a_member`, the code
 * the people routes answer for the same fact. The web signs a session out by
 * this code (`apps/web/src/services/api.ts`), where it compared the sentence
 * (0182 §2.4); `scripts/a-sentence-two-files-must-agree-on.unit.test.ts`
 * holds the two sides to the one constant, said at both of its sites.
 */
const NO_MEMBERSHIP = { error: NOT_A_MEMBER, message: 'No active membership for this tenant' } as const;

/**
 * SOMEBODY ELSE'S PAGE (2026-12-24). Every tab of a browser sends the one
 * session cookie. Somebody who signed in in a second tab had every press on the
 * first one's pages go out as theirs: an account typed there was saved in the
 * second one's organisation. So a page says whose it is
 * (`SIGNED_IN_AS_HEADER`), and a request whose sign-in is another person's is
 * refused before anything is read or done.
 *
 * It only ever refuses. The name grants nothing and is believed for nothing
 * else: who asks is the token's subject, as before, and a request that names
 * nobody passes, as a program's does. Asked before the organisation is
 * resolved: *no membership* would sign the second person out of the browser,
 * and an invitation of theirs would open on the first one's page.
 */
const SOMEBODY_ELSES_PAGE = {
  error: SOMEBODY_ELSE_SIGNED_IN,
  message: 'Somebody else is signed in in this browser now, so nothing was done. Reload the page.',
  messageNl: 'In deze browser is nu iemand anders aangemeld, dus er is niets gedaan. Laad de pagina opnieuw.',
} as const;

/** Whether the page that asks is somebody else's than `subject`'s; the refusal is written then. */
function refusedAsSomebodyElses(req: Request, res: Response, subject: string): boolean {
  const page = req.headers[SIGNED_IN_AS_HEADER];
  if (page === undefined || page === '' || page === subject) return false;
  writeRefusal(res, 409, SOMEBODY_ELSES_PAGE);
  return true;
}

/** To somebody in no organisation yet whose answer to one or more is waited for. */
function waitsForAnAnswer(waiting: ReadonlyArray<{ readonly name: string }>): Bilingual {
  if (waiting.length === 1) {
    const { name } = waiting[0]!;
    return {
      en: `You have an invitation to ${name} that has not been answered yet. Accept it and this will work.`,
      nl: `U bent uitgenodigd voor ${name} en hebt daar nog niet op geantwoord. Doet u mee, dan werkt dit.`,
    };
  }
  return {
    en: `You have ${waiting.length} unanswered invitations. Accept one and this will work.`,
    nl:
      `U hebt ${waiting.length} uitnodigingen waarop u nog niet hebt geantwoord. ` +
      'Kies bij één daarvan Meedoen, dan werkt dit.',
  };
}

export interface JwtPayload {
  sub: string;
  email: string;
  /**
   * OPTIONAL, and deliberately so (ADR-0042).
   *
   * A token carries `sub` and `email` and nothing Ownpace-specific, because
   * that is what lets any plain OIDC issuer be enough — and being enough is
   * what makes the issuer replaceable. Which tenant a session acts on is
   * resolved from `tenant_member` (`resolveTenant`), and the ROLE has never
   * been taken from the token at all: `authenticate` overwrites it from the
   * membership row on every request, which it must, because a signature proves
   * who signed a token and not what its subject may do.
   *
   * Still READ where present, for the self-host edition's own HS256 tokens and
   * for any issuer already minting it — a claim that agrees with the database
   * costs nothing, and one that disagrees loses to the database.
   */
  tenantId?: string;
  role?: string;
  /**
   * Whether the ISSUER says it verified `email` (OIDC Core §5.1).
   *
   * Read for exactly one purpose: binding an invitation addressed to that
   * address (migration 0006). Absent or false means no binding — an issuer that
   * does not assert this is not one whose email claim can carry an
   * authorisation, and guessing in the other direction would mean whoever can
   * create an account bearing an address inherits what was invited to it.
   */
  email_verified?: boolean;
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string | string[];
}

/**
 * Get the database pool from environment.
 * For managed mode, this should be the APP_DATABASE_URL (app_user role).
 * For self-host mode, this can be the standard DATABASE_URL.
 */
export function getDbPool(): Pool {
  // Prefer APP_DATABASE_URL for managed mode (non-owner app_user role)
  // Fall back to DATABASE_URL for self-host mode
  const connectionString = process.env.APP_DATABASE_URL || process.env.DATABASE_URL;
  
  if (!connectionString) {
    throw new Error('DATABASE_URL or APP_DATABASE_URL environment variable not set');
  }
  
  return resilientPool(new Pool({ connectionString }), 'the requests');
}

/**
 * Execute a function within a tenant-scoped transaction.
 * This is the critical security gate - all tenant-specific queries must go through this.
 *
 * The source is a `Pool` in every deployment and a `LedgerDriver` in a test —
 * the parameter was typed `Pool` while `ledgerWithTenant` had always accepted
 * both, so the narrower type was describing the call sites rather than the
 * function. Widening it lets a route be exercised against PGlite with its RLS
 * actually in force, which is the only wiring that proves a tenant-scoped
 * route is tenant-scoped.
 *
 * @param tenantId - The tenant ID to scope the query to
 * @param source - The database pool (from getDbPool()), or a ledger driver
 * @param fn - The function to execute with a tenant-scoped db handle
 * @returns The result of the function
 */
export function withTenantDb<T>(
  tenantId: string,
  source: Pool | LedgerDriver,
  fn: (db: PgDatabase) => Promise<T>
): Promise<T> {
  return ledgerWithTenant(source, tenantId, fn);
}

/**
 * The discovered JWKS, keyed by issuer.
 *
 * Keyed rather than a bare singleton so that reconfiguring the issuer — which
 * tests do, and a deployment does when it switches provider — cannot be served
 * a previous issuer's keys out of a stale cache.
 */
const jwksByIssuer = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Drop the cache. Exported for tests; nothing in the request path calls it. */
export function __resetJwksCacheForTests(): void {
  jwksByIssuer.clear();
}

/**
 * Where an issuer actually publishes its keys — asked, never guessed.
 *
 * **This was `${issuer}/.well-known/jwks.json`**, with a comment naming Auth0
 * and Clerk and adding "for other issuers, they should provide the JWKS
 * endpoint". That path is an Auth0/Clerk convention and not a standard, and the
 * consequence was concrete: it works with neither issuer this project actually
 * considered (ADR-0042).
 *
 *   Zitadel   `{domain}/oauth/v2/keys`
 *   Keycloak  `{host}/realms/{realm}/protocol/openid-connect/certs`
 *
 * OIDC Discovery is the standard every compliant provider implements: fetch
 * `/.well-known/openid-configuration` and read `jwks_uri` out of it. Doing that
 * is what makes ADR-0042's "the issuer is REPLACEABLE" true rather than
 * aspirational — swapping provider becomes two environment variables, because
 * nothing here knows any provider's URL shape.
 *
 * **The document's `issuer` must equal the one we configured.** OIDC Discovery
 * §4.3 requires it, and the reason is not pedantry: without the check, anything
 * that can answer at the discovery URL — a hijacked DNS record, a
 * misconfigured proxy — can point verification at a key set it controls, and
 * every token it mints then verifies.
 */
async function discoverJwksUri(issuer: string): Promise<string> {
  const base = withoutTrailing(issuer, '/');
  const discoveryUrl = `${base}/.well-known/openid-configuration`;

  // `Awaited<ReturnType<typeof fetch>>`, not `Response`: this file imports
  // Express's `Response` type, which shadows the fetch one.
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(discoveryUrl);
  } catch (error) {
    throw new Error(
      `Could not reach the issuer's discovery document at ${discoveryUrl}. ` +
        'JWT_ISSUER must be the issuer URL, not the JWKS URL or the login page.',
      { cause: error },
    );
  }
  if (!response.ok) {
    throw new Error(
      `The issuer's discovery document at ${discoveryUrl} answered ${response.status}. ` +
        'JWT_ISSUER must be the issuer URL exactly as the provider publishes it.',
    );
  }

  const document = (await response.json()) as { issuer?: unknown; jwks_uri?: unknown };

  if (document.issuer !== issuer) {
    throw new Error(
      `The discovery document at ${discoveryUrl} declares issuer ` +
        `${JSON.stringify(document.issuer)}, but JWT_ISSUER is ${JSON.stringify(issuer)}. ` +
        'These must match exactly (OIDC Discovery §4.3) — a mismatch means the URL is ' +
        'not this issuer, and trusting its keys would verify tokens it did not mint.',
    );
  }
  if (typeof document.jwks_uri !== 'string' || document.jwks_uri === '') {
    throw new Error(
      `The discovery document at ${discoveryUrl} carries no jwks_uri. Set JWT_JWKS_URI ` +
        'explicitly if this provider genuinely does not publish one.',
    );
  }
  return document.jwks_uri;
}

/**
 * Get or create the key set for the configured issuer.
 *
 * `JWT_JWKS_URI` short-circuits discovery, as the escape hatch for a provider
 * that does not publish a discovery document or publishes a wrong one. It is
 * NOT the normal path: set it and you have pinned a URL that key rotation or a
 * provider upgrade can move underneath you.
 */
async function getJWKS(): Promise<ReturnType<typeof createRemoteJWKSet>> {
  const jwtIssuer = process.env.JWT_ISSUER;
  if (!jwtIssuer) {
    throw new Error('JWT_ISSUER not configured');
  }

  const cached = jwksByIssuer.get(jwtIssuer);
  if (cached) return cached;

  const jwksUrl = process.env.JWT_JWKS_URI || (await discoverJwksUri(jwtIssuer));

  try {
    const created = createRemoteJWKSet(new URL(jwksUrl));
    jwksByIssuer.set(jwtIssuer, created);
    return created;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    throw new Error(`Failed to fetch JWKS from ${jwksUrl}: ${errorMessage}`, { cause: error });
  }
}

/**
 * What an issuer without an audience is told, at start-up and at the door
 * (workplan 0132, 2026-10-04). setup-zitadel.sh writes both in one go, so
 * this is the hand-set path's sentence: an issuer set by hand, alone. The
 * sentence names no provider and no script of one (ADR-0042,
 * no-issuer-lock-in): it names the setting, what it holds, and the guide.
 */
const ISSUER_WITHOUT_AUDIENCE =
  'JWT_ISSUER is set and JWT_AUDIENCE is empty, so the API would accept a token the issuer ' +
  "minted for any project. Set JWT_AUDIENCE to the sign-in project's id at the identity " +
  "provider, which the managed bring-up's provider setup writes beside JWT_ISSUER " +
  '(docs/managed-bring-up.md; workplan 0132, 2026-10-04).';

/**
 * Verify a token using the managed (JWKS) path
 */
async function verifyManagedToken(token: string): Promise<JwtPayload> {
  const jwtIssuer = process.env.JWT_ISSUER;
  // NEVER undefined, and never blank. With no audience jose checks none, and a
  // token the issuer minted for any project passed (workplan 0132,
  // 2026-10-04). `assertManagedAudience` keeps such a server from starting;
  // this is the same rule at the door. It is refused before the issuer is
  // asked anything, and outside the try below, which would turn it into a
  // 401 that blames the caller's token for our configuration.
  const jwtAudience = process.env.JWT_AUDIENCE?.trim();

  if (!jwtIssuer) {
    throw new Error('JWT_ISSUER not configured for managed mode');
  }
  if (!jwtAudience) {
    throw new AuthNotConfiguredError(ISSUER_WITHOUT_AUDIENCE);
  }

  const jwks = await getJWKS();

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: jwtIssuer,
      audience: jwtAudience,
      requiredClaims: ['sub', 'email'],
    });

    // Validate required claims exist
    if (!payload.sub || !payload.email) {
      throw new Error('Missing required claims in token payload');
    }

    return payload as unknown as JwtPayload;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw error;
    }
    if (error instanceof Error) {
      throw new Error(`Token verification failed: ${error.message}`, { cause: error });
    }
    throw new Error('Token verification failed', { cause: error });
  }
}

/**
 * The NODE_ENV values under which a server with no verifier may read a token
 * without verifying it: a developer's own machine, and the tests. Compared
 * exactly, case and all (0006 §X: an outside, read-only check of 2026-12-01,
 * RSK-01 AUTH). The rule used to be the other way round, "anything but
 * `production`", so `Production`, `prod` or no NODE_ENV at all decoded a token
 * anybody could write and checked no signature. A value nobody listed here is
 * refused, at start-up (`assertTokenVerifierConfigured`) and at the door.
 */
const READS_UNVERIFIED_UNDER: ReadonlySet<string> = new Set(['development', 'test']);

function readsUnverifiedUnder(nodeEnv: string | undefined): boolean {
  return nodeEnv !== undefined && READS_UNVERIFIED_UNDER.has(nodeEnv);
}

/** What a server with no verifier, under any other NODE_ENV, says at start-up and at the door. */
const NO_VERIFIER =
  'Neither JWT_ISSUER nor JWT_SECRET is set, so a token would be read without being verified, ' +
  'which only NODE_ENV=development or NODE_ENV=test allows.';

/**
 * Thrown when verification is not configured: neither JWT_SECRET nor
 * JWT_ISSUER outside NODE_ENV `development` and `test`, or JWT_ISSUER without
 * JWT_AUDIENCE anywhere. Its message names the setting, and is the 500's
 * sentence, under `auth_not_configured` (`configurationFault`).
 */
class AuthNotConfiguredError extends Error {
  constructor(message = NO_VERIFIER) {
    super(message);
    this.name = 'AuthNotConfiguredError';
  }
}

// ====================== Tenant-membership gate (0020 T1) ======================

/**
 * Signature verification proves who SIGNED a token — not that its subject
 * belongs to the tenant it names. Anyone holding the signing secret (or an IdP
 * that assigns tenant claims without checking) can mint
 * `{tenantId: <any>, role: 'owner'}`, and RLS would then faithfully scope every
 * query to the CLAIMED tenant — the attack, not the defense. So after claim
 * verification, `authenticate` confirms `(tenantId, sub)` is an ACTIVE row in
 * `tenant_member`, and the role comes from that row, never from the token.
 *
 * The lookup runs inside `withTenant(claimedTenantId)`: the tenant_member
 * policies scope it to the claimed tenant, so a claim naming a tenant the
 * subject doesn't belong to simply finds no row and gets a 403.
 */
export type MembershipLookup = (
  tenantId: string,
  userId: string
) => Promise<{ role: string } | null>;

/** One pool for the gate — never one per request (getDbPool constructs a new Pool). */
let _authPool: Pool | null = null;
function getAuthPool(): Pool {
  if (!_authPool) _authPool = getDbPool();
  return _authPool;
}

/**
 * TEST SEAM ONLY, as `__setMembershipLookupForTests`: the statements below
 * asked of a database a test holds (PGlite, with the policies in force), so
 * what an invitation's own person may read and write is proven on the
 * statements this file sends. Null gives the gate its own pool back.
 */
export function __setAuthPoolForTests(source: Pool | LedgerDriver | null): void {
  _authPool = source as Pool | null;
}

// The claimed tenantId lands in RLS policies as a ::uuid cast; a non-UUID claim
// must read as "no membership" (403), not as a query error (500).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function lookupMembership(
  tenantId: string,
  userId: string
): Promise<{ role: string } | null> {
  if (!UUID_RE.test(tenantId)) return null;
  const rows = await ledgerWithTenant(getAuthPool(), tenantId, async (db) =>
    db
      .select({ role: tenantMember.role })
      .from(tenantMember)
      .where(
        and(
          eq(tenantMember.tenantId, tenantId),
          eq(tenantMember.userId, userId),
          eq(tenantMember.status, 'active')
        )
      )
  );
  return rows[0] ?? null;
}

let membershipLookup: MembershipLookup = lookupMembership;

/** Every tenant a subject is an active member of, with the role each gave them. */
export type MembershipsLookup = (userId: string) => Promise<Array<{ tenantId: string; role: string }>>;

/**
 * Which tenants is this subject in?
 *
 * Runs inside `withSubject`, not `withTenant`, because the whole question is
 * which tenant — and every other policy on this table keys on a tenant we do
 * not yet have. Migration 0003 adds the one SELECT policy that answers it, for
 * your own rows only; `own-membership-under-rls.unit.test.ts` proves it opens
 * nothing else.
 */
async function lookupMemberships(userId: string): Promise<Array<{ tenantId: string; role: string }>> {
  return await ledgerWithSubject(getAuthPool(), userId, async (db) =>
    db
      .select({ tenantId: tenantMember.tenantId, role: tenantMember.role })
      .from(tenantMember)
      .where(and(eq(tenantMember.userId, userId), eq(tenantMember.status, 'active'))),
  );
}

let membershipsLookup: MembershipsLookup = lookupMemberships;

/**
 * Every tenant this subject may act on. The route surface of the lookup above,
 * so `GET /api/me` does not reach past the middleware into a private binding —
 * and so the test seam swaps for it too.
 */
export function membershipsForSubject(
  userId: string,
): Promise<Array<{ tenantId: string; role: string }>> {
  return membershipsLookup(userId);
}

/** TEST SEAM ONLY, as `__setMembershipLookupForTests`. */
export function __setMembershipsLookupForTests(fn: MembershipsLookup | null): void {
  membershipsLookup = fn ?? lookupMemberships;
}

/** A membership row's stored address, beside the organisation it belongs to. */
export interface StoredLabel {
  readonly tenantId: string;
  readonly email: string;
}

/**
 * WHICH STORED LABELS NO LONGER MATCH THE VERIFIED CLAIM (workplan 0102 T3).
 *
 * Pure on purpose: the rule is the part worth reading, and it can be read
 * without a database in front of it.
 *
 * CASE-INSENSITIVE, because the comparison decides whether to WRITE. A provider
 * that starts asserting `Pat@example.com` where it used to assert
 * `pat@example.com` is asserting the same address, and treating that as a change
 * would put an UPDATE on every sign-in for the rest of the deployment's life.
 * The claim is written verbatim when it genuinely differs; the old casing is
 * kept when it does not.
 */
export function labelsToUpdate(
  rows: ReadonlyArray<StoredLabel>,
  claimed: string | undefined,
  emailVerified: boolean | undefined,
): string[] {
  // ONLY WHAT THE ISSUER VOUCHED FOR. An unverified claim is a typo or somebody
  // else's inbox, and migration 0006 already refuses to bind an invitation on
  // one — the same address, held to the same standard.
  if (emailVerified !== true) return [];
  const next = claimed?.trim();
  if (!next) return [];
  const lowered = next.toLowerCase();
  return rows.filter((r) => r.email.trim().toLowerCase() !== lowered).map((r) => r.tenantId);
}

/**
 * MAKE THE MEMBERSHIP LABEL FOLLOW THE VERIFIED CLAIM (workplan 0102 T3).
 *
 * `tenant_member.email` was written once, when the row was created, and nothing
 * ever updated it. `sub` is the identity (ADR-0042, amended) so a person who
 * changes their address at the provider keeps every membership — that part was
 * always safe. What went stale is the LABEL, and the asymmetry is the sting:
 * `GET /api/me` reports the claim, so the person who moved sees the new address
 * everywhere, while everyone else in their organisation goes on seeing the old
 * one in the members table. The one person who could report it is the one
 * person who cannot see it.
 *
 * ONLY ROWS THAT ALREADY CARRY THIS SUBJECT. An `invited` row is addressed to an
 * email with no subject on it yet; rewriting one would be CLAIMING an
 * invitation, which workplan 0099 deliberately made an offer somebody answers.
 * `status = 'active'` is what keeps those out.
 *
 * THROUGH THE TENANT-SCOPED POLICY, not a self-service one. Migration 0003
 * reasoned it out when it added `own_membership_select`: "reading which tenants
 * you belong to is answering a question about yourself; changing your own role
 * or admitting yourself to a tenant is not". That still holds — and a
 * self-service UPDATE policy could not restrict which COLUMN changes, because
 * RLS is row-level. So the write runs with both settings, in the tenant this
 * subject was just read to be an active member of.
 *
 * AND THE STATEMENT CARRIES `user_id`. Without that predicate the tenant-scoped
 * policy would permit rewriting the address of every member in the
 * organisation. It is the one line between this being a label following a claim
 * and this being a way to overwrite a table, which is why
 * `me.integration.test.ts` seeds a second member and proves they are untouched
 * rather than trusting a reading of the code.
 *
 * Returns how many rows moved — 0 on nearly every call, which is the point.
 */
export async function reconcileMemberEmail(
  userId: string,
  claimed: string | undefined,
  emailVerified: boolean | undefined,
): Promise<number> {
  if (emailVerified !== true) return 0;
  const next = claimed?.trim();
  if (!next) return 0;

  // Read first, write only if it differs. This runs on `/api/me`, which a client
  // calls on every sign-in; an unconditional UPDATE would be a write on a read
  // path for a value that is nearly always already correct.
  const rows: StoredLabel[] = await ledgerWithSubject(getAuthPool(), userId, async (db) =>
    db
      .select({ tenantId: tenantMember.tenantId, email: tenantMember.email })
      .from(tenantMember)
      .where(and(eq(tenantMember.userId, userId), eq(tenantMember.status, 'active'))),
  );

  let moved = 0;
  for (const tenantId of labelsToUpdate(rows, next, emailVerified)) {
    moved += await ledgerWithSubjectAndTenant(
      getAuthPool(),
      userId,
      tenantId,
      async (db) => {
        const updated = await db
          .update(tenantMember)
          .set({ email: next, updatedAt: new Date() })
          .where(
            and(
              // THE PREDICATE. See above: without it this rewrites everybody.
              eq(tenantMember.userId, userId),
              eq(tenantMember.tenantId, tenantId),
              eq(tenantMember.status, 'active'),
            ),
          )
          .returning({ id: tenantMember.id });
        return updated.length;
      },
    );
  }
  return moved;
}

/**
 * THE ROW IS ADDRESSED TO THIS VERIFIED ADDRESS, in any case and without the
 * spaces around it (managed 0059; workplan 0156 §3).
 *
 * The policies decide what may be seen and claimed; this narrows the statement
 * to the same rows, by the same rule. It used to be `eq(email, …)`, exact, so
 * an organisation granted to `Jan@Example.nl` never bound for a provider that
 * verified `jan@example.nl`. `lower(btrim(...))` is how the rest of the system
 * already decides two addresses are one person (`labelsToUpdate` above,
 * managed 0020's index, the access queue's owner check).
 */
function addressedTo(address: string) {
  return sql`lower(btrim(${tenantMember.email})) = lower(btrim(${address}))`;
}

/**
 * ONE OPEN INVITATION PER ORGANISATION, AND NONE TO ONE YOU ARE ALREADY IN.
 *
 * Until managed 0059 the Team page refused only an exact repeat, so an
 * organisation can hold rows from before it that now match one person twice:
 * an invitation to `Pat@Example.com` beside the member `pat@example.com`, or
 * two open invitations to one address in other capitals. Offered as they are,
 * the person is invited to an organisation they are in, or to one twice, and
 * accepting writes their subject into a second row of that organisation,
 * which UNIQUE (tenant_id, user_id) refuses as a 500.
 *
 * So the offer and the acceptance both take the FIRST open invitation to the
 * address in each organisation (oldest `invited_at`, then `id`), so the role
 * offered is the role accepting gives, and neither takes a row in an
 * organisation where this subject already has one. What is left over stays
 * `invited` on the Team list, where an owner can remove it. Declining still
 * answers every open row: no is no to the organisation.
 *
 * Both only narrow. The subqueries read under the same policies as the
 * statement: an open invitation to the verified address (0059), and the
 * subject's own rows (`own_membership_select`, 0003).
 */
function firstOpenInvitationNotYetJoined(address: string, userId: string) {
  return sql`${tenantMember.id} = (
      SELECT first_open.id FROM tenant_member first_open
       WHERE first_open.tenant_id = ${tenantMember.tenantId}
         AND first_open.status = 'invited'
         AND lower(btrim(first_open.email)) = lower(btrim(${address}))
       ORDER BY first_open.invited_at, first_open.id
       LIMIT 1)
    AND NOT EXISTS (
      SELECT 1 FROM tenant_member mine
       WHERE mine.tenant_id = ${tenantMember.tenantId}
         AND mine.user_id = ${userId})`;
}

/**
 * THE ORGANISATION STILL TAKES SOMEBODY IN: it is not closed, and it is not
 * being erased (workplan 0139 T7 (b), 2026-11-20).
 *
 * None of the statements below read `tenant.status`, so a closed
 * organisation's open rows went on binding. On live, an organisation a granted
 * request had made, which nobody had signed in to, was closed from the support
 * page; two days later somebody signed up with that address, and their first
 * sign-in bound them to it as an active owner. A closed organisation starts
 * nothing (409 `account_closed`), so they landed in one they could not use and
 * were never sent to ask for another. An invitation into a closed organisation
 * was offered, and could be accepted, the same way.
 *
 * So the claim of a requested organisation, the list of invitations and the
 * acceptance of one each ask the organisation too. A row they pass over stays
 * exactly as it was, `invited`: the claim runs at every sign-in, so a reopen
 * before the erasure gives it back at the next one, and the purge takes it
 * with the organisation. Declining is left alone: it binds nobody and joins
 * nothing.
 *
 * `suspended` STILL TAKES SOMEBODY IN, as before. `closed` and `deleting` are
 * the two states the erasure acts on: a close sets its day
 * (`tenant_closure.purge_after`), and `deleting` is the purge running. Nothing
 * writes `suspended` (`organisation-open.ts` in the ledger), and no purge picks
 * it. Whatever writes it first will mean a hold on an organisation that comes
 * back, and the person it was made for is better in it then than told to ask
 * for access meanwhile, which could make them a second one. Every door already
 * refuses work in it, as in any organisation that is not `active`. Written as
 * the states that take somebody in rather than the two that do not, so that a
 * state added to the CHECK later binds nobody until somebody decides it should.
 *
 * READ UNDER THE INVITEE'S OWN POLICIES, with no tenant scope.
 * `tenant_isolation_select` matches nothing there (ledger 0028), and
 * `see_tenant_you_were_invited_to` (managed 0008, in any case since 0059)
 * admits exactly the organisations holding an open invitation to the verified
 * address: every row these statements touch is one, still `invited` in the
 * statement's snapshot. Without that policy the subquery reads no organisation
 * and every claim matches nothing, silently, which is why the integration test
 * binds an open organisation beside a closed one in the same sign-in. And
 * `EXISTS` of the states that take somebody in, never `NOT EXISTS` of the two
 * that do not: an organisation the invitee could not read would count as open.
 */
function itsOrganisationTakesMembers() {
  return sql`EXISTS (
      SELECT 1 FROM tenant org
       WHERE org.id = ${tenantMember.tenantId}
         AND org.status IN ('active', 'suspended'))`;
}

/**
 * IN AN ORGANISATION ALREADY (2026-12-23): asked by the two doors below that
 * write a membership for this account, in the transaction that writes it
 * (`one-organisation.ts` says why an account has only one).
 *
 * Every organisation counts, a closed one included, and `suspended` beside
 * `active`: `resolveTenant` counts the subject's active rows whatever their
 * organisation's state, and a suspended one becomes active again by one UPDATE.
 *
 * BEHIND A LOCK ON THE ACCOUNT, held to the end of the transaction. Two
 * invitations accepted at the same moment would each read "in none" and both
 * write. The rows are the subject's own (`own_membership_select`, 0003).
 */
async function inAnOrganisationAlready(db: PgDatabase, userId: string): Promise<boolean> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`member:${userId}`}, 0))`);
  const mine = await db
    .select({ id: tenantMember.id })
    .from(tenantMember)
    .where(and(eq(tenantMember.userId, userId), inArray(tenantMember.status, ['active', 'suspended'])))
    .limit(1);
  return mine.length > 0;
}

/**
 * The verified address to match invitations by, or nothing.
 *
 * Nothing unless the issuer asserted `email_verified: true`, and nothing for a
 * blank claim: a blank address names nobody, and managed 0059 matches no row
 * on one either.
 */
function verifiedAddress(
  email: string | undefined,
  emailVerified: boolean | undefined,
): string | undefined {
  if (emailVerified !== true) return undefined;
  return email?.trim() || undefined;
}

/**
 * Bind any invitation addressed to this subject's VERIFIED email (0093 T6).
 *
 * Called at one moment only: when tenant resolution is about to refuse somebody
 * for having no membership anywhere. That is precisely the state a person is in
 * the first time they sign in after their access request was granted — the
 * organisation exists, the owner row exists, and it is addressed to their email
 * with a `pending:` placeholder where their subject will go.
 *
 * **The database decides what may be claimed**, not this function: migration
 * 0006's policy requires the row to be an open invitation to `app.current_email`
 * (in any case since managed 0059) and requires the result to name this subject
 * and be active. All this does is refuse to set that setting at all unless the
 * issuer asserted the address, and run the statement.
 *
 * Returns how many invitations were bound, which the caller uses to decide
 * whether re-resolving is worth a second round trip.
 */
/**
 * The open invitations addressed to a verified address (workplan 0099).
 *
 * **This used to be a write.** `claimInvitations` bound EVERY invitation for
 * your address the first time you signed in, silently — which was right when
 * the only invitations were ones an operator had just granted and told you
 * about, and wrong as soon as anybody could be invited to a second
 * organisation. Nobody was ever asked, and there was no way to say no.
 *
 * So it reads now, and the answering is three separate, deliberate acts.
 *
 * No verified address means no invitations, not an error: an issuer that will
 * not assert `email_verified` gets an empty list, exactly as it got no claim
 * before. Email is not identity, and a verified email is only a claim the
 * issuer is willing to stand behind.
 */
export interface PendingInvitation {
  readonly tenantId: string;
  readonly name: string;
  readonly role: string;
  readonly invitedAt: string | null;
  /**
   * Present when joining takes this account out of an organisation of its own
   * that holds nothing (`own-organisation-gives-way.ts`): the page says so
   * before *Join* is pressed. Absent for somebody in none, and for somebody in
   * one that stands, whose *Join* is refused as before.
   */
  readonly joining?: 'leavesOwn';
  /**
   * Who invited (workplan 0189 T18, small finding i; managed 0081): the
   * address they sign in with, and the name they gave where they gave one,
   * as the invitation's own row keeps them. Absent for an invitation made
   * before that was kept, and for one whose inviter's sign-in carried no
   * address: the page then names nobody.
   */
  readonly invitedBy?: WhoInvited;
}

export async function pendingInvitations(
  userId: string,
  email: string | undefined,
  emailVerified: boolean | undefined,
): Promise<PendingInvitation[]> {
  const address = verifiedAddress(email, emailVerified);
  if (!address) return [];

  return await ledgerWithSubject(
    getAuthPool(),
    userId,
    async (db) => {
      // The join reads `tenant` with NO tenant scope, which is only possible
      // because migration 0008 gives an invitee a policy of their own — and
      // only survives because ledger 0028 stopped `tenant_isolation_select`
      // RAISING on the empty string. Both halves are load-bearing.
      const rows = await db
        .select({
          tenantId: tenantMember.tenantId,
          name: tenantTable.name,
          role: tenantMember.role,
          invitedAt: tenantMember.invitedAt,
          // Their own invitation's row, which `see_own_invitation` shows them:
          // who invited is a copy on it, and no row of the inviter's is read.
          invitedByEmail: tenantMember.invitedByEmail,
          invitedByName: tenantMember.invitedByName,
        })
        .from(tenantMember)
        .innerJoin(tenantTable, eq(tenantTable.id, tenantMember.tenantId))
        .where(
          and(
            addressedTo(address),
            eq(tenantMember.status, 'invited'),
            // ONLY WHAT SOMEBODY ELSE STARTED (migration 0021, owner decision
            // 2026-09-01). A `requested` row is the answer to this person's own
            // ask — `claimRequestedMembership` below binds it, and listing it
            // here would put "You have been invited" over an organisation they
            // asked for and were granted.
            eq(tenantMember.origin, 'invited'),
            // Once per organisation, and not to one they are in (see the helper).
            firstOpenInvitationNotYetJoined(address, userId),
            // Never to one that is closed or being erased (see the helper).
            itsOrganisationTakesMembers(),
          ),
        );
      // Asked only where something is offered: what *Join* would do to an
      // organisation of their own.
      const leavesOwn = rows.length > 0 && (await ownOrganisation(db, userId)).state === 'givesWay';
      return rows.map((r) => {
        // Read again when read: a value the writer would refuse is nobody.
        const invitedBy = whoInvitedFrom({ email: r.invitedByEmail, name: r.invitedByName });
        return {
          tenantId: r.tenantId,
          name: r.name,
          role: r.role,
          invitedAt: r.invitedAt ? new Date(r.invitedAt).toISOString() : null,
          ...(leavesOwn ? { joining: 'leavesOwn' as const } : {}),
          ...(invitedBy ? { invitedBy } : {}),
        };
      });
    },
    { verifiedEmail: address },
  );
}

/**
 * Bind the organisation this person ASKED FOR (migration 0021, owner decision
 * 2026-09-01).
 *
 * ## Why this is a write where `pendingInvitations` is a read
 *
 * Workplan 0099 turned invitation-claiming from a silent write into a question,
 * and was right: `members.ts` lets anybody inside an organisation add any
 * address to it, so binding on sight meant reading your own account joined you
 * to a stranger's organisation with nobody ever asked. That decision stands for
 * every `invited` row and this function cannot touch one.
 *
 * A `requested` row is the other event. The person filled in the public form,
 * a human operator read it and said yes, and `access-requests.ts` created an
 * organisation FOR THEM with them as its only owner. There is no third party
 * and nothing to consent to. The owner met the screen himself on 2026-09-01 —
 * ask, grant, sign in, and then "You have been invited… Joining is your choice"
 * — and called it what it is: the same question, asked twice.
 *
 * ## What still guards it
 *
 * A VERIFIED address, or nothing happens. Email is not identity, and a grant to
 * an address does not become somebody's organisation because they typed it into
 * a provider.
 *
 * The POLICY authorises, not this function (migration 0006's
 * `claim_own_invitation`, in any case since managed 0059): open invitation to
 * `app.current_email`, and the result must be active and name this subject.
 * All this adds is the narrowing `origin = 'requested'` — it cannot widen what
 * the policy allows, and it never writes `origin`.
 *
 * AN ORGANISATION THAT STILL TAKES SOMEBODY IN (2026-11-20): never one closed,
 * or being erased, before its person came (`itsOrganisationTakesMembers`
 * above). Its row stays `invited`, this answers 0, and `GET /api/me` reports no
 * organisation, so they are sent to ask for access rather than into one that
 * starts nothing. A reopen before the erasure binds it at the next sign-in.
 *
 * ONE, AND ONLY FOR SOMEBODY IN NONE (2026-12-23). It bound every requested row
 * of the address at once, and whoever had a membership already got another, so
 * a person granted twice, or in their family's organisation when their own was
 * granted, was locked out of all of them (`one-organisation.ts`). The oldest
 * binds; the others stay `invited`, where the operator's housekeeping lists
 * them (`stale-invitation`).
 *
 * ## Called at ONE moment
 *
 * `GET /api/me`, before the memberships are read. That is the one call every
 * sign-in makes, and the state this exists for — granted, never signed in — is
 * exactly the state somebody is in the first time they arrive.
 *
 * Returns how many rows bound, nought or one. Nought is the ordinary answer,
 * and it costs the one read that finds nothing to take up.
 */
export async function claimRequestedMembership(
  userId: string,
  email: string | undefined,
  emailVerified: boolean | undefined,
): Promise<number> {
  const address = verifiedAddress(email, emailVerified);
  if (!address) return 0;

  const bound = await ledgerWithSubject(
    getAuthPool(),
    userId,
    async (db) => {
      const theirs = and(
        addressedTo(address),
        eq(tenantMember.status, 'invited'),
        eq(tenantMember.origin, 'requested'),
        // Not into one closed, or being erased, before they came.
        itsOrganisationTakesMembers(),
      );
      const [first] = await db
        .select({ id: tenantMember.id, tenantId: tenantMember.tenantId })
        .from(tenantMember)
        .where(theirs)
        .orderBy(asc(tenantMember.invitedAt), asc(tenantMember.id))
        .limit(1);
      if (!first) return [];
      if (await inAnOrganisationAlready(db, userId)) {
        log.info(`[auth] ${userId} is in an organisation already; the one granted to them (${first.tenantId}) waits`);
        return [];
      }
      return await db
        .update(tenantMember)
        .set({ userId, status: 'active', joinedAt: new Date() })
        .where(and(eq(tenantMember.id, first.id), theirs))
        .returning({ tenantId: tenantMember.tenantId });
    },
    { verifiedEmail: address },
  );

  for (const row of bound) {
    log.info(`[auth] ${userId} took up the organisation they asked for (${row.tenantId})`);
  }
  return bound.length;
}

/**
 * What became of an answer. `notFound` covers invisible and absent alike;
 * `inOneAlready` is an acceptance refused because the account has an
 * organisation, with nothing written; `acceptedAndLeftOwn` is an acceptance
 * for which an organisation of the account's own, which held nothing, gave way
 * (`own-organisation-gives-way.ts`).
 */
export type InvitationAnswer = 'accepted' | 'acceptedAndLeftOwn' | 'declined' | 'notFound' | 'inOneAlready';

/** The invitation was gone once the account had left its own organisation: everything is rolled back. */
class InvitationGoneMeanwhile extends Error {}

/**
 * Say yes to ONE named organisation.
 *
 * Named, never "all of them": accepting is joining, and joining three things
 * because you meant to join one is the bug the old blanket claim actually was.
 *
 * The policy does the authorising (migration 0006). This narrows the statement
 * to one tenant, and to one that still takes somebody in; it does not decide
 * who may run it.
 *
 * AND NOT A SECOND ORGANISATION (2026-12-23, `one-organisation.ts`): somebody
 * in one already is refused before anything is written. Only for an invitation
 * that is really theirs: one that is not there stays `notFound` for everybody.
 *
 * UNLESS THEIR OWN GIVES WAY (the owner, 2026-12-24): an organisation of
 * their own with nobody else in it, that holds nothing, is left first, in this
 * transaction (`own-organisation-gives-way.ts`). Somebody we let in who is
 * then invited by their family could join nothing until an operator ended
 * theirs by hand.
 */
export async function acceptInvitation(
  userId: string,
  email: string | undefined,
  emailVerified: boolean | undefined,
  tenantId: string,
): Promise<InvitationAnswer> {
  const address = verifiedAddress(email, emailVerified);
  if (!address) return 'notFound';

  const accept = (): Promise<InvitationAnswer> =>
    ledgerWithSubject(
      getAuthPool(),
      userId,
      async (db): Promise<InvitationAnswer> => {
        const offered = and(
          eq(tenantMember.tenantId, tenantId),
          addressedTo(address),
          eq(tenantMember.status, 'invited'),
          // The row that was offered, and none in an organisation this
          // subject is already in: 404, not UNIQUE's 500 (see the helper).
          firstOpenInvitationNotYetJoined(address, userId),
          // Nor in one that is closed or being erased: 404, as for a row
          // that is not offered (see the helper).
          itsOrganisationTakesMembers(),
        );
        let leftOwn = false;
        if (await inAnOrganisationAlready(db, userId)) {
          const [theirs] = await db.select({ id: tenantMember.id }).from(tenantMember).where(offered).limit(1);
          if (!theirs) return 'notFound';
          // Behind the account's lock, which `inAnOrganisationAlready` holds
          // to the end: what is read here is what is acted on.
          const standing = await ownOrganisation(db, userId);
          if (standing.state !== 'givesWay' || !(await leaveOwnOrganisation(db, userId, standing.own))) {
            return 'inOneAlready';
          }
          leftOwn = true;
        }
        const bound = await db
          .update(tenantMember)
          // Who invited goes with the answer (workplan 0189 T18, i): it was
          // kept for the page where the invitation is answered, and no longer.
          .set({ userId, status: 'active', joinedAt: new Date(), invitedByEmail: null, invitedByName: null })
          .where(offered)
          .returning({ tenantId: tenantMember.tenantId });
        if (bound.length > 0) return leftOwn ? 'acceptedAndLeftOwn' : 'accepted';
        // Withdrawn between the read and the write. Whoever left their own
        // organisation for it has not: thrown, so that nothing is committed.
        if (leftOwn) throw new InvitationGoneMeanwhile();
        return 'notFound';
      },
      { verifiedEmail: address },
    );

  let answer: InvitationAnswer;
  try {
    answer = await accept();
  } catch (error) {
    if (!(error instanceof InvitationGoneMeanwhile)) throw error;
    answer = 'notFound';
  }

  if (answer === 'accepted') log.info(`[auth] ${userId} accepted an invitation to ${tenantId}`);
  if (answer === 'acceptedAndLeftOwn') {
    log.info(`[auth] ${userId} accepted an invitation to ${tenantId}, and left an organisation of their own that held nothing`);
  }
  return answer;
}

/**
 * Say no, and stay unlinked to the thing you refused.
 *
 * **`user_id` is deliberately not set.** Accepting binds your subject because
 * that is what joining means; declining must not, or the table would hold a
 * permanent link between a person and an organisation they refused — readable
 * by that organisation's operator. Migration 0008's WITH CHECK enforces it
 * (`user_id LIKE 'pending:%'`) rather than trusting this function, and that
 * check is also what stops the same statement being used to write somebody
 * else's subject into a declined row and block them from ever joining.
 *
 * What the row records afterwards is that THE ADDRESS was invited and said no.
 */
export async function declineInvitation(
  userId: string,
  email: string | undefined,
  emailVerified: boolean | undefined,
  tenantId: string,
): Promise<InvitationAnswer> {
  const address = verifiedAddress(email, emailVerified);
  if (!address) return 'notFound';

  const refused = await ledgerWithSubject(
    getAuthPool(),
    userId,
    async (db) =>
      await db
        .update(tenantMember)
        // And who invited goes with it, as on a yes (workplan 0189 T18, i).
        .set({ status: 'declined', invitedByEmail: null, invitedByName: null })
        .where(
          and(
            eq(tenantMember.tenantId, tenantId),
            addressedTo(address),
            eq(tenantMember.status, 'invited'),
          ),
        )
        .returning({ tenantId: tenantMember.tenantId }),
    { verifiedEmail: address },
  );

  if (refused.length === 0) return 'notFound';
  // Logged WITHOUT the address: a refusal is the one outcome where the person
  // has actively asked not to be associated with this organisation, and logs
  // travel further than the database does (§17).
  log.info(`[auth] an invitation to ${tenantId} was declined`);
  return 'declined';
}

/**
 * Is this subject a platform operator (workplan 0093 T6)?
 *
 * Asks the database under the subject's own scope, where migration 0005's
 * policy narrows `platform_operator` to YOUR OWN row — so this can answer "am
 * I one" and could not answer "who else is" even if a caller wanted it to.
 *
 * It is NOT what authorises the operator routes; those are authorised by the
 * policies on `access_request` itself. This exists so a client can know whether
 * to show the queue at all, and a client being wrong about that shows or hides
 * a link, nothing more.
 */
export async function isPlatformOperator(userId: string): Promise<boolean> {
  const rows = await ledgerWithSubject(getAuthPool(), userId, async (db) =>
    db
      .select({ userId: platformOperator.userId })
      .from(platformOperator)
      .where(eq(platformOperator.userId, userId)),
  );
  return rows.length > 0;
}

/** What a request may say when its subject belongs to more than one tenant. */
export const TENANT_HEADER = 'x-ownpace-tenant';

/**
 * Which tenant this request acts on.
 *
 * In order, and the order is the point:
 *
 *  1. **The `X-Ownpace-Tenant` header**, when the caller named one. It is a
 *     REQUEST for a tenant and not a grant of one — the membership gate still
 *     has to find an active row before anything is served, exactly as it does
 *     for a claim. Nothing here is trusted; this only decides which tenant gets
 *     checked.
 *  2. **The token's `tenantId`**, where an issuer still mints one. The
 *     self-host edition's own HS256 tokens carry it, and so will any managed
 *     deployment that has not yet moved — so this keeps working rather than
 *     breaking every existing session on the day the claim stops being required.
 *  3. **The subject's ONE membership**, which is the ordinary case: invite-only
 *     means almost everybody belongs to exactly one tenant, and asking them to
 *     say so would be asking a question with one possible answer.
 *
 * Several memberships and no explicit choice is the one case that cannot be
 * guessed. Picking the first would silently serve somebody the wrong
 * organisation's mail; so it refuses, and the refusal NAMES the choices, because
 * a client that has to ask which tenant needs to know what the options are. Its
 * sentence is for the person: the web app sends no header, so naming one is a
 * program's answer (2026-12-23), and since that day no door gives an account a
 * second organisation (`one-organisation.ts`). Whoever has two from before reads
 * it on every screen.
 *
 * An id the caller named, in the header or the claim, is answered in lower
 * case, the one spelling the database gives a uuid. The database reads either
 * case as the same organisation, but an id is also a key outside it: the
 * organisation's migrations lock (`holdTheOrganisationsMigrations`) and the
 * grant links' are keyed on it, and `ABC…` and `abc…` would otherwise take two
 * locks for one organisation (workplan 0162 T1's review).
 */
export async function resolveTenant(
  payload: JwtPayload,
  requested: string | undefined,
): Promise<
  | { tenantId: string }
  | { refusal: { status: number; said: Refusal; fields?: DoorFields } }
> {
  const asked = requested?.trim();
  if (asked) return { tenantId: asked.toLowerCase() };
  if (payload.tenantId) return { tenantId: payload.tenantId.toLowerCase() };

  const memberships = await membershipsLookup(payload.sub);
  if (memberships.length === 1) return { tenantId: memberships[0]!.tenantId };

  if (memberships.length === 0) {
    return { refusal: { status: 403, said: NO_MEMBERSHIP } };
  }

  return {
    refusal: {
      status: 400,
      said: { error: 'tenant_required', ...messagePair(IN_MORE_THAN_ONE) },
      // The choices, beside the refusal: a client that has to ask which
      // organisation needs to know what the options are.
      fields: { tenants: memberships.map((m) => ({ tenantId: m.tenantId, role: m.role })) },
    },
  };
}

/**
 * TEST SEAM ONLY. Unit tests exercise `authenticate` without a database; this
 * swaps the tenant_member lookup for a fake (pass null to restore the real one).
 * Production code must never call it — the gate has no bypass by construction.
 */
export function __setMembershipLookupForTests(fn: MembershipLookup | null): void {
  membershipLookup = fn ?? lookupMembership;
}

/**
 * Choose the verification mode. The managed **JWKS** path (JWT_ISSUER) takes
 * precedence over a symmetric JWT_SECRET: if an operator configures JWKS, a
 * lingering JWT_SECRET must NOT silently downgrade verification to the shared
 * secret (which the managed compose ships with a known default). Self-host uses
 * JWT_SECRET; with neither configured we're in dev mode. Pure — exported for tests.
 */
export function selectAuthMode(jwtIssuer?: string, jwtSecret?: string): 'managed' | 'local' | 'dev' {
  if (jwtIssuer) return 'managed';
  if (jwtSecret) return 'local';
  return 'dev';
}

/**
 * `sub` and `email`, and nothing else (ADR-0042).
 *
 * It used to demand `tenantId` and `role` too. `role` was already dead weight —
 * `authenticate` overwrites it from `tenant_member` eleven lines after reading
 * it — and `tenantId` is not a fact about the user at all: it is which tenant
 * the session is acting on, which the database can answer from the subject.
 * Requiring either meant every issuer had to be taught Ownpace's tenancy model,
 * which is exactly the coupling that would have made the provider unswappable.
 */
function assertRequiredClaims(payload: JwtPayload): void {
  if (!payload.sub || !payload.email) {
    throw new Error('Missing required claims in token payload');
  }
}

/**
 * Verify a bearer token and return its validated payload. The single source of
 * truth for `authenticate` (and `authenticateSubject`), so none can trust an
 * unverified token. Throws on any verification/claim/config failure.
 */
export async function verifyToken(token: string): Promise<JwtPayload> {
  const mode = selectAuthMode(process.env.JWT_ISSUER, process.env.JWT_SECRET);

  if (mode === 'managed') {
    return await notSignedOut(token, await verifyManagedToken(token));
  }

  if (mode === 'local') {
    // Pin the algorithm — never let the token's own header pick the algorithm.
    const payload = jwt.verify(token, process.env.JWT_SECRET!, { algorithms: ['HS256'] }) as JwtPayload;
    assertRequiredClaims(payload);
    return await notSignedOut(token, payload);
  }

  // Dev mode: no verifier configured. Only under NODE_ENV `development` or
  // `test`, exactly; any other value, unset included, is refused.
  if (!readsUnverifiedUnder(process.env.NODE_ENV)) {
    throw new AuthNotConfiguredError();
  }
  log.warn('JWT verification disabled - development mode');
  const decoded = decodeJwt(token) as unknown as JwtPayload;
  if (!decoded || typeof decoded !== 'object') {
    throw new Error('Invalid token format');
  }
  assertRequiredClaims(decoded);
  return decoded;
}

// ================= A sign-in that was ended (workplan 0158) =================

/**
 * SIGNING OUT ENDS THE TOKEN HERE, NOT ONLY THE COOKIE (the sweep of
 * 2026-12-23; managed migration 0077).
 *
 * Every check above is the token's own: who signed it, for whom, until when.
 * None knows that its person signed out, so a signed-out token went on being a
 * sign-in until its own time ran out, for anybody who held a copy. The list is
 * what knows: the sign-out writes the token's digest on it
 * (`endTheSignInOf`, called by the session routes), and `verifyToken` asks it
 * for every token that has passed the checks above, whichever way the token
 * came, header or cookie, and at the hand-over that would make a new cookie of
 * it. A token that fails those checks is never looked up: a flood of made-up
 * tokens costs the database nothing.
 *
 * Not in dev mode, which reads a token without verifying it and has no
 * database wired (`authenticate`): there is nothing to protect there, and
 * nothing to ask.
 */
export interface EndedSignIns {
  /** Whether the sign-in this token is was ended. */
  wasEnded(token: string): Promise<boolean>;
  /** Write that it was. `tokenEndsAt` is the token's own end, null when it names none. */
  end(token: string, tokenEndsAt: Date | null): Promise<void>;
}

/** The list in the database, asked as the request path's own role. */
const endedSignInsInTheDatabase: EndedSignIns = {
  wasEnded: (token) => signInWasEnded(drizzle(getAuthPool()) as unknown as PgDatabase, token),
  end: (token, tokenEndsAt) => endSignIn(drizzle(getAuthPool()) as unknown as PgDatabase, token, tokenEndsAt),
};

let endedSignIns: EndedSignIns = endedSignInsInTheDatabase;

/** TEST SEAM ONLY, as `__setMembershipLookupForTests`: a list that needs no database. */
export function __setEndedSignInsForTests(list: EndedSignIns | null): void {
  endedSignIns = list ?? endedSignInsInTheDatabase;
}

/** The sign-in this token is was ended by signing out. */
export class SignInEndedError extends Error {
  constructor() {
    super('The sign-in this token is was ended by signing out');
    this.name = 'SignInEndedError';
  }
}

/** The payload of a token that verified, unless its sign-in was ended. */
async function notSignedOut(token: string, payload: JwtPayload): Promise<JwtPayload> {
  if (await endedSignIns.wasEnded(token)) throw new SignInEndedError();
  return payload;
}

/** A verification that failed because the token is past its own time, whichever verifier said so. */
export function pastItsOwnTime(error: unknown): boolean {
  return (
    error instanceof jwt.TokenExpiredError || (error instanceof Error && error.cause instanceof joseErrors.JWTExpired)
  );
}

/**
 * End the sign-in a token is, for the sign-out. The answer is whether the
 * token is worth nothing at this API from now on:
 *
 * - `true` when it verified and its end is now written, when it was ended
 *   before, and when it is past its own time, which the verification refuses
 *   by itself;
 * - `false` when that cannot be said: the token could not be verified for
 *   another reason (the issuer's keys not reachable, our own configuration),
 *   or the list could not be written. The token may then still be a sign-in,
 *   and the caller must treat it as one.
 *
 * It never throws: a sign-out is never blocked by this leg. What went wrong
 * is logged, as an error, because a sign-out that ended nothing here is
 * something an operator must hear of. In dev mode there is no list, and the
 * answer is `true`: such a token was never verified to begin with.
 */
export async function endTheSignInOf(token: string): Promise<boolean> {
  if (selectAuthMode(process.env.JWT_ISSUER, process.env.JWT_SECRET) === 'dev') return true;
  let payload: JwtPayload;
  try {
    payload = await verifyToken(token);
  } catch (error) {
    if (error instanceof SignInEndedError || pastItsOwnTime(error)) return true;
    log.error(
      `[auth] a sign-out could not verify its token, so its sign-in is not ended at this API: ${loggableWords(error)}`,
    );
    return false;
  }
  try {
    const exp = (payload as { exp?: unknown }).exp;
    await endedSignIns.end(token, typeof exp === 'number' ? new Date(exp * 1000) : null);
    return true;
  } catch (error) {
    log.error(
      `[auth] a sign-out could not be written, so its token stays a sign-in until its own time ends: ${loggableWords(error)}`,
    );
    return false;
  }
}

/**
 * Boot-time refusal of known-placeholder auth secrets in production (0020 T2).
 *
 * With the membership gate, JWT_SECRET is the outer wall of the tenancy
 * boundary — a deployment running the placeholder value is a deployment whose
 * signing key is committed to a public repository. Refusing to boot is the only
 * honest failure: every later request would be authenticated theater. Pure and
 * exported for tests; index.ts calls it before starting the server.
 */
const PLACEHOLDER_JWT_SECRETS = new Set([
  'change-this-in-production', // managed.yml's old default (now removed) + managed.env.example
  // What the root .env.example shipped before its JWT_SECRET went blank; a
  // .env copied from it back then may still carry it.
  'your-super-secret-jwt-key-change-in-production',
]);

export function assertProductionAuthConfig(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== 'production') return;
  const mode = selectAuthMode(env.JWT_ISSUER, env.JWT_SECRET);
  if (mode === 'local' && PLACEHOLDER_JWT_SECRETS.has(env.JWT_SECRET!)) {
    throw new Error(
      'JWT_SECRET is a known placeholder value. In production it is the tenancy ' +
        'boundary: generate a real secret (openssl rand -hex 32), set it in .env, ' +
        'and re-mint any tokens signed with the old value.'
    );
  }
}

/**
 * Boot-time refusal of an issuer without an audience (workplan 0132,
 * 2026-10-04).
 *
 * With JWT_ISSUER set (managed, JWKS mode) and JWT_AUDIENCE empty, the
 * verifier had no audience to check, so any token the issuer minted, for any
 * project, opened this API. Fatal on every NODE_ENV, not only production: the
 * OTA stack runs development by the owner's choice (0132 T4) and holds
 * sign-ins too. Separate from `assertProductionAuthConfig`, which returns
 * early outside production. Both stacks get JWT_AUDIENCE from
 * setup-zitadel.sh, beside the issuer, so this changes nothing there; it is
 * for an issuer set by hand. Pure and exported for tests; index.ts calls it
 * first at start-up.
 */
export function assertManagedAudience(env: NodeJS.ProcessEnv = process.env): void {
  if (selectAuthMode(env.JWT_ISSUER, env.JWT_SECRET) !== 'managed') return;
  if (!env.JWT_AUDIENCE?.trim()) {
    throw new Error(ISSUER_WITHOUT_AUDIENCE);
  }
}

/**
 * Boot-time refusal of a server with no verifier at all, outside NODE_ENV
 * `development` and `test` (0006 §X: an outside, read-only check of
 * 2026-12-01, RSK-01 AUTH).
 *
 * With neither JWT_ISSUER nor JWT_SECRET, `verifyToken` has nothing to check
 * a signature with, and refuses every token at the door unless NODE_ENV is
 * one of the two values `READS_UNVERIFIED_UNDER` names. A server in that state
 * answers every signed-in request with a 500, so it stops here instead, where
 * whoever starts it is looking. Live and the test stack never reach it:
 * managed.yml requires JWT_SECRET and sets JWT_ISSUER. Separate from
 * `assertProductionAuthConfig`, which returns early outside `production`.
 * Pure and exported for tests; index.ts calls it at start-up.
 */
export function assertTokenVerifierConfigured(env: NodeJS.ProcessEnv = process.env): void {
  if (selectAuthMode(env.JWT_ISSUER, env.JWT_SECRET) !== 'dev') return;
  if (!readsUnverifiedUnder(env.NODE_ENV)) {
    throw new Error(NO_VERIFIER);
  }
}

/**
 * Authentication middleware
 *
 * Validates the JWT from the Authorization header, or else from the session
 * cookie (`tokenOf`, workplan 0158 T2), and attaches user context to the
 * request object.
 *
 * Security:
 * - Managed (JWT_ISSUER): Verifies signature with remote JWKS, validates iss/aud/exp
 * - Self-hosted (JWT_SECRET): Verifies HS256 signature with the local secret
 * - Dev: Only under NODE_ENV `development` or `test`, logs warning
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = tokenOrRefusal(req, res);
    if (token === null) return;

    // Verify the token (managed JWKS wins over a local secret — see selectAuthMode).
    const payload = await verifyToken(token);
    if (refusedAsSomebodyElses(req, res, payload.sub)) return;

    // Authorization gate (0020 T1): the signature proved who signed the token;
    // membership proves the subject belongs to the tenant it claims, and the
    // ROLE comes from the tenant_member row, never from the token. Dev mode
    // (no verifier configured; only under NODE_ENV development or test) is the
    // one path that skips it — it already runs on unverified decode with no
    // database wired.
    let role = payload.role;
    const mode = selectAuthMode(process.env.JWT_ISSUER, process.env.JWT_SECRET);

    // Which tenant, before whether. See `resolveTenant`: the token may no
    // longer say (ADR-0042), so it can come from the header, the claim where
    // one exists, or the subject's single membership — and none of those is
    // trusted, because the gate below still has to find an active row.
    const requested = req.headers[TENANT_HEADER] as string | undefined;
    const resolved = await resolveTenant(payload, requested);

    // This used to CLAIM here — silently binding every invitation addressed to a
    // verified address, so that the first sign-in after a grant resolved to the
    // new organisation. It no longer does, because accepting is now something a
    // person does on purpose (workplan 0099), and a middleware that joins you to
    // things on the way past is the shape that made "decline" impossible.
    //
    // What is left is a better refusal. Somebody with an unanswered invitation
    // is not somebody with no business here, and telling them "no membership"
    // sends them to support over a button they have not been shown yet.
    if ('refusal' in resolved && resolved.refusal.status === 403) {
      const waiting = await pendingInvitations(payload.sub, payload.email, payload.email_verified);
      if (waiting.length > 0) {
        // Its own code: no dead session, which the web signs out on
        // `not_a_member`, but somebody with a button to press. The web opens
        // the page that has it (`apps/web/src/services/api.ts`).
        writeRefusal(res, 403, { error: INVITATION_UNANSWERED, ...messagePair(waitsForAnAnswer(waiting)) });
        return;
      }
    }

    if ('refusal' in resolved) {
      writeRefusal(res, resolved.refusal.status, resolved.refusal.said, resolved.refusal.fields);
      return;
    }
    const tenantId = resolved.tenantId;

    if (mode !== 'dev') {
      const membership = await membershipLookup(tenantId, payload.sub);
      if (!membership) {
        writeRefusal(res, 403, NO_MEMBERSHIP);
        return;
      }
      role = membership.role;
    }

    // Attach user context to request
    const authenticatedReq = req as AuthenticatedRequest;
    authenticatedReq.userId = payload.sub;
    authenticatedReq.tenantId = tenantId;
    authenticatedReq.userRole = role;
    authenticatedReq.userEmail = payload.email;
    authenticatedReq.emailVerified = payload.email_verified === true;

    // Set tenant context for RLS
    // This will be used by the database client to set app.current_tenant
    res.locals.tenantId = tenantId;

    next();
  } catch (error) {
    respondToAuthError(res, error);
  }
}

/**
 * Turn a verification failure into the right refusal.
 *
 * Extracted so `authenticate` and `authenticateSubject` cannot drift: two
 * copies of this ladder is two chances for one of them to answer 500 where the
 * other answers 401, and the difference between "your token is bad" and "our
 * server is bad" is the whole of what a caller can act on.
 */
export function respondToAuthError(res: Response, error: unknown): void {
  if (error instanceof AuthNotConfiguredError) {
    // Our configuration, said as the setting that fixes it (workplan 0182 T3).
    configurationFault(res, 'auth_not_configured', error.message);
  } else if (error instanceof SignInEndedError) {
    // Logged with nothing of the token: the code says all there is to say.
    log.warn('[auth] refused a token whose sign-in was ended by signing out (signed_out)');
    writeRefusal(res, 401, SIGNED_OUT);
  } else if (error instanceof jwt.TokenExpiredError) {
    // Must be checked BEFORE JsonWebTokenError — TokenExpiredError extends it.
    writeRefusal(res, 401, TOKEN_EXPIRED);
  } else if (error instanceof jwt.JsonWebTokenError) {
    writeRefusal(res, 401, INVALID_TOKEN);
  } else if (error instanceof Error) {
    // Handle jose errors and other verification failures
    if (error.message.includes('Token verification failed') || 
        error.message.includes('Invalid token') ||
        error.message.includes('Missing required claims')) {
      // The issuer's token past its time is the same refusal as the local
      // one's, so a program reads one code to sign in again; and each says
      // the code's own sentence, as the local verifier's does, never this
      // error's text (0182 §3). That text is which check refused the token,
      // and a refused sign-in has several causes an operator can fix (an
      // issuer that moved, an audience, a claim the token lacks), told apart
      // by it: it goes to the log. An expired token is nobody's fault, and
      // its code says why.
      const expired = error.cause instanceof joseErrors.JWTExpired;
      if (!expired) log.warn(`[auth] refused a token (invalid_token): ${loggableWords(error)}`);
      writeRefusal(res, 401, expired ? TOKEN_EXPIRED : INVALID_TOKEN);
    } else {
      serverFault(res, 'auth_failed', 'verifying your session', error);
    }
  } else {
    serverFault(res, 'auth_failed', 'verifying your session', error);
  }
}

/**
 * Authenticate a SUBJECT, and stop there (workplan 0093 T6).
 *
 * `authenticate` answers "who are you, and which organisation are you acting
 * on" — and refuses when the second half has no answer. That refusal is right
 * for every tenant-scoped route and wrong for the two kinds of caller that
 * legitimately have no tenant yet:
 *
 *  - a **platform operator**, whose whole job happens before any tenant exists;
 *  - somebody who has just **signed in and belongs to nothing yet**, for whom
 *    "where may I go" has the valid answer "nowhere", and for whom a 403 is
 *    indistinguishable from "your token is bad".
 *
 * So this verifies the token exactly as `authenticate` does — same
 * `verifyToken`, same JWKS path, same refusals — and attaches the subject
 * without resolving or requiring a tenant. It grants NOTHING: every policy in
 * the database keys on `app.current_tenant` or `app.current_user`, and a route
 * behind this middleware still has to set one to see a row.
 *
 * It is not a lighter `authenticate`. A tenant-scoped route behind this would
 * run with no tenant at all — which is a refusal from the database rather than
 * a leak, but a confusing one. Use it only where having no tenant is the
 * expected case.
 */
export async function authenticateSubject(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = tokenOrRefusal(req, res);
    if (token === null) return;

    const payload = await verifyToken(token);
    if (refusedAsSomebodyElses(req, res, payload.sub)) return;

    const authenticatedReq = req as AuthenticatedRequest;
    authenticatedReq.userId = payload.sub;
    authenticatedReq.userEmail = payload.email;
    authenticatedReq.emailVerified = payload.email_verified === true;
    authenticatedReq.requestedTenantId = req.headers[TENANT_HEADER] as string | undefined;
    // Deliberately no tenantId and no userRole: there is no tenant here, and a
    // role read off the token has never been trusted anywhere in this file.

    next();
  } catch (error) {
    respondToAuthError(res, error);
  }
}

/**
 * Who is signed in, in a browser a provider has just sent back to a consent's
 * callback: the subject of the session cookie's token while they are an active
 * member of `tenantId`, and null for anybody else, or nobody.
 *
 * For a callback alone, which nobody signs in to reach and which compares the
 * answer with whoever began the consent. Such a request comes from another site
 * by its nature, so `crossSiteRefusal` is not asked: the state it carries, signed,
 * single-use and begun behind `authenticate`, is what shows it is awaited.
 *
 * A token that does not verify is nobody signed in, and the log says why. A
 * membership that could not be read throws: not read is not known (hard rule 9).
 */
export async function signedInMember(req: Request, tenantId: string): Promise<string | null> {
  const token = sessionCookieOf(req);
  if (token === undefined) return null;
  let subject: string;
  try {
    subject = (await verifyToken(token)).sub;
  } catch (error) {
    log.warn(`[auth] a consent came back with a sign-in that does not verify: ${loggableWords(error)}`);
    return null;
  }
  // As `authenticate` does: development reads unverified tokens and has no gate.
  if (selectAuthMode(process.env.JWT_ISSUER, process.env.JWT_SECRET) === 'dev') return subject;
  return (await membershipLookup(tenantId, subject)) ? subject : null;
}

/**
 * Authenticate a MIGRATOR'S LINK, which grants nothing (workplan 0108 T2).
 *
 * `authenticateSubject` above is the precedent: a second, narrower middleware
 * for a caller whose identity is real but whose usual question is wrong. This
 * is one narrower still, because the caller is not a user at all.
 *
 * ADR-0035: *"owners sign in; migrated people get links, not accounts"* — no
 * `tenant_member` row, no password, no session, no seat, in any deployment. So
 * this reads no Authorization header, verifies no token, and attaches neither
 * `userId` nor a role. It attaches ONE fact: which mapping this bearer may act
 * on, and on whose behalf.
 *
 * **The secret comes from a path parameter, and only from a named one.** Never
 * a query string (they land in access logs, `Referer` headers and browser
 * history), and never a general `?token=` convention that a future route could
 * inherit by accident. A link is a credential for exactly the routes built to
 * take one.
 *
 * **It authorises nothing on its own.** The verification read is bounded by
 * migration 0031's `link_sees_itself` to the single row whose id was
 * presented; everything the route then does runs under the tenant the verified
 * row named, so the ordinary policies apply to every write.
 *
 * One sentence answers every failure — unknown, forged, expired, revoked,
 * already used. Distinguishing them would tell a forger which half of a guess
 * was right, and the person holding a real link needs only the remedy, which
 * is the same in all five cases.
 */
export function authenticateMappingLink(
  purpose: 'grant' | 'view',
  // The same union the store takes, so a test can hand it the real PGlite
  // driver the ledger's own tests use. An auth middleware asserted against a
  // mock of the thing that authenticates is asserted against nothing.
  pool: Pool | LedgerDriver,
): (req: Request, res: Response, next: NextFunction) => Promise<void> {
  return async (req, res, next) => {
    // 401, not 403: this is "we do not accept this credential", which is
    // exactly what the status means. There is nothing to log in to, so no
    // WWW-Authenticate challenge is offered.
    //
    // The Dutch half rides beside the English one (workplan 0145 T6), and the
    // page shows the one in its own language: the reader of a link has no
    // account, so no setting of theirs could choose it here.
    const refuse = () =>
      writeRefusal(res, 401, { error: 'link_unusable', message: LINK_REFUSAL.en, messageNl: LINK_REFUSAL.nl });

    const token = req.params.link;
    if (typeof token !== 'string' || token.length === 0) return refuse();

    let verdict;
    try {
      verdict = await verifyMappingLink(pool, token, { purpose });
    } catch (error) {
      // A database that cannot answer is OUR fault, not the holder's, and must
      // not be reported as a bad link — that would send somebody chasing a
      // fresh link for an outage (hard rule 9).
      log.error('[mapping-link] verification failed', error);
      return writeRefusal(res, 503, {
        error: 'link_check_unavailable',
        message: LINK_CHECK_UNAVAILABLE.en,
        messageNl: LINK_CHECK_UNAVAILABLE.nl,
      });
    }

    if (!verdict.ok) return refuse();

    (req as MappingLinkRequest).mappingLink = {
      linkId: verdict.link.id,
      mappingId: verdict.link.mappingId,
      tenantId: verdict.link.tenantId,
      purpose: verdict.link.purpose,
      // A property of the link, not of the bearer — see `MappingLinkRequest`.
      // The grant page states its own validity before the button.
      expiresAt: verdict.link.expiresAt,
    };
    next();
  };
}

/**
 * Authenticate EITHER kind of link for the routes built for both (ADR-0035,
 * amended 2026-09-29; workplan 0153 T5 (b)): a migration's, exactly as
 * `authenticateMappingLink` does, or a person's, told apart by its shape
 * (`p.<id>.<secret>`) before anything is read. A person's link attaches which
 * person the bearer may grant for and on whose behalf, and, like a
 * migration's, no identity at all. Every failure answers the one sentence, and
 * a database that cannot answer is ours (503), for the reasons given above.
 *
 * Only the routes that take a person's link use this. Every other link route
 * keeps `authenticateMappingLink`, whose own shape refuses a person's token.
 *
 * The one link (workplan 0176 T4; managed migration 0082) is a page that is
 * taken where a link asks until its ask date: `verifyPersonLink` decides
 * that, and what it attaches says the date (`asksUntil`).
 */
export function authenticateGrantLink(
  purpose: 'grant' | 'view',
  pool: Pool | LedgerDriver,
): (req: Request, res: Response, next: NextFunction) => Promise<void> {
  const forAMigration = authenticateMappingLink(purpose, pool);
  return async (req, res, next) => {
    const token = req.params.link;
    if (typeof token !== 'string' || !isPersonLinkToken(token)) return forAMigration(req, res, next);

    let verdict;
    try {
      verdict = await verifyPersonLink(pool, token, { purpose });
    } catch (error) {
      log.error('[person-link] verification failed', error);
      return writeRefusal(res, 503, {
        error: 'link_check_unavailable',
        message: LINK_CHECK_UNAVAILABLE.en,
        messageNl: LINK_CHECK_UNAVAILABLE.nl,
      });
    }
    if (!verdict.ok) {
      return writeRefusal(res, 401, { error: 'link_unusable', message: LINK_REFUSAL.en, messageNl: LINK_REFUSAL.nl });
    }
    (req as PersonLinkRequest).personLink = {
      linkId: verdict.link.id,
      personId: verdict.link.personId,
      tenantId: verdict.link.tenantId,
      purpose: verdict.link.purpose,
      expiresAt: verdict.link.expiresAt,
      asksAgain: verdict.link.asksAgain,
      asksUntil: verdict.link.asksUntil,
    };
    next();
  };
}

/*
 * `optionalAuth` was here, a middleware that attached a signed-in user's
 * context when a token came and passed the request on without one when none
 * did. No route used it. Its `catch` passed every failure on as anonymous with
 * no log line, a failed membership read among them (0006 §AG, an outside,
 * read-only check of 2026-12-22, RSK-02), so it went rather than wait to be
 * wired up. A route that wants optional sign-in brings its own, reviewed.
 */

/**
 * Role-based access control middleware
 * 
 * Requires specific roles to access the route.
 * Example: requireRole('admin', 'manager')
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.userId) {
      writeRefusal(res, 401, NOT_AUTHENTICATED);
      return;
    }

    if (!allowedRoles.includes(authenticatedReq.userRole || '')) {
      // `not_permitted`, the code the owner-only refusals answer (0182 T3).
      writeRefusal(res, 403, { error: 'not_permitted', message: 'Insufficient permissions' });
      return;
    }

    next();
  };
}

/**
 * Tenant isolation middleware
 * 
 * Ensures the request is made by the tenant specified in the URL/path.
 * Prevents cross-tenant access.
 */
export function requireTenantMatch(paramName: string = 'tenantId') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.tenantId) {
      writeRefusal(res, 401, NOT_AUTHENTICATED);
      return;
    }

    const pathTenantId = req.params[paramName];

    if (!pathTenantId) {
      // `tenant_id_required` for the one name any door hands it (0182 T3):
      // the parameter's name in a code's spelling.
      // A code computed at run time, which the writer checks when it runs.
      const code: string = `${paramName.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}_required`;
      writeRefusal(res, 400, { error: code, message: `Missing ${paramName} parameter` });
      return;
    }

    // `resolveTenant` answers the id in lower case; the path is read the same
    // way, so an id typed in capitals names the same organisation it does in
    // the database.
    if (typeof pathTenantId !== 'string' || authenticatedReq.tenantId !== pathTenantId.toLowerCase()) {
      // The path names an organisation, and not the one this request acts on.
      writeRefusal(res, 403, { error: 'another_organisation', message: 'Access denied to this tenant' });
      return;
    }

    next();
  };
}
