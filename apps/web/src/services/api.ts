// Copyright 2026 The Ownpace authors (Apache-2.0)
import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { z } from 'zod';
import { NOT_A_MEMBER, issuePathForLog } from '@openmig/shared';
import { activeLocale, tActive } from '../i18n/active-locale.ts';
import { referenceFor, type UnreadableAnswer } from './unreadable-answer.ts';
import { useAuthStore } from '../stores/auth-store.ts';
import { noticeConditionsNotAccepted } from './conditions-refused.ts';
import { rememberFault } from './recent-errors.ts';

/**
 * Clear all auth state on an unauthorized response. The token is mirrored in the
 * raw `auth_token` key AND the zustand-persisted `auth-storage`; clearing only
 * one leaves `isAuthenticated` stale (the app would look logged-in while every
 * request 401s). `logout()` resets state + both keys, keeping them consistent.
 */
export function onUnauthorized(): void {
  useAuthStore.getState().logout();
  const win = globalThis as unknown as { location?: { href: string } };
  if (win.location) {
    win.location.href = '/login';
  }
}

// Create axios instance with default config
const apiClient: AxiosInstance = axios.create({
  baseURL: (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * THE SIGN-IN EXCHANGE, WHICH IS NOT A SESSION REQUEST.
 *
 * Same address and timeout as `apiClient`, and deliberately NONE of its
 * interceptors, because both of them are wrong for this one call:
 *
 *   THE STORED TOKEN MUST NOT WIN. `fetchMe` is handed the token that was just
 *   exchanged and passes it explicitly. `apiClient`'s request interceptor
 *   overwrote `Authorization` with `localStorage.auth_token` — which during a
 *   callback is the PREVIOUS session's token, if there is one. The single
 *   request whose job is to validate the NEW token was sent with the OLD one,
 *   and answered 401 about a token nobody was trying to use.
 *
 *   A 401 MUST REJECT, NOT REDIRECT. `AuthCallback` is built to show the
 *   service's own sentence, and a 401 here has several causes an operator can
 *   fix — an `iss` that stopped matching `JWT_ISSUER` after the issuer moved, a
 *   wrong audience, an expired token — distinguishable ONLY by what the API
 *   said. `apiClient` sent the browser to `/login` first, and axios runs
 *   response interceptors BEFORE the caller's catch, so the error was set on a
 *   page that was already leaving. Reported from the live test host on
 *   2026-08-25 as "fast flashing and back at the login", with no message: a
 *   sentence written, translated, and thrown away.
 *
 * "Your session died, go and sign in" is also simply untrue here. Nobody is
 * signed in yet — that is what this request is for.
 *
 * A SEPARATE CLIENT RATHER THAN A FLAG ON THE REQUEST, because the flag does
 * not survive: axios's `mergeConfig` drops config keys it does not know, so an
 * opt-out passed to `.get()` is `undefined` by the time the response
 * interceptor reads `error.config`. Measured, after writing it the other way.
 */
export const signInClient: AxiosInstance = axios.create({
  baseURL: (import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - add auth token to requests
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // NEVER overwrite a header the caller set. `fetchMe` passes the token that
    // was just exchanged, while localStorage still holds the PREVIOUS session's
    // — so the one request whose job is to validate the new token was being
    // sent with the old one, and answering 401 about a token nobody was using.
    if (config.headers?.Authorization) return config;
    const token = localStorage.getItem('auth_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor - handle errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // A fault's reference and code, for a report from the next five minutes
    // (workplan 0130 T6, Part B). Only those two words: this error holds the
    // request, and the request holds the sign-in token (`recent-errors.ts`).
    rememberFault(error);
    if (error.response?.status === 401) {
      // Token expired or invalid — clear ALL auth state and redirect to login.
      onUnauthorized();
    }
    // A DEAD membership is a dead session (release-readiness, 2026-08-10): a
    // valid token whose subject has no active tenant_member row 403s on every
    // route forever — the UI used to stay "logged in" rendering a wall of red
    // reads. Only the membership gate's own refusal triggers this, known by
    // its code, `not_a_member`, where it was known by its sentence until
    // workplan 0182 T3 (a reworded sentence would have broken it); a
    // role-refusal 403 (e.g. a member opening Billing) passes through to the
    // screen that knows how to say it, and so does an invitation not answered
    // yet (`invitation_unanswered`), which has a button to press.
    //
    // EXCEPT FOR A PLATFORM OPERATOR, WHOSE SESSION IS FINE.
    //
    // That rule was written before there was anybody who belongs to no
    // organisation on purpose. An operator does (0093 T6/T7) — `/api/me` runs
    // on `authenticateSubject` so they can hold a session without a tenant —
    // and this sentence is what EVERY tenant-scoped route answers them. So the
    // one person who can let the others in got signed out by opening a screen,
    // reported from the OTA instance on 2026-08-31 as "if I click on any menu
    // items, I switch back to login".
    //
    // For them the 403 does not mean "your session died", it means "that
    // screen is not yours" — so the error travels on to the screen, which says
    // the server's own sentence, and the session survives. `Layout` no longer
    // OFFERS those screens to somebody with no organisation, so reaching this
    // now takes a typed URL; the session is not thrown away for it either way.
    //
    // A REVOKED OPERATOR IS STILL SIGNED OUT, by the 401 above: `operator` here
    // is a hint from the last `/api/me` and grants nothing, and every route
    // they can actually use is decided by `platform_operator` server-side.
    if (
      error.response?.status === 403 &&
      error.response?.data?.error === NOT_A_MEMBER &&
      !useAuthStore.getState().operator
    ) {
      onUnauthorized();
    }
    // A door that refused because the texts are not accepted yet (0139 T3):
    // the acceptance screen comes up at once, rather than at the next page
    // load (`conditions-refused.ts`). The error still reaches the caller.
    noticeConditionsNotAccepted(error);
    return Promise.reject(error);
  }
);

/**
 * The server's own words for a failed request (hard rule 9 / 0033 T2).
 *
 * The API routes answer failures with a JSON body — `{error, message}` — and
 * axios puts it in `err.response.data`, while `err.message` is only the
 * transport's generic "Request failed with status code 500". Screens that
 * render `err.message` are showing the wrapper and discarding the sentence
 * the server wrote for exactly this moment; this helper prefers the body and
 * falls back to the transport message only when there is no body to show.
 * When nothing of ours answered at all (no network, a timeout, a gateway's
 * 502, 503 or 504), the sentence is ours, in the reader's language
 * (`answer.unreachable`). So is a fault on our side (a 500 whose sentence
 * carries a reference, `serverFault`): its sentence is English only, and the
 * page around it is in the reader's language, so it is said in theirs
 * (`answer.fault`), with the reference kept so it can be quoted to us.
 */
export function serverMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data: unknown = err.response?.data;
    // `serverFault`'s answer, and only its: a 500 whose sentence carries a
    // reference. A 502 that carries one (a report not delivered) has its own
    // sentence to say, and says it.
    const reference = err.response?.status === 500 ? referenceIn(err) : undefined;
    if (reference) return tActive('answer.fault', { reference });
    if (data && typeof data === 'object') {
      const d = data as {
        message?: unknown;
        messageNl?: unknown;
        reason?: unknown;
        reasonNl?: unknown;
        error?: unknown;
        details?: unknown;
      };
      const dutch = activeLocale() === 'nl';
      if (typeof d.message === 'string' && d.message) {
        // A refusal that brings its own Dutch (`messageNl`, beside `message`,
        // as the link refusals and the migration cap do) is shown in it to a
        // Dutch reader; everything else is shown as the server said it.
        if (dutch && typeof d.messageNl === 'string' && d.messageNl) return d.messageNl;
        // Or its Dutch is `reasonNl`, beside a `reason` that is the same
        // sentence: the API's rate limit answered its 429 so until 0182 T3's
        // last group, and a Dutch reader read it in English (0182 T2). No
        // door answers it now; T7 drops it. A `reasonNl` of another sentence
        // is not said for this one.
        if (dutch && d.reason === d.message && typeof d.reasonNl === 'string' && d.reasonNl) return d.reasonNl;
        return d.message;
      }
      // `reason` is the OTHER shape this API answers with — 24 routes use it
      // where 44 use `message`, and the connections routes are all in the first
      // group. Without this the delete-in-use refusal renders as the bare code
      // 'in_use' (it falls through to `error` below), which is how a sentence
      // naming the migrations that block the delete became a word nobody can
      // act on. Found on a phone, in Dutch, by the owner (workplan 0068).
      if (typeof d.reason === 'string' && d.reason) {
        // And its Dutch, `reasonNl`, to a Dutch reader (0182 T2).
        if (dutch && typeof d.reasonNl === 'string' && d.reasonNl) return d.reasonNl;
        return d.reason;
      }
      // Zod refusals from routes that answer `{error, details}` without a
      // message: the sentences the schema wrote live on the issues. Showing
      // only the label 'Validation error' would discard exactly the words the
      // refusal exists to deliver (0037 T4).
      if (Array.isArray(d.details)) {
        const sentences = d.details
          .map((i) => (i && typeof i === 'object' ? (i as { message?: unknown }).message : undefined))
          .filter((m): m is string => typeof m === 'string' && m !== '');
        if (sentences.length > 0) return sentences.join(' ');
      }
      if (unreachable(err)) return unreachableSentence(err);
      if (typeof d.error === 'string' && d.error) return d.error;
    }
    if (unreachable(err)) return unreachableSentence(err);
    return err.message;
  }
  const unreadable = unreadableAnswer(err);
  if (unreadable) {
    // Ours to word, in the reader's language: there is no server sentence to
    // show, and the error's own message is zod's JSON dump of its issues.
    // The failure is still shown as one (hard rule 9) — which words, not
    // whether — with the reference the server keeps the detail under
    // (`unreadable-answer.ts`), the way a fault of ours carries one.
    return tActive('answer.unreadable', { reference: referenceFor(unreadable) });
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * The reference a fault on our side carries in its sentence (`serverFault`:
 * "Reference 0a1b2c3d: mention it when you contact us."), or undefined. The
 * sentence is `message`, as every refusal's is (workplan 0182 T3); a fault
 * said it as `reason` before.
 */
export function referenceIn(err: unknown): string | undefined {
  const data: unknown = axios.isAxiosError(err) ? err.response?.data : undefined;
  if (!data || typeof data !== 'object') return undefined;
  const { message } = data as { message?: unknown };
  return typeof message === 'string' ? /\bReference ([0-9a-f]{8})\b/.exec(message)?.[1] : undefined;
}

/**
 * The gateway answers that carry no sentence of ours: the proxy in front of
 * the API saying the API is down, busy or too slow.
 */
const GATEWAY_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

/**
 * WHETHER NOTHING OF OURS ANSWERED (the owner, 2026-10-14). No answer at all
 * (no network, the request's timeout, a server that dropped the connection),
 * or a gateway's answer, 502, 503 or 504, which `serverMessage` reaches only
 * when its body held no sentence. Either way axios's own English was all the
 * screen had: *Network Error*, *timeout of 30000ms exceeded*, *Request failed
 * with status code 502*. A request the page cancelled itself is not one: it
 * was not meant to be answered.
 */
function unreachable(err: AxiosError): boolean {
  if (err.response === undefined) return err.code !== AxiosError.ERR_CANCELED;
  return GATEWAY_STATUSES.has(err.response.status);
}

/**
 * The sentence for {@link unreachable}, in the reader's language. Still a
 * failure on screen (hard rule 9): only the words change. Axios's own words go
 * to the console for whoever opens it, and only those, with the status and
 * the code: the error itself holds the request, and the request holds the
 * sign-in token (`recent-errors.ts`).
 */
function unreachableSentence(err: AxiosError): string {
  console.warn('no answer from the API:', err.response?.status ?? err.code ?? 'no status', err.message);
  return tActive('answer.unreachable');
}

/**
 * The guide handles a refusal carries beside its words (workplan 0148 T7):
 * a top-level `guide`, and each Zod issue's `params.guide`, which is where the
 * create route puts one. `GuideLinks` draws them. Empty for anything else.
 */
export function serverGuides(err: unknown): string[] {
  if (!axios.isAxiosError(err)) return [];
  const data: unknown = err.response?.data;
  if (!data || typeof data !== 'object') return [];
  const d = data as { guide?: unknown; details?: unknown };
  const guides: string[] = typeof d.guide === 'string' ? [d.guide] : [];
  if (Array.isArray(d.details)) {
    for (const issue of d.details) {
      const guide =
        issue && typeof issue === 'object'
          ? (issue as { params?: { guide?: unknown } }).params?.guide
          : undefined;
      if (typeof guide === 'string') guides.push(guide);
    }
  }
  return [...new Set(guides)];
}

/**
 * Where an answer did not fit the page's schema, or null when the error is
 * not that (reported 2026-09-29).
 *
 * A service that checks an answer with `Schema.parse(response.data)` throws a
 * zod error when the API answers a shape the schema refuses: an API and a web
 * app from two different releases, after a partial deploy, or a data type the
 * page has no words for yet. Its `message` is the pretty-printed JSON of the
 * issue list, and the Migrations page showed exactly that under *Could not
 * load the migrations list.*
 *
 * The first issue's code and path are the finding (`2.domains.2`: the third
 * migration's third data type), written as the log keeps them
 * (`issuePathForLog`), and sent to the server under the reference the
 * sentence shows. Recognised as any zod error, classic or core, from any copy
 * of zod, which is what `$ZodError`'s own `instanceof` answers.
 */
export function unreadableAnswer(err: unknown): UnreadableAnswer | null {
  if (!(err instanceof z.core.$ZodError)) return null;
  const first = err.issues[0];
  return { code: first?.code ?? 'unknown', path: issuePathForLog(first?.path ?? []) };
}

/**
 * The credential FIELD KEYS a `missing_fields` refusal names, or null when the
 * error is not one (workplan 0071).
 *
 * `serverMessage` is the right answer for a provider's own words, and the
 * wrong one here: this refusal is our own, and the sentence it carries is
 * English prose naming storage keys (`clientId`) rather than the label the
 * person is looking at (*App key* / *App-sleutel*). The keys are the stable
 * handle the caller localizes against — `credentialFieldsFor` already maps
 * each to the same i18n key the input's own label uses, so both doors say what
 * the wizard says, in the reader's language.
 */
export function missingCredentialFields(err: unknown): string[] | null {
  return credentialFieldsInRefusal(err, 'missing_fields');
}

/**
 * The same, for values that ARE filled in but are the wrong shape (0072) —
 * `invalid_values`. Kept a separate call rather than a flag, because the two
 * need different sentences: one asks for something, the other says what you
 * gave cannot be used.
 */
export function invalidCredentialFields(err: unknown): string[] | null {
  return credentialFieldsInRefusal(err, 'invalid_values');
}

function credentialFieldsInRefusal(err: unknown, code: string): string[] | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as { error?: unknown; fields?: unknown } | undefined;
  if (!data || data.error !== code || !Array.isArray(data.fields)) return null;
  const keys = data.fields.filter((f): f is string => typeof f === 'string' && f !== '');
  return keys.length > 0 ? keys : null;
}

/**
 * The migrations an `in_use` delete-refusal names, or null when the error is
 * not one (workplan 0071).
 *
 * Same split as `missingCredentialFields`: the NAMES are the server's finding
 * and render verbatim, the sentence around them is ours and gets translated.
 * 0068 T4 established what the refusal has to answer — why, what first, where
 * — and shipped it as one English paragraph on the route, which is how a Dutch
 * operator got five clauses of English.
 *
 * `names` may be SHORTER than `used`, because `mailbox_mapping.name` is
 * nullable (the appliance writes rows without one). Falling back to the
 * server's English sentence in that case was the first answer here and the
 * wrong one — it put the reader back in English for the case they were most
 * likely to meet. The caller says "an unnamed migration" in its own language
 * instead, which is still true and still points at the right screen.
 */
export function inUseMigrations(err: unknown): { names: string[]; used: number } | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as
    | { error?: unknown; migrations?: unknown; used?: unknown }
    | undefined;
  if (!data || data.error !== 'in_use' || !Array.isArray(data.migrations)) return null;
  return {
    names: data.migrations.filter((m): m is string => typeof m === 'string' && m !== ''),
    used: typeof data.used === 'number' ? data.used : data.migrations.length,
  };
}

/**
 * Whether a door refused a Test because the member has tested too many
 * connections in the last hour (`too_many_tests`, workplan 0136 T3).
 *
 * Ours, like the refusals above, so the screen says it in the reader's
 * language. The server's `reason` is the English for the same sentence.
 */
export function tooManyTests(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const data = err.response?.data as { error?: unknown } | undefined;
  return err.response?.status === 429 && data?.error === 'too_many_tests';
}

/**
 * When the next pass starts, if *Sync now* was refused at Free's pace
 * (`free_pace`, workplan 0157 T2), or null.
 *
 * Ours, like `too_many_tests`, so the screen says it in the reader's language
 * and clock. The server's `message` is the English for the same sentence.
 */
export function freePaceRefusal(err: unknown): { nextPassAt: string } | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as { error?: unknown; nextPassAt?: unknown } | undefined;
  if (err.response?.status !== 409 || data?.error !== 'free_pace' || typeof data.nextPassAt !== 'string') return null;
  return { nextPassAt: data.nextPassAt };
}

/**
 * Whether a schedule was refused at the tier's pace (`free_pace_schedule`,
 * workplan 0157 T4): on Free, one pass a day. Ours, so the panel says it in
 * the reader's language; the server's `message` is the English.
 */
export function scheduleAtPaceRefusal(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const data = err.response?.data as { error?: unknown } | undefined;
  return err.response?.status === 409 && data?.error === 'free_pace_schedule';
}

/**
 * Whether the members routes refused a role below admin
 * (`owner_or_admin_only`, workplan 0137 T7).
 *
 * Ours, like `too_many_tests`, so the Team page says it in the reader's
 * language. The server's `message` is the English for the same sentence.
 */
export function ownerOrAdminOnly(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const data = err.response?.data as { error?: unknown } | undefined;
  return err.response?.status === 400 && data?.error === 'owner_or_admin_only';
}

/**
 * The migration a `duplicate_mapping` refusal points at, or null (0071 T6).
 *
 * Same split again: the existing migration's name and id are the finding, the
 * sentence explaining why two of them would double everything on the target is
 * ours. The id is what makes the refusal a way OUT rather than a wall — the
 * screen can offer to open the migration that already does this.
 */
export function duplicateMapping(err: unknown): { id: string; name: string | null } | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as
    | { error?: unknown; existingMappingId?: unknown; existingMappingName?: unknown }
    | undefined;
  if (!data || data.error !== 'duplicate_mapping') return null;
  if (typeof data.existingMappingId !== 'string' || !data.existingMappingId) return null;
  return {
    id: data.existingMappingId,
    name: typeof data.existingMappingName === 'string' ? data.existingMappingName : null,
  };
}

/**
 * Every field a `revision_refused` names, with the reason — or null when the
 * error is not one (workplan 0125 T3).
 *
 * The same split as the neighbours above: the FIELDS and their reasons are the
 * server's finding and render verbatim, because they come from `mayRevise` in
 * `shared` — one table, called by both editions, whose whole point is that
 * there is no second copy of it to keep in step. A client-side translation of
 * those sentences would be exactly that second copy, and it would be the one
 * that goes stale.
 *
 * ALL of them, never the first, because the route answers all of them: somebody
 * who changed three forbidden fields and is told about one will fix it and be
 * refused again, twice.
 */
export function revisionRefusals(
  err: unknown,
): ReadonlyArray<{ field: string; reason: string }> | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as { error?: unknown; refused?: unknown } | undefined;
  if (!data || data.error !== 'revision_refused' || !Array.isArray(data.refused)) return null;
  const rows = data.refused
    .map((r) => (r && typeof r === 'object' ? (r as { field?: unknown; reason?: unknown }) : {}))
    .filter(
      (r): r is { field: string; reason: string } =>
        typeof r.field === 'string' && r.field !== '' &&
        typeof r.reason === 'string' && r.reason !== '',
    )
    .map((r) => ({ field: r.field, reason: r.reason }));
  // A refusal that named nothing readable is still a refusal, and saying so
  // beats rendering an empty list under "this could not change" (hard rule 9).
  return rows;
}

export default apiClient;
