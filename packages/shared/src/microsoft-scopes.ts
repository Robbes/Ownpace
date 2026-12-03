// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE MICROSOFT CONSENT'S FACTS, in the package every edition reads.
 *
 * Moved here from `apps/api`'s consent module (workplan 0114 T2) on
 * 2026-09-06, the day the connection Test needed them. The qualification
 * reads which faces a STORED grant carries by asking Microsoft's token
 * endpoint for `.default` and matching the answer's `scope` field against
 * this map — the same map the consent asked with. One fact in one place,
 * read by the consent that asks, the probe that reaches and the qualification
 * that reports; a second copy in `packages/orchestration` would be the drift
 * 0114 T4 pinned against, one package over.
 */

import type { DiscoveryDomain } from './discovery.ts';

const AUTHORITY = 'https://login.microsoftonline.com';

/**
 * WHAT MICROSOFT TAKES AS A TENANT, and the one sentence every door refuses
 * anything else with (alpha.27; the owner, 2026-12-01: *"1 yes"*).
 *
 * Microsoft's sign-in address names its directory in one of three ways: the
 * directory's GUID, one of its domain names, or one of the three words that
 * stand for a kind of account (`common`, `organizations`, `consumers`). Case
 * does not matter to Microsoft, so it does not matter here. A domain name is
 * letters, digits and hyphens in at least two dot-separated labels, each 1 to
 * 63 characters long and neither starting nor ending with a hyphen, the last
 * not all digits, and at most 253 characters in all; a name in another script
 * is written in its ASCII (`xn--`) form. Nothing else reaches Microsoft: not a space around a pasted
 * value, not a trailing dot, not a GUID in braces.
 *
 * Each door that KEEPS a tenant refuses a malformed one with this sentence
 * before it is stored (the create and connections doors, a consent's choice,
 * an appliance's mapping file): `a-microsoft-tenant-at-every-door` holds that.
 * The sentence never quotes the value it refused.
 */
export const MICROSOFT_TENANT_FORMS =
  'A Microsoft tenant id is a GUID, a domain name such as somename.onmicrosoft.com, or ' +
  '"common", "organizations" or "consumers", and this one is none of those.';

// Without the `u` flag on purpose: `i` then never folds a letter outside ASCII
// (the Kelvin sign, a long s) onto one inside it.
const TENANT_WORDS = /^(?:common|organizations|consumers)$/i;
const TENANT_GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TENANT_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

/** Whether `tenant` is in one of the three forms Microsoft takes, exactly as given. */
export function isMicrosoftTenant(tenant: string): boolean {
  if (TENANT_WORDS.test(tenant) || TENANT_GUID.test(tenant)) return true;
  if (tenant.length > 253) return false;
  const labels = tenant.split('.');
  // The last label is never all digits: that is an IPv4 address (`10.0.0.1`),
  // which names no directory, and no top-level domain is numeric.
  return labels.length >= 2 && labels.every((label) => TENANT_LABEL.test(label)) && !/^[0-9]+$/.test(labels[labels.length - 1]!);
}

/**
 * THE TENANT AS ONE PART OF THE PATH (workplan 0178, after the code scan). A
 * tenant id comes from outside the code: the Microsoft 365 connection an
 * organisation saved, an appliance's mapping file, the worker's command line,
 * a consent's choice. Only a tenant in one of the three forms is written, so a
 * `/`, `?`, `#`, a dot segment or an empty one never reaches an address; it is
 * still written URL-encoded, which leaves every accepted form exactly as it
 * is. A value stored before alpha.27 in another form is refused here, at its
 * first use, with the same sentence the doors now refuse it with. Every
 * address a token is asked at is built here:
 * `scripts/a-microsoft-tenant-in-one-path-segment.unit.test.ts` holds that.
 */
function tenantSegment(tenant: string): string {
  if (!isMicrosoftTenant(tenant)) throw new Error(MICROSOFT_TENANT_FORMS);
  return encodeURIComponent(tenant);
}

/** The tenant's authority, as MSAL is given it. */
export function microsoftAuthority(tenant: string): string {
  return `${AUTHORITY}/${tenantSegment(tenant)}`;
}

/** Tenant-scoped, because Microsoft's are. */
export function microsoftAuthEndpoint(tenant: string): string {
  return `${microsoftAuthority(tenant)}/oauth2/v2.0/authorize`;
}
export function microsoftTokenEndpoint(tenant: string): string {
  return `${microsoftAuthority(tenant)}/oauth2/v2.0/token`;
}

/**
 * What a refresh token is worth. Without it Microsoft answers with an access
 * token good for about an hour and nothing to renew it with — a consent that
 * works during the demo and fails during the migration.
 */
export const MICROSOFT_OFFLINE_SCOPE = 'offline_access';

