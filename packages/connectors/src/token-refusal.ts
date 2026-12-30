// Copyright 2026 The Ownpace authors (Apache-2.0)

import { isTheDeploymentsClient, OurApplicationRefused, withFailureCategory, type GrantProvider } from '@openmig/shared';
import { refusesInternalAddresses } from '@openmig/shared/reachable-host';

/**
 * HOW A TOKEN ENDPOINT'S REFUSAL IS SAID: OUR WORDS FIRST, THE PROVIDER'S LAST
 * (workplan 0136 T3).
 *
 * Google's, Box's and Dropbox's token providers each name the causes their
 * provider's refusal leaves out (rule 9): `invalid_grant` from Google says
 * nothing about a consent screen left in Testing, whose refresh tokens Google
 * expires after seven days. They wrote that hint AFTER the provider's body.
 *
 * The managed API repeats a server's words only when they come after the
 * status, as the last thing in the message, and only when they are an error
 * document of a kind it knows (`apps/api/src/failure-answer.ts`, reading the
 * vocabulary every refusal of ours writes: our prose, an HTTP status, then
 * `: `, then what the server sent). With our hint behind it, Google's
 * `{"error":"invalid_grant",…}` was no document at all, so a run's log on the
 * managed service said *"the server answered with something that is not a
 * DAV, JMAP or IMAP error"* where Google had said `invalid_grant`, and lost
 * the hint with it (2026-11-15). So the hint comes first, and the body last.
 *
 * The appliance's owner reads the message whole, as before: the same words,
 * in the other order.
 */
export function tokenRefusalMessage(provider: string, status: number, body: string, hint: string): string {
  return hint === ''
    ? `${provider} refused the token request (${status}): ${body}`
    : `${provider} refused the token request: ${hint} ${provider} answered (${status}): ${body}`;
}

/**
 * WHOSE THE REFUSED APPLICATION IS (2026-12-30).
 *
 * A token endpoint refuses one of two things. The sign-in (`invalid_grant`),
 * which the person renews. Or the application that asks (`invalid_client`),
 * which is mended by whoever registered it. By their words both read as a
 * sign-in that ended (`auth_expired`, `failure-category.ts`), and for a
 * connection that brought its own application that is right: the person
 * replaces its secret.
 *
 * An account connected with a button brings none. It uses the service's own
 * (ADR-0041), and at Microsoft the secret of that one ends on a date. On that
 * day every organisation with such an account would have been mailed that ITS
 * sign-in had ended, with a button that is refused in the same way, and each
 * of its migrations would have been tried once a day from then on, so it would
 * have stood still for up to a day after the secret was renewed. Found by
 * reading, before it happened to anybody.
 *
 * So where the application is this service's own, the refusal states that the
 * fault is ours (`fault_on_our_side`, workplan 0182 T10). Nobody is mailed, the
 * migration keeps its pace, and the person reads that there is nothing for
 * them to change. The log has the provider's words, under the failure's
 * reference.
 *
 * MANAGED ONLY. On the appliance the application in the settings is its
 * owner's own. They read the provider's words on the Failures page, as before,
 * and mend it at the provider. `refusesInternalAddresses` tells the two apart:
 * every managed process switches that rule on at its start, and the appliance
 * never does (workplan 0136, `scripts/a-rule-nothing-switched-on.unit.test.ts`).
 *
 * `body` is the provider's whole answer: `message`, what the error says
 * otherwise, may hold only the start of it.
 */
export function tokenRefusal(provider: GrantProvider, clientId: string, body: string, message: string): Error {
  const ours =
    refusesInternalAddresses() && refusesTheApplication(body) && isTheDeploymentsClient(provider, clientId);
  return ours ? ourApplicationRefused(provider, message) : new Error(message);
}

/**
 * The codes that say a token endpoint does not accept the application, whoever
 * signs in. `invalid_client` is RFC 6749's (section 5.2, *"Client
 * authentication failed"*), and Google's page and Microsoft's name the client's
 * credentials for it; `deleted_client` is Google's (both read 2026-12-30:
 * developers.google.com, *Using OAuth 2.0 for Web Server Applications*;
 * learn.microsoft.com, *Microsoft Entra authentication and authorization error
 * codes*). Not `unauthorized_client`: Microsoft gives it for an application
 * that a customer's own directory does not have, which is theirs to add.
 */
const REFUSES_THE_APPLICATION: ReadonlySet<string> = new Set(['invalid_client', 'deleted_client']);

/** Whether a refusal's body is an error document whose code is about the application. */
export function refusesTheApplication(body: string): boolean {
  try {
    const parsed = JSON.parse(body) as { error?: unknown } | null;
    return typeof parsed?.error === 'string' && REFUSES_THE_APPLICATION.has(parsed.error);
  } catch {
    return false;
  }
}

/** What the log reads first: whose application it was, before what the provider said. */
const OURS: Readonly<Record<GrantProvider | 'cirrux', string>> = {
  google: 'Google',
  dropbox: 'Dropbox',
  microsoft: 'Microsoft',
  cirrux: 'Cirrux',
};

/** The error for our own application refused, with what it states. */
export function ourApplicationRefused(provider: GrantProvider | 'cirrux', message: string): Error {
  return withFailureCategory(
    'fault_on_our_side',
    new OurApplicationRefused(`Ownpace's own application at ${OURS[provider]} was refused, and not this account. ${message}`),
  );
}

