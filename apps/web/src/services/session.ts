// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Turning an access token into a signed-in session (ADR-0042).
 *
 * **Who somebody is no longer comes out of the token.** It used to: `Login.tsx`
 * decoded the JWT and read `tenantId` and `role` straight off it. After
 * ADR-0042 a token carries `sub` and `email` and nothing this product invented,
 * so the answer to "which organisation, and as what" belongs to `GET /api/me` —
 * which is the API asking the database, which is where it was authoritative all
 * along (`auth.ts` already overwrote the role claim on every request).
 *
 * That makes this the one call that has to happen between the exchange and the
 * first real request.
 */

import axios from 'axios';
import { withoutTrailing } from '@openmig/shared';
import apiClient, { signInClient } from './api.ts';
import type { Acceptance } from './acceptance.ts';

export interface Membership {
  readonly tenantId: string;
  readonly role: string;
}

export interface Me {
  readonly userId: string;
  /**
   * From the verified `email` claim. Optional because a self-host token or an
   * issuer that stops asserting it would leave it absent, and the UI has to
   * survive that rather than render `undefined` — `AuthCallback` falls back to
   * the subject.
   */
  readonly email?: string;
  /** The tenant this request was resolved to; absent if it could not be. */
  readonly tenantId?: string;
  readonly role?: string;
  readonly tenants: ReadonlyArray<Membership>;
  /**
   * Whether to offer the access queue (workplan 0093 T7).
   *
   * A hint for the UI and nothing more: the queue is guarded by policies on
   * `access_request`, so a client that got this wrong would show or hide a link
   * and be told nothing either way.
   */
  readonly operator?: boolean;
  /**
   * Open invitations addressed to this caller's verified address (0099).
   *
   * Optional so an older API, or one that stops answering with the field, does
   * not render `undefined.length` — every reader defaults it to empty. Empty is
   * also the ordinary case, and the case for an issuer that will not assert
   * `email_verified`.
   */
  readonly invitations?: ReadonlyArray<Invitation>;
  /**
   * Whether the texts wait to be accepted (workplan 0139 T3). Present only
   * while the deployment asks and an organisation is current; `AcceptanceGate`
   * reads it and shows the screen while it is due.
   */
  readonly acceptance?: Acceptance;
}

/** An offer of membership. NOT a membership — that is what answering it makes. */
export interface Invitation {
  readonly tenantId: string;
  readonly name: string;
  readonly role: string;
  readonly invitedAt?: string | null;
  /**
   * Present when joining takes this person out of an organisation of their
   * own that holds nothing (2026-12-24): the page says so before *Join*.
   */
  readonly joining?: 'leavesOwn';
  /**
   * Who invited (workplan 0189 T18, small finding i): the address they sign
   * in with, and the name they gave where they gave one. Absent for an
   * invitation made before the server kept it: the page names nobody.
   */
  readonly invitedBy?: { readonly email: string; readonly name?: string };
}

/**
 * Who am I, and where may I act?
 *
 * `tenantId` optional on purpose, and no longer because of a refusal: this
 * route REPORTS (workplan 0093 T7). A subject in several organisations that has
 * not chosen one gets all of them listed and no current one — a case for the UI
 * to handle rather than an error to swallow. So is `tenants: []`, which is a
 * platform operator's normal state and also the state of somebody whose
 * invitation has not bound.
 */
/**
 * Hand the ID token just received to the API, ONCE (workplan 0158 T2). The API
 * verifies it and answers with a cookie no script can read; nothing here keeps
 * the token, and from then on the browser sends the cookie with each request
 * to this origin by itself. `signInClient`, so a refusal reaches the page that
 * can say why.
 */
export async function startSession(token: string): Promise<void> {
  await signInClient.post('/session', { token });
}

/**
 * Drop the session cookie and stay on the page: for a sign-in that failed after
 * the hand-over, so a refusal on the screen leaves no live cookie behind. The
 * answer carries nothing. The sign-out itself is not this but a navigation to
 * `signOutAddress()` (`SignOut.tsx`).
 *
 * A request that fails is let go: the page already says that the sign-in did,
 * which is what somebody can act on, and the cookie ends with its token or at
 * the next sign-in. Anything else is a fault of ours, and is thrown.
 */
export async function endSession(): Promise<void> {
  try {
    await signInClient.post('/session/end', {});
  } catch (err) {
    letGoOfARequestThatFailed(err);
  }
}

/**
 * What a page does with what went wrong in a read or a call it can do without:
 * a request that failed is let go, and anything else is a fault of ours, and
 * is thrown. Never `.catch(() => undefined)`, which lets go of both: an
 * outside, read-only check named that form here twice (workplan 0006 §AI and
 * §AK).
 */
export function letGoOfARequestThatFailed(err: unknown): void {
  if (!axios.isAxiosError(err)) throw err;
}

/**
 * Where the browser goes to sign out (workplan 0158 T2): the API expires the
 * cookie and answers that navigation with a redirect to the issuer's
 * end-session address, built from the token the cookie held, or to the sign-in
 * page. The address carries the token as `id_token_hint`, so it travels only
 * in the `Location` of an answer to a navigation, which no script reads; an
 * answer a script could read would hand any script on the page the token.
 */
export function signOutAddress(): string {
  const base = (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '/api';
  return `${withoutTrailing(base, '/')}/session/end`;
}

export async function fetchMe(): Promise<Me> {
  // `signInClient`, NOT `apiClient`: a 401 has to reach AuthCallback so it can
  // say why, rather than send the page to /login first. The cookie goes by itself.
  // And it names no page's person, so it is also how a page asks who this browser
  // is signed in as, whoever that is (`WhoIsSignedIn.tsx`, `SomebodyElse.tsx`).
  const response = await signInClient.get<Me>('/me');
  return response.data;
}

/**
 * Who is signed in, asked by a page of somebody who already is (2026-12-23):
 * with `apiClient`, so that a sign-in that has ended goes to the sign-in page,
 * which says so, as on every other page. `fetchMe` is for the pages that sign
 * somebody in, where the refusal has to be read on the spot.
 */
export async function fetchMeSignedIn(): Promise<Me> {
  const response = await apiClient.get<Me>('/me');
  return response.data;
}

/**
 * Answer an invitation.
 *
 * **There is deliberately no `skip` call.** Leaving one unanswered is the
 * absence of a decision, so the row stays `invited` and `/api/me` offers it
 * again next time. A "skip" endpoint would have to answer "for how long", and
 * the honest answer — until you decide — is what doing nothing already means.
 */
export async function answerInvitation(
  tenantId: string,
  answer: 'accept' | 'decline',
): Promise<{ tenantId: string; outcome: 'accepted' | 'declined' }> {
  const response = await apiClient.post<{ tenantId: string; outcome: 'accepted' | 'declined' }>(
    `/invitations/${tenantId}/${answer}`,
    {},
  );
  return response.data;
}