/** The resource every Graph scope belongs to; a token response may spell a
 *  scope with this prefix or without it, and `graphScopesGranted` reads both. */
export const MICROSOFT_GRAPH_RESOURCE = 'https://graph.microsoft.com';

/**
 * One Graph scope per face, READ-ONLY.
 *
 * `Files.Read` rather than `Files.Read.All`: the signed-in user's own
 * OneDrive, not the tenant's. The reasoning is already written in
 * `google-token-provider.ts` and holds unchanged — a migration reads, and a
 * token that cannot write is the cheapest possible guarantee of that.
 *
 * `task` is the row 0114 T9 promised would be the whole of that task's
 * consent edit: Microsoft To Do lives behind `/me/todo/lists` with a model of
 * its own, `graph-todo-source` now reads it, and `Tasks.Read` is asked for
 * only when the face is ticked — like every other row here.
 */
export const MICROSOFT_DOMAIN_SCOPES: Readonly<Partial<Record<DiscoveryDomain, string>>> = {
  email: 'Mail.Read',
  calendar: 'Calendars.Read',
  contact: 'Contacts.Read',
  file: 'Files.Read',
  task: 'Tasks.Read',
};

/**
 * WHO SIGNED IN, asked beside the data on every new Microsoft consent
 * (workplan 0171 §3.3, the owner's decision D7 (a), 2026-11-24).
 *
 * `openid`, `email` and `profile` make the token response carry an ID token,
 * whose issuer and audience a grant link checks; `User.Read` lets the same
 * token read the person's own directory entry (`/me`): the sign-in name, the
 * primary address and the proxy addresses, which is what binds a grant link
 * to the account it names and what Finish lists as the addresses that receive
 * mail (§7.2). It is the least scope Microsoft has, the person's own profile,
 * and reads nothing a migration copies. A connection consented before alpha.20
 * lacks it until it is connected again.
 *
 * Not a face: no sync path asks for it, and the guard that pins the consent's
 * Graph scopes to the sync's (`a-consent-that-asks-for-a-different-scope`)
 * reads this list as identity, apart from the faces'.
 */
export const MICROSOFT_IDENTITY_SCOPES: ReadonlyArray<string> = ['openid', 'email', 'profile', 'User.Read'];

/**
 * The faces this consent can ask for, in the order a person ticks them.
 *
 * DERIVED from the scope map rather than written again. `a-domain-union-typed-
 * out-by-hand` caught the second copy the moment it existed, which is exactly
 * 0113 T1's point: two lists of the same capability disagree with each other
 * precisely once. There is now one fact — a face has a Graph scope or it does
 * not — and both the URL builder and this order read it.
 */
export const MICROSOFT_CONSENT_DOMAINS: ReadonlyArray<DiscoveryDomain> = Object.keys(
  MICROSOFT_DOMAIN_SCOPES,
) as ReadonlyArray<DiscoveryDomain>;

/**
 * The scope string for the faces asked for — always with `offline_access` and
 * the identity scopes (`MICROSOFT_IDENTITY_SCOPES`, since alpha.20), and never
 * with a scope for a face nobody ticked.
 *
 * An empty or unrecognised request asks for every face rather than none:
 * a consent that grants nothing is not a safer failure, it is a button that
 * silently does not work.
 */
export function microsoftScopesFor(domains: ReadonlyArray<string>): string[] {
  const asked = domains.filter((d): d is DiscoveryDomain => d in MICROSOFT_DOMAIN_SCOPES);
  const chosen = asked.length > 0 ? asked : MICROSOFT_CONSENT_DOMAINS;
  const scopes = chosen
    .map((d) => MICROSOFT_DOMAIN_SCOPES[d])
    .filter((s): s is string => typeof s === 'string');
  return [MICROSOFT_OFFLINE_SCOPE, ...MICROSOFT_IDENTITY_SCOPES, ...scopes];
}

/** The Graph scope a face is consented under, or undefined for a face no
 *  consent can ask for. */
export function microsoftFaceScope(face: DiscoveryDomain): string | undefined {
  return MICROSOFT_DOMAIN_SCOPES[face];
}

/**
 * What a token response's `scope` field says was granted, as the short names
 * this map uses.
 *
 * Microsoft answers a `.default` exchange with every scope the person has
 * consented to for the resource, whitespace-separated, and spells each one
 * either bare (`Mail.Read`) or with the resource in front
 * (`https://graph.microsoft.com/Mail.Read`) depending on the request that
 * minted it. Both are the same grant, so both read as the same name.
 */
export function graphScopesGranted(scopeField: string): ReadonlySet<string> {
  const prefix = `${MICROSOFT_GRAPH_RESOURCE}/`;
  return new Set(
    scopeField
      .split(/\s+/)
      .filter((s) => s.length > 0)
      .map((s) => (s.startsWith(prefix) ? s.slice(prefix.length) : s)),
  );
}
