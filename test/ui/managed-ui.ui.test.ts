// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// Does the MANAGED UI work in a browser? (the 2026-08-11 lesson)
//
// On 2026-08-11 the owner spent an afternoon clicking through the running
// managed app and found eight defects. The unit suite was green before and
// after: 2202 tests, none of which had ever opened a page. Three of the eight
// were only findable this way, and all three had shipped:
//
//   * THE STYLESHEET NEVER COMPILED. Both editions served raw unstyled HTML
//     for weeks. Every existing check passed — the packaging test asserts
//     `/ui/confirm` returns `<!doctype html>`, the e2e UI smoke asserts the
//     screens boot, and both are true of a completely unstyled page.
//   * THE BUNDLE CALLED THE WRONG ORIGIN. A stale `VITE_API_URL` baked an
//     absolute `http://localhost:3123/api` into the shipped JavaScript, so
//     every screen showed "Network Error" from any machine that was not the
//     server. Nothing in the repo asserts where the app sends its requests.
//   * THE LIST ROWS WERE DEAD. They had a hover state and no click handler.
//
// This file is the gate those three would have failed. It is a SMOKE, not a
// visual or functional test suite: it asks whether the shipped bundle
// evaluates, renders, is styled, talks to its own origin, and tells the truth
// when a read fails. Pixel diffs, wizard flows and money paths are out of
// scope and belong to the component tests that already cover them.
//
// ## No API, no database, no Docker — and that is deliberate
//
// The three defects above are all in the BUNDLE and its relationship to the
// origin serving it. None of them needs a real API to reproduce, and requiring
// one would have pushed this suite into the nightly e2e job, where it would
// have caught them a release too late. Instead a ~40-line fixture server plays
// the part nginx plays in production: it serves `apps/web/dist` and answers
// `/api/*` at the SAME ORIGIN.
//
// That is what makes the origin assertion honest. A bundle carrying a baked
// absolute URL does not reach this server at all, so the screens render their
// error state and the test fails — the real failure, reproduced, rather than
// mocked away by intercepting whatever URL the app happened to ask for.
//
// The build runs with VITE_API_URL explicitly REMOVED from the environment,
// because the shipped default (`/api`, same-origin) is the thing under test.
// A machine that happens to export it — the exact accident that caused the
// live outage — must not be able to make this suite pass.
//
// ## And under the policy the app is served with (workplan 0158)
//
// The fixture server sends each file with the headers the web image's nginx
// sends it with, read from `apps/web/nginx.conf.template` as nginx reads it
// (`scripts/nginx-config.mjs`), the Content-Security-Policy among them. Every
// page this file opens listens for `securitypolicyviolation`, and a violation
// fails the test that opened the page. The listener is needed: Chromium logs
// nothing to the console for an `eval` a script tried inside a try/catch, and
// that is exactly what zod's probe did on every load until the entry turned it
// off (`apps/web/src/zod-without-eval.ts`).
//
// ## Read by axe, and opened as an Android phone and as an iPhone (0145 T8)
//
// axe-core, an accessibility checker, reads the screens people meet first, at
// a desktop's width and at a phone's. Two pages are opened as a Pixel, in this
// suite's Chromium, and as an iPhone, in WebKit: wherever WebKit is installed,
// and on GitHub's runner it has to be.
//
// ## What this suite cannot see
//
// Server-side truth. The same afternoon turned up a mapping list reporting
// "last sync: 9 days ago" for a mapping syncing every 15 minutes, and 24.3
// billable compute hours for seconds of work. Both were real, both were
// invisible here: the UI rendered exactly what the API told it. Those are
// caught by the ledger and worker tests, and by looking at a live deployment.

import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type * as Axe from 'axe-core';
import {
  chromium,
  devices,
  webkit,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Locator,
  type Page,
  type Request,
  type Route,
} from 'playwright-core';
import { envsubst, headersFor, parseNginx } from '../../scripts/nginx-config.mjs';
import { REFUSED_LOGIN } from '../../packages/shared/src/remote-refusal.ts';
import { ORGANISATION_NAME_DOT_SAID, organisationNameFrom } from '../../packages/shared/src/organisation-name.ts';
import {
  confirmedCountsCsv,
  confirmedCountsOf,
  confirmedList,
  unnamedRowsOf,
  type ConfirmedRowView,
  type RowState,
} from '../../packages/shared/src/confirmed-list.ts';
import { countedAsChosen, type CalendarsSetting } from '../../packages/shared/src/calendars-not-owned.ts';
import { withheldDiscovery, type DiscoveryRecord } from '../../packages/shared/src/discovery.ts';
import {
  DELETIONS_MEANING,
  DELETION_GUIDANCE,
  FAILURE_GUIDANCE,
  MOVES_MEANING,
  MOVE_GUIDANCE,
  QUEUE_EFFECTS,
  buildDomainStatusReports,
} from '../../packages/shared/src/operating-contract.ts';
import { decisionEffectFields, deletionsKeptEffect, movesKeptEffect } from '../../packages/shared/src/decision-words.ts';
import { unreadCollectionsNote } from '../../packages/shared/src/unread-collections.ts';
import { accessThatOutlivesErasure } from '../../packages/shared/src/standing-grants.ts';
import { WHY_NOT_COPIED } from '../../packages/shared/src/completion-report.ts';
import { erasureScopeText } from '../../packages/shared/src/erasure-scope.ts';
import { erasureTimeline, erasureTimelineText } from '../../packages/shared/src/erasure-timeline.ts';
import { SIGNED_IN_AS_HEADER, SOMEBODY_ELSE_SIGNED_IN } from '../../packages/shared/src/people.ts';
import { CONFIRM_GUARD_MS } from '../../apps/web/src/components/queues/confirm-guard.ts';
import { NO_SUCH_MIGRATION_HERE, addressTablePressDigest } from '../../packages/shared/src/address-changes.ts';
import { mailboxAccessNotReadForThisSourceSaid } from '../../packages/shared/src/permissions.ts';
import { mailboxAccessLine } from '../../packages/shared/src/sharing-not-read.ts';
import { shareRefusalSaid } from '../../packages/shared/src/share-refusals.ts';
import { CORRESPONDENT_ACCOUNT_NOTICE, CORRESPONDENT_NOTICE } from '../../packages/shared/src/correspondent-list.ts';
import { SCOPE_MANIFEST } from '../../packages/shared/src/scope-manifest.ts';
import {
  APP_SCREEN_NOW,
  APP_SCREEN_PERSON,
  APP_SCREEN_READY,
  appScreenAnswers,
  appScreenText,
  type AppScreenLocale,
} from './app-screen.ts';

const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DIST = join(REPO, 'apps/web/dist');

/**
 * THE WEB IMAGE'S NGINX, as the image renders it: `API_UPSTREAM` as the image
 * defines it, and no sign-in host, because this suite builds the bundle
 * without one (it signs in by pasting a token). What the template adds to a
 * file's answer is what this server adds to it.
 */
const TEMPLATE_PATH = 'apps/web/nginx.conf.template';
const NGINX = parseNginx(
  envsubst(readFileSync(join(REPO, TEMPLATE_PATH), 'utf8'), { API_UPSTREAM: 'api:3001', VITE_OIDC_ISSUER: '' }),
  TEMPLATE_PATH,
);

/** The headers nginx adds to the answer for this path; none when it chooses no location. */
function nginxHeaders(path: string): Record<string, string> {
  return Object.fromEntries((headersFor(NGINX, path) ?? []).map((h) => [h.name, h.value]));
}

/**
 * Every policy violation any page of this file met, as `csp: <directive>
 * <blocked> at <file>:<line>`. A page `open` loads also logs each one as a
 * console error, which `expectClean` refuses; this list holds the pages that
 * are opened otherwise, and is asked at the end.
 */
const violations: string[] = [];
const EXPLICIT_CHROMIUM = process.env.E2E_CHROMIUM ?? '/opt/pw-browsers/chromium';

const TENANT = 'a0000000-0000-4000-8000-000000000001';
const MAPPING = 'a0000000-0000-4000-8000-0000000000d1';
const PERSON = 'a0000000-0000-4000-8000-0000000000e1';

/**
 * FOUR LINKS THE FIXTURES KNOW (workplan 0141 T12 (b)): a migration's grant
 * link and progress link, and a person's. Each is `<id>.<secret>`, the one
 * segment `/grant/:link` and `/view/:link` take. NOT CREDENTIALS: nothing here
 * checks a secret, and the API that would is absent from this suite.
 */
const GRANT_LINK = 'a0000000-0000-4000-8000-0000000000f1.ui-smoke-not-a-secret';
const PERSON_GRANT_LINK = 'a0000000-0000-4000-8000-0000000000f2.ui-smoke-not-a-secret';
const VIEW_LINK = 'a0000000-0000-4000-8000-0000000000f3.ui-smoke-not-a-secret';
const PERSON_VIEW_LINK = 'a0000000-0000-4000-8000-0000000000f4.ui-smoke-not-a-secret';
/** A person's link that asks for their own password (workplan 0174 T4). */
const PASSWORD_GRANT_LINK = 'a0000000-0000-4000-8000-0000000000f5.ui-smoke-not-a-secret';
/** What the smoke types into the password box: a placeholder, plainly not anybody's password. */
const TYPED_IN_THE_BOX = 'ui-smoke-placeholder-typed';
/**
 * A person's link whose addresses are of an ordinary length (workplan 0189
 * T15, finding F27). The suite's own address has 16 characters and its links
 * have hyphens, where a browser breaks a line of itself. A real address often
 * has more than 30 characters and no hyphen: this one has 45.
 */
const LONG_ADDRESS_GRANT_LINK = 'a0000000-0000-4000-8000-0000000000f7.ui-smoke-not-a-secret';
/**
 * THE PAGE A SIGN-IN LANDS ON (workplan 0189 T15, finding F24): a person's
 * own page, with the thanks on top. Its link is of a real link's shape, a
 * secret of 43 characters with no hyphen, so nothing in its address breaks a
 * line of itself: the page shows that address, for keeping. NOT A CREDENTIAL,
 * as the others are not.
 */
const LANDED_VIEW_LINK = 'p.a0000000-0000-4000-8000-0000000000f8.UiSmokeNotASecretOfARealLinksShape43Chars00';
/** A person's link they come back to from the provider, with one account connected just now and one still to connect. */
const BACK_ON_THE_LINK = 'a0000000-0000-4000-8000-0000000000f9.ui-smoke-not-a-secret';
/**
 * THE ONE LINK (workplan 0176 T4), at its own address `/link/:link`: one that
 * still asks for an account, and one for which nothing waits any more.
 */
const ONE_LINK_ASKS = 'p.a0000000-0000-4000-8000-0000000000fa.UiSmokeNotASecretOfARealLinksShape43Chars00';
const ONE_LINK_SHOWS = 'p.a0000000-0000-4000-8000-0000000000fb.UiSmokeNotASecretOfARealLinksShape43Chars00';
/** And one whose Google sign-in ended by itself: the link asks for that account again (0176 §8.4). */
const ONE_LINK_ENDED = 'p.a0000000-0000-4000-8000-0000000000fc.UiSmokeNotASecretOfARealLinksShape43Chars00';
const LONG_ADDRESS = 'annemarieke.vandenheijden.janssen@example.com';
const LONG_MAIL_ADDRESS = 'annemarieke.vandenheijden.janssen@example.net';
const LONG_NEW_ADDRESS = 'annemarieke.vandenheijden.janssen@example.org';
/**
 * What a link asks Google for, as `grant-link-readiness.ts` words it: the data
 * types' scopes, then the two that say who signed in.
 */
const WHO_SIGNED_IN = 'openid https://www.googleapis.com/auth/userinfo.email';
const MAIL_AND_CALENDAR_SCOPE = `https://mail.google.com/ https://www.googleapis.com/auth/calendar ${WHO_SIGNED_IN}`;
/**
 * A person's account, as their progress page names it: 32 lowercase hex, the
 * shape of `refOf`'s ref (`apps/api/src/routes/person-progress.ts`), which is
 * all a withdrawal may name (`PersonWithdrawalSchema`).
 */
const ACCOUNT_REF = '0123456789abcdef0123456789abcdef';

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

/**
 * NOT A CREDENTIAL, and it does not need to be: nothing here verifies a
 * signature. The client decodes the payload for the claims it needs and the
 * API — absent in this suite — is what checks the signature on every call. The
 * claims are the ones `decodeTokenClaims` requires; omitting any of them makes
 * the sign-in screen refuse the paste, which is itself the product working.
 */
const TOKEN = [
  b64url({ alg: 'HS256', typ: 'JWT' }),
  b64url({
    sub: 'ui-smoke',
    email: 'owner-a@demo.openmigrate.test',
    tenantId: TENANT,
    role: 'owner',
    exp: Math.floor(Date.now() / 1000) + 3600,
  }),
  'ui-smoke-not-a-signature',
].join('.');

/**
 * The sign-in cookie's name, as the API sets it (`SESSION_COOKIE` in
 * `apps/api/src/session-cookie.ts`; the cookie case below holds the two to one
 * name).
 */
const SESSION_COOKIE = '__Host-ownpace-session';

/**
 * A fixture that answers with its own status and headers, where a header is
 * the answer: the sign-in's cookie (workplan 0158 T2).
 */
class Answer {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: unknown;
  constructor(status: number, headers: Readonly<Record<string, string>>, body?: unknown) {
    this.status = status;
    this.headers = headers;
    this.body = body;
  }
}

/**
 * What the API would answer. Keyed `METHOD /path`.
 *
 * Shapes come from the OpenAPI document and the live smoke output, not from
 * imagination — a fixture that does not look like the server teaches this
 * suite to accept a UI that could never work against the real one.
 */
const FIXTURES: Record<string, unknown> = {
  /**
   * ASKED ON EVERY SIGNED-IN SCREEN, because that is where the answer belongs.
   *
   * `PlatformPauseBanner` sits in the layout: an operator hold stops copying
   * for every migration a person has, so a notice on one of their pages would
   * be the same silence one click away. That makes this the second fixture,
   * after the build stamp, that every single page in this suite needs — and
   * without it the browser logs a 404 for a resource on every load, which is
   * exactly what `expectClean` is watching for.
   *
   * `held: false` is the shape the route answers when nothing is held. Not a
   * 404: "we asked and the answer is no" and "we could not ask" must not look
   * the same to the screen, and the banner renders nothing for either.
   */
  [`GET /api/platform-pause`]: { held: false },
  /**
   * WHETHER TO OFFER "REPORT A PROBLEM" (workplan 0130), asked by the layout on
   * every signed-in page, like the hold above: the link beside Sign out is
   * shown only when the deployment has somewhere to send a report to.
   *
   * `available: true` is the answer of a deployment with its Zammad or its
   * mail set up (the mail alone is enough since 0130 T5), so
   * the link renders on every page this suite opens, and the form it leads to
   * is opened below. Without this fixture every page logs a 404, which is how
   * this entry came to be written.
   */
  [`GET /api/problem-reports/available`]: { available: true },
  /**
   * WHETHER THE LIST OF WHO WRITES TO A MAILBOX IS OFFERED (workplan 0188),
   * asked by a person's page and by Finish's step 4. Off, as a deployment
   * answers until its operator turns the list on: the entry is drawn nowhere,
   * so every page here is as it was. The list's own case below turns it on.
   */
  [`GET /api/correspondents`]: { enabled: false, mailboxes: [] },
  /**
   * THE ORGANISATION'S ADDRESS CHANGES (workplan 0168 §6.3), read by *Start a
   * migration*, the person's page, the team screen, the migration page and the
   * Sharing checklist. An empty table, as most organisations have: every page
   * here then says what it said before the table existed.
   */
  [`GET /api/address-changes`]: { rows: [], door: 'api', file: null },
  /**
   * WHAT A REPORT FROM THIS PAGE WOULD CARRY (workplan 0130 T6), asked by the
   * form once it knows the service takes reports: where it goes, and its
   * lines of facts, which the form shows verbatim in its fold. The lines are
   * the API's to write; two stand for them here.
   */
  [`GET /api/problem-reports/preview`]: {
    to: { kind: 'mail', addresses: ['support@example.invalid'] },
    lines: ['Page: /mappings', 'Role: owner'],
  },
  // The build stamp in the sidebar asks the server what IT is running
  // (services/build-identity.ts). Answered from the ROOT package.json rather
  // than a literal, for the same reason every other consumer reads it there:
  // a copy here would drift and this suite would go on asserting against the
  // wrong one. Commit left empty, which is what an unstamped build sends —
  // and what the bundle under test has, since nothing passes GIT_SHA here.
  [`GET /api/version`]: {
    version: (JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as { version: string })
      .version,
    commit: '',
  },
  /**
   * WHAT THIS DEPLOYMENT ACCEPTS, asked before the page offers anything at all
   * (workplan 0102 T1).
   *
   * The bundle under test carries no `VITE_OIDC_ISSUER`, and the paste box used
   * to follow from that alone. It now follows from the API's answer, so without
   * this fixture the page renders its "checking" line forever and every case
   * below times out looking for a textarea — the same shape of failure the
   * missing `/api/me` fixture caused in #559, and the reason it is spelled out
   * here rather than left as one more line in a table.
   */
  [`GET /api/auth/mode`]: { mode: 'local', acceptsSeedToken: true },
  /**
   * THE SIGN-IN HANDED TO THE API ONCE (workplan 0158 T2). The paste box, as
   * the issuer's callback does, hands its token to `POST /api/session`, and the
   * answer is the cookie, as the API sets it (`sessionCookie` in
   * `apps/api/src/session-cookie.ts`). From then on the browser carries the
   * sign-in by itself and no script holds it. A real `Set-Cookie`, so that
   * Chromium, not a mock, decides whether it is kept and sent.
   */
  [`POST /api/session`]: new Answer(204, {
    'set-cookie': `${SESSION_COOKIE}=${TOKEN}; Max-Age=3600; Path=/; HttpOnly; Secure; SameSite=Lax`,
  }),
  /**
   * WHO THE SIGN-IN SCREEN ASKS ABOUT, and the reason `open()` below can reach
   * a dashboard at all.
   *
   * The paste path used to log in on the strength of its own decode. It now
   * asks the API first, because a token this app can DECODE is not a token the
   * API will ACCEPT — on a stack with an issuer configured it never is, and the
   * old behaviour turned that into a dashboard flash and a silent bounce back
   * to the login screen.
   *
   * So this fixture is not scaffolding for the test: it is the call the product
   * makes, and its absence is why this suite timed out waiting to leave /login.
   * The identity is the API's to state (ADR-0042) and deliberately differs from
   * nothing in TOKEN — the claims agree here because a real `/api/me` resolving
   * this subject WOULD agree.
   */
  [`GET /api/me`]: {
    userId: 'ui-smoke',
    email: 'owner-a@demo.openmigrate.test',
    tenantId: TENANT,
    role: 'owner',
    tenants: [{ tenantId: TENANT, role: 'owner' }],
    operator: false,
    invitations: [],
  },
  [`GET /api/migrations`]: {
    mappings: [
      {
        id: MAPPING,
        tenantId: TENANT,
        name: 'Acme Families — mail',
        sourceType: 'imap',
        targetType: 'jmap',
        status: 'active',
        mode: 'mirror',
        pattern: null,
        domains: ['email'],
        lastSyncAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        createdAt: new Date(Date.now() - 86_400_000).toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
  },
  /**
   * WHO EACH MIGRATION IS FOR (workplan 0153 T3, ADR-0050): the Migrations
   * page is one card per person, so it reads the people beside the
   * migrations. The shape is `packages/shared/src/people.ts`'s, which the
   * route answers on both editions.
   */
  [`GET /api/people`]: {
    people: [
      {
        id: PERSON,
        implicit: false,
        displayName: 'Anna',
        email: null,
        createdAt: new Date(Date.now() - 86_400_000).toISOString(),
        you: false,
        migrations: [{ id: MAPPING, status: 'active' }],
        counts: { paused: 0, active: 1, cutover: 0, done: 0, continuous: 0 },
      },
    ],
    unassigned: [],
  },
  /**
   * THE PERSON'S ONE LINK (ADR-0035, amended 2026-09-29; 0153 T5 (b)): their
   * page lists it, as `person-link-routes.ts` answers, and none is made yet.
   */
  [`GET /api/people/${PERSON}/links`]: { links: [] },
  /**
   * WHAT WAITS FOR THEIR GRANT (start when granted, per person): their page
   * asks beside the links, and nothing of theirs waits.
   */
  // What waits for Anna: the migration *Start a migration* sets up here
  // (`startFlowFixtures`' NEW), as the server lists one that has no way in
  // yet. That screen reads this to know when her link has done its work
  // (workplan 0176 T4): nought would say she had connected already. Her page
  // shows a line only beside a migration of hers that is listed.
  [`GET /api/people/${PERSON}/awaiting-grant`]: {
    migrations: [{ mappingId: 'a0000000-0000-4000-8000-0000000000d9', then: 'review_and_start', waitsFor: [] }],
  },
  /**
   * YOUR OWN ROW OF THE TEAM (workplan 0176 T3), read where a person's link
   * is made, on their page and on *Start a migration*'s last screen: the form
   * asks your name beside the link once while you have given none. The route
   * answers any member, not an owner only, in the shape
   * `routes/tenants/members.ts` answers. No name and no number, as every
   * member has before alpha.21's step B; without this answer the browser
   * logs a 404 on every page that makes a link.
   */
  [`GET /api/tenants/${TENANT}/members`]: {
    members: [
      {
        id: 'a0000000-0000-4000-8000-0000000000c1',
        tenantId: TENANT,
        userId: 'ui-smoke',
        email: 'owner-a@demo.openmigrate.test',
        role: 'owner',
        status: 'active',
        origin: 'invited',
        invitedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        joinedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        updatedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        displayName: null,
        phone: null,
      },
    ],
  },
  /**
   * WHETHER THE ORGANISATION IS CLOSED (workplan 0144 T8): every page asks, for
   * the line at its top, and this one is open.
   */
  [`GET /api/tenants/${TENANT}/closure`]: { closed: false },
  /**
   * WHETHER AN OPERATOR HOLDS IT ALONE (workplan 0143 T2d): asked by every page
   * too, for the line at its top, and nobody does.
   */
  [`GET /api/tenants/${TENANT}/hold`]: { held: false },
  /**
   * WHAT NEEDS EACH PERSON, counted on their card (0153 T3 (a)). `?all=true`
   * keeps the quiet migrations, so this one is here with nothing waiting.
   */
  [`GET /api/attention`]: {
    mappings: [
      {
        mappingId: MAPPING,
        name: 'Acme Families — mail',
        pendingDecisions: 0,
        deletionsWaiting: 0,
        movesWaiting: 0,
        failuresWaiting: 0,
        readyForCutover: false,
        autoApplied: 0,
        sharingOpen: 0,
      },
    ],
  },
  // The whole answer, as `GET /api/migrations/:id` gives it (`MappingSchema`,
  // `apps/web/src/services/mapping-service.ts`): short of one field its page
  // needs, that page says only that it could not be read.
  [`GET /api/migrations/${MAPPING}`]: {
    id: MAPPING,
    tenantId: TENANT,
    name: 'Acme Families — mail',
    sourceType: 'imap-oauth2',
    targetType: 'jmap',
    sourceConfig: { host: 'stalwart', port: 993, username: 'source@dev.local', password: '***' },
    targetConfig: { username: 'target@dev.local', password: '***' },
    syncConfig: { domains: ['email'] },
    status: 'active',
    mode: 'mirror',
    domainStatus: [
      {
        domain: 'email',
        state: 'completed',
        itemsSynced: 3,
        itemsFailed: 0,
        itemsRetrying: 0,
        itemsNeedingDecision: 0,
        itemsFound: 3,
        bytesTransferred: 3000,
        lastSyncedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
    updatedAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
  // Its links, and the visit each opening of the page is (0157 T7).
  [`GET /api/migrations/${MAPPING}/links`]: { links: [] },
  [`POST /api/migrations/${MAPPING}/visit`]: { broughtBackFrom: null },
  // Whether it can start over (workplan 0190). Here it cannot, and its page draws nothing of it. Its own cases say otherwise.
  [`GET /api/migrations/${MAPPING}/start-over`]: { offered: { ok: false, why: 'nothing_copied' } },
  // And of the migration that is made in these cases (`NEW`), which copied nothing either.
  'GET /api/migrations/a0000000-0000-4000-8000-0000000000d9/start-over': { offered: { ok: false, why: 'nothing_copied' } },
  // The pace the organisation's migrations run at (0157 T5): a paid tier's, so
  // the person's page draws no Free line. Its own tests hold the line.
  'GET /api/migrations/pace': { leastMinutesBetweenPasses: 0, nextPassAt: {} },
  // Where each data type is (0154 T1 (b)): the lines on a person's card and page.
  'GET /api/migrations/progress': {
    mappings: [
      {
        mappingId: MAPPING,
        domains: [
          {
            domain: 'email',
            state: 'completed',
            phase: 'active',
            itemsSynced: 3,
            itemsFound: 3,
            bytesTransferred: 3000,
            lastSyncedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
          },
        ],
        check: { state: 'not_run' },
      },
    ],
  },
  [`GET /api/migrations/${MAPPING}/runs`]: {
    runs: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        mappingId: MAPPING,
        type: 'delta',
        kind: 'incremental',
        status: 'success',
        startedAt: new Date(Date.now() - 6 * 60_000).toISOString(),
        finishedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        itemsProcessed: 3,
        errors: 0,
        createdAt: new Date(Date.now() - 6 * 60_000).toISOString(),
        events: [],
      },
    ],
  },
  /**
   * THE PAGES A STRANGER OPENS (workplan 0141 T12 (b)): what the API answers
   * for the four links above. The migration's grant link has the shape of
   * `SubjectSchema` and the person's of `PersonSubjectSchema`
   * (`apps/web/src/services/grant-service.ts`), as
   * `apps/api/src/routes/grant.ts` answers them; the two progress links have
   * `view-service.ts`'s, as `apps/api/src/routes/view.ts` answers them.
   * Each page also asks whether a report of its link can reach somebody, and
   * here one can, so *Report this link* is drawn as a tester meets it.
   *
   * Nobody in them is real: the addresses are on reserved example domains.
   */
  [`GET /api/grant/${GRANT_LINK}`]: {
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    domains: ['email', 'calendar'],
    scope: MAIL_AND_CALENDAR_SCOPE,
    readOnlyAtProvider: false,
    from: 'anna@example.com',
    to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@example.org' },
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  },
  [`GET /api/grant/${GRANT_LINK}/report`]: { available: true },
  [`GET /api/grant/${PERSON_GRANT_LINK}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    accounts: [
      {
        ref: 'a0000000000000000000000000000f21',
        account: 'anna@example.com',
        granted: false,
        again: false,
        domains: ['email', 'calendar'],
        scope: MAIL_AND_CALENDAR_SCOPE,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.example' }, granted: false },
          {
            domains: ['calendar'],
            to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@example.org' },
            granted: false,
          },
        ],
      },
      // A second account, still to connect too, so the link opens on its first
      // screen and has a screen of accounts (workplan 0176 §5.1, §5.3).
      {
        ref: 'a0000000000000000000000000000f22',
        account: 'anna.files@example.com',
        granted: false,
        again: false,
        domains: ['file'],
        scope: `https://www.googleapis.com/auth/drive.readonly ${WHO_SIGNED_IN}`,
        readOnlyAtProvider: true,
        notReady: null,
        migrations: [
          {
            domains: ['file'],
            to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@example.org' },
            granted: false,
          },
        ],
      },
    ],
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  },
  [`GET /api/grant/${PERSON_GRANT_LINK}/report`]: { available: true },
  /**
   * A PERSON'S LINK WITH A PASSWORD CARD (workplan 0174 T4): their IMAP mail,
   * a source, whose server the owner fixed, as `apps/api/src/routes/grant.ts`
   * answers it since 0174 T1; and what `PUT /api/grant/:link/password` answers
   * when the password works (§5.3).
   */
  [`GET /api/grant/${PASSWORD_GRANT_LINK}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    accounts: [
      {
        ref: 'a0000000000000000000000000000174',
        role: 'source',
        way: 'password',
        provider: 'imap',
        account: 'anna@example.com',
        server: { hosts: ['imap.example.com'], published: false, domains: ['example.com'], notTheAddressMail: [] },
        fields: [
          { key: 'host', who: 'owner', labelKey: 'account.host', secret: false, value: 'imap.example.com' },
          { key: 'port', who: 'owner', labelKey: 'account.port', secret: false, value: '993' },
          { key: 'username', who: 'owner', labelKey: 'account.sourceUsername', secret: false, value: 'anna@example.com' },
          { key: 'password', who: 'person', labelKey: 'account.sourcePassword', secret: true, autoComplete: 'off', revealable: true },
        ],
        tries: { left: 5, locked: false },
        granted: false,
        again: false,
        domains: ['email'],
        scope: null,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          {
            domains: ['email'],
            to: { provider: 'soverin', host: null, account: 'anna@soverin.example' },
            from: { provider: 'imap', account: 'anna@example.com' },
            granted: false,
          },
        ],
      },
    ],
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    addressChanges: [],
  },
  [`GET /api/grant/${PASSWORD_GRANT_LINK}/report`]: { available: true },
  [`PUT /api/grant/${PASSWORD_GRANT_LINK}/password`]: { connected: true, faces: ['email'] },
  /**
   * A PERSON'S LINK WITH ADDRESSES OF AN ORDINARY LENGTH (workplan 0189 T15,
   * F27): a Google account to sign in to and a mailbox with a password, each
   * under an address of 45 characters, copied to a new address as long. The
   * password door refuses the first password, as a provider does for a typing
   * mistake, with four tries left.
   */
  [`GET /api/grant/${LONG_ADDRESS_GRANT_LINK}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    accounts: [
      {
        ref: 'a0000000000000000000000000000f71',
        account: LONG_ADDRESS,
        granted: false,
        again: false,
        domains: ['email', 'calendar'],
        scope: MAIL_AND_CALENDAR_SCOPE,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['email'], to: { provider: 'soverin', host: null, account: LONG_NEW_ADDRESS }, granted: false },
          { domains: ['calendar'], to: { provider: 'nextcloud', host: 'cloud.example.org', account: LONG_NEW_ADDRESS }, granted: false },
        ],
      },
      {
        ref: 'a0000000000000000000000000000f72',
        role: 'source',
        way: 'password',
        provider: 'imap',
        account: LONG_MAIL_ADDRESS,
        server: { hosts: ['imap.example.net'], published: false, domains: ['example.net'], notTheAddressMail: [] },
        fields: [
          { key: 'host', who: 'owner', labelKey: 'account.host', secret: false, value: 'imap.example.net' },
          { key: 'port', who: 'owner', labelKey: 'account.port', secret: false, value: '993' },
          { key: 'username', who: 'owner', labelKey: 'account.sourceUsername', secret: false, value: LONG_MAIL_ADDRESS },
          { key: 'password', who: 'person', labelKey: 'account.sourcePassword', secret: true, autoComplete: 'off', revealable: true },
        ],
        tries: { left: 5, locked: false },
        granted: false,
        again: false,
        domains: ['email'],
        scope: null,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          {
            domains: ['email'],
            to: { provider: 'soverin', host: null, account: LONG_NEW_ADDRESS },
            from: { provider: 'imap', account: LONG_MAIL_ADDRESS },
            granted: false,
          },
        ],
      },
    ],
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    addressChanges: [],
  },
  [`GET /api/grant/${LONG_ADDRESS_GRANT_LINK}/report`]: { available: true },
  [`PUT /api/grant/${LONG_ADDRESS_GRANT_LINK}/password`]: new Answer(422, {}, {
    error: 'refused_login',
    message: 'The server did not accept this password.',
    tries: { left: 4, locked: false },
  }),
  [`GET /api/view/${VIEW_LINK}`]: {
    organisation: 'Acme Families',
    state: 'active',
    started: true,
    from: 'gmail',
    domains: [
      {
        domain: 'email',
        state: 'in_progress',
        stage: 'copying',
        itemsSynced: 4211,
        itemsFound: 5000,
        itemsFailed: 0,
        bytesTransferred: 91_000_000,
        itemsRetrying: 0,
        itemsNeedingDecision: 0,
        lastActiveAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      },
      {
        domain: 'calendar',
        state: 'completed',
        stage: 'kept_in_step',
        itemsSynced: 120,
        itemsFound: 120,
        itemsFailed: 0,
        bytesTransferred: 240_000,
        itemsRetrying: 0,
        itemsNeedingDecision: 0,
        lastSyncedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
        lastActiveAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      },
    ],
    expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    grant: { state: 'granted' },
  },
  [`GET /api/view/${VIEW_LINK}/report`]: { available: true },
  [`GET /api/view/${PERSON_VIEW_LINK}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    migrations: [
      {
        from: 'gmail',
        to: 'soverin',
        state: 'active',
        started: true,
        domains: [
          {
            domain: 'email',
            state: 'in_progress',
            stage: 'copying',
            itemsSynced: 4211,
            itemsFound: 5000,
            itemsFailed: 0,
            bytesTransferred: 91_000_000,
            itemsRetrying: 0,
            itemsNeedingDecision: 0,
            lastActiveAt: new Date(Date.now() - 5 * 60_000).toISOString(),
          },
        ],
        account: ACCOUNT_REF,
      },
      // Waiting for its first pass: the page says nothing has been copied.
      { from: 'google', to: 'nextcloud', state: 'active', started: false, domains: [], account: ACCOUNT_REF },
    ],
    accounts: [{ ref: ACCOUNT_REF, grant: { state: 'granted' } }],
  },
  [`GET /api/view/${PERSON_VIEW_LINK}/report`]: { available: true },
  /**
   * Where a sign-in through a link lands (workplan 0189 T15, F24): the
   * person's own page, with what the server says while the sign-in is recent
   * (`justConnected`) and what the provider recorded (`permission`), both
   * from what is kept with the grant (`person-progress.ts`).
   */
  [`GET /api/view/${LANDED_VIEW_LINK}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    migrations: [
      { from: 'gmail', to: 'soverin', state: 'active', started: false, domains: [], account: ACCOUNT_REF },
    ],
    accounts: [{ ref: ACCOUNT_REF, grant: { state: 'granted', permission: 'allows-changes' } }],
    justConnected: true,
  },
  [`GET /api/view/${LANDED_VIEW_LINK}/report`]: { available: true },
  /**
   * And where one lands with an account left on the link: back on the link,
   * whose first account the server says was connected just now.
   */
  [`GET /api/grant/${BACK_ON_THE_LINK}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    accounts: [
      {
        ref: 'a0000000000000000000000000000f91',
        account: LONG_ADDRESS,
        granted: true,
        justConnected: true,
        again: false,
        domains: ['email'],
        scope: MAIL_AND_CALENDAR_SCOPE,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.example' }, granted: true },
        ],
      },
      {
        ref: 'a0000000000000000000000000000f92',
        account: 'anna.files@example.com',
        granted: false,
        again: false,
        domains: ['file'],
        scope: `https://www.googleapis.com/auth/drive.readonly ${WHO_SIGNED_IN}`,
        readOnlyAtProvider: true,
        notReady: null,
        migrations: [
          {
            domains: ['file'],
            to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@example.org' },
            granted: false,
          },
        ],
      },
    ],
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  },
  [`GET /api/grant/${BACK_ON_THE_LINK}/report`]: { available: true },
  /**
   * The one link (workplan 0176 T4): the person's page says whether the link
   * still asks (`asks`), and the page shows the steps that ask only then. One
   * of two accounts is connected here, so each half has a way to the other.
   */
  [`GET /api/view/${ONE_LINK_ASKS}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    migrations: [
      {
        from: 'gmail',
        to: 'soverin',
        state: 'active',
        started: true,
        domains: [
          {
            domain: 'email',
            state: 'in_progress',
            stage: 'copying',
            itemsSynced: 4211,
            itemsFound: 5000,
            itemsFailed: 0,
            bytesTransferred: 91_000_000,
            itemsRetrying: 0,
            itemsNeedingDecision: 0,
            lastActiveAt: new Date(Date.now() - 5 * 60_000).toISOString(),
          },
        ],
        account: ACCOUNT_REF,
      },
    ],
    accounts: [{ ref: ACCOUNT_REF, grant: { state: 'granted' } }],
    asks: { until: new Date(Date.now() + 30 * 86_400_000).toISOString(), accounts: 1 },
  },
  [`GET /api/view/${ONE_LINK_ASKS}/report`]: { available: true },
  [`GET /api/grant/${ONE_LINK_ASKS}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    accounts: [
      {
        ref: 'a0000000000000000000000000000fa1',
        account: LONG_ADDRESS,
        granted: true,
        again: false,
        domains: ['email'],
        scope: MAIL_AND_CALENDAR_SCOPE,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.example' }, granted: true },
        ],
      },
      {
        ref: 'a0000000000000000000000000000fa2',
        account: 'anna.files@example.com',
        granted: false,
        again: false,
        domains: ['file'],
        scope: `https://www.googleapis.com/auth/drive.readonly ${WHO_SIGNED_IN}`,
        readOnlyAtProvider: true,
        notReady: null,
        migrations: [
          {
            domains: ['file'],
            to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna@example.org' },
            granted: false,
          },
        ],
      },
    ],
    // Until when it asks, and until when the page lives.
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    oneLink: { pageUntil: new Date(Date.now() + 90 * 86_400_000).toISOString() },
  },
  [`GET /api/grant/${ONE_LINK_ASKS}/report`]: { available: true },
  /** Nothing waits: the same kind of link is the person's page, and the door that asks is never asked. */
  [`GET /api/view/${ONE_LINK_SHOWS}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    migrations: [
      { from: 'gmail', to: 'soverin', state: 'active', started: false, domains: [], account: ACCOUNT_REF },
    ],
    accounts: [{ ref: ACCOUNT_REF, grant: { state: 'granted' } }],
    asks: { until: new Date(Date.now() + 30 * 86_400_000).toISOString(), accounts: 0 },
  },
  [`GET /api/view/${ONE_LINK_SHOWS}/report`]: { available: true },
  /**
   * A connection that stopped by itself (workplan 0176 T4, §8.4): the pass
   * failed because the sign-in ended, and the person's own link asks for
   * that account again. `again` says every account that waits was connected.
   */
  [`GET /api/view/${ONE_LINK_ENDED}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    expiresAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
    migrations: [
      {
        from: 'gmail',
        to: 'soverin',
        state: 'active',
        started: true,
        domains: [
          {
            domain: 'email',
            state: 'failed',
            stage: 'failed',
            itemsSynced: 4211,
            itemsFound: 5000,
            itemsFailed: 0,
            bytesTransferred: 91_000_000,
            itemsRetrying: 0,
            itemsNeedingDecision: 0,
            lastErrorCategory: 'auth_expired',
            failedSide: 'source',
          },
        ],
        account: ACCOUNT_REF,
      },
    ],
    accounts: [{ ref: ACCOUNT_REF, grant: { state: 'granted' } }],
    asks: { until: new Date(Date.now() + 60 * 86_400_000).toISOString(), accounts: 1, again: 1 },
  },
  [`GET /api/view/${ONE_LINK_ENDED}/report`]: { available: true },
  [`GET /api/grant/${ONE_LINK_ENDED}`]: {
    kind: 'person',
    organisation: 'Acme Families',
    checkedCompany: null,
    askedBy: 'owner-a@demo.openmigrate.test',
    organisationPhone: null,
    accounts: [
      {
        ref: 'a0000000000000000000000000000fc1',
        account: LONG_ADDRESS,
        granted: true,
        again: true,
        ended: true,
        domains: ['email'],
        scope: MAIL_AND_CALENDAR_SCOPE,
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.example' }, granted: true },
        ],
      },
    ],
    expiresAt: new Date(Date.now() + 60 * 86_400_000).toISOString(),
    oneLink: { pageUntil: new Date(Date.now() + 60 * 86_400_000).toISOString() },
  },
  [`GET /api/grant/${ONE_LINK_ENDED}/report`]: { available: true },
};

/** Per-test failures: `METHOD /path` -> status. Cleared between tests. */
/**
 * Forced refusals. A bare number is a status with a generic body; the object
 * form carries the BODY too, because one refusal in this product is keyed on
 * its code rather than its status — `api.ts` treats
 * `403 {error: 'not_a_member'}` as a dead session and signs the caller out,
 * and a generic 403 proves nothing about it.
 */
const failures = new Map<string, number | { status: number; body: unknown }>();
/** Every `/api` path the browser asked for, and the ones no fixture knew. */
const apiHits: string[] = [];
const apiMisses: string[] = [];
/** Every `/api` request the browser made, as `METHOD /path`, whatever answered it. */
const apiAsked: string[] = [];
/**
 * What each `/api` request carried: the sign-in cookie, and an Authorization
 * header (workplan 0158 T2: the first, by the browser's doing; never the second).
 */
const apiCredentials: Array<{
  readonly key: string;
  readonly cookie: boolean;
  readonly bearer: boolean;
  /** Whose page asked, as the page says it (0099, 2026-12-24). */
  readonly page: string | undefined;
}> = [];
/** Every body a fixture ANSWERED FROM (`FromBody`), as sent: what a screen posted. */
const apiBodies: Array<{ readonly key: string; readonly body: unknown }> = [];

/**
 * A fixture that answers from the request's JSON body, where one path is
 * asked twice for two things (0174 T6: an iCloud account and a Soverin one,
 * both saved for a person at `POST /api/connections`). An `Answer` it gives
 * is sent with that answer's own status: a door that refuses what was sent.
 */
class FromBody {
  readonly answer: (body: unknown) => unknown;
  constructor(answer: (body: unknown) => unknown) {
    this.answer = answer;
  }
}

/**
 * A fixture that answers with a page of its own, for the address it was asked
 * at: what a provider's window comes back to (0108 T8 (e)).
 */
class PageAt {
  readonly answer: (asked: URL) => { readonly html: string; readonly headers: Readonly<Record<string, string>> };
  constructor(answer: PageAt['answer']) {
    this.answer = answer;
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/**
 * nginx's job, in one function: static files from the build, `/api` at the
 * same origin, and an index.html fallback so client-side routes reload. The
 * build is `apps/web/dist` unless another is named (the Alpha's, below).
 */
function startServer(dist: string = DIST): Promise<{ server: Server; base: string }> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const key = `${req.method} ${url.pathname}`;

    if (url.pathname.startsWith('/api')) {
      apiHits.push(url.pathname);
      apiAsked.push(key);
      apiCredentials.push({
        key,
        cookie: (req.headers.cookie ?? '').split(';').some((c) => c.trim().startsWith(`${SESSION_COOKIE}=`)),
        bearer: /^Bearer\s/i.test(req.headers.authorization ?? ''),
        page: req.headers[SIGNED_IN_AS_HEADER] as string | undefined,
      });
      // As both of the API's doors do (`refusedAsSomebodyElses`, `apps/api/src/middleware/auth.ts`).
      const page = req.headers[SIGNED_IN_AS_HEADER];
      if (page !== undefined && page !== (FIXTURES['GET /api/me'] as { userId: string }).userId) {
        res.writeHead(409, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: SOMEBODY_ELSE_SIGNED_IN, message: 'Somebody else is signed in now.' }));
        return;
      }
      const forced = failures.get(key);
      if (forced) {
        const status = typeof forced === 'number' ? forced : forced.status;
        const body =
          typeof forced === 'number'
            ? { error: 'Internal server error', message: 'the database is unreachable' }
            : forced.body;
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
        return;
      }
      const body = FIXTURES[key];
      if (body instanceof FromBody) {
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const sent: unknown = chunks.length === 0 ? null : JSON.parse(Buffer.concat(chunks).toString('utf8'));
          apiBodies.push({ key, body: sent });
          const answered = body.answer(sent);
          if (answered instanceof Answer) {
            res.writeHead(answered.status, { 'content-type': 'application/json', ...answered.headers });
            res.end(JSON.stringify(answered.body));
            return;
          }
          res.writeHead(201, { 'content-type': 'application/json' });
          res.end(JSON.stringify(answered));
        });
        return;
      }
      if (body instanceof PageAt) {
        const { html, headers } = body.answer(url);
        res.writeHead(200, { 'content-type': MIME['.html'], ...headers });
        res.end(html);
        return;
      }
      if (body instanceof Answer) {
        res.writeHead(body.status, {
          ...(body.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...body.headers,
        });
        res.end(body.body === undefined ? undefined : JSON.stringify(body.body));
        return;
      }
      if (body === undefined) {
        apiMisses.push(key);
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found', message: `no fixture for ${key}` }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
      return;
    }

    // Static, with traversal refused the boring way.
    const rel = normalize(url.pathname).replace(/^(\.\.[/\\])+/, '');
    let file = join(dist, rel);
    if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) {
      file = join(dist, 'index.html');
    }
    res.writeHead(200, {
      ...nginxHeaders(`/${file.slice(dist.length + 1)}`),
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    });
    createReadStream(file).pipe(res);
  });

  return new Promise((ok) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      ok({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

let browser: Browser;
let server: Server;
let BASE: string;

interface Loaded {
  readonly page: Page;
  readonly errors: string[];
  readonly badResponses: string[];
  readonly origins: Set<string>;
  text(): Promise<string>;
  /** Resolves once the page has had nothing in flight for 500 ms, counted from the call. */
  settled(): Promise<void>;
}

/**
 * A PHONE (workplan 0145 T8 (a)): its width and height, and a browser that
 * says it is one, with touch.
 */
const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

/** Every fold on the page, opened: a closed one is not laid out, so what it holds is not measured. */
async function openEveryFold(page: Page): Promise<void> {
  await page.evaluate(() =>
    document.querySelectorAll('details').forEach((d) => {
      d.open = true;
    }),
  );
}

/**
 * The page fits the phone it is on (workplan 0145 T8 (a)). A phone shows a page
 * wider than itself by zooming out: its layout grows to the page's width, so
 * the window's width follows the page and nothing scrolls. So both are held to
 * the phone's 390 pixels, not the page to the window (which is all
 * `site.ui.test.ts` needs, without `isMobile`). Every fold is opened first: the
 * grant page's *Technical details* holds its widest words, the scope's
 * unbroken addresses, and a closed fold is not laid out, so it would never
 * count.
 *
 * AND NOTHING STICKS OUT OF ITS CARD (2026-12-23). The page's margin hides
 * that from the width above: on the second screen of *Start a migration* two
 * cards had their tick box over their own edge, in Dutch, with every measure
 * here passing.
 */
async function expectItFitsAPhone(page: Page, what: string, phoneWidth = PHONE.viewport!.width): Promise<void> {
  await openEveryFold(page);
  const width = await page.evaluate(() => ({
    window: window.innerWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(width.window, `${what} is wider than a phone, which zoomed out to fit it`).toBe(phoneWidth);
  expect(width.page, `${what} scrolls sideways at ${phoneWidth}px`).toBeLessThanOrEqual(phoneWidth + 1);
  expect(await whatSticksOutOfItsCard(page), `${what} at ${phoneWidth}px: past the edge of the card it is in`).toEqual([]);
  expect(await boxesAPhoneFights(page), `${what} at ${phoneWidth}px: a box a phone fights`).toEqual([]);
}

/**
 * Each box a phone fights (workplan 0189 T11, finding F7). A phone's browser
 * zooms in when a box with letters under 16 pixels takes focus, and it stays
 * zoomed in. A box marked `new-password` invites a phone to make up a password,
 * where every password typed into this app exists somewhere already. A tick box
 * and a radio button are pressed and not typed in, so they are no box here.
 * `expectItFitsAPhone` asks this of every screen it measures, with every fold
 * open.
 */
async function boxesAPhoneFights(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const PRESSED = new Set(['checkbox', 'radio', 'range', 'file', 'hidden', 'button', 'submit', 'reset', 'image', 'color']);
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')) {
      if (el instanceof HTMLInputElement && PRESSED.has(el.type)) continue;
      const name = (el.labels?.[0]?.textContent ?? el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? el.id).trim().slice(0, 60);
      if (el.getAttribute('autocomplete') === 'new-password') found.push(`"${name}" is marked as a new password`);
      if (el.getClientRects().length === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      const letters = parseFloat(getComputedStyle(el).fontSize);
      if (letters < 16) found.push(`"${name}": letters of ${letters}px, and a phone zooms in under 16`);
    }
    return found;
  });
}

/**
 * Each control and each line of text that reaches over the side of the card it
 * is in, its border included: a card is any box with a border on both sides
 * that neither scrolls nor cuts off what is in it. What is placed over the
 * page (a menu) is no part of a card.
 */
async function whatSticksOutOfItsCard(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const shown = (el: Element): boolean => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const isCard = (el: Element): boolean => {
      const c = getComputedStyle(el);
      return parseFloat(c.borderLeftWidth) > 0 && parseFloat(c.borderRightWidth) > 0 && c.overflowX === 'visible' && c.display !== 'inline';
    };
    /** The nearest card around it, or null: none, or something on the way scrolls, cuts off or is placed by itself. */
    const cardOf = (el: Element): Element | null => {
      for (let at: Element | null = el; at; at = at.parentElement) {
        const c = getComputedStyle(at);
        if (c.position === 'absolute' || c.position === 'fixed') return null;
        if (at !== el && isCard(at)) return at;
        if (at !== el && c.overflowX !== 'visible') return null;
      }
      return null;
    };
    const look = (what: string, el: Element, rects: DOMRectList): void => {
      const card = cardOf(el);
      if (!card) return;
      const box = card.getBoundingClientRect();
      const border = getComputedStyle(card);
      const left = box.left + parseFloat(border.borderLeftWidth);
      const right = box.right - parseFloat(border.borderRightWidth);
      for (const r of rects) {
        const past = Math.max(r.right - right, left - r.left);
        if (r.width > 0 && past > 1) found.push(`${what}: ${Math.round(past)}px`);
      }
    };
    for (const el of document.querySelectorAll('input, select, textarea, button, a, img, svg')) {
      if (shown(el)) look(`${el.tagName.toLowerCase()} of "${(el.closest('label, li, p, div')?.textContent ?? '').trim().slice(0, 60)}"`, el, el.getClientRects());
    }
    const lines = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = lines.nextNode(); n; n = lines.nextNode()) {
      if (!n.textContent?.trim() || !n.parentElement || !shown(n.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      look(`"${n.textContent.trim().slice(0, 60)}"`, n.parentElement, range.getClientRects());
    }
    return found;
  });
}

/**
 * THE NARROW PHONE (workplan 0176 §16): 320 pixels is what 200% zoom lays out
 * on a window of 640, and the width criterion 1.4.10 names.
 */
const NARROW: BrowserContextOptions = { viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true };

/**
 * What a page is opened in: a browser, where every page is a visitor of its
 * own, or one context, where two pages are two tabs of one browser, with one
 * cookie and one storage. A context was made with its width and language, and
 * takes none from the page.
 */
type OpenedIn = Browser | BrowserContext;

/**
 * A new page that reports every policy violation it meets: as a console error
 * the page's own listeners see, and into `violations`. Before any script of
 * the app runs, so a violation while the bundle loads is caught too.
 */
async function newPage(
  locale: 'en-GB' | 'nl-NL' = 'en-GB',
  options: Pick<BrowserContextOptions, 'timezoneId' | 'viewport' | 'isMobile' | 'hasTouch' | 'userAgent' | 'deviceScaleFactor'> = {},
  on: OpenedIn = browser,
): Promise<Page> {
  const page = await ('newContext' in on ? on.newPage({ ...options, locale }) : on.newPage());
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().startsWith('csp: ')) violations.push(`${page.url()} ${m.text()}`);
  });
  await page.addInitScript(() => {
    document.addEventListener(
      'securitypolicyviolation',
      (e) => console.error(`csp: ${e.effectiveDirective} ${e.blockedURI || '(inline)'} at ${e.sourceFile}:${e.lineNumber}`),
      true,
    );
  });
  return page;
}

/**
 * Load a route, signed in as an operator unless `signedIn: false`, on a phone
 * when `phone` (PHONE), from another build's server when `base` names one, as
 * the `device` and in the browser or the context `on` names (this suite's
 * Chromium unless it does), recording what a user cannot see.
 */
async function open(
  path: string,
  opts: {
    locale?: 'en' | 'nl';
    signedIn?: boolean;
    clock?: Date;
    phone?: boolean;
    narrow?: boolean;
    base?: string;
    device?: (typeof devices)[string];
    on?: OpenedIn;
  } = {},
): Promise<Loaded> {
  const base = opts.base ?? BASE;
  const page = await newPage(
    opts.locale === 'nl' ? 'nl-NL' : 'en-GB',
    {
      // A page held to a moment reads it in the servers' zone, as the pictures
      // taken at that moment did (`scripts/shoot-the-app-screen.mjs`).
      ...(opts.clock ? { timezoneId: 'UTC' } : {}),
      ...(opts.phone ? PHONE : {}),
      ...(opts.narrow ? NARROW : {}),
      ...opts.device,
    },
    opts.on,
  );
  if (opts.clock) await page.clock.setFixedTime(opts.clock);
  const errors: string[] = [];
  const badResponses: string[] = [];
  const origins = new Set<string>();

  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  // THE SIGN-IN'S LANDING PAGE IS LET SETTLE before the goto below leaves it.
  // Leaving a page aborts whatever it still had in flight, and the landing page
  // starts its requests a moment after its address changes, which is all
  // waitForURL waits for: the goto then aborted them, in this test's own
  // navigation, in a third to a half of the runs once 0139 T3's gate moved the
  // timing. So the landing page gets what goto gives the page it loads, 500 ms
  // with nothing in flight (settled(), below), and an abort of what it asked
  // for is still let through, should one start in the last moment. An answer
  // of 400 or more, or any other failure, from the landing page still counts.
  const landing = new Set<Request>();
  let signingIn = opts.signedIn !== false;
  let inFlight = 0;
  let lastChange = Date.now();
  page.on('request', (r) => {
    if (signingIn) landing.add(r);
    inFlight += 1;
    lastChange = Date.now();
  });
  page.on('requestfinished', () => {
    inFlight -= 1;
    lastChange = Date.now();
  });
  page.on('requestfailed', (r) => {
    inFlight -= 1;
    lastChange = Date.now();
    const failure = r.failure()?.errorText;
    if (landing.has(r) && failure === 'net::ERR_ABORTED') return;
    badResponses.push(`${r.url()} (${failure})`);
  });
  const settled = async (): Promise<void> => {
    const from = Date.now();
    while ((inFlight > 0 || Date.now() - Math.max(from, lastChange) < 500) && Date.now() < from + 15_000) {
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  page.on('response', (r) => {
    if (r.status() >= 400) badResponses.push(`${r.url()} -> ${r.status()}`);
  });
  page.on('request', (r) => origins.add(new URL(r.url()).origin));

  await page.addInitScript(
    (locale) => window.localStorage.setItem('openmig.locale', locale as string),
    opts.locale ?? 'en',
  );

  if (opts.signedIn !== false) {
    // Through the product's own front door, rather than by writing its auth
    // store's persisted shape into localStorage. A test that seeds internals
    // keeps passing after sign-in breaks, and the sign-in screen is the first
    // thing every operator meets.
    await page.goto(`${base}/login`, { waitUntil: 'networkidle', timeout: 30_000 });
    await page.fill('#token', TOKEN);
    await page.click('form button[type=submit]');
    await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 15_000 });
    await settled();
  }

  signingIn = false;
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });
  return { page, errors, badResponses, origins, text: async () => (await page.textContent('body')) ?? '', settled };
}

/**
 * What the app moves focus to from here on, in order, as `<address> <tag>:
 * <words>`: everything that takes focus and that no press gives it, which is
 * what `tabindex="-1"` says of it (a new screen's heading, 0145 T3 (b); the
 * heading of a card a link names, 0144 T8).
 */
async function whatIsGivenFocus(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const given: string[] = [];
    Object.assign(window, { givenFocus: given });
    document.addEventListener('focusin', ({ target }) => {
      const el = target as HTMLElement;
      if (el.getAttribute('tabindex') !== '-1') return;
      given.push(`${location.pathname}${location.hash} ${el.tagName.toLowerCase()}: ${el.textContent ?? ''}`);
    });
  });
  return () => page.evaluate(() => (window as unknown as { givenFocus: string[] }).givenFocus);
}

function expectClean(l: Loaded, what: string): void {
  expect(l.errors, `${what} raised errors in the browser`).toEqual([]);
  expect(l.badResponses, `${what} had failed requests`).toEqual([]);
}

beforeAll(async () => {
  // The bundle as it SHIPS. VITE_API_URL is deleted rather than merely unset:
  // an exported value in the developer's shell is the exact accident that put
  // an absolute origin into a production build (2026-08-11), and it must not
  // be able to make this suite pass.
  const env = { ...process.env };
  delete env.VITE_API_URL;
  execFileSync('pnpm', ['--filter', '@openmig/web', 'build'], { cwd: REPO, env, stdio: 'pipe' });
  expect(existsSync(join(DIST, 'index.html')), 'the web build produced no index.html').toBe(true);

  ({ server, base: BASE } = await startServer());
  browser = await chromium.launch({
    ...(existsSync(EXPLICIT_CHROMIUM) ? { executablePath: EXPLICIT_CHROMIUM } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
}, 300_000);

afterAll(async () => {
  await browser?.close();
  server?.close();
});

describe('the managed UI boots and is styled', () => {
  it('renders the sign-in screen instead of a blank page', async () => {
    const l = await open('/login', { signedIn: false });
    expect(await l.page.locator('#root > *').count(), 'the bundle served but never mounted').toBeGreaterThan(0);
    expect(await l.text()).toContain('Sign in to Ownpace'); // i18n key login.title
    expectClean(l, '/login');
    await l.page.close();
  });

  it('SHIPS A COMPILED STYLESHEET — the defect that reached production', async () => {
    const l = await open('/login', { signedIn: false });

    // An uncompiled index.css still loads and still parses — what it does not
    // have is SIZE. The broken build shipped 3.08 KB of `:root` variables
    // against 35.63 KB of real utilities, so the served bytes separate "a
    // stylesheet arrived" from "the stylesheet was built".
    //
    // Counting `cssRules` was the first attempt and it was wrong: Tailwind v4
    // emits its utilities inside `@layer`, which is ONE top-level rule, so a
    // perfectly good stylesheet counted 55. A metric that fails on working
    // code teaches people to delete the test.
    const cssBytes = await l.page.evaluate(async () => {
      const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')];
      const sizes = await Promise.all(
        links.map(async (link) => (await (await fetch(link.href)).text()).length),
      );
      return sizes.reduce((a, b) => a + b, 0);
    });
    expect(cssBytes, 'the served stylesheet is tiny — Tailwind did not compile').toBeGreaterThan(20_000);

    // And the rules reach the page: a utility-classed button must not be
    // rendering with the browser's default chrome.
    const bg = await l.page.evaluate(() => {
      const el = document.querySelector('form button[type=submit]') ?? document.querySelector('button');
      return el ? getComputedStyle(el).backgroundColor : '';
    });
    expect(bg, 'the submit button has no background — styles are not applied').not.toMatch(
      /rgba\(0, 0, 0, 0\)|transparent|^$/,
    );
    await l.page.close();
  });
});

describe('the managed UI talks to its own origin', () => {
  it('SENDS API REQUESTS SAME-ORIGIN — the defect that broke the live deployment', async () => {
    const l = await open('/mappings');
    await l.page.waitForSelector('[data-migration]', { timeout: 10_000 });

    // Every request, including the API ones, went to the origin that served
    // the page. A bundle with a baked absolute URL fails here by never
    // reaching the fixture server at all.
    expect([...l.origins], 'the app called an origin other than the one serving it').toEqual([BASE]);
    expect(apiHits.some((p) => p.startsWith('/api/')), 'the app made no API call at all').toBe(true);
    expectClean(l, '/mappings');
    await l.page.close();
  });

  /**
   * THE SIGN-IN IN A COOKIE NO SCRIPT CAN READ (workplan 0158 T2; an outside,
   * read-only check of 2026-12-22). Through the front door, in Chromium, over
   * the built bundle: the token is handed to the API once, the browser keeps
   * the cookie the answer sets and sends it with every request after, the
   * screen's data comes back on it, and no script can reach the token.
   */
  it('SIGNS IN WITH A COOKIE NO SCRIPT CAN READ (0158 T2)', async () => {
    const api = readFileSync(join(REPO, 'apps/api/src/session-cookie.ts'), 'utf8');
    expect(/export const SESSION_COOKIE = '([^']+)'/.exec(api)?.[1], 'the API names its cookie otherwise').toBe(SESSION_COOKIE);

    const before = apiCredentials.length;
    const l = await open('/mappings');
    await l.page.waitForSelector('[data-migration]', { timeout: 10_000 });

    const asked = apiCredentials.slice(before);
    const handed = asked.findIndex((r) => r.key === 'POST /api/session');
    expect(handed, 'the sign-in never handed its token to POST /api/session').toBeGreaterThanOrEqual(0);
    // The paste box asks who is signed in once the hand-over has answered;
    // from that question on, every request carries the cookie.
    const me = asked.findIndex((r, i) => i > handed && r.key === 'GET /api/me');
    expect(me, 'nothing asked who is signed in after the hand-over').toBeGreaterThan(handed);
    expect(
      asked.slice(me).filter((r) => !r.cookie).map((r) => r.key),
      'asked without the sign-in cookie',
    ).toEqual([]);
    expect(asked.filter((r) => r.bearer).map((r) => r.key), 'a script sent the token in a header').toEqual([]);
    // And whose page asks, which the cookie cannot say: it is every tab's (0099).
    const { userId } = FIXTURES['GET /api/me'] as { userId: string };
    const migrations = asked.filter((r) => r.key === 'GET /api/migrations');
    expect(migrations.length, 'the migrations were not asked for').toBeGreaterThan(0);
    expect(migrations.map((r) => r.page)).toEqual(migrations.map(() => userId));

    const reachable = await l.page.evaluate((token) => {
      const values = (s: Storage) => Array.from({ length: s.length }, (_, i) => s.getItem(s.key(i) ?? '') ?? '');
      return {
        cookie: document.cookie,
        stored: [...values(localStorage), ...values(sessionStorage)].filter((v) => v.includes(token)).length,
        keys: Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)),
      };
    }, TOKEN);
    expect(reachable.cookie, 'a script can read the sign-in cookie').not.toContain(SESSION_COOKIE);
    expect(reachable.stored, 'the token is in the browser’s storage').toBe(0);
    expect(reachable.keys).not.toContain('auth_token');
    expectClean(l, '/mappings');
    await l.page.close();
  });

  /**
   * A RELOAD KNOWS WHO IS SIGNED IN, AND THE BROWSER'S STORAGE DOES NOT
   * (workplan 0189 T18, F31; the owner, 2026-12-29: keep less). The storage kept
   * the person, with name, address and role, until they signed out. On a phone,
   * in Dutch, over the built bundle and a real browser's storage.
   */
  describe('A RELOAD KNOWS WHO IS SIGNED IN, AND THE BROWSER’S STORAGE DOES NOT (0189 T18)', () => {
    const ME = FIXTURES['GET /api/me'] as { userId: string; email: string; tenantId: string; role: string };
    const MARK = /^[0-9a-f]{32}$/;

    /** Everything the browser keeps for this site: by key, of both storages. */
    const storageOf = (page: Page): Promise<Record<string, string>> =>
      page.evaluate(() => ({ ...window.localStorage, ...window.sessionStorage }));
    /** The storage names nobody: no name, address, role or id, and the store keeps the mark alone. */
    async function expectItNamesNobody(page: Page, when: string): Promise<void> {
      const kept = await storageOf(page);
      const all = JSON.stringify(kept);
      for (const [what, value] of [
        ['the address', ME.email],
        ['the name', ME.email.split('@')[0]!],
        ['the id', ME.userId],
        ['the organisation', ME.tenantId],
        ['the role', `"${ME.role}"`],
      ] as const) {
        expect(all.replaceAll('\\"', '"'), `${when}: the browser keeps ${what}`).not.toContain(value);
      }
      expect(all, `${when}: the browser keeps an address`).not.toContain('@');
      const { state } = JSON.parse(kept['auth-storage'] ?? '{}') as { state: Record<string, unknown> };
      expect(Object.keys(state), `${when}: what the store keeps`).toEqual(['signIn']);
      expect(state.signIn, when).toMatch(MARK);
    }
    /** Who the app says is signed in, in its menu, opened with the keyboard. */
    async function expectTheMenuNamesThem(page: Page): Promise<void> {
      const menu = page.getByRole('button', { name: 'Menu', exact: true });
      await menu.focus();
      await page.keyboard.press('Enter');
      await page.getByText(ME.email).filter({ visible: true }).first().waitFor({ timeout: 10_000 });
      await page.keyboard.press('Escape');
    }
    const onAPhone = () => browser.newContext({ ...PHONE, locale: 'nl-NL' });

    it('after a sign-in and after a reload, which shows nothing of anybody until the server said who', async () => {
      const l = await open('/mappings', { locale: 'nl', on: await onAPhone() });
      const { page } = l;
      await page.waitForSelector('[data-migration]', { timeout: 10_000 });
      await expectItNamesNobody(page, 'signed in');

      // The answer held back: what stands there meanwhile is neither the page nor the sign-in page.
      let tell = (): void => {};
      const told = new Promise<void>((resolve) => {
        tell = resolve;
      });
      await page.route('**/api/me', async (route) => {
        await told;
        await route.continue();
      });
      const asks = page.waitForRequest('**/api/me', { timeout: 10_000 });
      await page.reload({ waitUntil: 'commit' });
      await asks;
      await page.getByRole('status').filter({ hasText: 'Uw account wordt gecontroleerd…' }).waitFor({ timeout: 10_000 }); // acceptance.checking
      expect(new URL(page.url()).pathname).toBe('/mappings');
      expect(await page.locator('[data-migration], #token, nav').count(), 'a page before the server said whose').toBe(0);
      expect(await page.innerText('body')).not.toContain(ME.email);
      await expectItFitsAPhone(page, 'the page while it is asked who is signed in');

      tell();
      await page.waitForSelector('[data-migration]', { timeout: 10_000 });
      await expectTheMenuNamesThem(page);
      await expectItNamesNobody(page, 'after a reload');
      await l.settled();
      expectClean(l, 'a reload of /mappings');
      await page.context().close();
    });

    it('nor what an older version kept, once this one has loaded, and nobody is signed out by that', async () => {
      const l = await open('/mappings', { locale: 'nl', on: await onAPhone() });
      const { page } = l;
      await page.waitForSelector('[data-migration]', { timeout: 10_000 });
      // As the version before this one wrote it.
      await page.evaluate(({ userId, email, tenantId, role }) => {
        const user = { id: userId, email, name: email.split('@')[0], role };
        localStorage.setItem(
          'auth-storage',
          JSON.stringify({ state: { isAuthenticated: true, user, tenantId, operator: false, tenantCount: 1 }, version: 1 }),
        );
      }, ME);
      await page.reload();
      await page.waitForSelector('[data-migration]', { timeout: 10_000 });
      await expectItNamesNobody(page, 'after the update');
      await expectTheMenuNamesThem(page);
      await l.settled();
      expectClean(l, 'the first load of this version');
      await page.context().close();
    });

    it('and a sign-in that ended meanwhile goes to the sign-in page, which says so and names nobody', async () => {
      const l = await open('/mappings?status=active', { locale: 'nl', on: await onAPhone() });
      const { page } = l;
      await l.settled();
      failures.set('GET /api/me', { status: 401, body: { error: 'not_signed_in', message: 'You are not signed in.' } });
      try {
        await page.reload();
        await page.waitForURL((u) => u.pathname === '/login', { timeout: 10_000 });
        await page.waitForSelector('#token', { state: 'attached' });
        // login.ended, in part
        expect(await page.innerText('body')).toContain('meld u opnieuw aan');
        const kept = JSON.stringify(await storageOf(page));
        for (const value of [ME.email, ME.userId, ME.tenantId]) expect(kept).not.toContain(value);
      } finally {
        failures.delete('GET /api/me');
      }
      // Signed in again, they are back on the page.
      await page.fill('#token', TOKEN);
      await page.click('form button[type=submit]');
      await page.waitForURL((u) => u.pathname + u.search === '/mappings?status=active', { timeout: 15_000 });
      await page.context().close();
    });
  });

  it('asks only for endpoints the API actually serves', async () => {
    // apiMisses is filled by the fixture server whenever the UI asks for a
    // path no fixture knows. Every entry is either a route this suite has not
    // modelled or one the API does not serve — both worth seeing, neither
    // worth guessing about.
    expect(apiMisses, 'the UI called endpoints with no fixture').toEqual([]);
  });
});

/**
 * A GUIDE WITHOUT A SESSION (workplan 0152; the owner, 2026-10-04: *"Guide
 * links on the Leaving pages: yes, make public"*). The site's Leaving pages
 * link `/docs/google#gmail` and its like, for people who have no account.
 *
 * The one read the guide could make is forced to answer 401 here, as the API
 * would to a request whose session is gone: through the app's client, a 401
 * signs the browser out and sends it to `/login`. So staying on the guide is
 * the whole property, in the shipped bundle, and not a mock's opinion of it.
 */
describe('a guide opens without a session (0152)', () => {
  it('stays on /docs/google#gmail, in the front door’s look, and asks the API only for the build stamp', async () => {
    failures.set('GET /api/provider-clients', { status: 401, body: { error: 'Unauthorized' } });
    const before = apiHits.length;
    try {
      const l = await open('/docs/google#gmail', { signedIn: false });

      const at = new URL(l.page.url());
      expect(at.pathname + at.hash, 'a visitor without a session was sent away from the guide').toBe(
        '/docs/google#gmail',
      );
      expect(await l.page.locator('article [id="gmail"]').count(), 'the section the link names').toBe(1);
      const text = await l.text();
      expect(text).toContain('Google — Drive, Gmail, Calendar, Contacts and Tasks');
      expect(text).toContain('Setup guides'); // nav.docs, the frame's heading
      // The way back to the site, in the site's teal (0152 T9): drawn, so the
      // palette compiled.
      const back = l.page.getByRole('link', { name: 'ownpace.eu' });
      expect(await back.getAttribute('href')).toBe('https://www.ownpace.eu/');
      expect(await back.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(14, 79, 74)');
      expect(
        apiHits.slice(before).filter((path) => path !== '/api/version'),
        'the guide asked the API for a visitor without a session',
      ).toEqual([]);
      expectClean(l, '/docs/google#gmail without a session');
      await l.page.close();
    } finally {
      failures.delete('GET /api/provider-clients');
    }
  });
});

/** What `GET /api/me` lists for somebody who is invited (`routes/me.ts`). */
const INVITATION = {
  tenantId: 'a0000000-0000-4000-8000-0000000000a9',
  name: 'Kwekerij Van der Heijden',
  role: 'admin',
  invitedAt: new Date(Date.now() - 3_600_000).toISOString(),
};

/**
 * AN INVITATION, AND A SIGN-IN THAT HAS ENDED (workplan 0093, 2026-12-23). The
 * page asked who is signed in the way the sign-in's own pages ask it, and those
 * show a refusal where they are. So it stayed, with that sentence over *Er wacht
 * niets op u*. It goes to the sign-in page now, as every other page does.
 */
describe('an invitation, on a phone, in Dutch (0093)', () => {
  it('is shown to whoever is invited, and opened after their sign-in has ended it goes to the sign-in page', async () => {
    const ME = FIXTURES['GET /api/me'] as object;
    FIXTURES['GET /api/me'] = { ...ME, invitations: [INVITATION] };
    try {
      const l = await open('/invitations', { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByText(INVITATION.name).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'an invitation');
      expectClean(l, 'an invitation');

      // As the API refuses a request with no sign-in (`NO_BEARER`, `middleware/auth.ts`).
      failures.set('GET /api/me', {
        status: 401,
        body: { error: 'not_signed_in', message: 'You are not signed in.', messageNl: 'U bent niet aangemeld.' },
      });
      await page.reload();
      await expect
        .poll(() => new URL(page.url()).pathname, { timeout: 10_000, message: 'it stayed, though nobody is signed in' })
        .toBe('/login');
      await page.getByRole('status').getByText('Uw aanmelding is verlopen: meld u opnieuw aan.').waitFor({ timeout: 10_000 }); // login.ended, in part
      await page.close();
    } finally {
      failures.delete('GET /api/me');
      FIXTURES['GET /api/me'] = ME;
    }
  });
});

/**
 * AN INVITATION SAYS WHO INVITED (workplan 0189 T18, small finding i). The
 * page named the organisation and the role, and the mail alone said who
 * invited. It says it now, under the organisation's name: the name the member
 * gave, and the address the sign-in service checked. An address has no space
 * to break at, so at 320 pixels the line has to break by itself.
 */
describe('an invitation says who invited, on a phone, in Dutch (0189 T18)', () => {
  for (const narrow of [false, true]) {
    const width = narrow ? 320 : 390;

    it(`with a name and a long address, at ${width} pixels`, async () => {
      const ME = FIXTURES['GET /api/me'] as object;
      FIXTURES['GET /api/me'] = {
        ...ME,
        invitations: [{ ...INVITATION, invitedBy: { name: 'Rob van der Heijden', email: LONG_ADDRESS } }],
      };
      try {
        const l = await open('/invitations', { locale: 'nl', phone: !narrow, narrow });
        const { page } = l;
        const card = page.getByRole('listitem').filter({ hasText: INVITATION.name });
        await card.getByText(`Uitgenodigd door Rob van der Heijden (${LONG_ADDRESS})`, { exact: true }).waitFor({ timeout: 10_000 });
        // Under the organisation's name, above the role.
        const lines = await card.locator('p').allTextContents();
        expect(lines.slice(0, 2)).toEqual([INVITATION.name, `Uitgenodigd door Rob van der Heijden (${LONG_ADDRESS})`]);
        expect(lines[2]).toMatch(/^als beheerder/);
        await expectItFitsAPhone(page, `an invitation that says who invited at ${width}`, width);
        expectClean(l, `an invitation that says who invited at ${width}`);
        await page.close();
      } finally {
        FIXTURES['GET /api/me'] = ME;
      }
    });
  }

  it('names nobody where the server names nobody, and leaves no empty line', async () => {
    const ME = FIXTURES['GET /api/me'] as object;
    FIXTURES['GET /api/me'] = { ...ME, invitations: [INVITATION] };
    try {
      const l = await open('/invitations', { locale: 'nl', phone: true });
      const card = l.page.getByRole('listitem').filter({ hasText: INVITATION.name });
      await card.getByText(INVITATION.name, { exact: true }).waitFor({ timeout: 10_000 });
      const lines = await card.locator('p').allTextContents();
      expect(lines[0]).toBe(INVITATION.name);
      expect(lines[1]).toMatch(/^als beheerder/);
      expect(await l.page.getByText(/Uitgenodigd door/).count()).toBe(0);
      expectClean(l, 'an invitation that names nobody');
      await l.page.close();
    } finally {
      FIXTURES['GET /api/me'] = ME;
    }
  });
});

/**
 * A PAGE ASKED FOR WHILE NOBODY WAS SIGNED IN (workplan 0189, F32; 2026-12-27).
 * A mail's link opened on a phone that was never signed in went to the sign-in
 * page without a word, and after the sign-in to the list of migrations: the
 * one next step the mail names broke as it was taken. The sign-in page says
 * why they are there, and the sign-in ends on the page the link named.
 */
describe('a link opened where nobody is signed in, on a phone, in Dutch (0189)', () => {
  const ASKED = 'Meld u aan om de pagina te openen waar u om vroeg.'; // login.asked

  it('goes to the sign-in page, which says why, and after the sign-in to the page the link named', async () => {
    // The Accounts page of somebody who has saved none yet.
    const accountsBefore = FIXTURES['GET /api/connections'];
    FIXTURES['GET /api/connections'] = { connections: [] };
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true, signedIn: false });
      const { page } = l;
      await expect
        .poll(() => new URL(page.url()).pathname, { timeout: 10_000, message: 'a page of the app opened with nobody signed in' })
        .toBe('/login');
      await page.getByRole('status').getByText(ASKED, { exact: true }).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'the sign-in page, after a link');

      await page.fill('#token', TOKEN);
      await page.click('form button[type=submit]');
      await expect
        .poll(() => new URL(page.url()).pathname, { timeout: 15_000, message: 'the sign-in did not end on the page that was asked for' })
        .toBe('/connections');
      await page.getByRole('heading', { level: 1, name: 'Accounts' }).waitFor({ timeout: 10_000 });
      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expectClean(l, 'a link opened where nobody is signed in');
      await page.close();
    } finally {
      if (accountsBefore === undefined) delete FIXTURES['GET /api/connections'];
      else FIXTURES['GET /api/connections'] = accountsBefore;
    }
  });

  it('says nothing to whoever opens the app itself, who lands where a sign-in lands', async () => {
    const l = await open('/', { locale: 'nl', phone: true, signedIn: false });
    const { page } = l;
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 10_000 }).toBe('/login');
    await page.locator('#token').waitFor({ timeout: 10_000 });
    expect(await page.getByText(ASKED).count(), 'nobody asked for a page').toBe(0);

    await page.fill('#token', TOKEN);
    await page.click('form button[type=submit]');
    await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).toBe('/mappings');
    await l.settled();
    expectClean(l, 'the app opened where nobody is signed in');
    await page.close();
  });
});

/**
 * SOMEBODY WHO BELONGS TO NO ORGANISATION, OR NO LONGER DOES (2026-12-24), on
 * a phone, in Dutch. The API's answer to a member who was removed took them to
 * the sign-in page without a word; and somebody who is invited, and in no
 * organisation yet, was led to the invitation from some pages and not from
 * others. The page that is asked for here is loaded afresh each time, as an
 * address somebody typed or kept is.
 */
describe('somebody in no organisation, on a phone, in Dutch', () => {
  const ME = FIXTURES['GET /api/me'] as object;

  it('is told on the sign-in page that they were signed out, why, and what to do', async () => {
    const l = await open('/docs', { locale: 'nl', phone: true });
    const { page } = l;
    failures.set('GET /api/migrations', {
      status: 403,
      body: { error: 'not_a_member', message: 'No active membership for this tenant' },
    });
    try {
      await page.goto(`${BASE}/mappings`, { waitUntil: 'commit', timeout: 30_000 });
      await page.waitForURL('**/login', { timeout: 15_000 });
      await page
        .getByRole('status')
        .getByText(
          'U bent afgemeld, want dit account hoort hier niet (meer) bij een organisatie. Meld u aan met een ander account, ' +
            'of vraag wie uw organisatie beheert om u opnieuw uit te nodigen.',
          { exact: true },
        )
        .waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'the sign-in page, for somebody whose membership ended');
      await page.close();
    } finally {
      failures.delete('GET /api/migrations');
    }
  });

  it('is led to the invitation that waits for them from each page they can open first', async () => {
    const l = await open('/docs', { locale: 'nl', phone: true });
    const { page } = l;
    // Out of the organisation they signed in to, and invited to one: the page of the invitation reads that.
    FIXTURES['GET /api/me'] = { ...ME, tenantId: undefined, role: undefined, tenants: [], invitations: [INVITATION] };
    try {
      await page.goto(`${BASE}/invitations`, { waitUntil: 'networkidle', timeout: 30_000 });
      await page.getByText(INVITATION.name).waitFor({ timeout: 10_000 });
      for (const path of ['/tenants', '/billing', '/setup', '/docs/google']) {
        await page.goto(`${BASE}${path}`, { waitUntil: 'commit', timeout: 30_000 });
        await expect
          .poll(() => new URL(page.url()).pathname, { timeout: 15_000, message: `${path} did not lead to the invitation` })
          .toBe('/invitations');
        await page.getByRole('heading', { name: 'U bent uitgenodigd' }).waitFor({ timeout: 10_000 }); // invite.title
        await page.getByText(INVITATION.name).waitFor({ timeout: 10_000 });
      }
      await page.close();
    } finally {
      FIXTURES['GET /api/me'] = ME;
    }
  });

  it('reads above the buttons, on a phone, that joining takes them out of an organisation of their own that holds nothing', async () => {
    const l = await open('/docs', { locale: 'nl', phone: true });
    const { page } = l;
    // As the API marks it for somebody whose own organisation gives way (the owner, 2026-12-24).
    FIXTURES['GET /api/me'] = { ...ME, invitations: [{ ...INVITATION, joining: 'leavesOwn' }] };
    try {
      await page.goto(`${BASE}/invitations`, { waitUntil: 'networkidle', timeout: 30_000 });
      const said = page.getByText('U hebt een eigen organisatie, waar nog niets in staat.', { exact: false }); // invite.leavesOwn
      await said.waitFor({ timeout: 10_000 });
      const [sentence, button] = await Promise.all([
        said.boundingBox(),
        page.getByRole('button', { name: 'Meedoen' }).boundingBox(), // invite.accept
      ]);
      expect(sentence!.y + sentence!.height, 'the sentence does not stand above Join').toBeLessThanOrEqual(button!.y);
      await expectItFitsAPhone(page, 'the invitation that takes somebody out of their own organisation');
      await page.close();
    } finally {
      FIXTURES['GET /api/me'] = ME;
    }
  });
});

describe('the migrations list', () => {
  it('renders the migrations the API returned, on the card of the person they are for', async () => {
    const l = await open('/mappings');
    await l.page.waitForSelector('[data-migration]');
    const text = await l.text();
    expect(text).toContain('Acme Families — mail');
    expect(await l.page.getByRole('heading', { name: 'Anna' }).count(), 'no card for the person').toBe(1);
    expect(text).not.toContain('No migrations yet'); // i18n key mappings.empty.title
    expectClean(l, '/mappings');
    await l.page.close();
  });

  it('OPENS THE MIGRATION WHEN THE ROW IS CLICKED — the dead-row defect', async () => {
    const l = await open('/mappings');
    await l.page.waitForSelector('[data-migration]');

    // Its last pass: inside the migration, outside every button and link,
    // which is where the owner clicked a row and nothing happened.
    // The line's sentence since 0154 T1 (b): *3 of ~3 · last pass …*.
    await l.page.locator(`[data-migration="${MAPPING}"]`).getByText(/last pass/i).first().click(); // people.line.lastPass
    await l.page.waitForURL(`**/mappings/${MAPPING}`, { timeout: 10_000 });

    expect(l.page.url()).toContain(`/mappings/${MAPPING}`);
    // And the page has read it: its name is the heading, once the read is in.
    await l.page.getByRole('heading', { level: 1, name: 'Acme Families — mail' }).waitFor();
    expectClean(l, 'the migration detail reached by clicking a row');
    await l.page.close();
  });

  it('says a read FAILED rather than showing an empty list (hard rule 9)', async () => {
    failures.set('GET /api/migrations', 500);
    try {
      const l = await open('/mappings');
      // Waited for, not sampled: the client retries a failed read with backoff,
      // so the honest error arrives seconds after the screen first paints.
      // Sampling early reads the spinner and calls it a pass.
      await l.page.locator('text=Could not load the migrations list.').first().waitFor({ timeout: 30_000 });

      // The distinction the product exists to make: "I could not look" must
      // never render as "there is nothing".
      expect(await l.text()).not.toContain('No migrations yet'); // mappings.empty.title
      await l.page.close();
    } finally {
      failures.delete('GET /api/migrations');
    }
  });

  it('says the PEOPLE read failed rather than showing every migration as nobody’s (0153 T3 (d))', async () => {
    failures.set('GET /api/people', 500);
    try {
      const l = await open('/mappings');
      await l.page.locator('text=Could not load who each migration is for.').first().waitFor({ timeout: 30_000 }); // people.loadFailed
      const text = await l.text();
      expect(text).not.toContain('No migrations yet'); // mappings.empty.title
      expect(text).not.toContain('Not with a person yet'); // people.unassigned.title
      await l.page.close();
    } finally {
      failures.delete('GET /api/people');
    }
  });
});

/**
 * What Start a migration asks for, answered as the API would: Anna's saved mail
 * account and a saved Soverin, what this deployment serves, and the create,
 * the count and the start of one migration. The caller adds them to FIXTURES
 * and takes them out after, so no other case sees them. Anna's own domain
 * comes along, so her Soverin account signs in on it: a login on another
 * domain would have *Your new address* ask about her address (workplan 0168,
 * the owner's decision (b)), and these cases walk the six screens without it.
 */
function startFlowFixtures(): { NEW: string; added: Record<string, unknown> } {
  const NEW = 'a0000000-0000-4000-8000-0000000000d9';
  const at = new Date(Date.now() + 60_000).toISOString();
  const detail = {
    id: NEW,
    tenantId: TENANT,
    name: 'Anna — example.nl to Soverin',
    sourceType: 'imap',
    targetType: 'soverin',
    status: 'paused',
    mode: 'mirror',
    syncConfig: { domains: ['email'], schedule: '0 2 * * *' },
    sourceConfig: {},
    targetConfig: {},
    domainStatus: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const added: Record<string, unknown> = {
    'GET /api/connections': {
      connections: [
        { id: 'c0000000-0000-4000-8000-000000000001', role: 'source', kind: 'imap', displayName: 'Anna mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { host: 'imap.example.nl', port: '993', username: 'anna@example.nl' } },
        { id: 'c0000000-0000-4000-8000-000000000002', role: 'target', kind: 'soverin', displayName: 'Anna Soverin', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { username: 'anna@example.nl' } },
      ],
    },
    'GET /api/provider-accounts': {
      google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' },
      microsoft: { domains: ['email', 'calendar', 'contact', 'file', 'task'] },
    },
    'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
    'POST /api/migrations': detail,
    [`POST /api/people/${PERSON}/migrations`]: (FIXTURES['GET /api/people'] as { people: unknown[] }).people[0],
    [`POST /api/migrations/${NEW}/discover`]: {},
    [`GET /api/migrations/${NEW}`]: detail,
    [`GET /api/migrations/${NEW}/discovery`]: {
      mappingId: NEW,
      discovered: true,
      domains: [{ domain: 'email', collections: 12, items: 18734, bytes: 3_400_000_000, discoveredAt: at }],
    },
    'GET /api/scope-manifest': {
      version: 'ui-smoke',
      migrates: [{ item: 'Email', detail: 'Folders, flags and timestamps.' }],
      partial: [],
      doesNotMigrate: [],
    },
    // What the check step says before Start (0144 T2).
    'GET /api/limits': { largestFileBytes: 10 * 1024 ** 3, unfinishedMigrations: 12, copiedAtOnce: 2 },
    [`POST /api/migrations/${NEW}/start`]: { id: NEW, status: 'active' },
    // The data ceiling (0109 T6): Free with 248 GB moved, so this mailbox's
    // 3.4 GB passes it, and Start says so, and still starts.
    'GET /api/billing/ceiling': {
      tier: { id: 'free', name: 'Free', paths: 1, monthly: 0 },
      ceilingGb: 250,
      topUps: 0,
      gbMoved: 248,
      gbMovedInTheAlpha: 0,
      share: 0.992,
      state: 'near',
      holds: true,
      moveUp: { tierId: 'small', name: 'Small', paths: 4, monthlyEur: 5, ceilingGb: 750 },
      topUp: null,
      breakEven: null,
    },
    // The paths at Start (0109 T6, the path axis): this one migration fits
    // Free's one at the same time, so nothing is asked and Start is as it was.
    'GET /api/billing/paths': {
      holds: true,
      tier: { id: 'free', name: 'Free', paths: 1, monthlyEur: 0 },
      held: 0,
      after: 1,
      past: false,
      needs: null,
      reason: null,
      fits: [NEW],
    },
    // Free space at the destination (0171 T9): Soverin says 20 GB free for
    // the 3.4 GB counted, so the line says it fits and Start stays *Start*.
    [`GET /api/migrations/${NEW}/destination-space`]: {
      pools: [
        {
          pool: 'imap.soverin.net',
          destination: 'imap.soverin.net',
          dataTypes: ['email'],
          needBytes: 3_400_000_000,
          capacity: { known: true, freeBytes: 20_000_000_000, totalBytes: 25_000_000_000, pool: 'imap.soverin.net' },
        },
      ],
    },
  };
  return { NEW, added };
}

describe('the landing page (0153 T3 (b), the owner\'s D7)', () => {
  it('signs a member in to Migrations, with the menu the drawing shows', async () => {
    // Through the front door, as `open` does, but without its second goto:
    // where the sign-in itself lands is the thing under test.
    const page = await newPage();
    await page.addInitScript(() => window.localStorage.setItem('openmig.locale', 'en'));
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle', timeout: 30_000 });
    await page.fill('#token', TOKEN);
    await page.click('form button[type=submit]');
    await page.waitForURL((u) => u.pathname === '/mappings', { timeout: 15_000 });
    await page.waitForSelector('[data-migration]');

    const links = await page.$$eval('nav a', (as) => as.map((a) => (a.textContent ?? '').trim()));
    expect(links.slice(0, 5)).toEqual(['Migrations', 'Needs you', 'Accounts', 'Help', 'Team']);
    expect(links, 'the Dashboard went (D7)').not.toContain('Dashboard');
    await page.close();
  });

  it('counts beside Needs you what waits, in the menu (0153 T3 (c))', async () => {
    const saved = FIXTURES['GET /api/attention'] as { mappings: Record<string, unknown>[] };
    FIXTURES['GET /api/attention'] = {
      mappings: [{ ...saved.mappings[0], failuresWaiting: 2, pendingDecisions: 1 }],
    };
    try {
      const l = await open('/mappings');
      await l.page.waitForSelector('#nav-needs-you-count');
      expect(await l.page.textContent('#nav-needs-you-count')).toContain('3 waiting on you');
      const described = await l.page.getAttribute('nav a[href="/decisions"]', 'aria-describedby');
      expect(described, 'the count is not the link\'s description').toBe('nav-needs-you-count');
      expectClean(l, 'the menu with a count');
      await l.page.close();
    } finally {
      FIXTURES['GET /api/attention'] = saved;
    }
  });

  /**
   * SMALL FINDING D OF WORKPLAN 0189 (T18). Deletions and moves were in the
   * menu's number, so it grew whenever somebody tidied their mailbox. In Dutch,
   * on a phone, with the keyboard: old copies alone give no number, are said in
   * small words, and still have their way. A failure gives the number.
   */
  it('gives old copies no number in the menu and says that they can wait, and gives a failure the number (0189 T18, d)', async () => {
    const saved = FIXTURES['GET /api/attention'] as { mappings: Record<string, unknown>[] };
    // What the page *Wacht op u* reads beside it.
    const added: Record<string, unknown> = {
      'GET /api/decisions': { decisions: [] },
      'GET /api/decisions/presets': { presets: [] },
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const waits = (over: Record<string, unknown>) => {
      FIXTURES['GET /api/attention'] = {
        mappings: [{ ...saved.mappings[0], failuresWaiting: 0, deletionsWaiting: 0, movesWaiting: 0, ...over }],
      };
    };
    const menu = async (page: Page) => {
      await page.getByRole('button', { name: 'Menu', exact: true }).press('Enter');
      const entry = page.locator('nav').getByRole('link', { name: 'Wacht op u', exact: true });
      await entry.waitFor({ timeout: 10_000 });
      return entry;
    };
    /** What a screen reader says after the link's name. */
    const described = (page: Page) =>
      page.$eval('nav a[href="/decisions"]', (a) =>
        (a.getAttribute('aria-describedby') ?? '')
          .split(' ')
          .filter(Boolean)
          .map((id) => document.getElementById(id)!.querySelector('.sr-only')!.textContent),
      );
    try {
      waits({ movesWaiting: 3 });
      const l = await open('/mappings', { locale: 'nl', phone: true });
      const { page } = l;
      const card = page.getByRole('region', { name: 'Anna' });
      const quiet = card.getByRole('link', { name: '3 verwijderde of verplaatste items kunnen wachten →', exact: true });
      await quiet.waitFor({ timeout: 15_000 });
      expect(await page.locator('main').getByText(/wacht(en)? op u/i).count(), 'old copies are counted').toBe(0);
      await expectItFitsAPhone(page, 'Migrations with old copies that can wait');

      // To the person's page, whose steps say the same word, and not in amber.
      await quiet.press('Enter');
      await page.waitForURL((u) => u.pathname === `/people/${PERSON}` && u.hash === '#before-you-switch', { timeout: 10_000 });
      const step = page.locator('[data-step="moves"]');
      await step.getByText('Kan wachten', { exact: true }).waitFor({ timeout: 10_000 });
      expect(await step.getByText('Wacht op u', { exact: true }).count()).toBe(0);
      await page.getByRole('link', { name: '3 verwijderde of verplaatste items kunnen wachten →', exact: true }).waitFor();
      await expectItFitsAPhone(page, "A person's page with old copies that can wait");

      // The menu: no number, the quiet words inside its entry, and the page that lists them.
      const entry = await menu(page);
      expect(await page.locator('#nav-needs-you-count').count(), 'the menu counts old copies').toBe(0);
      expect(await described(page)).toEqual(['3 verwijderde of verplaatste items kunnen wachten']);
      const said = page.getByText('3 kunnen wachten', { exact: true });
      const [inner, outer] = [(await said.boundingBox())!, (await entry.boundingBox())!];
      expect(inner.y, 'the words are drawn over the name').toBeGreaterThan(outer.y + 24);
      expect(inner.y + inner.height, 'the words fall out of the entry').toBeLessThanOrEqual(outer.y + outer.height);
      await entry.press('Enter');
      await page.waitForURL('**/decisions', { timeout: 10_000 });
      const row = page.getByRole('listitem').filter({ hasText: '3 verplaatsingen om te bevestigen · kan wachten' }).last();
      await row.getByRole('link').waitFor({ timeout: 10_000 });
      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expectClean(l, 'old copies that can wait');
      await page.close();

      waits({ movesWaiting: 3, failuresWaiting: 2 });
      const f = await open('/mappings', { locale: 'nl', phone: true });
      await f.page.getByRole('region', { name: 'Anna' }).getByRole('link', { name: 'Wacht op u: 2 →', exact: true }).waitFor({ timeout: 15_000 });
      await menu(f.page);
      expect(await f.page.textContent('#nav-needs-you-count > [aria-hidden]')).toBe('2');
      expect(await described(f.page)).toEqual(['2 wachten op u', '3 verwijderde of verplaatste items kunnen wachten']);
      expectClean(f, 'a failure in the menu');
      await f.page.close();
    } finally {
      FIXTURES['GET /api/attention'] = saved;
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it("opens a person's page from their card, with their steps before they switch, and a sheet to print with their link (0153 T5, 0163 T4)", async () => {
    // Their one migration ran, and waits for them to connect again.
    const waits = `GET /api/people/${PERSON}/awaiting-grant`;
    const saved = FIXTURES[waits];
    FIXTURES[waits] = { migrations: [{ mappingId: MAPPING, then: 'ran_before' }] };
    // A grant waits only on a Google source (the API's `isGrantableSourceKind`),
    // so here Anna's mail reads Gmail, as it must for the page to say so.
    const listKey = 'GET /api/migrations';
    const savedList = FIXTURES[listKey];
    FIXTURES[listKey] = {
      mappings: [{ ...(savedList as { mappings: Record<string, unknown>[] }).mappings[0], sourceType: 'gmail' }],
    };
    // Making the link saves the sender's name and number first, then answers with its address.
    const myself = `PUT /api/tenants/${TENANT}/members/me`;
    // Answered from what was sent, so the case can hold what the form saved.
    FIXTURES[myself] = new FromBody((sent) => new Answer(200, {}, { displayName: null, phone: null, ...(sent as object) }));
    const bodiesBefore = apiBodies.length;
    const made = `POST /api/people/${PERSON}/links`;
    // The one link (workplan 0176 T4): it asks for thirty days, and its page lives ninety.
    FIXTURES[made] = new FromBody(() => ({
      id: 'd0000000-0000-4000-8000-0000000000d1',
      purpose: 'one',
      url: `${BASE}/link/${ONE_LINK_ASKS}`,
      expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
      asksUntil: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      expiryDays: 30,
      distribution: 'Send this link yourself.',
      copies: { domains: ['email'], to: ['jmap'] },
      voice: 'en',
    }));
    try {
      const l = await open('/mappings');
      await l.page.getByRole('link', { name: 'Anna', exact: true }).click();
      await l.page.waitForURL(`**/people/${PERSON}`, { timeout: 10_000 });
      await l.page.getByRole('heading', { name: 'Before you switch' }).waitFor({ timeout: 10_000 });
      expect(await l.page.getByRole('heading', { level: 1, name: 'Anna' }).count()).toBe(1);
      expect(await l.page.locator('[data-step]').count()).toBe(7);
      // Their one link (0153 T5 (b); 0176 T4), offered because their mail
      // reads Google: none made yet, read from its own door. One section,
      // where there were two.
      await l.page.getByRole('heading', { name: 'For Anna', exact: true }).waitFor({ timeout: 10_000 });
      await l.page.getByRole('heading', { name: 'A link for Anna', exact: true }).waitFor({ timeout: 10_000 }); // personLink.one.title
      await l.page.getByText('No link yet for this person.').waitFor({ timeout: 10_000 });
      expect(await l.page.getByText('No progress link yet for this person.').count(), 'a second section for a progress link').toBe(0);
      expect(apiHits).toContain(`/api/people/${PERSON}/links`);
      // What their grant does, beside the migration it waits on.
      await l.page.getByText('Waits for Anna to connect again.').waitFor({ timeout: 10_000 });
      expect(await l.page.locator(`[data-migration="${MAPPING}"] [data-awaiting-grant="ran_before"]`).count()).toBe(1);
      expect(apiHits).toContain(`/api/people/${PERSON}/awaiting-grant`);
      // The link is made once the member says who they are and that they told
      // Anna. Beside it is a sheet to print: the page it opens, on one page.
      const create = l.page.getByRole('button', { name: 'Create link', exact: true }); // personLink.one.issue
      await l.page.getByLabel('Your name, as Anna knows you', { exact: true }).fill('Karin');
      // And their own number, for Anna to check (workplan 0189 T15, F26): a
      // box a phone gives its number keys to, with what it is for under it.
      const number = l.page.getByLabel('Your phone number, as Anna has it', { exact: true }); // personLink.phone.label
      expect(await number.getAttribute('type')).toBe('tel');
      await l.page.getByText('Shown on Anna’s page, so Anna can call you to check.').waitFor(); // personLink.phone.hint
      await number.fill('020 000 0000');
      expect(await create.isDisabled(), 'a link can be made before anybody told Anna').toBe(true);
      await l.page.getByRole('checkbox', { name: /^I have told Anna that a link is coming/ }).check();
      await create.click();
      const opened = l.page.waitForEvent('popup', { timeout: 10_000 });
      await l.page.getByRole('link', { name: /^Print a sheet for Anna/ }).click(); // personLink.print
      const sheet = await opened;
      await sheet.getByRole('heading', { level: 1, name: 'Everything on one page' }).waitFor({ timeout: 10_000 }); // grant.onePage.title
      expect(new URL(sheet.url()).pathname).toBe(`/link/${ONE_LINK_ASKS}/all`);
      // Both were saved in one go, before the link was made.
      const sent = apiBodies.slice(bodiesBefore).map((b) => b.key);
      expect(apiBodies.slice(bodiesBefore).find((b) => b.key === myself)?.body, 'what the form saved for the member').toEqual({
        displayName: 'Karin',
        phone: '020 000 0000',
      });
      expect(sent.indexOf(myself), 'the name and number are saved before the link is made').toBeLessThan(sent.indexOf(made));
      expectClean(l, "a person's page");
      await l.page.close();
    } finally {
      FIXTURES[waits] = saved;
      FIXTURES[listKey] = savedList;
      delete FIXTURES[myself];
      delete FIXTURES[made];
    }
  });

  it('starts a migration for Anna from their card, through six screens and one Start, to their page (0153 T4)', async () => {
    const { NEW, added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/mappings');
      const next = () => l.page.getByRole('button', { name: 'Next' }).click();
      await l.page.getByRole('link', { name: 'Add a migration' }).click();
      await l.page.waitForURL(`**/start?person=${PERSON}`, { timeout: 10_000 });
      expect(await l.page.getByRole('radio', { name: 'Anna', exact: true }).isChecked()).toBe(true);
      await next();
      await l.page.getByRole('checkbox', { name: 'Another mail provider' }).check();
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      await next();
      // The one saved account is the default: nothing to type.
      await l.page.getByText('Connected as anna@example.nl').waitFor({ timeout: 10_000 });
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'Where does it go?' }).waitFor({ timeout: 10_000 });
      // Leaving this screen sets the migrations up, and its button says so.
      await l.page.getByRole('button', { name: 'Set up' }).click();
      await l.page.getByRole('heading', { level: 2, name: 'Check, then start' }).waitFor({ timeout: 15_000 });
      // Past the ceiling, the step says so with the price of moving up, and
      // never blocks: Start opens all the same.
      await l.page.getByText(/pass your data ceiling of 250 GB/).waitFor({ timeout: 15_000 });
      await l.page.getByText('Move up to Small: €5 a month.', { exact: false }).waitFor();
      // ONE UNIT FOR A SIZE (the owner, 2026-12-29: *"use the same: 1,024 MB is
      // 1 GB"*). The mailbox is 3.4 thousand million bytes. The list of what
      // was found wrote it as 3.2 GB, and this note, which counted by the
      // thousand as the plans did, wrote 3.4 GB under it. One number now.
      await l.page.getByText(/What these migrations hold, about 3\.2 GB, and the 248 GB already moved/).waitFor();
      const said = await l.page.locator('body').innerText();
      expect(said.match(/3\.2 GB/g)?.length ?? 0, 'the mailbox’s size, in the list and in the note').toBeGreaterThanOrEqual(2);
      expect(said).not.toContain('3.4 GB');
      // The limits, in the server's numbers, before the press.
      await l.page.getByText('Your organisation can have 12 migrations at once', { exact: false }).waitFor();
      const start = l.page.getByRole('button', { name: 'Start', exact: true });
      await expect.poll(() => start.isEnabled(), { timeout: 15_000 }).toBe(true);
      // What a start does and does not do, above the button (workplan 0189 T3, start.happens.*).
      const happens = l.page.getByRole('region', { name: 'What happens when you start' });
      const promised = await happens.innerText();
      expect(promised).toContain('Nothing is deleted in the old account, and it keeps working until you close it yourself.');
      expect(promised).toContain('New mail keeps arriving there.');
      expect(promised).toContain('You can pause whenever you like.');
      expect((await happens.boundingBox())!.y, 'what a start does stands under its button').toBeLessThan((await start.boundingBox())!.y);
      await start.click();
      await l.page.waitForURL(`**/people/${PERSON}`, { timeout: 15_000 });
      // And the page it lands on says that it started (start.started).
      await l.page
        .getByText('Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date.', { exact: true })
        .waitFor({ timeout: 10_000 });
      expect(apiHits).toContain(`/api/migrations/${NEW}/start`);
      expect(apiHits).toContain('/api/billing/paths');
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration');
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  // THE PAID WAY IS NOT THE FILLED ONE (workplan 0189, small finding p; the
  // owner, 2026-12-28: *"Yearly, nothing pre-chosen"*). Past the plan, Start
  // asks which way. The way that costs money had the only filled button. It is
  // drawn with an edge now, as the other way's is, and the order button in the
  // question that follows is the filled one. On a phone, in Dutch.
  it('Start asks which way without filling the paid one, and the order button is the filled one (0189, small finding p)', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    // This start would make 25 run where Klein runs 24, and nothing fits beside what runs.
    FIXTURES['GET /api/billing/paths'] = {
      holds: true,
      tier: { id: 'small', name: 'Small', paths: 24, monthlyEur: 5 },
      held: 24,
      after: 25,
      past: true,
      needs: { id: 'medium', name: 'Medium', paths: 60, monthlyEur: 12 },
      reason: 'Starting this would make 25 migrations run at the same time, and your plan, Small, runs 24.',
      fits: [],
    };
    const withdrawal = 'GET /api/billing/withdrawal';
    const hadWithdrawal = withdrawal in FIXTURES;
    if (!hadWithdrawal) FIXTURES[withdrawal] = BILLING_ANSWERS[withdrawal];
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next('Volgende');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByText('Verbonden als anna@example.nl').waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      await next('Klaarzetten'); // start.to.setUp
      await page.getByRole('heading', { level: 2, name: 'Controleren, dan starten' }).waitFor({ timeout: 15_000 }); // start.check.heading
      const question = page.locator('[data-paths-at-start]');
      await question.waitFor({ timeout: 15_000 });
      const said = (await question.innerText()).replace(/\u00a0/g, ' ');
      // paths.atStart, paths.atStart.moveUp.what, paths.atStart.fits.none
      expect(said).toContain(
        'Nu starten laat 25 migraties gelijktijdig lopen (elke soort gegevens telt als één), en uw pakket, Klein, laat er 24 lopen.',
      );
      expect(said).toContain('60 tegelijk, voor € 12,00 per maand. Alles hier start.');
      expect(said).toContain('Geen hiervan past naast wat al actief is.');
      const fill = (name: string) =>
        question.getByRole('button', { name, exact: true }).evaluate((el) => getComputedStyle(el).backgroundColor);
      const NONE = 'rgba(0, 0, 0, 0)';
      // An edge and no fill: the page does not choose the way that costs money.
      expect(await fill('Ga naar Middel en start'), 'the paid way is the filled button').toBe(NONE); // paths.atStart.moveUp.button
      await expectItFitsAPhone(page, 'Start a migration, asked which way');
      await question.getByRole('button', { name: 'Ga naar Middel en start', exact: true }).click();
      await question.getByText('U gaat akkoord met € 12,00 per maand voor Middel.').waitFor({ timeout: 10_000 }); // billing.ceiling.confirm.moveUp
      // An order is unmistakable: its button is the one that is filled.
      expect(await fill('Bestelling met betalingsverplichting'), 'the order button has no fill').not.toBe(NONE); // billing.order.button
      expect(await fill('Nu niet')).toBe(NONE); // billing.ceiling.confirm.no
      await expectItFitsAPhone(page, 'Start a migration, asked to order');
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration, past the plan, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      if (!hadWithdrawal) delete FIXTURES[withdrawal];
    }
  });

  it("offers Apple's export under Apple's tile, Experimental, saying what Advanced Data Protection leaves out (0171 T2)", async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/mappings');
      const next = () => l.page.getByRole('button', { name: 'Next' }).click();
      await l.page.getByRole('link', { name: 'Add a migration' }).click();
      await l.page.waitForURL(`**/start?person=${PERSON}`, { timeout: 10_000 });
      await next();
      await l.page.getByRole('checkbox', { name: 'Apple iCloud' }).check();
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      const apple = l.page.getByRole('group', { name: 'From Apple iCloud' });
      const tick = apple.getByRole('checkbox', { name: /iCloud Drive and photos: from Apple's export/ });
      await tick.waitFor({ timeout: 10_000 });
      expect(await tick.isChecked()).toBe(false);
      await apple.getByText('Advanced Data Protection on? Apple leaves photos and Drive out.').waitFor();
      expect(await apple.getByText('To be tested').count()).toBe(0);
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, "Apple's export");
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  /**
   * APPLE'S EXPORT TO THE LAST SCREEN, IN APPLE'S WORDS (workplan 0189, small
   * finding s). The case above stops at the tick box, and nothing walked on.
   * So nobody saw that the migration it set up waited *for the Takeout
   * export*, was to be asked of Google *with only Google Photos ticked*, and
   * went into the folder *Takeout*, which Google's export has too.
   */
  it("walks Apple's export to the last screen: Apple's words, and a folder of its own (0189, small finding s)", async () => {
    const { NEW, added } = startFlowFixtures();
    // The export is read from files that can serve it: a Nextcloud, saved.
    const CLOUD = 'c0000000-0000-4000-8000-000000000003';
    const saved = (added['GET /api/connections'] as { connections: unknown[] }).connections;
    added['GET /api/connections'] = {
      connections: [
        ...saved,
        {
          id: CLOUD,
          role: 'target',
          kind: 'nextcloud',
          displayName: 'Anna Nextcloud',
          status: 'connected',
          createdAt: new Date().toISOString(),
          usedByMigrations: 0,
          knownValues: { username: 'anna' },
        },
      ],
    };
    const made = {
      ...(added['POST /api/migrations'] as Record<string, unknown>),
      name: 'Anna — Apple Data & Privacy to Nextcloud',
      sourceType: 'archive',
      targetType: 'nextcloud',
      syncConfig: { domains: ['file'] },
    };
    // Answered from what was sent, so that the case can read the folder it was set up with.
    added['POST /api/migrations'] = new FromBody(() => made);
    added[`GET /api/migrations/${NEW}`] = made;
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/mappings');
      const next = () => l.page.getByRole('button', { name: 'Next' }).click();
      await l.page.getByRole('link', { name: 'Add a migration' }).click();
      await l.page.waitForURL(`**/start?person=${PERSON}`, { timeout: 10_000 });
      await next();
      await l.page.getByRole('checkbox', { name: 'Apple iCloud' }).check();
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      const apple = l.page.getByRole('group', { name: 'From Apple iCloud' });
      const tick = apple.getByRole('checkbox', { name: /iCloud Drive and photos: from Apple's export/ });
      await tick.waitFor({ timeout: 10_000 });
      // The export, and nothing else of Apple's: no account to sign in to.
      for (const box of await apple.getByRole('checkbox').all()) {
        if (await box.isChecked()) await box.uncheck();
      }
      await tick.check();
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'Connect your accounts' }).waitFor({ timeout: 10_000 });
      // start.connect.exportNoSignIn.apple-privacy
      await l.page
        .getByText("iCloud Drive and photos need no sign-in. They come from Apple's export.", { exact: true })
        .waitFor({ timeout: 10_000 });
      expect(await l.page.getByText(/Takeout/).count(), 'Apple’s export is no Takeout').toBe(0);
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'Where does it go?' }).waitFor({ timeout: 10_000 });
      // start.to.exportRow.apple-privacy, start.to.exportFolder
      const row = l.page.getByRole('combobox', { name: 'Where iCloud Drive and photos go', exact: true });
      await expect.poll(() => row.inputValue(), { timeout: 10_000 }).toBe(CLOUD);
      await l.page
        .getByText('Read from the folder Apple-export in these files, once the export is put there.', { exact: true })
        .waitFor({ timeout: 10_000 });
      await l.page.getByRole('button', { name: 'Set up', exact: true }).click();
      await l.page.getByRole('heading', { level: 2, name: 'Check, then start' }).waitFor({ timeout: 15_000 });
      // The block that waits, in Apple's words (start.check.export.*.apple-privacy).
      const waits = l.page.locator('[data-export-waits="apple-privacy"]');
      await waits.waitFor({ timeout: 10_000 });
      const said = await waits.innerText();
      expect(said).toContain("Set up, and waiting for Apple's export:");
      expect(said).toContain('Ask Apple for it, with iCloud Drive and iCloud Photos ticked:');
      expect(said).toContain('put its .zip files, as Apple sends them, in the folder Apple-export of ');
      expect(said, 'Apple’s export is asked of Apple, and is no Takeout').not.toMatch(/Google|Takeout/);
      expect(await waits.getByRole('link', { name: 'Apple Data & Privacy', exact: true }).getAttribute('href')).toBe(
        'https://privacy.apple.com',
      );
      // And the guide's own part for Apple's export, not the part about a Takeout.
      expect(
        await waits.getByRole('link', { name: /Asking Apple for its export, step by step/ }).getAttribute('href'),
      ).toBe('/docs/archive#apple-request');
      // What was set up: Apple's export, read from a folder of its own.
      const created = apiBodies.slice(bodiesBefore).filter((b) => b.key === 'POST /api/migrations');
      expect(created.map((b) => (b.body as { sourceConfig: unknown }).sourceConfig)).toEqual([
        { username: '', provider: 'apple-privacy', path: 'Apple-export', where: 'target' },
      ]);
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, "Apple's export, to the last screen");
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  /**
   * WHERE THE FOLD BESIDE *EXPERIMENTEEL* LEADS (0131 T2 (b), 0144 T2): to the
   * site's page of known limitations, in the reader's language and in a tab of
   * its own, because the form beside it is half filled in. The site is not
   * here, so a page of the test's own answers at its address.
   */
  it('leads from the fold beside Experimenteel to the site’s page of known limitations, and leaves the form as it was (0144 T2)', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.context().route('https://www.ownpace.eu/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>the site</title>' }),
      );
      await page.getByRole('button', { name: 'Volgende' }).click(); // start.next
      const tick = page.getByRole('checkbox', { name: /^Apple iCloud Experimenteel/ });
      await tick.check();
      const tile = page.locator('fieldset > div > div', { has: tick });
      await tile.getByText('Waarom?').click(); // fold.why
      const opened = page.waitForEvent('popup', { timeout: 10_000 });
      await tile.getByRole('link', { name: /^Bekende beperkingen/ }).click(); // frontDoor.experimental.more
      const site = await opened;
      await site.waitForLoadState();
      expect(site.url()).toBe('https://www.ownpace.eu/nl/bekende-beperkingen.html');
      expect(await site.evaluate(() => window.opener), 'the site can reach the page it was opened from').toBeNull();
      await site.close();
      expect(await tick.isChecked(), 'reading why lost what was ticked').toBe(true);
      await expectItFitsAPhone(page, 'the accounts being left');
      expectClean(l, 'the accounts being left');
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('lets Anna connect her own iCloud and her own Soverin account, with a link: nothing asks the owner for her passwords (0174 T6)', async () => {
    const { NEW, added } = startFlowFixtures();
    const ICLOUD = 'c0000000-0000-4000-8000-0000000000a1';
    const THEIR_SOVERIN = 'c0000000-0000-4000-8000-0000000000a2';
    Object.assign(FIXTURES, added, {
      // Nothing saved yet: both accounts are made here, for Anna.
      'GET /api/connections': { connections: [] },
      'POST /api/connections': new FromBody((sent) =>
        (sent as { role: string }).role === 'source' ? { id: ICLOUD, forPerson: true } : { id: THEIR_SOVERIN, forPerson: true },
      ),
    });
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    const hitsBefore = apiHits.length;
    // Closed whatever happens: the last screen polls the person's links, and
    // a page left open would ask for them during the tests after this one.
    let l: Loaded | undefined;
    try {
      l = await open(`/start?person=${PERSON}`);
      const page = l.page;
      const next = () => page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('radio', { name: 'They do, with a link' }).check();
      await next();
      await page.getByRole('checkbox', { name: /^Apple/ }).check();
      await next();
      await page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      // Mail only, so one destination row.
      const apple = page.getByRole('group', { name: 'From Apple iCloud' });
      for (const type of ['Calendars', 'Contacts', 'Tasks']) {
        const box = apple.getByRole('checkbox', { name: new RegExp(`^${type}`) });
        if ((await box.count()) > 0 && (await box.isChecked())) await box.uncheck();
      }
      await next();
      await page.getByRole('heading', { level: 2, name: 'Connect your accounts' }).waitFor({ timeout: 10_000 });

      // Her iCloud: the account, and no box for a password.
      const icloud = page.locator('[data-for-person="apple"]');
      await icloud.getByText('Anna types the password themselves, on the page your link opens. It never reaches you.').waitFor();
      expect(await icloud.locator('input[type="password"]').count()).toBe(0);
      await icloud.getByRole('textbox').first().fill('anna@icloud.invalid');
      await icloud.getByRole('button', { name: 'Save for Anna' }).click();
      await page.getByText('By link: anna@icloud.invalid').waitFor({ timeout: 10_000 });
      await next();

      // Her own Soverin account: whose is it? Hers, saved with its servers and no password.
      await page.getByRole('heading', { level: 2, name: 'Where does it go?' }).waitFor({ timeout: 10_000 });
      await page.getByRole('combobox', { name: 'Where email goes' }).selectOption('new:soverin');
      const soverin = page.locator('section', { has: page.getByRole('heading', { level: 3, name: 'Add Soverin' }) });
      await soverin.getByRole('radio', { name: 'Anna’s own: they connect it with the link' }).check();
      expect(await soverin.locator('input[type="password"]').count()).toBe(0);
      const theirs = soverin.locator('[data-for-person="soverin"]');
      for (const box of await theirs.getByRole('textbox').all()) {
        if ((await box.inputValue()) === '') await box.fill('anna@soverin.invalid');
      }
      await theirs.getByRole('button', { name: 'Save for Anna' }).click();
      await page.getByText('Anna connects it themselves, with a link you make on the last screen.').waitFor({ timeout: 10_000 });

      await page.getByRole('button', { name: 'Set up' }).click();
      // Her new account's address is on another domain than her old one, so
      // the address step asks first (0168 §6.2): kept as it is.
      await page.getByRole('heading', { level: 2, name: 'Your new address' }).waitFor({ timeout: 15_000 });
      await page.getByRole('radio', { name: 'No, keep it as it is' }).check();
      await next();
      await page.getByRole('heading', { level: 2, name: 'Check, then start' }).waitFor({ timeout: 15_000 });
      await page.getByText(/^The link asks Anna for 2 accounts: /).waitFor({ timeout: 10_000 });
      // Nothing of hers is counted until she has connected, so Start waits.
      expect(await page.getByRole('button', { name: 'Start', exact: true }).isEnabled()).toBe(false);

      // What the screens posted: both saved for Anna, neither with a password.
      const saved = apiBodies.slice(bodiesBefore).filter((b) => b.key === 'POST /api/connections');
      expect(saved.map((b) => (b.body as { role: string; type: string; forPerson: string }))).toEqual([
        expect.objectContaining({ role: 'source', type: 'apple', forPerson: PERSON }),
        expect.objectContaining({ role: 'target', type: 'soverin', forPerson: PERSON }),
      ]);
      for (const b of saved) {
        expect(Object.keys((b.body as { values: Record<string, string> }).values)).not.toContain('password');
      }
      // The migration is set up and added to her; nothing of hers is counted yet.
      const hits = apiHits.slice(hitsBefore);
      expect(hits).toContain('/api/migrations');
      expect(hits).toContain(`/api/people/${PERSON}/migrations`);
      expect(hits).not.toContain(`/api/migrations/${NEW}/start`);
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'They do, with a link, with an iCloud source and a Soverin destination');
    } finally {
      await l?.page.close();
      for (const key of [...Object.keys(added), 'POST /api/connections']) delete FIXTURES[key];
    }
  });

  it('draws a new account’s form under the first row that asks for it, on a phone, and the rows after it say that it is that one', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added, {
      // Nothing saved yet, so every row asks for a new account.
      'GET /api/connections': { connections: [] },
      'POST /api/connections': new FromBody(() => ({ id: 'c0000000-0000-4000-8000-0000000000a1', forPerson: true })),
    });
    const missesBefore = apiMisses.length;
    let l: Loaded | undefined;
    try {
      l = await open(`/start?person=${PERSON}`, { phone: true });
      const page = l.page;
      const next = () => page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('radio', { name: 'They do, with a link' }).check();
      await next();
      await page.getByRole('checkbox', { name: /^Apple/ }).check();
      await next();
      // Everything an iCloud account holds: a destination row for each.
      await page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      await next();
      await page.getByRole('heading', { level: 2, name: 'Connect your accounts' }).waitFor({ timeout: 10_000 });
      const icloud = page.locator('[data-for-person="apple"]');
      await icloud.getByRole('textbox').first().fill('anna@icloud.invalid');
      await icloud.getByRole('button', { name: 'Save for Anna' }).click();
      await page.getByText('By link: anna@icloud.invalid').waitFor({ timeout: 10_000 });
      await next();
      await page.getByRole('heading', { level: 2, name: 'Where does it go?' }).waitFor({ timeout: 10_000 });

      // Each row, top to bottom: what it asks for, where its select stands, and what its own item holds under it.
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLSelectElement>('select[aria-label^="Where "]')].map((select) => {
          const item = select.closest('li')!;
          const form = item.querySelector('section');
          return {
            choice: select.value,
            top: select.getBoundingClientRect().top + window.scrollY,
            form: form === null ? null : form.getBoundingClientRect().top + window.scrollY,
            saysAbove: item.querySelector('[data-same-new]') !== null,
          };
        }),
      );
      expect(rows.length, 'an iCloud account’s data types, a row each').toBeGreaterThanOrEqual(3);
      const asked = new Set<string>();
      for (const [n, row] of rows.entries()) {
        expect(row.choice, `row ${n + 1} asks for a new account`).toMatch(/^new:/);
        if (asked.has(row.choice)) {
          // The same new account as a row above: no second form, and it says so.
          expect(row, `row ${n + 1}`).toMatchObject({ form: null, saysAbove: true });
        } else {
          expect(row.saysAbove, `row ${n + 1} is the first to ask`).toBe(false);
          expect(row.form, `row ${n + 1} has its form under it`).not.toBeNull();
          expect(row.form!).toBeGreaterThan(row.top);
          const below = rows[n + 1];
          if (below) expect(row.form!, `the form of row ${n + 1} stands above the next row`).toBeLessThan(below.top);
        }
        asked.add(row.choice);
      }
      expect(asked.size, 'no two rows share a new account, so this shows nothing').toBeLessThan(rows.length);
      // It stood under all the rows: a screen further down. Now it begins in the first window.
      expect(rows[0]!.form!, 'the first form begins below the first window').toBeLessThan(page.viewportSize()!.height);
      expect(await page.getByRole('heading', { level: 3 }).count(), 'one form for each new account').toBe(asked.size);
      await expectItFitsAPhone(page, 'Start a migration, where it goes, with one new account for several rows');
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'where it goes, on a phone, with several rows');
    } finally {
      await l?.page.close();
      for (const key of [...Object.keys(added), 'POST /api/connections']) delete FIXTURES[key];
    }
  });

  it('sends an old /dashboard link to Migrations, so a bookmark still lands', async () => {
    const l = await open('/dashboard');
    await l.page.waitForURL((u) => u.pathname === '/mappings', { timeout: 10_000 });
    await l.page.waitForSelector('[data-migration]');
    expectClean(l, 'an old /dashboard link');
    await l.page.close();
  });

  it("sends the retired wizard's address to Start a migration, for the person it named (0153 D5)", async () => {
    // What the flow reads as it opens, as the walk above serves it.
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-accounts': {
        google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' },
        microsoft: { domains: ['email', 'calendar', 'contact', 'file', 'task'] },
      },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
    };
    Object.assign(FIXTURES, added);
    try {
      const l = await open(`/mappings/new?person=${PERSON}`);
      await l.page.waitForURL(`**/start?person=${PERSON}`, { timeout: 10_000 });
      await l.page.getByRole('heading', { level: 2, name: 'Who is it for?' }).waitFor({ timeout: 10_000 });
      expectClean(l, "the wizard's old address");
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

describe('the build stamp', () => {
  it('shows the version the server reports, in a real browser', async () => {
    // The one thing the unit tests structurally cannot check: that the element
    // is mounted, the fetch resolves against a server, and the result reaches
    // the DOM. describeBuild() is pure and covered; this is the wiring.
    const l = await open('/mappings');
    const version = (
      JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8')) as { version: string }
    ).version;

    // Rendered by an effect after the fetch settles, so wait for the text
    // rather than reading whatever the first paint happened to contain.
    await l.page.waitForFunction(
      (v: string) => document.body.innerText.includes(`v${v}`),
      version,
      { timeout: 10_000 },
    );

    expect(await l.text()).toContain(`v${version}`);
    // The bundle and the fixture agree here, so it must say it ONCE — the
    // `UI … · API …` form is reserved for a genuine mismatch, and showing it
    // always would train the reader to stop looking at it.
    expect(await l.text(), 'the stamp claimed a mismatch where there is none').not.toContain('UI v');
    expectClean(l, 'the build stamp');
    await l.page.close();
  });
});

describe('Report a problem (workplan 0130)', () => {
  it('opens the form from the link beside Sign out, carrying the page it came from', async () => {
    const l = await open('/mappings');
    await l.page.getByRole('link', { name: 'Report a problem' }).click(); // nav.reportProblem
    await l.page.waitForURL((u) => u.pathname === '/report', { timeout: 10_000 });

    expect(new URL(l.page.url()).searchParams.get('from')).toBe('/mappings');
    // Said before anything is sent: where it goes, and, in the fold, every
    // line that goes with it, the page first.
    await l.page
      .locator('text=Goes to the Ownpace support team, by email to support@example.invalid.') // report.goesTo.mail
      .waitFor({ timeout: 10_000 });
    await l.page.locator('summary', { hasText: 'What we send with this' }).click(); // report.facts
    await l.page.locator('li', { hasText: 'Page: /mappings' }).waitFor({ state: 'visible', timeout: 10_000 });
    expectClean(l, 'the report form');
    await l.page.close();
  });
});

describe('bilingual rendering', () => {
  it('renders Dutch for a Dutch browser, from the same bundle', async () => {
    const en = await open('/login', { signedIn: false, locale: 'en' });
    const enText = await en.text();
    await en.page.close();

    const nl = await open('/login', { signedIn: false, locale: 'nl' });
    const nlText = await nl.text();
    expectClean(nl, '/login (nl)');
    // The document says which language it is in, or a screen reader reads the
    // Dutch with an English voice (WCAG 3.1.1). Asked before the page closes.
    expect(await nl.page.getAttribute('html', 'lang')).toBe('nl');
    await nl.page.close();

    expect(nlText).toContain('Aanmelden bij Ownpace'); // login.title, nl
    expect(nlText).not.toBe(enText);
  });
});

describe("the home page's app screen (0152 T3)", () => {
  // The site's home page shows a person's page of this app, photographed by
  // `scripts/shoot-the-app-screen.mjs`, which recorded the words in it. The
  // owner, 2026-10-05: the screen "will have to move along with changes in
  // text in the future". This opens the same page with the same answers at the
  // same moment, and fails while its words are not the pictures' words: a
  // string changed in the app is a picture to take again, in the same pull
  // request.
  const screen = JSON.parse(readFileSync(join(REPO, 'site/app-screen/screen.json'), 'utf8')) as {
    moment: string;
    words: Record<AppScreenLocale, string>;
  };

  it('was photographed at the moment its answers hold', () => {
    expect(screen.moment).toBe(APP_SCREEN_NOW.toISOString());
  });

  for (const locale of ['en', 'nl'] as const) {
    it(`says, in ${locale === 'en' ? 'English' : 'Dutch'}, the words its pictures show`, async () => {
      const answers = appScreenAnswers(locale);
      const saved = Object.fromEntries(Object.keys(answers).map((k) => [k, FIXTURES[k]]));
      Object.assign(FIXTURES, answers);
      try {
        const l = await open(`/people/${APP_SCREEN_PERSON}`, { locale, clock: APP_SCREEN_NOW });
        await l.page.waitForSelector(APP_SCREEN_READY, { timeout: 15_000 });
        expect(
          await appScreenText(l.page),
          'The person\'s page no longer says what the home page\'s pictures of it show. Take them again ' +
            'with `node scripts/shoot-the-app-screen.mjs`, look at them, and commit site/app-screen/.',
        ).toBe(screen.words[locale]);
        // The picture starts above the name, below the way back to Migrations,
        // and needs room between the two to do so.
        const gap = await l.page.evaluate(() => {
          const head = document.querySelector('[data-app-screen="head"]')!;
          return head.getBoundingClientRect().top - head.previousElementSibling!.getBoundingClientRect().bottom;
        });
        expect(gap, 'the way back to Migrations sits on the person\'s name').toBeGreaterThanOrEqual(16);
        expectClean(l, `the app screen (${locale})`);
        await l.page.close();
      } finally {
        for (const [k, v] of Object.entries(saved)) {
          if (v === undefined) delete FIXTURES[k];
          else FIXTURES[k] = v;
        }
      }
    });

    // The script that takes the pictures answers its own LAYOUT and the
    // screen's answers, nothing else, and refuses to write while the page
    // asks for more. This suite answers everything, so a read the page gained
    // (the address changes, 0168) left the script stopped and this green.
    it(`asks, in ${locale === 'en' ? 'English' : 'Dutch'}, only what the script that takes its pictures answers`, async () => {
      const answers = appScreenAnswers(locale);
      const saved = Object.fromEntries(Object.keys(answers).map((k) => [k, FIXTURES[k]]));
      Object.assign(FIXTURES, answers);
      const before = apiAsked.length;
      try {
        const l = await open(`/people/${APP_SCREEN_PERSON}`, { locale, clock: APP_SCREEN_NOW });
        await l.page.waitForSelector(APP_SCREEN_READY, { timeout: 15_000 });
        await l.page.waitForLoadState('networkidle');
        const served = new Set([...whatThePhotoScriptServes(), ...Object.keys(answers)]);
        const unanswered = [...new Set(apiAsked.slice(before))].filter((key) => !served.has(key)).sort();
        expect(
          unanswered,
          'The person\'s page asks for answers `scripts/shoot-the-app-screen.mjs` does not have, so it would ' +
            'refuse to take the pictures. Give its LAYOUT (or `appScreenAnswers`) an answer for each.',
        ).toEqual([]);
        await l.page.close();
      } finally {
        for (const [k, v] of Object.entries(saved)) {
          if (v === undefined) delete FIXTURES[k];
          else FIXTURES[k] = v;
        }
      }
    });
  }
});

/**
 * The keys of the LAYOUT that `scripts/shoot-the-app-screen.mjs` answers beside
 * the screen's own, read from its source: imported, the script would build the
 * app and photograph it. A key written as a template names the script's
 * `TENANT`, which it declares.
 */
function whatThePhotoScriptServes(): string[] {
  const source = readFileSync(join(REPO, 'scripts/shoot-the-app-screen.mjs'), 'utf8');
  const start = source.indexOf('const LAYOUT = {');
  const end = source.indexOf('\n};', start);
  const tenant = /const TENANT = '([^']+)'/.exec(source)?.[1];
  if (start < 0 || end < 0 || tenant === undefined) throw new Error('the photo script has no LAYOUT or TENANT to read');
  const layout = source.slice(start, end);
  const keys = [
    ...[...layout.matchAll(/^ {2}'([A-Z]+ \/[^']*)':/gm)].map((m) => m[1]!),
    ...[...layout.matchAll(/^ {2}\[`([A-Z]+ \/[^`]*)`\]:/gm)].map((m) => m[1]!.replaceAll('${TENANT}', tenant)),
  ];
  if (!keys.includes('GET /api/me')) throw new Error('read no `GET /api/me` in the photo script\'s LAYOUT');
  return keys;
}

describe("a sign-in's example (the owner, 2026-09-29)", () => {
  // The owner: stick with "Username" / "Gebruikersnaam" and fill in "a grey
  // example hint of the formatting/syntax that goes away when clicked, like
  // 'someone@example.com'". Whether a placeholder shows is the browser's to
  // decide, so it is asked of one: its colour before and after focus.
  it('shows someone@example.com in grey, and takes it away when the box is clicked', async () => {
    const flowReads: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-accounts': { google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' } },
      'GET /api/provider-clients': { google: 'deployment' },
    };
    Object.assign(FIXTURES, flowReads);
    try {
      // On Start a migration's Connect, where an account is added since the
      // wizard retired (0153 D5): Google's calendar, through the account.
      const l = await open('/start');
      const next = () => l.page.getByRole('button', { name: 'Next' }).click();
      await l.page.getByLabel('Name').fill('Anna');
      await next();
      await l.page.getByRole('checkbox', { name: /^Google/ }).check();
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      for (const type of ['Email', 'Contacts', 'Files', 'Tasks']) {
        await l.page.getByRole('checkbox', { name: new RegExp(`^${type}`) }).uncheck();
      }
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'Connect your accounts' }).waitFor({ timeout: 10_000 });
      const box = l.page.getByRole('textbox', { name: /^Username/ });
      expect(await box.getAttribute('placeholder')).toBe('someone@example.com');

      const exampleColour = () => box.evaluate((el) => getComputedStyle(el, '::placeholder').color);
      const before = await exampleColour();
      expect(before, 'the example is drawn before the box is clicked').not.toBe('rgba(0, 0, 0, 0)');
      await box.click();
      expect(await exampleColour(), 'the example goes once the box is clicked').toBe('rgba(0, 0, 0, 0)');
      await box.blur();
      expect(await exampleColour(), 'and comes back when it is left empty').toBe(before);
      expectClean(l, "Start a migration's Google sign-in");
      await l.page.close();
    } finally {
      for (const key of Object.keys(flowReads)) delete FIXTURES[key];
    }
  });
});

/**
 * Swap the whole deployment's answer for a platform operator's, and give it
 * back. An operator belongs to no organisation by design (0093 T6/T7), and
 * lands on the access queue at a sign-in.
 */
function asOperator(): () => void {
  const wasMe = FIXTURES['GET /api/me'];
  FIXTURES['GET /api/me'] = {
    userId: 'op-smoke',
    email: 'operator@demo.openmigrate.test',
    // No role: the API names one only beside a current organisation (`routes/me.ts`).
    // The two facts that make this person an operator and not a customer.
    tenants: [],
    operator: true,
    invitations: [],
  };
  // Every screen they CAN open needs an answer, or `apiMisses` catches it and
  // the failure reads as a missing fixture rather than as what it is.
  FIXTURES['GET /api/access-requests'] = { requests: [] };
  FIXTURES['GET /api/support/tenants'] = { tenants: [] };
  // The Alpha's counts, on the queue's line and Support's first screen (0177 §20, D17), as built.
  FIXTURES['GET /api/gifts/operator'] = {
    gifts: [],
    giftsPerPerson: 1,
    allowances: [],
    alpha: { granted: 0, open: 0, openFromGifts: 0, unusedGifts: 0, byOwner: 0, byRecommendation: 0, ownerCeiling: 50, recommendationCeiling: 50 },
  };
  return () => {
    FIXTURES['GET /api/me'] = wasMe;
  };
}

/**
 * THE PERSON THE GATE HAD NEVER SIGNED IN AS.
 *
 * A platform operator belongs to no organisation by design (0093 T6/T7). Every
 * fixture in this file says `operator: false` with one membership, so the suite
 * has only ever walked an ordinary owner's product — and the operator's shipped
 * with six nav entries that each answered
 *
 *     403 { error: 'not_a_member', message: 'No active membership for this tenant' }
 *
 * which `api.ts` reads as a dead session and signs them out. Reported from the
 * OTA instance on 2026-08-31: "I see the full menu, and if I click on any menu
 * items, I switch back to login." Unit tests cover both halves now; this is the
 * one that walks it in a real browser, which is where the report came from.
 */
describe('signed in as a platform operator', () => {
  /** The nav's links, by their visible text. */
  async function navLinks(l: Loaded): Promise<string[]> {
    return l.page.$$eval('nav a', (as) => as.map((a) => (a.textContent ?? '').trim()));
  }

  it('is offered only the screens it can open', async () => {
    const restore = asOperator();
    try {
      const l = await open('/access-requests');
      const links = await navLinks(l);

      // Theirs: the queue they came for, the support surface, and the guides —
      // which call no API at all.
      for (const kept of ['Access requests', 'Support', 'Setup guides']) {
        expect(links, `the nav no longer offers ${kept}`).toContain(kept);
      }
      // And not one of the six that would refuse them. Exact strings: "Setup
      // checklist" and "Setup guides" differ by one word, and a substring
      // match cannot tell them apart. The member's words since 0153 T3 (c).
      for (const hidden of [
        'Migrations',
        'Needs you',
        'Accounts',
        'Help',
        'Setup checklist',
        'Team',
      ]) {
        expect(
          links,
          `the nav offers ${hidden} to somebody with no organisation. Its first\n` +
            'request answers 403 not_a_member, "No active membership for this tenant", which\n' +
            'api.ts reads as a dead session — so the entry is not merely a dead\n' +
            'end, it signs the operator out.',
        ).not.toContain(hidden);
      }
      expectClean(l, 'the access queue as an operator');
      await l.page.close();
    } finally {
      restore();
    }
  });

  it('keeps its session when a typed URL reaches a screen that is not its own', async () => {
    // The nav no longer offers those screens, so reaching one now takes a typed
    // URL — and the session must survive it. This is the half that cannot be
    // proved from the nav: the refusal has to actually happen, and the browser
    // has to still be signed in afterwards.
    const restore = asOperator();
    failures.set('GET /api/migrations', {
      status: 403,
      body: { error: 'not_a_member', message: 'No active membership for this tenant' },
    });
    try {
      const l = await open('/mappings');
      // Give the interceptor every chance to redirect before asserting it did
      // not: `onUnauthorized` sets `location.href` synchronously on the
      // response, so if it fires at all it fires within this settle.
      await l.page.waitForTimeout(1000);
      expect(
        new URL(l.page.url()).pathname,
        'a platform operator was signed out by opening a tenant-scoped screen.\n\n' +
          'They belong to no organisation BY DESIGN, so that 403 is what every\n' +
          'such route answers them — it means "that screen is not yours", never\n' +
          '"your session died".',
      ).not.toContain('/login');
      await l.page.close();
    } finally {
      failures.delete('GET /api/migrations');
      restore();
    }
  });
});

/**
 * THE TEXTS, BROUGHT UP BY A DOOR'S REFUSAL (workplan 0139 T3), in a real
 * browser.
 *
 * While the deployment asks (`OWNPACE_STAGE=alpha` on the API, and no text
 * still a draft), every door that stores somebody's access answers 409
 * `conditions_not_accepted` until they accept the texts. The bundle under test
 * is built as CI and the OTA stack build it, without `VITE_OWNPACE_STAGE`, so
 * it asks nothing on load and waits for nothing (review of 2026-09-29): its
 * pages render as before. What it does do is follow the API: the app's own
 * client reports the refusal, and the acceptance screen comes up at once. The
 * bundle built for the Alpha also asks on load; the web guard holds that
 * (`an-acceptance-before-the-first-connection.unit.test.tsx`).
 *
 * The migrations list's own read stands in for a door here, answering the
 * refusal: the client keys on the answer, not the method, and it is the one
 * request every page of this suite already makes. Once the texts are
 * accepted the screen gives way to the page it was in front of.
 */
describe('signed in by somebody who has not accepted the texts yet', () => {
  const ME = FIXTURES['GET /api/me'];
  const VERSIONS = { alpha: '1.0', privacy: '1.5', terms: '1.5' } as const;
  const documents = (accepted: boolean) =>
    (['alpha', 'privacy', 'terms'] as const).map((document) => ({
      document,
      version: VERSIONS[document],
      accepted,
    }));
  /** Midday in Greenwich: the same day wherever the browser thinks it is. */
  const WHEN = '2026-12-28T12:00:00.000Z';
  /** All three accepted, each with the time the record has. */
  const acceptedAt = (when: string) => documents(true).map((d) => ({ ...d, acceptedAt: when }));
  const REFUSAL = 'Please accept the Alpha conditions, privacy policy and terms.';
  /** The Alpha's facts, as the screen says them above the texts (`acceptance.short.*`; 0189 T6). */
  const IN_SHORT = {
    en: [
      'It is free. Nothing is charged.',
      'We make no backups of our own records. So keep your old account until you have checked what arrived.',
      'The Alpha lasts a few weeks. We mail you at least 7 days before it ends or starts over.',
      'After the Alpha there are new conditions. If you do not accept them, we close your account and erase what we keep 7 days later.',
      'What was copied to your new provider stays there.',
    ],
    nl: [
      'Het is gratis. Er wordt niets in rekening gebracht.',
      'Wij maken geen back-ups van onze eigen gegevens. Houd uw oude account dus aan tot u hebt gecontroleerd wat er is aangekomen.',
      'De Alpha duurt een paar weken. Wij mailen u minstens 7 dagen voordat de Alpha eindigt of opnieuw begint.',
      'Na de Alpha gelden nieuwe voorwaarden. Aanvaardt u die niet, dan sluiten wij uw account en wissen wij 7 dagen later wat wij bewaren.',
      'Wat naar uw nieuwe aanbieder is gekopieerd, blijft daar staan.',
    ],
  } as const;
  const NOT_NOW = {
    en: 'Not now signs you out. Nothing is recorded, and we ask again next time.',
    nl: 'Met Nu niet wordt u afgemeld. Er wordt niets vastgelegd en wij vragen het de volgende keer opnieuw.',
  } as const;

  it('on a phone, in Dutch: the five lines above the texts, what Not now does under the buttons, and nothing wider than the screen (0189 T6)', async () => {
    FIXTURES['GET /api/me'] = { ...(ME as object), acceptance: { due: true, documents: documents(false) } };
    failures.set('GET /api/migrations', {
      status: 409,
      body: {
        error: 'conditions_not_accepted',
        message: REFUSAL,
        messageNl: REFUSAL,
        documents: documents(false).map(({ document, version }) => ({ document, version })),
      },
    });
    let opened: Awaited<ReturnType<typeof open>> | undefined;
    try {
      const l = (opened = await open('/mappings', { locale: 'nl', phone: true }));
      await l.page.getByRole('heading', { level: 1, name: 'Voordat u begint' }).waitFor({ timeout: 15_000 });
      // The tab says the page, in the page's language (workplan 0189 T17, F37). It kept index.html's English line.
      expect(await l.page.title()).toBe('Voordat u begint — Ownpace');
      const short = l.page.getByRole('region', { name: 'In het kort' });
      expect(await short.getByRole('listitem').allInnerTexts()).toEqual(IN_SHORT.nl);
      // The facts are the screen's body text: full size, and dark on white.
      expect(
        await short.getByRole('listitem').evaluateAll((lines) => lines.map((li) => getComputedStyle(li).fontSize)),
        'the five lines are smaller than body text',
      ).toEqual(['16px', '16px', '16px', '16px', '16px']);
      // Above the texts it sums up, and the buttons above what the second one does.
      const y = async (locator: ReturnType<typeof l.page.locator>) => (await locator.boundingBox())!.y;
      expect(await y(short)).toBeLessThan(await y(l.page.locator('ul[aria-label="De teksten om te aanvaarden"]')));
      expect(await y(l.page.getByRole('button', { name: 'Nu niet, afmelden' }))).toBeLessThan(
        await y(l.page.getByText(NOT_NOW.nl)),
      );
      await expectItFitsAPhone(l.page, 'the texts to accept, with the Alpha in five lines');
      expect(
        l.errors.filter((e) => !/status of 409/.test(e)),
        'the acceptance screen raised errors in the browser',
      ).toEqual([]);
    } finally {
      // Closed whatever was found: an open page keeps asking, into the next case's count.
      await opened?.page.close();
      failures.delete('GET /api/migrations');
      FIXTURES['GET /api/me'] = ME;
    }
  });

  it('meets the texts at a refusal, linked in their language, and the page after accepting', async () => {
    FIXTURES['GET /api/me'] = { ...(ME as object), acceptance: { due: true, documents: documents(false) } };
    FIXTURES['POST /api/me/acceptance'] = { written: 3, acceptance: { due: false, documents: acceptedAt(WHEN) } };
    failures.set('GET /api/migrations', {
      status: 409,
      body: {
        error: 'conditions_not_accepted',
        message: REFUSAL,
        messageNl: REFUSAL,
        documents: documents(false).map(({ document, version }) => ({ document, version })),
      },
    });
    try {
      const l = await open('/mappings');
      await l.page.getByRole('heading', { level: 1, name: 'Before you start' }).waitFor({ timeout: 15_000 });

      const links = await l.page.$$eval('ul[aria-label="The texts to accept"] a', (as) =>
        as.map((a) => (a as HTMLAnchorElement).href),
      );
      expect(links).toEqual([
        'https://www.ownpace.eu/alpha.html',
        'https://www.ownpace.eu/privacy.html',
        'https://www.ownpace.eu/terms.html',
      ]);
      expect(await l.page.getByRole('main').count(), 'the screen is not the page\'s main landmark').toBe(1);
      expect(await l.page.getByRole('link', { name: 'Migrations' }).count(), 'the page shows beside the screen').toBe(
        0,
      );
      // The Alpha's facts in five lines, above the texts (workplan 0189 T6).
      expect(await l.page.getByRole('region', { name: 'In short' }).getByRole('listitem').allInnerTexts()).toEqual(IN_SHORT.en);
      expect(await l.page.getByRole('main').innerText()).toContain(NOT_NOW.en);

      failures.delete('GET /api/migrations');
      await l.page.getByRole('button', { name: 'Accept all three' }).click();
      await l.page.getByRole('heading', { level: 1, name: 'Before you start' }).waitFor({
        state: 'detached',
        timeout: 15_000,
      });
      await l.page.getByRole('link', { name: 'Migrations' }).first().waitFor({ timeout: 15_000 });
      // And the yes can be read back: *Privacy and conditions*, by Sign out,
      // says the version and the day of each (workplan 0189 T6, finding F5).
      await l.page.getByRole('link', { name: 'Privacy and conditions' }).click();
      await l.page.getByRole('heading', { level: 1, name: 'Privacy and conditions' }).waitFor({ timeout: 15_000 });
      await l.page.locator('main li p').first().waitFor({ timeout: 15_000 });
      expect(await l.page.locator('main li p').allInnerTexts()).toEqual([
        'You accepted version 1.0 on December 28, 2026.',
        'You accepted version 1.5 on December 28, 2026.',
        'You accepted version 1.5 on December 28, 2026.',
      ]);
      // The refusals themselves are the one thing the browser may log.
      expect(
        l.errors.filter((e) => !/status of 409/.test(e)),
        'the acceptance screen raised errors in the browser',
      ).toEqual([]);
      await l.page.close();
    } finally {
      failures.delete('GET /api/migrations');
      FIXTURES['GET /api/me'] = ME;
      delete FIXTURES['POST /api/me/acceptance'];
    }
  });

  // After the yes, the three texts stood in no menu, and nobody could see
  // what they had accepted or when (workplan 0189 T6, finding F5).
  it('afterwards, Privacy and conditions reads the yes back: each text, its version and the day, in Dutch on a phone', async () => {
    FIXTURES['GET /api/me'] = { ...(ME as object), acceptance: { due: false, documents: acceptedAt(WHEN) } };
    try {
      const l = await open('/conditions', { locale: 'nl', phone: true });
      const page = l.page;
      await page.getByRole('heading', { level: 1, name: 'Privacy en voorwaarden' }).waitFor({ timeout: 15_000 });
      await page.locator('main li p').first().waitFor({ timeout: 15_000 });
      const texts = await page.$$eval('main li', (items) =>
        items.map((li) => [(li.querySelector('a') as HTMLAnchorElement).href, li.querySelector('p')?.textContent ?? null]),
      );
      expect(texts).toEqual([
        ['https://www.ownpace.eu/nl/alpha.html', 'U hebt versie 1.0 aanvaard op 28 december 2026.'],
        ['https://www.ownpace.eu/nl/privacy.html', 'U hebt versie 1.5 aanvaard op 28 december 2026.'],
        ['https://www.ownpace.eu/nl/voorwaarden.html', 'U hebt versie 1.5 aanvaard op 28 december 2026.'],
      ]);
      expect(await page.getByRole('main').innerText()).toContain('Wat u in deze organisatie hebt aanvaard, en wanneer.');
      await expectItFitsAPhone(page, 'Privacy and conditions');
      expectClean(l, 'Privacy and conditions on a phone');
      await page.close();
    } finally {
      FIXTURES['GET /api/me'] = ME;
    }
  });
});

/**
 * THE PAGES A STRANGER OPENS, WITH SOMETHING ON THEM (workplan 0141 T12 (b)).
 *
 * A family member's grant link and their progress link open the two pages of
 * this product whose reader has no account, and who is the least able to say
 * that one is broken. The unit tests draw them with their services mocked, and
 * the policy case below opens them only on a link no fixture knows, so the
 * shipped bundle had only ever drawn their refusal. Here each is opened signed
 * out, on a link the fixtures know, in English and in Dutch, and asked for
 * what its reader must see:
 *
 *  - a grant link: who asks, who asked, the account it reads and where it
 *    goes, the Google button, the line about a chat app's own browser, and the
 *    privacy policy and terms in the reader's language, and below them the
 *    accessibility statement (0145 T9 (b));
 *  - a progress link: where each data type is, and no control but its own
 *    withdrawal and *Report this link*: no field, and no link into the app.
 *    Its only links leave for the site: the privacy policy and the
 *    accessibility statement (the owner, 2026-11-23), under the page's
 *    `Referrer-Policy: no-referrer`, so the link's secret goes nowhere.
 *
 * Each also holds that the page raised nothing in the browser and broke no
 * policy (`open` turns a violation into a console error), and asked the API
 * for its own link, that link's /report and the build stamp only: a
 * stranger's page that called a signed-in route would meet a refusal it could
 * not explain. Then each is opened on a phone, in Dutch, whose words are the
 * longer, and must not scroll sideways (0145 T8 (a), for these two pages).
 *
 * They open the bundle CI and the OTA stack build, without the Alpha
 * (`VITE_OWNPACE_STAGE` unset). The Alpha's build adds `AlphaGoogleLine`, a
 * line and a link to the tester guide, above the Google button; its own unit
 * tests cover its words, and *the Alpha's build on a phone*, below, opens a
 * grant link in that build.
 *
 * They catch a page that does not render, a route that went, a word that left
 * the bundle and a page wider than a phone. They prove nothing about the API,
 * which is absent here; the journey against the real one is T12 (c).
 */
describe('the grant and progress links, opened by the person they were sent to (0141 T12 (b))', () => {
  type Locale = 'en' | 'nl';
  interface LinkPage {
    readonly what: string;
    readonly path: string;
    /** The API paths the page may ask for, the build stamp's apart. */
    readonly asks: readonly string[];
    /**
     * What its reader must find on it, in the words a reader sees (`innerText`:
     * not what CSS hides or a closed fold holds); the first is waited for, as
     * the page's answer.
     */
    readonly says: Readonly<Record<Locale, readonly string[]>>;
    /** Every button on it, in order, by its words. */
    readonly buttons: Readonly<Record<Locale, readonly string[]>>;
    /** Every link on it, as its words and where it goes. */
    readonly links: Readonly<Record<Locale, ReadonlyArray<readonly [string, string]>>>;
    /** Each data type's row, in order: the type, then words its row must say. */
    readonly rows: Readonly<Record<Locale, ReadonlyArray<readonly [string, ...string[]]>>>;
  }

  /** The policy and the terms, in the reader's language (`services/legal-links.ts`). */
  const LEGAL: Readonly<Record<Locale, ReadonlyArray<readonly [string, string]>>> = {
    en: [
      ['Privacy policy', 'https://www.ownpace.eu/privacy.html'], // acceptance.doc.privacy
      ['Terms of service', 'https://www.ownpace.eu/terms.html'], // acceptance.doc.terms
    ],
    nl: [
      ['Privacyverklaring', 'https://www.ownpace.eu/nl/privacy.html'],
      ['Servicevoorwaarden', 'https://www.ownpace.eu/nl/voorwaarden.html'],
    ],
  };
  /** The accessibility statement, at the foot of both pages (0145 T9 (b)). */
  const STATEMENT: Readonly<Record<Locale, readonly [string, string]>> = {
    en: ['Accessibility', 'https://www.ownpace.eu/accessibility.html'], // accessibility.link
    nl: ['Toegankelijkheid', 'https://www.ownpace.eu/nl/toegankelijkheid.html'],
  };
  /** A grant page: the texts a person accepts, then the statement on a line of its own. */
  const GRANT_LINKS: Readonly<Record<Locale, ReadonlyArray<readonly [string, string]>>> = {
    en: [...LEGAL.en, STATEMENT.en],
    nl: [...LEGAL.nl, STATEMENT.nl],
  };
  /** A progress page, on the managed service: the privacy policy, then the statement. */
  const PROGRESS_LINKS: Readonly<Record<Locale, ReadonlyArray<readonly [string, string]>>> = {
    en: [LEGAL.en[0]!, STATEMENT.en],
    nl: [LEGAL.nl[0]!, STATEMENT.nl],
  };
  /** The language switch both pages carry, as `Layout` does (0145 T6). */
  const SWITCH = ['EN', 'NL'] as const;
  /**
   * On a person's own pages, in full words: a target like any other, and a
   * Dutch voice reads a bare *EN* as the word *en* (workplan 0176 T9.7). A
   * migration's own progress page takes the person's sizes with it (§6).
   */
  const LONG_SWITCH = ['English', 'Nederlands'] as const;

  const PAGES: readonly LinkPage[] = [
    {
      what: "a migration's grant link",
      path: `/grant/${GRANT_LINK}`,
      asks: [`/api/grant/${GRANT_LINK}`, `/api/grant/${GRANT_LINK}/report`],
      says: {
        en: [
          'Acme Families is migrating your email, calendar and files to a new provider', // grant.asking
          'Connect your account', // grant.title
          'owner-a@demo.openmigrate.test', // who asked
          'anna@example.com', // from
          'anna@example.org', // to
          'Nextcloud at cloud.example.org', // grant.toWhere
          'You are about to give (read) access to your email: messages, folders and labels and your calendars and their events.', // grant.reads
          // Google does not hold the mail scope to reading, so the box says
          // that Ownpace only reads (0144 T3 (c)).
          'Ownpace only reads.', // grant.readsOnly
          // One thought at a time, and no aside between dashes (workplan 0189 T9).
          'Nobody else sees your password. The organisation does not, and Ownpace does not either.',
          'The permission Google will ask you for:', // grant.scopeIntro
          'Gmail: read, send and permanently delete all your email.', // grant.scope.mail
          'Sign in as anna@example.com.', // grant.signInAs
          "If this page opened inside another app, such as a chat or mail app, use that app's 'Open in browser' option", // grant.inAppBrowser
          'How Ownpace handles your data:', // grant.disclosure
        ],
        nl: [
          'Acme Families migreert uw e-mail, agenda en bestanden naar een nieuwe aanbieder',
          'Verbind uw account',
          'owner-a@demo.openmigrate.test',
          'anna@example.com',
          'anna@example.org',
          'Nextcloud op cloud.example.org',
          'U staat op het punt (lees)toegang te geven tot uw e-mail: berichten, mappen en labels en uw agenda’s en de afspraken daarin.',
          'Ownpace leest alleen.',
          'Niemand anders ziet uw wachtwoord. De organisatie niet, en Ownpace ook niet.',
          'De toestemming die Google u vraagt:',
          'Gmail: al uw e-mail lezen, verzenden en definitief verwijderen.',
          'Log in als anna@example.com.',
          "Is deze pagina geopend in een andere app, zoals een chat- of mailapp? Kies daar 'Openen in browser'",
          'Zo gaat Ownpace met uw gegevens om:',
        ],
      },
      buttons: {
        en: [...SWITCH, 'Report this link', 'Continue with Google'], // linkReport.open, grant.connect
        nl: [...SWITCH, 'Deze link melden', 'Doorgaan met Google'],
      },
      links: GRANT_LINKS,
      rows: { en: [], nl: [] },
    },
    {
      what: "a migration's progress link",
      path: `/view/${VIEW_LINK}`,
      asks: [`/api/view/${VIEW_LINK}`, `/api/view/${VIEW_LINK}/report`],
      says: {
        en: [
          'Acme Families is migrating your email, calendar and files to a new provider.', // view.who, an old link's own
          'Your migration', // view.title, an old link's own
          'You do not have to do anything now. You may close this page.', // view.person.first.nothingToDo
          'Copying is in progress.', // view.state.active
          'The access you gave', // view.grant.title
          'This page refreshes by itself.', // view.refresh.at
          'This page only shows numbers; it holds nothing from your account.', // view.readOnly
        ],
        nl: [
          'Acme Families migreert uw e-mail, agenda en bestanden naar een nieuwe aanbieder.',
          'Uw migratie',
          'U hoeft nu niets te doen. U mag deze pagina sluiten.',
          'Het kopiëren is bezig.',
          'De toegang die u gaf',
          'Deze pagina ververst vanzelf.',
          'Deze pagina toont alleen aantallen. Er staat niets uit uw account op.',
        ],
      },
      buttons: {
        en: [...LONG_SWITCH, 'Stop copying', 'Report this link'], // view.grant.withdraw
        nl: [...LONG_SWITCH, 'Kopiëren stoppen', 'Deze link melden'],
      },
      links: PROGRESS_LINKS,
      rows: {
        en: [
          ['email', 'Email', 'Being copied', '4,211 of ~5,000'], // domain.email, view.person.stage.copying
          ['calendar', 'Calendar', 'Copied, and kept up to date'], // view.person.stage.kept_in_step
        ],
        nl: [
          ['email', 'E-mail', 'Wordt gekopieerd', '4.211 van ~5.000'],
          ['calendar', 'Agenda', 'Gekopieerd, en wordt bijgehouden'],
        ],
      },
    },
    {
      what: "a person's progress link",
      path: `/view/${PERSON_VIEW_LINK}`,
      asks: [`/api/view/${PERSON_VIEW_LINK}`, `/api/view/${PERSON_VIEW_LINK}/report`],
      says: {
        en: [
          // What was asked, and no more: this person's migrations copy mail (workplan 0189 T7, f).
          'Acme Families copies your email to a new provider. This page shows how far that is.', // view.person.whoWhat
          'Ownpace reads this Google account for the copying above. You allowed that when Acme Families asked.', // view.person.grant.body
          'How far is the copying?', // view.person.title
          'You do not have to do anything now. You may close this page.', // view.person.first.nothingToDo
          'Your Google account', // view.person.account.only
          'Google to Soverin', // view.person.route
          'Google to Nextcloud',
          'Nothing has been copied yet.', // view.notStarted
          'The access you gave',
          'Copying is in progress.', // view.state.active
          'This page refreshes by itself.', // view.refresh.at
          'This page only shows numbers; it holds nothing from your account.', // view.readOnly
        ],
        nl: [
          'Acme Families kopieert uw e-mail naar een nieuwe aanbieder. Op deze pagina ziet u hoe ver dat is.',
          'Ownpace leest dit Google-account voor het kopiëren hierboven. Dat stond u toe toen Acme Families het vroeg.',
          'Hoe ver is het kopiëren?',
          'U hoeft nu niets te doen. U mag deze pagina sluiten.',
          'Uw Google-account',
          'Google naar Soverin',
          'Google naar Nextcloud',
          'Er is nog niets gekopieerd.',
          'De toegang die u gaf',
          'Het kopiëren is bezig.',
          'Deze pagina ververst vanzelf.',
          'Deze pagina toont alleen aantallen. Er staat niets uit uw account op.',
        ],
      },
      buttons: {
        en: [...LONG_SWITCH, 'Stop copying', 'Report this link'],
        nl: [...LONG_SWITCH, 'Kopiëren stoppen', 'Deze link melden'],
      },
      links: PROGRESS_LINKS,
      rows: {
        en: [['email', 'Email', 'Being copied', '4,211 of ~5,000']],
        nl: [['email', 'E-mail', 'Wordt gekopieerd', '4.211 van ~5.000']],
      },
    },
  ];

  /** Open a link signed out, as its reader does, and wait for the page's answer. */
  async function openLink(p: LinkPage, locale: Locale, phone = false): Promise<Loaded> {
    const l = await open(p.path, { signedIn: false, locale, phone });
    await l.page.getByText(p.says[locale][0]!).first().waitFor({ timeout: 15_000 });
    return l;
  }

  for (const p of PAGES) {
    for (const locale of ['en', 'nl'] as const) {
      it(`opens ${p.what} in ${locale === 'en' ? 'English' : 'Dutch'}, with what its reader must see`, async () => {
        const before = apiHits.length;
        const missesBefore = apiMisses.length;
        const l = await openLink(p, locale);

        expect(new URL(l.page.url()).pathname, `${p.what} sent its reader away`).toBe(p.path);
        expect(await l.page.getAttribute('html', 'lang')).toBe(locale);
        const text = await l.page.innerText('body');
        for (const words of p.says[locale]) expect(text, `${p.what} does not say it`).toContain(words);

        const buttons = await l.page.$$eval('button', (bs) => bs.map((b) => (b.textContent ?? '').trim()));
        expect(buttons, `the controls on ${p.what}`).toEqual(p.buttons[locale]);
        expect(await l.page.locator('input, textarea, select').count(), `a field on ${p.what}`).toBe(0);
        const links = await l.page.$$eval('a[href]', (as) =>
          as.map((a) => [(a.textContent ?? '').trim(), (a as HTMLAnchorElement).href]),
        );
        expect(links, `the links on ${p.what}`).toEqual(p.links[locale]);
        const rows = await l.page.$$eval('[data-domain]', (rs) =>
          rs.map((r) => [(r as HTMLElement).dataset.domain ?? '', r.textContent ?? ''] as const),
        );
        expect(rows.map(([domain]) => domain), `the data types on ${p.what}`).toEqual(
          p.rows[locale].map(([domain]) => domain),
        );
        p.rows[locale].forEach(([domain, ...words], i) => {
          for (const w of words) expect(rows[i]![1], `the ${domain} row on ${p.what}`).toContain(w);
        });

        const asked = [...new Set(apiHits.slice(before))].filter((path) => path !== '/api/version').sort();
        expect(asked, `what ${p.what} asked the API for`).toEqual([...p.asks].sort());
        expect(apiMisses.slice(missesBefore), `${p.what} called endpoints with no fixture`).toEqual([]);
        expectClean(l, `${p.what} (${locale})`);
        await l.page.close();
      });
    }
  }

  for (const p of PAGES) {
    it(`opens ${p.what} on a phone, in Dutch, without scrolling sideways (0145 T8 (a))`, async () => {
      const l = await openLink(p, 'nl', true);
      await expectItFitsAPhone(l.page, p.what);
      expectClean(l, `${p.what} on a phone`);
      await l.page.close();
    });
  }
});

/**
 * A PERSON'S LINK, ONE THING AT A TIME (workplan 0176 T1, §5, §16): walked as
 * its reader walks it, from the first screen to the provider's button, in both
 * languages, on a phone of 390 pixels and on one of 320, which is what 200%
 * zoom lays out on a window of 640. Each screen has one `h1`, says which step
 * it is in words, carries the controls it should and no others, and fits; and
 * the whole walk asks the API for the link, its report and the build stamp,
 * and nothing else: a step is a place in the page, not a request.
 */
type WalkLocale = 'en' | 'nl';
interface WalkScreen {
  readonly h1: Readonly<Record<WalkLocale, string>>;
  readonly step: Readonly<Record<WalkLocale, string>>;
  /** What its reader must find on it, in the words a reader sees. */
  readonly says: Readonly<Record<WalkLocale, readonly string[]>>;
  /** Every button on it, in order, by its words. */
  readonly buttons: Readonly<Record<WalkLocale, readonly string[]>>;
  /** The button that leads on, pressed once the screen is read; none on the last. */
  readonly next?: Readonly<Record<WalkLocale, string>>;
}

const ASKED_BY = 'owner-a@demo.openmigrate.test';
const PERSON_LINK_WALK: readonly WalkScreen[] = [
  {
    h1: { en: `${ASKED_BY} asks for your permission`, nl: `${ASKED_BY} vraagt uw toestemming` }, // grant.person.title
    step: { en: 'Step 1 of 5', nl: 'Stap 1 van 5' }, // grant.step
    says: {
      en: [
        'This page is from Ownpace, the service that makes the copy.', // grant.person.ownpace
        'Sender', // grant.person.sender
        // An English list takes the serial comma, as every list the app joins (`formatList`, 0145 T6).
        `${ASKED_BY} wants to copy your email, calendar, and files. The next screen shows from where and to where.`, // grant.person.whatMany
        'Everything also stays in Google.', // grant.person.fact.stays
        'Ownpace only makes a copy. It does not delete or change anything there. You can stop it whenever you like.', // grant.person.fact.reads
        'There is no hurry. You can do this until', // grant.person.fact.noHurry
        `Did ${ASKED_BY} tell you about this link themselves?`, // grant.person.told
      ],
      nl: [
        'Deze pagina is van Ownpace, de dienst die de kopie maakt.',
        'Afzender',
        `${ASKED_BY} wil uw e-mail, agenda en bestanden kopiëren. Op het volgende scherm staat waarvandaan en waarnaartoe.`,
        'Alles blijft ook in Google staan.',
        'Ownpace maakt alleen een kopie. Het verwijdert en wijzigt daar niets. Stoppen kan altijd.',
        'Er is geen haast. Dit kan tot',
        `Heeft ${ASKED_BY} u zelf over deze link verteld?`,
      ],
    },
    buttons: {
      en: ['English', 'Nederlands', 'Yes, that is right', 'No, not yet', 'Report this link'],
      nl: ['English', 'Nederlands', 'Ja, dat klopt', 'Nee, nog niet', 'Deze link melden'],
    },
    next: { en: 'Yes, that is right', nl: 'Ja, dat klopt' },
  },
  {
    h1: { en: 'Your accounts', nl: 'Uw accounts' }, // grant.person.accounts.title
    step: { en: 'Step 2 of 5', nl: 'Stap 2 van 5' },
    says: {
      en: [
        'The accounts your data is copied from', // grant.group.from
        'To anna@soverin.example, Soverin: your email: messages, folders and labels.', // grant.person.migration
        'To anna@example.org, Nextcloud at cloud.example.org: your calendars and their events.',
        'Waiting', // grant.state.waiting
      ],
      nl: [
        'De accounts waaruit uw gegevens worden gekopieerd',
        'Naar anna@soverin.example, Soverin: uw e-mail: berichten, mappen en labels.',
        'Naar anna@example.org, Nextcloud op cloud.example.org: uw agenda’s en de afspraken daarin.',
        'Nog niet verbonden',
      ],
    },
    buttons: {
      en: ['English', 'Nederlands', 'Connect anna@example.com', 'Connect anna.files@example.com', 'Back', 'Report this link'],
      nl: ['English', 'Nederlands', 'anna@example.com verbinden', 'anna.files@example.com verbinden', 'Terug', 'Deze link melden'],
    },
    next: { en: 'Connect anna@example.com', nl: 'anna@example.com verbinden' },
  },
  {
    h1: { en: 'Have this ready', nl: 'Leg dit klaar' }, // grant.person.ready.title
    step: { en: 'Step 3 of 5', nl: 'Stap 3 van 5' },
    says: {
      en: [
        'The address anna@example.com.', // grant.person.ready.address
        'The password of your Google account.', // grant.person.ready.password
        `You type it only on Google’s own page. Ownpace never sees it. ${ASKED_BY} does not either.`, // grant.person.ready.typeIt
        'Your phone. Google may send a code to it.', // grant.person.ready.phone
        `Give that code to nobody. Not to ${ASKED_BY} either.`, // grant.person.ready.code
        `If you do not know the password, stop here and do this together with ${ASKED_BY}.`, // grant.person.ready.unknownPassword
        "If this page opened inside another app, such as a chat or mail app, use that app's 'Open in browser' option", // grant.inAppBrowser
      ],
      nl: [
        'Het adres anna@example.com.',
        'Het wachtwoord van uw Google-account.',
        `U typt het alleen op de pagina van Google zelf. Ownpace ziet het nooit. ${ASKED_BY} ook niet.`,
        'Uw telefoon. Google kan daar een code naartoe sturen.',
        `Geef die code aan niemand. Ook niet aan ${ASKED_BY}.`,
        `Weet u het wachtwoord niet? Stop dan hier, en doe dit samen met ${ASKED_BY}.`,
        "Is deze pagina geopend in een andere app, zoals een chat- of mailapp? Kies daar 'Openen in browser'",
      ],
    },
    buttons: {
      en: ['English', 'Nederlands', 'Next', 'Back', 'Report this link'],
      nl: ['English', 'Nederlands', 'Verder', 'Terug', 'Deze link melden'],
    },
    next: { en: 'Next', nl: 'Verder' },
  },
  {
    h1: { en: 'What you will see at Google', nl: 'Dit ziet u straks bij Google' }, // grant.person.see.title
    step: { en: 'Step 4 of 5', nl: 'Stap 4 van 5' },
    says: {
      en: [
        'To anna@soverin.example, Soverin: your email: messages, folders and labels.',
        'Google asks you to sign in.', // grant.person.see.signIn
        'Sign in as anna@example.com.', // grant.signInAs
        'Gmail: read, send and permanently delete all your email.', // grant.scope.mail
        'Google’s words are broader than what Ownpace does. Ownpace only reads. It sends nothing and deletes nothing.', // grant.person.see.broader
        'Make sure everything Ownpace asks for is ticked.', // grant.person.see.ticks
        'You can stop this at any time, on the page you get afterwards.', // grant.person.see.stop
        'This link works until', // grant.until
        'After you press the button you have 10 minutes to sign in at Google.', // grant.person.see.minutes
        'How Ownpace handles your data:', // grant.disclosure
        'The next step is on Google’s own page.', // grant.person.see.next
      ],
      nl: [
        'Naar anna@soverin.example, Soverin: uw e-mail: berichten, mappen en labels.',
        'Google vraagt u in te loggen.',
        'Log in als anna@example.com.',
        'Gmail: al uw e-mail lezen, verzenden en definitief verwijderen.',
        'Google beschrijft het ruimer dan wat Ownpace doet. Ownpace leest alleen. Het verzendt niets en verwijdert niets.',
        'Zorg dat alles wat Ownpace vraagt een vinkje heeft.',
        'U kunt dit altijd weer stoppen, op de pagina die u hierna krijgt.',
        'Deze link werkt tot',
        'Na de knop hebt u 10 minuten om bij Google in te loggen.',
        'Zo gaat Ownpace met uw gegevens om:',
        'De volgende stap doet u op de pagina van Google zelf.',
      ],
    },
    buttons: {
      en: ['English', 'Nederlands', 'Sign in with Google', 'No, rather not', 'Back', 'Report this link'],
      nl: ['English', 'Nederlands', 'Inloggen met Google', 'Nee, liever niet', 'Terug', 'Deze link melden'],
    },
  },
];

describe("a person's link, walked one thing at a time (0176 T1)", () => {
  for (const locale of ['en', 'nl'] as const) {
    for (const narrow of [false, true]) {
      const width = narrow ? 320 : 390;
      it(`walks it in ${locale === 'en' ? 'English' : 'Dutch'} at ${width} pixels, from the first screen to Google's button`, async () => {
        const before = apiHits.length;
        const missesBefore = apiMisses.length;
        const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale, phone: !narrow, narrow });
        for (const screen of PERSON_LINK_WALK) {
          const what = `${screen.h1.en} (${locale}, ${width})`;
          await l.page.getByRole('heading', { level: 1, name: screen.h1[locale] }).waitFor({ timeout: 15_000 });
          expect(await l.page.locator('h1').count(), `the h1s on ${what}`).toBe(1);
          expect(await l.page.title(), `the tab on ${what}`).toBe(`${screen.h1[locale]} — Ownpace`);
          const text = await l.page.innerText('body');
          expect(text, `${what} does not say its step`).toContain(screen.step[locale]);
          for (const words of screen.says[locale]) expect(text, `${what} does not say it`).toContain(words);
          const buttons = await l.page.$$eval('button', (bs) => bs.map((b) => (b.textContent ?? '').trim()));
          expect(buttons, `the controls on ${what}`).toEqual(screen.buttons[locale]);
          await expectItFitsAPhone(l.page, what, width);
          if (screen.next) await l.page.getByRole('button', { name: screen.next[locale], exact: true }).click();
        }
        expect(new URL(l.page.url()).pathname, 'the walk left the page').toBe(`/grant/${PERSON_GRANT_LINK}`);
        const asked = [...new Set(apiHits.slice(before))].filter((path) => path !== '/api/version').sort();
        expect(asked, 'what the walk asked the API for').toEqual(
          [`/api/grant/${PERSON_GRANT_LINK}`, `/api/grant/${PERSON_GRANT_LINK}/report`].sort(),
        );
        expect(apiMisses.slice(missesBefore), 'the walk called endpoints with no fixture').toEqual([]);
        expectClean(l, `a person's link walked in ${locale} at ${width}`);
        await l.page.close();
      });
    }
  }

  it("goes one step back with the browser's Back, and No, not yet asks nothing of the API", async () => {
    const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale: 'en', phone: true });
    await l.page.getByRole('heading', { level: 1, name: PERSON_LINK_WALK[0]!.h1.en }).waitFor({ timeout: 15_000 });
    const before = apiHits.length;
    await l.page.getByRole('button', { name: 'No, not yet', exact: true }).click();
    await l.page.getByRole('heading', { level: 1, name: 'Then wait a moment' }).waitFor({ timeout: 10_000 });
    expect(apiHits.slice(before), 'what No, not yet asked for').toEqual([]);
    await l.page.goBack();
    await l.page.getByRole('heading', { level: 1, name: PERSON_LINK_WALK[0]!.h1.en }).waitFor({ timeout: 10_000 });
    await l.page.getByRole('button', { name: 'Yes, that is right', exact: true }).click();
    await l.page.getByRole('heading', { level: 1, name: 'Your accounts' }).waitFor({ timeout: 10_000 });
    await l.page.goBack();
    await l.page.getByRole('heading', { level: 1, name: PERSON_LINK_WALK[0]!.h1.en }).waitFor({ timeout: 10_000 });
    expect(new URL(l.page.url()).pathname).toBe(`/grant/${PERSON_GRANT_LINK}`);
    expectClean(l, "a person's link, back and not yet");
    await l.page.close();
  });
});

/**
 * NOTHING SMALL ON A PERSON'S PAGES (workplan 0176 T9, §13), asked of the
 * browser rather than read off a class name: a class can say `text-sm` and
 * draw 18 pixels, or the other way round.
 *
 * - no visible text under 16 pixels, and a sentence at 18;
 * - a sentence at 7 to 1 or better against what it sits on, other text at 4.5;
 * - every target that stands alone at least 44 by 44, a link inside a sentence
 *   apart (criterion 2.5.8 exempts it); a main button at least 60 pixels high
 *   and as wide as the column; two answers to one question of one size;
 * - an outlined control's edge, and a filled one's fill, at 3 to 1 or better
 *   (criterion 1.4.11);
 * - the focus drawn as an outline of 2 pixels at least.
 *
 * Every fold is opened first, so what it holds is measured too.
 */
async function smallThings(page: Page): Promise<string[]> {
  await openEveryFold(page);
  // A keyboard's focus, so the focus is drawn as a reader with a keyboard sees it.
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    const problems: string[] = [];
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    /** Any colour the browser computed, as sRGB and alpha: a canvas reads oklch() too. */
    const rgba = (css: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const luminance = ([r, g, b]: readonly number[]): number => {
      const [lr = 0, lg = 0, lb = 0] = [r ?? 0, g ?? 0, b ?? 0].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
    };
    const ratio = (a: readonly number[], b: readonly number[]): number => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
      return (hi + 0.05) / (lo + 0.05);
    };
    /** What an element sits on: the first background behind it that is drawn. */
    const behind = (el: Element | null): readonly number[] => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor);
        if (c[3] > 0.5) return c;
      }
      return [255, 255, 255, 1];
    };
    const shown = (el: Element): boolean => {
      const box = el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return false;
      const s = getComputedStyle(el);
      return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
    };
    const named = (el: Element): string =>
      ((el.textContent ?? '').trim() || el.getAttribute('aria-label') || el.tagName).replace(/\s+/g, ' ').slice(0, 50);

    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg, script, style, [aria-hidden="true"]')) continue;
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('')
        .trim();
      if (own === '' || !shown(el)) continue;
      const s = getComputedStyle(el);
      const size = parseFloat(s.fontSize);
      const sentence = /[.?!:]$/.test(own);
      const label = own.replace(/\s+/g, ' ').slice(0, 50);
      if (size < 16) problems.push(`${size}px text: ${label}`);
      else if (sentence && size < 18) problems.push(`a ${size}px sentence: ${label}`);
      const contrast = ratio(rgba(s.color), behind(el));
      if (contrast < (sentence ? 7 : 4.5)) problems.push(`${contrast.toFixed(2)} to 1: ${label}`);
    }

    for (const el of document.querySelectorAll('button, a[href], summary, input:not([type="hidden"]), select, textarea')) {
      if (!shown(el)) continue;
      if (el.tagName === 'A') {
        // A link inside a sentence is exempt; one beside only other links and dots stands alone.
        const block = el.closest('p, li, dd');
        const around = block
          ? [...block.childNodes]
              .filter((n) => n !== el && !(n instanceof Element && (n.tagName === 'A' || n.querySelector('a'))))
              .map((n) => n.textContent ?? '')
              .join('')
              .replace(/[\s·]/g, '')
          : '';
        if (around !== '') continue;
      }
      const box = el.getBoundingClientRect();
      if (box.width < 44 || box.height < 44) problems.push(`a ${Math.round(box.width)} by ${Math.round(box.height)} target: ${named(el)}`);
      if (el.matches('[data-main]')) {
        const main = el.closest('main');
        const m = main ? getComputedStyle(main) : null;
        const column = main && m ? main.clientWidth - parseFloat(m.paddingLeft) - parseFloat(m.paddingRight) : 0;
        if (box.height < 60) problems.push(`a main button ${Math.round(box.height)} pixels high: ${named(el)}`);
        if (box.width < column - 1) problems.push(`a main button ${Math.round(box.width)} of ${Math.round(column)} pixels wide: ${named(el)}`);
      }
      const s = getComputedStyle(el);
      const fill = rgba(s.backgroundColor);
      const under = behind(el.parentElement);
      if (fill[3] > 0.5 && ratio(fill, under) >= 1.1) {
        if (ratio(fill, under) < 3) problems.push(`a fill at ${ratio(fill, under).toFixed(2)} to 1: ${named(el)}`);
      } else if (parseFloat(s.borderTopWidth) >= 1) {
        const edge = rgba(s.borderTopColor);
        if (edge[3] > 0.5 && ratio(edge, under) < 3) problems.push(`an edge at ${ratio(edge, under).toFixed(2)} to 1: ${named(el)}`);
      }
    }

    for (const group of document.querySelectorAll('[data-answers]')) {
      const boxes = [...group.querySelectorAll('button')].filter(shown).map((b) => b.getBoundingClientRect());
      const first = boxes[0];
      if (first && boxes.some((b) => Math.abs(b.width - first.width) > 0.5 || Math.abs(b.height - first.height) > 0.5)) {
        problems.push(`two answers of different sizes: ${named(group)}`);
      }
    }

    const focused = document.activeElement;
    if (focused && focused !== document.body) {
      const s = getComputedStyle(focused);
      if (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2) problems.push(`no focus outline on ${named(focused)}`);
    }
    return problems;
  });
}

describe("nothing small on a person's pages (0176 T9)", () => {
  for (const narrow of [false, true]) {
    const width = narrow ? 320 : 390;

    it(`a person's link page, at each step, in Dutch at ${width} pixels`, async () => {
      const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      await l.page.locator('h1').first().waitFor({ timeout: 15_000 });
      await l.page.waitForLoadState('networkidle');
      for (const [i, screen] of PERSON_LINK_WALK.entries()) {
        if (i > 0) {
          await l.page.getByRole('button', { name: PERSON_LINK_WALK[i - 1]!.next!.nl, exact: true }).click();
          await l.page.getByRole('heading', { level: 1, name: screen.h1.nl }).waitFor({ timeout: 10_000 });
        }
        expect(await smallThings(l.page), `small or pale on ${screen.h1.en} at ${width}`).toEqual([]);
      }
      expectClean(l, `a person's link page measured at ${width}`);
      await l.page.close();
    });

    it(`a person's progress page, and its stop's own screen, in Dutch at ${width} pixels`, async () => {
      const l = await open(`/view/${PERSON_VIEW_LINK}`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      await l.page.locator('h1').first().waitFor({ timeout: 15_000 });
      await l.page.waitForLoadState('networkidle');
      expect(await smallThings(l.page), `small or pale on the progress page at ${width}`).toEqual([]);
      await l.page.getByRole('button', { name: 'Kopiëren stoppen', exact: true }).click();
      await l.page.getByRole('heading', { level: 1, name: 'Kopiëren uit uw Google-account stoppen?' }).waitFor({ timeout: 10_000 });
      expect(await smallThings(l.page), `small or pale on the stop's screen at ${width}`).toEqual([]);
      await expectItFitsAPhone(l.page, `the stop's screen at ${width}`, width);
      expectClean(l, `a person's progress page measured at ${width}`);
      await l.page.close();
    });
  }
});

/**
 * WHERE A SIGN-IN THROUGH A LINK LANDS (workplan 0189 T15, finding F24).
 *
 * A relative who signed in at their provider ended on a page of the API's
 * own. With a link of a real link's shape it lay 576 pixels wide on a phone
 * of 390, and it answered once: pull to refresh, and it said the sign-in
 * could not be finished. The sign-in now ends on the person's own page, or
 * back on their link while an account is left on it. This holds both, on a
 * phone at 390 and at 320 pixels, in Dutch:
 *
 *  - their own page has the thanks above its title, shows its own address
 *    for keeping, and stays as wide as the phone though that address has no
 *    hyphen to break at;
 *  - asked again, as a pull to refresh asks, it answers the same page;
 *  - *Link kopiëren* answers on the page, whichever way the browser took it;
 *  - under *De toegang die u gaf* it says what the permission allows;
 *  - back on the link, the accounts' screen says which account is connected
 *    and that one is left, with a long address that breaks.
 */
describe('where a sign-in through a link lands, on a phone, in Dutch (0189 T15)', () => {
  for (const narrow of [false, true]) {
    const width = narrow ? 320 : 390;

    it(`the person's own page, with the thanks on top, at ${width} pixels, and asked again`, async () => {
      const l = await open(`/view/${LANDED_VIEW_LINK}`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      const { page } = l;
      const thanks = page.locator('[data-thanks]');
      for (const asked of ['first', 'again'] as const) {
        if (asked === 'again') await page.reload({ waitUntil: 'networkidle' });
        await thanks.getByText('Dank u, het is gelukt', { exact: true }).waitFor({ timeout: 15_000 });
        await thanks.getByText('Uw account is verbonden.', { exact: true }).waitFor({ timeout: 5_000 });
        await thanks.getByText('Dit is uw eigen pagina. Bewaar het adres.', { exact: true }).waitFor({ timeout: 5_000 });
        // On top: the thanks ends where the title begins, or above it.
        const title = page.getByRole('heading', { level: 1, name: 'Hoe ver is het kopiëren?' });
        const [box, h1] = [await thanks.boundingBox(), await title.boundingBox()];
        expect(box!.y + box!.height, `the thanks is above the title (${asked})`).toBeLessThanOrEqual(h1!.y);
        // The address it tells them to keep is this page's own, and breaks.
        expect(await thanks.locator('[data-own-address]').textContent()).toBe(page.url());
        await expectItFitsAPhone(page, `the page a sign-in lands on at ${width} (${asked})`, width);
      }
      expect(await smallThings(page), `small or pale on the page a sign-in lands on at ${width}`).toEqual([]);

      // What the permission allows, for as long as the grant stands.
      await page
        .getByText(
          'Ownpace leest alleen. Aan uw kant wordt nooit iets verwijderd of gewijzigd. De toestemming die Google heeft vastgelegd, staat ook wijzigingen toe. Ownpace brengt er geen aan.',
          { exact: true },
        )
        .waitFor({ timeout: 5_000 });

      // The button answers on the page: copied, or selected for the phone's own Copy.
      await thanks.getByRole('button', { name: 'Link kopiëren', exact: true }).click();
      await expect
        .poll(async () => (await thanks.locator('[data-copy-status]').textContent()) ?? '', { timeout: 5_000 })
        .toMatch(/^(Gekopieerd\.|Deze browser stond kopiëren niet toe\. De link is geselecteerd\. Kopieer hem vanaf daar\.)$/);
      await expectItFitsAPhone(page, `the page a sign-in lands on at ${width}, after Copy link`, width);
      expectClean(l, `the page a sign-in lands on at ${width}`);
      await page.close();
    });

    it(`back on the link with one account left, at ${width} pixels`, async () => {
      const l = await open(`/grant/${BACK_ON_THE_LINK}`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      const { page } = l;
      await page.getByRole('heading', { level: 1, name: 'Uw accounts' }).waitFor({ timeout: 15_000 });
      const thanks = page.locator('[data-thanks]');
      expect(await thanks.textContent()).toBe(`Dank u, ${LONG_ADDRESS} is verbonden. Er is nog één account.`);
      // Above the accounts it is about.
      const [box, card] = [await thanks.boundingBox(), await page.locator('[data-card-role]').first().boundingBox()];
      expect(box!.y + box!.height, 'the thanks is above the accounts').toBeLessThanOrEqual(card!.y);
      await page.getByRole('button', { name: 'anna.files@example.com verbinden', exact: true }).waitFor({ timeout: 5_000 });
      await expectItFitsAPhone(page, `back on the link at ${width}`, width);
      expect(await smallThings(page), `small or pale back on the link at ${width}`).toEqual([]);
      expectClean(l, `back on the link at ${width}`);
      await page.close();
    });
  }
});

/**
 * ONE LINK THAT ASKS AND THEN SHOWS, on a phone, in Dutch (workplan 0176 T4,
 * §8 and §16): at 390 pixels and at 320, which is what 200% zoom lays out.
 *
 *  - while an account waits, the one address shows the steps that ask, with
 *    the way to how far the copying is;
 *  - that page says one account is not connected yet, with the way back;
 *  - once nothing waits, the same kind of link is the person's page, and it
 *    asks the door that asks nothing at all.
 */
describe('one link that asks and then shows, on a phone, in Dutch (0176 T4)', () => {
  for (const narrow of [false, true]) {
    const width = narrow ? 320 : 390;

    it(`asks while an account waits, shows the copying, and goes back, at ${width} pixels`, async () => {
      const before = apiHits.length;
      const missesBefore = apiMisses.length;
      const l = await open(`/link/${ONE_LINK_ASKS}`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      const { page } = l;
      // One account is connected already, so it opens on the accounts.
      await page.getByRole('heading', { level: 1, name: 'Uw accounts' }).waitFor({ timeout: 15_000 });
      await page.getByRole('button', { name: 'anna.files@example.com verbinden', exact: true }).waitFor({ timeout: 5_000 });
      expect(new URL(page.url()).pathname).toBe(`/link/${ONE_LINK_ASKS}`);
      await expectItFitsAPhone(page, `the one link while it asks at ${width}`, width);
      expect(await smallThings(page), `small or pale on the one link while it asks at ${width}`).toEqual([]);

      // The way to how far the copying is, on the steps.
      await page.getByRole('link', { name: 'Bekijk hoe ver het kopiëren is', exact: true }).click();
      await page.getByRole('heading', { level: 1, name: 'Hoe ver is het kopiëren?' }).waitFor({ timeout: 15_000 });
      expect(new URL(page.url()).pathname).toBe(`/link/${ONE_LINK_ASKS}/progress`);
      const waits = page.locator('[data-to-asking]');
      await waits.getByText('1 account is nog niet verbonden.', { exact: true }).waitFor({ timeout: 5_000 });
      await expectItFitsAPhone(page, `the one link's progress with one account waiting at ${width}`, width);
      expect(await smallThings(page), `small or pale on the one link's progress at ${width}`).toEqual([]);

      // And the way back to the account that waits: a press of a person's size.
      const back = waits.getByRole('link', { name: 'Nu verbinden', exact: true });
      const press = await back.boundingBox();
      expect(press!.height, 'the way back is a press of sixty pixels').toBeGreaterThanOrEqual(60);
      await back.click();
      await page.getByRole('heading', { level: 1, name: 'Uw accounts' }).waitFor({ timeout: 15_000 });
      expect(new URL(page.url()).pathname).toBe(`/link/${ONE_LINK_ASKS}`);

      const asked = [...new Set(apiHits.slice(before))].filter((path) => path !== '/api/version').sort();
      expect(asked, 'what the one link asked the API for').toEqual(
        [
          `/api/view/${ONE_LINK_ASKS}`,
          `/api/view/${ONE_LINK_ASKS}/report`,
          `/api/grant/${ONE_LINK_ASKS}`,
          `/api/grant/${ONE_LINK_ASKS}/report`,
        ].sort(),
      );
      expect(apiMisses.slice(missesBefore), 'the one link called endpoints with no fixture').toEqual([]);
      expectClean(l, `the one link while it asks at ${width}`);
      await page.close();
    });

    it(`is the person's page once nothing waits, and asks the door that asks nothing, at ${width} pixels`, async () => {
      const before = apiHits.length;
      const missesBefore = apiMisses.length;
      const l = await open(`/link/${ONE_LINK_SHOWS}`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      const { page } = l;
      await page.getByRole('heading', { level: 1, name: 'Hoe ver is het kopiëren?' }).waitFor({ timeout: 15_000 });
      expect(await page.locator('h1').count(), 'the h1s on the one link once nothing waits').toBe(1);
      expect(await page.locator('[data-to-asking]').count(), 'it says nothing waits').toBe(0);
      expect(await page.locator('[data-step]').count(), 'no step that asks').toBe(0);
      await expectItFitsAPhone(page, `the one link once nothing waits at ${width}`, width);
      expect(await smallThings(page), `small or pale on the one link once nothing waits at ${width}`).toEqual([]);
      const asked = [...new Set(apiHits.slice(before))].filter((path) => path !== '/api/version').sort();
      expect(asked, 'what the one link asked the API for once nothing waits').toEqual(
        [`/api/view/${ONE_LINK_SHOWS}`, `/api/view/${ONE_LINK_SHOWS}/report`].sort(),
      );
      expect(apiMisses.slice(missesBefore), 'the one link called endpoints with no fixture').toEqual([]);
      expectClean(l, `the one link once nothing waits at ${width}`);
      await page.close();
    });
  }
});

/**
 * ASKING AGAIN, ON THE SAME LINK (workplan 0176 T4, §8.4), on a phone, in
 * Dutch, at 390 pixels and at 320:
 *
 *  - a connection that stopped by itself: the person's page says so, that it
 *    is mended there, and has the press to it; the steps then say what
 *    happened, with an address too long for the phone that breaks;
 *  - a member's page: the three presses beside a person's link fit, and
 *    *Opnieuw vragen* says what to tell the person.
 */
describe('asking again on the same link, on a phone, in Dutch (0176 §8.4)', () => {
  for (const narrow of [false, true]) {
    const width = narrow ? 320 : 390;

    it(`a connection that stopped by itself is mended on the person's own page, at ${width} pixels`, async () => {
      const missesBefore = apiMisses.length;
      const l = await open(`/link/${ONE_LINK_ENDED}/progress`, { signedIn: false, locale: 'nl', phone: !narrow, narrow });
      const { page } = l;
      await page.getByRole('heading', { level: 1, name: 'Hoe ver is het kopiëren?' }).waitFor({ timeout: 15_000 });
      await page
        .getByText('De verbinding met uw Google-account is gestopt. U kunt het op deze pagina opnieuw verbinden.', { exact: true })
        .waitFor({ timeout: 5_000 }); // view.person.first.renewHere
      const waits = page.locator('[data-to-asking]');
      await waits.getByText('1 account moet opnieuw worden verbonden.', { exact: true }).waitFor({ timeout: 5_000 }); // view.person.again.one
      await expectItFitsAPhone(page, `a person's page with a connection that stopped at ${width}`, width);
      expect(await smallThings(page), `small or pale on a person's page with a connection that stopped at ${width}`).toEqual([]);

      await waits.getByRole('link', { name: 'Opnieuw verbinden', exact: true }).click(); // view.person.connectAgain.one
      await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 15_000 });
      expect(new URL(page.url()).pathname).toBe(`/link/${ONE_LINK_ENDED}`);
      // What happened, and not that anybody asks: nobody did.
      await page
        .getByText('De verbinding met dit account is gestopt. Verbind het opnieuw, dan gaat het kopiëren verder.', { exact: true })
        .first()
        .waitFor({ timeout: 10_000 }); // grant.person.ended
      expect(await page.getByText(/vraagt u het opnieuw te verbinden/).count(), 'the steps say that somebody asks').toBe(0);
      await expectItFitsAPhone(page, `the steps for a connection that stopped at ${width}`, width);
      expect(await smallThings(page), `small or pale on the steps for a connection that stopped at ${width}`).toEqual([]);
      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expectClean(l, `a connection that stopped by itself at ${width}`);
      await page.close();
    });

    it(`a member's three presses beside a person's link fit, and Opnieuw vragen says what to tell them, at ${width} pixels`, async () => {
      const ONE = 'd0000000-0000-4000-8000-0000000000e1';
      const listKey = 'GET /api/migrations';
      const savedList = FIXTURES[listKey];
      FIXTURES[listKey] = {
        mappings: [{ ...(savedList as { mappings: Record<string, unknown>[] }).mappings[0], sourceType: 'gmail' }],
      };
      const links = `GET /api/people/${PERSON}/links`;
      const savedLinks = FIXTURES[links];
      FIXTURES[links] = {
        links: [
          {
            id: ONE,
            purpose: 'one',
            state: 'live',
            createdAt: new Date(Date.now() - 86_400_000).toISOString(),
            createdBy: 'owner-a@demo.openmigrate.test',
            expiresAt: new Date(Date.now() + 89 * 86_400_000).toISOString(),
            asksUntil: new Date(Date.now() + 29 * 86_400_000).toISOString(),
            usedAt: null,
            revokedAt: null,
          },
        ],
      };
      const again = `POST /api/people/${PERSON}/links/${ONE}/ask-again`;
      FIXTURES[again] = {
        id: ONE,
        asksUntil: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        expiresAt: new Date(Date.now() + 89 * 86_400_000).toISOString(),
        asks: 1,
      };
      const missesBefore = apiMisses.length;
      try {
        const l = await open(`/people/${PERSON}`, { locale: 'nl', phone: !narrow, narrow });
        const { page } = l;
        await page.getByRole('heading', { name: 'Voor Anna', exact: true }).waitFor({ timeout: 15_000 });
        const row = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Opnieuw vragen', exact: true }) });
        await row.getByRole('button', { name: 'Pagina verlengen', exact: true }).waitFor({ timeout: 10_000 }); // personLink.one.extend
        await row.getByRole('button', { name: 'Intrekken', exact: true }).waitFor({ timeout: 5_000 }); // grantLink.revoke
        await expectItFitsAPhone(page, `a person's page with a link that can ask again at ${width}`, width);
        await row.getByRole('button', { name: 'Opnieuw vragen', exact: true }).click(); // personLink.one.askAgain
        await row
          .getByText('De eigen link van Anna vraagt het opnieuw, 30 dagen lang. Vertel Anna dat de link weer open moet.', { exact: true })
          .waitFor({ timeout: 10_000 }); // personLink.one.askAgain.said
        await expectItFitsAPhone(page, `a person's page after Opnieuw vragen at ${width}`, width);
        expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
        expectClean(l, `a member asks again at ${width}`);
        await page.close();
      } finally {
        FIXTURES[listKey] = savedList;
        FIXTURES[links] = savedLinks;
        delete FIXTURES[again];
      }
    });
  }
});

/**
 * TWO ANSWERS OF ONE SIZE, WHATEVER WRAPS (0176 §13), as the door of a code
 * keeps its three (0177 §10). With a runner's wider fonts an answer can take
 * two lines at 320 pixels, and in a stack it then stood taller than the other.
 * Each group is narrowed here to the width of its shortest answer on one
 * line, measured in the browser, so the longer answer must wrap on any font:
 * through the elements' own style, which the page's policy allows, as it does
 * no style tag.
 */
async function answersNarrowed(group: Locator): Promise<string[]> {
  await group.evaluate((el) => {
    const answers = [...el.querySelectorAll('button')];
    const oneLine = answers.map((b) => {
      b.style.width = 'max-content';
      const width = b.getBoundingClientRect().width;
      b.style.width = '';
      return width;
    });
    (el as HTMLElement).style.maxWidth = `${Math.ceil(Math.min(...oneLine)) + 1}px`;
  });
  const sizes = await group.getByRole('button').evaluateAll((buttons) =>
    buttons.map((b) => {
      const box = b.getBoundingClientRect();
      return `${Math.round(box.width)} by ${Math.round(box.height)}`;
    }),
  );
  expect(sizes, 'the two answers').toHaveLength(2);
  // The longest answer takes two lines here, so the case named is the case measured.
  expect(Math.max(...sizes.map((s) => Number(s.split(' by ')[1]))), 'an answer that wraps').toBeGreaterThan(60);
  return sizes;
}

describe("a person's pages keep their two answers one size when one wraps (0176 §13)", () => {
  it(`on a person's link: did ${ASKED_BY} tell you about it`, async () => {
    const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale: 'en', narrow: true });
    await l.page.getByRole('heading', { level: 1, name: PERSON_LINK_WALK[0]!.h1.en }).waitFor({ timeout: 15_000 });
    const group = l.page.getByRole('group', { name: `Did ${ASKED_BY} tell you about this link themselves?` });
    const sizes = await answersNarrowed(group);
    expect(new Set(sizes).size, `the two answers' sizes: ${sizes.join(', ')}`).toBe(1);
    expectClean(l, "a person's link with an answer that wraps");
    await l.page.close();
  });

  it("on a person's link: sign in with Google, or rather not", async () => {
    const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale: 'en', narrow: true });
    for (const screen of PERSON_LINK_WALK) {
      await l.page.getByRole('heading', { level: 1, name: screen.h1.en }).waitFor({ timeout: 15_000 });
      if (screen.next) await l.page.getByRole('button', { name: screen.next.en, exact: true }).click();
    }
    const group = l.page.locator('[data-answers]');
    const sizes = await answersNarrowed(group);
    expect(new Set(sizes).size, `the two answers' sizes: ${sizes.join(', ')}`).toBe(1);
    expectClean(l, "a person's sign-in with an answer that wraps");
    await l.page.close();
  });

  it("on a person's progress page: stop copying, or not", async () => {
    const l = await open(`/view/${PERSON_VIEW_LINK}`, { signedIn: false, locale: 'en', narrow: true });
    await l.page.getByRole('button', { name: 'Stop copying', exact: true }).first().click();
    await l.page.getByRole('heading', { level: 1, name: 'Stop copying from your Google account?' }).waitFor({ timeout: 10_000 });
    const sizes = await answersNarrowed(l.page.locator('[data-answers]'));
    expect(new Set(sizes).size, `the two answers' sizes: ${sizes.join(', ')}`).toBe(1);
    expectClean(l, "a person's stop with an answer that wraps");
    await l.page.close();
  });

  it("on a person's progress page: remove the password they gave, or keep it", async () => {
    const key = `GET /api/view/${PERSON_VIEW_LINK}`;
    const saved = FIXTURES[key] as Record<string, unknown>;
    FIXTURES[key] = { ...saved, destinations: [{ ref: 'c'.repeat(32), provider: 'soverin', drive: false }] };
    try {
      const l = await open(`/view/${PERSON_VIEW_LINK}`, { signedIn: false, locale: 'en', narrow: true });
      await l.page.getByRole('button', { name: 'Remove my password', exact: true }).click();
      const sizes = await answersNarrowed(l.page.locator('[data-answers]'));
      expect(new Set(sizes).size, `the two answers' sizes: ${sizes.join(', ')}`).toBe(1);
      expectClean(l, "a person's password with an answer that wraps");
      await l.page.close();
    } finally {
      FIXTURES[key] = saved;
    }
  });
});

/**
 * EVERYTHING ON ONE PAGE (workplan 0176 D15 (a)): a person's link, everything
 * its steps say, on one page, which prints. Opened as its reader opens it,
 * signed out, in both languages, on a phone of 390 pixels and on one of 320:
 * one `h1`, the tab named after it, the steps' own sentences, its controls and
 * no others, no field, nothing that scrolls sideways and nothing small (§13),
 * and the API asked for its link, that link's report and the build stamp, and
 * nothing more. Then as the browser prints it: what the steps say is on the
 * paper, and no control is.
 */
describe("a person's link, everything on one page (0176 D15 (a))", () => {
  const ONE_PAGE = `/grant/${PERSON_GRANT_LINK}/all`;
  const TITLE = { en: 'Everything on one page', nl: 'Alles op één pagina' } as const; // grant.onePage.title
  const SAYS = {
    en: [
      'This page is from Ownpace, the service that makes the copy.', // grant.person.ownpace
      `${ASKED_BY} asks for your permission`, // grant.person.title
      `${ASKED_BY} wants to copy your email, calendar, and files. Further down this page it says from where and to where.`, // grant.onePage.whatMany
      'Everything also stays in Google.', // grant.person.fact.stays
      `Did ${ASKED_BY} tell you about this link themselves?`, // grant.person.told
      'Then wait a moment', // grant.person.wait.title
      'Your accounts', // grant.person.accounts.title
      'Connect anna@example.com', // grant.person.connectAccount
      `Give that code to nobody. Not to ${ASKED_BY} either.`, // grant.person.ready.code
      'What you will see at Google', // grant.person.see.title
      'Gmail: read, send and permanently delete all your email.', // grant.scope.mail
      'How Ownpace handles your data:', // grant.disclosure
      'That is fine', // grant.person.ratherNot.title
    ],
    nl: [
      'Deze pagina is van Ownpace, de dienst die de kopie maakt.',
      `${ASKED_BY} vraagt uw toestemming`,
      `${ASKED_BY} wil uw e-mail, agenda en bestanden kopiëren. Verderop op deze pagina staat waarvandaan en waarnaartoe.`,
      'Alles blijft ook in Google staan.',
      `Heeft ${ASKED_BY} u zelf over deze link verteld?`,
      'Wacht dan even',
      'Uw accounts',
      'anna@example.com verbinden',
      `Geef die code aan niemand. Ook niet aan ${ASKED_BY}.`,
      'Dit ziet u straks bij Google',
      'Gmail: al uw e-mail lezen, verzenden en definitief verwijderen.',
      'Zo gaat Ownpace met uw gegevens om:',
      'Dat mag',
    ],
  } as const;
  const BUTTONS = {
    en: ['English', 'Nederlands', 'Print this page', 'Report this link'],
    nl: ['English', 'Nederlands', 'Deze pagina afdrukken', 'Deze link melden'],
  } as const;
  const BACK = { en: 'Back to the steps', nl: 'Terug naar de stappen' } as const; // grant.onePage.back

  for (const locale of ['en', 'nl'] as const) {
    for (const narrow of [false, true]) {
      const width = narrow ? 320 : 390;
      it(`opens in ${locale === 'en' ? 'English' : 'Dutch'} at ${width} pixels, with its steps' sentences, nothing small, and nothing more asked of the API`, async () => {
        const before = apiHits.length;
        const missesBefore = apiMisses.length;
        const what = `the one page (${locale}, ${width})`;
        const l = await open(ONE_PAGE, { signedIn: false, locale, phone: !narrow, narrow });
        await l.page.getByText(SAYS[locale][0]!).first().waitFor({ timeout: 15_000 });
        await l.page.getByRole('button', { name: BUTTONS[locale][3]!, exact: true }).waitFor({ timeout: 10_000 });
        expect(await l.page.locator('h1').count(), `the h1s on ${what}`).toBe(1);
        expect(await l.page.locator('h1').innerText()).toBe(TITLE[locale]);
        expect(await l.page.title(), `the tab on ${what}`).toBe(`${TITLE[locale]} — Ownpace`);
        const text = await l.page.innerText('body');
        for (const words of SAYS[locale]) expect(text, `${what} does not say it`).toContain(words);
        // No step, so no count of steps, and no screen after this one.
        expect(text).not.toMatch(locale === 'en' ? /Step \d+ of \d+|The next screen/ : /Stap \d+ van \d+|volgende scherm/);
        const buttons = await l.page.$$eval('button', (bs) => bs.map((b) => (b.textContent ?? '').trim()));
        expect(buttons, `the controls on ${what}`).toEqual(BUTTONS[locale]);
        expect(await l.page.locator('input, textarea, select, form').count(), `a field on ${what}`).toBe(0);
        const back = await l.page.$$eval('a[data-back]', (as) => as.map((a) => [(a.textContent ?? '').trim(), new URL((a as HTMLAnchorElement).href).pathname]));
        expect(back, `the way back on ${what}`).toEqual([
          [BACK[locale], `/grant/${PERSON_GRANT_LINK}`],
          [BACK[locale], `/grant/${PERSON_GRANT_LINK}`],
        ]);
        await expectItFitsAPhone(l.page, what, width);
        expect(await smallThings(l.page), `small or pale on ${what}`).toEqual([]);
        const asked = [...new Set(apiHits.slice(before))].filter((path) => path !== '/api/version').sort();
        expect(asked, `what ${what} asked the API for`).toEqual(
          [`/api/grant/${PERSON_GRANT_LINK}`, `/api/grant/${PERSON_GRANT_LINK}/report`].sort(),
        );
        expect(apiMisses.slice(missesBefore), `${what} called endpoints with no fixture`).toEqual([]);
        expectClean(l, what);
        await l.page.close();
      });
    }
  }

  it('prints what the steps say, and none of its controls', async () => {
    const l = await open(ONE_PAGE, { signedIn: false, locale: 'en', phone: true });
    await l.page.getByText(SAYS.en[0]!).first().waitFor({ timeout: 15_000 });
    await l.page.getByRole('button', { name: 'Report this link', exact: true }).waitFor({ timeout: 10_000 });
    await l.page.emulateMedia({ media: 'print' });
    const drawn = await l.page.$$eval('button, a[data-back]', (cs) =>
      cs.filter((c) => c.getBoundingClientRect().width > 0).map((c) => (c.textContent ?? '').trim()),
    );
    expect(drawn, 'controls on the paper').toEqual([]);
    const paper = await l.page.innerText('body');
    for (const words of SAYS.en) expect(paper, 'the paper does not say it').toContain(words);
    expectClean(l, 'the one page, printed');
    await l.page.close();
  });

  it('is opened from the steps without asking the API again', async () => {
    const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale: 'en', phone: true });
    await l.page.getByRole('heading', { level: 1, name: PERSON_LINK_WALK[0]!.h1.en }).waitFor({ timeout: 15_000 });
    await l.page.waitForLoadState('networkidle');
    const before = apiHits.length;
    // The link from the steps is the main line's to place; the one page's own
    // way back and the router are what this holds: an address of the app's,
    // reached in the page, with the link's answer already read.
    await l.page.evaluate((path) => {
      history.pushState(null, '', path);
      dispatchEvent(new PopStateEvent('popstate'));
    }, `/grant/${PERSON_GRANT_LINK}/all`);
    await l.page.getByRole('heading', { level: 1, name: TITLE.en }).waitFor({ timeout: 10_000 });
    await l.page.getByText(SAYS.en[1]!).first().waitFor({ timeout: 10_000 });
    expect(apiHits.slice(before).filter((path) => path !== '/api/version'), 'what the one page asked for again').toEqual([]);
    await l.page.getByRole('link', { name: 'Back to the steps' }).first().click();
    await l.page.getByRole('heading', { level: 1, name: PERSON_LINK_WALK[0]!.h1.en }).waitFor({ timeout: 10_000 });
    expect(new URL(l.page.url()).pathname).toBe(`/grant/${PERSON_GRANT_LINK}`);
    expectClean(l, 'the one page, from the steps and back');
    await l.page.close();
  });
});

/**
 * THE DOOR OF A CODE, WALKED (workplan 0177 T1, T6, §10, §21.6). A
 * recommendation's code is typed at `/code`, by somebody with no account who
 * may be older, so the door draws a person's sizes as their link page does:
 * at each step, in both languages, at 390 pixels and at 320, which is what
 * 200% zoom lays out, nothing small or pale, each target and edge as 0176 §13
 * has it, nothing sideways, and the language switch in full words. The code
 * comes from the link's `#`, as a link a giver sends carries it (D2).
 */
const DOOR_CODE = 'K7QM-3XR2-PA9D-W4HN';
const DOOR_WORDS = {
  en: { step1: 'Type your code', next: 'Next', step2: 'Answer one question', yes: 'Yes', step3: 'Fill in your email address', email: 'Your email address', no: 'No', use: 'Use my code', in: 'You are in', language: 'Language' },
  nl: { step1: 'Typ uw code', next: 'Verder', step2: 'Beantwoord één vraag', yes: 'Ja', step3: 'Vul uw e-mailadres in', email: 'Uw e-mailadres', no: 'Nee', use: 'Gebruik mijn code', in: 'U bent toegelaten', language: 'Taal' },
} as const;

describe('the door of a code, walked one step at a time (0177 T1, T6)', () => {
  const answers: Record<string, unknown> = {
    'POST /api/gifts/check': new FromBody(() => ({ ok: true, until: '2028-12-24T18:00:00.000Z', answersFrom: 'answers@example.test' })),
    'POST /api/gifts/redeem': new FromBody(() => ({ letIn: true, mailed: true })),
  };
  beforeAll(() => {
    Object.assign(FIXTURES, answers);
  });
  afterAll(() => {
    for (const key of Object.keys(answers)) delete FIXTURES[key];
  });

  for (const locale of ['en', 'nl'] as const) {
    for (const narrow of [false, true]) {
      const width = narrow ? 320 : 390;

      it(`in ${locale === 'en' ? 'English' : 'Dutch'} at ${width} pixels: nothing small or pale, nothing sideways, and the switch in full words`, async () => {
        const said = DOOR_WORDS[locale];
        const bodies = apiBodies.length;
        const l = await open(`/code#${DOOR_CODE}`, { signedIn: false, locale, phone: !narrow, narrow });
        const page = l.page;
        const step = async (name: string) =>
          page.getByRole('heading', { level: 1, name, exact: true }).waitFor({ timeout: 15_000 });
        const measure = async (what: string) => {
          expect(await smallThings(page), `small or pale on ${what} at ${width}`).toEqual([]);
          await expectItFitsAPhone(page, `the door's ${what} at ${width}`, width);
        };

        await step(said.step1);
        // Each language in its own words, at a person's sizes (0176 T9, 0177 §10).
        const languages = page.getByRole('group', { name: said.language, exact: true }).getByRole('button');
        expect(await languages.allTextContents()).toEqual(['English', 'Nederlands']);
        // The link's code is in the field, and nothing was sent before the press.
        expect(await page.locator('#door-code').inputValue()).toBe(DOOR_CODE);
        await measure('first step');

        await page.getByRole('button', { name: said.next, exact: true }).click();
        await step(said.step2);
        await measure('second step');

        await page.getByRole('button', { name: said.yes, exact: true }).click();
        await step(said.step3);
        await page.getByLabel(said.email, { exact: true }).fill('cato@example.test');
        await page.locator('label').filter({ hasText: new RegExp(`^${said.no}$`) }).click();
        await measure('third step');

        await page.getByRole('button', { name: said.use, exact: true }).click();
        await step(said.in);
        await measure('screen after it');

        const sent = apiBodies.slice(bodies);
        expect(sent.map((b) => b.key)).toEqual(['POST /api/gifts/check', 'POST /api/gifts/redeem']);
        expect(sent[1]!.body).toEqual({ code: DOOR_CODE, email: 'cato@example.test', google: false, locale });
        expectClean(l, `the door walked at ${width}`);
        await page.close();
      });
    }
  }

  // Who sent it (0177 T9): the name under *Sender*, at a person's sizes, and a
  // long one wraps inside the column, at 390 pixels and at 320, in both languages.
  for (const locale of ['en', 'nl'] as const) {
    for (const narrow of [false, true]) {
      const width = narrow ? 320 : 390;
      it(`names who sent it under ${locale === 'en' ? 'Sender' : 'Afzender'} at ${width} pixels, a long name inside the column`, async () => {
        const said = DOOR_WORDS[locale];
        const giver = 'Annemarie Wilhelmina van Oldenbarnevelt-Vanderzwaan';
        const before = FIXTURES['POST /api/gifts/check'];
        FIXTURES['POST /api/gifts/check'] = new FromBody(() => ({
          ok: true,
          until: '2028-12-24T18:00:00.000Z',
          answersFrom: 'answers@example.test',
          giver,
        }));
        try {
          const l = await open(`/code#${DOOR_CODE}`, { signedIn: false, locale, phone: !narrow, narrow });
          const page = l.page;
          await page.getByRole('heading', { level: 1, name: said.step1, exact: true }).waitFor({ timeout: 15_000 });
          await page.getByRole('button', { name: said.next, exact: true }).click();
          await page.getByRole('heading', { level: 1, name: said.step2, exact: true }).waitFor({ timeout: 15_000 });
          const row = page.locator('[data-sender]');
          expect(await row.locator('dt').textContent()).toBe(locale === 'en' ? 'Sender' : 'Afzender');
          expect(await row.locator('dd').textContent()).toBe(giver);
          const question = locale === 'en' ? `Did ${giver} tell you about this themselves` : `Heeft ${giver} u hier zelf over verteld`;
          await page.getByRole('group', { name: new RegExp(`^${question}`) }).waitFor({ timeout: 5_000 });
          expect(await smallThings(page), `small or pale with a sender at ${width}`).toEqual([]);
          await expectItFitsAPhone(page, `the door's second step with a sender at ${width}`, width);
          expectClean(l, `the door with a sender at ${width}`);
          await page.close();
        } finally {
          FIXTURES['POST /api/gifts/check'] = before;
        }
      });
    }
  }

  // Three answers of one size, whatever wraps (0177 §10). With a runner's
  // wider fonts, *No, I do not want this* took two lines at 320 pixels and
  // stood taller than the other two. The answers are narrowed here until it
  // must wrap, so the test holds the case on any font.
  it('keeps the three answers one size when one of them wraps', async () => {
    const said = DOOR_WORDS.en;
    const l = await open(`/code#${DOOR_CODE}`, { signedIn: false, locale: 'en', narrow: true });
    const page = l.page;
    const step = async (name: string) =>
      page.getByRole('heading', { level: 1, name, exact: true }).waitFor({ timeout: 15_000 });
    await step(said.step1);
    await page.getByRole('button', { name: said.next, exact: true }).click();
    await step(said.step2);
    const group = page.getByRole('group', { name: /^Did the person you got the code from tell you about this themselves/ });
    // Through the element's own style, which the page's policy allows, as it does no style tag.
    await group.evaluate((el) => {
      (el as HTMLElement).style.maxWidth = '180px';
    });
    const sizes = await group
      .getByRole('button')
      .evaluateAll((buttons) =>
        buttons.map((b) => {
          const box = b.getBoundingClientRect();
          return `${Math.round(box.width)} by ${Math.round(box.height)}`;
        }),
      );
    expect(sizes, 'the three answers').toHaveLength(3);
    // The longest answer takes two lines here, so the case named is the case measured.
    expect(Math.max(...sizes.map((s) => Number(s.split(' by ')[1]))), 'an answer that wraps').toBeGreaterThan(60);
    expect(new Set(sizes).size, `the three answers' sizes: ${sizes.join(', ')}`).toBe(1);
    expectClean(l, 'the door with an answer that wraps');
    await page.close();
  });
});

/**
 * THE CARD, ON A PHONE AND IN PRINT (workplan 0177 T2, §6, §14, §21.6). The
 * giver's page shows the card as it prints, and the code on it never breaks
 * over two lines, at 390 pixels or at 320. In print it fills the sheet: at
 * least nine tenths of an A4 or a Letter sheet's width, upright, on one
 * sheet, no text under 14 point, and the code on one line. The browser is
 * asked what it drew: the print rule's sizes as it computes them at the
 * sheet's width, and the PDF it makes, by its pages and their shape.
 */
describe('the card a giver prints (0177 T2)', () => {
  const MADE = { id: 'g-1', code: DOOR_CODE, expiresAt: '2028-12-24T18:00:00.000Z', redeemAt: null };
  const answers: Record<string, unknown> = {
    'GET /api/gifts/mine': { gifts: [], limit: 1, held: 0, room: true, redeemAt: null },
    'POST /api/gifts': new FromBody(() => MADE),
  };
  beforeAll(() => {
    Object.assign(FIXTURES, answers);
  });
  afterAll(() => {
    for (const key of Object.keys(answers)) delete FIXTURES[key];
  });

  /** The giver's page with a card made, in a language, on a phone or a narrow one. */
  const withACard = async (locale: 'en' | 'nl', narrow: boolean): Promise<Loaded> => {
    const l = await open('/give', { locale, phone: !narrow, narrow });
    await l.page.getByRole('heading', { level: 1, name: locale === 'en' ? 'Recommend someone' : 'Iemand aanbevelen' }).waitFor({ timeout: 15_000 });
    await l.page.getByRole('button', { name: locale === 'en' ? 'Make a recommendation' : 'Maak een aanbeveling' }).click();
    await l.page.getByTestId('gift-code').waitFor({ timeout: 10_000 });
    return l;
  };

  /** Whether an element's text stands on one line inside its own box. */
  const oneLine = (l: Loaded) =>
    l.page.getByTestId('gift-code').evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      return { lines: tops.size, fits: el.scrollWidth <= el.clientWidth + 1 };
    });

  for (const locale of ['en', 'nl'] as const) {
    for (const narrow of [false, true]) {
      const width = narrow ? 320 : 390;
      it(`on a phone of ${width} pixels, in ${locale === 'en' ? 'English' : 'Dutch'}: the code on one line, and the page fits`, async () => {
        const l = await withACard(locale, narrow);
        expect(await oneLine(l), `the code at ${width}`).toEqual({ lines: 1, fits: true });
        await expectItFitsAPhone(l.page, `the giver's page with its card at ${width}`, width);
        expectClean(l, `the giver's page at ${width}`);
        await l.page.close();
      });
    }
  }

  // The owner, 2026-12-30, of this page beside *Abonnementen/diensten* on a phone: *"different
  // look, larger texts"*, and *"same text size / style as the others"*. The card on it is for the
  // person who gets it, and keeps its large letters.
  it('looks as its neighbour in the menu, and the card on it keeps its larger letters', async () => {
    const sizes = (l: Loaded) =>
      l.page.locator('main').evaluate((main) => {
        const of = (el: Element | null | undefined) => {
          const style = getComputedStyle(el!);
          return { size: style.fontSize, weight: style.fontWeight, color: style.color };
        };
        const title = main.querySelector('h1')!;
        // The first sentence after the title, wherever each page puts it.
        const under = [...main.querySelectorAll('p')].find((p) => title.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING);
        return { title: of(title), under: of(under) };
      });
    const before = FIXTURES['GET /api/correspondents'];
    FIXTURES['GET /api/correspondents'] = {
      enabled: true,
      mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: false, cannotStart: null }],
    };
    const theirs = await (async () => {
      const neighbour = await open('/who-writes', { locale: 'nl', phone: true });
      await neighbour.page.getByText('jan@oud.example').first().waitFor({ timeout: 15_000 });
      const read = await sizes(neighbour);
      await neighbour.page.close();
      return read;
    })().finally(() => {
      FIXTURES['GET /api/correspondents'] = before;
    });
    const l = await withACard('nl', false);
    expect(await sizes(l)).toEqual(theirs);
    expect(theirs.under.size).toBe('14px');
    const letters = (selector: string) =>
      l.page.locator(selector).evaluateAll((all) => [...new Set(all.map((el) => getComputedStyle(el).fontSize))]);
    expect(await letters('main p:not(.gift-card p)')).toEqual(['14px']);
    expect(await letters('.gift-card ol')).toEqual(['18px']);
    // A main button as high as the app's others, and no higher.
    expect((await l.page.getByRole('button', { name: 'Printen of bewaren als pdf' }).boundingBox())!.height).toBe(44);
    expectClean(l, 'the giver’s page beside its neighbour');
    await l.page.close();
  });

  /** A sheet, in millimetres, and the print rule's margin. */
  const SHEETS = { A4: { width: 210, height: 297 }, Letter: { width: 215.9, height: 279.4 } } as const;
  const MARGIN_MM = 10;
  const px = (mm: number) => (mm / 25.4) * 96;

  for (const format of ['A4', 'Letter'] as const) {
    it(`printed on ${format}: nine tenths of the sheet, upright, one sheet, nothing under 14 point, the code on one line`, async () => {
      const l = await withACard('nl', false);
      const sheet = SHEETS[format];
      // The page laid out at the sheet's printable width, under the print rule.
      await l.page.setViewportSize({ width: Math.round(px(sheet.width - 2 * MARGIN_MM)), height: Math.round(px(sheet.height - 2 * MARGIN_MM)) });
      await l.page.emulateMedia({ media: 'print' });
      const drawn = await l.page.evaluate(() => {
        const card = document.querySelector('.gift-card')!;
        const small: string[] = [];
        for (const el of card.querySelectorAll('*')) {
          const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join('').trim();
          if (own === '' || el.closest('svg')) continue;
          const pt = parseFloat(getComputedStyle(el).fontSize) * 0.75;
          if (pt < 14 - 0.01) small.push(`${pt.toFixed(1)}pt: ${own.slice(0, 40)}`);
        }
        const code = card.querySelector<HTMLElement>('[data-testid="gift-code"]')!;
        return {
          width: card.getBoundingClientRect().width,
          small,
          codePt: parseFloat(getComputedStyle(code).fontSize) * 0.75,
          codeFits: code.scrollWidth <= code.clientWidth + 1,
        };
      });
      expect(drawn.width / px(sheet.width), `the card's share of a ${format} sheet`).toBeGreaterThanOrEqual(0.9);
      expect(drawn.small, `text under 14 point on ${format}`).toEqual([]);
      expect(drawn.codePt).toBeGreaterThanOrEqual(24);
      expect(drawn.codeFits, `the code on one line on ${format}`).toBe(true);

      // What the browser prints: one sheet, upright, of the asked format.
      await l.page.emulateMedia({ media: null });
      const pdf = (await l.page.pdf({ format })).toString('latin1');
      const pages = pdf.match(/\/Type\s*\/Page(?![a-z])/g) ?? [];
      expect(pages.length, `sheets printed on ${format}`).toBe(1);
      const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf);
      expect(box, 'the PDF names its sheet').not.toBeNull();
      expect(Number(box![1]), 'upright').toBeLessThan(Number(box![2]));
      expectClean(l, `the card printed on ${format}`);
      await l.page.close();
    });
  }
});

/**
 * THE OWN-PASSWORD CARD, UNDER THE POLICY (workplan 0174 §5.3, §7.3, T4).
 *
 * The page's policy has `form-action 'none'`. The card's form must never be
 * submitted by the browser, which would be refused and, worse, would put the
 * boxes into a URL: the password goes by `fetch`, as a JSON body of a `PUT`.
 * This presses the button in a real Chromium under that policy and asks the
 * browser what it did: one request, of type `fetch`, `PUT`, JSON, with the
 * password in its body and in no URL; the page's address the same after as
 * before; no policy violation; and the card connected.
 */
describe('a person types their own password on their grant link (0174 T4)', () => {
  for (const how of ['the button', 'Enter'] as const) {
    it(`sends it by fetch, in a body, with nothing in the URL after a submit, by ${how}`, async () => {
      const path = `/grant/${PASSWORD_GRANT_LINK}`;
      const l = await open(path, { signedIn: false, locale: 'en' });
      // The first screen asks whether the sender told them; one account, so
      // *Have this ready* follows, with the card (workplan 0176 §5.4).
      await l.page.getByRole('button', { name: 'Yes, that is right', exact: true }).click();
      await l.page.getByText('Your password is checked with').waitFor({ timeout: 15_000 });
      const before = l.page.url();
      const sent: Array<{ url: string; method: string; type: string; contentType: string; body: string }> = [];
      l.page.on('request', (r) => {
        if (new URL(r.url()).pathname.startsWith('/api/') && r.method() !== 'GET') {
          sent.push({
            url: r.url(),
            method: r.method(),
            type: r.resourceType(),
            contentType: r.headers()['content-type'] ?? '',
            body: r.postData() ?? '',
          });
        }
      });
      const navigations: string[] = [];
      l.page.on('framenavigated', (f) => {
        if (f === l.page.mainFrame()) navigations.push(f.url());
      });

      const box = l.page.getByLabel('Password', { exact: true });
      await box.fill(TYPED_IN_THE_BOX);
      if (how === 'the button') await l.page.getByRole('button', { name: 'Check and connect' }).click();
      else await box.press('Enter');
      await l.page.getByText('Connected. Your password works and is stored encrypted.').waitFor({ timeout: 15_000 });

      expect(sent, 'what the card sent').toHaveLength(1);
      const [put] = sent;
      expect(put!.type, 'sent by fetch').toBe('fetch');
      expect(put!.method).toBe('PUT');
      expect(new URL(put!.url).pathname).toBe(`/api/grant/${PASSWORD_GRANT_LINK}/password`);
      expect(new URL(put!.url).search).toBe('');
      expect(put!.url).not.toContain(TYPED_IN_THE_BOX);
      expect(put!.contentType).toContain('application/json');
      expect(JSON.parse(put!.body)).toEqual({
        ref: 'a0000000000000000000000000000174',
        values: { password: TYPED_IN_THE_BOX },
        locale: 'en',
      });
      // Nothing in the URL after the submit: the same address, no navigation.
      expect(l.page.url()).toBe(before);
      expect(new URL(l.page.url()).search).toBe('');
      expect(l.page.url()).not.toContain(TYPED_IN_THE_BOX);
      expect(navigations, 'the page navigated on submit').toEqual([]);
      // And nothing left in the box.
      expect(await l.page.locator('input').count()).toBe(0);
      expectClean(l, `the own-password card, sent by ${how}`);
      await l.page.close();
    });
  }

  it('fits a phone, in Dutch, with the server line before the box', async () => {
    const l = await open(`/grant/${PASSWORD_GRANT_LINK}`, { signedIn: false, locale: 'nl', phone: true });
    await l.page.getByRole('button', { name: 'Ja, dat klopt', exact: true }).click();
    await l.page.getByText('Uw wachtwoord wordt gecontroleerd bij').waitFor({ timeout: 15_000 });
    expect(await l.page.locator('[data-server-line] strong').innerText()).toBe('example.com');
    expect(await l.page.locator('[data-no-phone]').count()).toBe(1);
    await expectItFitsAPhone(l.page, 'the own-password card');
    // A BOX A PHONE CAN FILL (workplan 0189 T11): never marked as a new
    // password, which invites a phone to make one up where a wrong try costs
    // one of five, and *Tonen* to check what was typed before it is sent.
    const box = l.page.getByLabel('Wachtwoord', { exact: true });
    expect(await box.getAttribute('autocomplete')).toBe('off');
    expect(await box.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), 'the card keeps its larger letters').toBe(18);
    await box.fill(TYPED_IN_THE_BOX);
    await l.page.getByRole('button', { name: 'Tonen', exact: true }).tap();
    expect(await box.getAttribute('type')).toBe('text');
    expect(await box.inputValue()).toBe(TYPED_IN_THE_BOX);
    await expectItFitsAPhone(l.page, 'the own-password card with the password shown');
    await l.page.getByRole('button', { name: 'Verbergen', exact: true }).tap();
    expect(await box.getAttribute('type')).toBe('password');
    expectClean(l, 'the own-password card on a phone');
    await l.page.close();
  });
});

/**
 * A PERSON'S LINK WITH ADDRESSES OF AN ORDINARY LENGTH, AND THE PASSWORD BOX
 * AFTER AN ANSWER (workplan 0189 T15, finding F27).
 *
 * The walks above use an address of 16 characters. A review with one of an
 * ordinary length found a phone of 390 pixels zoomed out to fit a page of 480:
 * a sentence that holds an address held its line as wide as the address, on
 * the first screen, on *Have this ready*, on the screen before the provider
 * and on the password card. *Verbergen* stood 8 pixels out of a button that
 * had given way to the box beside it. This walks every screen of such a link
 * at 390 pixels, at 320, and at 390 with the text twice as large, which is
 * what a phone's own text size setting does to it.
 *
 * And what only a browser shows of the box after an answer. The box goes dark
 * while the password is checked, and a browser drops its focus then. After an
 * answer the focus is back in it, the sentence stands at the box and in view,
 * and after *not reachable* the box still holds what was typed.
 */
describe("a person's link with addresses of an ordinary length (0189 T15, F27)", () => {
  /** Each button and fold whose words reach past its own edge. */
  const whatSpillsOutOfItsButton = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
      const found: string[] = [];
      for (const button of document.querySelectorAll('button, summary')) {
        if (button.getClientRects().length === 0) continue;
        const box = button.getBoundingClientRect();
        const words = document.createRange();
        words.selectNodeContents(button);
        for (const r of words.getClientRects()) {
          const past = Math.max(r.right - box.right, box.left - r.left);
          if (r.width > 0 && past > 1) found.push(`"${(button.textContent ?? '').trim().slice(0, 40)}": ${Math.round(past)}px`);
        }
      }
      return [...new Set(found)];
    });
  /**
   * What reads downwards: a value or a label squeezed until it stands a few
   * letters to a line, and a button whose one word is broken. Neither is wider
   * than the phone, so the measures of width pass them: with the text twice as
   * large *imap.example.net* stood one letter to a line beside its label, and
   * the language buttons read *Engli* over *sh*.
   */
  const whatReadsDownwards = (page: Page): Promise<string[]> =>
    page.evaluate(() => {
      const found: string[] = [];
      const linesOf = (el: Element): number => {
        const words = document.createRange();
        words.selectNodeContents(el);
        return new Set([...words.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      };
      for (const el of document.querySelectorAll('dt, dd, dd span, li, p, h1, h2, h3')) {
        if (el.getClientRects().length === 0 || el.querySelector('dt, dd, li, p')) continue;
        const text = (el.textContent ?? '').trim();
        const lines = linesOf(el);
        if (lines >= 4 && text.length / lines < 6) found.push(`"${text.slice(0, 40)}": ${text.length} letters on ${lines} lines`);
      }
      for (const button of document.querySelectorAll('button, summary')) {
        if (button.getClientRects().length === 0) continue;
        const text = (button.textContent ?? '').trim();
        if (text !== '' && !/\s/.test(text) && linesOf(button) > 1) found.push(`the button "${text}": one word on ${linesOf(button)} lines`);
      }
      return found;
    });
  const PASSWORD_DOOR = `PUT /api/grant/${LONG_ADDRESS_GRANT_LINK}/password`;

  for (const size of [
    { what: '390 pixels', narrow: false, twice: false, width: 390 },
    { what: '320 pixels', narrow: true, twice: false, width: 320 },
    { what: '390 pixels with the text twice as large', narrow: false, twice: true, width: 390 },
  ]) {
    it(`fits a phone on every screen, in Dutch, at ${size.what}, and the box is ready for the next try`, async () => {
      const refuses = FIXTURES[PASSWORD_DOOR];
      try {
        const l = await open(`/grant/${LONG_ADDRESS_GRANT_LINK}`, { signedIn: false, locale: 'nl', phone: !size.narrow, narrow: size.narrow });
        const { page } = l;
        await page.locator('h1').first().waitFor({ timeout: 15_000 });
        // Twice the text size, through the element's own style, which the page's policy allows.
        if (size.twice) {
          await page.evaluate(() => {
            document.documentElement.style.fontSize = '200%';
          });
        }
        const fits = async (screen: string): Promise<void> => {
          await expectItFitsAPhone(page, `${screen} at ${size.what}`, size.width);
          expect(await whatSpillsOutOfItsButton(page), `${screen} at ${size.what}: words out of their button`).toEqual([]);
          expect(await whatReadsDownwards(page), `${screen} at ${size.what}: read downwards`).toEqual([]);
        };
        /** Whether a label has its value beside it, or under it. */
        const besideItsLabel = (label: string) =>
          page
            .locator('[data-fact]')
            .filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) })
            .first()
            .evaluate((row) => {
              const [dt, dd] = [row.querySelector('dt')!.getBoundingClientRect(), row.querySelector('dd')!.getBoundingClientRect()];
              return dd.top < dt.bottom;
            });
        const press = (name: string) => page.getByRole('button', { name, exact: true }).click();

        await fits('the first screen');
        // A label and its value: side by side where both fit, the value under its label where they do not.
        expect(await besideItsLabel('Afzender'), 'the sender beside its label').toBe(size.width === 390 && !size.twice); // grant.person.sender
        await press('Ja, dat klopt'); // grant.person.yes
        await page.getByRole('heading', { level: 1, name: 'Uw accounts' }).waitFor({ timeout: 10_000 });
        await fits('the accounts');
        await press(`${LONG_ADDRESS} verbinden`); // grant.person.connectAccount
        await page.getByRole('button', { name: 'Verder', exact: true }).waitFor({ timeout: 10_000 });
        await fits('have this ready, for a sign-in');
        await press('Verder'); // grant.step.next
        await page.getByRole('button', { name: 'Inloggen met Google', exact: true }).waitFor({ timeout: 10_000 });
        await fits('the screen before Google');
        await press('Terug'); // grant.step.back
        await press('Terug');
        await page.getByRole('heading', { level: 1, name: 'Uw accounts' }).waitFor({ timeout: 10_000 });
        await press(`${LONG_MAIL_ADDRESS} verbinden`);
        const box = page.getByLabel('Wachtwoord', { exact: true });
        await box.waitFor({ timeout: 10_000 });
        await fits('the password card');
        expect(await besideItsLabel('Gebruikersnaam'), 'the username beside its label').toBe(size.width === 390 && !size.twice); // account.sourceUsername
        // The server's name, which the reader is asked to check, whole on one line
        // where a line holds it. Twice as large it is longer than its line.
        expect(
          await page.locator('[data-server-host]').evaluate((host) => new Set([...host.getClientRects()].map((r) => Math.round(r.top))).size),
          'the lines the server\u2019s name stands on',
        ).toBe(size.twice ? 2 : 1);
        const boxId = (await box.getAttribute('id'))!;
        /** The button that shows the password: beside the box, or under it. Both measured at one moment, since a late answer can move the page. */
        const besideTheBox = (name: string): Promise<boolean> =>
          page
            .getByRole('button', { name, exact: true })
            .evaluate((button, id) => button.getBoundingClientRect().y < document.getElementById(id)!.getBoundingClientRect().bottom, boxId);
        const showIsBeside = await besideTheBox('Tonen');
        expect(showIsBeside, 'Tonen beside the box').toBe(size.width === 390 && !size.twice);
        await box.fill(TYPED_IN_THE_BOX);
        await press('Tonen'); // grant.password.show
        await page.getByRole('button', { name: 'Verbergen', exact: true }).waitFor(); // grant.password.hide
        expect(await besideTheBox('Verbergen'), 'the button does not move at the press').toBe(showIsBeside);
        await fits('the password card with the password shown');

        /** Where the keyboard is, as the page names it. */
        const focused = () => page.evaluate(() => document.activeElement?.id ?? '');
        /** Whether all of it lies inside the window. */
        const inView = (locator: Locator) =>
          locator.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= window.innerHeight;
          });
        /**
         * Whether the sentence can be read where the page stands: all of it,
         * or its beginning where the text is twice as large and the box and
         * the sentence are together taller than the window.
         */
        const sentenceInView = (locator: Locator) =>
          size.twice
            ? locator.evaluate((el) => {
                const r = el.getBoundingClientRect();
                return r.top >= 0 && r.top < window.innerHeight - 100;
              })
            : inView(locator);
        const said = page.getByRole('alert');

        // NOT REACHABLE: the server was at fault, so the box keeps what was typed, masked again.
        FIXTURES[PASSWORD_DOOR] = new Answer(422, {}, { error: 'unreachable', message: 'The server could not be reached.', tries: { left: 5, locked: false } });
        await press('Controleren en verbinden'); // grant.password.submit
        await said.waitFor({ timeout: 15_000 });
        expect(await said.innerText()).toContain('imap.example.net was niet bereikbaar. Dat ligt niet aan uw wachtwoord.'); // grant.password.unreachable
        expect(await box.inputValue(), 'what was typed is still there').toBe(TYPED_IN_THE_BOX);
        expect(await box.getAttribute('type'), 'and masked again').toBe('password');
        // The page puts it there once the sentence is drawn, so it can come a moment after it.
        await expect.poll(focused, { message: 'the focus is back in the box', timeout: 5_000 }).toBe(boxId);
        expect((await box.getAttribute('aria-describedby'))?.split(' '), 'the box is described by the sentence').toContain(await said.getAttribute('id'));
        expect(await sentenceInView(said), 'the sentence is in view').toBe(true);
        expect(await inView(box), 'and so is the box').toBe(true);
        await fits('the password card after not reachable');

        // REFUSED: the password was judged, so the box is emptied, and the focus is back in it all the same.
        FIXTURES[PASSWORD_DOOR] = refuses;
        await box.press('Enter');
        await page.getByText('Pogingen over: 4', { exact: false }).waitFor({ timeout: 15_000 }); // grant.password.refused
        expect(await box.inputValue(), 'a password that was refused is not kept').toBe('');
        await expect.poll(focused, { message: 'the focus is back in the box', timeout: 5_000 }).toBe(boxId);
        expect(await sentenceInView(said), 'the sentence is in view').toBe(true);
        await fits('the password card after a refusal');

        // The two answers were refusals this walk asked for.
        expect(l.errors.filter((e) => !e.includes('status of 422')), 'the page raised errors in the browser').toEqual([]);
        expect(l.badResponses.filter((r) => !r.endsWith('-> 422')), 'the page had failed requests').toEqual([]);
        expect(l.badResponses.filter((r) => r.endsWith('-> 422')), 'the door was asked more or less than twice').toHaveLength(2);
        await page.close();
      } finally {
        FIXTURES[PASSWORD_DOOR] = refuses;
      }
    });
  }
});

/**
 * A MIGRATION'S PAGE THAT CANNOT BE READ SAYS WHICH CAUSE (workplan 0189 T16,
 * finding F33). *"De details van deze migratie konden niet worden gelezen.
 * Opnieuw proberen"* was said for a migration that is not there, for a fault
 * of ours and for no network alike. The first has nothing to try again, and
 * the page went on offering its report and its seven steps. The second has a
 * reference to quote, and the page dropped it. Here the door answers as the
 * API does for each, and a phone shows what the page then says.
 */
describe("a migration's page that cannot be read, on a phone, in Dutch (0189 T16, F33)", () => {
  const DETAIL = `GET /api/migrations/${MAPPING}`;

  it('says that a migration is not here, with the way back, and offers nothing of it', async () => {
    const saved = FIXTURES[DETAIL];
    // As `NO_SUCH_MIGRATION` answers it (`apps/api/src/routes/migrations/not-found-by-id.ts`).
    FIXTURES[DETAIL] = new Answer(404, {}, {
      error: 'migration_not_found',
      message: 'There is no such migration here.',
      messageNl: 'Deze migratie bestaat hier niet.',
    });
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      const said = page.getByRole('alert').filter({ hasText: 'Deze migratie staat hier niet.' });
      await said.waitFor({ timeout: 15_000 });
      expect(await said.innerText()).toBe(
        'Deze migratie staat hier niet. Misschien is die verwijderd, of hoort die bij een andere organisatie. Er is niets veranderd.', // hub.notHere
      );
      // The way back, and it leads there.
      const back = page.getByRole('link', { name: 'Terug naar Migraties', exact: true }); // hub.notHere.back
      expect(await back.getAttribute('href')).toBe('/mappings');
      // Nothing of a migration that is not there: no report, no steps, nothing to try again.
      const main = page.locator('main');
      expect(await main.getByRole('link', { name: /rapport/i }).count(), 'a report is offered').toBe(0);
      expect(await main.getByRole('button', { name: 'Opnieuw proberen', exact: true }).count()).toBe(0); // hub.detailError.retry
      expect(await main.locator('[data-step]').count(), 'the seven steps are drawn').toBe(0);
      await expectItFitsAPhone(page, 'a migration that is not here');
      await back.click();
      await page.waitForURL('**/mappings', { timeout: 10_000 });
      // The one refusal this case asked for.
      expect(l.errors.filter((e) => !e.includes('status of 404')), 'the page raised errors in the browser').toEqual([]);
      expect(l.badResponses.filter((r) => !r.endsWith('-> 404')), 'the page had failed requests').toEqual([]);
      await page.close();
    } finally {
      FIXTURES[DETAIL] = saved;
    }
  });

  it('says a fault of ours with its reference, and the way to ask again, and keeps the page', async () => {
    const saved = FIXTURES[DETAIL];
    // As `serverFault` answers a 500: the one sentence, with its reference.
    FIXTURES[DETAIL] = new Answer(500, {}, {
      error: 'migration_read_failed',
      message:
        'Something went wrong reading the migration — this is a fault on our side, not something your input caused. Reference a1b2c3d4: mention it when you contact us.',
    });
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      const said = page.locator('p').filter({ hasText: 'De details van deze migratie konden niet worden gelezen.' }); // hub.detailError
      await said.waitFor({ timeout: 15_000 });
      // In the reader's language, with the reference kept (`answer.fault`).
      expect(await said.innerText()).toContain('Er ging bij ons iets mis, niet door iets wat u invoerde.');
      expect(await said.innerText()).toContain('Referentie a1b2c3d4');
      expect(await said.getByRole('button', { name: 'Opnieuw proberen', exact: true }).count()).toBe(1);
      // The migration may well be there: its steps stay.
      expect(await page.locator('main [data-step]').count(), 'the seven steps').toBe(7);
      await expectItFitsAPhone(page, 'a migration whose read failed on our side');
      // Asked again, with the door mended, the page reads.
      FIXTURES[DETAIL] = saved;
      await said.getByRole('button', { name: 'Opnieuw proberen', exact: true }).click();
      await said.waitFor({ state: 'detached', timeout: 15_000 });
      expect(l.errors.filter((e) => !e.includes('status of 500')), 'the page raised errors in the browser').toEqual([]);
      expect(l.badResponses.filter((r) => !r.endsWith('-> 500')), 'the page had failed requests').toEqual([]);
      await page.close();
    } finally {
      FIXTURES[DETAIL] = saved;
    }
  });
});

/**
 * A REPORT, PRINTED OR SAVED AS A PDF (workplan 0189 T16, finding F23).
 *
 * The report is the page people trust because they can check it, and the one
 * they hand on. As a page it is in the reader's language. What it offered to
 * keep was a Markdown file in English. So the page itself goes on paper.
 *
 * The unit tests hold the press and what is marked as not for paper. Only a
 * browser shows what a sheet then carries, under the print rule of the built
 * stylesheet: the report's own words and the bar's heading, and no menu, no
 * banner, no press of the page's own and no way on to the next step.
 *
 * The page is opened with two notes over it, as `Layout` draws them. A hold
 * is the service's state on the day of printing, and stays off the sheet.
 * That the migration is a test says what the report counts, and goes on it.
 */
describe('the report on paper, in Dutch (0189 T16, F23)', () => {
  const DETAIL = `GET /api/migrations/${MAPPING}`;
  const HOLD = 'GET /api/platform-pause';
  const COMPLETION = `GET /api/migrations/${MAPPING}/completion-report`;
  const CHECK = `GET /api/migrations/${MAPPING}/verify/report`;
  /** `pause.hold.heading`, and the opening of `testMigration.banner`. */
  const HELD = 'Het kopiëren is gepauzeerd';
  const A_TEST = 'Test: alleen items waarvan de titel [proef] bevat, worden gekopieerd.';
  /** A name with no space in it, wider than a phone: it breaks, and pushes nothing off the screen or the sheet. */
  const LONG_NAME = 'Scan_van_het_hele_dossier_met_alle_bijlagen_en_de_foto_s_van_de_verbouwing_2019-2021_definitief.pdf';
  const REPORT = {
    mappingId: MAPPING,
    name: 'Anna — Gmail naar Soverin',
    sourceType: 'gmail',
    targetType: 'soverin',
    lifecycle: 'active',
    generatedAt: '2026-10-03T21:00:00.000Z',
    domains: [
      { domain: 'email', state: 'completed', itemsSynced: 18_234, itemsFailed: 3, bytesTransferred: 0, itemsFound: 18_300, lastError: 'IMAP FETCH failed: message too large' },
      { domain: 'contact', state: 'completed', itemsSynced: 210, itemsFailed: 0, bytesTransferred: 0, itemsAdopted: 402 },
      { domain: 'task', state: 'skipped', itemsSynced: 0, itemsFailed: 0, bytesTransferred: 0 },
    ],
    // What somebody left behind, by name and with why (2026-12-30).
    notCopied: [
      {
        domain: 'email',
        category: 'too_large',
        why: WHY_NOT_COPIED.too_large,
        count: 2,
        items: [{ name: 'Foto’s van de verbouwing', place: 'INBOX/Huis' }, { name: LONG_NAME, place: 'Verzonden' }],
      },
    ],
    queues: { movesOpen: 0, movesAcknowledged: 0, relocationsOpen: 0, deletionsOpen: 2, deletionsAcknowledged: 1, failuresNeedingDecision: 3 },
    applied: { deletionsApplied: 4, relocationsApplied: 1, refused: 0 },
    sharing: { applied: 2, doneManual: 1, skipped: 0, open: 3, openManual: 1 },
    verdict: 'complete_with_decisions_pending',
  };
  /** A check that ran, with what it compared: the report's last table. */
  const CHECKED = {
    state: 'done',
    startedAt: '2026-10-02T20:00:00.000Z',
    finishedAt: '2026-10-02T20:04:00.000Z',
    report: {
      [MAPPING]: {
        canProceedToCutover: true,
        mail: { status: 'PASS', sourceCount: 18_300, targetCount: 18_297, checksumMatches: 50, checksumSampleSize: 50 },
        calendar: { status: 'SKIPPED', sourceCount: 0, targetCount: 0, checksumMatches: 0, checksumSampleSize: 0 },
        contacts: { status: 'PASS', sourceCount: 612, targetCount: 612, checksumMatches: 20, checksumSampleSize: 20 },
        files: { status: 'SKIPPED', sourceCount: 0, targetCount: 0, checksumMatches: 0, checksumSampleSize: 0 },
        tasks: { status: 'SKIPPED', sourceCount: 0, targetCount: 0, checksumMatches: 0, checksumSampleSize: 0 },
      },
    },
  };
  /** The verdict, in counts (`migrationReport.verdict.decisionsPending`). */
  const VERDICT = 'De kopie is klaar, maar sommige items wachten nog op uw beslissing. Aangekomen: 18.444. Niet meegekomen: 3.';
  /** An A4 sheet between the print rule's margins of 10 millimetres, in CSS pixels. */
  const SHEET = { width: Math.round(((210 - 20) / 25.4) * 96), height: Math.round(((297 - 20) / 25.4) * 96) };

  /** What is drawn now: asked of the page under whatever medium it is shown in. */
  const drawn = (page: Page) =>
    page.evaluate(() => {
      const shown = (el: Element | null): boolean => {
        if (!el) return false;
        const box = el.getBoundingClientRect();
        return el.getClientRects().length > 0 && box.width > 1 && box.height > 1 && getComputedStyle(el).visibility !== 'hidden';
      };
      const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const main = document.querySelector('main')!;
      const report = document.querySelector('[data-report-page]');
      return {
        menu: shown(document.querySelector('aside')),
        presses: [...document.querySelectorAll('button')].filter(shown).map(words),
        notForPaper: [...document.querySelectorAll('[data-not-on-paper]')].filter(shown).map(words),
        besideTheReport: [...main.children].filter((el) => el !== report && shown(el)).map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()),
        wayBack: shown(document.querySelector('[data-top-bar] a[aria-label]')),
        heading: shown(document.querySelector('[data-top-bar] h1')) ? words(document.querySelector('[data-top-bar] h1')!) : null,
        report: shown(report) ? (report as HTMLElement).innerText : null,
        left: report ? Math.round(report.getBoundingClientRect().left) : null,
        barIsStuck: getComputedStyle(document.querySelector('[data-top-bar]')!).position === 'sticky',
      };
    });

  it('offers the press on a phone, says the file is in English, and puts the report alone on the sheet', async () => {
    const detail = FIXTURES[DETAIL] as Record<string, unknown>;
    const lifted = FIXTURES[HOLD];
    FIXTURES[DETAIL] = { ...detail, testMarker: '[proef]' };
    FIXTURES[HOLD] = { held: true, since: '2026-12-24T03:28:00.000Z' };
    FIXTURES[COMPLETION] = { report: REPORT, markdown: '# Completion report\n' };
    FIXTURES[CHECK] = CHECKED;
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}/report`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByText(VERDICT, { exact: true }).waitFor({ timeout: 15_000 });

      // On the screen: the press first, then the file, which says its language.
      const press = page.getByRole('button', { name: 'Printen of bewaren als pdf', exact: true }); // migrationReport.print
      const file = page.getByRole('button', { name: 'Download het rapport', exact: true }); // migrationReport.download
      const english = page.getByText('Het bestand is in het Engels.', { exact: true }); // migrationReport.download.english
      await press.waitFor({ timeout: 10_000 });
      const [pressBox, fileBox, englishBox] = [await press.boundingBox(), await file.boundingBox(), await english.boundingBox()];
      expect(pressBox!.height, 'a press a finger finds').toBeGreaterThanOrEqual(44);
      expect(pressBox!.y, 'the press stands before the file').toBeLessThanOrEqual(fileBox!.y);
      expect(englishBox!.y, 'the file says its language after its press').toBeGreaterThanOrEqual(fileBox!.y);
      const onScreen = await drawn(page);
      expect(onScreen.presses, 'the screen keeps its presses').toContain('Printen of bewaren als pdf');
      expect(onScreen.barIsStuck, 'the bar stays at the top of a screen').toBe(true);
      // Both notes stand over the page on a screen.
      expect(onScreen.besideTheReport.filter((said) => said.includes(HELD)), 'the hold on the screen').toHaveLength(1);
      expect(onScreen.besideTheReport.filter((said) => said.includes(A_TEST)), 'the test note on the screen').toHaveLength(1);
      await expectItFitsAPhone(page, 'the report with its print press');

      // The press is the browser's own print, once.
      await page.evaluate(() => {
        const w = window as unknown as { printed: number; print: () => void };
        w.printed = 0;
        w.print = () => {
          w.printed += 1;
        };
      });
      await press.click();
      expect(await page.evaluate(() => (window as unknown as { printed: number }).printed), 'prints asked of the browser').toBe(1);

      // ON THE SHEET: the report, under the bar's heading, and nothing beside it.
      await page.setViewportSize(SHEET);
      await page.emulateMedia({ media: 'print' });
      const onPaper = await drawn(page);
      expect(onPaper.menu, 'the menu is printed').toBe(false);
      expect(onPaper.presses, 'presses printed').toEqual([]);
      expect(onPaper.notForPaper, 'printed although marked as not for paper').toEqual([]);
      // Of what stands over the page, only that it is a test: it says what the report counts.
      expect(onPaper.besideTheReport, 'printed beside the report').toHaveLength(1);
      expect(onPaper.besideTheReport[0]).toContain(A_TEST);
      expect(onPaper.wayBack, 'the way back is printed').toBe(false);
      expect(onPaper.barIsStuck, 'the bar is stuck to the top of every sheet').toBe(false);
      // The paper's title: the screen and the migration's name.
      expect(onPaper.heading).toContain('Rapport');
      // The report's own words, all of them.
      expect(onPaper.report).toContain('Het rapport'); // migrationReport.open
      expect(onPaper.report).toContain('Wat is aangetroffen, gekopieerd en gecontroleerd? Wat kwam niet mee en waarom?'); // migrationReport.lead
      expect(onPaper.report).toContain(VERDICT);
      expect(onPaper.report).toContain('Wat er is aangekomen'); // migrationReport.arrived.heading
      // Which ones did not come, and why: what somebody still has to fetch by hand.
      expect(onPaper.report).toContain('Wat niet is meegekomen'); // migrationReport.notCopied.heading
      expect(onPaper.report).toContain('Te groot om in één keer te kopiëren (2)');
      for (const named of ['Foto’s van de verbouwing', 'INBOX/Huis', LONG_NAME]) expect(onPaper.report).toContain(named);
      expect(onPaper.report).toContain('Wat de verificatie heeft vergeleken'); // migrationReport.check.heading
      expect(onPaper.report).toContain('50 van 50 gelijk'); // migrationReport.check.compared
      expect(onPaper.report).not.toContain('Printen of bewaren als pdf');
      expect(onPaper.report).not.toContain('Download het rapport');
      expect(onPaper.report).not.toContain('Het bestand is in het Engels.');
      // Nothing of it runs off the sheet.
      expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the report is wider than the sheet').toBeLessThanOrEqual(SHEET.width);

      // On a sheet as wide as a desk's screen the menu's room is not left empty.
      await page.setViewportSize({ width: 1280, height: 900 });
      const wide = await drawn(page);
      expect(wide.menu).toBe(false);
      expect(wide.left, "the menu's room is left empty at the left of a wide sheet").toBeLessThanOrEqual(1);

      // What the browser hands the printer: sheets of the asked format, upright.
      await page.emulateMedia({ media: null });
      const pdf = (await page.pdf({ format: 'A4' })).toString('latin1');
      expect((pdf.match(/\/Type\s*\/Page(?![a-z])/g) ?? []).length, 'sheets printed').toBeGreaterThanOrEqual(1);
      const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf);
      expect(box, 'the PDF names its sheet').not.toBeNull();
      expect(Number(box![1]), 'upright').toBeLessThan(Number(box![2]));

      // Back on the screen everything is where it was.
      await page.setViewportSize(PHONE.viewport!);
      const after = await drawn(page);
      expect(after.presses).toContain('Printen of bewaren als pdf');
      expect(apiMisses.slice(missesBefore), 'the report called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the report on paper');
      await page.close();
    } finally {
      FIXTURES[DETAIL] = detail;
      FIXTURES[HOLD] = lifted;
      delete FIXTURES[COMPLETION];
      delete FIXTURES[CHECK];
    }
  });

  // A PERSON'S REPORT (workplan 0189 T20, §8): every migration of theirs on one
  // page, which the suite did not open. Each under a heading of its own with
  // its own file, and one press that puts them all on paper.
  it("a person's report: each migration under its own heading, one press for paper, and it fits a phone of 320 pixels", async () => {
    FIXTURES[COMPLETION] = { report: REPORT, markdown: '# Completion report\n' };
    FIXTURES[CHECK] = CHECKED;
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/people/${PERSON}/report`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByText(VERDICT, { exact: true }).waitFor({ timeout: 15_000 });

      // Whose report it is, and the way back to them.
      await page.getByRole('heading', { level: 1, name: 'Rapport: Anna', exact: true }).waitFor({ timeout: 5_000 }); // migrationReport.person.title
      expect(await page.getByRole('link', { name: '← Anna', exact: true }).getAttribute('href')).toBe(`/people/${PERSON}`);
      // The migration under a heading of its own, which opens its own report, and its parts one level under it.
      const own = page.getByRole('heading', { level: 2, name: 'Anna — Gmail naar Soverin', exact: true });
      expect(await own.getByRole('link').getAttribute('href')).toBe(`/mappings/${MAPPING}/report`);
      expect(await page.locator(`[data-report="${MAPPING}"]`).getByRole('heading', { level: 3 }).allInnerTexts()).toEqual([
        'Wat er is aangekomen', // migrationReport.arrived.heading
        'Wat niet is meegekomen', // migrationReport.notCopied.heading
        'Wat op uw beslissing wacht', // migrationReport.queues.heading
        'Wat er is verwijderd, en na wiens beslissing', // migrationReport.applied.heading
        'Meegenomen deelrechten', // migrationReport.sharing.heading
        'Wat de verificatie heeft vergeleken', // migrationReport.check.heading
        'Toegang die u gaf en die alleen u kunt intrekken', // migrationReport.access.heading
      ]);
      // One press for paper, for the whole page. The file is the migration's. The page says once,
      // under its title, which language a download is in, and not beside every download (the owner, 2026-12-29).
      expect(await page.getByRole('button', { name: 'Printen of bewaren als pdf', exact: true }).count()).toBe(1); // migrationReport.print
      expect(await page.getByRole('button', { name: 'Download het rapport', exact: true }).count()).toBe(1); // migrationReport.download
      await page.getByText('Wat u downloadt, is in het Engels.', { exact: true }).waitFor({ timeout: 5_000 }); // migrationReport.person.downloadsEnglish
      expect(await page.getByText('Het bestand is in het Engels.', { exact: true }).count()).toBe(0); // migrationReport.download.english

      /** The check's table in the box it may scroll in: how much room, and how much it takes. */
      const checksTable = () =>
        page.evaluate(() => {
          const box = document.querySelector('[data-checked]')!.closest('table')!.parentElement!;
          return { room: box.clientWidth, takes: box.scrollWidth };
        });
      /** How far the words of each card under *Toegang die u gaf* run past the card, in pixels. */
      const pastItsCard = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('[data-report] li')].flatMap((card) => {
            const edge = card.getBoundingClientRect().right;
            return [...card.querySelectorAll('p')].flatMap((line) => {
              const words = document.createRange();
              words.selectNodeContents(line);
              const over = Math.round(words.getBoundingClientRect().right - edge);
              return over > 0 ? [`${(line.textContent ?? '').slice(0, 40)}: ${over}px`] : [];
            });
          }),
        );

      // ON A PHONE the check's table has room for its four columns: none is cut off.
      const onAPhone = await checksTable();
      expect(onAPhone.takes, "the check's table is cut off on a phone").toBeLessThanOrEqual(onAPhone.room);
      expect(await pastItsCard()).toEqual([]);
      await expectItFitsAPhone(page, "A person's report");

      // AT 320 PIXELS the page fits, and the address of Google's own screen breaks inside its card.
      // The check's table is 24 pixels wider than its box there, and scrolls in it, as a table may.
      await page.setViewportSize(NARROW.viewport!);
      await l.settled();
      expect(await pastItsCard(), 'words run out of their card at 320 pixels').toEqual([]);
      const narrow = await checksTable();
      expect(narrow.takes - narrow.room, "the check's table scrolls further than it did").toBeLessThanOrEqual(24);
      await expectItFitsAPhone(page, "A person's report at 320 pixels", NARROW.viewport!.width);

      // ON THE SHEET: the reports under the person's name, and no press, menu or way back.
      await page.setViewportSize(SHEET);
      await page.emulateMedia({ media: 'print' });
      const onPaper = await drawn(page);
      expect(onPaper.menu, 'the menu is printed').toBe(false);
      expect(onPaper.presses, 'presses printed').toEqual([]);
      expect(onPaper.notForPaper, 'printed although marked as not for paper').toEqual([]);
      expect(onPaper.report).toContain('Rapport: Anna');
      expect(onPaper.report).toContain('Anna — Gmail naar Soverin');
      expect(onPaper.report).toContain(VERDICT);
      expect(onPaper.report).toContain('50 van 50 gelijk'); // migrationReport.check.compared
      expect(onPaper.report).not.toContain('Download het rapport');
      expect(onPaper.report).not.toContain('Het bestand is in het Engels.');
      expect(await page.evaluate(() => document.documentElement.scrollWidth), 'the reports are wider than the sheet').toBeLessThanOrEqual(SHEET.width);
      const sheet = await checksTable();
      expect(sheet.takes, "the check's table is cut off on the sheet").toBeLessThanOrEqual(sheet.room);

      await page.emulateMedia({ media: null });
      expect(apiMisses.slice(missesBefore), 'the report called endpoints with no fixture').toEqual([]);
      expectClean(l, "a person's report");
      await page.close();
    } finally {
      delete FIXTURES[COMPLETION];
      delete FIXTURES[CHECK];
    }
  });
});

/**
 * SEEING (workplan 0189 T17, finding F36). Three things with the text twice
 * as large on a phone, and one with Windows' forced colours.
 *
 * With larger text, *Klaarzetten* covered *Terug*: the button's group was
 * allowed to shrink to nothing, so the button stood outside it, over its
 * neighbour. The report's four counts stood in four fixed columns, and a
 * number ran into the next. And the bar that stays at the top grew with its
 * text, up to a third of the screen, over a page that scrolls under it.
 *
 * In forced colours a browser draws no shadow, and the app's ring around
 * what has focus is one. Nothing showed where the keyboard was.
 *
 * The text is doubled as a browser's own setting does it: on the root.
 */
describe('seeing: the text twice as large on a phone, and forced colours, in Dutch (0189 T17, F36)', () => {
  type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  const twiceTheText = (page: Page) =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
  /** How far two boxes lie over each other, in pixels: zero where they only touch. */
  const over = (a: Box, b: Box): number =>
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

  it('Start a migration: Klaarzetten stands beside Terug or under it, never over it', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next('Volgende');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByText('Verbonden als anna@example.nl').waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      const back = page.getByRole('button', { name: 'Terug', exact: true }); // account.back
      const setUp = page.getByRole('button', { name: 'Klaarzetten', exact: true }); // start.to.setUp
      await setUp.waitFor({ timeout: 10_000 });

      // As it is drawn for everybody: side by side.
      const [b1, s1] = [(await back.boundingBox())!, (await setUp.boundingBox())!];
      expect(over(b1, s1), 'the two buttons lie over each other').toBe(0);
      expect(Math.abs(b1.y - s1.y), 'the two buttons stand on one line at the usual text size').toBeLessThan(2);

      await twiceTheText(page);
      const [b2, s2] = [(await back.boundingBox())!, (await setUp.boundingBox())!];
      expect(over(b2, s2), 'with the text twice as large, Klaarzetten lies over Terug').toBe(0);
      // Both wholly on the screen, each on one line.
      for (const [name, box] of [['Terug', b2], ['Klaarzetten', s2]] as const) {
        expect(box.x, `${name} starts off the screen`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${name} ends off the screen`).toBeLessThanOrEqual(PHONE.viewport!.width);
      }
      expect(await setUp.evaluate((el) => el.getClientRects().length > 0 && el.scrollWidth <= el.clientWidth + 1), 'Klaarzetten is cut off').toBe(true);
      await expectItFitsAPhone(page, 'Start a migration, where it goes, with the text twice as large');
      expectClean(l, 'Start a migration with the text twice as large');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('the report: no count runs into the next, and each keeps its label above it', async () => {
    const COMPLETION = `GET /api/migrations/${MAPPING}/completion-report`;
    const CHECK = `GET /api/migrations/${MAPPING}/verify/report`;
    FIXTURES[COMPLETION] = {
      report: {
        mappingId: MAPPING,
        name: 'Anna — Gmail naar Soverin',
        sourceType: 'gmail',
        targetType: 'soverin',
        lifecycle: 'active',
        generatedAt: '2026-10-03T21:00:00.000Z',
        domains: [
          { domain: 'email', state: 'completed', itemsSynced: 118_234, itemsFailed: 1_203, bytesTransferred: 0, itemsFound: 118_300, itemsAdopted: 14_402 },
          { domain: 'contact', state: 'completed', itemsSynced: 210, itemsFailed: 0, bytesTransferred: 0, itemsAdopted: 402 },
        ],
        queues: { movesOpen: 0, movesAcknowledged: 0, relocationsOpen: 0, deletionsOpen: 0, deletionsAcknowledged: 0, failuresNeedingDecision: 0 },
        verdict: 'complete_with_items_not_copied',
      },
      markdown: '# Completion report\n',
    };
    FIXTURES[CHECK] = { state: 'never-run' };
    try {
      const l = await open(`/mappings/${MAPPING}/report`, { locale: 'nl', phone: true });
      const { page } = l;
      const mail = page.locator('[data-domain="email"]');
      await mail.waitFor({ timeout: 15_000 });
      /** Each count of mail's line: its label, its number, and where the number is drawn. */
      const counts = () =>
        mail.locator('td').evaluateAll((cells) =>
          cells.slice(1).map((cell) => {
            const [label, number] = [...cell.querySelectorAll('span')].filter((span) => span.children.length === 0 || span.parentElement === cell);
            const range = document.createRange();
            range.selectNodeContents(number ?? cell);
            const box = range.getBoundingClientRect();
            const labelBox = label!.getBoundingClientRect();
            return {
              label: label!.textContent!.trim(),
              number: (number ?? cell).textContent!.trim(),
              x: box.x,
              y: box.y,
              width: box.width,
              height: box.height,
              labelBottom: labelBox.bottom,
              lines: Math.round(box.height / parseFloat(getComputedStyle(number ?? cell).lineHeight)),
            };
          }),
        );
      const check = async (when: string): Promise<void> => {
        const drawn = await counts();
        expect(drawn.map((c) => c.label), `${when}: the four counts, each with its label`).toEqual(['Aangetroffen', 'Aangekomen', 'Ongemoeid gelaten', 'Niet meegekomen']);
        expect(drawn.map((c) => c.number)).toEqual(['118.300', '118.234', '14.402', '1.203']);
        for (const [i, a] of drawn.entries()) {
          expect(a.lines, `${when}: ${a.number} is broken over lines`).toBe(1);
          expect(a.y, `${when}: ${a.number} stands above its label`).toBeGreaterThanOrEqual(a.labelBottom - 1);
          expect(a.x + a.width, `${when}: ${a.number} runs off the screen`).toBeLessThanOrEqual(PHONE.viewport!.width);
          for (const b of drawn.slice(i + 1)) expect(over(a, b), `${when}: ${a.number} runs into ${b.number}`).toBe(0);
        }
      };
      await check('at the usual text size');
      // Four across, as it was: nothing changes for a reader who changed nothing.
      const usual = await counts();
      expect(new Set(usual.map((c) => Math.round(c.y))).size, 'the four counts stand on one line at the usual text size').toBe(1);

      await twiceTheText(page);
      await check('with the text twice as large');
      // And the line as a whole stays on the screen: it wraps, and is not pushed out to the right.
      const line = (await mail.boundingBox())!;
      expect(line.x + line.width, 'mail’s line is wider than the screen').toBeLessThanOrEqual(PHONE.viewport!.width);
      expectClean(l, 'the report with the text twice as large');
      await page.close();
    } finally {
      delete FIXTURES[COMPLETION];
      delete FIXTURES[CHECK];
    }
  });

  it('the bar stays at the top while it is low, and scrolls away with the page once it takes more than a fifth of the window', async () => {
    const DETAIL = `GET /api/migrations/${MAPPING}`;
    const detail = FIXTURES[DETAIL] as Record<string, unknown>;
    // A name as long as a person gives one: the bar says it in full, on as many lines as it takes.
    FIXTURES[DETAIL] = { ...detail, name: 'Annemarieke van den Heijden, Gmail naar Soverin, met agenda en contacten' };
    try {
    const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
    const { page } = l;
    const bar = page.locator('[data-top-bar]');
    await page.locator('main [data-step]').first().waitFor({ timeout: 15_000 });
    const measured = () =>
      page.evaluate(() => {
        const el = document.querySelector('[data-top-bar]')!;
        return {
          height: el.getBoundingClientRect().height,
          window: window.innerHeight,
          position: getComputedStyle(el).position,
          said: getComputedStyle(document.documentElement).getPropertyValue('--bar-height').trim(),
        };
      });
    const scrolledDown = async (): Promise<number> => {
      await page.evaluate(() => window.scrollTo(0, 600));
      await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 }).toBeGreaterThan(300);
      return (await bar.boundingBox())!.y;
    };

    // The usual text size: a low bar, which stays.
    const usual = await measured();
    expect(usual.height, 'the bar is low at the usual text size').toBeLessThanOrEqual(usual.window / 5);
    expect(usual.position).toBe('sticky');
    expect(usual.said, 'what is scrolled to keeps the bar’s height from the top').toBe(`${Math.ceil(usual.height)}px`);
    expect(await scrolledDown(), 'the low bar stays at the top of the screen').toBeGreaterThanOrEqual(-1);
    await page.evaluate(() => window.scrollTo(0, 0));

    // Twice the text, and the migration's name on more lines: more than a fifth of the screen.
    await twiceTheText(page);
    await expect.poll(async () => (await measured()).height, { timeout: 5_000 }).toBeGreaterThan(usual.window / 5);
    await expect.poll(async () => (await measured()).position, { timeout: 5_000 }).not.toBe('sticky');
    const large = await measured();
    expect(large.said, 'nothing stays at the top, so nothing is kept clear under it').toBe('0px');
    expect(await scrolledDown(), 'the tall bar scrolled away with the page').toBeLessThan(-large.height / 2);
    await page.evaluate(() => window.scrollTo(0, 0));

    // Back at the usual size, it stays at the top again.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '';
    });
    await expect.poll(async () => (await measured()).position, { timeout: 5_000 }).toBe('sticky');
    expectClean(l, 'the bar with the text twice as large');
    await page.close();
    } finally {
      FIXTURES[DETAIL] = detail;
    }
  });

  it('forced colours: what has focus is outlined, where the ring is a shadow that is not drawn', async () => {
    const l = await open('/login', { signedIn: false, locale: 'nl' });
    const { page } = l;
    await page.waitForSelector('#token');
    /** The outline of whatever has focus, as it is drawn. */
    const outline = () =>
      page.evaluate(() => {
        const style = getComputedStyle(document.activeElement!);
        return { tag: document.activeElement!.tagName, style: style.outlineStyle, width: parseFloat(style.outlineWidth), shadow: style.boxShadow };
      });
    // Reached with the keyboard, as a ring is only drawn then.
    const reach = async (): Promise<Array<Awaited<ReturnType<typeof outline>>>> => {
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const seen: Array<Awaited<ReturnType<typeof outline>>> = [];
      for (let i = 0; i < 6; i += 1) {
        await page.keyboard.press('Tab');
        seen.push(await outline());
      }
      return seen;
    };

    await page.emulateMedia({ forcedColors: 'active' });
    const forced = await reach();
    expect(forced.map((f) => f.tag), 'Tab reached nothing').not.toContain('BODY');
    for (const f of forced) {
      expect(f.style, `a ${f.tag} in focus has no outline in forced colours`).not.toBe('none');
      expect(f.width, `a ${f.tag} in focus has a thin outline in forced colours`).toBeGreaterThanOrEqual(2);
    }

    // And as it was for everybody else: the rule is for forced colours alone.
    await page.emulateMedia({ forcedColors: 'none' });
    const usual = await reach();
    expect(usual.some((f) => f.shadow !== 'none'), 'the ring is still drawn where colours are not forced').toBe(true);
    expectClean(l, 'the sign-in page in forced colours');
    await page.close();
  });
});

/**
 * A FIELD IS FOUND BY ITS EDGE (workplan 0189 T17, finding F36). A box to type
 * in was drawn with an edge of 1.6 to 1 on white, and 1.5 on the paper. WCAG
 * 1.4.11 asks 3 to 1 for what a control is found by. One rule in the
 * stylesheet says what `border-gray-300` means on a field, so this asks the
 * browser what it drew: on pages with many fields, each one's edge against
 * what the field stands on.
 */
describe('a field is found by its edge (0189 T17, F36)', () => {
  it('every box to type in has an edge at 3 to 1 or more against what it stands on, and keeps it in focus', async () => {
    type Edge = { what: string; edge: string; on: string; ratio: number; focused: number };
    const drawn: Edge[] = [];
    for (const [path, signedIn] of [
      ['/login', false],
      ['/request-access', false],
      ['/tenants', true],
      ['/support', true],
    ] as const) {
      const l = await open(path, { signedIn, locale: 'nl' });
      await l.page.locator('input, textarea, select').first().waitFor({ state: 'attached', timeout: 15_000 });
      await l.settled();
      await openEveryFold(l.page);
      drawn.push(
        ...(await l.page.evaluate((page) => {
          const parse = (colour: string): [number, number, number, number] => {
            const [r, g, b, a = '1'] = colour.match(/[\d.]+/g) ?? ['0', '0', '0', '0'];
            return [Number(r), Number(g), Number(b), Number(a)];
          };
          const luminance = ([r, g, b]: readonly number[]): number => {
            const channel = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
            return 0.2126 * channel(r!) + 0.7152 * channel(g!) + 0.0722 * channel(b!);
          };
          const ratio = (a: string, b: string): number => {
            const [one, other] = [luminance(parse(a)), luminance(parse(b))];
            return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
          };
          /** What a field stands on: the nearest thing around it that paints itself. */
          const under = (el: Element): string => {
            for (let on = el.parentElement; on; on = on.parentElement) {
              const painted = getComputedStyle(on).backgroundColor;
              if (parse(painted)[3] > 0) return painted;
            }
            return 'rgb(255, 255, 255)';
          };
          const out: Array<{ what: string; edge: string; on: string; ratio: number; focused: number }> = [];
          const fields = document.querySelectorAll<HTMLElement>(
            'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea, select',
          );
          for (const el of fields) {
            if (el.getClientRects().length === 0) continue;
            const style = getComputedStyle(el);
            // A field with no edge of its own stands in something that has one.
            if (parseFloat(style.borderTopWidth) === 0) continue;
            const on = under(el);
            const edge = style.borderTopColor;
            el.focus();
            const focused = ratio(getComputedStyle(el).borderTopColor, on);
            el.blur();
            out.push({ what: `${page} ${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}`, edge, on, ratio: ratio(edge, on), focused });
          }
          return out;
        }, path)),
      );
      await l.page.close();
    }
    expect(drawn.length, 'too few fields were found to say anything').toBeGreaterThan(10);
    const round = (n: number) => Math.round(n * 100) / 100;
    expect(
      drawn.filter((d) => d.ratio < 3).map((d) => `${d.what}: ${d.edge} on ${d.on} is ${round(d.ratio)} to 1`),
      'fields with an edge under 3 to 1',
    ).toEqual([]);
    expect(
      drawn.filter((d) => d.focused < 3).map((d) => `${d.what}: ${round(d.focused)} to 1 with the keyboard in it`),
      'fields whose edge goes pale when they take focus',
    ).toEqual([]);
  });
});

/**
 * SYNC NOW AND PAUSE SAY WHAT THEY DID, AND KEEP THE KEYBOARD (workplan 0189
 * T17, finding F35). On the Migrations list *Synchroniseer nu* went pale, lost
 * the keyboard's focus, and then said nothing at all. *Pauzeren* took both
 * buttons away, and focus fell to the top of the page.
 *
 * The unit tests hold each rule. What only a browser shows is the keyboard
 * itself: Enter on a button, where focus is afterwards, and that the line is
 * one a screen reader is told of.
 */
describe('Sync now and Pause say what they did, with a keyboard, in Dutch (0189 T17, F35)', () => {
  it('on the Migrations list: the button keeps the keyboard, the line says a pass was asked for, and a pause says what paused means', async () => {
    const LIST = 'GET /api/migrations';
    const DETAIL = `GET /api/migrations/${MAPPING}`;
    const SYNC = `POST /api/migrations/${MAPPING}/sync`;
    const PAUSE = `PUT /api/migrations/${MAPPING}`;
    const list = FIXTURES[LIST] as { mappings: Record<string, unknown>[] };
    const detail = FIXTURES[DETAIL] as Record<string, unknown>;
    FIXTURES[SYNC] = new FromBody(() => new Answer(202, {}, { queued: true }));
    // From the pause on, the list and the migration's own page read it as paused.
    FIXTURES[PAUSE] = new FromBody(() => {
      FIXTURES[LIST] = { mappings: [{ ...list.mappings[0], status: 'paused' }] };
      FIXTURES[DETAIL] = { ...detail, status: 'paused' };
      return new Answer(200, {}, { id: MAPPING, status: 'paused', updatedAt: new Date().toISOString() });
    });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open('/mappings', { locale: 'nl' });
      const { page } = l;
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });
      const row = page.locator(`[data-migration="${MAPPING}"]`).locator('..');
      const sync = row.getByRole('button', { name: 'Synchroniseer nu', exact: true }); // mappings.action.triggerSync
      const pause = row.getByRole('button', { name: 'Pauzeren', exact: true }); // mappings.action.pause
      await sync.waitFor({ timeout: 15_000 });
      expect(await row.getByRole('status').count(), 'a migration is a status line before anybody pressed').toBe(0);

      // SYNC NOW, with the keyboard: the button keeps it, and the line under the migration says what was asked.
      await sync.focus();
      await page.keyboard.press('Enter');
      const said = row.getByRole('status');
      await expect.poll(() => said.innerText(), { timeout: 10_000 }).toBe('Aangevraagd. De volgende ronde begint vanzelf zodra er plaats is.'); // mappings.sync.asked
      await hasFocus(sync).toBe(true);
      expect(await sync.isEnabled(), 'the button is ready again').toBe(true);
      expect(apiBodies.slice(bodiesBefore).filter((b) => b.key === SYNC), 'one pass was asked for').toHaveLength(1);

      // PAUSE: both buttons go, and the line that says what paused means takes focus where they stood.
      await pause.focus();
      await page.keyboard.press('Enter');
      await expect
        .poll(() => said.innerText(), { timeout: 10_000 })
        .toBe('Gepauzeerd. Er wordt niets gekopieerd tot u weer start. Wat al gekopieerd is, blijft staan.'); // state.lifecycle.paused, people.line.paused
      await hasFocus(said).toBe(true);
      expect(await pause.count(), 'Pauzeren is still offered on a paused migration').toBe(0);
      expect(await sync.count()).toBe(0);
      // What it offers now is one step back with the keyboard.
      await page.keyboard.press('Shift+Tab');
      const focused = await page.evaluate(() => (document.activeElement?.textContent ?? '').trim());
      expect(['Verwijderen', 'Details →', 'Controleren en starten'], `Shift+Tab went to "${focused}"`).toContain(focused);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Sync now and Pause on the Migrations list');
      await page.close();
    } finally {
      FIXTURES[LIST] = list;
      FIXTURES[DETAIL] = detail;
      delete FIXTURES[SYNC];
      delete FIXTURES[PAUSE];
    }
  });
});

describe("the app's own pages on a phone, in Dutch (0145 T8 (a))", () => {
  it('the sign-in page fits a phone', async () => {
    const l = await open('/login', { signedIn: false, locale: 'nl', phone: true });
    await l.page.waitForSelector('#token');
    await expectItFitsAPhone(l.page, 'the sign-in page');
    expectClean(l, 'the sign-in page on a phone');
    await l.page.close();
  });

  it('the request-access page fits a phone', async () => {
    const l = await open('/request-access?locale=nl', { signedIn: false, locale: 'nl', phone: true });
    await l.page.locator('form').first().waitFor({ timeout: 15_000 });
    await expectItFitsAPhone(l.page, 'the request-access page');
    expectClean(l, 'the request-access page on a phone');
    await l.page.close();
  });

  // After *Send request* the page said thanks and nothing a waiting person
  // needs, and a reload showed the empty form again (workplan 0189 T7, F4).
  it('a request sent: the address shown back before the press, what happens next after it, and still there after a reload', async () => {
    const sent = 'POST /api/access-requests';
    FIXTURES[sent] = { received: true };
    try {
      const l = await open('/request-access?locale=nl', { signedIn: false, locale: 'nl', phone: true });
      const page = l.page;
      await page.getByLabel('E-mailadres').fill('anna@voorbeeld.test');
      // Shown back above the button, where a typing mistake can still be mended.
      const back = page.locator('[data-shown-back]');
      expect(await back.innerText()).toBe('Ons antwoord gaat naar anna@voorbeeld.test. Controleer of dat klopt.');
      const button = page.getByRole('button', { name: 'Aanvraag versturen' });
      expect((await back.boundingBox())!.y).toBeLessThan((await button.boundingBox())!.y);
      await expectItFitsAPhone(page, 'the request form with the address shown back');
      await button.click();

      const thanks = page.getByRole('heading', { level: 1, name: 'Dank u. Wij hebben uw aanvraag ontvangen.' });
      await thanks.waitFor({ timeout: 10_000 });
      const said = async () => page.innerText('main');
      for (const sentence of [
        'Wij sturen ons antwoord naar het adres dat u invulde.',
        'Uw aanvraag wordt beoordeeld, veelal binnen een dag. Is het antwoord ja, dan staat in de mail een link om uw account aan te maken.',
        'Klopte het adres niet?',
      ]) {
        expect(await said()).toContain(sentence);
      }
      // No address is repeated, and none is kept for the reload.
      expect(await said()).not.toContain('anna@voorbeeld.test');
      await expectItFitsAPhone(page, 'the page after a request is sent');

      await page.reload();
      await thanks.waitFor({ timeout: 10_000 });
      expect(await page.evaluate(() => JSON.stringify(window.history.state))).not.toContain('voorbeeld');
      // The way back to the form, for an address that was wrong.
      await page.getByRole('button', { name: 'Verstuur het formulier opnieuw' }).click();
      await page.getByRole('heading', { level: 1, name: 'Toegang aanvragen' }).waitFor({ timeout: 10_000 });
      expectClean(l, 'the request-access page, sent and reloaded');
      await page.close();
    } finally {
      delete FIXTURES[sent];
    }
  });

  it('Migrations fits a phone, and its menu takes focus and gives it back on Escape (0145 T1)', async () => {
    const l = await open('/mappings', { locale: 'nl', phone: true });
    await l.page.waitForSelector('[data-migration]');
    await expectItFitsAPhone(l.page, 'Migrations');

    const menu = l.page.getByRole('button', { name: 'Menu', exact: true });
    expect(await menu.getAttribute('aria-expanded'), 'the menu starts closed').toBe('false');
    await menu.click();
    // Focus lands on the drawer's own close button, so a keyboard and a
    // screen reader start inside the menu they opened, not on the page behind.
    await expect
      .poll(() => l.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null), { timeout: 5_000 })
      .toBe('Sluiten');
    expect(await menu.getAttribute('aria-expanded')).toBe('true');
    await expectItFitsAPhone(l.page, 'Migrations with its menu open');

    await l.page.keyboard.press('Escape');
    await expect
      .poll(() => l.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null), { timeout: 5_000 })
      .toBe('Menu');
    expect(await menu.getAttribute('aria-expanded'), 'Escape closed the menu').toBe('false');
    expectClean(l, 'Migrations on a phone');
    await l.page.close();
  });

  it('Start a migration fits a phone on every screen, and each next screen starts at the top (0145 T3 (a))', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      // The press that moves on is made from the bottom of the screen, where
      // the button is: the next screen must not open where this one ended.
      // These fixtures' screens fit in the phone's height, and a page that
      // fits cannot be scrolled, so it would read 0 whether or not the app
      // moved it. Room is made below the app, outside its root, as a longer
      // screen or a larger text size would make it, so the press is made from
      // further down and the next screen's position is the app's doing.
      const onToTheNext = async (name: string, what: string): Promise<void> => {
        await page.evaluate(() => {
          if (!document.getElementById('room-below')) {
            const room = document.createElement('div');
            room.id = 'room-below';
            room.style.height = '2000px';
            document.body.appendChild(room);
          }
          window.scrollTo(0, document.documentElement.scrollHeight);
        });
        expect(await page.evaluate(() => window.scrollY), `${what}: pressed from below the top`).toBeGreaterThan(0);
        await page.getByRole('button', { name, exact: true }).click();
        await page.waitForTimeout(50);
        await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000, message: `${what} opened below its top` }).toBe(0);
        // And a screen reader starts on the new screen's heading, not on the
        // button that is gone.
        await expect
          .poll(() => page.evaluate(() => document.activeElement?.tagName ?? null), { timeout: 5_000, message: `focus after the press, on ${what}` })
          .toBe('H2');
      };
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      // The choice of who signs in names the person (workplan 0189 T8; the
      // owner on question 9: *"Use the name"*). It read *Zij zelf, met een
      // link*, which Dutch hears as *she herself* or as several people.
      await page.getByRole('radio', { name: 'Anna zelf, met een link', exact: true }).waitFor({ timeout: 5_000 });
      expect(await page.getByText('Zij zelf', { exact: false }).count(), 'no "Zij zelf" for one person').toBe(0);
      await expectItFitsAPhone(page, 'Start a migration, who');
      await onToTheNext('Volgende', 'the screen after who');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'Start a migration, from where');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check();
      await onToTheNext('Volgende', 'the screen after from where');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'Start a migration, what moves');
      // THE BROWSER'S OWN BACK AND FORWARD (workplan 0189 T13): each screen is
      // an entry in the history now, and a browser puts an entry's scroll back
      // when it returns to it. The press that left *from where* was made from
      // its bottom. So the screen the browser goes back to, and the one it goes
      // forward to again, must be put at their top by the app, with the heading
      // in focus, as after a press on Next.
      const atItsTop = async (what: string): Promise<void> => {
        // The app moves there smoothly, so the top is waited for. A scroll the
        // browser put back would end that move part of the way, and stay.
        await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000, message: `${what} opened below its top` }).toBe(0);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => window.scrollY), `${what} stayed at its top`).toBe(0);
        expect(await page.evaluate(() => document.activeElement?.tagName ?? null), `focus on ${what}`).toBe('H2');
      };
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.goBack();
      await page.getByRole('heading', { level: 2, name: 'Welk account verlaat of migreert u?' }).waitFor({ timeout: 10_000 });
      await atItsTop('the screen the browser went back to');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.goForward();
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await atItsTop('the screen the browser went forward to');
      await onToTheNext('Volgende', 'the screen after what moves');
      await page.getByText('anna@example.nl').first().waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'Start a migration, the account');
      await onToTheNext('Volgende', 'the screen after the account');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'Start a migration, where it goes');
      await onToTheNext('Klaarzetten', 'the screen after where it goes');
      await page.getByRole('heading', { level: 2, name: 'Controleren, dan starten' }).waitFor({ timeout: 15_000 });
      await page.getByRole('button', { name: 'Starten', exact: true }).waitFor({ timeout: 15_000 });
      // After *Klaarzetten* the browser goes back to the flow's first entry,
      // which becomes this screen (0189 T13). That entry was left from its
      // bottom too, and its scroll must not come back with it.
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.scrollY), 'the check stayed at its top once the history was closed').toBe(0);
      await expectItFitsAPhone(page, 'Start a migration, check, then start');
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/** What Billing reads, for an organisation on Free, with nothing to pay and nothing to withdraw from. */
const BILLING_ANSWERS: Record<string, unknown> = {
  'GET /api/billing/usage': {
    usage: { tenantId: TENANT, period: '2026-12', storageUsedGB: 0, egressGB: 0, computeHours: 0, syncCount: 1, lastUpdated: '2026-12-21T10:00:00.000Z' },
    tier: { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyCents: 0, annualCents: 0 },
    decidedBy: 'both',
    evidence: { peakPaths: 1, peakAt: '2026-12-12', gbMoved: 10 },
    period: '2026-12',
    billed: { tier: { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyCents: 0, annualCents: 0 }, beyond: [] },
    ceilingGb: 150,
    topUps: 0,
    gbMovedInTheAlpha: 0,
    holds: true,
  },
  'GET /api/billing/invoices': { invoices: [] },
  'GET /api/billing/payment-methods': { paymentMethods: [] },
  'GET /api/billing/party': { party: null },
  'GET /api/billing/ceiling': {
    tier: { id: 'free', name: 'Free', paths: 12, monthly: 0 },
    ceilingGb: 150,
    topUps: 0,
    gbMoved: 10,
    gbMovedInTheAlpha: 0,
    share: 0.07,
    state: 'under',
    holds: true,
    moveUp: null,
    topUp: null,
    breakEven: null,
  },
  'GET /api/billing/pick': {
    holds: true,
    billed: { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyEur: 0, annualEur: 0 },
    picked: { now: null, next: null, nextFrom: '2027-01-01T00:00:00.000Z' },
    raise: [{ id: 'small', name: 'Small', paths: 20, dataGb: 500, monthlyEur: 5, annualEur: 30 }],
    lower: [],
  },
  'GET /api/billing/year': {
    holds: true,
    billed: { id: 'free', name: 'Free' },
    tiers: [],
    placement: { creditFrom: '2027-01', halfFrom: '2027-07', halfTo: '2027-12' },
    credit: { leftCents: 0, yearMonth: false },
    heldCents: 0,
    years: [],
    yearsBefore: 0,
  },
  'GET /api/billing/withdrawal': { open: false, reason: 'nothing_paid', since: null, until: null, tier: null, name: null, confirmTo: null, yesAsksToBegin: false },
};

/**
 * GOING BACKWARDS WITH THE KEYBOARD, NOTHING TAKES FOCUS UNDER THE BAR (workplan
 * 0189, F35; 2026-12-27). The bar with the screen's name stays at the top of
 * the window. A control that takes focus above the window is scrolled to its
 * top edge, which is where the bar is: with Shift+Tab a person pressed through
 * stops they could not see, 84 of them on 22 screens when the review counted.
 * The page now tells the browser how much of its top the bar covers, as high
 * as the bar is drawn, so a control that takes focus is brought below it.
 */
describe('going backwards with the keyboard, nothing takes focus under the bar (0189)', () => {
  /** From the last control of the page upwards: each stop whose top the bar covers, as `<tag>: <words>`. */
  async function stopsUnderTheBar(page: Page, most = 150): Promise<{ readonly stops: number; readonly under: string[] }> {
    await page.evaluate(() => {
      const controls = [
        ...document.querySelectorAll<HTMLElement>(
          'main a[href], main button:not([disabled]), main input:not([disabled]), main select, main textarea, main summary',
        ),
      ].filter((el) => el.offsetParent !== null);
      controls.at(-1)?.focus();
    });
    const under: string[] = [];
    let stops = 0;
    for (; stops < most; stops += 1) {
      const stop = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        const bar = document.querySelector('[data-top-bar]');
        if (!el || !bar || !el.closest('main')) return null;
        const words = (el.textContent || el.getAttribute('aria-label') || el.getAttribute('name') || '').trim().replace(/\s+/g, ' ');
        return {
          what: `${el.tagName.toLowerCase()}: ${words.slice(0, 50)}`,
          top: el.getBoundingClientRect().top,
          bar: bar.getBoundingClientRect().bottom,
        };
      });
      if (stop === null) break;
      if (stop.top < stop.bar - 1) under.push(stop.what);
      await page.keyboard.press('Shift+Tab');
    }
    return { stops, under };
  }

  // A window low enough that each page is longer than it, so that going
  // backwards scrolls: a laptop with the browser's own bars open, and a phone
  // with a keyboard.
  const LOW = 520;

  it.each([
    { what: "a migration's page, at a desk", path: `/mappings/${MAPPING}`, phone: false, width: 1280 },
    { what: "a migration's page, on a phone with a keyboard", path: `/mappings/${MAPPING}`, phone: true, width: PHONE.viewport!.width },
  ])('on $what', async ({ what, path, phone, width }) => {
    const l = await open(path, { locale: 'nl', phone });
    const { page } = l;
    await page.setViewportSize({ width, height: LOW });
    // The page's own controls, once it has drawn them.
    await page.locator('main button, main a[href]').nth(3).waitFor({ timeout: 15_000 });
    await l.settled();
    const { stops, under } = await stopsUnderTheBar(page);
    expect(stops, `${what}: the walk found too few controls to say anything`).toBeGreaterThan(5);
    expect(under, `${what}: these took focus under the bar`).toEqual([]);
    await page.close();
  });
});

/**
 * A NEW SCREEN'S HEADING TAKES FOCUS (workplan 0145 T3 (b)). The unit tests
 * hold when it does, on made-up pages in a document that draws nothing. What
 * only a browser shows, on the app's own screens: that Tab goes on from the
 * heading and not from the menu, that no ring is drawn around it, that a
 * section far down a guide is the one on the screen, and that the page does
 * not jump. The links are pressed by keyboard, as the people this is for press
 * them: after a key, a browser draws its ring around whatever takes focus next.
 */
describe("a new screen's heading takes focus (0145 T3 (b))", () => {
  /** What has focus, whether it is on the screen, and how far down the page the reader is. */
  const focused = (page: Page) =>
    page.evaluate(() => {
      const el = document.activeElement!;
      const { top } = el.getBoundingClientRect();
      const header = document.querySelector('header')!.getBoundingClientRect();
      return {
        what: el.tagName.toLowerCase(),
        ring: getComputedStyle(el).outlineStyle,
        onTheScreen: top >= header.bottom && top < window.innerHeight,
        scrolled: Math.round(window.scrollY),
      };
    });

  it('on a link to a screen or to a section of a guide, and not on Back or Forward', async () => {
    const added: Record<string, unknown> = {
      'GET /api/decisions': { decisions: [] },
      'GET /api/decisions/presets': { presets: [] },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/mappings');
      const page = l.page;
      const given = await whatIsGivenFocus(page);
      expect((await focused(page)).what, 'the first page starts where the browser starts it').toBe('body');

      // From the menu, by keyboard: the new screen's heading has focus, draws no ring, and Tab goes on in the page.
      const inTheMenu = (name: string) => page.locator('nav').getByRole('link', { name, exact: true });
      await inTheMenu('Help').press('Enter');
      await page.getByRole('heading', { level: 1, name: 'Help', exact: true }).waitFor({ timeout: 10_000 });
      await expect.poll(given, { timeout: 5_000 }).toEqual(['/setup h1: Help']);
      expect(await focused(page)).toMatchObject({ what: 'h1', ring: 'none', scrolled: 0 });
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.querySelector('main')!.contains(document.activeElement)), 'Tab went on in the menu').toBe(true);

      // To a section, far down another guide: that section has focus, and is what the reader sees.
      await page.getByRole('link', { name: 'Setup guides' }).press('Enter');
      await page.locator('main ul a[href="/docs/google"]').press('Enter');
      await page.getByRole('article').getByRole('link', { name: 'From Start a migration' }).press('Enter');
      const headings = [
        '/setup h1: Help',
        '/docs h1: Help',
        '/docs/google h1: Help',
        '/docs/archive#from-the-flow h4: From Start a migration',
      ];
      await expect.poll(given, { timeout: 10_000 }).toEqual(headings);
      await l.settled();
      const section = await focused(page);
      expect(section).toMatchObject({ what: 'h4', ring: 'none', onTheScreen: true });
      expect(section.scrolled, 'the section is far down the guide').toBeGreaterThan(720);

      // Back and Forward are the browser's: it puts the page where it was, and no heading takes focus.
      for (const [way, path] of [
        [() => page.goBack(), '/docs/google'],
        [() => page.goForward(), '/docs/archive'],
      ] as const) {
        await way();
        await page.waitForURL((u) => u.pathname === path, { timeout: 10_000 });
        await l.settled();
        expect(await given(), `focus was moved on the way to ${path}`).toEqual(headings);
        expect((await focused(page)).what).toBe('body');
      }

      // From the end of a guide back to the list of guides, and from there to a
      // screen that draws its own heading: each opens at its top.
      headings.push('/docs h1: Help', '/decisions h1: Needs you');
      await page.locator('main').getByRole('link', { name: '← All setup guides' }).last().press('Enter');
      await expect.poll(given, { timeout: 10_000 }).toEqual(headings.slice(0, -1));
      await l.settled();
      expect(await focused(page)).toMatchObject({ what: 'h1', ring: 'none', scrolled: 0 });
      await inTheMenu('Needs you').press('Enter');
      await expect.poll(given, { timeout: 10_000 }).toEqual(headings);
      await l.settled();
      expect(await focused(page)).toMatchObject({ what: 'h1', ring: 'none', scrolled: 0 });

      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expectClean(l, 'moving between screens by keyboard');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('on every screen of the menu, and still once what the screen reads is drawn', async () => {
    // On a first visit several screens draw their title over *Loading…*, and
    // again, as another element, once their answers are in: Accounts, Billing
    // and Migrations lost focus with the first (2026-12-24). So every entry of
    // the menu is opened once, from a guide, which reads nothing, with answers
    // that take a moment: the next screen that draws its title twice is asked too.
    const added: Record<string, unknown> = {
      ...BILLING_ANSWERS,
      'GET /api/connections': { connections: [] },
      'GET /api/decisions': { decisions: [] },
      'GET /api/decisions/presets': { presets: [] },
      'GET /api/gifts/mine': { gifts: [], limit: 1, held: 0, room: true, redeemAt: null },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      [`GET /api/tenants/${TENANT}`]: { id: TENANT, name: 'Acme Families', status: 'active', locale: 'en' },
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/docs/imap');
      const { page } = l;
      await page.route('**/api/**', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 150));
        await route.continue();
      });
      // The menu's own list: a guide has one too, of what is on its page.
      const menu = page.locator('aside nav').getByRole('link');
      const entries = await menu.evaluateAll((links) => links.map((a) => [a.textContent!, a.getAttribute('href')!] as const));
      expect(entries.length, 'the menu is not there').toBeGreaterThan(5);
      const given = await whatIsGivenFocus(page);

      const at: unknown[] = [];
      for (const [name, href] of entries) {
        const before = (await given()).length;
        await menu.and(page.locator(`[href="${href}"]`)).press('Enter');
        await page.waitForURL((u) => u.pathname === href, { timeout: 10_000 });
        await l.settled();
        at.push([name, await focused(page).then((f) => [f.what, f.ring, f.scrolled]), await page.locator('h1').count()]);
        expect((await given()).length, `${name}: no heading was given focus`).toBeGreaterThan(before);
      }
      expect(at).toEqual(entries.map(([name]) => [name, ['h1', 'none', 0], 1]));
      // Some were given it twice, or this case has nothing left to prove.
      const twice = (await given()).filter((heading, i, all) => all[i - 1] === heading);
      expect(twice, 'no screen draws its title twice any more').not.toEqual([]);

      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expectClean(l, 'opening every screen of the menu by keyboard');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * A CARD A LINK NAMES IS WHERE THE READER LOOKS (`useBroughtIntoView`). The
 * unit tests hold when the page is scrolled. What only a browser shows is where
 * the card then stands: cards above it are drawn when their answers are in, and
 * one drawn after the scroll pushes it off the screen. Chromium holds the place
 * by itself (scroll anchoring); not every browser does, so it is told not to.
 */
describe('a card a link names is brought to the top of the screen', () => {
  /**
   * Billing on a phone, opened at its invoice details. Two cards above it are
   * answered in the same moment and last of all; `meanwhile` is what the reader
   * does before that.
   */
  async function atTheInvoiceDetails(
    meanwhile: (page: Page) => Promise<unknown>,
    walk: (page: Page) => Promise<void>,
  ): Promise<void> {
    Object.assign(FIXTURES, BILLING_ANSWERS);
    const missesBefore = apiMisses.length;
    const context = await browser.newContext({ ...PHONE, locale: 'nl-NL' });
    try {
      const last = ['/api/billing/ceiling', '/api/billing/pick'];
      const held: (() => Promise<void>)[] = [];
      await context.route(
        (u) => last.includes(u.pathname),
        async (route) => {
          held.push(() => route.continue());
          if (held.length < last.length) return;
          const page = route.request().frame().page();
          // The other cards are in, and drawn.
          await page.locator('#invoice-details').waitFor({ timeout: 10_000 });
          await page.waitForTimeout(500);
          await meanwhile(page);
          await Promise.all(held.map((go) => go()));
        },
      );
      await context.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.setProperty('overflow-anchor', 'none');
        });
      });
      const l = await open('/billing#invoice-details', { locale: 'nl', phone: true, on: context });
      await l.page.getByRole('heading', { name: 'Uw datalimiet', exact: true }).waitFor({ timeout: 10_000 });
      await l.settled();
      expect(held, 'the two cards above were not the last').toHaveLength(last.length);
      await walk(l.page);

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Billing, opened at its invoice details');
      await l.page.close();
    } finally {
      await context.close();
      for (const key of Object.keys(BILLING_ANSWERS)) delete FIXTURES[key];
    }
  }
  const hasFocus = (page: Page) => page.evaluate(() => document.activeElement?.textContent);

  it('Invoice details on Billing, below the cards that were drawn meanwhile', async () => {
    await atTheInvoiceDetails(
      () => Promise.resolve(),
      async (page) => {
        await expect.poll(() => hasFocus(page), { timeout: 10_000 }).toBe('Factuurgegevens');
        const header = (await page.locator('header').boundingBox())!;
        const at = (await page.locator('#invoice-details').boundingBox())!;
        expect(at.y, 'the card lies under the bar').toBeGreaterThanOrEqual(header.y + header.height);
        expect(at.y, 'the card was pushed down after the page was scrolled').toBeLessThan(header.y + header.height + 40);
      },
    );
  });

  it('…and not away from a reader who has scrolled meanwhile', async () => {
    const scrolled = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
    let left = 0;
    await atTheInvoiceDetails(
      async (page) => {
        await page.mouse.move(195, 400);
        await page.mouse.wheel(0, 120);
        await expect.poll(() => scrolled(page), { timeout: 5_000 }).toBe(120);
        left = await scrolled(page);
      },
      async (page) => {
        expect(left, 'the reader never scrolled').toBe(120);
        expect(await scrolled(page), 'the page took the reader somewhere else').toBe(left);
        expect(await hasFocus(page)).not.toBe('Factuurgegevens');
      },
    );
  });
});

/**
 * HELP A FINGER CAN REACH (workplan 0145 T7 (b)). What was only a hover text,
 * which a phone does not show, is a line on the screen or in a fold. The unit
 * tests hold the words of each screen. What only a browser shows is the tap: on
 * a phone with touch, a fold opens under a finger, and what it says is then on
 * the screen. The taps come before `expectItFitsAPhone`, which opens every fold
 * by itself.
 */
describe('help a finger can reach, on a phone, in Dutch (0145 T7 (b))', () => {
  /** One data type of a check's report (`DataTypeVerification`); no bytes where the new system gives no size. */
  const checked = (dataType: string, status: string, source: number, target: number, bytes: number | null) => ({
    dataType,
    status,
    sourceCount: source,
    targetCount: target,
    matchedCount: target,
    missingOnTarget: source - target,
    extraOnTarget: 0,
    checksumSampleSize: source > 0 ? 2 : 0,
    checksumMatches: source > 0 ? 1 : 0,
    checksumMismatches: 0,
    checksumUnavailable: source > 0 ? 1 : 0,
    totalBytesSource: source * 1000,
    totalBytesTarget: bytes,
    issues:
      source > target
        ? [{ id: `${dataType}_missing`, severity: 'WARNING', message: 'An item is not on the target.', dataType }]
        : [],
  });

  /** A fold that is shut, opened with a tap on its own word; what it says then. */
  const tapOpen = async (page: Page, word: string, says: string): Promise<string[]> => {
    const fold = page.locator('main details', { hasText: says });
    const words = fold.locator(':scope > :not(summary)');
    expect(await words.first().isVisible(), `"${word}" stood open before anybody opened it`).toBe(false);
    await fold.locator(':scope > summary').getByText(word, { exact: true }).tap({ timeout: 10_000 });
    await words.first().waitFor({ state: 'visible', timeout: 5_000 });
    return (await words.first().innerText()).split('\n').filter((line) => line.trim() !== '');
  };

  /** Each hover text that says something the screen does not, once its folds are open. */
  const onlyInAHoverText = async (page: Page): Promise<string[]> => {
    const onTheScreen = await page.locator('main').innerText();
    const titles = await page.locator('main [title]').evaluateAll((els) => els.map((el) => el.getAttribute('title')!));
    // The server's token beside its own word, and a migration's id on its name, are there to be quoted.
    return titles.filter((title) => !/^[A-Z_]+$/.test(title) && title !== MAPPING && !onTheScreen.includes(title));
  };

  it('Check says what its results mean, and the migration what a pause does and why copies were left, each on a tap', async () => {
    const REPORT = `GET /api/migrations/${MAPPING}/verify/report`;
    const DETAIL = `GET /api/migrations/${MAPPING}`;
    const standing = FIXTURES[DETAIL] as { domainStatus: object[] };
    const at = new Date(Date.now() - 10 * 60_000).toISOString();
    const report = {
      tenantId: TENANT,
      mappingId: MAPPING,
      timestamp: at,
      overallStatus: 'WARN',
      contentEvidence: 'partial',
      score: 0.96,
      mail: checked('mail', 'PASS', 3, 3, 3000),
      // One calendar item that is not in the new account: what a first check
      // finds most often, and it was said as many (workplan 0189 T18, r).
      calendar: {
        ...checked('calendar', 'WARN', 40, 39, 39_000),
        issues: [{ id: 'MISSING_calendar', severity: 'WARNING', message: '1 calendar item(s) exist on source but not target', dataType: 'calendar' }],
      },
      // Two contacts that are in the new account and not in the old: the finding
      // every account that was not empty gives (workplan 0189 T1, F23).
      contacts: {
        ...checked('contacts', 'PASS', 12, 12, null),
        extraOnTarget: 2,
        issues: [{ id: 'EXTRA_contacts', severity: 'WARNING', message: '2 contacts item(s) exist on target but not source', dataType: 'contacts' }],
      },
      files: checked('files', 'NOT_VERIFIABLE', 0, 0, 0),
      tasks: checked('tasks', 'SKIPPED', 0, 0, 0),
      totalItemsSource: 55,
      totalItemsTarget: 54,
      totalDiscrepancies: 1,
      totalBytesTransferred: 42_000,
      canProceedToCutover: false,
      recommendations: ['Look at the item that is not on the target.'],
    };
    FIXTURES[REPORT] = { state: 'done', startedAt: at, finishedAt: at, report: { [MAPPING]: report } };
    FIXTURES[DETAIL] = { ...standing, domainStatus: [{ ...standing.domainStatus[0], itemsAdopted: 2 }] };
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}/verify`, { locale: 'nl', phone: true });
      const page = l.page;

      // Check: each result this report has, how far the content was compared,
      // and the size nobody measured. Not *Niet geslaagd*, which it has not.
      expect(await tapOpen(page, 'Wat de resultaten betekenen', 'De aantallen kwamen overeen'), 'what the results mean').toEqual([
        'Geslaagd: De aantallen kwamen overeen en de gecontroleerde inhoud was gelijk.',
        'Geslaagd, met waarschuwingen: Afwijkingen binnen de tolerantie. Beoordeel de problemen voordat u verdergaat.',
        'Niet geverifieerd: Uitgeschakeld of gestopt, of er was niets te controleren. Het blokkeert de overstap niet.',
        'Niet te verifiëren: Ingeschakeld, maar de controle kon niet worden uitgevoerd (kon niet lezen); blokkeert de overstap.',
        'Inhoud deels gecontroleerd: Sommige items uit de steekproef zijn vergeleken; andere konden niet gelezen worden.',
        'Niet gemeten: De nieuwe aanbieder geeft geen grootte, dus die is niet vergeleken.',
      ]); // verify.help.*
      // What the check found, in the reader's words and language (0189 T1, F23):
      // the server's English stays under Technical details, closed.
      const extra = page.getByText('2 items (contacten) staan in het nieuwe account en niet in het oude.', { exact: false }); // verify.issue.extra
      await extra.waitFor({ timeout: 10_000 });
      expect(await extra.isVisible()).toBe(true);
      expect(await page.getByText('exist on target but not source', { exact: false }).isVisible(), 'the server’s English is on the screen').toBe(false);
      // One is said as one, and two as two (0189 T18, r): it read *1 items (agenda) staan*.
      const one = page.getByText('1 item (agenda) staat in het oude account maar niet in het nieuwe.', { exact: false }); // verify.issue.missing.one
      await one.waitFor({ timeout: 10_000 });
      expect(await one.isVisible()).toBe(true);
      expect(await page.locator('main').getByText('1 items', { exact: false }).count(), 'one is said as many').toBe(0);
      // Where this page is in the list of seven, beside its way on (F22).
      const where = page.getByText('Stap 5 van 7.', { exact: true }); // hub.stepOf
      await where.waitFor();
      expect(await where.locator('xpath=..').getByRole('link', { name: 'Volgende stap: Bevestigd →' }).count()).toBe(1);
      await expectItFitsAPhone(page, 'Check, with what its results mean');
      expect(await onlyInAHoverText(page), 'Check says this only to a mouse').toEqual([]);

      // Its heading is the way to the migration itself.
      await page.locator('main h3').getByRole('link', { name: 'Acme Families — mail' }).tap();
      await page.waitForURL((u) => u.pathname === `/mappings/${MAPPING}`, { timeout: 10_000 });
      await page.getByText('Alles blijft staan, en met Controleer en start gaat u later verder.').waitFor({ timeout: 10_000 }); // mappings.action.pause.hint
      expect(await tapOpen(page, 'Waarom?', 'Er starten geen nieuwe rondes.'), 'what a pause does').toEqual([
        'Er starten geen nieuwe rondes. Een ronde die nog loopt, begint aan niets nieuws en maakt af waar die mee bezig was. Een heel groot bestand kan daardoor nog even duren.',
      ]); // mappings.action.pause.why
      // The strip counts what it left, and says why under the same word.
      await page.getByText('2 ongemoeid gelaten: deze stonden al in het nieuwe account, of waren sindsdien gewijzigd').waitFor({ timeout: 10_000 });
      expect(await tapOpen(page, 'Waarom?', 'daarom met rust gelaten'), 'why copies were left as they are').toEqual([
        'Deze stonden al in het nieuwe account, of waren sindsdien gewijzigd, en zijn daarom met rust gelaten. Ze zijn niet overschreven. Ook een bestand waarvan een ander bestand daar de naam heeft, telt hier mee. Dat is niet gekopieerd, en het rapport noemt het.',
      ]); // confirm.progress.leftAsIs.why
      await expectItFitsAPhone(page, 'a migration, with its folds open');
      expect(await onlyInAHoverText(page), 'the migration says this only to a mouse').toEqual([]);
      expect(apiMisses.slice(missesBefore), 'Check or the migration called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Check and the migration on a phone');
      await page.close();
    } finally {
      delete FIXTURES[REPORT];
      FIXTURES[DETAIL] = standing;
    }
  });
});

/**
 * YOUR NEW ADDRESS, ON A PHONE, IN DUTCH (workplan 0168 T7, §6.2). The same
 * flow, from a mailbox at an address nobody can take along: after
 * *Klaarzetten* the step *Uw nieuwe adres* asks before the check, fits the
 * phone, and the check says one line for the Yes. Nothing is written before
 * Start, so there is no fixture for a write: one made on Next would be a call
 * with no fixture, and fail this.
 */
describe('Start a migration, from an address nobody can take along, on a phone (0168 T7)', () => {
  it('asks for the new address between where it goes and the check, and the check says it', async () => {
    const { added } = startFlowFixtures();
    const at = new Date(Date.now() + 60_000).toISOString();
    added['GET /api/connections'] = {
      connections: [
        { id: 'c0000000-0000-4000-8000-000000000001', role: 'source', kind: 'imap', displayName: 'Old mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { host: 'imap.gmail.com', port: '993', username: 'name@gmail.com' } },
        { id: 'c0000000-0000-4000-8000-000000000002', role: 'target', kind: 'soverin', displayName: 'New mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { username: 'first@example.org' } },
      ],
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next('Volgende');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByText('name@gmail.com').first().waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      await page.getByText('Stap 5 van 7').waitFor({ timeout: 10_000 });
      await next('Klaarzetten');
      await page.getByRole('heading', { level: 2, name: 'Uw nieuwe adres' }).waitFor({ timeout: 15_000 });
      await page.getByText('Dat adres blijft bij Google en kan dus niet mee.', { exact: false }).waitFor();
      await expectItFitsAPhone(page, 'Start a migration, your new address');
      await page.getByRole('radio', { name: 'Ja', exact: true }).check();
      // Others moving along: a row of two boxes, which must fit too.
      await page.getByRole('button', { name: 'Adreswijziging toevoegen', exact: true }).click();
      await expectItFitsAPhone(page, 'Start a migration, your new address, with somebody moving along');
      await page.getByRole('button', { name: 'Weghalen', exact: true }).click();
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Controleren, dan starten' }).waitFor({ timeout: 15_000 });
      // Anna is not the one signed in, who confirms it for her (0168 D6).
      await page
        .getByText("name@gmail.com wordt first@example.org in contacten, agenda's, taken en deelrechten, bevestigd door u voor Anna")
        .waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'Start a migration, check, with the new address');
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration with a new address on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * A SECOND MOVE, ON A PHONE, IN DUTCH (workplan 0168; 2026-12-26). The table
 * already holds a row that ends at the address being left: somebody who went
 * from an older address to this one before. The table takes no chain, so the
 * step moves that row on with the new address, and says so before the answer.
 * The unit tests hold the writes and their order, against the table's own
 * rule. What only a browser shows is the sentence drawn on a phone with two
 * addresses in it, one of them long, and the check saying both lines once.
 */
describe('Start a migration, a second move, on a phone (0168)', () => {
  it('says before the answer that the earlier change moves on, and the check says both', async () => {
    const { added } = startFlowFixtures();
    const at = new Date(Date.now() + 60_000).toISOString();
    added['GET /api/connections'] = {
      connections: [
        { id: 'c0000000-0000-4000-8000-000000000001', role: 'source', kind: 'imap', displayName: 'Old mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { host: 'imap.gmail.com', port: '993', username: 'name@gmail.com' } },
        { id: 'c0000000-0000-4000-8000-000000000002', role: 'target', kind: 'soverin', displayName: 'New mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { username: 'first@example.org' } },
      ],
    };
    // What the organisation's table already holds: an older address that became
    // the one Anna leaves now. A long one, since an address has nowhere to break.
    const EARLIER = 'hendrik-jan.van.der.heijden@een-oudere-aanbieder.example';
    // Every case has the table, empty: put back as it was, not taken away.
    const tableBefore = FIXTURES['GET /api/address-changes'];
    added['GET /api/address-changes'] = {
      rows: [
        {
          oldAddress: EARLIER,
          oldKey: EARLIER,
          newAddress: 'name@gmail.com',
          state: 'confirmed',
          setBy: 'admin@example.org',
          setByYou: false,
          confirmedBy: 'admin@example.org',
          confirmedByYou: false,
          confirmedByThePerson: false,
          createdAt: '2026-11-22T10:00:00.000Z',
          confirmedAt: '2026-11-22T10:00:00.000Z',
          person: null,
        },
      ],
      door: 'api',
      file: null,
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next('Volgende');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByText('name@gmail.com').first().waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      await page.getByText('Stap 5 van 7').waitFor({ timeout: 10_000 });
      await next('Klaarzetten');
      await page.getByRole('heading', { level: 2, name: 'Uw nieuwe adres' }).waitFor({ timeout: 15_000 });
      await page.getByText('Dat adres blijft bij Google en kan dus niet mee.', { exact: false }).waitFor();
      // start.address.follows: said before the answer, in the table's own last words.
      await page
        .getByText(
          `${EARLIER} wordt nu name@gmail.com. Krijgt name@gmail.com een nieuw adres, dan krijgt ${EARLIER} dat ook: elk oud adres gaat meteen naar het nieuwe.`,
          { exact: true },
        )
        .waitFor({ timeout: 10_000 });
      expect(await page.getByRole('radio', { checked: true }).count(), 'no answer is chosen for the person').toBe(0);
      await expectItFitsAPhone(page, 'Start a migration, your new address, a second move');
      await page.getByRole('radio', { name: 'Ja', exact: true }).check();
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Controleren, dan starten' }).waitFor({ timeout: 15_000 });
      // Anna is not the one signed in, who confirms it for her (0168 D6).
      await page
        .getByText("name@gmail.com wordt first@example.org in contacten, agenda's, taken en deelrechten, bevestigd door u voor Anna")
        .waitFor({ timeout: 10_000 });
      // The row that moved on is nobody's and was confirmed, so it stays so, for her.
      await page
        .getByText(`${EARLIER} wordt first@example.org in contacten, agenda's, taken en deelrechten, bevestigd door u voor Anna`)
        .waitFor({ timeout: 10_000 });
      expect(await page.getByText(`${EARLIER} wordt name@gmail.com`, { exact: false }).count(), 'said as what it was, too').toBe(0);
      await expectItFitsAPhone(page, 'Start a migration, check, a second move');
      // Nothing is written before Start, here as anywhere.
      expect(apiBodies.slice(bodiesBefore).filter((b) => b.key.includes('address-changes'))).toEqual([]);
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration, a second move, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/address-changes'] = tableBefore;
    }
  });

  // GOING BACK (2026-12-27). The row that ends at the address being left
  // starts at the new account's own address: Anna once went from
  // first@example.org to name@gmail.com, and goes back. That row cannot move
  // on, the table takes no row the other way round, and the step said nothing
  // until Start was refused. The unit tests hold the refusal, in the table's
  // own words, and the way out. What only a browser shows is the sentence
  // under the question on a phone, in Dutch, in the colour of a thing to do,
  // with no answer chosen and nothing written.
  it('says to somebody going back what stands and the way out, before the answer', async () => {
    const { added } = startFlowFixtures();
    const at = new Date(Date.now() + 60_000).toISOString();
    added['GET /api/connections'] = {
      connections: [
        { id: 'c0000000-0000-4000-8000-000000000001', role: 'source', kind: 'imap', displayName: 'Old mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { host: 'imap.gmail.com', port: '993', username: 'name@gmail.com' } },
        { id: 'c0000000-0000-4000-8000-000000000002', role: 'target', kind: 'soverin', displayName: 'New mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { username: 'first@example.org' } },
      ],
    };
    const tableBefore = FIXTURES['GET /api/address-changes'];
    added['GET /api/address-changes'] = {
      rows: [
        {
          oldAddress: 'first@example.org',
          oldKey: 'first@example.org',
          newAddress: 'name@gmail.com',
          state: 'confirmed',
          setBy: 'admin@example.org',
          setByYou: false,
          confirmedBy: 'admin@example.org',
          confirmedByYou: false,
          confirmedByThePerson: false,
          createdAt: '2026-11-22T10:00:00.000Z',
          confirmedAt: '2026-11-22T10:00:00.000Z',
          person: null,
        },
      ],
      door: 'api',
      file: null,
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next('Volgende');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByText('name@gmail.com').first().waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      await next('Klaarzetten');
      await page.getByRole('heading', { level: 2, name: 'Uw nieuwe adres' }).waitFor({ timeout: 15_000 });
      // start.address.turnsAround, naming the table by its heading (addresses.table.heading).
      const told = page.getByText(
        'first@example.org wordt nu name@gmail.com. Wilt u terug naar first@example.org, verwijder die wijziging dan eerst onder Adreswijzigingen.',
        { exact: true },
      );
      await told.waitFor({ timeout: 10_000 });
      // Not the sentence of a row that moves on: this one would become itself.
      expect(await page.getByText('dan krijgt first@example.org dat ook', { exact: false }).count()).toBe(0);
      expect(await page.getByRole('radio', { checked: true }).count(), 'no answer is chosen for the person').toBe(0);
      // The question is described by it, for whoever does not see where it stands.
      const question = page.getByRole('group', { name: 'first@example.org gebruiken in plaats van name@gmail.com?' });
      expect(await question.getAttribute('aria-describedby'), 'the question is not described by the sentence').toContain(
        (await told.getAttribute('id')) ?? 'no id',
      );
      await expectItFitsAPhone(page, 'Start a migration, your new address, somebody going back');
      // Nothing is written before Start, here as anywhere.
      expect(apiBodies.slice(bodiesBefore).filter((b) => b.key.includes('address-changes'))).toEqual([]);
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration, somebody going back, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/address-changes'] = tableBefore;
    }
  });
});


/**
 * A NEW LOGIN ON ANOTHER DOMAIN, ON A PHONE, IN DUTCH (workplan 0168; the
 * owner, 2026-11-23, decision (b)). An address at an own domain, leaving for
 * an account that signs in on another: the step asks by itself, says the new
 * address is on another domain with the owner's hint, fits the phone, and a
 * No goes on to the check with nothing written.
 */
describe('Start a migration, from an own domain to a login on another domain, on a phone (0168)', () => {
  it('asks by itself, with the hint, and a No writes nothing', async () => {
    const { added } = startFlowFixtures();
    const at = new Date(Date.now() + 60_000).toISOString();
    added['GET /api/connections'] = {
      connections: [
        { id: 'c0000000-0000-4000-8000-000000000001', role: 'source', kind: 'imap', displayName: 'Old mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { host: 'imap.example.nl', port: '993', username: 'name@example.nl' } },
        { id: 'c0000000-0000-4000-8000-000000000002', role: 'target', kind: 'soverin', displayName: 'New mail', status: 'connected', createdAt: at, usedByMigrations: 0, knownValues: { username: 'first@example.org' } },
      ],
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const page = l.page;
      const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next('Volgende');
      await page.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByText('name@example.nl').first().waitFor({ timeout: 10_000 });
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
      expect(await page.getByRole('checkbox', { name: 'Ik krijg ook een ander e-mailadres' }).isChecked()).toBe(false);
      await page.getByText('Stap 5 van 7').waitFor({ timeout: 10_000 });
      await next('Klaarzetten');
      await page.getByRole('heading', { level: 2, name: 'Uw nieuwe adres' }).waitFor({ timeout: 15_000 });
      await page
        .getByText(
          'first@example.org staat op een ander domein dan name@example.nl. Kies Nee als first@example.org maar tijdelijk is, tot uw eigen domein meekomt.',
        )
        .waitFor({ timeout: 10_000 });
      expect(await page.getByRole('radio', { checked: true }).count(), 'no answer is chosen for the person').toBe(0);
      await expectItFitsAPhone(page, 'Start a migration, your new address, a login on another domain');
      await page.getByRole('radio', { name: 'Nee, laat het zoals het is', exact: true }).check();
      await next('Volgende');
      await page.getByRole('heading', { level: 2, name: 'Controleren, dan starten' }).waitFor({ timeout: 15_000 });
      expect(await page.getByText(/ wordt first@example\.org in contacten/).count()).toBe(0);
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration with a login on another domain on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * THE ADDRESS PRESS OVER PLAIN HTTP (workplan 0006 X, F17; 0168 D5). *Apply the
 * new addresses here too* names the table its page showed, by a SHA-256. A
 * browser hands a page `crypto.subtle` only in a secure context: over https, or
 * from the computer it runs on. A page reached by a name over plain http, as an
 * appliance on a home network is, takes the hash itself
 * (`apps/web/src/services/sha256.ts`), and before it did, no press there was
 * ever sent. The unit test takes `crypto.subtle` away; here the browser does.
 */
describe('the address press, on a page served over plain http (0006 X, F17)', () => {
  it('names the table the page showed, where the browser gives the page no hash of its own', async () => {
    const TABLE = 'GET /api/address-changes';
    const DETAIL = `GET /api/migrations/${MAPPING}`;
    const APPLY = `POST /api/migrations/${MAPPING}/address-changes/apply`;
    const tableBefore = FIXTURES[TABLE];
    const standing = FIXTURES[DETAIL] as { domainStatus: object[] };
    /** A row of the organisation's table (`AddressChange`), as `GET /api/address-changes` answers it. */
    const row = (oldAddress: string, newAddress: string, state: 'proposed' | 'confirmed') => ({
      oldAddress,
      oldKey: oldAddress.toLowerCase(),
      newAddress,
      state,
      setBy: 'Anna',
      setByYou: true,
      confirmedBy: state === 'confirmed' ? 'Anna' : null,
      confirmedByYou: state === 'confirmed',
      confirmedByThePerson: false,
      createdAt: '2026-12-20T09:00:00.000Z',
      confirmedAt: state === 'confirmed' ? '2026-12-20T09:05:00.000Z' : null,
      person: null,
    });
    // Oldest first, as the server gives them; one nobody confirmed, and one with a letter that is two bytes.
    const wim = row('Wim@example.com', 'wim@example.org', 'confirmed');
    const daan = row('daan@example.com', 'daan@example.org', 'proposed');
    const anna = row('anna@example.com', 'anna@bücher.example', 'confirmed');
    FIXTURES[TABLE] = { rows: [wim, daan, anna], door: 'api', file: null };
    // Past the switch, with three copies that wait for the press.
    FIXTURES[DETAIL] = {
      ...standing,
      status: 'cutover',
      syncConfig: { domains: ['email', 'contact'] },
      domainStatus: [
        ...standing.domainStatus,
        { ...standing.domainStatus[0], domain: 'contact', lastPass: { addressChangesWaiting: 3 } },
      ],
    };
    FIXTURES[APPLY] = new FromBody((body) => ({ id: MAPPING, applied: true, ...(body as { digest: string }), rows: 2 }));
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    // This suite's own server under a name: over plain http, only this computer's own address is a secure context.
    const byName = await chromium.launch({
      ...(existsSync(EXPLICIT_CHROMIUM) ? { executablePath: EXPLICIT_CHROMIUM } : {}),
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--no-proxy-server',
        '--host-resolver-rules=MAP ownpace.example.test 127.0.0.1',
      ],
    });
    try {
      const l = await open(`/mappings/${MAPPING}`, {
        on: byName,
        base: BASE.replace('127.0.0.1', 'ownpace.example.test'),
      });
      const page = l.page;
      expect(new URL(page.url()).hostname).toBe('ownpace.example.test');
      expect(
        await page.evaluate(() => ({ secure: window.isSecureContext, subtle: typeof globalThis.crypto.subtle })),
        'this page is a secure context, so it proves nothing about one that is not',
      ).toEqual({ secure: false, subtle: 'undefined' });

      await page.getByRole('button', { name: 'Apply the new addresses here too', exact: true }).click(); // addresses.mapping.apply
      await page.getByRole('status').filter({ hasText: 'The next pass applies the new addresses here.' }).waitFor({ timeout: 10_000 });

      // The confirmed rows, by old address, hashed by node: the bytes the server compares.
      const table = 'ownpace-address-table-v1\n["anna@example.com","anna@bücher.example"]\n["wim@example.com","wim@example.org"]\n';
      const digest = createHash('sha256').update(table, 'utf8').digest('hex');
      expect(apiBodies.slice(bodiesBefore)).toEqual([{ key: APPLY, body: { digest } }]);
      expect(addressTablePressDigest([wim, anna]), 'the server takes the digest of other bytes').toBe(digest);
      expect(apiMisses.slice(missesBefore), 'the migration called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the migration over plain http');
    } finally {
      await byName.close();
      FIXTURES[TABLE] = tableBefore;
      FIXTURES[DETAIL] = standing;
      delete FIXTURES[APPLY];
    }
  });
});

/**
 * A FOLDER THE NEW ACCOUNT WOULD NOT MAKE, ON A PHONE, IN DUTCH (0055 T3 (e);
 * 2026-12-24). The passes go on without it, and this page is where its owner
 * reads which folder it is and what was answered. A data type with such a
 * folder never finishes a pass, so the line above it must not say for ever that
 * older items are still coming. The rows and the note come from the functions a
 * deployment makes them with.
 */
describe('a folder the new account would not make, on a phone, in Dutch (0055 T3 (e))', () => {
  it('names it with what was answered, and promises no older items', async () => {
    const DETAIL = `GET /api/migrations/${MAPPING}`;
    const PROGRESS = 'GET /api/migrations/progress';
    const HISTORY = `GET /api/migrations/${MAPPING}/runs`;
    const [detail, progress, history] = [FIXTURES[DETAIL], FIXTURES[PROGRESS], FIXTURES[HISTORY]] as [
      { domainStatus: object[] },
      { mappings: Array<{ domains: object[] }> },
      { runs: object[] },
    ];
    const folder = 'Administratie/Belastingdienst/Bijlagen_en_bewijsstukken_per_kwartaal_2019-2024';
    const answered = `MKCOL failed for ${folder} with status 403: Could not create directory`;
    const [note] = [
      unreadCollectionsNote('file', [
        {
          collection: folder,
          name: folder,
          side: 'target',
          error: answered,
          errorWithoutNames: 'MKCOL failed with status 403',
          category: 'target_refused',
          reference: '0a1b2c3d',
        },
      ]),
    ];
    const files = {
      domain: 'file',
      state: 'in_progress',
      itemsSynced: 214,
      itemsFailed: 0,
      bytesTransferred: 3000,
      updatedAt: new Date().toISOString(),
      lastError: note!.note,
      lastErrorCategory: note!.category,
      failedSide: note!.side,
      lastErrorReference: note!.reference,
    } as Parameters<typeof buildDomainStatusReports>[0][number];
    FIXTURES[DETAIL] = {
      ...detail,
      syncConfig: { domains: ['email', 'file'] },
      domainStatus: [...detail.domainStatus, ...buildDomainStatusReports([files], [])],
      window: { recentOnly: false, since: '2026-09-25T00:00:00.000Z', in: ['email', 'file'], copying: [] },
    };
    const [mine] = progress.mappings;
    FIXTURES[PROGRESS] = {
      ...progress,
      mappings: [{ ...mine, domains: [...mine!.domains, { domain: 'file', state: 'in_progress', phase: 'active', itemsSynced: 214, bytesTransferred: 3000 }] }],
    };
    // A pass that failed stands open in the history, with the server's words in its log.
    const failed = { level: 'error', message: `file sync failed: ${answered}`, at: new Date().toISOString() };
    FIXTURES[HISTORY] = { runs: [{ ...history.runs[0], status: 'failed', errors: 1, events: [failed] }] };
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByText(folder).first().waitFor({ timeout: 15_000 });
      await page.getByText(failed.message).waitFor({ timeout: 15_000 });
      const said = await l.text();
      expect(said).toContain(`The destination would not make it, and answered: ${answered}. `);
      expect(said).toContain('Referentie: 0a1b2c3d'); // failure.reference
      expect(said, 'the page promises items no pass can bring').not.toContain('Oudere items komen nog'); // people.line.olderComing
      await expectItFitsAPhone(page, "a migration's page with a folder left out");
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "a migration's page with a folder left out");
      await page.close();
    } finally {
      FIXTURES[DETAIL] = detail;
      FIXTURES[PROGRESS] = progress;
      FIXTURES[HISTORY] = history;
    }
  });
});

/**
 * A MIGRATION THROUGH THE DRIVE CARD, ON ITS OWN PAGE, ON A PHONE, IN DUTCH
 * (2026-12-27; workplan 0153 T1). The detail route says what a migration
 * reads from in its source connection's kind, `google_drive` for the Drive
 * card, and the section that changes the export format asked a list written
 * in the wizard's types, `google-drive`. It drew nothing: the card that
 * carries Google's files by default had nowhere to change the format after
 * the migration was made. No case of this suite drew that section at all.
 * The unit tests hold which kinds it is drawn for. What only a browser shows
 * is the section on the page as the server's answer makes it, on a phone.
 */
describe('a migration through the Drive card: the export format on its own page, on a phone (0153)', () => {
  it('is offered where the detail route says google_drive, with its four kinds and nothing chosen for the person', async () => {
    const DETAIL = `GET /api/migrations/${MAPPING}`;
    const FAILURES = `GET /api/migrations/${MAPPING}/failures`;
    const detail = FIXTURES[DETAIL] as { domainStatus: Array<Record<string, unknown>> };
    FIXTURES[DETAIL] = {
      ...detail,
      name: 'Acme Families — bestanden',
      // The source connection's kind, as `GET /api/migrations/:id` answers it (`sourceConn.kind`).
      sourceType: 'google_drive',
      targetType: 'webdav',
      sourceConfig: {},
      targetConfig: {},
      syncConfig: { domains: ['file'] },
      domainStatus: [{ ...detail.domainStatus[0], domain: 'file' }],
    };
    // What the section counts from: nothing refused by a format so far.
    FIXTURES[FAILURES] = {
      [MAPPING]: { migrationStatus: 'active', needsDecision: [], retrying: [], howToResolve: FAILURE_GUIDANCE },
    };
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      // settings.exportPolicy
      await page.getByText('Exportformaat voor Google-bestanden', { exact: true }).waitFor({ timeout: 15_000 });
      // The chooser (account.nativePolicy), with a box for each of the four kinds Google has a format for.
      const chooser = page.getByRole('group', { name: 'Google Documenten, Spreadsheets, Presentaties en Tekeningen' });
      await chooser.waitFor({ timeout: 10_000 });
      expect(await chooser.getByRole('combobox').count(), 'a box for each kind').toBe(4);
      await expectItFitsAPhone(page, "a Drive migration's page with the export format");
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "a Drive migration's page with the export format");
      await page.close();
    } finally {
      FIXTURES[DETAIL] = detail;
      delete FIXTURES[FAILURES];
    }
  });
});

/**
 * THE SWITCH ON DELETIONS, FOR SOMEBODY WHO IS NOT THE OWNER, ON A PHONE, IN
 * DUTCH (2026-12-27; workplan 0019 T3, ADR-0031). Turning the unattended
 * removal of moved files' old copies on or off is the owner's alone at its
 * door, and the two presses were drawn for whoever opened the page. An admin
 * pressed, twice for *on*, and read "Insufficient permissions". Every former
 * member is an admin since the roles became two. The unit tests hold who is
 * offered what. What only a browser shows: the role comes from `GET /api/me`
 * after the page is up, and the press must be gone once it has.
 */
describe('the switch on Deletions, for somebody who is not the owner, on a phone (0019 T3)', () => {
  it('says who can change it and offers no press to an admin, and the owner has the press', async () => {
    const ME = 'GET /api/me';
    const QUEUE = `GET /api/migrations/${MAPPING}/deletions`;
    const FLAG = `GET /api/migrations/${MAPPING}/apply-deletions`;
    const me = FIXTURES[ME] as Record<string, unknown>;
    FIXTURES[QUEUE] = {
      [MAPPING]: {
        migrationStatus: 'active',
        afterCutover: [],
        confirmed: [],
        watching: [],
        acknowledged: [],
        whatThisMeans: DELETIONS_MEANING,
        howToResolve: DELETION_GUIDANCE,
        earlierExports: { waiting: [], kept: [] },
      },
    };
    FIXTURES[FLAG] = { autoApplyRelocations: false, source: 'mapping' };
    const missesBefore = apiMisses.length;
    const turnOn = 'Automatisch verwijderen inschakelen'; // autoApply.turnOn
    const ownerOnly = 'Alleen de eigenaar van de organisatie kan dit aan- of uitzetten.'; // autoApply.ownerOnly
    try {
      // As an admin, which is what `GET /api/me` says of whoever is signed in.
      FIXTURES[ME] = { ...me, role: 'admin', tenants: [{ tenantId: TENANT, role: 'admin' }] };
      const asAdmin = await open(`/mappings/${MAPPING}/deletions`, { locale: 'nl', phone: true });
      await asAdmin.page.getByText(ownerOnly, { exact: true }).waitFor({ timeout: 15_000 });
      expect(await asAdmin.page.getByRole('button', { name: turnOn }).count(), 'an admin is offered the owner’s press').toBe(0);
      await expectItFitsAPhone(asAdmin.page, 'Deletions, for an admin');
      expectClean(asAdmin, 'Deletions, for an admin');
      await asAdmin.page.close();

      // And as the owner: the press, and no sentence about who can.
      FIXTURES[ME] = me;
      const asOwner = await open(`/mappings/${MAPPING}/deletions`, { locale: 'nl', phone: true });
      await asOwner.page.getByRole('button', { name: turnOn }).waitFor({ timeout: 15_000 });
      expect(await asOwner.page.getByText(ownerOnly, { exact: true }).count()).toBe(0);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(asOwner, 'Deletions, for the owner');
      await asOwner.page.close();
    } finally {
      FIXTURES[ME] = me;
      delete FIXTURES[QUEUE];
      delete FIXTURES[FLAG];
    }
  });
});

/**
 * THE COUNT OF AN ACCOUNT ITS PERSON CONNECTED, ON A PHONE, IN DUTCH (ADR-0035
 * decision 5). What their folders are called, and the provider's words about a
 * file of theirs, are not the owner's to read. What stays behind is, by its
 * reason, and so is a count that stopped. The rows pass the function the API
 * answers them with, so the page is given what a deployment would give it.
 */
describe('Review and start, for an account its person connected, on a phone (ADR-0035)', () => {
  it('counts without naming a folder, and says why a message stays behind', async () => {
    const { NEW, added } = startFlowFixtures();
    const discoveredAt = new Date(Date.now() + 60_000).toISOString();
    const rows: readonly DiscoveryRecord[] = [
      {
        domain: 'email',
        collections: 4,
        items: 18_734,
        bytes: 3_400_000_000,
        discoveredAt,
        perCollection: [
          { name: 'Postvak IN', items: 18_520 },
          { name: 'Verjaardag van opa', items: 214 },
          { name: 'Weggegooid', items: 412, excluded: 'trash' },
          { name: 'Reclame van de buren', items: 88, excluded: 'junk' },
        ],
      },
      { domain: 'file', collections: 3, items: 96, bytes: 210_000_000, discoveredAt, lastError: 'Could not read "Gedicht voor opa.odt"' },
    ];
    const detail = added[`GET /api/migrations/${NEW}`] as object;
    Object.assign(FIXTURES, added, {
      [`GET /api/migrations/${NEW}`]: { ...detail, syncConfig: { domains: ['email', 'file'], schedule: '0 2 * * *' } },
      [`GET /api/migrations/${NEW}/discovery`]: { mappingId: NEW, discovered: true, domains: rows.map(withheldDiscovery) },
    });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${NEW}/confirm`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('cell', { name: '18.734', exact: true }).waitFor({ timeout: 15_000 });
      const said = await l.text();
      // discovery.leftOut.many, with discovery.leftOut.trash and .junk for the two names
      expect(said).toContain('500 berichten blijven achter: Prullenbak (412) en Spam (88).');
      expect(said).toContain('Deze mappen worden niet gekopieerd.'); // discovery.leftOut.how, in part
      expect(said).toContain('Gestopt op een fout'); // discovery.errorWithheld.cell
      expect(said).toContain('de persoon heeft dit account zelf verbonden'); // discovery.errorWithheld, in part
      for (const theirs of ['Postvak IN', 'Verjaardag', 'Weggegooid', 'Reclame', 'Gedicht']) {
        expect(said, "the owner reads a name out of the person's own account").not.toContain(theirs);
      }
      await expectItFitsAPhone(page, "the count of a person's own account");
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "the count of a person's own account");
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * WHAT IS CONFIRMED OF THAT ACCOUNT, ON A PHONE, IN DUTCH (ADR-0035 decision 5;
 * the owner, 2026-12-24). A row of this list names a message, a file or a
 * contact, so the owner reads how many of each type have which result. The
 * answer comes from the functions the API makes it with, over items that have
 * names, and the download is the numbers.
 */
describe('What is confirmed, for an account its person connected, on a phone (ADR-0035)', () => {
  it('counts per type and result, names nothing, and downloads the counts', async () => {
    const theirs = ['Verjaardag van opa', 'Gedicht voor opa.odt'];
    const item = (domain: 'email' | 'file', state: RowState): ConfirmedRowView => ({
      domain,
      state,
      collection: theirs[0]!,
      naturalKey: `${theirs[0]}/${theirs[1]}`,
      claim: 'byte-hash',
      confirmedAt: new Date(Date.now() - 3_600_000).toISOString(),
    });
    const account = [
      ...Array.from({ length: 1284 }, () => item('email', 'verified')),
      ...Array.from({ length: 2 }, () => item('email', 'missing')),
      ...Array.from({ length: 96 }, () => item('file', 'verified')),
      item('file', 'unchecked'),
    ];
    const list = confirmedList(account, { limit: 0 });
    const counts = confirmedCountsOf();
    for (const row of account) counts.add(row);
    const address = `/api/migrations/${MAPPING}/confirmed-list`;
    const added: Record<string, unknown> = {
      [`GET ${address}`]: {
        [MAPPING]: {
          migrationStatus: 'active',
          verified: list.verified,
          total: list.total,
          byState: list.byState,
          rows: unnamedRowsOf(counts.result()),
          namesWithheld: counts.result(),
          lastPass: { state: 'done', startedAt: new Date(Date.now() - 3_700_000).toISOString(), finishedAt: new Date(Date.now() - 3_600_000).toISOString() },
        },
      },
      [`GET ${address}/export`]: new PageAt(() => ({
        html: confirmedCountsCsv(counts.result()),
        headers: { 'content-type': 'text/csv; charset=utf-8' },
      })),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}/confirmed`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('cell', { name: '1.284', exact: true }).waitFor({ timeout: 15_000 });
      const rows = await page.getByRole('row').evaluateAll((all) => all.map((r) => [...r.children].map((c) => c.textContent)));
      expect(rows).toEqual([
        ['Type', 'Resultaat', 'Items'],
        ['E-mail', 'Geverifieerd', '1.284'],
        ['E-mail', 'Ontbreekt', '2'],
        ['Bestanden', 'Geverifieerd', '96'],
        ['Bestanden', 'Niet gecontroleerd', '1'],
      ]);
      const said = await l.text();
      expect(said).toContain('de persoon heeft dit account zelf verbonden'); // confirmed.withheld, in part
      expect(said).not.toContain('Elk item is teruggelezen en kwam overeen'); // confirmed.allVerified
      for (const name of [...theirs, 'naam niet vastgelegd']) expect(said).not.toContain(name);
      await expectItFitsAPhone(page, "what is confirmed of a person's own account");

      const [file] = await Promise.all([
        page.waitForEvent('download', { timeout: 15_000 }),
        page.getByRole('button', { name: 'Download de aantallen' }).click(), // confirmed.export.counts
      ]);
      const saved = readFileSync(await file.path(), 'utf8');
      expect(saved.split('\r\n').slice(1, 3)).toEqual(['email,verified,1284', 'email,missing,2']);
      for (const name of theirs) expect(saved).not.toContain(name);

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "what is confirmed of a person's own account");
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * THE SAME LIST BY ITEM, AS WIDE AS A PHONE SHOWS IT THAT WAS ASKED FOR THE DESKTOP PAGE (the owner's screenshot, 2027-01-01). Each
 * column there may break a long path anywhere, and the one that holds a single word may not: *Bestanden* stood as *Besta* and *nden*.
 */
describe('The list of what is confirmed, item by item, where its columns are narrow', () => {
  it.each(['nl', 'en'] as const)('breaks a folder and a name where it must, and no type of item (%s)', async (locale) => {
    const row = (domain: ConfirmedRowView['domain'], folder: string, name: string): ConfirmedRowView => ({
      domain, state: 'unchecked', collection: folder, naturalKey: `${folder}/${name}`, claim: 'none', confirmedAt: null,
    });
    const long = 'Foto’s van de vakantie/Telefoon en camera van iedereen die mee was/nog uitzoeken en samenvoegen';
    const account = [
      row('file', long, 'IMG_20260206_135822_met_een_lange_naam_die_nergens_een_spatie_heeft.jpg'),
      row('calendar', long, 'afspraak'),
      row('email', long, 'bericht'),
      row('contact', long, 'contact'),
      row('task', long, 'taak'),
    ];
    const list = confirmedList(account, { limit: 50 });
    const address = `GET /api/migrations/${MAPPING}/confirmed-list`;
    FIXTURES[address] = {
      [MAPPING]: { migrationStatus: 'active', verified: list.verified, total: list.total, byState: list.byState, rows: list.rows, lastPass: { state: 'never' } },
    };
    try {
      const l = await open(`/mappings/${MAPPING}/confirmed`, { locale });
      const { page } = l;
      for (const width of [640, 768, 980]) {
        await page.setViewportSize({ width, height: 900 });
        const types = page.locator('tbody tr td:first-child');
        await types.first().waitFor({ timeout: 15_000 });
        const lines = await types.evaluateAll((cells) =>
          cells.map((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            return [cell.textContent, new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size];
          }),
        );
        expect(lines, `at ${width}`).toHaveLength(account.length);
        expect(lines.filter(([, many]) => many !== 1), `a type of item on two lines at ${width}`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `the page is wider than the screen at ${width}`).toBe(true);
      }
      expectClean(l, 'the confirmed list with long paths');
      await page.close();
    } finally {
      delete FIXTURES[address];
    }
  });
});

/**
 * A count with two calendars somebody else shares with the account (workplan
 * 0171 T6), answered as the API answers it: the stored count stays, and each
 * read says what is copied by the choice the screen sent last. `personsOwn` is
 * the account its person connected, whose rows pass the API's own function.
 */
function sharedCalendarFixtures(id: string, personsOwn = false): Record<string, unknown> {
  const read = `GET /api/migrations/${id}/discovery`;
  const stored: DiscoveryRecord = {
    domain: 'calendar',
    collections: 3,
    items: 1_204,
    discoveredAt: new Date(Date.now() + 60_000).toISOString(),
    perCollection: [
      { name: 'Agenda', items: 1_204 },
      { name: 'Voetbalteam O11', items: 62, notOwned: { path: '/dav/voetbal/', owner: 'trainer@example.nl', copied: false } },
      { name: 'Rooster van kantoor', items: 118, notOwned: { path: '/dav/rooster/', owner: 'Een collega', copied: false } },
    ],
  };
  const answer = (copyNotOwned: CalendarsSetting['copyNotOwned']) => {
    const row = countedAsChosen(stored, { copyNotOwned });
    return { mappingId: id, discovered: true, domains: [personsOwn ? withheldDiscovery(row) : row] };
  };
  return {
    [read]: answer([]),
    [`PUT /api/migrations/${id}`]: new FromBody((body) => {
      FIXTURES[read] = answer((body as { calendars: CalendarsSetting }).calendars.copyNotOwned);
      return { id };
    }),
  };
}

/** The same, for the migration *Review and start* is opened on. */
function reviewSharedCalendars(personsOwn = false): { NEW: string; added: Record<string, unknown> } {
  const { NEW, added } = startFlowFixtures();
  const detail = added[`GET /api/migrations/${NEW}`] as object;
  return {
    NEW,
    added: {
      ...added,
      ...sharedCalendarFixtures(NEW, personsOwn),
      [`GET /api/migrations/${NEW}`]: { ...detail, syncConfig: { domains: ['calendar'], schedule: '0 2 * * *' } },
    },
  };
}

/**
 * WHAT STAYS BEHIND, SAID WHERE A PERSON DECIDES TO START (workplan 0189 T18,
 * small finding c). Six things the site's page *Known limitations* names were
 * not in the app's own list, which is the one a person reads at the moment
 * they start. The unit tests hold each row, and that the site still says the
 * same. What only a browser shows is the list drawn on a phone, in Dutch,
 * narrowed to the one migration it is shown for: a mailbox on a mail server.
 */
describe('what stays behind of a mailbox is in the list before Start, on a phone (0189 T18, c)', () => {
  it("Review and start names a mailbox's settings under what is not copied, and nothing about files or calendars", async () => {
    const { NEW, added } = startFlowFixtures();
    // The list as the API serves it: the app's own, whole. The page narrows it to this migration.
    Object.assign(FIXTURES, { ...added, 'GET /api/scope-manifest': SCOPE_MANIFEST });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${NEW}/confirm`, { locale: 'nl', phone: true });
      const { page } = l;
      const list = page.getByRole('region', { name: 'Wat wordt gekopieerd, en wat niet', exact: true }); // scope.title
      await list.waitFor({ timeout: 15_000 });
      const row = list.getByRole('listitem').filter({ hasText: 'Instellingen van uw mailbox' });
      await row.waitFor({ timeout: 10_000 });
      expect(await row.innerText()).toContain('Filterregels, handtekeningen en afwezigheidsberichten gaan niet mee.');
      // Under the column that says so, with the folders that are not copied.
      const column = row.locator('xpath=ancestor::div[1]');
      expect(await column.innerText()).toContain('Wordt niet gekopieerd'); // scope.doesNotMigrate
      expect(await column.innerText()).toContain('Prullenbak en spam');
      // In its fold: what to do about it.
      await row.locator('summary').click();
      await row.getByText('U stelt dat bij uw nieuwe aanbieder opnieuw in.', { exact: false }).waitFor({ timeout: 5_000 });
      // A mailbox on a mail server holds no files and no calendar, and is told nothing of them.
      const said = await list.innerText();
      for (const not of ['Eerdere versies en opmerkingen', 'Kleuren en meldingen van uw agenda', 'Teammappen in een zakelijke Dropbox', 'Losse bestanden']) {
        expect(said, `the list of a mailbox names ${not}`).not.toContain(not);
      }
      await expectItFitsAPhone(page, 'Review and start, with what stays behind of a mailbox');
      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Review and start, with what stays behind of a mailbox');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * A PERSON YOU CAN DELETE (workplan 0189 T18, finding F31). The privacy policy
 * says a person's name, their address for links and how their pages speak to
 * them are kept *until you delete that person* (§4.6), and no screen could.
 *
 * Walked in Dutch on a phone, with the keyboard: the card asks first and says
 * what goes and what stays, the safe answer holds focus, a no gives focus
 * back, the yes keeps focus while it works and sends once, and Migrations
 * says it once, with the migrations that are nobody's now under their heading.
 */
describe('a person can be deleted from their page, in Dutch on a phone (0189 T18, F31)', () => {
  it('asks first with what goes and what stays, deletes once, and Migrations says it above the migrations that are nobody’s now', async () => {
    const peopleKey = 'GET /api/people';
    const before = FIXTURES[peopleKey];
    const gone = `DELETE /api/people/${PERSON}`;
    // Answered as `deletePerson` answers, and from then on the lists name nobody.
    FIXTURES[gone] = new FromBody(() => {
      FIXTURES[peopleKey] = { people: [], unassigned: [{ id: MAPPING, status: 'active' }] };
      return new Answer(200, {}, { deleted: true, unassigned: [MAPPING] });
    });
    // Anna has a progress link that works, so the question says what ends with it.
    const linksKey = `GET /api/people/${PERSON}/links`;
    const linksBefore = FIXTURES[linksKey];
    FIXTURES[linksKey] = {
      links: [
        {
          id: 'd0000000-0000-4000-8000-0000000000d7',
          purpose: 'view',
          state: 'live',
          createdAt: new Date(Date.now() - 86_400_000).toISOString(),
          createdBy: 'owner-a',
          expiresAt: new Date(Date.now() + 89 * 86_400_000).toISOString(),
          usedAt: null,
          revokedAt: null,
        },
      ],
    };
    const [missesBefore, askedBefore] = [apiMisses.length, apiAsked.length];
    try {
      const l = await open(`/people/${PERSON}`, { locale: 'nl', phone: true });
      const { page } = l;
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });
      const deletes = () => apiAsked.slice(askedBefore).filter((key) => key === gone).length;

      // THE CARD is the last of the page, and says what it does before anything is pressed.
      const card = page.getByRole('region', { name: 'Deze persoon verwijderen', exact: true }); // person.delete.title
      await card.waitFor({ timeout: 15_000 });
      expect(await card.innerText()).toContain('Dit verwijdert wat u voor Anna hebt ingevuld, niet de migraties.'); // person.delete.hint
      expect(
        await card.evaluate((el) => {
          const cards = [...document.querySelectorAll('main section')];
          return cards[cards.length - 1] === el;
        }),
        'the card to delete a person is not the last on their page',
      ).toBe(true);

      // THE PRESS ASKS, and sends nothing.
      const ask = card.getByRole('button', { name: 'Anna verwijderen…', exact: true }); // person.delete.open
      await ask.focus();
      await page.keyboard.press('Enter');
      const question = card.getByRole('group', { name: 'Anna verwijderen?', exact: true }); // person.delete.question
      await question.waitFor({ timeout: 5_000 });
      expect(deletes()).toBe(0);
      expect(await question.getByRole('listitem').allInnerTexts()).toEqual([
        'De naam, het e-mailadres voor de link en hoe de pagina Anna aanspreekt, worden verwijderd.', // person.delete.goes
        'Elke link die u voor Anna maakte, werkt niet meer. Anna kan de migraties dan niet meer volgen, en toegang niet meer intrekken.', // person.delete.links
        'De migratie blijft zoals die is. U vindt die onder Nog niet bij een persoon.', // person.delete.migrationsStay.one
        'Dit kunt u niet terugdraaien.', // person.delete.final
      ]);
      // Two answers of one size, the safe one first and holding focus.
      const no = question.getByRole('button', { name: 'Nee, niet verwijderen', exact: true }); // person.delete.no
      const yes = question.getByRole('button', { name: 'Ja, Anna verwijderen', exact: true }); // person.delete.yes
      await hasFocus(no).toBe(true);
      const [noBox, yesBox] = [await no.boundingBox(), await yes.boundingBox()];
      expect(noBox && yesBox, 'an answer is not drawn').toBeTruthy();
      expect(Math.round(noBox!.width)).toBe(Math.round(yesBox!.width));
      expect(Math.round(noBox!.height)).toBe(Math.round(yesBox!.height));
      expect(noBox!.height).toBeGreaterThanOrEqual(44);
      expect(noBox!.y, 'the safe answer is not the first').toBeLessThan(yesBox!.y);
      await expectItFitsAPhone(page, 'A person’s page with the question to delete them');

      // A NO deletes nothing and gives focus back to the press that asked.
      await page.keyboard.press('Enter');
      await hasFocus(ask).toBe(true);
      expect(await question.count()).toBe(0);
      expect(deletes()).toBe(0);

      // THE YES, with its answer held back so that the page in between is looked at.
      await page.keyboard.press('Enter');
      await hasFocus(no).toBe(true);
      await page.keyboard.press('Tab');
      await hasFocus(yes).toBe(true);
      let letGo: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (letGo = resolve));
      await page.route(`**/api/people/${PERSON}`, async (route) => {
        if (route.request().method() === 'DELETE') await held;
        await route.continue();
      });
      await page.keyboard.press('Enter');
      const working = question.getByRole('button', { name: 'Anna wordt verwijderd…', exact: true }); // person.delete.working
      await working.waitFor({ timeout: 5_000 });
      await hasFocus(working).toBe(true);
      expect(await working.getAttribute('aria-disabled')).toBe('true');
      // Enter held down a moment too long deletes nothing a second time.
      await page.keyboard.press('Enter');
      letGo();

      // MIGRATIONS SAYS IT, above the migration that is nobody's now, and Anna's card is gone.
      await page.waitForURL('**/mappings', { timeout: 10_000 });
      const said = page.locator('[data-person-gone]');
      await said.waitFor({ timeout: 10_000 });
      expect(await said.getAttribute('role')).toBe('status');
      expect(await said.innerText()).toBe('Anna is verwijderd. De migratie staat onder Nog niet bij een persoon.'); // person.delete.done, .done.migrations.one
      await page.getByRole('heading', { name: 'Nog niet bij een persoon', exact: true }).waitFor({ timeout: 10_000 }); // people.unassigned.title
      expect(await page.getByRole('link', { name: 'Anna', exact: true }).count()).toBe(0);
      await l.settled();
      expect(deletes(), 'the person was deleted more or less than once').toBe(1);
      await expectItFitsAPhone(page, 'Migrations after a person is deleted');

      // SAID ONCE: the page loaded again says nothing of it.
      await page.reload();
      await page.getByRole('heading', { name: 'Nog niet bij een persoon', exact: true }).waitFor({ timeout: 15_000 });
      expect(await page.locator('[data-person-gone]').count()).toBe(0);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Deleting a person');
      await page.close();
    } finally {
      delete FIXTURES[gone];
      FIXTURES[peopleKey] = before;
      FIXTURES[linksKey] = linksBefore;
    }
  });
});

/**
 * A CALENDAR SOMEBODY ELSE SHARES, ON A PHONE, IN DUTCH (workplan 0171 T6,
 * D1 (a); the owner's "yes to all", 2026-12-24). It is left to its owner's own
 * migration, said before *Start*, and copied when the person ticks it. The
 * unit tests hold the list's rules, and
 * `a-shared-calendar-left-to-its-owner` in the worker holds the copying at a
 * Nextcloud. What only a browser shows is the list drawn on a phone, a tick
 * pressed there, and the count above it changing with it.
 */
describe('a calendar somebody else shares with the account, on a phone (0171 T6)', () => {
  const LIST = "Agenda's die met dit account gedeeld zijn"; // start.check.notOwned.title
  const COPY = 'Toch kopiëren, als eigen kopie'; // start.check.notOwned.copy

  it('Review and start lists each with its owner, and copies the one that is ticked', async () => {
    const { NEW, added } = reviewSharedCalendars();
    Object.assign(FIXTURES, added);
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    const sent = () => apiBodies.slice(bodiesBefore);
    const choice = (copyNotOwned: string[]) => ({ key: `PUT /api/migrations/${NEW}`, body: { calendars: { copyNotOwned } } });
    try {
      const l = await open(`/mappings/${NEW}/confirm`, { locale: 'nl', phone: true });
      const { page } = l;
      const list = page.getByRole('region', { name: LIST, exact: true });
      await list.waitFor({ timeout: 15_000 });
      const total = (count: string) => page.getByRole('cell', { name: count, exact: true }).first().waitFor({ timeout: 10_000 });
      await total('1.204');
      const said = (await list.innerText()).replace(/\n+/g, '\n');
      expect(said).toContain('Overgelaten aan de migratie van de eigenaar, tenzij u ze aanvinkt.');
      expect(said).toContain('Voetbalteam O11\nEigenaar: trainer@example.nl · 62 afspraken');
      expect(said).toContain('Rooster van kantoor\nEigenaar: Een collega · 118 afspraken');
      expect(await list.getByRole('checkbox', { checked: true }).count(), 'nothing is ticked for the person').toBe(0);
      await expectItFitsAPhone(page, 'Review and start, with shared calendars');

      const tick = list.getByRole('checkbox', { name: `Voetbalteam O11 ${COPY}`, exact: true });
      await tick.check();
      await total('1.266');
      await list.getByText('Opgeslagen.', { exact: true }).waitFor({ timeout: 10_000 });
      expect(sent()).toEqual([choice(['/dav/voetbal/'])]);
      await list.getByText('Zonder vinkje wordt een agenda niet meer gekopieerd. Wat er al staat, blijft.').waitFor();
      await expectItFitsAPhone(page, 'Review and start, with a shared calendar ticked');

      await tick.uncheck();
      await total('1.204');
      expect(sent()).toEqual([choice(['/dav/voetbal/']), choice([])]);
      expect(await list.getByRole('checkbox', { checked: true }).count()).toBe(0);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Review and start, with shared calendars');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('for an account its person connected: how many there are, one tick, and no name', async () => {
    const { NEW, added } = reviewSharedCalendars(true);
    Object.assign(FIXTURES, added);
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${NEW}/confirm`, { locale: 'nl', phone: true });
      const { page } = l;
      const list = page.getByRole('region', { name: LIST, exact: true });
      await list.waitFor({ timeout: 15_000 });
      const said = await list.innerText();
      expect(said).toContain("2 agenda's · 180 afspraken");
      expect(said).toContain('Namen worden niet getoond: de persoon heeft dit account zelf verbonden.');
      await expectItFitsAPhone(page, "a person's own shared calendars");
      const everything = await l.text();
      for (const theirs of ['Voetbalteam', 'Rooster van', 'trainer@example.nl', 'Een collega', '/dav/']) {
        expect(everything, "the owner reads a name out of the person's own account").not.toContain(theirs);
      }

      await list.getByRole('checkbox', { name: `Allemaal ${COPY.toLowerCase()}`, exact: true }).check();
      await page.getByRole('cell', { name: '1.384', exact: true }).first().waitFor({ timeout: 10_000 });
      expect(apiBodies.slice(bodiesBefore)).toEqual([
        { key: `PUT /api/migrations/${NEW}`, body: { calendars: { copyNotOwned: 'all' } } },
      ]);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "a person's own shared calendars");
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('on the page of a migration that runs, the same list, and what happens to one shared later', async () => {
    const { NEW, added } = reviewSharedCalendars();
    const detail = `GET /api/migrations/${NEW}`;
    const none = { itemsFailed: 0, itemsRetrying: 0, itemsNeedingDecision: 0 };
    const copied = { domain: 'calendar', state: 'completed', itemsSynced: 1_204, bytesTransferred: 9_000, ...none };
    Object.assign(added, {
      [detail]: { ...(added[detail] as object), status: 'active', domainStatus: [copied] },
      [`GET /api/migrations/${NEW}/links`]: { links: [] },
      [`GET /api/migrations/${NEW}/runs`]: { runs: [], total: 0 },
      [`POST /api/migrations/${NEW}/visit`]: {},
    });
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${NEW}`, { locale: 'nl', phone: true });
      const { page } = l;
      const list = page.getByRole('region', { name: LIST, exact: true });
      await list.waitFor({ timeout: 15_000 });
      await list.getByRole('checkbox', { name: `Rooster van kantoor ${COPY}`, exact: true }).check();
      await list.getByText('Opgeslagen.', { exact: true }).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'the page of a running migration, with shared calendars');
      // Every fold is open now.
      expect(await list.innerText()).toContain('Een agenda die later met dit account wordt gedeeld, gaat ook niet mee.');
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the page of a running migration, with shared calendars');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * THE SHARING CHECKLIST, WITH A KEYBOARD, IN DUTCH (workplan 0189 T17, finding
 * F35). Every press on this page took its own buttons away while it was on its
 * way. Focus was on a button that went, so it fell to the top of the page, and
 * what the press did was plain text that no screen reader said.
 *
 * The unit tests hold each rule. What only a browser shows is the keyboard
 * itself: Enter on a row's button, the answer held back so that the page in
 * between is looked at, and where focus is once the list was read again.
 */
describe('the sharing checklist with a keyboard, in Dutch (0189 T17, F35)', () => {
  const at = `/api/migrations/${MAPPING}/sharing`;
  /** The API's rate limit, in its own Dutch (`api-rate-limit.ts`): a refusal that leaves a row open. */
  const TOO_MANY = {
    error: 'rate_limited',
    message: 'That is more requests than we expected from one place in a minute. Wait a moment, then try again. Nothing is lost.',
    messageNl: 'Dat waren meer verzoeken dan wij in een minuut van één plek verwachten. Wacht even en probeer het dan opnieuw. Er gaat niets verloren.',
  };
  /** One share of a file, as the API lists it. In a folder where `parentKey` says so. */
  const share = (id: string, onLabel: string, grantee: string, placed: Record<string, unknown> = {}) => ({
    id,
    subject: 'drive_item',
    onLabel,
    itemKey: id,
    grantee,
    role: 'reader',
    viaLink: false,
    raw: '{}',
    verdict: 'clean',
    verdictTarget: 'a share of this file, read only',
    verdictTargetNl: 'een deling van dit bestand, alleen lezen',
    state: 'open',
    scannedAt: new Date().toISOString(),
    ...placed,
  });

  it('a press keeps its button while it works, and leaves focus on what says how it went', async () => {
    let rows: Array<Record<string, unknown>> = [
      // A folder and two files in it that carry its share: one card with a lid.
      share('map', 'Vakantie 2026', 'tante@example.org', { itemKey: 'F', parentKey: 'root', isContainer: true }),
      share('foto1', 'IMG_1.jpg', 'tante@example.org', { parentKey: 'F' }),
      share('foto2', 'IMG_2.jpg', 'tante@example.org', { parentKey: 'F' }),
      // Three files that sit in no folder: each a row of its own.
      share('r1', 'Begroting.xlsx', 'anna@example.org'),
      share('r2', 'Notulen.docx', 'opa@example.org'),
      share('r3', 'Rooster.pdf', 'koor@example.org'),
    ];
    const list = () => {
      const open = rows.filter((r) => r.state === 'open');
      FIXTURES[`GET ${at}`] = {
        migrationStatus: 'cutover',
        beforeCutover: [],
        summary: { total: rows.length, open: open.length, applied: 0, doneManual: rows.length - open.length, skipped: 0, openManual: 0 },
        grants: rows,
      };
    };
    const settle = (id: string) => {
      rows = rows.map((r) => (r.id === id ? { ...r, state: 'done_manual', decidedBy: 'bea@example.org', decidedAt: new Date().toISOString() } : r));
      list();
      return { status: 'ok', grant: rows.find((r) => r.id === id) };
    };
    const added: Record<string, unknown> = Object.fromEntries(
      ['map', 'foto1', 'foto2', 'r1', 'r2', 'r3'].map((id) => [`POST ${at}/${id}/decision`, new FromBody(() => settle(id))]),
    );
    list();
    Object.assign(FIXTURES, added);
    failures.set(`POST ${at}/r3/decision`, { status: 429, body: TOO_MANY });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/sharing`, { locale: 'nl' });
      const { page } = l;
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });
      const inFocus = () => page.evaluate(() => ({ tag: document.activeElement?.tagName ?? '', text: document.activeElement?.textContent ?? '' }));
      const sent = () => apiBodies.slice(bodiesBefore).filter(({ key }) => key.endsWith('/decision')).map(({ key }) => key);
      const rowOf = (what: string) => page.getByRole('listitem').filter({ hasText: what });
      await rowOf('Begroting.xlsx').waitFor({ timeout: 15_000 });
      // HOW FAR THE LIST IS, in a line that is said, and there before any press.
      const progress = page.getByRole('status').filter({ hasText: 'afgewerkt' }); // sharing.progressSettled
      expect(await progress.innerText()).toBe('0 / 6 afgewerkt');

      // A press's answer is held back here, so that the page between the press and its answer is looked at.
      let letGo: () => void = () => undefined;
      let held = new Promise<void>((resolve) => (letGo = resolve));
      await page.route(`**${at}/*/decision`, async (route) => {
        await held;
        await route.continue();
      });

      // A ROW. Enter on *Afvinken*: the same button, working, with the keyboard still on it.
      const done = rowOf('Begroting.xlsx').getByRole('button', { name: 'Afvinken', exact: true }); // sharing.done
      await done.focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => done.getAttribute('aria-disabled'), { timeout: 5_000 }).toBe('true');
      await hasFocus(done).toBe(true);
      // Enter held down a moment too long answers nothing a second time.
      await page.keyboard.press('Enter');
      letGo();
      // The list is read again: the row's buttons are gone, and focus is on the line that says how it was settled.
      await rowOf('Begroting.xlsx').getByText('handmatig gedaan').waitFor({ timeout: 10_000 }); // sharing.state.doneManual
      await expect.poll(async () => (await inFocus()).text, { timeout: 5_000 }).toContain('handmatig gedaan');
      expect((await inFocus()).tag, 'focus is on a button').not.toBe('BUTTON');
      expect(
        await rowOf('Begroting.xlsx').evaluate((row) => row.contains(document.activeElement)),
        'focus is in another row than the one that was answered',
      ).toBe(true);
      await expect.poll(() => progress.innerText(), { timeout: 5_000 }).toBe('1 / 6 afgewerkt');
      expect(sent(), 'the second Enter answered the row again').toEqual([`POST ${at}/r1/decision`]);
      // Tab goes on from there, into the next row.
      await page.keyboard.press('Tab');
      await hasFocus(rowOf('Notulen.docx').getByLabel('delen met', { exact: true })).toBe(true); // sharing.granteeLabel

      // A REFUSAL. The row stays open: its sentence is an alert, in Dutch, and the button has the keyboard still.
      held = Promise.resolve();
      const skip = rowOf('Rooster.pdf').getByRole('button', { name: 'Overslaan', exact: true }); // sharing.skip
      await skip.focus();
      await page.keyboard.press('Enter');
      const alert = rowOf('Rooster.pdf').getByRole('alert');
      await alert.waitFor({ timeout: 10_000 });
      expect(await alert.innerText()).toBe(TOO_MANY.messageNl);
      await hasFocus(skip).toBe(true);
      await expect.poll(() => skip.getAttribute('aria-disabled'), { timeout: 5_000 }).toBeNull();

      // A FOLDER. Enter on *Alles afvinken*: its rows are answered one by one, and then focus is on the folder, by its name.
      const all = page.getByRole('button', { name: 'Alles afvinken (3)', exact: true }); // sharing.group.doneAll
      await all.focus();
      await page.keyboard.press('Enter');
      const folder = page.getByRole('group', { name: 'Vakantie 2026', exact: true });
      await hasFocus(folder).toBe(true);
      expect(await page.getByRole('button', { name: /^Alles afvinken/ }).count(), 'the folder still offers a press').toBe(0);
      expect((await inFocus()).tag, 'focus is on the lid, which is a button').not.toBe('BUTTON');
      await expect.poll(() => progress.innerText(), { timeout: 5_000 }).toBe('4 / 6 afgewerkt');
      // A ring shows where the keyboard is.
      expect(
        await folder.evaluate((el) => getComputedStyle(el).boxShadow !== 'none' || getComputedStyle(el).outlineStyle !== 'none'),
        'the folder in focus is drawn as any other',
      ).toBe(true);
      // Tab goes on to its lid.
      await page.keyboard.press('Tab');
      await hasFocus(folder.getByRole('button', { name: 'Vakantie 2026', exact: true })).toBe(true);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      // The refusal itself is the one thing the browser may log.
      expect(l.errors.filter((e) => !/status of 429/.test(e)), 'the sharing list raised errors in the browser').toEqual([]);
      await page.close();
    } finally {
      failures.delete(`POST ${at}/r3/decision`);
      for (const key of [...Object.keys(added), `GET ${at}`]) delete FIXTURES[key];
    }
  });
});

/**
 * THE SHARING CHECKLIST BEFORE THE SWITCH AND AFTER IT, ON A PHONE, IN DUTCH
 * (workplan 0052 T10; the owner, 2027-01-02). It offered every press before the
 * switch, let each address be confirmed, and only the last press was refused,
 * in the card. On top of the page stood the line of a refresh that had got no
 * answer, and that one was read for the reason.
 *
 * The unit tests hold each state. What only a browser shows is the walk of
 * somebody who comes back after the switch, and a connection that breaks.
 */
describe('the sharing checklist before the switch and after it, on a phone, in Dutch (0052 T10)', () => {
  const at = `/api/migrations/${MAPPING}/sharing`;
  const share = (id: string, onLabel: string, over: Record<string, unknown> = {}) => ({
    id,
    subject: 'drive_item',
    onLabel,
    itemKey: id,
    grantee: 'opa@example.org',
    role: 'reader',
    viaLink: false,
    raw: '{}',
    verdict: 'clean',
    verdictTarget: 'said in Dutch below',
    verdictTargetNl: 'een Nextcloud-deling, alleen lezen',
    state: 'open',
    scannedAt: new Date().toISOString(),
    ...over,
  });

  it('says once when it can be shared, shares it after the switch, and says a refusal in its card alone', async () => {
    let rows: Array<Record<string, unknown>> = [
      // Two items in a folder that is not shared itself, and one of the two is a folder.
      share('muziek', 'Koor/Bladmuziek', { parentKey: 'K', isContainer: true }),
      share('rooster', 'Koor/Rooster.pdf', { parentKey: 'K' }),
      // A link is its owner's to make anew, before the switch and after it.
      share('flyer', 'Posters/Flyer.pdf', { parentKey: 'P', viaLink: true, grantee: undefined, verdict: 'manual', verdictTargetNl: 'beslis of deze link nog moet bestaan' }),
      share('begroting', 'Begroting.xlsx'),
    ];
    const listIs = (migrationStatus: string, beforeCutover: string[], lastRead?: string) => {
      const open = rows.filter((r) => r.state === 'open');
      const summary = { total: rows.length, open: open.length, applied: rows.length - open.length, doneManual: 0, skipped: 0, openManual: 1 };
      const reading = lastRead === undefined ? {} : { lastRead: { at: lastRead, kindsRead: 1, fromOthers: false, apartInTheirs: false, notRead: [] } };
      FIXTURES[`GET ${at}`] = { migrationStatus, beforeCutover, summary, grants: rows, ...reading };
    };
    const tooEarly = { error: 'not_cut_over', message: 'said in Dutch beside it', messageNl: 'Delen kan pas na de overstap van de bestanden, en die is nog niet geweest.' };
    const added: Record<string, unknown> = {
      [`POST ${at}/apply-folder`]: new FromBody(() => {
        rows = rows.map((r) => (r.parentKey === 'K' ? { ...r, state: 'applied', decidedBy: 'bea@example.org', decidedAt: new Date().toISOString() } : r));
        listIs('cutover', []);
        return { status: 'ok', applied: rows.filter((r) => r.parentKey === 'K'), refused: [] };
      }),
    };
    Object.assign(FIXTURES, added);
    listIs('active', ['drive_item']);
    failures.set(`POST ${at}/begroting/decision`, { status: 409, body: tooEarly });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/sharing`, { locale: 'nl', phone: true });
      const { page } = l;
      const button = (name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
      const said = (words: string) => page.getByText(words, { exact: true });
      const pressTwice = async (name: string, again: string) => {
        await button(name).click();
        await button(again).waitFor();
        // As somebody who reads it first: one that comes at once is a double click, and shares nothing.
        await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
        await button(again).click();
      };
      const when = said('Ownpace kan bestanden en mappen pas na de overstap voor u delen. Afvinken en overslaan kan nu al.'); // sharing.beforeSwitch

      // BEFORE. One line, and under every lid no press that shares, and no address to check.
      await when.waitFor({ timeout: 15_000 });
      const lids = button('Eén map (zelf niet gedeeld)'); // sharing.group.unnamedFolder
      expect(await lids.count()).toBe(2);
      for (const lid of await lids.all()) await lid.click();
      await said('Koor/Bladmuziek').waitFor();
      expect(await when.count(), 'it is said once, and not on each card').toBe(1);
      expect(await button(/in het nieuwe account/).count(), 'a press that the door refuses').toBe(0);
      expect(await page.getByRole('textbox').count(), 'an address to check for no press').toBe(0);
      expect(await button('Afvinken').count()).toBe(4); // sharing.done
      await said('Ownpace kan dit niet voor u delen. Open de map om te zien wat u kunt doen.').waitFor(); // sharing.group.byHand.one
      await expectItFitsAPhone(page, 'the sharing checklist before the switch');

      // AFTER. The line is gone, and the items in that folder are shared with two presses.
      listIs('cutover', []);
      await page.reload();
      const items = 'Deze items delen in het nieuwe account'; // sharing.group.applyItems.many
      await button(items).click({ timeout: 15_000 });
      expect(await when.count()).toBe(0);
      await said('Een item dat zelf een map is, wordt in het nieuwe account gedeeld met alles wat daar in staat.').waitFor(); // sharing.wholeFolder.items
      expect(await page.getByText('de hele map', { exact: false }).count(), 'the folder in the title is called shared').toBe(0);
      await button('Bevestigen').click(); // sharing.group.confirmOne
      await expectItFitsAPhone(page, 'the sharing checklist with the addresses of a folder');
      await pressTwice(items, 'Bevestig nogmaals om iedereen uit te nodigen'); // sharing.group.applyFolderArmed
      await said('2 / 4 afgewerkt').waitFor({ timeout: 10_000 }); // sharing.progressSettled
      expect(apiBodies.slice(bodiesBefore)).toEqual([{ key: `POST ${at}/apply-folder`, body: { parentKey: 'K', confirmed: { 'opa@example.org': 'opa@example.org' } } }]);

      // A CONNECTION THAT BREAKS while the old account is read, as a phone breaks it that shows another app. The server read on, and
      // the page finds that on the list.
      await page.route(`**${at}/rescan`, async (route) => {
        listIs('cutover', [], '2027-01-02T12:10:00Z');
        await route.abort('connectionreset');
      });
      await button('Opnieuw inlezen uit het oude account…').click(); // sharing.rescan
      await page.getByText(/^Laatst ingelezen: /).waitFor({ timeout: 15_000 }); // sharing.lastRead
      // And one that a proxy answered: the line on top says that it was the reading.
      await page.unroute(`**${at}/rescan`);
      await page.route(`**${at}/rescan`, (route) => route.fulfill({ status: 502, contentType: 'text/html', body: '<html>502 Bad Gateway</html>' }));
      await button('Opnieuw inlezen uit het oude account…').click();
      const noAnswer = said('Bij het lezen van het oude account kwam geen antwoord. Probeer het later opnieuw.'); // sharing.reading.noAnswer
      await noAnswer.waitFor({ timeout: 10_000 });
      // And a press that is refused, for the switch was undone since: why stands in its card, and nothing on top to be read for it.
      await pressTwice('Delen in het nieuwe account', 'Druk nogmaals: dit deelt en stuurt een uitnodiging'); // sharing.apply, sharing.applyArmed
      const card = page.getByRole('listitem').filter({ hasText: 'Begroting.xlsx' });
      await card.getByRole('alert').waitFor({ timeout: 10_000 });
      expect(await card.getByRole('alert').innerText()).toBe(tooEarly.messageNl);
      expect(await noAnswer.count(), 'the line of the refresh stands above the reason of the press').toBe(0);
      expect(await said('Het verzoek is niet voltooid.').count()).toBe(0); // common.requestFailed

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      // The connection that broke, and the refusal itself, are all that the browser may log.
      expect(l.errors.filter((e) => !/status of (409|502)|ERR_CONNECTION_RESET/.test(e)), 'the sharing list raised errors in the browser').toEqual([]);
      await page.close();
    } finally {
      failures.delete(`POST ${at}/begroting/decision`);
      for (const key of [...Object.keys(added), `GET ${at}`]) delete FIXTURES[key];
    }
  });
});

/**
 * A CALENDAR SHARED AGAIN, ON A PHONE, IN DUTCH (workplan 0171 T7; ADR-0032).
 * The family's calendar has moved, and nobody else can see it there yet. The
 * unit tests hold what each row says, and
 * `a-calendar-shared-again-at-nextcloud` in the API holds the sharing at a
 * Nextcloud. What only a browser shows is somebody doing it on a phone: the
 * list read from the old system, a press that asks twice, an answer for the one
 * the new system does not know, and the name of their account typed instead.
 */
describe('a calendar shared again in the new account, on a phone (0171 T7)', () => {
  const at = `/api/migrations/${MAPPING}/sharing`;
  /** One row of the family's calendar, as the API lists it for a migration to a Nextcloud. */
  const familyCalendar = (id: string, grantee: string, role: string, verdictTargetNl: string, verdict: 'clean' | 'manual' = 'clean') => ({
    id,
    subject: 'calendar',
    onLabel: 'Gezin',
    itemKey: '/remote.php/dav/calendars/bea/gezin/',
    grantee,
    role,
    viaLink: false,
    raw: '{}',
    verdict,
    verdictTarget: 'said in Dutch below',
    verdictTargetNl,
    state: 'open',
    scannedAt: new Date().toISOString(),
  });

  it('reads who had it, shares it at the second press, and takes the name the new account knows', async () => {
    let rows: Array<Record<string, unknown>> = [];
    const settle = (id: string) => {
      rows = rows.map((r) => (r.id === id ? { ...r, state: 'applied', decidedBy: 'bea@example.org', decidedAt: new Date().toISOString() } : r));
      list();
      return { status: 'ok', grant: rows.find((r) => r.id === id) };
    };
    const list = () => {
      const open = rows.filter((r) => r.state === 'open');
      const summary = {
        total: rows.length,
        open: open.length,
        applied: rows.length - open.length,
        doneManual: 0,
        skipped: 0,
        openManual: open.filter((r) => r.verdict === 'manual').length,
      };
      FIXTURES[`GET ${at}`] = { migrationStatus: 'cutover', beforeCutover: [], summary, grants: rows };
    };
    const delegation = mailboxAccessNotReadForThisSourceSaid();
    const unknown = shareRefusalSaid({ kind: 'calendar', why: 'calendarNoAccount' });
    const added: Record<string, unknown> = {
      [`POST ${at}/rescan`]: new FromBody(() => {
        rows = [
          familyCalendar('anna', 'anna', 'read-write', 'een Nextcloud-deling van deze agenda, met schrijfrechten'),
          familyCalendar('opa', 'opa', 'read', 'een Nextcloud-deling van deze agenda, alleen lezen'),
          familyCalendar(
            'koor',
            'koor',
            'read (group)',
            'een groep had deze toegang, niet één persoon. Deel deze agenda zelf in het nieuwe account, met de mensen uit die groep die hem nodig hebben',
            'manual',
          ),
        ];
        list();
        // Its mail has switched too, so what was not read is said as something to look up.
        const notRead = [{ ...mailboxAccessLine('oldProvider'), switched: true }];
        return { open: 3, kindsRead: 1, notRead, blindSpots: [delegation.en], blindSpotsNl: [delegation.nl] };
      }),
      [`POST ${at}/anna/decision`]: new FromBody(() => settle('anna')),
      [`POST ${at}/opa/decision`]: new FromBody(() => settle('opa')),
    };
    list();
    Object.assign(FIXTURES, { ...added, [`GET ${at}`]: FIXTURES[`GET ${at}`] });
    failures.set(`POST ${at}/opa/decision`, {
      status: 409,
      body: { error: 'target_refused', message: `${unknown.en} Reference 0171f001.`, messageNl: `${unknown.nl} Referentie 0171f001.` },
    });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/sharing`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('button', { name: 'Opnieuw inlezen uit het oude account…' }).click();
      const rowOf = (who: string) => page.getByRole('listitem').filter({ hasText: 'Agenda' }).filter({ hasText: who });
      await rowOf('anna').waitFor({ timeout: 15_000 });
      await expectItFitsAPhone(page, 'the sharing list with a calendar');
      expect(await rowOf('koor').innerText()).toContain('Een groep had deze toegang, niet één persoon');
      expect(await rowOf('koor').getByRole('button', { name: 'Delen in het nieuwe account' }).count()).toBe(0);

      // One press shares nothing; it says what the second does.
      const share = (who: string) => rowOf(who).getByRole('button', { name: 'Delen in het nieuwe account' }).click();
      const again = async (who: string) => {
        const press = rowOf(who).getByRole('button', { name: 'Druk nogmaals: dit deelt de hele agenda' });
        await press.waitFor();
        // As somebody who reads it first: one that comes at once is a double click, and shares nothing.
        await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
        await press.click();
      };
      const sent = () => apiBodies.slice(bodiesBefore).filter(({ key }) => key.endsWith('/decision'));
      expect(await rowOf('anna').innerText()).toContain('Daarna ziet deze persoon de hele agenda, ook wat er al in stond.');
      await share('anna');
      expect(sent()).toEqual([]);
      await again('anna');
      await rowOf('anna').getByText('gedeeld in het nieuwe account').waitFor({ timeout: 10_000 });

      // The new system knows nobody by that name: its row stays, and says so.
      await share('opa');
      await again('opa');
      await rowOf('opa').getByText(unknown.nl).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'the sharing list with a refused calendar');
      failures.delete(`POST ${at}/opa/decision`);
      await rowOf('opa').getByLabel('delen met').fill('jan');
      await share('opa');
      await again('opa');
      await rowOf('opa').getByText('gedeeld in het nieuwe account').waitFor({ timeout: 10_000 });
      expect(sent()).toEqual([
        { key: `POST ${at}/anna/decision`, body: { action: 'apply', grantee: 'anna' } },
        { key: `POST ${at}/opa/decision`, body: { action: 'apply', grantee: 'jan' } },
      ]);
      expect(await l.text()).toContain('2 / 3 afgewerkt');
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      // The refusal itself is the one thing the browser may log.
      expect(l.errors.filter((e) => !/status of 409/.test(e)), 'the sharing list raised errors in the browser').toEqual([]);
      await page.close();
    } finally {
      failures.delete(`POST ${at}/opa/decision`);
      for (const key of [...Object.keys(added), `GET ${at}`]) delete FIXTURES[key];
    }
  });
});

/** What the doors of the list answer in the cases below: one mailbox, its notice, its list and one sender opened. */
const WHO_WRITES = (() => {
  const at = `/api/correspondents/${MAPPING}`;
  // The notice the words of this build's yes are (`a-yes-given-to-other-words`): what the
  // server of this build names, and what the page names with its yes.
  const NOTICE = CORRESPONDENT_NOTICE;
  const sender = (id: string, kind: string, name: string | null, domain: string, confirmed = true) => ({
    id,
    kind,
    name,
    domain,
    messages: 12,
    firstSeenAt: '2026-01-05T10:00:00.000Z',
    lastSeenAt: '2026-11-01T10:00:00.000Z',
    howOften: 'monthly',
    offers: { link: true, mail: true, oneClick: false },
    confirmed,
    mark: null,
    markedAt: null,
  });
  const SHOP = sender('0188f001-e29b-41d4-a716-446655440001', 'list', 'De Winkel', 'winkel.example');
  const scan = {
    state: 'finished',
    startedAt: '2026-12-01T12:00:00.000Z',
    endedAt: '2026-12-01T12:01:00.000Z',
    foldersTotal: 3,
    foldersRead: 3,
    messagesRead: 1234,
    stoppedBecause: null,
    periodFrom: '2025-12-01T12:00:00.000Z',
  };
  const view = (consented: boolean) => ({
    of: 'migration',
    mappingId: MAPPING,
    accountId: null,
    mailbox: 'jan@oud.example',
    notice: NOTICE,
    consent: consented ? { at: '2026-12-01T12:00:00.000Z', notice: NOTICE } : null,
    scan: consented ? scan : null,
    cannotStart: null,
    address: { changes: true, newAddress: 'jan@nieuw.example' },
    senders: consented
      ? [
          SHOP,
          sender('0188f001-e29b-41d4-a716-446655440002', 'automated', 'Bank', 'bank.example'),
          sender('0188f001-e29b-41d4-a716-446655440003', 'unsure', null, 'een-heel-lang-domein-van-een-vereniging.example', false),
        ]
      : [],
  });
  return { at, NOTICE, SHOP, scan, view };
})();

/**
 * WHO STILL WRITES TO A MAILBOX, ON A PHONE, IN DUTCH (workplan 0188 T6, T8;
 * ADR-0056). The unit tests hold what the page says in each state.
 * What only a browser shows is somebody doing it on a phone: the notice read
 * before anything else, with its yes on the first screen, the yes, the list in
 * its groups with no link in it, one sender opened with the link its own mail
 * offered and settled with one press, and the way in from the person's own
 * page, which is drawn only once the server names a mailbox.
 */
describe('who still writes to a mailbox, on a phone (0188 T6)', () => {
  const { at, NOTICE, SHOP, scan, view } = WHO_WRITES;

  it('reads the notice, says yes, sees the list with no link in it, and opens one sender', async () => {
    const before = FIXTURES['GET /api/correspondents'];
    const added: Record<string, unknown> = {
      [`GET ${at}`]: view(false),
      [`PUT ${at}/consent`]: new FromBody(() => {
        FIXTURES[`GET ${at}`] = view(true);
        return view(true);
      }),
      [`POST ${at}/scan`]: new FromBody(() => ({ started: true, scan })),
      [`GET ${at}/senders/${SHOP.id}`]: {
        sender: SHOP,
        ways: [
          { kind: 'link', url: 'https://winkel.example/afmelden/4', host: 'winkel.example' },
          { kind: 'mail', href: 'mailto:afmelden@winkel.example?subject=afmelden', address: 'afmelden@winkel.example', subject: 'afmelden' },
        ],
        withheld: null,
        address: { changes: true, newAddress: 'jan@nieuw.example' },
      },
      // A mark: the server answers the sender's row with it, and the list says it from then on.
      [`POST ${at}/senders/${SHOP.id}/actions`]: new FromBody(() => {
        const stopped = { ...SHOP, mark: 'stopped', markedAt: '2026-12-02T12:00:00.000Z' };
        const listed = view(true);
        FIXTURES[`GET ${at}`] = { ...listed, senders: listed.senders.map((sender) => (sender.id === SHOP.id ? stopped : sender)) };
        return stopped;
      }),
    };
    Object.assign(FIXTURES, added, {
      'GET /api/correspondents': { enabled: true, mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: false, cannotStart: null }] },
    });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/who-writes`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('heading', { name: 'Wie schrijft er nog naar jan@oud.example?' }).waitFor({ timeout: 15_000 });
      // The notice, before anything was read: five lines, each a label and what it says.
      const notice = await l.text();
      expect(notice).toContain('Wat Ownpace leest: wie elk bericht in jan@oud.example stuurde, wanneer, en hoe u zich afmeldt. Niet het onderwerp, en niet het bericht zelf.');
      expect(notice).toContain('Wat het verstuurt: niets.');
      expect(notice).toContain('Wie de lijst ziet: alleen u.');
      expect(notice).toContain('Hoe lang: tot u de lijst verwijdert, waarmee u ook dit ja intrekt; uiterlijk 90 dagen nadat de mailmigratie van deze mailbox is afgerond.');
      expect(await page.locator('main dl dt').count()).toBe(5);
      // The page's name is the bar's to say, and stands above no heading a second time.
      expect(await page.locator('main').getByText('Abonnementen/diensten', { exact: true }).count()).toBe(0);
      // THE YES IS ON THE FIRST SCREEN OF A PHONE, with room under it. Until the review of
      // 2026-12-26 the notice was six sentences in a list, and its button stood three
      // quarters down this screen.
      const yes = page.getByRole('button', { name: 'Ja, maak de lijst' });
      const yesBox = await yes.boundingBox();
      expect(yesBox!.y + yesBox!.height, 'the yes is below the first screen of a phone').toBeLessThan(PHONE.viewport!.height);
      // The policy these lines are the short of, beside the yes, in the reader's language and in a new tab.
      const policy = page.locator('main').getByRole('link', { name: /^Privacyverklaring/ });
      expect(await policy.getAttribute('href')).toMatch(/^https:\/\/[^/]+\/nl\/privacy\.html$/);
      expect(await policy.getAttribute('target')).toBe('_blank');
      await expectItFitsAPhone(page, 'the yes of who writes');
      expect(apiBodies.slice(bodiesBefore), 'something was written before the yes').toEqual([]);

      await page.getByRole('button', { name: 'Ja, maak de lijst' }).click();
      await page.getByRole('heading', { name: 'Nieuwsbrieven en marketing' }).waitFor({ timeout: 15_000 });
      expect(apiBodies.slice(bodiesBefore).map(({ key, body }) => ({ key, body }))).toEqual([
        { key: `PUT ${at}/consent`, body: { notice: NOTICE } },
        { key: `POST ${at}/scan`, body: null },
      ]);
      const list = await l.text();
      expect(list).toContain('Uw adres wordt jan@nieuw.example');
      expect(list).toContain('De Winkel (winkel.example)');
      expect(list).toContain('een-heel-lang-domein-van-een-vereniging.example');
      // A list to work down: how many are settled, and once, what opening a sender is for.
      expect(list).toContain('0 / 3 afgewerkt');
      expect(list).toContain('Open een afzender om te zien wat u kunt doen, en om aan te geven wat u hebt gedaan.');
      // The list itself holds no link out of the app.
      expect(await page.locator('main a[href^="http"], main a[href^="mailto:"]').count()).toBe(0);
      // A row is one press, and a finger finds it: as wide as its card, and 44 pixels at the least.
      const row = page.getByRole('button', { name: /^De Winkel \(winkel\.example\) / });
      const [rowBox, cardBox] = [await row.boundingBox(), await page.locator('main li').first().boundingBox()];
      expect(rowBox!.height).toBeGreaterThanOrEqual(44);
      expect(rowBox!.width).toBeGreaterThan(cardBox!.width - 4);
      expect(await page.locator('main li button').count(), 'one press a row').toBe(3);
      await expectItFitsAPhone(page, 'the list of who writes');

      await row.click();
      const link = page.getByRole('link', { name: 'Open de afmeldpagina op winkel.example' });
      await link.waitFor({ timeout: 10_000 });
      expect(await row.getAttribute('aria-expanded')).toBe('true');
      expect(await link.getAttribute('href')).toBe('https://winkel.example/afmelden/4');
      expect(await link.getAttribute('rel')).toContain('noopener');
      expect(await l.text()).toContain('Ownpace verstuurt niets. Dit doet u zelf:');
      expect(await page.getByRole('button', { name: 'Ik heb mijn nieuwe adres doorgegeven' }).count()).toBe(1);
      await expectItFitsAPhone(page, 'a sender of the list, opened');

      // One press settles it: the row closes, says what was marked, and the count moves.
      await page.getByRole('button', { name: 'Ik heb dit gestopt' }).click();
      await page.getByText('1 / 3 afgewerkt').waitFor({ timeout: 10_000 });
      expect(await row.getAttribute('aria-expanded')).toBe('false');
      expect((await row.textContent())?.replace(/\s+/g, ' ')).toContain('De Winkel (winkel.example) Gestopt laatst op');
      expect(await page.getByRole('button', { name: 'Ik heb dit gestopt' }).count()).toBe(0);
      expect(await page.locator('main a[href^="http"], main a[href^="mailto:"]').count(), 'a link stayed in the list').toBe(0);
      expect(apiBodies.slice(bodiesBefore).at(-1)).toEqual({ key: `POST ${at}/senders/${SHOP.id}/actions`, body: { action: 'stopped' } });
      await expectItFitsAPhone(page, 'the list of who writes, with a sender settled');

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expect(l.errors, 'the list of who writes raised errors in the browser').toEqual([]);
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/correspondents'] = before;
    }
  });

  /**
   * THE OWNER'S FIRST READING ON THE OTA STACK (2026-12-26), on a phone, in
   * Dutch. A mailbox leaving its provider was told that its address stays
   * the same; and a yes was asked while the first copy of the mailbox was
   * still being made, and the reading it was given for was refused as *Niet
   * gestart*. Now: with no new address confirmed the page says that, and
   * where one is confirmed; a reading waits for no first copy; and the one
   * thing that still stops a list, its 90 days being over, is said
   * beforehand in the place of the buttons, on the list's page and beside
   * the mailbox on the menu's page.
   */
  it('never says that the address stays, and says beforehand when a list can no longer be made', async () => {
    const OVER = 'De mailmigratie van deze mailbox is meer dan 90 dagen geleden afgerond. Daarom kan er geen lijst meer voor worden gemaakt.';
    const before = FIXTURES['GET /api/correspondents'];
    const never = { ...scan, state: 'never', startedAt: null, endedAt: null, foldersTotal: null, foldersRead: 0, messagesRead: 0, periodFrom: null };
    const added: Record<string, unknown> = {
      // A yes given, nothing read yet, and no new address confirmed.
      [`GET ${at}`]: { ...view(true), scan: never, address: { changes: false }, senders: [] },
    };
    Object.assign(FIXTURES, added, {
      'GET /api/correspondents': { enabled: true, mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: true, cannotStart: null }] },
    });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/who-writes`, { locale: 'nl', phone: true });
      await l.page.getByRole('button', { name: 'Begin met lezen' }).waitFor({ timeout: 15_000 });
      const said = await l.text();
      expect(said).toContain('Er is nog niets gelezen.');
      expect(said).toContain('Voor deze mailbox is geen nieuw adres bevestigd, dus de lijst laat alleen zien hoe u een afzender stopt.');
      expect(said).toContain('onder Adressen op uw eigen pagina');
      expect(said).not.toContain('blijft hetzelfde');
      expect(said).not.toContain('eerste kopie');
      await expectItFitsAPhone(l.page, 'a list of who writes with no new address confirmed');
      expect(l.errors, 'the list with no new address raised errors in the browser').toEqual([]);
      await l.page.close();

      // Its 90 days are over, before a yes: the notice to read, why, and no button to press.
      FIXTURES[`GET ${at}`] = { ...view(false), cannotStart: 'term_over' };
      FIXTURES['GET /api/correspondents'] = {
        enabled: true,
        mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: false, cannotStart: 'term_over' }],
      };
      const m = await open(`/mappings/${MAPPING}/who-writes`, { locale: 'nl', phone: true });
      await m.page.getByText(OVER).waitFor({ timeout: 15_000 });
      expect(await m.text()).toContain('Wie de lijst ziet: alleen u.');
      expect(await m.page.getByRole('button', { name: 'Ja, maak de lijst' }).count()).toBe(0);
      expect(await m.page.getByRole('button', { name: 'Nu niet' }).count()).toBe(0);
      expect(await m.page.getByRole('alert').count(), 'why no list can be made was said as a refusal').toBe(0);
      await expectItFitsAPhone(m.page, 'the notice of who writes, once the 90 days are over');
      expect(m.errors, 'the notice past its 90 days raised errors in the browser').toEqual([]);
      await m.page.close();

      // And on the menu's page: when a list can be made, and that this mailbox's days are over.
      const o = await open('/who-writes', { locale: 'nl', phone: true });
      await o.page.getByText('Meer dan 90 dagen geleden afgerond').waitFor({ timeout: 15_000 });
      expect(await o.text()).toContain('Dat kan zodra een mailbox in een migratie staat, ook voordat de mail is gekopieerd, en tot 90 dagen nadat de mailmigratie is afgerond.');
      await expectItFitsAPhone(o.page, 'the mailboxes of who writes, one past its 90 days');
      expect(o.errors, 'the menu’s page past the 90 days raised errors in the browser').toEqual([]);
      await o.page.close();

      expect(apiBodies.slice(bodiesBefore), 'something was written by only looking').toEqual([]);
      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/correspondents'] = before;
    }
  });

  /**
   * FROM THE ACCOUNTS PAGE, BEFORE ANY MIGRATION (workplan 0188 §12), on a
   * phone, in Dutch. The owner: *"I want to use this new features after a
   * mailbox was added as an account. So, even before it was added within a
   * migration."* An account the server names has a link on its row; the page
   * behind it has no migration's bar above it, says first that the yes is for
   * the reader's own mailbox, and asks the account's own doors.
   */
  it('leads from an account on the Accounts page to its list, whose yes says the mailbox is the reader’s own', async () => {
    const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
    const ACCOUNT_NOTICE = CORRESPONDENT_ACCOUNT_NOTICE;
    const of = `/api/correspondents/accounts/${ACCOUNT}`;
    const accountView = (consented: boolean) => ({
      ...view(consented),
      of: 'account',
      mappingId: null,
      accountId: ACCOUNT,
      mailbox: 'anna@oud.example',
      notice: ACCOUNT_NOTICE,
      consent: consented ? { at: '2026-12-26T12:00:00.000Z', notice: ACCOUNT_NOTICE } : null,
      address: { changes: false },
    });
    const before = FIXTURES['GET /api/correspondents'];
    const accountsBefore = FIXTURES['GET /api/connections'];
    const OTHER = 'c0000000-0000-4000-8000-000000000002';
    /** An account a migration of the reader's own reads already: its list is that migration's. */
    const IN_A_MIGRATION = 'c0000000-0000-4000-8000-000000000003';
    const account = (id: string, role: 'source' | 'target', displayName: string, username: string) => ({
      id,
      role,
      kind: 'imap',
      displayName,
      status: 'connected',
      createdAt: new Date(Date.now() - 60_000).toISOString(),
      usedByMigrations: 0,
      knownValues: { host: 'imap.oud.example', port: '993', username },
    });
    const added: Record<string, unknown> = {
      // Three accounts on the page: one in no migration that the server names, one a
      // migration of the reader's reads, and a destination.
      'GET /api/connections': {
        connections: [
          account(ACCOUNT, 'source', 'Anna oud', 'anna@oud.example'),
          { ...account(IN_A_MIGRATION, 'source', 'Jan oud', 'jan@oud.example'), usedByMigrations: 1 },
          account(OTHER, 'target', 'Anna nieuw', 'anna@nieuw.example'),
        ],
      },
      // What the Accounts page asks beside its accounts.
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      [`GET ${of}`]: accountView(false),
      [`PUT ${of}/consent`]: new FromBody(() => {
        FIXTURES[`GET ${of}`] = accountView(true);
        return accountView(true);
      }),
      [`POST ${of}/scan`]: new FromBody(() => ({ started: true, scan })),
    };
    Object.assign(FIXTURES, added, {
      'GET /api/correspondents': {
        enabled: true,
        mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: false, cannotStart: null, accountId: IN_A_MIGRATION }],
        accounts: [{ accountId: ACCOUNT, mailbox: 'anna@oud.example', consented: false }],
      },
    });
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      // A link on the row of each account the reader can make a list for, and on no other row.
      const entry = page.locator(`[data-who-writes-account="${ACCOUNT}"]`);
      await entry.waitFor({ timeout: 15_000 });
      expect(await page.getByText('Anna nieuw').count(), 'the destination is not on the page').toBeGreaterThan(0);
      expect(await page.getByRole('link', { name: 'Wie schrijft er nog naar deze mailbox?' }).count()).toBe(2);
      expect(await entry.getAttribute('href')).toBe(`/who-writes/accounts/${ACCOUNT}`);
      // The owner: *"Why not include mailboxes that also are already in a migration?"* Its
      // list is its migration's, and its row leads to that one: never a second list.
      expect(await page.locator(`[data-who-writes-account="${IN_A_MIGRATION}"]`).getAttribute('href')).toBe(`/mappings/${MAPPING}/who-writes`);
      await expectItFitsAPhone(page, 'the Accounts page with the way to a list of who writes');

      await entry.click();
      await page.getByRole('heading', { level: 1, name: 'Wie schrijft er nog naar anna@oud.example?' }).waitFor({ timeout: 15_000 });
      expect(await page.locator('h1').count()).toBe(1);
      const notice = await l.text();
      expect(notice).toContain('Zeg alleen ja voor uw eigen mailbox. Met uw ja zegt u dat anna@oud.example van u is.');
      expect(notice).toContain('uiterlijk 90 dagen na uw ja.');
      expect(notice).toContain('Niet het onderwerp, en niet het bericht zelf.');
      // No bar's arrow leads up from here: the way back to the menu's page is above the heading.
      expect(await page.locator('main').getByRole('link', { name: '← Abonnementen/diensten' }).getAttribute('href')).toBe('/who-writes');
      // And no policy is linked beside this yes: it does not say an account's term yet (0188 §12.6).
      expect(await page.locator('main a[href^="http"]').count()).toBe(0);
      const itsYes = await page.getByRole('button', { name: 'Ja, dit is mijn mailbox: maak de lijst' }).boundingBox();
      expect(itsYes!.y + itsYes!.height, 'an account’s yes is below the first screen of a phone').toBeLessThan(PHONE.viewport!.height);
      await expectItFitsAPhone(page, 'the yes for a list made from an account');
      expect(apiBodies.slice(bodiesBefore), 'something was written before the yes').toEqual([]);

      await page.getByRole('button', { name: 'Ja, dit is mijn mailbox: maak de lijst' }).click();
      await page.getByRole('heading', { name: 'Nieuwsbrieven en marketing' }).waitFor({ timeout: 15_000 });
      // The yes names the account's own notice, at the account's own doors.
      expect(apiBodies.slice(bodiesBefore).map(({ key, body }) => ({ key, body }))).toEqual([
        { key: `PUT ${of}/consent`, body: { notice: ACCOUNT_NOTICE } },
        { key: `POST ${of}/scan`, body: null },
      ]);
      const list = await l.text();
      // No page with Addresses for a mailbox in no migration: the list says where a new address comes from.
      expect(list).toContain('Deze mailbox staat nog in geen migratie, dus de lijst laat alleen zien hoe u een afzender stopt.');
      expect(list).not.toContain('onder Adressen op uw eigen pagina');
      expect(list).toContain('De Winkel (winkel.example)');
      expect(await page.locator('main a[href^="http"], main a[href^="mailto:"]').count()).toBe(0);
      await expectItFitsAPhone(page, 'a list of who writes made from an account');

      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expect(l.errors, 'the list made from an account raised errors in the browser').toEqual([]);
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/correspondents'] = before;
      if (accountsBefore !== undefined) FIXTURES['GET /api/connections'] = accountsBefore;
    }
  });

  /**
   * A PART OF THE PRODUCT (the fit review of 2026-12-26): the menu names it
   * once the server names a mailbox, its page lists the mailboxes, and a
   * mailbox's own page stands under its migration, so the bar names the
   * screen and leads back up. Until then the menu had no entry, and the bar
   * on a list named no screen at all.
   */
  it('is in the menu once there is a mailbox to offer, and its page leads to each mailbox’s list', async () => {
    const before = FIXTURES['GET /api/correspondents'];
    const added: Record<string, unknown> = { [`GET ${at}`]: view(true) };
    Object.assign(FIXTURES, added, {
      'GET /api/correspondents': { enabled: true, mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: true, cannotStart: null }] },
    });
    const missesBefore = apiMisses.length;
    try {
      // On a desktop: the entry, after Accounts and before Help.
      const wide = await open('/mappings', { locale: 'nl' });
      await wide.page.locator('aside nav a[href="/who-writes"]').waitFor({ timeout: 15_000 });
      const menu = await wide.page.$$eval('aside nav a', (as) => as.map((a) => [(a.textContent ?? '').trim(), a.getAttribute('href')]));
      const entry = menu.findIndex(([, href]) => href === '/who-writes');
      expect(menu[entry]).toEqual(['Abonnementen/diensten', '/who-writes']);
      expect(menu[entry - 1]?.[1]).toBe('/connections');
      expect(menu[entry + 1]?.[1]).toBe('/setup');
      await wide.page.close();

      // On a phone: the page behind it, with one heading of the first level.
      const l = await open('/who-writes', { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('heading', { level: 1, name: 'Abonnementen/diensten' }).waitFor({ timeout: 15_000 });
      expect(await page.locator('h1').count()).toBe(1);
      const overview = await l.text();
      expect(overview).toContain('U zei ja');
      await expectItFitsAPhone(page, 'the mailboxes a list can be made for');

      // To the mailbox's own list: the bar names the screen and the migration, and leads up to it.
      await page.getByRole('link', { name: 'Wie schrijft er nog naar jan@oud.example?' }).click();
      await page.getByRole('heading', { name: 'Nieuwsbrieven en marketing' }).waitFor({ timeout: 15_000 });
      const bar = page.locator('header h1');
      expect((await bar.textContent())?.trim()).toMatch(/^Abonnementen\/diensten — /);
      expect(await bar.getByRole('link').getAttribute('href')).toBe(`/mappings/${MAPPING}`);
      expect(await page.locator('h1').count()).toBe(1);
      // The page's own two links stay in the app: the guide, and back to every mailbox.
      expect(await page.locator('main a[href^="http"], main a[href^="mailto:"]').count()).toBe(0);
      expect(await page.locator('main a[href="/who-writes"]').count()).toBe(1);
      expect(await page.locator('main a[href="/docs/new-address#tell-them"]').count()).toBe(1);
      await expectItFitsAPhone(page, 'a list of who writes, reached from the menu');

      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expect(l.errors, 'the menu’s page of who writes raised errors in the browser').toEqual([]);
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/correspondents'] = before;
    }
  });
});

/**
 * A CHANGE OF ADDRESS NO PASS BRINGS (workplan 0168; 2026-12-24). Contacts
 * whose grace period ended while nobody chose are copied by no pass, and the
 * page offered a press all the same, which then said that the next pass
 * applies the addresses. It says what somebody must choose, and on a phone the
 * way to that choice is on the same page.
 */
describe('a change of address that waits for a choice, on a phone, in Dutch (0168)', () => {
  it('names the choice on the Finish page, and offers no press that changes nothing', async () => {
    const { NEW, added } = startFlowFixtures();
    const table = FIXTURES['GET /api/address-changes'];
    const at = new Date(Date.now() - 6 * 86_400_000).toISOString();
    added[`GET /api/migrations/${NEW}`] = {
      ...(added[`GET /api/migrations/${NEW}`] as object),
      status: 'cutover',
      syncConfig: { domains: ['contact'], schedule: '0 2 * * *' },
      domainStatus: [
        {
          domain: 'contact',
          state: 'completed',
          itemsSynced: 3,
          itemsFailed: 0,
          bytesTransferred: 900,
          itemsRetrying: 0,
          itemsNeedingDecision: 0,
          lastPass: { addressChangesCarried: 1, addressChangesWaiting: 2 },
        },
      ],
      endingChoices: [
        {
          domain: 'contact',
          phase: 'cutover',
          stopped: false,
          offers: ['end', 'keep'],
          graceEndedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
        },
      ],
    };
    added[`GET /api/migrations/${NEW}/runs`] = { runs: [] };
    added[`GET /api/migrations/${NEW}/links`] = { links: [] };
    added[`POST /api/migrations/${NEW}/visit`] = {};
    added['GET /api/address-changes'] = {
      rows: [
        {
          oldAddress: 'anna@old.example.test',
          oldKey: 'anna@old.example.test',
          newAddress: 'anna@example.test',
          state: 'confirmed',
          setBy: 'ui-smoke',
          setByYou: true,
          confirmedBy: 'ui-smoke',
          confirmedByYou: true,
          confirmedByThePerson: false,
          createdAt: at,
          confirmedAt: at,
          person: null,
        },
      ],
      door: 'api',
      file: null,
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${NEW}`, { locale: 'nl', phone: true });
      const { page } = l;
      await page
        .getByText(
          'Houden het oude adres: 2. De overgangsperiode van hun gegevenstype liep af en er is niets gekozen, dus geen ' +
            'ronde wijzigt ze nog. Wilt u ze wijzigen, kies dan eerst op de pagina Afronden om het te blijven kopiëren.',
          { exact: true },
        )
        .waitFor({ timeout: 15_000 });
      expect(await page.getByRole('button', { name: 'De nieuwe adressen hier ook toepassen' }).count()).toBe(0);
      expect(await l.text()).not.toContain('Wachten hierop:'); // addresses.mapping.apply.line, in part
      expect(await page.locator(`a[href="/mappings/${NEW}/finish"]`).count(), 'the way to the choice').toBeGreaterThan(0);
      await expectItFitsAPhone(page, "a migration's page with a change of address that waits for a choice");
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "a migration's page with a change of address that waits for a choice");
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES['GET /api/address-changes'] = table;
    }
  });
});

/**
 * THE SERVER'S ENGLISH ON A DUTCH SCREEN (2026-12-24). Three answers a Dutch
 * reader read in English: what a *Test* found out about each data type, why the
 * old copy of a moved file was not removed, and that a migration is not there.
 * Each is asked for here where somebody meets it, on a phone.
 */
describe('what the server answers, to a Dutch reader, on a phone', () => {
  const ACCOUNT = 'c0000000-0000-4000-8000-0000000000e1';
  const GONE = 'a0000000-0000-4000-8000-0000000000e2';
  const FILE = 'Documents/report.pdf';

  it('says a Test per data type, a removal it refused and a migration that is not there in Dutch', async () => {
    const refused = {
      en: 'Not measured: the server did not accept this user name and password (it answered 401).',
      nl: 'Niet gemeten: de server accepteerde deze gebruikersnaam en dit wachtwoord niet (antwoord: 401).',
    };
    const added: Record<string, unknown> = {
      'GET /api/connections': {
        connections: [
          {
            id: ACCOUNT,
            role: 'target',
            kind: 'jmap',
            displayName: 'Anna’s new mail',
            status: 'connected',
            createdAt: new Date().toISOString(),
            usedByMigrations: 1,
            knownValues: { username: 'anna@example.test' },
          },
        ],
      },
      [`POST /api/connections/${ACCOUNT}/test`]: {
        ok: false,
        reason: `${REFUSED_LOGIN.en} The JMAP session document at https://mail.example.test answered 401.`,
        refusedLogin: true,
        outcome: { code: 'targetStatus', status: 401 },
        qualification: {
          domains: Object.fromEntries(
            ['mail', 'calendar', 'contact', 'file', 'task'].map((face) => [
              face,
              { answer: 'unknown', reason: 'refused', detail: refused.en, detailNl: refused.nl },
            ]),
          ),
        },
      },
      [`GET /api/migrations/${MAPPING}/moves`]: {
        [MAPPING]: {
          migrationStatus: 'active',
          afterCutover: [],
          open: [
            {
              naturalKeyHash: FILE,
              domain: 'file',
              from: 'Documents',
              to: 'Archive',
              displayName: 'report.pdf',
              toDisplayName: 'report.pdf',
              toNaturalKeyHash: 'Archive/report.pdf',
              recordedAt: new Date(Date.now() - 86_400_000).toISOString(),
            },
          ],
          acknowledged: [],
          whatThisMeans: MOVES_MEANING,
          howToResolve: MOVE_GUIDANCE,
        },
      },
    };
    const removal = `POST /api/migrations/${MAPPING}/moves/${encodeURIComponent(FILE)}/apply`;
    const gone = `GET /api/migrations/${GONE}/moves`;
    const connections = FIXTURES['GET /api/connections'];
    Object.assign(FIXTURES, added);
    failures.set(removal, {
      status: 403,
      body: {
        error: 'edited_on_target',
        message:
          'Somebody has edited this item in the new account since we copied it, so it was left alone — those ' +
          'changes are theirs (hard rule 2). Nothing was removed.',
      },
    });
    failures.set(gone, {
      status: 404,
      body: { error: 'migration_not_found', message: NO_SUCH_MIGRATION_HERE.en, messageNl: NO_SUCH_MIGRATION_HERE.nl },
    });
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('button', { name: 'Testen' }).click(); // connections.test
      await page.getByText(`E-mail: ${refused.nl}`, { exact: true }).waitFor({ timeout: 15_000 });
      expect(await l.text()).not.toContain('Not measured');
      await expectItFitsAPhone(page, 'an account whose Test was refused');

      await page.goto(`${BASE}/mappings/${MAPPING}/moves`, { waitUntil: 'networkidle', timeout: 30_000 });
      await page.getByRole('button', { name: 'Verwijder de oude kopie' }).click(); // moves.apply
      const confirm = page.getByRole('button', { name: 'Bevestig verwijdering' }); // moves.applyArmed
      await confirm.waitFor({ timeout: 10_000 });
      // A click this soon is the end of a double click, and is ignored.
      await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
      await confirm.click();
      await page
        .getByText(
          'Iemand heeft de oude kopie in het nieuwe account gewijzigd nadat Ownpace die maakte. De kopie is nu van die persoon ' +
            'en is niet verwijderd.',
          { exact: true },
        )
        .waitFor({ timeout: 15_000 });
      expect(await l.text()).not.toContain('hard rule');
      await expectItFitsAPhone(page, 'a move whose old copy was not removed');

      await page.goto(`${BASE}/mappings/${GONE}/moves`, { waitUntil: 'networkidle', timeout: 30_000 });
      await page.getByText(NO_SUCH_MIGRATION_HERE.nl, { exact: true }).waitFor({ timeout: 15_000 });
      expect(await l.text()).not.toContain(NO_SUCH_MIGRATION_HERE.en);
      await expectItFitsAPhone(page, 'a migration that is not there');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      if (connections !== undefined) FIXTURES['GET /api/connections'] = connections;
      failures.delete(removal);
      failures.delete(gone);
    }
  });
});

/**
 * AN OWNER ARMS *REMOVE* FOR A MEMBER, ON A PHONE, IN DUTCH (the owner,
 * 2026-12-24). A removal also ends the links that member made, and the row
 * that says so stands under the member only while *Remove* is armed, before
 * the second press. The unit tests hold when it shows. What only a browser
 * shows is the row drawn on a phone, where the table is a stack of blocks: it
 * stands under the button it explains, and the page still fits.
 */
describe('an owner arms Remove for a member, on a phone (the owner, 2026-12-24)', () => {
  it('says under the armed button that their links end with it, and asks nothing of the API yet', async () => {
    const members = `GET /api/tenants/${TENANT}/members`;
    const before = FIXTURES[members] as { members: Array<Record<string, unknown>> };
    const BEN = 'a0000000-0000-4000-8000-0000000000c2';
    const added: Record<string, unknown> = {
      [`GET /api/tenants/${TENANT}`]: {
        id: TENANT,
        name: 'Acme Families',
        slug: 'acme-families',
        createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      },
    };
    Object.assign(FIXTURES, added);
    FIXTURES[members] = {
      members: [
        ...before.members,
        { ...before.members[0], id: BEN, userId: 'ben', email: 'ben@demo.openmigrate.test', role: 'admin' },
      ],
    };
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/tenants', { locale: 'nl', phone: true });
      const page = l.page;
      const said = page.getByText('Met het verwijderen werken ook de links die deze persoon maakte niet meer.', { exact: false }); // tenants.members.removeArmed.links
      const remove = page.getByRole('button', { name: 'Verwijderen', exact: true });
      await remove.waitFor({ timeout: 15_000 });
      expect(await remove.count(), 'one member can be removed: the owner cannot remove themselves').toBe(1);
      expect(await said.count(), 'nothing is said before Remove is pressed').toBe(0);

      await remove.click();
      const armed = page.getByRole('button', { name: 'Bevestig verwijderen', exact: true });
      await armed.waitFor({ timeout: 10_000 });
      await said.waitFor({ timeout: 10_000 });
      expect(await l.text()).toContain('Een voortgangspagina die iemand kreeg door toegang te geven, blijft.');
      const [button, sentence] = [await armed.boundingBox(), await said.boundingBox()];
      expect(sentence!.y, 'the sentence stands under the armed button').toBeGreaterThanOrEqual(button!.y + button!.height);
      await expectItFitsAPhone(page, 'the Team page with Remove armed');
      expect(apiBodies.slice(bodiesBefore), 'the first press only asks').toEqual([]);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the Team page with Remove armed');
      await page.close();
    } finally {
      FIXTURES[members] = before;
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * AN OWNER CLOSES THEIR ORGANISATION, ON A PHONE, IN DUTCH (workplan 0144 T8).
 * The unit tests hold the section's rules. What only a browser shows is each of
 * its states drawn: the question, the two presses, the answer with everything
 * it says, and the line it puts at the top of the page, all of it on a phone,
 * and gone again after the reopen.
 */
describe('an owner closes their organisation and reopens it, on a phone (0144 T8)', () => {
  it('asks twice, says what was promised, and takes it back', async () => {
    const closure = `GET /api/tenants/${TENANT}/closure`;
    const wasOpen = FIXTURES[closure];
    const added: Record<string, unknown> = {
      [`GET /api/tenants/${TENANT}`]: {
        id: TENANT,
        name: 'Acme Families',
        slug: 'acme-families',
        createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
      },
      [`POST /api/tenants/${TENANT}/close`]: new FromBody((body) => {
        const { windowDays } = body as { windowDays: number };
        const closedAt = new Date();
        const close = erasureTimeline({ closedAt, windowDays, backupRetentionDays: 7 });
        const kinds = ['imap', 'google-drive'];
        const promise = {
          purgeAfter: close.purgeAfter.toISOString(),
          windowDays,
          backupsExpireAt: close.backupsExpireAt.toISOString(),
          backupRetentionDays: 7,
          erasureCompletesText: { en: erasureTimelineText(close, 'en'), nl: erasureTimelineText(close, 'nl') },
          canReopenUntil: close.purgeAfter.toISOString(),
          outlivingAccess: { en: accessThatOutlivesErasure(kinds, 'en'), nl: accessThatOutlivesErasure(kinds, 'nl') },
          neverTouched: { en: erasureScopeText('en'), nl: erasureScopeText('nl') },
        };
        FIXTURES[closure] = { closed: true, closedAt: closedAt.toISOString(), ...promise };
        return { status: 'closed', passesStopped: 0, standingGrants: [], ...promise };
      }),
      [`POST /api/tenants/${TENANT}/reopen`]: new FromBody(() => {
        FIXTURES[closure] = { closed: false };
        return { status: 'active' };
      }),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/tenants', { locale: 'nl', phone: true });
      const page = l.page;
      const section = page.getByRole('region', { name: 'Organisatie sluiten', exact: true });
      await section.waitFor({ timeout: 15_000 });
      await expectItFitsAPhone(page, 'the Team page');
      expect(await section.getByRole('radio', { checked: true }).count(), 'no day is chosen for the owner').toBe(0);

      await section.getByRole('radio', { name: /^Na 30 dagen/ }).check();
      await section.getByRole('button', { name: 'Organisatie sluiten…', exact: true }).click();
      expect(apiBodies.slice(bodiesBefore), 'the first press only asks').toEqual([]);
      await expectItFitsAPhone(page, 'the Team page, asked whether to close');
      await section.getByRole('button', { name: 'Ja, sluiten', exact: true }).click();

      const closed = page.getByRole('region', { name: 'Deze organisatie is gesloten', exact: true });
      await closed.waitFor({ timeout: 15_000 });
      expect(apiBodies.slice(bodiesBefore)).toEqual([
        { key: `POST /api/tenants/${TENANT}/close`, body: { windowDays: 30 } },
      ]);
      const line = page.getByRole('note').filter({ hasText: 'gesloten' });
      await line.waitFor({ timeout: 10_000 });
      await closed.getByRole('heading', { name: 'Toegang die alleen u kunt beëindigen' }).waitFor();
      // Nothing is erased for 30 days yet, so nothing says that a copy was (2026-12-24).
      const theirs = (await closed.getByRole('listitem').allInnerTexts()).join('\n');
      expect(theirs).toContain('Het verwijderen van de kopie bij Ownpace beëindigt het niet');
      expect(theirs).not.toMatch(/onze kopie|nu verwijderd/);
      await expectItFitsAPhone(page, 'the Team page of a closed organisation');

      // The line's link brings the owner to the reopen, and the header that
      // stays at the top of the window lies over nothing of it.
      const toTheReopen = async (): Promise<void> => {
        await line.getByRole('link', { name: 'Organisatie heropenen', exact: true }).click();
        const heading = closed.getByRole('heading', { name: 'Deze organisatie is gesloten' });
        await expect
          .poll(
            async () => {
              const [at, header] = [await heading.boundingBox(), await page.locator('header').boundingBox()];
              return at !== null && header !== null && at.y >= header.y + header.height && at.y < 844;
            },
            { timeout: 10_000, message: 'the heading the link names is on the screen, below the header' },
          )
          .toBe(true);
      };
      await page.evaluate(() => window.scrollTo(0, 0));
      await toTheReopen();

      // And from another page, reached by the phone's menu: that page's heading
      // takes focus and not the menu's button, and the line there leads to the
      // card, whose own heading takes it and not the Team page's (0145 T3 (b)).
      const given = await whatIsGivenFocus(page);
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await page.locator('nav').getByRole('link', { name: 'Hulp', exact: true }).click();
      await expect.poll(given, { timeout: 10_000 }).toEqual(['/setup h1: Hulp']);
      await l.settled();
      expect(await page.evaluate(() => document.activeElement?.textContent), 'the new page’s heading keeps focus').toBe('Hulp');
      await toTheReopen();
      await l.settled();
      expect(await given()).toEqual(['/setup h1: Hulp', '/tenants#close-organisation h2: Deze organisatie is gesloten']);

      await closed.getByRole('button', { name: 'Heropenen', exact: true }).click();
      await section.waitFor({ timeout: 15_000 });
      await section.getByText('Deze organisatie is weer open.').waitFor({ timeout: 10_000 });
      await expect.poll(() => line.count(), { timeout: 10_000 }).toBe(0);

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'closing and reopening an organisation on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES[closure] = wasOpen;
    }
  });
});

/**
 * ONE ORGANISATION HELD FROM SUPPORT, AND WHAT ITS MEMBERS READ (workplan 0143
 * T2d), on a phone. The unit tests hold both sides' rules. What only a browser
 * shows is the card and the two lines drawn at a phone's width, with words an
 * operator typed in them: an address that does not break included, which is
 * what such a sentence is most likely to hold.
 */
describe('an operator holds one organisation, on a phone (0143 T2d)', () => {
  const HOLD = `GET /api/tenants/${TENANT}/hold`;
  const ITS_PAGE = `GET /api/support/tenants/${TENANT}`;
  const TYPED =
    'Uw agenda is verkeerd gelezen. We herstellen dat vandaag; mail ons op ondersteuning-voor-uw-organisatie@example.org.';
  const HELD_SINCE = '2026-12-24T03:28:00.123Z';

  it('one press holds it and one lifts it, and the page says which it is', async () => {
    const page = (held: string | null) => ({
      tenant: {
        tenant_id: TENANT,
        tenant_name: 'Acme Families',
        tenant_status: 'active',
        joined_at: '2026-11-01T09:00:00.000Z',
        migration_count: '1',
        failing_domain_count: '0',
        pending_decision_count: '0',
        connection_count: '2',
        member_count: '1',
        last_pass_at: '2026-12-24T03:20:00.000Z',
        closed_at: null,
        purge_after: null,
        test_marker: null,
        held_since: held === null ? null : HELD_SINCE,
        hold_message: held,
      },
      connections: [],
      migrations: [],
      invoices: [],
      members: [],
    });
    const restore = asOperator();
    const added: Record<string, unknown> = {
      'GET /api/support/platform': { ready: { status: 'ok', database: 'up', signIn: 'up' }, statusPage: { state: 'off' } },
      [ITS_PAGE]: page(null),
      [`POST /api/support/tenants/${TENANT}/hold`]: new FromBody((body) => {
        FIXTURES[ITS_PAGE] = page((body as { message: string }).message);
        return { held: true, since: HELD_SINCE };
      }),
      [`DELETE /api/support/tenants/${TENANT}/hold`]: new FromBody(() => {
        FIXTURES[ITS_PAGE] = page(null);
        return { held: false };
      }),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open(`/support/tenants/${TENANT}`, { phone: true });
      const card = l.page.getByRole('region', { name: 'Hold this organisation', exact: true });
      await card.waitFor({ timeout: 15_000 });
      await expectItFitsAPhone(l.page, 'the support page of an organisation');
      await card.getByLabel('What its members will read').fill(TYPED);
      await card.getByRole('button', { name: 'Hold this organisation', exact: true }).click();

      const lift = card.getByRole('button', { name: 'Lift the hold', exact: true });
      await lift.waitFor({ timeout: 15_000 });
      await card.getByText(TYPED, { exact: true }).waitFor();
      await l.page.getByText(/^Held since .+: none of its migrations copies\./).waitFor();
      await expectItFitsAPhone(l.page, 'the support page of an organisation that is held');

      await lift.click();
      await card.getByLabel('What its members will read').waitFor({ timeout: 15_000 });
      expect(apiBodies.slice(bodiesBefore)).toEqual([
        { key: `POST /api/support/tenants/${TENANT}/hold`, body: { message: TYPED } },
        { key: `DELETE /api/support/tenants/${TENANT}/hold`, body: null },
      ]);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'holding one organisation from its support page on a phone');
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      restore();
    }
  });

  it('its members read why, in the operator’s words or in ours in Dutch', async () => {
    const wasNotHeld = FIXTURES[HOLD];
    try {
      for (const [message, words] of [
        [TYPED, TYPED],
        [undefined, 'We hebben het kopiëren voor uw organisatie gepauzeerd terwijl we iets nakijken.'],
      ] as const) {
        FIXTURES[HOLD] = { held: true, since: HELD_SINCE, ...(message ? { message } : {}) };
        const l = await open('/mappings', { locale: 'nl', phone: true });
        const line = l.page.getByRole('note').filter({ hasText: 'Het kopiëren is gepauzeerd voor uw organisatie' });
        await line.waitFor({ timeout: 15_000 });
        await line.getByText(words, { exact: true }).waitFor();
        await expectItFitsAPhone(l.page, `a page of an organisation that is held, ${message ? 'in the operator’s words' : 'in ours'}`);
        expectClean(l, 'a page of an organisation that is held, on a phone');
        await l.page.close();
      }
    } finally {
      FIXTURES[HOLD] = wasNotHeld;
    }
  });
});

/**
 * SOMEBODY WHO ASKED WITH AN ADDRESS ALONE, LET IN (workplan 0093, the owner,
 * 2026-12-26: *"I can not let them in"*).
 *
 * The card of a request put what the request says into its name box, their
 * address when they gave nothing else, and sent that back as the name. From
 * 2026-12-25 a typed name may not be an address, so the press was refused for
 * everybody who had asked with an address alone, and the owner met it on live
 * the morning after. The unit tests hold the card's rule and the API's; what
 * only a browser shows is that the box is empty with their address in grey,
 * that its help fits a phone, and that the press sends no name and lets them
 * in.
 */
describe('an operator lets in somebody who asked with an address alone, on a phone (0093)', () => {
  const ASKED_ID = '0093a5c0-e29b-41d4-a716-446655440061';
  const ADDRESS = 'alleen-een-adres@example.org';
  const QUEUE = 'GET /api/access-requests';
  const GRANT = `POST /api/access-requests/${ASKED_ID}/grant`;
  const ASKED = {
    id: ASKED_ID,
    email: ADDRESS,
    name: null,
    organisation: null,
    note: 'Twee postvakken, weg bij Google.',
    tier: null,
    locale: 'nl',
    state: 'open',
    tenantId: null,
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    createdAt: '2026-12-26T07:30:00.000Z',
    gift: null,
  };
  it('the name box is empty with their address in grey, and the press sends no name', async () => {
    const restore = asOperator();
    const wasQueue = FIXTURES[QUEUE];
    const added: Record<string, unknown> = {
      // What was sent is kept (`apiBodies`), and is what this case is about.
      [GRANT]: new FromBody(() => {
        FIXTURES[QUEUE] = { requests: [] };
        return { tenantId: '0093a5c0-e29b-41d4-a716-446655440062', name: ADDRESS, email: ADDRESS, notified: 'sent' };
      }),
    };
    Object.assign(FIXTURES, added);
    FIXTURES[QUEUE] = { requests: [ASKED] };
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/access-requests', { phone: true });
      const box = l.page.getByLabel('Organisation name', { exact: true });
      await box.waitFor({ timeout: 15_000 });
      expect(await box.inputValue(), 'the box holds something nobody typed').toBe('');
      expect(await box.getAttribute('placeholder')).toBe(ADDRESS);
      await l.page
        .getByText(
          `Left empty, this organisation is called ${ADDRESS}, as they wrote it, until its owner changes the name. ` +
            'A name typed here cannot be an email or web address.',
          { exact: true },
        )
        .waitFor();
      await expectItFitsAPhone(l.page, 'the access queue with a request of an address alone');

      await l.page.getByRole('button', { name: 'Grant access', exact: true }).click();
      await l.page.getByText(`Granted. They become the owner the first time they sign in. We emailed ${ADDRESS}.`).waitFor({ timeout: 15_000 });
      await l.page.getByText('Nobody is waiting.', { exact: true }).waitFor();
      expect(apiBodies.slice(bodiesBefore), 'the press sent a name, which for this request is their address').toEqual([{ key: GRANT, body: {} }]);
      expect(apiMisses.slice(missesBefore), 'the queue called endpoints with no fixture').toEqual([]);
      expectClean(l, 'letting in somebody who asked with an address alone, on a phone');
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      FIXTURES[QUEUE] = wasQueue;
      restore();
    }
  });
});

/**
 * AN ORGANISATION NOBODY NAMED, AS ITS OWNER MEETS IT ON A PHONE, IN DUTCH
 * (2026-12-26). Somebody let in on an address alone has an organisation called
 * after that address, and the rename door refuses an address. The box used to
 * start with the stored name, so it started with what its own door refuses:
 * the fault of the operator's card that morning, one screen on. The unit tests
 * hold the rule. What only a browser shows is the page of such an organisation
 * drawn on a phone, an address where a short name was expected, and the whole
 * way from the note to the new name on the page.
 */
describe('an owner names an organisation called after their address, on a phone (0093)', () => {
  it('says its invitations leave that name out, starts the box empty, and sends the name that is typed', async () => {
    // A long one: an address has no place to break, and a name had.
    const ADDRESS = 'hendrik-jan.van.der.heijden@familie-van-der-heijden.example.org';
    const TENANT_READ = `GET /api/tenants/${TENANT}`;
    const RENAME = `PUT /api/tenants/${TENANT}`;
    const called = (name: string) => ({
      id: TENANT,
      name,
      slug: 'acme-families',
      createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    });
    const added: Record<string, unknown> = {
      [TENANT_READ]: called(ADDRESS),
      // What was sent is kept (`apiBodies`), and the page reads the name again.
      [RENAME]: new FromBody((body) => {
        FIXTURES[TENANT_READ] = called((body as { name: string }).name);
        return FIXTURES[TENANT_READ];
      }),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/tenants', { locale: 'nl', phone: true });
      const page = l.page;
      const note = page.getByText('Uw uitnodigingen laten deze naam weg: geef uw organisatie de naam die mensen kennen.', {
        exact: true,
      }); // tenants.org.notAName
      await note.waitFor({ timeout: 15_000 });
      await expectItFitsAPhone(page, 'the Team page of an organisation called after an address');

      await page.getByRole('button', { name: 'Naam wijzigen', exact: true }).click();
      const box = page.getByRole('textbox', { name: 'Organisatie', exact: true });
      await box.waitFor({ timeout: 10_000 });
      expect(await box.inputValue(), 'the box starts with a name its own door refuses').toBe('');
      // tenants.org.renameHint: the rule, before the door can say it.
      await page.getByText('Schrijf de naam zoals mensen die kennen, geen e-mailadres of webadres.', { exact: true }).waitFor();
      const save = page.getByRole('button', { name: 'Naam opslaan', exact: true });
      expect(await save.isDisabled(), 'an empty name can be saved').toBe(true);
      await expectItFitsAPhone(page, 'the Team page with the rename box open');

      await box.fill('Familie Jansen');
      await save.click();
      await page.getByText('Familie Jansen', { exact: true }).first().waitFor({ timeout: 15_000 });
      await note.waitFor({ state: 'detached', timeout: 10_000 });
      expect(apiBodies.slice(bodiesBefore), 'the press sent something else than the name that was typed').toEqual([
        { key: RENAME, body: { name: 'Familie Jansen' } },
      ]);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'naming an organisation called after an address, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  // A DOT ALONE (2026-12-27). *Fam.Jansen* is a name as many write it, and
  // the door refuses it for its dot. The one sentence named a web address, an
  // e-mail address and a line break, and the name holds none of them. The
  // unit and integration tests hold which sentence each door answers. What
  // only a browser shows: the sentence under the box on a phone, in Dutch,
  // what was typed still in the box, and the name with its space taken at
  // the next press. The stand-in decides with the door's own rule.
  it('is told what to do about a dot between two words, keeps what was typed, and takes the name with its space', async () => {
    const TENANT_READ = `GET /api/tenants/${TENANT}`;
    const RENAME = `PUT /api/tenants/${TENANT}`;
    const called = (name: string) => ({
      id: TENANT,
      name,
      slug: 'acme-families',
      createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    });
    const added: Record<string, unknown> = {
      [TENANT_READ]: called('Acme Families'),
      // As `PUT /api/tenants/:id` does: the rule's verdict, and for a name it
      // refuses a 400 with its sentence in both languages and nothing stored.
      [RENAME]: new FromBody((body) => {
        const named = organisationNameFrom((body as { name: string }).name);
        if (!named.ok) return new Answer(400, {}, { error: named.code, message: named.said.en, messageNl: named.said.nl });
        FIXTURES[TENANT_READ] = called(named.name);
        return FIXTURES[TENANT_READ];
      }),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/tenants', { locale: 'nl', phone: true });
      const page = l.page;
      await page.getByRole('button', { name: 'Naam wijzigen', exact: true }).click();
      const box = page.getByRole('textbox', { name: 'Organisatie', exact: true });
      await box.waitFor({ timeout: 10_000 });
      await box.fill('Fam.Jansen');
      const save = page.getByRole('button', { name: 'Naam opslaan', exact: true });
      await save.click();

      const told = page.getByText(ORGANISATION_NAME_DOT_SAID.nl, { exact: true });
      await told.waitFor({ timeout: 15_000 });
      expect(await box.inputValue(), 'the refusal took what was typed out of the box').toBe('Fam.Jansen');
      await expectItFitsAPhone(page, 'the rename box with the sentence about a dot under it');

      await box.fill('Fam. Jansen');
      await save.click();
      await page.getByText('Fam. Jansen', { exact: true }).first().waitFor({ timeout: 15_000 });
      await told.waitFor({ state: 'detached', timeout: 10_000 });
      expect(apiBodies.slice(bodiesBefore), 'the two presses sent something else than what was typed').toEqual([
        { key: RENAME, body: { name: 'Fam.Jansen' } },
        { key: RENAME, body: { name: 'Fam. Jansen' } },
      ]);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      await l.settled();
      // The refusal is the one answer of 400 this case asks for.
      expect(l.errors.filter((e) => !e.includes('status of 400')), 'the page raised errors in the browser').toEqual([]);
      expect(l.badResponses.filter((r) => !r.endsWith('-> 400')), 'the page had failed requests').toEqual([]);
      expect(l.badResponses.filter((r) => r.endsWith('-> 400')), 'the door refused more or less than once').toHaveLength(1);
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * SUPPORT'S FIRST SCREEN (workplans 0183 and 0184, and the owner's buttons of
 * 2026-12-06), as an operator opens it on a phone, in an app that is in
 * Dutch, and on a desktop: its own words and dates are English for every
 * operator (ADR-0013). The unit tests hold what each part says, in a document
 * that draws nothing. What only a browser shows: that a day's bar is as high
 * as its visits, that the wide tables scroll in a box of their own, and that
 * each button brings its screen. The numbers are made up.
 */
describe("support's first screen (0183, 0184)", () => {
  const NUMBERS = 'GET /api/support/numbers';
  const siteDay = (day: string, visits: number, pageViews: number, notFound = 0, soFar = false) => ({
    day,
    visits,
    pageViews,
    notFound,
    soFar,
  });
  const EARLIER = [siteDay('2026-11-24', 2, 3), siteDay('2026-12-15', 8, 21, 1), siteDay('2026-12-20', 4, 9)];
  /** The answer with these days counted; with none, a deployment that never counts its site. */
  const numbers = (days: ReturnType<typeof siteDay>[]) => ({
    readAt: '2026-12-21T10:04:00.000Z',
    site: {
      from: '2026-11-24',
      to: '2026-12-21',
      days,
      lastCountedAt: days.length === 0 ? null : '2026-12-21T10:00:00.000Z',
    },
    app: {
      accessRequests: [{ state: 'pending', all: 1, last30: 1, last7: 1 }],
      organisations: [
        { state: 'active', all: 4, last30: 3, last7: 1 },
        { state: 'closed', all: 1, last30: 1, last7: 0 },
      ],
      organisationsWithAnOperator: 2,
      members: [{ state: 'active', all: 6, last30: 5, last7: 2 }],
      operatorMemberships: 2,
      runs: [],
      checks: [],
    },
  });
  const RECORDS = [
    ['The log: audit events, errors and warnings', '/support/log', 'Log'],
    ['Invoices kept after an erasure', '/support/retained-invoices', 'Invoices kept after an erasure'],
    ['Money to give back', '/support/money-to-give-back', 'Money to give back'],
  ] as const;

  /** The page, as an operator, with these answers; and that every call it made has one. */
  async function onSupport(
    device: Parameters<typeof open>[1],
    answers: Record<string, unknown>,
    walk: (l: Loaded) => Promise<void>,
  ): Promise<void> {
    const restore = asOperator();
    const added: Record<string, unknown> = {
      'GET /api/support/log': { entries: [], next: null, limit: 100 },
      'GET /api/support/retained-invoices': { invoices: [], numbers: [], next: null },
      'GET /api/support/money-to-give-back': { items: [] },
      ...answers,
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/support', device);
      await walk(l);
      expect(apiMisses.slice(missesBefore), 'the pages called endpoints with no fixture').toEqual([]);
      expectClean(l, "support's first screen and the screens its buttons open");
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      restore();
    }
  }

  const theCard = (page: Page) => page.getByRole('region', { name: 'Numbers', exact: true });

  /**
   * A place for each of the 28 days, and in it a bar only where the site was
   * counted: as high beside the others as its visits are, and in another
   * colour while its day is not over.
   */
  async function expectTheBars(card: Locator, visits: Record<string, number>, unfinished: string): Promise<void> {
    const days = await card.locator('[data-day]').evaluateAll((places) =>
      places.map((place) => {
        const bar = place.querySelector('[data-bar]');
        const box = bar?.getBoundingClientRect();
        return {
          day: place.getAttribute('data-day')!,
          bar: box && { high: box.height, wide: box.width, colour: getComputedStyle(bar!).backgroundColor },
        };
      }),
    );
    expect(days.length, 'a place a day').toBe(28);
    const drawn = days.flatMap((d) => (d.bar ? [{ day: d.day, ...d.bar }] : []));
    expect(drawn.map((d) => d.day), 'the days with a bar').toEqual(Object.keys(visits));
    const highest = Math.max(...drawn.map((d) => d.high));
    const most = Math.max(...Object.values(visits));
    expect(highest, 'the highest bar can be seen').toBeGreaterThan(40);
    for (const d of drawn) {
      expect(d.high / highest, `${d.day}: as high as its visits`).toBeCloseTo(visits[d.day]! / most, 1);
      expect(d.wide, `${d.day}: wide enough to be seen`).toBeGreaterThan(5);
    }
    const whole = new Set(drawn.filter((d) => d.day !== unfinished).map((d) => d.colour));
    expect(whole.size, 'the days that are over in one colour').toBe(1);
    expect(whole.has(drawn.find((d) => d.day === unfinished)!.colour), 'the unfinished day in another').toBe(false);
  }

  /** The three screens across every organisation, each drawn as a button: its own border around it, and room for a finger. */
  async function expectButtons(page: Page): Promise<Locator> {
    const records = page.getByRole('region', { name: 'Records', exact: true }).getByRole('link');
    expect(
      await records.evaluateAll((links) =>
        links.map((a) => {
          const { borderTopWidth, borderTopStyle } = getComputedStyle(a);
          return [a.textContent, `${borderTopWidth} ${borderTopStyle}`, a.getBoundingClientRect().height >= 24];
        }),
      ),
    ).toEqual(RECORDS.map(([words]) => [words, '1px solid', true]));
    return records;
  }

  it('on a phone: the visits as bars and in a table, and a button to each of the three screens', async () => {
    const organisation = {
      tenant_id: TENANT,
      tenant_name: 'Acme Families',
      tenant_status: 'active',
      joined_at: '2026-11-01T09:00:00.000Z',
      migration_count: '1',
      failing_domain_count: '0',
      pending_decision_count: '0',
      connection_count: '2',
      member_count: '1',
      last_pass_at: '2026-12-21T08:20:00.000Z',
      closed_at: null,
      purge_after: null,
      test_marker: null,
      held_since: null,
      hold_message: null,
    };
    const answers = {
      [NUMBERS]: numbers([...EARLIER, siteDay('2026-12-21', 2, 5, 0, true)]),
      'GET /api/support/tenants': { tenants: [organisation] },
    };
    await onSupport({ locale: 'nl', phone: true }, answers, async ({ page }) => {
      const card = theCard(page);
      for (const said of [
        'Today so far: 2 visits, 5 page views.',
        'Last 7 days: 14 visits, 35 page views.',
        'Last 28 days: 16 visits, 38 page views.',
      ]) {
        await card.getByText(said, { exact: true }).waitFor({ timeout: 15_000 });
      }
      const visits = { '2026-11-24': 2, '2026-12-15': 8, '2026-12-20': 4, '2026-12-21': 2 };
      await expectTheBars(card, visits, '2026-12-21');

      // The same numbers in words, newest first, and only the unfinished day says so.
      const table = card.getByRole('region', { name: 'Day by day', exact: true });
      expect(
        await table.locator('tbody tr').evaluateAll((rows) => rows.map((row) => [...row.children].map((cell) => cell.textContent))),
      ).toEqual([
        ['Mon, Dec 21 so far', '2', '5', '0'],
        ['Sun, Dec 20', '4', '9', '0'],
        ['Tue, Dec 15', '8', '21', '1'],
        ['Tue, Nov 24', '2', '3', '0'],
      ]);

      // The organisations under a heading of their own, in a table that is
      // wider than the phone and scrolls in its box; the page does not.
      const organisations = page.getByRole('region', { name: 'Organisations', exact: true });
      await organisations.getByRole('link', { name: 'Acme Families', exact: true }).waitFor();
      expect(await organisations.evaluate((box) => box.scrollWidth > box.clientWidth), 'the table is not wide').toBe(true);
      await expectItFitsAPhone(page, "support's first screen");

      // Each button brings its screen, and that screen fits as well.
      const records = await expectButtons(page);
      for (const [index, [, path, heading]] of RECORDS.entries()) {
        await records.nth(index).tap();
        await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor({ timeout: 15_000 });
        expect(new URL(page.url()).pathname).toBe(path);
        await page.waitForLoadState('networkidle');
        await expectItFitsAPhone(page, `the screen “${heading}”`);
        await page.goBack();
        await card.waitFor({ timeout: 15_000 });
      }
    });
  });

  it('reads the numbers again on coming back to the screen', async () => {
    const answers = { [NUMBERS]: numbers([...EARLIER, siteDay('2026-12-21', 2, 5, 0, true)]) };
    await onSupport({}, answers, async ({ page, settled }) => {
      const card = theCard(page);
      await card.getByText('Today so far: 2 visits, 5 page views.', { exact: true }).waitFor({ timeout: 15_000 });

      // Ten minutes on, the site was counted again; the operator looks at the queue and comes back.
      FIXTURES[NUMBERS] = numbers([...EARLIER, siteDay('2026-12-21', 6, 9, 0, true)]);
      const inTheMenu = (name: string) => page.locator('nav').getByRole('link', { name, exact: true });
      await inTheMenu('Access requests').click();
      await page.getByRole('heading', { level: 1, name: 'Access requests' }).waitFor({ timeout: 15_000 });
      await settled();
      await inTheMenu('Support').click();
      await card.getByText('Today so far: 6 visits, 9 page views.', { exact: true }).waitFor({ timeout: 15_000 });
    });
  });

  it('on a desktop: the same bars, and a site that is never counted says so', async () => {
    const answers = { [NUMBERS]: numbers([...EARLIER, siteDay('2026-12-21', 2, 5, 0, true)]) };
    await onSupport({}, answers, async ({ page }) => {
      const card = theCard(page);
      await card.getByText('Today so far: 2 visits, 5 page views.', { exact: true }).waitFor({ timeout: 15_000 });
      await expectTheBars(card, { '2026-11-24': 2, '2026-12-15': 8, '2026-12-20': 4, '2026-12-21': 2 }, '2026-12-21');

      // Every part under its own heading, and what is said of the
      // organisations, that there are none, right under theirs.
      expect(await page.locator('main h2').allTextContents()).toEqual([
        'The Alpha',
        'Numbers',
        'Records',
        'Hold new passes',
        'Find a person',
        'Organisations',
      ]);
      expect(await page.locator('#support-organisations + p').textContent()).toBe('No organisations to show.');
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await sideways(), 'the page scrolls sideways').toBeLessThanOrEqual(0);

      await expectButtons(page);

      // A deployment that never counts its site says so, and draws no empty chart.
      FIXTURES[NUMBERS] = numbers([]);
      await page.reload({ waitUntil: 'networkidle' });
      await card
        .getByText(
          'No visits are counted on this deployment: only live counts its website (site-visits.sh), and the OTA stack never does.',
          { exact: true },
        )
        .waitFor({ timeout: 15_000 });
      expect(await card.locator('[data-day]').count(), 'an empty chart').toBe(0);
      expect(await card.getByRole('row', { name: 'together 5 4 1', exact: true }).count(), 'the service’s own counts').toBe(1);
      expect(await sideways(), 'the page scrolls sideways').toBeLessThanOrEqual(0);
    });
  });
});

/**
 * THE ALPHA'S BUILD ON A PHONE (workplan 0145 T8 (a), its last part). Live
 * serves the bundle built with `VITE_OWNPACE_STAGE=alpha`, and that build adds
 * what every tester sees first: the Alpha note above every signed-in page
 * (0131 T1), and `AlphaGoogleLine`, the line and the guide's link above the
 * Google cards of *Start a migration* and above a grant page's Google button
 * (0140 T2 (a)). The rest of this file opens the bundle CI and the OTA stack
 * build, which has neither. So this block builds the Alpha's too, into a
 * folder of its own, serves it the same way, and opens those three places on
 * a phone, in Dutch, whose words are the longer.
 */
describe("the Alpha's build on a phone, in Dutch (0145 T8 (a))", () => {
  let alphaDist: string;
  let alphaServer: Server;
  let ALPHA: string;

  beforeAll(async () => {
    alphaDist = mkdtempSync(join(tmpdir(), 'ownpace-web-alpha-'));
    const env: NodeJS.ProcessEnv = { ...process.env, VITE_OWNPACE_STAGE: 'alpha' };
    delete env.VITE_API_URL;
    // vite alone: the type check ran with the first build, and the two builds
    // differ only in this variable.
    execFileSync('pnpm', ['--filter', '@openmig/web', 'exec', 'vite', 'build', '--outDir', alphaDist, '--emptyOutDir'], {
      cwd: REPO,
      env,
      stdio: 'pipe',
    });
    expect(existsSync(join(alphaDist, 'index.html')), "the Alpha's build produced no index.html").toBe(true);
    ({ server: alphaServer, base: ALPHA } = await startServer(alphaDist));
  }, 300_000);

  afterAll(() => {
    alphaServer?.close();
    if (alphaDist) rmSync(alphaDist, { recursive: true, force: true });
  });

  it('Migrations fits a phone with the Alpha note above it', async () => {
    const l = await open('/mappings', { locale: 'nl', phone: true, base: ALPHA });
    await l.page.waitForSelector('[data-migration]');
    await l.page.getByText('Welkom bij de Alpha!').waitFor({ timeout: 10_000 });
    expect(await l.page.getByRole('link', { name: /Handleiding voor de Alpha/ }).count(), "the note's link to the guide").toBeGreaterThan(0);
    await expectItFitsAPhone(l.page, 'Migrations with the Alpha note');
    expectClean(l, "Migrations in the Alpha's build on a phone");
    await l.page.close();
  });

  // Section 8 of the Alpha's conditions asks a tester to invite nobody else,
  // and says what to send somebody who wants to follow a migration. The form
  // on Team that invites was silent (workplan 0189 T18, finding F31). The
  // unit test holds the line to the conditions' own words. Here: where it
  // stands on a phone, and that the build after the Alpha has none.
  it("Team says above the invite form what the conditions ask, and only in the Alpha's build", async () => {
    // tenants.invite.alpha
    const SAID =
      'Nodig tijdens de Alpha niemand anders uit in uw organisatie. Wil iemand een migratie volgen, stuur die persoon dan de link van degene voor wie de migratie is. Zodra elk account verbonden is, toont die aantallen en statussen, nooit de inhoud.';
    const formOf = (page: Page) => page.locator('form').filter({ has: page.getByRole('button', { name: 'Uitnodigen', exact: true }) });
    // The page reads its own organisation, which no other page does.
    const organisation = `GET /api/tenants/${TENANT}`;
    FIXTURES[organisation] = {
      id: TENANT,
      name: 'Acme Families',
      slug: 'acme-families',
      createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    };
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/tenants', { locale: 'nl', phone: true, base: ALPHA });
      const { page } = l;
      const heading = page.getByRole('heading', { name: 'Iemand uitnodigen', exact: true }); // tenants.invite.heading
      await heading.waitFor({ timeout: 15_000 });
      const note = page.getByRole('note').filter({ hasText: 'Nodig tijdens de Alpha' });
      expect(await note.innerText()).toBe(SAID);
      // Under the heading and above the box that takes the address: read before anything is typed.
      const [h, n, b] = await Promise.all([heading.boundingBox(), note.boundingBox(), formOf(page).getByLabel('E-mailadres', { exact: true }).boundingBox()]);
      expect(n!.y, 'the sentence stands above the heading').toBeGreaterThan(h!.y);
      expect(b!.y, 'the box stands above the sentence').toBeGreaterThanOrEqual(n!.y + n!.height);
      await expectItFitsAPhone(page, "Team with the Alpha's sentence above the invite form");
      await l.settled();
      expectClean(l, "Team in the Alpha's build on a phone");
      await page.close();

      // The build CI and the OTA stack make, which is the one after the Alpha: the form as it was.
      const after = await open('/tenants', { locale: 'nl', phone: true });
      await after.page.getByRole('heading', { name: 'Iemand uitnodigen', exact: true }).waitFor({ timeout: 15_000 });
      await formOf(after.page).getByLabel('E-mailadres', { exact: true }).waitFor({ timeout: 5_000 });
      expect(await after.page.getByText('Nodig tijdens de Alpha', { exact: false }).count(), 'the sentence stands in a build that is no Alpha').toBe(0);
      await after.settled();
      expectClean(after, 'Team in the build after the Alpha, on a phone');
      await after.page.close();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
    } finally {
      delete FIXTURES[organisation];
    }
  });

  // A tester opened Billing in the free Alpha and read a price under the
  // sentence that nothing is charged (workplan 0189 T6, F29). Here with what
  // the Alpha's API answers: nothing holds, and the use so far is Small's.
  it('Billing reads as a measurement: what the page is, what this use would cost afterwards, and the invoice form folded shut', async () => {
    const small = { id: 'small', name: 'Small', paths: 20, dataGb: 500, monthlyCents: 500, annualCents: 3000 };
    const notHeld = (path: string) => ({ ...(BILLING_ANSWERS[path] as object), holds: false });
    const added: Record<string, unknown> = {
      ...BILLING_ANSWERS,
      'GET /api/billing/usage': { ...notHeld('GET /api/billing/usage'), tier: small, billed: { tier: small, beyond: [] } },
      'GET /api/billing/ceiling': notHeld('GET /api/billing/ceiling'),
      'GET /api/billing/pick': notHeld('GET /api/billing/pick'),
      'GET /api/billing/year': notHeld('GET /api/billing/year'),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/billing', { locale: 'nl', phone: true, base: ALPHA });
      const page = l.page;
      // The panel that names the tier this use comes to. Another card names tiers too.
      const panel = page.getByRole('heading', { level: 3, name: 'Waar u hiermee op uitkomt' }).locator('xpath=..');
      const tier = panel.getByText('Klein', { exact: true });
      await tier.waitFor({ timeout: 15_000 });
      await l.settled();
      const words = async () => (await page.innerText('main')).replace(/\u00a0/g, ' ');
      expect(await words()).toContain(
        'Tijdens de Alpha wordt niets in rekening gebracht. Deze pagina laat zien wat u gebruikt. Het is geen rekening.',
      );
      // The name alone, and the price in a sentence about afterwards.
      expect(await tier.locator('xpath=..').innerText()).toBe('Klein');
      expect(await words()).toContain('Na de Alpha zou dit gebruik € 5,00 per maand kosten, of € 30,00 voor een jaar.');
      // The card says not needed, and its boxes are in a fold that is shut.
      const card = page.locator('#invoice-details');
      expect(await card.innerText()).toContain('Niet nodig zolang uw pakket gratis is: er wordt niets gefactureerd.');
      const name = card.getByLabel('Naam op de factuur');
      expect(await name.isVisible(), 'the invoice form stands open under "not needed"').toBe(false);
      await card.getByText('Toch factuurgegevens invullen', { exact: true }).click();
      await name.waitFor({ state: 'visible', timeout: 5_000 });
      await expectItFitsAPhone(page, 'Billing during the Alpha, with the invoice form open');
      expect(apiMisses.slice(missesBefore), 'Billing called endpoints with no fixture').toEqual([]);
      expectClean(l, "Billing in the Alpha's build on a phone");
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  // A MONTH IN WHICH NO MIGRATION RUNS COSTS NOTHING (ADR-0014: the data floor
  // is *"ended when the last path ends"*; workplan 0189 T21, F30). After the
  // Alpha, on a phone, in Dutch: an organisation that copied 200 GB, said yes
  // to Small and finished. The page says the month costs nothing, and what
  // the next migration brings back, before it happens.
  it('Billing says that a month in which nothing ran costs nothing, and what the next migration brings back (0189 T21)', async () => {
    const free = { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyCents: 0, annualCents: 0 };
    const small = { id: 'small', name: 'Small', paths: 24, dataGb: 500, monthlyCents: 500, annualCents: 3000 };
    const quiet = {
      ...(BILLING_ANSWERS['GET /api/billing/usage'] as object),
      tier: free,
      decidedBy: 'both',
      evidence: { peakPaths: 0, peakAt: null, gbMoved: 200 },
      billed: { tier: free, beyond: [] },
      aPathBringsBack: { ...small, by: 'data' },
      ceilingGb: 500,
      holds: true,
    };
    const added: Record<string, unknown> = { ...BILLING_ANSWERS, 'GET /api/billing/usage': quiet };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/billing', { locale: 'nl', phone: true });
      const page = l.page;
      const panel = page.getByRole('heading', { level: 3, name: 'Wat deze maand kost' }).locator('xpath=..'); // billing.monthBills
      await panel.getByText('Gratis', { exact: true }).waitFor({ timeout: 15_000 });
      await l.settled();
      const said = (await panel.innerText()).replace(/\u00a0/g, ' ');
      expect(said).toContain('Deze maand liep er geen migratie, dus deze maand kost niets.'); // billing.tierQuiet
      // billing.tierQuiet.back
      expect(said).toContain(
        'De 200 GB die eerder is gekopieerd, telt weer mee zodra een migratie start. De maand kost dan Klein, € 5,00 per maand.',
      );
      // And nothing about how paying stops: this month bills nothing.
      expect(said).not.toContain('Het betalen stopt');
      await expectItFitsAPhone(page, 'Billing in a month in which nothing ran');

      // A month that bills a paid plan says how paying stops.
      FIXTURES['GET /api/billing/usage'] = {
        ...quiet,
        tier: small,
        decidedBy: 'data',
        evidence: { peakPaths: 1, peakAt: '2026-12-12', gbMoved: 200 },
        billed: { tier: small, beyond: [] },
        aPathBringsBack: null,
      };
      const paid = await open('/billing', { locale: 'nl', phone: true });
      const paidPanel = paid.page.getByRole('heading', { level: 3, name: 'Wat deze maand kost' }).locator('xpath=..');
      await paidPanel.getByText('Klein', { exact: true }).waitFor({ timeout: 15_000 });
      await paid.settled();
      // billing.howPayingStops
      expect((await paidPanel.innerText()).replace(/\u00a0/g, ' ')).toContain(
        'Het betalen stopt als uw migraties zijn afgerond. Een maand waarin er geen loopt, kost niets. Een gepauzeerde migratie telt nog mee.',
      );
      await expectItFitsAPhone(paid.page, 'Billing in a month that bills a paid plan');
      expect(apiMisses.slice(missesBefore), 'Billing called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Billing in a month in which nothing ran, on a phone');
      expectClean(paid, 'Billing in a month that bills a paid plan, on a phone');
      await page.close();
      await paid.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  // A PLAN SOMEBODY CHOSE RESTS TOO, UNLESS IT IS FOR A YEAR (the owner,
  // 2026-12-29: *"a chosen plan, when for a year. continues during that
  // period."*). After the Alpha, on a phone, in Dutch: an organisation that
  // picked Middel and has nothing running. The month costs nothing, and the
  // page says that the plan comes back. The same organisation with a year
  // paid ahead for it: the month bills Middel, and the page says until when,
  // and says it above the order button of the year as well.
  it('Billing lets a chosen plan rest in a month in which nothing ran, and says when a year keeps it (0189 T21)', async () => {
    const free = { id: 'free', name: 'Free', paths: 12, dataGb: 150, monthlyCents: 0, annualCents: 0 };
    const medium = { id: 'medium', name: 'Medium', paths: 60, dataGb: 1536, monthlyCents: 1200, annualCents: 7200 };
    const asPicked = (id: string, name: string, paths: number, dataGb: number, monthlyEur: number) => ({
      id, name, paths, dataGb, monthlyEur, annualEur: monthlyEur * 6,
    });
    const picks = {
      free: asPicked('free', 'Free', 12, 150, 0),
      small: asPicked('small', 'Small', 24, 500, 5),
      medium: asPicked('medium', 'Medium', 60, 1536, 12),
      large: asPicked('large', 'Large', 120, 6144, 40),
    };
    const usage = {
      ...(BILLING_ANSWERS['GET /api/billing/usage'] as object),
      tier: free,
      decidedBy: 'both',
      evidence: { peakPaths: 0, peakAt: null, gbMoved: 0 },
      billed: { tier: free, beyond: [], picked: false },
      aPathBringsBack: { ...medium, by: 'picked' },
      pickForAYear: null,
      ceilingGb: 1536,
      holds: true,
    };
    const pick = {
      holds: true,
      billed: picks.free,
      picked: { now: picks.medium, next: picks.medium, nextFrom: '2027-01-01T00:00:00.000Z', forAYear: null },
      raise: [picks.large],
      lower: [picks.free, picks.small],
    };
    const year = {
      ...(BILLING_ANSWERS['GET /api/billing/year'] as object),
      holds: true,
      billed: { id: 'free', name: 'Free' },
      tiers: [
        { id: 'medium', name: 'Medium', monthlyCents: 1200, yearCents: 7200, priceFrom: 'list', picks: false, keeps: { id: 'medium', name: 'Medium' } },
      ],
    };
    const added: Record<string, unknown> = {
      ...BILLING_ANSWERS,
      'GET /api/billing/usage': usage,
      'GET /api/billing/pick': pick,
      'GET /api/billing/year': year,
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/billing', { locale: 'nl', phone: true });
      const page = l.page;
      const plain = async (of: { innerText: () => Promise<string> }) => (await of.innerText()).replace(/\u00a0/g, ' ');
      const panel = page.getByRole('heading', { level: 3, name: 'Wat deze maand kost' }).locator('xpath=..'); // billing.monthBills
      await panel.getByText('Gratis', { exact: true }).waitFor({ timeout: 15_000 });
      await l.settled();
      const said = await plain(panel);
      expect(said).toContain('Deze maand liep er geen migratie, dus deze maand kost niets.'); // billing.tierQuiet
      // billing.tierQuiet.backPicked
      expect(said).toContain(
        'Het pakket dat u hebt gekozen, telt zodra een migratie start. De maand kost dan Middel, € 12,00 per maand.',
      );
      // The picker says the same rule, and offers from the plan chosen, not from Gratis.
      const card = page.getByRole('heading', { level: 2, name: 'Kies een pakket', exact: true }).locator('xpath=..');
      expect(await plain(card)).toContain(
        'U hebt Middel gekozen. Als basis betaalt u Middel in elke maand waarin een migratie loopt, tot u het verlaagt.', // billing.pick.standing
      );
      expect(await card.getByRole('button', { name: 'Kies Klein', exact: true }).count(), 'a raise below the plan chosen').toBe(0);
      // A year of the plan chosen: what it keeps is said above the order button.
      await page.getByRole('button', { name: 'Een jaar Middel', exact: true }).click(); // billing.year.button
      const question = page.getByRole('alertdialog');
      await question.waitFor({ timeout: 10_000 });
      // billing.year.confirm.standing
      expect(await plain(question)).toContain(
        'U hebt Middel gekozen. Dat telt in elke maand van het jaar, ook als er geen migratie loopt.',
      );
      await expectItFitsAPhone(page, 'Billing with a chosen plan that rests, asked to order a year');

      // The year is paid: the month bills Middel with nothing running, through September.
      FIXTURES['GET /api/billing/usage'] = {
        ...usage,
        billed: { tier: medium, beyond: [], picked: true },
        aPathBringsBack: null,
        pickForAYear: { id: 'medium', name: 'Medium', to: '2027-09' },
      };
      FIXTURES['GET /api/billing/pick'] = {
        ...pick,
        billed: picks.medium,
        picked: { ...pick.picked, forAYear: { id: 'medium', name: 'Medium', to: '2027-09' } },
      };
      const kept = await open('/billing', { locale: 'nl', phone: true });
      const keptPanel = kept.page.getByRole('heading', { level: 3, name: 'Wat deze maand kost' }).locator('xpath=..');
      await keptPanel.getByText('Middel', { exact: true }).waitFor({ timeout: 15_000 });
      await kept.settled();
      const keptSaid = await plain(keptPanel);
      // billing.pickForAYear
      expect(keptSaid).toContain(
        'Uw jaar loopt tot en met september 2027. Tot die tijd betaalt u als basis Middel, ook in een maand waarin geen migratie loopt.',
      );
      expect(keptSaid).not.toContain('kost niets');
      expect(keptSaid).not.toContain('Het betalen stopt');
      await expectItFitsAPhone(kept.page, 'Billing with a chosen plan a year keeps');
      expect(apiMisses.slice(missesBefore), 'Billing called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Billing with a chosen plan that rests, on a phone');
      expectClean(kept, 'Billing with a chosen plan a year keeps, on a phone');
      await page.close();
      await kept.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  // BILLING WHILE THE FOURTEEN DAYS RUN (workplan 0189, small finding q). After
  // the Alpha, on a phone, in Dutch: an organisation on Klein, five days into
  // its fourteen. The card to withdraw stood under the invoice form, about
  // four and a half phone screens down. It stands right under the usage. And
  // an order says that the price includes VAT, above its button.
  it('Billing puts the withdrawal right under the usage, and an order says the price includes VAT (0189, small finding q)', async () => {
    const small = { id: 'small', name: 'Small', paths: 24, dataGb: 500, monthlyCents: 500, annualCents: 3000 };
    const added: Record<string, unknown> = {
      ...BILLING_ANSWERS,
      'GET /api/billing/usage': {
        ...(BILLING_ANSWERS['GET /api/billing/usage'] as object),
        tier: small,
        decidedBy: 'data',
        evidence: { peakPaths: 3, peakAt: '2026-12-12', gbMoved: 200 },
        billed: { tier: small, beyond: [] },
        ceilingGb: 500,
      },
      'GET /api/billing/pick': {
        holds: true,
        billed: { id: 'small', name: 'Small', paths: 24, dataGb: 500, monthlyEur: 5, annualEur: 30 },
        picked: { now: null, next: null, nextFrom: '2027-01-01T00:00:00.000Z' },
        raise: [{ id: 'medium', name: 'Medium', paths: 60, dataGb: 1536, monthlyEur: 12, annualEur: 72 }],
        lower: [],
      },
      'GET /api/billing/withdrawal': {
        open: true,
        since: '2026-12-16T09:30:00.000Z',
        until: '2026-12-31T00:00:00.000Z',
        tier: { id: 'small', name: 'Small' },
        name: 'Sam de Vries',
        confirmTo: 'sam@example.invalid',
        yesAsksToBegin: true,
      },
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/billing', { locale: 'nl', phone: true });
      const page = l.page;
      const heading = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });
      await heading('Uw overeenkomst herroepen').waitFor({ timeout: 15_000 }); // billing.withdrawal.title
      await heading('Kies een pakket').waitFor({ timeout: 15_000 }); // billing.pick.title
      await l.settled();
      // Down the page: the usage, the card to withdraw, then what can be ordered, then the invoice form.
      const top = async (name: string) => (await heading(name).boundingBox())!.y;
      const order = ['Huidig verbruik', 'Uw overeenkomst herroepen', 'Kies een pakket', 'Factuurgegevens'];
      const tops = [];
      for (const name of order) tops.push(await top(name));
      expect(tops, `down the page: ${order.join(', ')}`).toEqual([...tops].sort((a, b) => a - b));
      await page.getByRole('button', { name: 'Hier de overeenkomst herroepen', exact: true }).waitFor(); // billing.withdrawal.button
      await expectItFitsAPhone(page, 'Billing while the fourteen days run');

      // An order: the money, that it includes VAT, the request to begin, and then the button.
      await page.getByRole('button', { name: 'Kies Middel', exact: true }).click(); // billing.pick.button
      const question = page.getByRole('alertdialog');
      await question.waitFor({ timeout: 10_000 });
      const said = (await question.innerText()).replace(/\u00a0/g, ' ');
      // billing.pick.confirm
      expect(said).toContain(
        'Vanaf vandaag betaalt u als basis Middel, € 12,00 per maand, in elke maand waarin een migratie loopt. Dat blijft zo tot u het verlaagt.',
      );
      expect(said).toContain('De prijs is inclusief btw.'); // billing.order.vat
      const vat = (await question.getByText('De prijs is inclusief btw.', { exact: true }).boundingBox())!;
      const button = (await question.getByRole('button', { name: 'Bestelling met betalingsverplichting', exact: true }).boundingBox())!;
      expect(vat.y + vat.height, 'the sentence stands under the order button').toBeLessThanOrEqual(button.y);
      await expectItFitsAPhone(page, 'Billing, asked to order a plan');
      expect(apiMisses.slice(missesBefore), 'Billing called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Billing while the fourteen days run, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it("Start a migration's accounts fit a phone with the Alpha's Google line above the Google card", async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true, base: ALPHA });
      const next = () => l.page.getByRole('button', { name: 'Volgende', exact: true }).click();
      await l.page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next();
      // A Google account to leave, so the screen that connects it asks for a
      // Google sign-in: the line stands above that card.
      await l.page.getByRole('checkbox', { name: 'Google' }).check();
      await next();
      await l.page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next();
      await l.page.getByText('Verbindt u Google tijdens de Alpha? Lees eerst:').waitFor({ timeout: 10_000 });
      expect(await l.page.getByRole('link', { name: /Als u Google verbindt/ }).count(), "the line's link to the guide").toBe(1);
      await expectItFitsAPhone(l.page, "Start a migration's accounts with the Alpha's Google line");
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, "Start a migration in the Alpha's build on a phone");
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  // On a person's link the steps say it on the page, and the line to the
  // guide goes (workplan 0176 D9, D12 (a)); a migration's own link keeps it.
  it("a person's link tells Google's warning in a step of its own, in our own words, with no line to the guide", async () => {
    const l = await open(`/grant/${PERSON_GRANT_LINK}`, { signedIn: false, locale: 'nl', phone: true, base: ALPHA });
    for (const name of ['Ja, dat klopt', 'anna@example.com verbinden']) {
      await l.page.getByRole('button', { name, exact: true }).click();
    }
    await l.page.getByRole('heading', { level: 1, name: 'Leg dit klaar' }).waitFor({ timeout: 15_000 });
    expect(await l.page.innerText('body')).toContain(
      'Doe dit het liefst samen met owner-a@demo.openmigrate.test: aan de telefoon, of aan tafel.',
    );
    await l.page.getByRole('button', { name: 'Verder', exact: true }).click();
    await l.page.getByRole('heading', { level: 1, name: 'Dit ziet u straks bij Google' }).waitFor({ timeout: 10_000 });
    const text = await l.page.innerText('body');
    expect(text).toContain('Google heeft Ownpace nog niet gecontroleerd. Daarom waarschuwt Google, en dat is terecht.');
    expect(text).toContain('Ga daar verder naar Ownpace.');
    expect(text).toContain('Laat Google de verbinding niet toe?');
    expect(text).not.toMatch(/[«»“”]/);
    expect(await l.page.getByRole('link', { name: /Als u Google verbindt/ }).count(), 'a line to the guide').toBe(0);
    expect(await smallThings(l.page), "small or pale on the Alpha's Google step").toEqual([]);
    await expectItFitsAPhone(l.page, "a person's link's Google step in the Alpha's build");
    expectClean(l, "a person's link in the Alpha's build on a phone");
    await l.page.close();
  });

  it("a migration's grant link fits a phone with the Alpha's Google line above its button", async () => {
    const l = await open(`/grant/${GRANT_LINK}`, { signedIn: false, locale: 'nl', phone: true, base: ALPHA });
    await l.page.getByText('Verbindt u Google tijdens de Alpha? Lees eerst:').first().waitFor({ timeout: 15_000 });
    await expectItFitsAPhone(l.page, "a grant link with the Alpha's Google line");
    expectClean(l, "a grant link in the Alpha's build on a phone");
    await l.page.close();
  });
});

/**
 * AXE READS THE SCREENS PEOPLE MEET FIRST (workplan 0145 T8 (b)). axe-core is
 * an accessibility checker. It reads a page as the browser laid it out: the
 * names, roles and contrast that are there, not the ones the source means.
 * Each screen below is read in Dutch, at a desktop's 1280 pixels and at
 * PHONE's 390, with every fold open, by axe's rules for WCAG 2.0, 2.1 and 2.2,
 * levels A and AA. A violation axe calls serious or critical fails the case.
 *
 * WHAT A PASS SAYS: axe found nothing serious on these screens. Its lesser
 * findings, and what it could not decide, are not held here, and no checker
 * decides every criterion. A walk with a screen reader is still T10's.
 *
 * HOW IT GETS INTO THE PAGE. The plan names `page.addScriptTag`. That adds an
 * inline script, which the policy this file serves the app under refuses
 * (`script-src 'self'`) and reports, a violation of this test's own making. So
 * the source is evaluated in the page, over the browser's debugging protocol,
 * which a page's policy does not govern. The app is read under the policy it
 * ships with, and no element is added to the page.
 */
describe('axe finds nothing serious, in Dutch, on a desktop and on a phone (0145 T8 (b))', () => {
  const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

  /** One address, and the screens it is walked through. */
  interface Visit<What extends string = string> {
    /** The case's name; the screen's own when there is one screen. */
    readonly title?: string;
    readonly path: string;
    readonly signedOut?: true;
    readonly fixtures?: () => Record<string, unknown>;
    readonly screens: ReadonlyArray<{
      readonly what: What;
      /** Resolves once this is the screen shown. */
      readonly there: (page: Page) => Promise<unknown>;
      /** Leads on to the next screen. */
      readonly on?: (page: Page) => Promise<unknown>;
      /** A desktop has no such screen. */
      readonly phoneOnly?: true;
    }>;
  }
  const press = (name: string) => (page: Page) => page.getByRole('button', { name, exact: true }).click();
  const heading = (level: 1 | 2 | 3, name: string) => (page: Page) => page.getByRole('heading', { level, name }).waitFor();
  /** A step of a person's link, by its place in the walk above. */
  const step = (n: 0 | 1 | 2 | 3) => {
    const { h1, next } = PERSON_LINK_WALK[n]!;
    return { there: heading(1, h1.nl), ...(next ? { on: press(next.nl) } : {}) };
  };

  const VISITS = [
    { path: '/login', signedOut: true, screens: [{ what: 'the sign-in page', there: (p) => p.waitForSelector('#token') }] },
    {
      path: '/request-access?locale=nl',
      signedOut: true,
      screens: [{ what: 'the request-access page', there: (p) => p.locator('form').first().waitFor() }],
    },
    // One guide, as 0148 T6 asked: Microsoft's, whose command lines are wider than any page.
    { path: '/docs/microsoft', signedOut: true, screens: [{ what: 'the Microsoft guide', there: (p) => p.locator('pre').first().waitFor() }] },
    {
      title: 'a migration that can start over',
      path: `/mappings/${MAPPING}`,
      fixtures: () => ({ [`GET /api/migrations/${MAPPING}/start-over`]: { offered: { ok: true, kinds: ['email', 'file'] } } }),
      screens: [
        { what: 'a migration that can start over', there: (p) => p.getByRole('button', { name: 'Begin opnieuw', exact: true }).waitFor(), on: press('Begin opnieuw') },
        { what: 'what goes when it starts over', there: (p) => p.getByRole('group', { name: 'Wat moet er weg uit het nieuwe account?' }).waitFor() },
      ],
    },
    {
      title: 'the count of a migration that starts over',
      path: `/mappings/${MAPPING}`,
      fixtures: () => ({
        [`GET /api/migrations/${MAPPING}/start-over`]: {
          offered: { ok: true, kinds: ['email', 'file'] },
          startOver: {
            state: 'counted',
            orderedAt: '2027-01-02T10:00:00.000Z',
            kinds: ['email', 'file'],
            counted: {
              at: '2027-01-02T10:05:00.000Z',
              goes: 12,
              kinds: [
                { domain: 'email', goes: 12, alreadyGone: 1, stays: [{ why: 'only_copy', count: 2, names: ['Offerte dak', 'Verslag'] }] },
                { domain: 'file', goes: 0, alreadyGone: 0, stays: [] },
              ],
            },
          },
        },
      }),
      screens: [
        { what: 'the count of what goes', there: (p) => p.getByRole('button', { name: 'Verwijder 12 items', exact: true }).waitFor(), on: press('Verwijder 12 items') },
        { what: 'the question before it goes', there: (p) => p.getByRole('alertdialog').waitFor() },
      ],
    },
    {
      title: 'Migrations, and on a phone its menu',
      path: '/mappings',
      screens: [
        { what: 'Migrations', there: (p) => p.waitForSelector('[data-migration]') },
        {
          what: 'Migrations with its menu open',
          phoneOnly: true,
          there: async (p) => {
            await press('Menu')(p);
            await p.getByRole('button', { name: 'Sluiten', exact: true }).waitFor();
          },
        },
      ],
    },
    {
      title: 'every screen of Start a migration',
      path: `/start?person=${PERSON}`,
      // Anna leaves an address nobody can take along, so the walk has its seventh screen, *Your new address* (0168).
      fixtures: () => {
        const { added } = startFlowFixtures();
        const [from, to] = (added['GET /api/connections'] as { connections: { knownValues: { username: string } }[] }).connections;
        from!.knownValues.username = 'anna@gmail.com';
        to!.knownValues.username = 'anna@example.org';
        return added;
      },
      screens: [
        { what: 'Start a migration, who', there: (p) => p.getByRole('radio', { name: 'Anna', exact: true }).waitFor(), on: press('Volgende') },
        {
          what: 'Start a migration, from where',
          there: (p) => p.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).waitFor(),
          on: async (p) => {
            await p.getByRole('checkbox', { name: 'Een andere mailaanbieder' }).check();
            await press('Volgende')(p);
          },
        },
        { what: 'Start a migration, what moves', there: heading(2, 'Wat wilt u migreren?'), on: press('Volgende') },
        { what: 'Start a migration, the account', there: (p) => p.getByText('anna@gmail.com').first().waitFor(), on: press('Volgende') },
        { what: 'Start a migration, where it goes', there: heading(2, 'Waar gaat het naartoe?'), on: press('Klaarzetten') },
        {
          // Read with an answer, and with the two boxes for somebody moving along.
          what: 'Start a migration, your new address',
          there: async (p) => {
            await p.getByRole('radio', { name: 'Ja', exact: true }).check();
            await press('Adreswijziging toevoegen')(p);
          },
          on: async (p) => {
            await press('Weghalen')(p);
            await press('Volgende')(p);
          },
        },
        {
          what: 'Start a migration, check, then start',
          there: (p) => p.getByRole('button', { name: 'Starten', exact: true }).waitFor(),
        },
      ],
    },
    {
      path: `/mappings/${startFlowFixtures().NEW}/confirm`,
      fixtures: () => reviewSharedCalendars().added,
      screens: [
        {
          what: 'Review and start, with calendars somebody else shares',
          there: (p) => p.getByRole('region', { name: "Agenda's die met dit account gedeeld zijn", exact: true }).waitFor(),
        },
      ],
    },
    {
      path: `/grant/${GRANT_LINK}`,
      signedOut: true,
      screens: [{ what: "a migration's grant link", there: (p) => p.getByText('Verbind uw account').first().waitFor() }],
    },
    {
      title: "every step of a person's grant link",
      path: `/grant/${PERSON_GRANT_LINK}`,
      signedOut: true,
      screens: [
        { what: "a person's grant link, step 1", ...step(0) },
        { what: "a person's grant link, step 2", ...step(1) },
        { what: "a person's grant link, step 3", ...step(2) },
        { what: "a person's grant link, step 4", ...step(3) },
      ],
    },
    { path: `/view/${VIEW_LINK}`, signedOut: true, screens: [{ what: "a migration's progress link", there: heading(1, 'Uw migratie') }] },
    {
      path: '/mappings',
      screens: [
        {
          what: 'a page left open while somebody else signed in',
          there: async (p) => {
            await p.waitForSelector('[data-migration]');
            // What the other tab's sign-in leaves, what the browser tells this one, and whom the server then names;
            // all of it for real in 0099's case below.
            await p.route('**/api/me', (route) =>
              route.fulfill({ json: { userId: 'somebody-else', email: 'somebody.else@demo.openmigrate.test', tenants: [] } }),
            );
            await p.evaluate(() => {
              const kept = JSON.parse(localStorage.getItem('auth-storage') ?? '') as { state: { signIn: string } };
              kept.state.signIn = 'the-other-tabs';
              localStorage.setItem('auth-storage', JSON.stringify(kept));
              window.dispatchEvent(new StorageEvent('storage', { key: 'auth-storage' }));
            });
            await heading(1, 'Iemand anders heeft zich aangemeld')(p);
          },
        },
      ],
    },
    {
      path: `/view/${PERSON_VIEW_LINK}`,
      signedOut: true,
      screens: [{ what: "a person's progress link", there: heading(1, 'Hoe ver is het kopiëren?') }],
    },
    {
      // Who still writes to a mailbox (workplan 0188 §6): the menu's page, and one mailbox's list with a sender opened.
      title: 'Subscriptions/services, and one mailbox’s list',
      path: '/who-writes',
      fixtures: () => ({
        'GET /api/correspondents': { enabled: true, mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: true, cannotStart: null }] },
        [`GET ${WHO_WRITES.at}`]: WHO_WRITES.view(true),
        [`GET ${WHO_WRITES.at}/senders/${WHO_WRITES.SHOP.id}`]: {
          sender: WHO_WRITES.SHOP,
          ways: [{ kind: 'link', url: 'https://winkel.example/afmelden/4', host: 'winkel.example' }],
          withheld: null,
          address: { changes: true, newAddress: 'jan@nieuw.example' },
        },
      }),
      screens: [
        {
          what: 'Subscriptions/services, the mailboxes',
          there: heading(1, 'Abonnementen/diensten'),
          on: (p) => p.getByRole('link', { name: 'Wie schrijft er nog naar jan@oud.example?' }).click(),
        },
        {
          what: 'Subscriptions/services, a mailbox’s list with a sender opened',
          there: async (p) => {
            await heading(3, 'Nieuwsbrieven en marketing')(p);
            await p.getByRole('button', { name: /^De Winkel \(winkel\.example\) / }).click();
            await p.getByRole('link', { name: 'Open de afmeldpagina op winkel.example' }).waitFor();
          },
        },
      ],
    },
    {
      // The yes, with its notice as five labelled lines and the policy beside it (the review of 2026-12-26).
      path: `/mappings/${MAPPING}/who-writes`,
      fixtures: () => ({
        'GET /api/correspondents': { enabled: true, mailboxes: [{ mappingId: MAPPING, mailbox: 'jan@oud.example', consented: false, cannotStart: null }] },
        [`GET ${WHO_WRITES.at}`]: WHO_WRITES.view(false),
      }),
      screens: [
        {
          what: 'Subscriptions/services, the yes with its notice',
          there: (p) => p.getByRole('button', { name: 'Ja, maak de lijst', exact: true }).waitFor(),
        },
      ],
    },
  ] as const satisfies readonly Visit[];
  /** The name of a screen read here, so an entry below cannot name another. */
  type Read = (typeof VISITS)[number]['screens'][number]['what'];
  const visits: readonly Visit<Read>[] = VISITS;

  interface Known {
    readonly page: Read;
    readonly rule: string;
    readonly task: string;
  }
  /**
   * WHAT AXE FINDS THAT A TASK ALREADY HAS: the screen, axe's name for the
   * rule and the workplan's task (`0145 T7`). It passes until the task is
   * done, and then its entry fails, so an entry cannot outlive its violation.
   * Empty since axe first read these screens, on 2026-12-23.
   */
  const KNOWN: readonly Known[] = [];

  interface Found {
    readonly page: Read;
    readonly rule: string;
    readonly says: string;
  }
  /** What the list does not name, of what axe found. */
  const unlisted = (known: readonly Known[], found: readonly Found[]): string[] =>
    found.filter((f) => !known.some((k) => k.page === f.page && k.rule === f.rule)).map((f) => f.says);
  /** What the list names on the screens a case read, and axe found at neither width. */
  const outlived = (known: readonly Known[], read: readonly Read[], found: readonly Found[]): string[] =>
    known
      .filter((k) => read.includes(k.page) && !found.some((f) => f.page === k.page && f.rule === k.rule))
      .map((k) => `KNOWN lists ${k.rule} on ${k.page} for ${k.task}, and axe no longer finds it: take the entry out`);

  /** What axe calls serious or critical on the screen as it stands, one line for each element. */
  async function axeFinds(page: Page, what: Read): Promise<Found[]> {
    await openEveryFold(page);
    // axe reads a colour or a drawer where it is on its way, so what moves is let finish first.
    await expect
      .poll(() => page.evaluate(() => document.getAnimations().length), { timeout: 10_000, message: `${what} keeps moving` })
      .toBe(0);
    const { width, looked, unfinished, violations } = await page.evaluate(async (values) => {
      const { axe } = window as unknown as { axe: typeof Axe };
      // From the top: axe cannot tell what is behind a line that lies under the bar that stays there.
      window.scrollTo({ top: 0, behavior: 'instant' });
      const r = await axe.run(document, { runOnly: { type: 'tag', values } });
      return {
        width: window.innerWidth,
        looked: [...r.passes, ...r.violations, ...r.incomplete].map((rule) => rule.id),
        unfinished: r.incomplete.filter((rule) => rule.error).map((rule) => `${rule.id}: ${rule.error?.message}`),
        violations: r.violations.flatMap(({ id, help, helpUrl, impact, nodes }) =>
          nodes.map((n) => ({
            rule: id,
            impact: n.impact ?? impact,
            element: `${n.target.join(' ')} ${n.html}`,
            help: `${help}. ${n.failureSummary ?? ''} ${helpUrl}`.replace(/\s+/g, ' '),
          })),
        ),
      };
    }, WCAG);
    // It read this page: its text, and its targets, whose rule axe leaves off unless WCAG 2.2 AA is asked for.
    expect(looked, `axe did not read ${what}`).toEqual(expect.arrayContaining(['color-contrast', 'target-size']));
    expect(unfinished, `axe could not finish on ${what}`).toEqual([]);
    return violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({ page: what, rule: v.rule, says: `${v.rule} (${v.impact}) on ${what} at ${width}px: ${v.element} | ${v.help}` }));
  }

  it.each(visits.map((visit) => [visit.title ?? visit.screens[0]!.what, visit] as const))('%s', async (title, visit) => {
    const added = visit.fixtures?.() ?? {};
    // An answer every other case reads, which a visit replaces, is put back after it.
    const replaced = Object.fromEntries(Object.keys(added).filter((key) => key in FIXTURES).map((key) => [key, FIXTURES[key]]));
    Object.assign(FIXTURES, added);
    const read: Read[] = [];
    const found: Found[] = [];
    try {
      for (const phone of [false, true]) {
        const l = await open(visit.path, { signedIn: !visit.signedOut, locale: 'nl', phone });
        await l.page.evaluate(AXE);
        for (const screen of visit.screens) {
          if (screen.phoneOnly && !phone) continue;
          await screen.there(l.page);
          const here = await axeFinds(l.page, screen.what);
          read.push(screen.what);
          found.push(...here);
          // Softly, so one run says what is wrong on every screen, and what is
          // wrong here is said also when it stops the walk to the next.
          expect.soft(unlisted(KNOWN, here), `axe on ${screen.what}`).toEqual([]);
          if (screen.on) {
            await screen.on(l.page);
            // What the next screen asks for has come, as goto waited for the first one's.
            await l.settled();
          }
        }
        expectClean(l, `${title}, read by axe`);
        await l.page.close();
      }
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      Object.assign(FIXTURES, replaced);
    }
    expect(outlived(KNOWN, read, found), 'an entry with no violation left').toEqual([]);
  });

  it('lets a listed violation through, and refuses an entry whose violation is gone', () => {
    const found: Found = { page: 'Migrations', rule: 'target-size', says: 'target-size (serious) on Migrations at 390px' };
    const entry: Known = { page: 'Migrations', rule: 'target-size', task: '0145 T7' };
    expect(unlisted([], [found])).toEqual([found.says]);
    expect(unlisted([entry], [found])).toEqual([]);
    // Listed for another rule, or for another screen, is not listed.
    expect(unlisted([{ ...entry, rule: 'label' }, { ...entry, page: 'the sign-in page' }], [found])).toEqual([found.says]);
    expect(outlived([entry], ['Migrations'], [found])).toEqual([]);
    expect(outlived([entry], ['Migrations'], [])).toEqual([
      'KNOWN lists target-size on Migrations for 0145 T7, and axe no longer finds it: take the entry out',
    ]);
    // A case answers only for the screens it read.
    expect(outlived([entry], ['the sign-in page'], [])).toEqual([]);
  });
});

/**
 * AS AN ANDROID PHONE AND AS AN IPHONE (workplan 0145 T8 (c)). The sign-in
 * page and a person's grant link, signed out and in Dutch, each opened once as
 * each phone: it renders with its stylesheet, fits the phone's width and logs
 * no error.
 *
 * WHAT EACH ONE IS, AND WHAT IT IS NOT:
 *
 * - the Pixel is this suite's Chromium with a Pixel's screen, touch and user
 *   agent. It is not an Android phone, which has fonts, a text size setting
 *   and a keyboard of its own;
 * - the iPhone is WebKit, as Playwright builds it for Linux, with an iPhone's
 *   screen, touch and user agent. WebKit is the engine Safari is built on, so
 *   a bundle it cannot parse fails here, and so does a page it lays out too
 *   wide. It is not Safari on an iPhone. What an older iPhone cannot parse,
 *   iOS's rules for a popup and the browser inside another app are not caught
 *   here, and stay a walk on a real phone (T0, T10).
 *
 * WHERE THE IPHONE RUNS: wherever WebKit is installed. On GitHub's runner CI
 * installs it and sets UI_WEBKIT=required, so a WebKit that is missing there
 * fails: on every pull request, and on a push while pushes run there. Anywhere
 * else the case is skipped, and the output says so. The self-hosted runner has
 * none, because nothing new is installed on it (0145 D3).
 */
describe('opened as an Android phone and as an iPhone, in Dutch (0145 T8 (c))', () => {
  const PAGES = [
    { what: 'the sign-in page', path: '/login', h1: 'Aanmelden bij Ownpace' }, // login.title
    { what: "a person's grant link", path: `/grant/${PERSON_GRANT_LINK}`, h1: PERSON_LINK_WALK[0]!.h1.nl },
  ] as const;

  /** The page, opened as this device in this browser. */
  async function expectItOpens({ what, path, h1 }: (typeof PAGES)[number], name: 'Pixel 10' | 'iPhone SE (3rd gen)', on: Browser): Promise<void> {
    const device = devices[name]!;
    const l = await open(path, { signedIn: false, locale: 'nl', device, on });
    await l.page.getByRole('heading', { level: 1, name: h1 }).waitFor({ timeout: 15_000 });
    // Without its stylesheet a page fits any phone. The app's takes away the margin every browser gives `body`.
    expect(await l.page.evaluate(() => getComputedStyle(document.body).marginTop), `${what} has no stylesheet on the ${name}`).toBe('0px');
    await expectItFitsAPhone(l.page, `${what} on the ${name}`, device.viewport.width);
    expectClean(l, `${what} on the ${name}`);
    await l.page.close();
  }

  // Both are narrower than PHONE's 390 pixels: the Pixel is 360 wide, the iPhone 375.
  it.each(PAGES)('a Pixel 10 opens $what', async (p) => {
    await expectItOpens(p, 'Pixel 10', browser);
  });

  const required = process.env.UI_WEBKIT === 'required';
  const installed = existsSync(webkit.executablePath());
  if (!required && !installed) {
    console.warn(
      '[ui] NOT RUN: the two pages opened as an iPhone. WebKit is not installed here, which fails only ' +
        "with UI_WEBKIT=required, as CI sets it on GitHub's runner.",
    );
  }
  it.skipIf(!required && !installed).each(PAGES)('an iPhone SE, in WebKit, opens $what', async (p) => {
    const iphone = await webkit.launch();
    try {
      await expectItOpens(p, 'iPhone SE (3rd gen)', iphone);
    } finally {
      await iphone.close();
    }
  });

  /**
   * A TIME IN THE DATABASE'S OWN FORM (0143 T2d). The line a hold draws at the
   * top of every page says since when, and until alpha.43 the API sent that as
   * PostgreSQL writes it. ECMAScript leaves it to each browser whether it reads
   * that form, and one that did not lost the whole page while a deploy's hold
   * was on. The API sends ISO 8601 now, and the page stands either way.
   */
  const AS_THE_DATABASE_WRITES_IT = '2026-12-24 03:28:00.123456+00';

  async function expectTheHoldIsDrawn(name: 'Pixel 10' | 'iPhone SE (3rd gen)', on: Browser): Promise<boolean> {
    const PAUSE = 'GET /api/platform-pause';
    const lifted = FIXTURES[PAUSE];
    FIXTURES[PAUSE] = { held: true, since: AS_THE_DATABASE_WRITES_IT };
    try {
      const l = await open('/mappings', { locale: 'nl', device: devices[name]!, on });
      const line = l.page.getByRole('note').filter({ hasText: 'Het kopiëren is gepauzeerd' }); // pause.hold.heading
      await line.waitFor({ timeout: 15_000 });
      const reads = await l.page.evaluate((time) => !Number.isNaN(Date.parse(time)), AS_THE_DATABASE_WRITES_IT);
      // Read, it is a day in the reader's words; not read, it is what was sent.
      expect(await line.textContent()).toContain(reads ? '24 dec 2026' : AS_THE_DATABASE_WRITES_IT);
      expectClean(l, `a hold on the ${name}`);
      await l.page.close();
      return reads;
    } finally {
      FIXTURES[PAUSE] = lifted;
    }
  }

  it('a Pixel 10 draws a hold whose time is in the form of the database', async () => {
    await expectTheHoldIsDrawn('Pixel 10', browser);
  });

  it.skipIf(!required && !installed)('an iPhone SE, in WebKit, draws one too', async ({ annotate }) => {
    const iphone = await webkit.launch();
    try {
      const reads = await expectTheHoldIsDrawn('iPhone SE (3rd gen)', iphone);
      // On GitHub this is a notice on the run, which a printed line is not.
      await annotate(`WebKit ${reads ? 'reads' : 'does not read'} a time as the database writes it`, 'notice');
    } finally {
      await iphone.close();
    }
  });
});

describe('the app runs under the policy nginx serves it with (workplan 0158)', () => {
  it('is served with the policy the template names', async () => {
    // The fixture server reads its headers from the template; this holds that
    // it found a policy there, so nothing below passes because none was sent.
    const res = await fetch(`${BASE}/grant/a-link`);
    const policy = res.headers.get('content-security-policy') ?? '';
    expect(policy).toMatch(/^default-src 'none'; script-src 'self';/);
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it.each(['/login', '/request-access', '/grant/a-link', '/view/a-link', '/docs'])(
    'opens %s, a page a stranger can reach, with no violation',
    async (path) => {
      // The grant and view pages ask the API about a link no fixture knows,
      // and show their refusal: the browser logs that 404, so only the
      // policy is asked here, and that the page mounted. Opened on links the
      // fixtures know, with what they say, they are 0141 T12 (b)'s above.
      const page = await newPage();
      const own: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error' && m.text().startsWith('csp: ')) own.push(m.text());
      });
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });
      expect(await page.locator('#root > *').count(), `${path} never mounted`).toBeGreaterThan(0);
      expect(own, `${path} broke the policy`).toEqual([]);
      await page.close();
    },
  );

  it('broke it on no page this file opened', () => {
    expect(violations).toEqual([]);
  });
});

/**
 * TWO PEOPLE, ONE BROWSER (workplan 0099, 2026-12-24). A page is left open, and
 * somebody else signs in in another tab: one cookie and one storage, by the
 * browser's own doing and not a test's. Nobody touches the first tab. On a
 * phone, in Dutch, with an address as long as people have them.
 */
describe('a page left open while somebody else signs in, in another tab (0099)', () => {
  const ME = FIXTURES['GET /api/me'] as Record<string, unknown>;
  const DAAN = { ...ME, userId: 'ui-smoke-daan', email: 'daan.van.der.heijden-kwekerij@demo.openmigrate.test' };
  const LEFT = 'Iemand anders heeft zich aangemeld'; // somebodyElse.title
  const END = 'GET /api/session/end';

  /** The first one's page, and the tab Daan signed in in, each through the front door. */
  async function twoTabs(): Promise<{ readonly hers: Loaded; readonly his: Loaded }> {
    const one = await browser.newContext({ ...PHONE, locale: 'nl-NL' });
    const hers = await open('/mappings', { locale: 'nl', on: one });
    await hers.page.waitForSelector('[data-migration]');
    FIXTURES['GET /api/me'] = DAAN;
    const his = await open('/mappings', { locale: 'nl', on: one });
    await his.page.waitForSelector('[data-migration]');
    return { hers, his };
  }

  /**
   * What a tab met that it should not have. A refusal (409) in the moment
   * between his sign-in and its being told is right, and what the sign-in page
   * asks is aborted as the browser leaves it for the API's sign-out.
   */
  const unexpected = (l: Loaded): string[] => [
    ...l.errors.filter((e) => !e.includes('status of 409')),
    ...l.badResponses.filter((r) => !/ -> 409$|net::ERR_ABORTED/.test(r)),
  ];

  afterEach(() => {
    FIXTURES['GET /api/me'] = ME;
    delete FIXTURES[END];
  });

  it('stops by itself, says whose sign-in it is now, and goes on as them', async () => {
    const { hers } = await twoTabs();
    const { page } = hers;
    await page.getByRole('heading', { level: 1, name: LEFT }).waitFor({ timeout: 10_000 });
    expect(await page.locator('[data-migration]').count(), 'her migrations are still there').toBe(0);
    await expectItFitsAPhone(page, 'the page in the place of hers');

    const before = apiCredentials.length;
    await page.getByRole('link', { name: `Verder als ${DAAN.email}` }).click(); // somebodyElse.goOn
    await page.waitForSelector('[data-migration]', { timeout: 15_000 });
    const whose = new Set(apiCredentials.slice(before).flatMap((r) => r.page ?? []));
    expect([...whose], 'after going on as him, a request was still said to be hers').toEqual([DAAN.userId]);
    expect(unexpected(hers)).toEqual([]);
    await page.context().close();
  });

  it('or signs him out in every tab, and says so to whoever signs in next', async () => {
    const { hers, his } = await twoTabs();
    // As the API answers it where there is no address of a sign-in service to go to.
    FIXTURES[END] = new Answer(303, {
      location: '/login',
      'set-cookie': `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`,
    });
    await hers.page.getByRole('button', { name: `Aanmelden als ${String(ME.email)}` }).click(); // somebodyElse.signIn

    for (const [whose, { page }] of [['hers', hers], ['his', his]] as const) {
      await page.waitForURL((u) => u.pathname === '/login', { timeout: 15_000 });
      await page.waitForSelector('#token');
      // login.ended, in part
      expect(await page.innerText('body'), `the sign-in page of ${whose}`).toContain('meld u opnieuw aan');
    }
    expect([...unexpected(hers), ...unexpected(his)]).toEqual([]);
    await hers.page.context().close();
  });

  /**
   * THE INVITATION'S PAGE, WHERE A PRESS IS AN ANSWER. Both are invited to one
   * organisation, so hers would be his. Her tabs hear of him once his sign-in
   * is done, and the cookie is his before that: one press in that moment for
   * each button, each on a tab of its own.
   */
  it('refuses each press on an invitation she left open, and nothing is answered for him', async () => {
    const answers = `/api/invitations/${INVITATION.tenantId}`;
    const presses = [
      ['Meedoen', `${answers}/accept`], // invite.accept
      ['Afwijzen', `${answers}/decline`], // invite.decline
      ['Nu niet', '/api/me'], // invite.skip: asks who is signed in, and answers nothing
    ] as const;
    const added = { [`POST ${answers}/accept`]: {}, [`POST ${answers}/decline`]: {} };
    Object.assign(FIXTURES, added, { 'GET /api/me': { ...ME, invitations: [INVITATION] } });
    const one = await browser.newContext({ ...PHONE, locale: 'nl-NL' });
    try {
      const tabs: Loaded[] = [];
      for (const [button] of presses) {
        const tab = await open('/invitations', { locale: 'nl', on: one, signedIn: tabs.length === 0 });
        await tab.page.getByRole('button', { name: button }).waitFor({ timeout: 10_000 });
        tabs.push(tab);
      }

      // Daan signs in, and his page still waits to hear who he is.
      const his = await newPage('nl-NL', {}, one);
      await his.goto(`${BASE}/login`, { waitUntil: 'networkidle', timeout: 30_000 });
      let tellHim = (): void => {};
      const told = new Promise<void>((resolve) => {
        tellHim = resolve;
      });
      await his.route('**/api/me', async (route) => {
        await told;
        await route.continue();
      });
      await his.fill('#token', TOKEN);
      FIXTURES['GET /api/me'] = { ...DAAN, invitations: [INVITATION] };
      const asks = his.waitForRequest('**/api/me', { timeout: 10_000 });
      await his.click('form button[type=submit]');
      await asks;

      const before = apiAsked.length;
      for (const [i, [button, path]] of presses.entries()) {
        const { page } = tabs[i]!;
        page.once('dialog', (d) => void d.accept());
        const answered = page
          .waitForResponse((r) => new URL(r.url()).pathname === path, { timeout: 10_000 })
          .catch(() => null);
        await page.getByRole('button', { name: button }).click();
        expect((await answered)?.status(), `${button}, pressed by her, was not refused`).toBe(409);
        await page.getByRole('heading', { level: 1, name: LEFT }).waitFor({ timeout: 10_000 });
        expect(await page.getByText(INVITATION.name).count(), 'the invitation is still there').toBe(0);
      }

      // Told who he is, he is in, and her tabs hear his name.
      tellHim();
      await his.waitForSelector('[data-migration]', { timeout: 15_000 });
      for (const { page } of tabs) {
        await page.getByRole('link', { name: `Verder als ${DAAN.email}` }).waitFor({ timeout: 10_000 }); // somebodyElse.goOn
      }
      expect(apiAsked.slice(before), 'somebody was signed out').not.toContain(END);
      expect(tabs.flatMap(unexpected)).toEqual([]);
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      await one.close();
    }
  });
});

/**
 * WHAT A NEW ACCOUNT STARTS WITH ON THE ACCOUNTS PAGE (workplan 0153; the
 * owner, 2026-12-22: "By default a user want to be able to migrate all. So
 * tick all by default."), on a phone, in Dutch. Every kind this deployment
 * serves for the account is ticked, and the consent asks for what is still
 * ticked when its button is pressed. An organisation's own fields wait behind
 * the company question. *Opnieuw verbinden* starts from what the saved account
 * was seen to carry instead. The kinds here are not the ones the page assumes
 * before the deployment has answered: Google's are more, Microsoft's fewer.
 */
describe('what a new account starts with, on a phone, in Dutch (0153)', () => {
  it('every kind this deployment serves, and an organisation’s own fields only once it says so', async () => {
    const saved = {
      id: 'c0000000-0000-4000-8000-0000000000c1',
      role: 'source',
      kind: 'google',
      displayName: 'Het account van Anna',
      status: 'connected',
      createdAt: '2026-12-01T09:00:00.000Z',
      usedByMigrations: 1,
      knownValues: { username: 'anna@example.org' },
      qualification: {
        at: '2026-12-20T09:00:00.000Z',
        domains: {
          mail: { answer: 'no', reason: 'notGranted', detail: 'The grant does not carry this scope.' },
          calendar: { answer: 'yes', detail: 'The grant carries this scope; 2 calendars visible.', count: 2, unit: 'calendar' },
          contact: { answer: 'yes', detail: 'The grant carries this scope; 1 address book visible.', count: 1, unit: 'addressBook' },
          file: { answer: 'no', reason: 'notGranted', detail: 'The grant does not carry this scope.' },
          task: { answer: 'unknown', reason: 'temporary', detail: 'Could not be read.' },
        },
      },
    };
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [saved] },
      'GET /api/provider-accounts': {
        google: { domains: ['email', 'calendar', 'contact', 'file', 'task'], client: 'deployment' },
        microsoft: { domains: ['email', 'calendar', 'contact', 'task'], client: 'deployment' },
      },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      'POST /api/migrations/google/authorize': new FromBody(() => ({
        url: 'https://accounts.google.com/o/oauth2/v2/auth?state=press-1',
        redirectUri: `${BASE}/api/migrations/google/callback`,
      })),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      /** The kinds with a tick in this account's *Wat dit account gaat leveren*. */
      const ticked = async (account: Locator): Promise<(string | null)[]> => {
        const kinds = account.getByRole('group', { name: 'Wat dit account gaat leveren', exact: true }); // connections.googleFaces
        await kinds.waitFor({ timeout: 10_000 });
        return kinds.locator('label:has(:checked)').allTextContents();
      };

      // Saved, and measured: what it was seen not to carry starts without its tick.
      const row = page.getByRole('listitem').filter({ hasText: saved.displayName });
      await row.getByRole('button', { name: 'Opnieuw verbinden', exact: true }).tap();
      expect(await ticked(row)).toEqual(['Agenda', 'Contacten', 'Taken']);

      await page.getByRole('button', { name: 'Account toevoegen', exact: true }).tap();
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
      for (const [card, kinds, itsOwn] of [
        [/^Google-account/, ['E-mail', 'Agenda', 'Contacten', 'Bestanden', 'Taken'], /^Serviceaccount-sleutel/],
        [/^Microsoft 365-account/, ['E-mail', 'Agenda', 'Contacten', 'Taken'], /^Tenant-ID/],
      ] as const) {
        await form.getByRole('button', { name: card }).tap();
        expect(await ticked(form), `${card}: what a new one starts with`).toEqual(kinds);

        const company = form.getByRole('group', { name: 'Is dit een bedrijfsaccount met een beheerder?', exact: true });
        const own = form.getByLabel(itsOwn);
        expect(await company.getByRole('radio', { name: 'Nee', exact: true }).isChecked()).toBe(true);
        expect(await own.count(), `${itsOwn} before the question is answered`).toBe(0);
        await company.getByRole('radio', { name: 'Ja', exact: true }).tap();
        await own.waitFor({ timeout: 5_000 });
        await expectItFitsAPhone(page, `the Accounts page with ${card} and its organisation's own fields`);
        await company.getByRole('radio', { name: 'Nee', exact: true }).tap();
        await own.waitFor({ state: 'detached', timeout: 5_000 });
        // A picked card stands alone (the case under this one): the list comes back for the next.
        await form.getByRole('button', { name: 'Andere aanbieder kiezen', exact: true }).tap(); // account.chooseAnother
      }

      // The consent asks for what is still ticked, and nothing else.
      await page.context().route('https://accounts.google.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><p>Google</p>' }),
      );
      await form.getByRole('button', { name: /^Google-account/ }).tap();
      await form.getByLabel(/^Gebruikersnaam/).fill('daan@example.org');
      await form.getByRole('checkbox', { name: 'Bestanden', exact: true }).tap();
      const opened = page.waitForEvent('popup', { timeout: 10_000 });
      await form.getByRole('button', { name: 'Verbinden met Google', exact: true }).tap();
      await (await opened).getByText('Google', { exact: true }).waitFor({ timeout: 10_000 });
      expect(apiBodies.slice(bodiesBefore)).toEqual([
        {
          key: 'POST /api/migrations/google/authorize',
          body: { domains: ['email', 'calendar', 'contact', 'task'], account: 'daan@example.org', locale: 'nl' },
        },
      ]);

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the Accounts page on a phone');
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  /**
   * THE FIELDS COME RIGHT UNDER THE PICK (the owner, 2026-12-24: *"it is weird
   * to select a provider, and find the fields to fill in way at the bottom"*).
   * On a phone the cards stand one under the other, some fifteen of them, and
   * the form was drawn under the last one: two or three screens below the card
   * that was pressed, with nothing on the screen saying so. A pick now folds
   * the list away. Only a window can say where the fields ended up, so the
   * card pressed here is the one farthest down. And the name typed for one
   * card is not the next card's (the same evening: *"still seeing that
   * Microsoft name"*).
   */
  it('a pick brings its fields under it: the picked card at the top of the window, its first box on the same screen', async () => {
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-accounts': {
        google: { domains: ['email', 'calendar', 'contact', 'file', 'task'], client: 'deployment' },
        microsoft: { domains: ['email', 'calendar', 'contact', 'task'], client: 'deployment' },
      },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      const height = page.viewportSize()!.height;
      const pageHeight = (): Promise<number> => page.evaluate(() => document.documentElement.scrollHeight);
      const where = async (it: Locator) => (await it.boundingBox())!;
      const hasFocus = (it: Locator): Promise<boolean> => it.evaluate((el) => el === document.activeElement);

      await page.getByRole('button', { name: 'Account toevoegen', exact: true }).tap();
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
      const cards = form.locator('button[data-card]');
      await cards.first().waitFor({ timeout: 10_000 });
      // Every card, the longest the list gets (workplan 0189 T12 closes the fold until it is asked for).
      await form.getByRole('button', { name: 'Meer manieren om te verbinden', exact: true }).tap(); // account.moreWays
      const listed = await cards.count();
      const before = await pageHeight();
      expect(before, 'the list is not longer than a few windows: this case would prove nothing').toBeGreaterThan(3 * height);

      await cards.last().tap();
      const chosen = form.getByRole('group', { name: /^Gekozen: / }); // account.chosen
      await chosen.waitFor({ timeout: 5_000 });
      expect(await cards.count(), 'the list is still drawn under the pick').toBe(0);
      const nameBox = form.getByLabel('Naam voor dit account', { exact: true }); // connections.name
      const card = await where(chosen);
      const box = await where(nameBox);
      expect(card.y, 'the picked card is above the window').toBeGreaterThanOrEqual(0);
      expect(card.y, 'the picked card is not at the top of the window').toBeLessThan(height / 4);
      expect(
        await chosen.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 4));
        }),
        'the header that stays at the top lies over the picked card',
      ).toBe(true);
      expect(box.y, 'the first box is not under the picked card').toBeGreaterThan(card.y);
      expect(box.y + box.height, 'the first box is below the window').toBeLessThanOrEqual(height);
      expect(await hasFocus(chosen), 'focus is not on the picked card').toBe(true);
      // A third shorter at the least. It was half, until a card that takes a
      // password gained the sentence under its box and what becomes of the
      // password (workplan 0189 T4): the card picked here, the last, is one.
      // That the list is gone is counted above. This holds that it left no gap.
      expect(await pageHeight(), 'the page is still about as long as with the list').toBeLessThan((before * 2) / 3);
      await expectItFitsAPhone(page, 'the Accounts page with a card picked');

      // Back to the list, which begins where the picked card stood; and the
      // name typed for that card is not the next one's.
      await nameBox.fill('Werkbestanden');
      await form.getByRole('button', { name: 'Andere aanbieder kiezen', exact: true }).tap(); // account.chooseAnother
      await cards.first().waitFor({ timeout: 5_000 });
      expect(await cards.count()).toBe(listed);
      expect(await hasFocus(cards.first()), 'focus is not on the first card of the list').toBe(true);
      const first = await where(cards.first());
      expect(first.y >= 0 && first.y + first.height <= height, 'the first card of the list is outside the window').toBe(true);
      await form.getByRole('button', { name: /^Een andere mailaanbieder/ }).tap();
      await chosen.waitFor({ timeout: 5_000 });
      expect(await nameBox.inputValue(), 'the name typed for the card before').toBe('');
      const again = await where(nameBox);
      expect(again.y + again.height, 'the first box is below the window, at the second pick').toBeLessThanOrEqual(height);

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the Accounts page with a card picked, on a phone');
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * A FAMILY FINDS ITS PROVIDER FIRST (workplan 0189 T12, finding F11). The list
 * was some 3,000 pixels on a phone: fifteen cards sorted by technique. Five
 * stand first now, one of them Google's, and the rest are under a button that
 * is closed until somebody opens it. The order and the names are pinned beside the chooser.
 * Only a browser can say what a phone draws, and where Enter leaves the focus.
 */
describe('Add an account shows a family its provider first, in Dutch on a phone (0189 T12, F11)', () => {
  it('five first, one Google card that says it covers everything, and the fold closed; Enter opens it and keeps focus; a card under it brings its form', async () => {
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-accounts': {
        google: { domains: ['email', 'calendar', 'contact', 'file', 'task'], client: 'deployment' },
        microsoft: { domains: ['email', 'calendar', 'contact', 'task'], client: 'deployment' },
      },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });

      const add = page.getByRole('button', { name: 'Account toevoegen', exact: true }); // connections.add
      await add.waitFor({ timeout: 15_000 });
      await add.focus();
      await page.keyboard.press('Enter');
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });

      // THE QUESTION, and its two answers in its order.
      const question = form.getByRole('radiogroup', {
        name: 'Is dit het account waar u weggaat, of het account waar u naartoe gaat?', // connections.role
        exact: true,
      });
      expect(await question.getByRole('radio').allTextContents()).toEqual(['Bronnen', 'Bestemmingen']);

      // THE FIRST FIVE, by the name a person reads, and nothing else to choose from.
      const cards = form.locator('button[data-card]');
      const five = ['Google-account', 'Microsoft 365-account', 'Apple-account (iCloud)', 'Dropbox', 'Een andere mailaanbieder'];
      await cards.first().waitFor({ timeout: 10_000 });
      const names = await cards.locator('p.font-medium').allTextContents();
      expect(names).toHaveLength(five.length);
      five.forEach((name, i) => expect(names[i]!.startsWith(name), `${names[i]} where ${name} should stand`).toBe(true));
      // One Google card, and what it covers as this service answered it (account.proto.google.everything.hint).
      await cards
        .first()
        .getByText('Eén Google-account, één aanmelding: e-mail, agenda’s, taken, contacten en bestanden.', { exact: true })
        .waitFor({ timeout: 10_000 });
      const more = form.getByRole('button', { name: 'Meer manieren om te verbinden', exact: true }); // account.moreWays
      expect(await more.getAttribute('aria-expanded')).toBe('false');
      expect((await more.boundingBox())!.height, 'the fold is too low for a finger').toBeGreaterThanOrEqual(44);
      await expectItFitsAPhone(page, 'Add an account with the fold closed');
      const closed = await page.evaluate(() => document.documentElement.scrollHeight);

      // WITH THE KEYBOARD: Tab goes from the last of the five to the fold, and Enter opens it.
      await cards.last().focus();
      await page.keyboard.press('Tab');
      // A card with a tag has its fold beside it, a stop of its own.
      if (!(await more.evaluate((el) => el === document.activeElement))) await page.keyboard.press('Tab');
      await hasFocus(more).toBe(true);
      await page.keyboard.press('Enter');
      await expect.poll(() => more.getAttribute('aria-expanded'), { timeout: 5_000 }).toBe('true');
      await hasFocus(more).toBe(true);
      expect(await cards.count(), 'the cards on this side').toBe(15);
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(closed);
      await expectItFitsAPhone(page, 'Add an account with the fold open');

      // A CARD UNDER IT, and the form it opens.
      const calendar = form.getByRole('button', { name: /^Agendaserver \(CalDAV\)/ });
      await calendar.focus();
      await page.keyboard.press('Enter');
      await hasFocus(form.getByRole('group', { name: 'Gekozen: Agendaserver (CalDAV)', exact: true })).toBe(true); // account.chosen
      await form.getByLabel(/^Host/).waitFor({ timeout: 5_000 });
      expect(await form.getByLabel(/^Poort/).inputValue()).toBe('443');
      expect(await more.count(), 'the list is still drawn under the pick').toBe(0);

      // And back: the fold is as it was left.
      const another = form.getByRole('button', { name: 'Andere aanbieder kiezen', exact: true }); // account.chooseAnother
      await another.focus();
      await page.keyboard.press('Enter');
      await hasFocus(cards.first()).toBe(true);
      expect(await more.getAttribute('aria-expanded')).toBe('true');

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Add an account with the fold');
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * ADD AN ACCOUNT, WITH A KEYBOARD, IN DUTCH (workplan 0189 T17, finding F35).
 * Four presses on this form put a keyboard back at the top of the page: the
 * one that opens it, *Toevoegen en testen* while it tested and once it was
 * done, and the one that closes it. How the test went was plain text.
 */
describe('Add an account with a keyboard, in Dutch (0189 T17, F35)', () => {
  it('the form takes focus as it opens, its button keeps it while it tests, the result is said, and closing gives focus back', async () => {
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-accounts': {
        google: { domains: ['email', 'calendar', 'contact', 'file', 'task'], client: 'deployment' },
        microsoft: { domains: ['email', 'calendar', 'contact', 'task'], client: 'deployment' },
      },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      'POST /api/connections': new FromBody(() => ({ id: 'c0000000-0000-4000-8000-0000000000f5', ok: true })),
    };
    Object.assign(FIXTURES, added);
    const [missesBefore, bodiesBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open('/connections', { locale: 'nl' });
      const { page } = l;
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });
      const stored = () => apiBodies.slice(bodiesBefore).filter((b) => b.key === 'POST /api/connections').length;

      // THE PRESS THAT OPENS THE FORM goes, and the form's heading takes focus.
      const add = page.getByRole('button', { name: 'Account toevoegen', exact: true }); // connections.add
      await add.waitFor({ timeout: 15_000 });
      await add.focus();
      await page.keyboard.press('Enter');
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
      await hasFocus(form.getByRole('heading', { name: 'Account toevoegen', exact: true })).toBe(true);

      await form.getByRole('button', { name: /^Een andere mailaanbieder/ }).click();
      await form.getByLabel(/^Host/).fill('imap.example.org');
      await form.getByLabel(/^Poort/).fill('993');
      await form.getByLabel(/^Gebruikersnaam/).fill('bea@example.org');
      await form.getByLabel(/^Wachtwoord/).fill('een-app-wachtwoord');
      // A form nobody pressed is no announcement.
      expect(await form.getByRole('status').count()).toBe(0);

      // The answer is held back, so that the form between the press and its answer is looked at.
      let letGo: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (letGo = resolve));
      await page.route('**/api/connections', async (route) => {
        if (route.request().method() === 'POST') await held;
        await route.continue();
      });

      // WHILE IT TESTS: the same button, with the keyboard on it, and a line that waits for the answer.
      const press = form.getByRole('button', { name: 'Toevoegen en testen', exact: true }); // connections.addAndTest
      await press.focus();
      await page.keyboard.press('Enter');
      const working = form.getByRole('button', { name: 'Bezig met testen…', exact: true }); // connections.testing
      await working.waitFor({ timeout: 5_000 });
      await hasFocus(working).toBe(true);
      expect(await working.getAttribute('aria-disabled')).toBe('true');
      const line = form.getByRole('status');
      expect(await line.count(), 'the line for the answer is not there before the answer').toBe(1);
      expect(await line.innerText()).toBe('');
      // Enter held down a moment too long adds nothing a second time.
      await page.keyboard.press('Enter');
      letGo();

      // THE ANSWER is put into that line, and the button says it is done, with the keyboard still on it.
      await expect.poll(() => line.innerText(), { timeout: 10_000 }).toContain('Bereikt. De inloggegevens werken nog.'); // connections.ok
      const done = form.getByRole('button', { name: 'Toegevoegd', exact: true }); // connections.added
      await hasFocus(done).toBe(true);
      expect(await done.getAttribute('aria-disabled')).toBe('true');
      await page.keyboard.press('Enter');
      expect(stored(), 'a press on a button that is working or done added the account again').toBe(1);

      // THE PRESS THAT CLOSES THE FORM gives focus back to the one that opened it.
      await page.keyboard.press('Tab');
      await hasFocus(form.getByRole('button', { name: 'Sluiten', exact: true })).toBe(true); // common.close
      await page.keyboard.press('Enter');
      await hasFocus(page.getByRole('button', { name: 'Account toevoegen', exact: true })).toBe(true);
      expect(await form.count()).toBe(0);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Add an account with a keyboard');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * TWO WINDOWS OF ONE PROVIDER, OPEN AT ONCE (workplan 0108 T8 (e),
 * 2026-12-24). Every account on a page that connects at Google listens for
 * what Google's window posts back, so the answer names the press it is for and
 * no other takes it. The unit tests post that answer by hand. Here the browser
 * opens the windows, each goes to a stand-in for Google's page and back to the
 * callback, and the callback's page and its headers are the API's own.
 *
 * WHY THERE ARE TWO. The page asks for one window per provider, by name
 * (`consent-window.ts`), and a second press gets the first one's window for as
 * long as that keeps the name. A page may name the window it is in, and the
 * stand-in does, so the second press opens a second.
 */
describe('two windows of one provider, open at once (0108 T8 (e))', () => {
  /** The API's own code, read as it runs: its types would bring all of the API under the DOM's names. */
  let api: {
    readonly consentUrl: (p: Record<'clientId' | 'scope' | 'redirectUri' | 'state' | 'loginHint', string>) => string;
    readonly consentResultPage: (p: Readonly<Record<string, unknown>>) => string;
    readonly callbackPageHeaders: (html: string) => Record<string, string>;
  };
  beforeAll(async () => {
    api = (await import(join(REPO, 'apps/api/src/routes/migrations/google-consent.ts'))) as typeof api;
  });

  /** What a press sends: the address, and which card a new account is of, or which saved account it is. */
  interface Press {
    readonly account: string;
    readonly sourceType?: string;
    readonly connectionId?: string;
  }
  /** What Google hands out for a press: a sentence, and nobody's token. */
  const signInFor = (which: string): string => `ui-smoke, signed in for ${which}`;

  /** The API: a state for each press, and at the callback the sign-in for the press whose state comes back. */
  function theApi(): Record<string, unknown> {
    const presses = new Map<string, Press>();
    const redirectUri = `${BASE}/api/migrations/google/callback`;
    return {
      'GET /api/provider-accounts': { google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' } },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      'POST /api/migrations/google/authorize': new FromBody((sent) => {
        const state = `press-${presses.size + 1}`;
        presses.set(state, sent as Press);
        const loginHint = (sent as Press).account;
        return { url: api.consentUrl({ clientId: 'ui-smoke', scope: 'openid', redirectUri, state, loginHint }), redirectUri };
      }),
      'GET /api/migrations/google/callback': new PageAt((asked) => {
        const state = asked.searchParams.get('state') ?? '';
        const { account, sourceType, connectionId } = presses.get(state)!;
        const html = api.consentResultPage({
          webOrigin: BASE,
          state,
          outcome: {
            ok: true,
            refreshToken: signInFor(String(sourceType ?? connectionId)),
            grantedScopes: [],
            connectionId,
            signIn: { verdict: 'same', signedInAs: account, named: account, isNamed: true },
          },
        });
        return { html, headers: api.callbackPageHeaders(html) };
      }),
    };
  }

  /** Google's page, as far as a window goes: it names its window, and leads back to the address it was given. */
  const googlesPage = (route: Route): Promise<void> =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><a>Allow</a><script>
        window.name = 'a-name-of-its-own';
        const asked = new URLSearchParams(location.search);
        const back = new URLSearchParams({ state: asked.get('state'), code: 'ui-smoke' });
        document.querySelector('a').href = asked.get('redirect_uri') + '?' + back;
      </script>`,
    });

  /**
   * Presses *Connect with Google* in both places, and only then says yes in
   * the two windows, the first or the second one's first. What is stored after
   * that is `own` and no more, and the page says `done` for both.
   */
  async function connectsEach(l: Loaded, places: readonly Locator[], first: 0 | 1, own: readonly string[], done: string): Promise<void> {
    const { page } = l;
    const before = apiBodies.length;
    const stored = (): string[] =>
      apiBodies
        .slice(before)
        .filter(({ key }) => key.includes('/connections'))
        .map(({ key, body }) => {
          const { type, values } = body as { type?: string; values: Record<string, string> };
          return `${type ?? key}, ${values.username}: ${values.refreshToken}`;
        })
        .sort();
    await page.context().route('https://accounts.google.com/**', googlesPage);

    const windows: Page[] = [];
    for (const place of places) {
      const opened = page.waitForEvent('popup', { timeout: 10_000 });
      await place.getByRole('button', { name: 'Connect with Google' }).click(); // account.google.connect
      windows.push(await opened);
      await windows.at(-1)!.getByRole('link', { name: 'Allow' }).waitFor({ timeout: 10_000 });
    }
    expect(windows.map((w) => w.isClosed()), 'the two were not open at once').toEqual([false, false]);

    for (const its of first === 0 ? windows : [...windows].reverse()) {
      const closed = its.waitForEvent('close', { timeout: 10_000 });
      await its.getByRole('link', { name: 'Allow' }).click();
      await closed;
    }
    await expect.poll(stored, { timeout: 10_000 }).toEqual(own);
    await expect.poll(() => page.getByText(done).count(), { timeout: 10_000 }).toBe(2);
    await l.settled();
    expect(stored(), 'an answer was taken more than once').toEqual(own);
    expectClean(l, 'two windows of one provider');
    await page.context().close();
  }

  it('Reconnect on two saved accounts stores with each the sign-in of its own window', async () => {
    const saved = ['anna', 'daan'].map((name, i) => ({
      id: `c0000000-0000-4000-8000-0000000000b${i + 1}`,
      role: 'source',
      kind: 'google',
      displayName: `The account of ${name}`,
      status: 'connected',
      createdAt: new Date().toISOString(),
      usedByMigrations: 1,
      knownValues: { username: `${name}@example.org` },
    }));
    const stores = (id: string) => `PUT /api/connections/${id}/credentials`;
    const added: Record<string, unknown> = {
      ...theApi(),
      'GET /api/connections': { connections: saved },
      ...Object.fromEntries(saved.map(({ id }) => [stores(id), new FromBody(() => ({ ok: true, rotated: true }))])),
    };
    Object.assign(FIXTURES, added);
    try {
      const l = await open('/connections');
      const rows = saved.map(({ displayName }) => l.page.getByRole('listitem').filter({ hasText: displayName }));
      for (const row of rows) await row.getByRole('button', { name: 'Reconnect' }).click(); // connections.reconnect
      const own = saved.map(({ id, knownValues }) => `${stores(id)}, ${knownValues.username}: ${signInFor(id)}`);
      await connectsEach(l, rows, 1, own, 'Reached it. The credentials still work.'); // connections.ok
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('two new accounts on Start a migration are each saved with the sign-in of their own window', async () => {
    const added: Record<string, unknown> = {
      ...startFlowFixtures().added,
      ...theApi(),
      'GET /api/connections': { connections: [] },
      'POST /api/connections': new FromBody((sent) => ({ id: `saved-${(sent as { type: string }).type}`, ok: true })),
    };
    Object.assign(FIXTURES, added);
    try {
      const l = await open(`/start?person=${PERSON}`);
      const { page } = l;
      const next = () => page.getByRole('button', { name: 'Next' }).click();
      await next();
      await page.getByRole('checkbox', { name: /^Google/ }).check();
      await next();
      await page.getByRole('heading', { level: 2, name: 'What moves?' }).waitFor({ timeout: 10_000 });
      await next();
      // One Google account, where mail and files each take a sign-in of their own.
      const cards = ['email', 'files'].map((type) => page.getByRole('listitem').filter({ hasText: `One sign-in: ${type}` })); // start.connect.asks
      // Its address is typed once, in the first Google card, and the cards for
      // mail and files follow it (workplan 0189 T11, F6).
      await page.getByRole('listitem').filter({ hasText: 'One sign-in: calendar' }).getByRole('textbox', { name: 'Username' }).fill('anna@example.org');
      for (const card of cards) expect(await card.getByRole('textbox', { name: 'Username' }).count()).toBe(0);
      const own = ['gmail', 'google-drive'].map((type) => `${type}, anna@example.org: ${signInFor(type)}`);
      await connectsEach(l, cards, 0, own, 'Connected as anna@example.org'); // start.connect.as
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * THE ANSWER AFTER THE PROVIDER'S WINDOW, ON A PHONE, IN DUTCH (workplan 0189
 * T11 and T20; the review of 2026-12-27, F9).
 *
 * Back from Google, a phone shows the screen it showed before. The review
 * found *Aangemeld. Het account wordt opgeslagen en getest.* 300 pixels under
 * the button and the result of the test 470 pixels under it, both out of
 * sight. After a no at Google, or a window that was closed, the page said
 * nothing at all.
 *
 * The unit tests hold where each line stands in the document and what the
 * page does when its window goes. What only a browser shows is where that is
 * on a phone's screen. So this puts the button at the foot of the phone's
 * window before each press, where anything under it is out of sight, and asks
 * the browser where the answer was drawn. The windows are the browser's own,
 * Google's page is a stand-in, and the callback's page and its headers are the
 * API's own, as in *two windows of one provider* above.
 */
describe('the answer after the provider’s window, on a phone, in Dutch (0189 T11)', () => {
  /** The API's own code, read as it runs (as above). */
  let api: {
    readonly consentUrl: (p: Record<'clientId' | 'scope' | 'redirectUri' | 'state' | 'loginHint', string>) => string;
    readonly consentResultPage: (p: Readonly<Record<string, unknown>>) => string;
    readonly callbackPageHeaders: (html: string) => Record<string, string>;
    readonly providerReported: (provider: string, said: string) => { readonly en: string; readonly nl: string };
  };
  beforeAll(async () => {
    api = (await import(join(REPO, 'apps/api/src/routes/migrations/google-consent.ts'))) as typeof api;
  });

  /** Google's page, as far as a window goes: a yes and a no, each leading back to the address it was given. */
  const googlesPage = (route: Route): Promise<void> =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><a id="yes">Allow</a> <a id="no">Cancel</a><script>
        const asked = new URLSearchParams(location.search);
        const back = (more) => asked.get('redirect_uri') + '?' + new URLSearchParams({ state: asked.get('state'), ...more });
        document.getElementById('yes').href = back({ code: 'ui-smoke' });
        document.getElementById('no').href = back({ error: 'access_denied' });
      </script>`,
    });

  it('after a no the page says so once the window is closed, and after a yes the result stands under the button, both in view', async () => {
    const ACCOUNT = 'anna@example.org';
    const redirectUri = `${BASE}/api/migrations/google/callback`;
    let presses = 0;
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      'GET /api/provider-accounts': {},
      'POST /api/migrations/google/authorize': new FromBody(() => {
        const state = `press-${(presses += 1)}`;
        return { url: api.consentUrl({ clientId: 'ui-smoke', scope: 'openid', redirectUri, state, loginHint: ACCOUNT }), redirectUri };
      }),
      // The callback as the API answers it: Google's own no, in our frame, or the sign-in.
      'GET /api/migrations/google/callback': new PageAt((asked) => {
        const state = asked.searchParams.get('state') ?? '';
        const said = asked.searchParams.get('error');
        const outcome = said
          ? { ok: false, reason: api.providerReported('google', said).nl }
          : {
              ok: true,
              refreshToken: 'ui-smoke, signed in',
              grantedScopes: [],
              signIn: { verdict: 'same', signedInAs: ACCOUNT, named: ACCOUNT, isNamed: true },
            };
        const html = api.consentResultPage({ webOrigin: BASE, state, outcome, locale: 'nl' });
        return { html, headers: api.callbackPageHeaders(html) };
      }),
      'POST /api/connections': new FromBody(() => ({ id: 'c0000000-0000-4000-8000-0000000000f9', ok: true })),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    const stored = (): number => apiBodies.slice(bodiesBefore).filter((b) => b.key === 'POST /api/connections').length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      await page.context().route('https://accounts.google.com/**', googlesPage);
      await page.getByRole('button', { name: 'Account toevoegen', exact: true }).tap(); // connections.add
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
      await form.getByRole('button', { name: 'Meer manieren om te verbinden', exact: true }).tap(); // account.moreWays
      await form.getByRole('button', { name: /^Gmail/ }).tap();
      await form.getByLabel(/^Gebruikersnaam/).fill(ACCOUNT); // account.sourceUsername
      const connect = form.getByRole('button', { name: 'Verbinden met Google', exact: true }); // account.google.connect
      await expect.poll(() => connect.isEnabled(), { timeout: 10_000 }).toBe(true);
      const aboutTheButton = form.getByText('Opent de aanmeldpagina van Google, waar u Ownpace toegang geeft.'); // account.google.connect.hint

      /** The button at the foot of the phone's window: what stands under it is out of sight until it is brought in. */
      const theButtonAtTheFoot = async (): Promise<void> => {
        await connect.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight));
        const box = (await connect.boundingBox())!;
        expect(Math.round(box.y + box.height), 'the button is not at the foot of the window').toBe(PHONE.viewport!.height);
      };
      /** Drawn inside the phone's window, directly under the button and above the lines about the button. */
      const expectItUnderTheButtonAndInView = async (line: Locator, what: string): Promise<void> => {
        const [button, its, lines] = await Promise.all([connect.boundingBox(), line.boundingBox(), aboutTheButton.boundingBox()]);
        expect(its!.y, `${what} is above the window`).toBeGreaterThanOrEqual(0);
        expect(its!.y + its!.height, `${what} is below the phone's window`).toBeLessThanOrEqual(PHONE.viewport!.height);
        expect(its!.y, `${what} is not under the button`).toBeGreaterThanOrEqual(button!.y + button!.height);
        expect(its!.y - (button!.y + button!.height), `${what} is not directly under the button`).toBeLessThan(16);
        expect(its!.y + its!.height, `${what} stands under the lines about the button`).toBeLessThanOrEqual(lines!.y);
      };

      // A NO AT GOOGLE. The window's own page says what happened and stays open to be read.
      await theButtonAtTheFoot();
      let opened = page.waitForEvent('popup', { timeout: 10_000 });
      await connect.tap();
      let its = await opened;
      await its.getByRole('link', { name: 'Cancel' }).click();
      await its.getByRole('heading', { level: 1, name: 'De aanmelding is niet afgerond' }).waitFor({ timeout: 10_000 });
      expect(await its.innerText('body')).toContain(
        'Er is niets opgeslagen. U kunt dit venster sluiten. Druk in het tabblad waar u vandaan kwam op Verbinden met Google om het opnieuw te proberen.',
      );
      expect(await page.getByRole('alert').count(), 'the page spoke while its window was still open').toBe(0);
      // The person closes it, as that page asks. Now the page behind says it too, once.
      await its.close();
      const alert = page.getByRole('alert');
      await alert.waitFor({ timeout: 10_000 });
      expect(await alert.count()).toBe(1);
      expect(await alert.innerText()).toBe(
        'De aanmelding bij Google is niet afgerond. Er is niets opgeslagen. Druk op Verbinden met Google om het opnieuw te proberen.', // account.consent.notFinished
      );
      await expectItUnderTheButtonAndInView(alert, 'the answer to a no');
      expect(stored(), 'something was stored after a no').toBe(0);

      // A WINDOW THAT IS CLOSED ON GOOGLE'S OWN PAGE says the same, as a new alert.
      await theButtonAtTheFoot();
      opened = page.waitForEvent('popup', { timeout: 10_000 });
      await connect.tap();
      its = await opened;
      await its.getByRole('link', { name: 'Allow' }).waitFor({ timeout: 10_000 });
      await expect.poll(() => page.getByRole('alert').count(), { timeout: 5_000 }).toBe(0);
      await its.close();
      await alert.waitFor({ timeout: 10_000 });
      expect(await alert.count()).toBe(1);
      await expectItUnderTheButtonAndInView(alert, 'the answer to a closed window');
      expect(stored()).toBe(0);

      // A YES. The window hands the sign-in back and closes, and how the test of it went stands under the button.
      await theButtonAtTheFoot();
      opened = page.waitForEvent('popup', { timeout: 10_000 });
      await connect.tap();
      its = await opened;
      const closed = its.waitForEvent('close', { timeout: 10_000 });
      await its.getByRole('link', { name: 'Allow' }).click();
      await closed;
      const result = form.getByText('Bereikt. De inloggegevens werken nog.'); // connections.ok
      await result.waitFor({ timeout: 10_000 });
      await l.settled();
      expect(await page.getByRole('alert').count(), 'a window that closed after its answer was taken for one that went without').toBe(0);
      await expectItUnderTheButtonAndInView(result, 'the result of the test');
      expect(await form.getByText('Aangemeld. Het account wordt opgeslagen en getest.').count(), 'still says it is being tested').toBe(0); // account.consent.received
      expect(stored()).toBe(1);

      await expectItFitsAPhone(page, 'Add an account with the result of a sign-in under the button');
      expect(apiMisses.slice(missesBefore), 'the form called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the answer after the provider’s window, on a phone');
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * ONE ADDRESS FOR THE GOOGLE CARDS, ON A PHONE, IN DUTCH (workplan 0189 T11
 * and T20; the review of 2026-12-27, F6).
 *
 * Where Google's restricted scopes are not declared, a Gmail user signs in at
 * Google three times. The review walked it on a phone: three cards, each with
 * its own *Gebruikersnaam*, the same four paragraphs about its button, two
 * folds, a question and two links. The address typed in the first card left
 * the other two empty. For Google alone the screen was 3,226 pixels high and
 * 470 words long.
 *
 * The unit tests hold what each card asks and what each press names. What only
 * a browser shows is the screen a person scrolls through: how many words it
 * holds, whether it fits a phone, and what the served bundle sends when the
 * button of a card without a box is tapped.
 */
describe('one address for the Google cards, on a phone, in Dutch (0189 T11)', () => {
  /** Words a person reads on the screen: what stands between spaces, with a letter or a digit in it. */
  const wordsOf = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  /**
   * How many words the screen may hold with Google's three cards on it. It
   * held 410 in this build, and holds 256 since the address and the lines
   * about the button are said once. The ceiling leaves room for a sentence,
   * and not for a paragraph in every card again.
   */
  const WORDS_AT_MOST = 280;

  it('asks for the address once, says the lines about the button once, and sends the first card’s address for the others', async () => {
    const ACCOUNT = 'anna@example.org';
    const redirectUri = `${BASE}/api/migrations/google/callback`;
    const AUTHORIZE = 'POST /api/migrations/google/authorize';
    const added: Record<string, unknown> = {
      ...startFlowFixtures().added,
      'GET /api/connections': { connections: [] },
      [AUTHORIZE]: new FromBody(() => ({ url: `https://accounts.google.com/o/oauth2/v2/auth?state=ui-smoke`, redirectUri })),
    };
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    const asked = (): Array<{ sourceType?: string; account?: string }> =>
      apiBodies.slice(bodiesBefore).filter((b) => b.key === AUTHORIZE).map((b) => b.body as { sourceType?: string; account?: string });
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.context().route('https://accounts.google.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><p>Google</p>' }),
      );
      const next = () => page.getByRole('button', { name: 'Volgende', exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next();
      await page.getByRole('checkbox', { name: 'Google' }).check();
      await next();
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next();
      await page.getByRole('heading', { level: 2, name: 'Uw accounts verbinden' }).waitFor({ timeout: 10_000 }); // start.connect.heading

      // ONE LINE says how often, and what each sign-in is for (start.connect.googleSignIns).
      await page
        .getByText(
          'U meldt zich drie keer aan bij Google: voor agenda, contacten en taken, voor e-mail en voor bestanden. Het is steeds hetzelfde account.',
        )
        .waitFor({ timeout: 10_000 });

      // THE ADDRESS IS ASKED ONCE. The first card has the box, the other two a tick.
      const card = (asks: string): Locator => page.getByRole('listitem').filter({ hasText: `Eén aanmelding: ${asks}` }); // start.connect.asks
      const [account, mail, files] = [card('agenda'), card('e-mail'), card('bestanden')];
      const boxes = page.getByRole('textbox', { name: /^Gebruikersnaam/ }); // account.sourceUsername
      expect(await boxes.count()).toBe(1);
      expect(await account.getByRole('textbox', { name: /^Gebruikersnaam/ }).count()).toBe(1);
      for (const later of [mail, files]) {
        expect(await later.getByRole('checkbox', { name: 'Hetzelfde adres als hierboven', exact: true }).isChecked()).toBe(true); // start.connect.sameAddress
      }

      // THE LINES ABOUT THE BUTTON STAND ONCE, above the three cards.
      for (const line of [
        'Opent de aanmeldpagina van Google, waar u Ownpace toegang geeft.', // account.google.connect.hint
        'Wat we met uw gegevens doen, en onder welke voorwaarden:', // account.consent.legal
      ]) {
        expect(await page.getByText(line).count(), `"${line}" is said more than once`).toBe(1);
        expect(await page.getByRole('listitem').filter({ hasText: line }).count(), `"${line}" is said inside a card`).toBe(0);
      }

      // HOW MUCH THERE IS TO READ (`WORDS_AT_MOST`).
      await l.settled();
      const words = wordsOf(await page.innerText('main'));
      expect(words, `the screen holds ${words} words`).toBeLessThanOrEqual(WORDS_AT_MOST);

      // A CARD WITHOUT A BOX SENDS THE FIRST CARD'S ADDRESS.
      const connect = (at: Locator): Locator => at.getByRole('button', { name: 'Verbinden met Google', exact: true }); // account.google.connect
      expect(await connect(mail).isDisabled(), 'the button of a later card did not wait for the address').toBe(true);
      await boxes.fill(ACCOUNT);
      for (const [at, sourceType] of [[mail, 'gmail'], [files, 'google-drive']] as const) {
        await expect.poll(() => connect(at).isEnabled(), { timeout: 10_000 }).toBe(true);
        const opened = page.waitForEvent('popup', { timeout: 10_000 });
        await connect(at).tap();
        await (await opened).close();
        await expect.poll(() => asked().find((a) => a.sourceType === sourceType)?.account, { timeout: 10_000 }).toBe(ACCOUNT);
      }

      // A CARD CAN STILL TAKE ITS OWN: the tick off, and its box is back, empty.
      await files.getByRole('checkbox', { name: 'Hetzelfde adres als hierboven', exact: true }).tap();
      const own = files.getByRole('textbox', { name: /^Gebruikersnaam/ });
      await own.waitFor({ timeout: 5_000 });
      expect(await own.inputValue()).toBe('');
      expect(await boxes.count()).toBe(2);

      await expectItFitsAPhone(page, 'Connect your accounts with three Google cards');
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expect(l.errors, 'the page raised errors in the browser').toEqual([]);
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * THREE TRAPS ON THE ACCOUNTS PAGE, ON A PHONE, IN DUTCH (workplan 0189 T12
 * and T20; the review of 2026-12-27, F10).
 *
 * This page holds the sign-ins a helper collected from a whole family. The
 * review found a refused test that left a greyed-out *Toegevoegd* under a
 * sentence that says *test opnieuw*, a link that threw the form away with a
 * pasted password in it, and a *Verwijderen* that acted at once, a finger's
 * width from *Testen*.
 *
 * The unit tests hold which door each press goes to. What only a browser
 * shows is the walk a person makes with the served bundle: refused, corrected,
 * connected, and one row in the list at the end. And that the question before
 * a delete fits a phone, with two answers of one size.
 */
describe('three traps on the Accounts page, on a phone, in Dutch (0189 T12)', () => {
  it('a refused test can be tested again, the list ends with one account, and Delete asks first', async () => {
    const LIST = 'GET /api/connections';
    const ADD = 'POST /api/connections';
    const row = (id: string, status: string) => ({
      id,
      role: 'source',
      kind: 'imap',
      displayName: 'anna@example.org',
      status,
      createdAt: new Date().toISOString(),
      usedByMigrations: 0,
      knownValues: { host: 'imap.example.org', port: '993', username: 'anna@example.org' },
    });
    /** The accounts the API holds: a test that is refused saves its account all the same. */
    let held: ReturnType<typeof row>[] = [];
    const shows = (): void => {
      FIXTURES[LIST] = { connections: held };
    };
    const id = (n: number): string => `c0000000-0000-4000-8000-0000000001f${n}`;
    let adds = 0;
    const added: Record<string, unknown> = {
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      'GET /api/provider-accounts': {},
      [ADD]: new FromBody((sent) => {
        adds += 1;
        const works = (sent as { values: Record<string, string> }).values.password === 'an-app-password';
        held = [...held, row(id(adds), works ? 'connected' : 'error')];
        shows();
        return works
          ? { ok: true, id: id(adds) }
          : { ok: false, id: id(adds), reason: 'The server did not accept these sign-in details. Check them and test again.' };
      }),
      // Each account can be taken away: the list is shorter by it afterwards.
      ...Object.fromEntries(
        [1, 2].map((n) => [
          `DELETE /api/connections/${id(n)}`,
          new FromBody(() => {
            held = held.filter((c) => c.id !== id(n));
            shows();
            // As the API answers a delete: what became of the access at the provider.
            // A password has nothing there that we could take back.
            return new Answer(200, {}, { deleted: true, id: id(n), revocation: { status: 'unsupported' } });
          }),
        ]),
      ),
    };
    const listBefore = FIXTURES[LIST];
    Object.assign(FIXTURES, added);
    shows();
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    const calls = (): string[] => apiBodies.slice(bodiesBefore).map((b) => b.key).filter((k) => k.includes('/connections'));
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('button', { name: 'Account toevoegen', exact: true }).tap(); // connections.add
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
      await form.getByRole('button', { name: /^Een andere mailaanbieder/ }).tap();
      await form.getByLabel(/^Host/).fill('imap.example.org');
      await form.getByLabel(/^Poort/).fill('993');
      await form.getByLabel(/^Gebruikersnaam/).fill('anna@example.org');
      const password = form.getByLabel(/^Wachtwoord/);
      await password.fill('the-normal-password');

      // *INSTELSTAPPEN* OPENS A TAB OF ITS OWN, so what is typed stays where it is.
      const steps = form.getByRole('link', { name: 'Instelstappen', exact: true }); // connections.setupSteps
      expect(await steps.getAttribute('target')).toBe('_blank');

      // REFUSED. The account is saved all the same, and the screen says so before it says why.
      await form.getByRole('button', { name: 'Toevoegen en testen', exact: true }).tap(); // connections.addAndTest
      await form.getByText('Opgeslagen, maar de aanmelding werkt nog niet.').waitFor({ timeout: 10_000 }); // connections.savedNotWorking
      const again = form.getByRole('button', { name: 'Opnieuw testen', exact: true }); // connections.testAgain
      expect(await again.isEnabled(), 'the button that tests again is greyed out').toBe(true);
      expect(await form.getByRole('button', { name: 'Toegevoegd', exact: true }).count(), 'a greyed-out Toegevoegd').toBe(0); // connections.added
      await page.getByRole('listitem').filter({ hasText: 'anna@example.org' }).first().waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, 'Add an account after a refused test');

      // CORRECTED, AND CONNECTED. The account that never worked goes first, and one is added in its place.
      await password.fill('an-app-password');
      await again.tap();
      await form.getByRole('button', { name: 'Toegevoegd', exact: true }).waitFor({ timeout: 10_000 });
      expect(await form.getByText('Opgeslagen, maar de aanmelding werkt nog niet.').count()).toBe(0);
      expect(calls()).toEqual([ADD, `DELETE /api/connections/${id(1)}`, ADD]);
      await form.getByRole('button', { name: 'Sluiten', exact: true }).tap(); // common.close

      // ONE ROW IN THE LIST.
      const rows = page.getByRole('listitem').filter({ hasText: 'anna@example.org' });
      await expect.poll(() => rows.count(), { timeout: 10_000 }).toBe(1);

      // *VERWIJDEREN* ASKS FIRST, with two answers of one size. A no changes nothing.
      const del = rows.getByRole('button', { name: 'Verwijderen', exact: true }); // connections.delete
      await del.tap();
      const question = page.getByRole('group', {
        name: 'anna@example.org verwijderen? De opgeslagen aanmelding wordt hier verwijderd, en de toegang bij de aanbieder wordt ingetrokken waar dat kan.', // connections.delete.question
      });
      await question.waitFor({ timeout: 5_000 });
      const no = question.getByRole('button', { name: 'Nee, niet verwijderen', exact: true }); // connections.delete.no
      const yes = question.getByRole('button', { name: 'Ja, verwijderen', exact: true }); // connections.delete.yes
      const [noBox, yesBox] = [(await no.boundingBox())!, (await yes.boundingBox())!];
      expect([Math.round(yesBox.width), Math.round(yesBox.height)], 'the two answers differ in size').toEqual([
        Math.round(noBox.width),
        Math.round(noBox.height),
      ]);
      expect(noBox.height, 'an answer is lower than a finger needs').toBeGreaterThanOrEqual(44);
      await expectItFitsAPhone(page, 'the question before an account is deleted');
      await no.tap();
      await question.waitFor({ state: 'detached', timeout: 5_000 });
      expect(await rows.count()).toBe(1);
      expect(calls().filter((k) => k.startsWith('DELETE')).length, 'a no deleted the account').toBe(1);

      // A yes deletes it, and the page says so.
      await del.tap();
      await yes.tap();
      await expect.poll(() => rows.count(), { timeout: 10_000 }).toBe(0);
      expect(calls().at(-1)).toBe(`DELETE /api/connections/${id(2)}`);
      expect(await page.getByRole('status').filter({ hasText: 'anna@example.org' }).innerText()).toContain('verwijderd.'); // connections.removed.done

      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'three traps on the Accounts page, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
      if (listBefore === undefined) delete FIXTURES[LIST];
      else FIXTURES[LIST] = listBefore;
    }
  });
});

/**
 * START A MIGRATION REMEMBERS, ON A PHONE, IN DUTCH (workplan 0189 T13 and
 * T20; the review of 2026-12-27, F13).
 *
 * The step and every answer lived in the page's memory. A reload on the third
 * screen showed the first one again, empty, and the phone's own Back left for
 * Migrations without a question. On a phone the system's Back is the way back.
 *
 * The unit tests hold the history's entries and what the tab keeps. What only
 * a browser has is a reload and a Back of its own: the page is fetched and
 * begun again, and its history entries and the tab's storage are the
 * browser's. So this walks to the third screen, reloads, goes back, and on the
 * fourth screen types a password and reloads again.
 */
describe('Start a migration remembers, on a phone, in Dutch (0189 T13)', () => {
  it('a reload stays on its screen with the answers, the browser’s Back goes one screen back, and no password is kept', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, { ...added, 'GET /api/connections': { connections: [] } });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const { page } = l;
      const next = () => page.getByRole('button', { name: 'Volgende', exact: true }).click();
      const screenIs = (name: string) => page.getByRole('heading', { level: 2, name }).waitFor({ timeout: 10_000 });
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next();
      // *Een andere mailaanbieder*: a card with a password, for the fourth screen.
      await page.getByRole('checkbox', { name: /^Een andere mailaanbieder/ }).check(); // start.from.otherMail
      await next();
      await screenIs('Wat wilt u migreren?'); // start.what.heading
      expect(new URL(page.url()).searchParams.get('step')).toBe('what');

      // A RELOAD STAYS ON THE THIRD SCREEN, with what was answered before it.
      await page.reload();
      await screenIs('Wat wilt u migreren?');
      await page.getByText('Stap 3 van 6').waitFor({ timeout: 10_000 }); // start.step
      expect(new URL(page.url()).searchParams.get('person'), 'the person left the address').toBe(PERSON);

      // THE BROWSER'S BACK GOES ONE SCREEN BACK, and the tick of that screen is still there.
      await page.goBack();
      await screenIs('Welk account verlaat of migreert u?'); // start.from.heading
      expect(await page.getByRole('checkbox', { name: /^Een andere mailaanbieder/ }).isChecked()).toBe(true);
      await page.goBack();
      await screenIs('Voor wie?'); // start.who.heading
      expect(await page.getByRole('radio', { name: 'Anna', exact: true }).isChecked()).toBe(true);
      await page.goForward();
      await page.goForward();
      await screenIs('Wat wilt u migreren?');

      // NO PASSWORD IS KEPT. The server and the address come back after a reload, and the password box is empty.
      await next();
      await screenIs('Uw accounts verbinden'); // start.connect.heading
      await page.getByLabel(/^Host/).fill('imap.example.org');
      await page.getByLabel(/^Gebruikersnaam/).fill('anna@example.org');
      await page.getByLabel(/^Wachtwoord/).fill(TYPED_IN_THE_BOX);
      const kept = await page.evaluate(() => JSON.stringify({ ...window.sessionStorage, ...window.localStorage }));
      expect(kept).toContain('imap.example.org');
      expect(kept, 'the browser keeps the password').not.toContain(TYPED_IN_THE_BOX);
      await page.reload();
      await screenIs('Uw accounts verbinden');
      expect(await page.getByLabel(/^Host/).inputValue()).toBe('imap.example.org');
      expect(await page.getByLabel(/^Gebruikersnaam/).inputValue()).toBe('anna@example.org');
      expect(await page.getByLabel(/^Wachtwoord/).inputValue()).toBe('');
      expect(page.url()).not.toContain(TYPED_IN_THE_BOX);
      await expectItFitsAPhone(page, 'Connect your accounts after a reload');

      // A FRESH ARRIVAL BEGINS AT THE FIRST SCREEN: the address typed in the bar, with a screen named in it.
      await page.goto(`${BASE}/start?step=connect`);
      await screenIs('Voor wie?');
      expect(new URL(page.url()).searchParams.get('step')).toBeNull();

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Start a migration that remembers, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  /** What was typed is for whoever typed it (T18, F31; the owner, 2026-12-29). By the menu, with the keyboard. */
  it('and a sign-out forgets it all, so the next person at the computer finds no address', async () => {
    const END = 'GET /api/session/end';
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, {
      ...added,
      'GET /api/connections': { connections: [] },
      // As the API answers it where there is no address of a sign-in service to go to.
      [END]: new Answer(303, {
        location: '/login',
        'set-cookie': `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`,
      }),
    });
    try {
      const { page } = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const next = () => page.getByRole('button', { name: 'Volgende', exact: true }).click();
      await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
      await next();
      await page.getByRole('checkbox', { name: /^Een andere mailaanbieder/ }).check(); // start.from.otherMail
      await next();
      await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });
      await next();
      await page.getByLabel(/^Gebruikersnaam/).fill('anna@example.org');
      const kept = () => page.evaluate(() => JSON.stringify({ ...window.sessionStorage, ...window.localStorage }));
      expect(await kept(), 'the case itself: the tab keeps what is typed').toContain('anna@example.org');

      await page.getByRole('button', { name: 'Menu', exact: true }).focus();
      await page.keyboard.press('Enter');
      const signOut = page.getByRole('button', { name: 'Afmelden', exact: true }); // nav.signOut
      await signOut.waitFor({ timeout: 10_000 });
      await signOut.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL((u) => u.pathname === '/login', { timeout: 15_000 });
      await page.waitForSelector('#token', { state: 'attached' });
      expect(await kept(), 'the browser still keeps an address after the sign-out').not.toContain('@');
      expect(await kept()).not.toContain('ownpace.start');
      await page.close();
    } finally {
      for (const key of [...Object.keys(added), END]) delete FIXTURES[key];
    }
  });
});

/**
 * GOOGLE DOCS ON THE WAY THROUGH *START A MIGRATION*, ON A PHONE, IN DUTCH
 * (workplan 0189 T13, finding F14). The third screen starts each kind of
 * Google's own documents on a format that can be edited (the owner,
 * 2026-12-27), where it started on *Laten staan*. And the last screen, whose
 * count says *Kies er een die wel zou passen*, now has the chooser under that
 * sentence: it stood over a tick-box alone, three screens after the choice
 * and with no way back. The unit tests hold what is sent and when the count
 * is taken again. What only a browser shows is the walk itself: the selects
 * as a phone draws them, the last screen with four more of them on it, and a
 * save that the page's own count follows.
 *
 * AND THE FORMAT IS ALWAYS SAID (the owner, 2026-12-28). With each kind on a
 * format the count names nothing, and the last screen named no format at all.
 * The second walk presses on at the third screen without a choice, and holds
 * what the last screen then says: each kind's format in a sentence, one press
 * under it that opens the same chooser, and a change that is saved and counted
 * again.
 */
describe('Google Docs through Start a migration, on a phone, in Dutch (0189 T13, F14)', () => {
  const EVERY_KIND_OFFICE = { document: 'export-office', spreadsheet: 'export-office', presentation: 'export-office', drawing: 'export-office' };
  const now = Date.now();
  const at = (seconds: number) => new Date(now + seconds * 1000).toISOString();

  /**
   * A Drive migration as the flow makes it, with the formats it holds, the
   * count that answers first, and the door that saves a format. The count
   * that follows a save names nothing.
   */
  function driveFixtures(policies: Record<string, string>, firstCountNames?: Record<string, number>) {
    const { NEW, added } = startFlowFixtures();
    const detail = {
      ...(added[`GET /api/migrations/${NEW}`] as Record<string, unknown>),
      name: 'Anna — Google Drive naar Nextcloud',
      // The source connection's kind, as the detail route answers it.
      sourceType: 'google_drive',
      targetType: 'nextcloud',
      syncConfig: { domains: ['file'], schedule: '0 2 * * *' },
      sourceConfig: { nativeFilePolicies: policies },
      updatedAt: at(0),
    };
    const counted = (seconds: number, refusedNative?: Record<string, number>) => ({
      mappingId: NEW,
      discovered: true,
      domains: [
        {
          domain: 'file',
          collections: 40,
          items: 1900,
          bytes: 1_200_000_000,
          discoveredAt: at(seconds),
          ...(refusedNative === undefined ? {} : { refusedNative }),
        },
      ],
    });
    const DISCOVERY = `GET /api/migrations/${NEW}/discovery`;
    const SAVE = `PUT /api/migrations/${NEW}`;
    Object.assign(added, {
      'GET /api/connections': {
        connections: [
          { id: 'c0000000-0000-4000-8000-000000000001', role: 'source', kind: 'google_drive', displayName: 'Anna Drive', status: 'connected', createdAt: at(0), usedByMigrations: 0, knownValues: { username: 'anna@gmail.com' } },
          { id: 'c0000000-0000-4000-8000-000000000002', role: 'target', kind: 'nextcloud', displayName: 'Anna Nextcloud', status: 'connected', createdAt: at(0), usedByMigrations: 0, knownValues: { url: 'https://cloud.example.org', username: 'anna' } },
        ],
      },
      // The create door echoes the wizard's own word for the card. The detail route says the connection's kind.
      'POST /api/migrations': new FromBody(() => ({ ...detail, sourceType: 'google-drive' })),
      [`GET /api/migrations/${NEW}`]: detail,
      [DISCOVERY]: counted(60, firstCountNames),
      // The save answers as the door does, and the count that follows it names nothing.
      [SAVE]: new FromBody((sent) => {
        FIXTURES[DISCOVERY] = counted(180);
        return new Answer(200, {}, { id: NEW, ...(sent as object), updatedAt: at(120) });
      }),
      [`GET /api/migrations/${NEW}/destination-space`]: {
        pools: [
          {
            pool: 'cloud.example.org',
            destination: 'cloud.example.org',
            dataTypes: ['file'],
            needBytes: 1_200_000_000,
            capacity: { known: true, freeBytes: 20_000_000_000, totalBytes: 25_000_000_000, pool: 'cloud.example.org' },
          },
        ],
      },
    });
    return { added, SAVE };
  }

  /**
   * The walk from the first screen to the last, with only the files of the
   * Google account. `atTheChooser` is handed the third screen's chooser, each
   * kind on the format the flow starts it on.
   */
  async function walkToTheLastScreen(page: Page, atTheChooser: (chooser: Locator) => Promise<void>): Promise<void> {
    const next = (name: string) => page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('radio', { name: 'Anna', exact: true }).waitFor({ timeout: 15_000 });
    await next('Volgende');
    await page.getByRole('checkbox', { name: /^Google/ }).first().check({ timeout: 10_000 });
    await next('Volgende');
    await page.getByRole('heading', { level: 2, name: 'Wat wilt u migreren?' }).waitFor({ timeout: 10_000 });

    // THE THIRD SCREEN: only the files of this account, and each kind on a format.
    const google = page.getByRole('group', { name: 'Van Google' }); // start.what.from
    for (const kind of ['E-mail', 'Agenda', 'Contacten', /^Taken/]) await google.getByRole('checkbox', { name: kind }).uncheck();
    const chooser = google.getByRole('group', { name: 'Google Documenten, Spreadsheets, Presentaties en Tekeningen' });
    await chooser.getByText('Dit zijn geen bestanden, dus wij maken er bestanden van.').waitFor({ timeout: 10_000 }); // account.nativePolicy.hint
    expect(await chooser.getByLabel('Google Documenten', { exact: true }).inputValue(), 'Docs start on a format').toBe('export-office');
    expect(await chooser.getByLabel('Google Presentaties', { exact: true }).inputValue()).toBe('export-office');
    await chooser.getByText('Alle vier de soorten komen aan als bestanden die u kunt bewerken.').waitFor(); // account.nativePolicy.allEditable
    await atTheChooser(chooser);
    await next('Volgende');
    await page.getByText('Verbonden als anna@gmail.com').first().waitFor({ timeout: 10_000 }); // start.connect.as
    await next('Volgende');
    await page.getByRole('heading', { level: 2, name: 'Waar gaat het naartoe?' }).waitFor({ timeout: 10_000 });
    await next('Klaarzetten');
    // A Google address is one nobody takes along, so the address step asks. Nothing changes here.
    await page.getByRole('heading', { level: 2, name: 'Uw nieuwe adres' }).waitFor({ timeout: 15_000 });
    await page.getByRole('radio', { name: 'Nee, laat het zoals het is', exact: true }).check(); // start.address.no
    await next('Volgende');
    await page.getByRole('heading', { level: 2, name: 'Controleren, dan starten' }).waitFor({ timeout: 15_000 });
  }

  /** Waits until *Starten* can be pressed: the count is in, and nothing asks a tick. */
  const startIsOpen = (page: Page) =>
    page.waitForFunction(
      () => [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Starten' && !b.disabled),
      undefined,
      { timeout: 15_000 },
    );

  it('starts each kind on a format, and the last screen lets a kind left behind be given one', async () => {
    const LEFT = { ...EVERY_KIND_OFFICE, document: 'refuse' };
    // The first count names what the choice of the third screen leaves behind.
    const { added, SAVE } = driveFixtures(LEFT, { document: 412 });
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const { page } = l;
      await walkToTheLastScreen(page, async (chooser) => {
        await expectItFitsAPhone(page, 'What moves, with Google Docs on a format');
        // Somebody chooses to leave the Docs, as they still can.
        await chooser.getByLabel('Google Documenten', { exact: true }).selectOption('refuse');
        await chooser.getByText('Google Documenten blijven staan in Google, elk met naam gemeld.').waitFor(); // account.nativePolicy.leftBehind
      });
      const made = apiBodies.slice(bodiesBefore).find((b) => b.key === 'POST /api/migrations')?.body as {
        sourceConfig: { nativeFilePolicies: unknown };
      };
      expect(made.sourceConfig.nativeFilePolicies, 'what the third screen chose is what the migration is made with').toEqual(LEFT);

      // THE LAST SCREEN: the count names the Docs, and the chooser stands open under it.
      await page.getByText('412 Google Documenten', { exact: false }).first().waitFor({ timeout: 15_000 });
      const tick = page.getByRole('checkbox', { name: /^Ik begrijp dat 412 Google Documenten/ }); // confirm.refusedAck
      await tick.waitFor({ timeout: 10_000 });
      const start = page.getByRole('button', { name: 'Starten', exact: true }); // start.check.start
      expect(await start.isDisabled(), 'Start waits for the tick').toBe(true);
      // The chooser is open where the count says to choose: waited for, since the count lands first.
      await page.locator('[data-format-before-start] > details[open]').waitFor({ timeout: 10_000 });
      const here = page.getByRole('group', { name: 'Google Documenten, Spreadsheets, Presentaties en Tekeningen' });
      expect(await here.getByRole('combobox').count(), 'a box for each kind on the last screen').toBe(4);
      expect(await here.getByLabel('Google Documenten', { exact: true }).inputValue()).toBe('refuse');
      const save = page.getByRole('button', { name: 'Dit formaat opslaan', exact: true }); // settings.exportPolicy.save
      expect(await save.isDisabled(), 'nothing to save before a choice').toBe(true);
      await expectItFitsAPhone(page, 'Check, then start, with the format under the count');

      // A CHOICE, A SAVE, AND THE COUNT AGAIN: no tick is asked, and Start opens.
      await page.getByRole('button', { name: 'Kies voor elke soort een bewerkbaar formaat', exact: true }).click(); // account.nativePolicy.editable
      await save.click();
      await tick.waitFor({ state: 'detached', timeout: 15_000 });
      await startIsOpen(page);
      expect(await page.getByText('412 Google Documenten', { exact: false }).count(), 'the count before the save is gone').toBe(0);
      expect(await here.getByLabel('Google Documenten', { exact: true }).inputValue(), 'what was chosen stays on screen').toBe('export-office');
      const saved = apiBodies.slice(bodiesBefore).find((b) => b.key === SAVE)?.body;
      expect(saved, 'every kind is named in the save').toEqual({ sourceConfig: { nativeFilePolicies: EVERY_KIND_OFFICE } });
      await expectItFitsAPhone(page, 'Check, then start, after the format was saved');

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Google Docs through Start a migration, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  /**
   * THE FORMAT IS ALWAYS SAID (the owner, 2026-12-28). With each kind started
   * on a format, the count names nothing, and the last screen named no format
   * at all: somebody who pressed on at the third screen was not asked again.
   * Now the last screen says what each kind arrives as, with one press that
   * opens the chooser there. It informs and holds nothing back.
   */
  it('says the format on the last screen when nobody chose one, and one press changes it there', async () => {
    const { added, SAVE } = driveFixtures(EVERY_KIND_OFFICE);
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    const bodiesBefore = apiBodies.length;
    try {
      const l = await open(`/start?person=${PERSON}`, { locale: 'nl', phone: true });
      const { page } = l;
      // Nobody touches the chooser on the third screen.
      await walkToTheLastScreen(page, async () => {});
      const made = apiBodies.slice(bodiesBefore).find((b) => b.key === 'POST /api/migrations')?.body as {
        sourceConfig: { nativeFilePolicies: unknown };
      };
      expect(made.sourceConfig.nativeFilePolicies, 'the migration is made with a format for each kind').toEqual(EVERY_KIND_OFFICE);

      // THE LAST SCREEN SAYS IT, FOLDED, AND START WAITS FOR NOTHING OF IT.
      const format = page.locator('[data-format-before-start]');
      const said = () => format.locator('[data-format-in-force] p').allInnerTexts();
      await format.locator('[data-format-in-force]').waitFor({ timeout: 15_000 });
      expect(await said()).toEqual([
        'Google Documenten, Spreadsheets en Presentaties komen aan als Microsoft Office-bestanden (.docx, .xlsx en .pptx).', // confirm.format.office
        'Google Tekeningen komen aan als afbeeldingen (.svg).', // confirm.format.image
      ]);
      // Its own fold and line: the chooser inside folds its reasons too.
      const fold = format.locator('> details');
      const change = fold.locator('> summary');
      expect(await change.innerText()).toBe('Formaat wijzigen'); // confirm.format.change
      expect(await fold.evaluate((el) => (el as HTMLDetailsElement).open), 'the chooser is folded until it is asked for').toBe(false);
      expect((await change.boundingBox())!.height, 'a press a finger finds').toBeGreaterThanOrEqual(44);
      await startIsOpen(page);
      expect(await page.getByRole('checkbox', { name: /^Ik begrijp dat/ }).count(), 'no tick is asked').toBe(0);

      // ONE PRESS OPENS THE ONE CHOOSER THERE, each kind on what the migration holds.
      await change.click();
      const here = page.getByRole('group', { name: 'Google Documenten, Spreadsheets, Presentaties en Tekeningen' });
      await here.getByLabel('Google Documenten', { exact: true }).waitFor({ timeout: 10_000 });
      expect(await here.getByRole('combobox').count(), 'a box for each kind').toBe(4);
      expect(await here.getByLabel('Google Documenten', { exact: true }).inputValue()).toBe('export-office');
      // The boxes say it now, so the sentence is not said twice. Waited for, and
      // not read at once: read at once, this met a browser that had opened the
      // fold and not yet said so to the page (CI, 2026-12-28).
      await format.locator('[data-format-in-force]').waitFor({ state: 'detached', timeout: 10_000 });
      expect(await fold.evaluate((el) => (el as HTMLDetailsElement).open), 'the fold is open').toBe(true);
      const save = page.getByRole('button', { name: 'Dit formaat opslaan', exact: true }); // settings.exportPolicy.save
      expect(await save.isDisabled(), 'nothing to save before a choice').toBe(true);
      await expectItFitsAPhone(page, 'Check, then start, with the chooser opened by a press');

      // A CHANGE IS SAVED AND COUNTED AGAIN, as it was.
      await here.getByLabel('Google Documenten', { exact: true }).selectOption('export-odf');
      await save.click();
      await page.getByRole('status').filter({ hasText: 'Opgeslagen.' }).waitFor({ timeout: 15_000 }); // confirm.format.saved
      await startIsOpen(page);
      const saved = apiBodies.slice(bodiesBefore).find((b) => b.key === SAVE)?.body;
      expect(saved, 'every kind is named in the save').toEqual({
        sourceConfig: { nativeFilePolicies: { ...EVERY_KIND_OFFICE, document: 'export-odf' } },
      });

      // FOLDED AGAIN, THE SENTENCE SAYS WHAT WAS SAVED.
      await change.click();
      await format.locator('[data-format-in-force]').waitFor({ timeout: 10_000 });
      expect(await said()).toEqual([
        'Google Documenten komen aan als OpenDocument-bestanden (.odt).', // confirm.format.odf
        'Google Spreadsheets en Presentaties komen aan als Microsoft Office-bestanden (.xlsx en .pptx).',
        'Google Tekeningen komen aan als afbeeldingen (.svg).',
      ]);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the flow called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the format said on the last screen, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * CONTINUING AFTER A PAUSE, ON A PHONE, IN DUTCH (workplan 0189 T14, finding
 * F18; the owner, 2026-12-27). *Pauzeren* is one press. The way back was a
 * page headed *Controleer en bevestig uw migratie*, with *Start migratie*
 * greyed out until a count was in, fifteen minutes at most. A migration that
 * copied before is now continued at once: the count is still taken and shown,
 * and Start does not wait for it. The unit tests hold the rule and that the
 * first start is as it was. What only a browser shows is the page a paused
 * migration opens on, on a phone, with its count still coming and its button
 * live.
 */
describe('continuing a paused migration, on a phone, in Dutch (0189 T14, F18)', () => {
  it('is headed as a continue, and Start is open while the count is still coming', async () => {
    const { NEW, added } = startFlowFixtures();
    const detail = added[`GET /api/migrations/${NEW}`] as Record<string, unknown>;
    Object.assign(added, {
      // It ran for a while and was paused: 12,450 mails are in the new account.
      [`GET /api/migrations/${NEW}`]: {
        ...detail,
        lastSyncAt: new Date(Date.now() - 86_400_000).toISOString(),
        domainStatus: [
          { domain: 'email', state: 'in_progress', itemsSynced: 12450, itemsFailed: 0, bytesTransferred: 2_100_000_000, itemsRetrying: 0, itemsNeedingDecision: 0 },
        ],
      },
      // The count this page asks for has not landed.
      [`GET /api/migrations/${NEW}/discovery`]: { mappingId: NEW, discovered: false, domains: [] },
    });
    Object.assign(FIXTURES, added);
    const [missesBefore, askedBefore] = [apiMisses.length, apiAsked.length];
    try {
      const l = await open(`/mappings/${NEW}/confirm`, { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('heading', { level: 2, name: 'Verder gaan met deze migratie' }).waitFor({ timeout: 15_000 }); // confirm.titleResume
      await page.getByText('Deze migratie is gepauzeerd. Wat al gekopieerd is, blijft staan.', { exact: false }).waitFor(); // confirm.introResume
      // The count is being taken, and says so.
      await page.getByText('Wij tellen wat er in het oude account staat. Daar verandert niets.').waitFor({ timeout: 10_000 }); // discovery.scanning
      const start = page.getByRole('button', { name: 'Start migratie', exact: true }); // confirm.start
      expect(await start.isEnabled(), 'Start waits for the count on a continue').toBe(true);
      expect(await page.getByText('U kunt starten zodra de inventarisatie binnen is', { exact: false }).count(), 'a line still says Start waits').toBe(0);
      expect(await page.getByRole('heading', { name: 'Controleer en bevestig uw migratie' }).count()).toBe(0);
      await expectItFitsAPhone(page, 'Review and start, as a continue');

      await start.click();
      await page.waitForURL('**/mappings', { timeout: 10_000 });
      expect(apiAsked.slice(askedBefore), 'the press started the migration').toContain(`POST /api/migrations/${NEW}/start`);
      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'continuing a paused migration, on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * DELETIONS AND FAILURES, ROWS FIRST, ON A PHONE, IN DUTCH (workplan 0189 T14,
 * finding F17). *Verwijderd in het oude account* opened with the press for
 * the automatic removal, about 120 words in amber and the press that deletes
 * every row, all before the first row. Keeping had a press per row and
 * deleting had one for all. The unit tests hold the order, that *Behoud alle
 * kopieën* never calls a delete, and the two presses on Failures. What only a
 * browser shows is where the first row stands on a phone, and that nothing
 * moves under a finger between the press that arms a delete and the one that
 * confirms it.
 */
describe('Deletions and Failures, rows first, on a phone, in Dutch (0189 T14, F17)', () => {
  const row = (naturalKeyHash: string, displayName: string, evidence = 'reported') => ({
    naturalKeyHash,
    domain: 'email',
    collection: 'INBOX',
    displayName,
    absentPasses: evidence === 'inferred' ? 3 : 0,
    confirmed: true,
    evidence,
  });

  it('Deletions: the first row is on the first screen, keeping is one press, and an armed delete stays where it is', async () => {
    const QUEUE = `GET /api/migrations/${MAPPING}/deletions`;
    const FLAG = `GET /api/migrations/${MAPPING}/apply-deletions`;
    const KEEP_ALL = `POST /api/migrations/${MAPPING}/deletions`;
    const three = [row('a'.repeat(64), 'Factuur maart'), row('b'.repeat(64), 'Factuur april'), row('c'.repeat(64), 'Nieuwsbrief', 'inferred')];
    const list = (confirmed: unknown[], acknowledged: unknown[]) => ({
      [MAPPING]: {
        migrationStatus: 'active',
        afterCutover: [],
        confirmed,
        watching: [],
        acknowledged,
        whatThisMeans: DELETIONS_MEANING,
        howToResolve: DELETION_GUIDANCE,
        earlierExports: { waiting: [], kept: [] },
      },
    });
    FIXTURES[QUEUE] = list(three, []);
    FIXTURES[FLAG] = { autoApplyRelocations: false, source: 'mapping' };
    // The door's own answer (0164 T6). From then on the list is read with all three decided.
    FIXTURES[KEEP_ALL] = new FromBody(() => {
      FIXTURES[QUEUE] = list([], three.map((r) => ({ ...r, decided: 'kept' })));
      return new Answer(200, {}, { status: 'ok', action: 'keep', matched: 3, ...decisionEffectFields(deletionsKeptEffect(3)) });
    });
    const [missesBefore, askedBefore, sentBefore] = [apiMisses.length, apiAsked.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/deletions`, { locale: 'nl', phone: true });
      const { page } = l;
      // A row names its item and, in small type after it, its folder.
      const first = page.getByRole('listitem').filter({ hasText: 'Factuur maart' });
      await first.waitFor({ timeout: 15_000 });
      await page.getByText('Niets doen is veilig. De kopie blijft staan.', { exact: true }).waitFor(); // deletions.safe
      const keepAll = page.getByRole('button', { name: 'Behoud alle kopieën (3)', exact: true }); // deletions.keepAll
      await keepAll.waitFor({ timeout: 10_000 });

      // THE FIRST ROW IS ON THE FIRST SCREEN, with the page at its top.
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      const height = await page.evaluate(() => window.innerHeight);
      const top = (await first.boundingBox())!.y;
      expect(top, `the first row starts ${Math.round(top)} px down a screen of ${height}`).toBeLessThan(height);
      // And every press that deletes stands under the press that keeps.
      const keepAllAt = (await keepAll.boundingBox())!.y;
      for (const name of ['Verwijder het hier ook', 'Verwijder deze allemaal hier ook', 'Automatisch verwijderen inschakelen']) {
        const press = page.getByRole('button', { name, exact: true }).first();
        await press.scrollIntoViewIfNeeded();
        const at = (await press.boundingBox())!.y + (await page.evaluate(() => window.scrollY));
        expect(at, `${name} stands above Behoud alle kopieën`).toBeGreaterThan(keepAllAt);
      }
      await page.evaluate(() => window.scrollTo(0, 0));

      // WHAT A DELETE DOES IS FOLDED, and the press that arms a delete opens it without moving that press.
      const fold = page.locator('details', { has: page.getByText('Wat verwijderen doet', { exact: true }) }); // deletions.whatADeleteDoes
      expect(await fold.getAttribute('open'), 'the long text is closed until a delete is pressed').toBeNull();
      const del = page.getByRole('button', { name: 'Verwijder het hier ook', exact: true }).first(); // deletions.apply
      await del.scrollIntoViewIfNeeded();
      const before = (await del.boundingBox())!;
      await del.click();
      const armed = page.getByRole('button', { name: 'Bevestig verwijderen', exact: true }); // deletions.applyArmed
      await armed.waitFor({ timeout: 5_000 });
      const after = (await armed.boundingBox())!;
      expect(Math.abs(after.y - before.y), 'the armed press moved under the finger').toBeLessThan(1);
      expect(await fold.getAttribute('open'), 'the press on a delete opened what a delete does').not.toBeNull();
      expect(apiAsked.slice(askedBefore).filter((k) => k.startsWith('POST') && k.includes('/deletions')), 'arming a delete ordered nothing').toEqual([]);
      await expectItFitsAPhone(page, 'Deletions, rows first, with what a delete does open');

      // ONE PRESS KEEPS ALL THREE, in one request that names them (0164 T6), and the list is read again once.
      const readBefore = apiAsked.filter((k) => k === QUEUE).length;
      await keepAll.click();
      await page.getByRole('heading', { name: /^Al besloten\s*\(3\)/ }).waitFor({ timeout: 10_000 }); // queue.alreadyDecided
      expect(apiBodies.slice(sentBefore)).toEqual([
        { key: KEEP_ALL, body: { action: 'keep', naturalKeyHashes: three.map((r) => r.naturalKeyHash) } },
      ]);
      expect(apiAsked.slice(askedBefore).filter((k) => k.startsWith('POST') && k.includes('/deletions'))).toEqual([KEEP_ALL]);
      expect(apiAsked.filter((k) => k === QUEUE).length - readBefore, 'the list is read again once').toBe(1);
      expect(await keepAll.count(), 'nothing is left to keep').toBe(0);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Deletions, rows first, on a phone');
      await page.close();
    } finally {
      delete FIXTURES[QUEUE];
      delete FIXTURES[FLAG];
      delete FIXTURES[KEEP_ALL];
    }
  });

  /**
   * *MOVED* HAS THE SAME PRESS (workplan 0164 T6). A folder that got another
   * name is a row here for each file in it, and each of them asked for a press
   * of its own. The unit tests hold 1,201 rows and a refusal half way. What
   * only a browser shows is the press and its line above the first row on a
   * phone, and where the keyboard is once the press has gone.
   */
  it('Moves: one press leaves them all where they are, and the keyboard is on the list’s heading after it (0164 T6)', async () => {
    const QUEUE = `GET /api/migrations/${MAPPING}/moves`;
    const LEAVE_ALL = `POST /api/migrations/${MAPPING}/moves`;
    const rows = ['strand.jpg', 'duinen.jpg', 'haven.jpg'].map((displayName, i) => ({
      naturalKeyHash: String(i + 1).repeat(64),
      domain: 'file',
      from: 'Foto',
      to: 'Foto 2026',
      displayName,
      toDisplayName: displayName,
      toNaturalKeyHash: String(i + 4).repeat(64),
      recordedAt: new Date(Date.now() - 86_400_000).toISOString(),
    }));
    const list = (open: unknown[], acknowledged: unknown[]) => ({
      [MAPPING]: { migrationStatus: 'active', afterCutover: [], open, acknowledged, whatThisMeans: MOVES_MEANING, howToResolve: MOVE_GUIDANCE },
    });
    FIXTURES[QUEUE] = list(rows, []);
    FIXTURES[LEAVE_ALL] = new FromBody(() => {
      FIXTURES[QUEUE] = list([], rows.map((r) => ({ ...r, decided: 'kept' })));
      return new Answer(200, {}, { status: 'ok', action: 'keep', matched: 3, ...decisionEffectFields(movesKeptEffect(3)) });
    });
    const [missesBefore, sentBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/moves`, { locale: 'nl', phone: true });
      const { page } = l;
      const leaveAll = page.getByRole('button', { name: 'Laat alles staan (3)', exact: true }); // moves.keepAll
      await leaveAll.waitFor({ timeout: 15_000 });
      // moves.safe.files
      const line = page.getByText('Laat u er een staan, dan verdwijnt er niets. De oude en de nieuwe kopie blijven allebei.', { exact: true });
      const [lineAt, pressAt, rowAt] = [
        (await line.boundingBox())!.y,
        (await leaveAll.boundingBox())!.y,
        (await page.getByRole('listitem').filter({ hasText: 'strand.jpg' }).boundingBox())!.y,
      ];
      expect(lineAt).toBeLessThan(pressAt);
      expect(pressAt).toBeLessThan(rowAt);
      await expectItFitsAPhone(page, 'Moves, with one press for all of them');

      await leaveAll.focus();
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name: /^Al besloten\s*\(3\)/ }).waitFor({ timeout: 10_000 }); // queue.alreadyDecided
      expect(apiBodies.slice(sentBefore)).toEqual([
        { key: LEAVE_ALL, body: { action: 'keep', naturalKeyHashes: rows.map((r) => r.naturalKeyHash) } },
      ]);
      const heading = page.getByRole('heading', { name: /^Wacht op u\s*\(0\)/ }); // queue.waitingOnYou
      await expect.poll(() => heading.evaluate((el) => el === document.activeElement), { timeout: 5_000 }).toBe(true);
      expect(await leaveAll.count()).toBe(0);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Moves, all left where they are, on a phone');
      await page.close();
    } finally {
      delete FIXTURES[QUEUE];
      delete FIXTURES[LEAVE_ALL];
    }
  });

  /**
   * AND ONE PRESS REMOVES ALL OLD COPIES (workplan 0058 T31). An order that the
   * migration's passes carry out, so the page says how far it is. The unit tests
   * hold what is sent and every way in which it ends. What only a browser shows
   * is the question on a phone, a real double click that is no answer, and the
   * keyboard from the press to the line that says what became of it.
   */
  it('Moves: one press removes all old copies, asks first, and says how far it is and what came of it (0058 T31)', async () => {
    const QUEUE = `GET /api/migrations/${MAPPING}/moves`;
    const DOOR = `/api/migrations/${MAPPING}/moves/old-copies`;
    const rows = ['strand.jpg', 'duinen.jpg', 'haven.jpg'].map((displayName, i) => ({
      naturalKeyHash: String(i + 1).repeat(64),
      domain: 'file',
      // The folder as its two copies stand in: one name, in other capitals.
      from: '2016/foto’s',
      to: '2016/Foto’s',
      displayName,
      toDisplayName: displayName,
      toNaturalKeyHash: String(i + 4).repeat(64),
      recordedAt: `2027-01-01T08:00:0${i}.000Z`,
      sameFile: true,
    }));
    const order = (more: object) => ({ orderedAt: '2027-01-02T10:00:00.000Z', count: 3, removed: 0, stayed: [], state: 'going', ...more });
    const list = (open: unknown[], oldCopies?: unknown) => ({
      [MAPPING]: { migrationStatus: 'active', afterCutover: [], open, acknowledged: [], whatThisMeans: MOVES_MEANING, howToResolve: MOVE_GUIDANCE, ...(oldCopies ? { oldCopies } : {}) },
    });
    FIXTURES[QUEUE] = list(rows);
    FIXTURES[`POST ${DOOR}`] = new FromBody(() => {
      FIXTURES[`GET ${DOOR}`] = { oldCopies: order({ removed: 1 }) };
      return new Answer(202, {}, { oldCopies: order({}) });
    });
    const [missesBefore, sentBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}/moves`, { locale: 'nl', phone: true });
      const { page } = l;
      const press = page.getByRole('button', { name: 'Verwijder alle oude kopieën (3)', exact: true }); // moves.removeAll
      await press.waitFor({ timeout: 15_000 });
      // moves.capitals.many
      await page.getByText(/^Bij 3 hiervan verschillen alleen hoofdletters/).waitFor({ timeout: 5_000 });
      const first = page.getByRole('listitem').filter({ hasText: 'strand.jpg' });
      expect(await first.innerText()).toContain('/2016/foto’s/strand.jpg');
      expect(await first.innerText()).toContain('/2016/Foto’s/strand.jpg');
      await expectItFitsAPhone(page, 'Moves, with one press for all old copies');

      await press.focus();
      await page.keyboard.press('Enter');
      const question = page.getByRole('alertdialog', { name: 'Deze 3 oude kopieën verwijderen in het nieuwe account?' }); // moves.removeAll.question
      await question.waitFor({ timeout: 5_000 });
      const no = question.getByRole('button', { name: 'Annuleren' }); // moves.removeAll.no
      await expect.poll(() => no.evaluate((el) => el === document.activeElement), { timeout: 5_000 }).toBe(true);
      await expectItFitsAPhone(page, 'the question before all old copies are removed');
      const yes = question.getByRole('button', { name: 'Verwijder 3' }); // moves.removeAll.yes
      await yes.dblclick();
      expect(await question.count(), 'a double click answered the question').toBe(1);
      expect(apiBodies.slice(sentBefore)).toEqual([]);
      await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
      await yes.focus();
      await page.keyboard.press('Enter');

      const said = page.locator('[data-old-copies] [role="status"]');
      await page.getByText('Ownpace verwijdert de oude kopieën in het nieuwe account.').waitFor({ timeout: 10_000 }); // moves.removeAll.going
      await expect.poll(() => said.evaluate((el) => el === document.activeElement), { timeout: 5_000 }).toBe(true);
      expect(apiBodies.slice(sentBefore)).toEqual([{ key: `POST ${DOOR}`, body: { count: 3, upTo: '2027-01-01T08:00:02.000Z' } }]);
      await page.getByText('Tot nu toe 1 van de 3.', { exact: true }).waitFor({ timeout: 10_000 }); // moves.removeAll.soFar
      expect(await first.getByRole('button').count(), 'a row has a button while they are being removed').toBe(0);
      await expectItFitsAPhone(page, 'Moves, while the old copies are being removed');

      const ended = order({ removed: 2, state: 'done', endedAt: '2027-01-02T10:09:00.000Z', stayed: [{ code: 'edited_on_target', count: 1 }] });
      FIXTURES[QUEUE] = list(rows.slice(2), ended);
      FIXTURES[`GET ${DOOR}`] = { oldCopies: ended };
      await page.getByText('2 oude kopieën zijn verwijderd in het nieuwe account.').waitFor({ timeout: 10_000 }); // moves.removeAll.removed.many
      await page.getByRole('heading', { name: /^Wacht op u\s*\(1\)/ }).waitFor({ timeout: 10_000 }); // queue.waitingOnYou
      expect(await l.text()).toContain('1 oude kopie is blijven staan:'); // moves.removeAll.left.one
      await expectItFitsAPhone(page, 'Moves, after the old copies were removed');

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Moves, all old copies removed, on a phone');
      await page.close();
    } finally {
      for (const key of [QUEUE, `GET ${DOOR}`, `POST ${DOOR}`]) delete FIXTURES[key];
    }
  });

  /**
   * BEGIN OPNIEUW (workplan 0190 T7), the whole story on a phone and by the keyboard: the kinds, the count, the number that somebody confirms,
   * how far it is, and what came of it with the folders it asks about. The unit tests hold what is sent and every reason in both languages.
   * What only a browser shows is a table and long names at a phone's width, the focus that goes along at each step, and a real double click.
   */
  it('Begin opnieuw: counted first, confirmed with the number, and what came of it, with a keyboard (0190 T7)', async () => {
    const HUB = `GET /api/migrations/${MAPPING}`;
    const DOOR = `/api/migrations/${MAPPING}/start-over`;
    const PROGRESS = 'GET /api/migrations/progress';
    const was = { [HUB]: FIXTURES[HUB], [PROGRESS]: FIXTURES[PROGRESS], [`GET ${DOOR}`]: FIXTURES[`GET ${DOOR}`] };
    const offered = { ok: true, kinds: ['email', 'calendar', 'file'] };
    const ordered = { orderedAt: '2027-01-02T10:00:00.000Z', kinds: ['email', 'calendar', 'file'] };
    const long = 'Notulen_van_de_vergadering_over_de_verbouwing_van_het_clubhuis_definitief_versie_3.odt';
    const counted = {
      at: '2027-01-02T10:05:00.000Z',
      goes: 1204,
      kinds: [
        { domain: 'email', goes: 1180, forGood: 0, alreadyGone: 2, stays: [{ why: 'only_copy', count: 102, names: ['Offerte dak', 'Foto’s van zaterdag'] }] },
        { domain: 'calendar', goes: 20, forGood: 20, alreadyGone: 0, stays: [{ why: 'guests', count: 3, names: ['Overleg bestuur'] }] },
        { domain: 'file', goes: 4, forGood: 0, alreadyGone: 0, stays: [{ why: 'changed_there', count: 1, names: [long] }] },
      ],
    };
    const says = (startOver: object, more: object = {}) => ({ startOver: { ...ordered, ...startOver }, offered, ...more });
    const now = (answer: object) => {
      FIXTURES[`GET ${DOOR}`] = answer;
      return answer;
    };
    const paused = { ...(was[HUB] as object), status: 'paused' };
    now({ offered });
    FIXTURES[`POST ${DOOR}`] = new FromBody(() => {
      FIXTURES[HUB] = paused;
      return new Answer(202, {}, now(says({ state: 'counting' })));
    });
    FIXTURES[`POST ${DOOR}/confirm`] = new FromBody(() => new Answer(202, {}, now(says({ state: 'removing', counted, removed: { goes: 0, places: 0, kinds: [] } }))));
    const places = [{ domain: 'calendar', id: 'c-1', name: 'Werk' }, { domain: 'file', id: long, name: long }];
    const gone = { goes: 1203, places: 1, kinds: counted.kinds };
    FIXTURES[`POST ${DOOR}/places`] = new FromBody(() => new Answer(202, {}, now(says({ state: 'ended', counted, removed: gone, endedAt: '2027-01-02T11:00:00.000Z' }, { isADraft: true }))));
    const [missesBefore, sentBefore] = [apiMisses.length, apiBodies.length];
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      const panel = page.locator('#start-over');
      const line = panel.locator('> div [role="status"]').first();
      const hasTheFocus = (what: string, it: typeof line) =>
        expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000, message: `${what} has no focus` }).toBe(true);
      const button = (name: string) => panel.getByRole('button', { name, exact: true });

      await button('Begin opnieuw').waitFor({ timeout: 15_000 }); // startOver.open
      await expectItFitsAPhone(page, 'a migration that can start over');
      await button('Begin opnieuw').focus();
      await page.keyboard.press('Enter');
      const choose = panel.getByRole('group', { name: 'Wat moet er weg uit het nieuwe account?' }); // startOver.choose
      await choose.waitFor({ timeout: 5_000 });
      expect(await choose.getByRole('checkbox').evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).checked))).toEqual([true, true, true]);
      await expectItFitsAPhone(page, 'what goes when a migration starts over');
      expect(apiBodies.slice(sentBefore)).toEqual([]);
      await button('Tel wat er weg kan').focus(); // startOver.choose.count
      await page.keyboard.press('Enter');

      await panel.getByText('De telling is nog niet klaar.').waitFor({ timeout: 10_000 }); // startOver.counting
      await hasTheFocus('the line that says it is counting', line);
      // The page's own way to start went, and says why.
      await page.getByText('Deze migratie begint opnieuw en kopieert nu niets.').waitFor({ timeout: 10_000 }); // startOver.stands
      expect(await page.getByRole('link', { name: 'Controleer en start' }).count(), 'a start that is refused is offered').toBe(0);

      now(says({ state: 'counted', counted, shared: { things: 2, people: 5 } }));
      await panel.getByText('Er kunnen 1.204 items weg uit het nieuwe account.').waitFor({ timeout: 10_000 }); // startOver.counted.many
      for (const fold of await panel.locator('summary').all()) await fold.click();
      await panel.getByText('en nog 100').waitFor({ timeout: 5_000 }); // startOver.names.more
      expect(await panel.getByRole('rowheader').allInnerTexts()).toEqual(['E-mail\nnaar de prullenbak', 'Agenda\nvoorgoed weg', 'Bestanden\nnaar de prullenbak']); // startOver.toTheBin, .forGood
      await expectItFitsAPhone(page, 'the count of a migration that starts over, with its names');
      await button('Verwijder 1.204 items').focus(); // startOver.remove.many
      await page.keyboard.press('Enter');
      const question = page.getByRole('alertdialog', { name: '1.204 items verwijderen uit het nieuwe account?' }); // startOver.question.many
      await question.waitFor({ timeout: 5_000 });
      await hasTheFocus('Cancel', question.getByRole('button', { name: 'Annuleren' }));
      await expectItFitsAPhone(page, 'the question before the copies are removed');
      const yes = question.getByRole('button', { name: 'Verwijder 1.204 items' });
      await yes.dblclick();
      expect(await question.count(), 'a double click answered the question').toBe(1);
      expect(apiBodies.slice(sentBefore).map(({ key }) => key)).toEqual([`POST ${DOOR}`]);
      await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
      await yes.focus();
      await page.keyboard.press('Enter');

      await panel.getByText('Het is bevestigd. De kopieën gaan een voor een weg.').waitFor({ timeout: 10_000 }); // startOver.removing
      expect(await line.innerText()).toContain("Daarna gaan de lege mappen en agenda's weg die Ownpace heeft gemaakt. U kunt deze pagina sluiten."); // startOver.canClose
      await hasTheFocus('the line that says it is removing', line);
      now(says({ state: 'removing', counted, removed: { goes: 310, places: 0, kinds: [] } }));
      await panel.getByText('310 van 1.204 weg.').waitFor({ timeout: 10_000 }); // startOver.removing.soFar
      await button('Stoppen').waitFor({ timeout: 5_000 });
      await expectItFitsAPhone(page, 'a migration while its copies are removed');

      now(says({ state: 'ended', counted, removed: gone, places, morePlaces: { file: 1200 }, endedAt: '2027-01-02T11:00:00.000Z' }, { isADraft: true }));
      await panel.getByText('Er zijn 1.203 items verwijderd uit het nieuwe account.').waitFor({ timeout: 10_000 }); // startOver.removed.many
      expect(await line.innerText()).toContain('De migratie staat weer aan het begin.'); // startOver.draft
      const asked = panel.getByRole('group', { name: "Mogen deze lege agenda's en mappen ook weg?" }); // startOver.places.question
      // The first one is for all of them.
      expect(await asked.getByRole('checkbox').evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).checked))).toEqual([false, false, false]);
      expect(await asked.innerText()).toContain('Er zijn er nog meer, die niet in deze lijst staan: Bestanden (1.200).'); // startOver.places.more
      await expectItFitsAPhone(page, 'what came of starting over, and the folders it asks about');
      await asked.getByRole('checkbox', { name: /^Werk/ }).focus();
      await page.keyboard.press('Space');
      await asked.getByRole('button', { name: 'Verwijder deze ene' }).focus(); // startOver.places.remove.one
      await page.keyboard.press('Enter');
      await asked.waitFor({ state: 'detached', timeout: 10_000 });
      await hasTheFocus('the line that says what came of it', line);

      expect(apiBodies.slice(sentBefore)).toEqual([
        { key: `POST ${DOOR}`, body: { kinds: ['email', 'calendar', 'file'] } },
        { key: `POST ${DOOR}/confirm`, body: { countedAt: counted.at, goes: 1204 } },
        { key: `POST ${DOOR}/places`, body: { which: [{ domain: 'calendar', id: 'c-1' }] } },
      ]);
      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'a migration that starts over, on a phone');
      await page.close();
    } finally {
      for (const key of [`POST ${DOOR}`, `POST ${DOOR}/confirm`, `POST ${DOOR}/places`]) delete FIXTURES[key];
      Object.assign(FIXTURES, was);
    }
  });

  /**
   * A ROW'S ANSWER IS SAID, AND FOCUS STAYS IN THE LIST (workplan 0189 T17,
   * finding F35). A press on a row took its buttons away and drew what it did
   * in their place. Focus was on a button that went, so it fell to the top of
   * the page, and somebody who works through a list with a keyboard started
   * from the top after every row. Here a keyboard keeps a copy: the row's own
   * line says what the press did, and focus is on the next row's buttons,
   * which a screen reader names after their item. It is still there once the
   * list was read again and the row went down the page.
   */
  it('Deletions, with a keyboard: a keep says what it did, and focus goes on to the next row (0189 T17, F35)', async () => {
    const QUEUE = `GET /api/migrations/${MAPPING}/deletions`;
    const FLAG = `GET /api/migrations/${MAPPING}/apply-deletions`;
    const [march, april] = [row('a'.repeat(64), 'Factuur maart'), row('b'.repeat(64), 'Factuur april')];
    const KEEP = `POST /api/migrations/${MAPPING}/deletions/${march.naturalKeyHash}/keep`;
    const list = (confirmed: unknown[], acknowledged: unknown[]) => ({
      [MAPPING]: {
        migrationStatus: 'active',
        afterCutover: [],
        confirmed,
        watching: [],
        acknowledged,
        whatThisMeans: DELETIONS_MEANING,
        howToResolve: DELETION_GUIDANCE,
        earlierExports: { waiting: [], kept: [] },
      },
    });
    FIXTURES[QUEUE] = list([march, april], []);
    FIXTURES[FLAG] = { autoApplyRelocations: false, source: 'mapping' };
    // The door's own answer, in both languages. From then on the list is read without the row.
    FIXTURES[KEEP] = new FromBody(() => {
      FIXTURES[QUEUE] = list([april], [{ ...march, decided: 'kept' }]);
      return new Answer(200, {}, {
        status: 'ok',
        action: 'keep',
        naturalKeyHash: march.naturalKeyHash,
        effect: QUEUE_EFFECTS.deletionKept.en,
        effectNl: QUEUE_EFFECTS.deletionKept.nl,
      });
    });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}/deletions`, { locale: 'nl' });
      const { page } = l;
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });
      // A row's buttons are a group named after its item.
      const buttonsOf = (item: string) => page.getByRole('group', { name: item, exact: true });
      const keep = buttonsOf('Factuur maart').getByRole('button', { name: 'Behoud de kopie', exact: true }); // deletions.keep
      await keep.waitFor({ timeout: 15_000 });
      // A row's line is a status line from its own press on, and not before: a page of rows is not a page of announcements.
      const said = page.getByRole('listitem').getByRole('status');
      expect(await said.count(), 'a row is a status line before anybody pressed').toBe(0);

      // The list is read again after the answer. Held back here, so that the page between the two is looked at.
      let readAgain: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (readAgain = resolve));
      let answered = false;
      await page.route(`**/api/migrations/${MAPPING}/deletions`, async (route) => {
        if (answered) await held;
        await route.continue();
      });
      page.on('response', (response) => {
        if (response.url().endsWith('/keep')) answered = true;
      });

      await keep.focus();
      await page.keyboard.press('Enter');

      // WHAT THE PRESS DID, in the row's own line, which is a status line: a screen reader says it.
      await expect.poll(async () => ((await said.count()) === 1 ? said.innerText() : ''), { timeout: 10_000 }).toBe(QUEUE_EFFECTS.deletionKept.nl);
      expect(await said.evaluate((el) => el.closest('li')!.textContent), 'the line stands in the row that was answered').toContain('Factuur maart');
      // AND FOCUS IS ON THE NEXT ROW'S BUTTONS: the group, so that Enter held down answers nothing.
      await hasFocus(buttonsOf('Factuur april')).toBe(true);
      expect(await page.evaluate(() => document.activeElement?.tagName), 'focus is on a button').not.toBe('BUTTON');
      // A ring shows where the keyboard is.
      expect(
        await buttonsOf('Factuur april').evaluate((el) => getComputedStyle(el).boxShadow !== 'none' || getComputedStyle(el).outlineStyle !== 'none'),
        'the group in focus is drawn as any other',
      ).toBe(true);

      // The list is read again: the row is under *Al beslist*, and focus is where it was.
      readAgain();
      await expect.poll(() => buttonsOf('Factuur maart').count(), { timeout: 10_000 }).toBe(0);
      await hasFocus(buttonsOf('Factuur april')).toBe(true);
      // Tab goes on from there, to that row's first button.
      await page.keyboard.press('Tab');
      await hasFocus(buttonsOf('Factuur april').getByRole('button', { name: 'Behoud de kopie', exact: true })).toBe(true);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Deletions, a keep with a keyboard');
      await page.close();
    } finally {
      delete FIXTURES[QUEUE];
      delete FIXTURES[FLAG];
      delete FIXTURES[KEEP];
    }
  });

  it('Failures: the answer for all rows stands under them, says it cannot be undone, and asks a second press', async () => {
    const QUEUE = `GET /api/migrations/${MAPPING}/failures`;
    const PRESS = `POST /api/migrations/${MAPPING}/failures`;
    const failed = (naturalKeyHash: string, displayName: string) => ({
      naturalKeyHash,
      domain: 'file',
      collection: '/Documenten',
      displayName,
      lastError: 'Drive exports nothing for a Form',
      attempts: 1,
      needsDecision: true,
      parkedAt: new Date().toISOString(),
    });
    FIXTURES[QUEUE] = {
      [MAPPING]: {
        migrationStatus: 'active',
        needsDecision: [failed('d'.repeat(64), 'Enquête zomerfeest'), failed('e'.repeat(64), 'Routekaart'), failed('f'.repeat(64), 'Aanmeldformulier')],
        retrying: [],
        howToResolve: FAILURE_GUIDANCE,
      },
    };
    const [missesBefore, askedBefore] = [apiMisses.length, apiAsked.length];
    try {
      const l = await open(`/mappings/${MAPPING}/failures`, { locale: 'nl', phone: true });
      const { page } = l;
      const last = page.getByRole('listitem').filter({ hasText: 'Aanmeldformulier' });
      await last.waitFor({ timeout: 15_000 });
      expect(await page.getByText('Staat nog in uw oude account.', { exact: true }).count(), 'each row says where its item is').toBe(3); // failures.stillThere
      const all = page.getByRole('button', { name: 'Migreer zonder deze items (3)', exact: true }); // failures.acceptAll
      await all.scrollIntoViewIfNeeded();
      const scrolled = await page.evaluate(() => window.scrollY);
      expect((await all.boundingBox())!.y + scrolled, 'the answer for all rows stands above the last row').toBeGreaterThan(
        (await last.boundingBox())!.y + scrolled,
      );
      await page.getByText('Dit kunt u niet terugdraaien.', { exact: true }).waitFor(); // failures.acceptAll.final
      await expectItFitsAPhone(page, 'Failures, with the answer for all rows under them');

      await all.click();
      await page.getByRole('button', { name: 'Bevestig voor alle 3', exact: true }).waitFor({ timeout: 5_000 }); // failures.acceptAllArmed
      expect(apiAsked.slice(askedBefore).filter((k) => k.startsWith('POST') && k.includes('/failures')), 'the first press answered for a row').toEqual([]);
      await expectItFitsAPhone(page, 'Failures, with the answer for all rows armed');

      // The second press answers for all of them in one request, however many they are (0164 T6), and the list is read again.
      const sent: Array<Record<string, unknown>> = [];
      FIXTURES[PRESS] = new FromBody((body) => {
        sent.push(body as Record<string, unknown>);
        FIXTURES[QUEUE] = { [MAPPING]: { migrationStatus: 'active', needsDecision: [], retrying: [], howToResolve: FAILURE_GUIDANCE } };
        return { status: 'ok', action: 'accept', matched: 3, match: {}, effect: 'said in Dutch', effectNl: 'Ownpace migreert zonder deze 3 items.' };
      });
      await page.waitForTimeout(CONFIRM_GUARD_MS + 100);
      await page.getByRole('button', { name: 'Bevestig voor alle 3', exact: true }).click();
      await expect.poll(() => last.count(), { timeout: 10_000 }).toBe(0);
      expect(sent).toEqual([{ action: 'accept', naturalKeyHashes: ['d', 'e', 'f'].map((letter) => letter.repeat(64)) }]);

      await l.settled();
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Failures, rows first, on a phone');
      await page.close();
    } finally {
      delete FIXTURES[QUEUE];
      delete FIXTURES[PRESS];
    }
  });
});

/**
 * A SAVED ACCOUNT'S ADDRESS, PUT RIGHT ON A PHONE (workplan 0108 T8 (e),
 * 2026-12-24), as somebody does it whose account was saved with a typing
 * mistake: from its row on *Accounts*, in the panel that takes a new password
 * or a new sign-in. Two addresses stand in each of its sentences, which is
 * what a phone's width is hard on, so the page is measured with each of them
 * on it, in both languages. Which address may be taken is the server's, held
 * by `an-address-put-right.unit.test.ts` and its integration test.
 */
describe('a saved account’s address, put right on a phone (0108 T8 (e))', () => {
  const SAVED = 'ana.van.der.berg-jansen@example.org';
  const RIGHT = 'anna.van.der.berg-jansen@example.org';
  const ID = 'c0000000-0000-4000-8000-0000000000c1';
  const STORES = `PUT /api/connections/${ID}/credentials`;
  const account = (role: string, kind: string, address: string, more: object = {}) => ({
    connections: [
      {
        id: ID,
        role,
        kind,
        displayName: address,
        status: 'error',
        createdAt: new Date().toISOString(),
        usedByMigrations: 1,
        savedAs: { username: address },
        ...more,
      },
    ],
  });
  const WORDS = {
    en: {
      replace: 'Replace credentials', // connections.rotate
      reconnect: 'Reconnect', // connections.reconnect
      username: 'Username', // account.username
      password: /^Password|^App password/, // account.password
      connect: 'Connect with Google', // account.google.connect
      save: 'Check and replace', // connections.rotate.save
      server: 'The server stays as it is: here you replace the sign-in only.', // connections.rotate.server
      becomes: `This account is saved as ${SAVED}. You are changing that to ${RIGHT}.`, // connections.address.becomes
      changed: `This account is now saved as ${RIGHT}.`, // connections.address.changed
      refused:
        `This account is saved as ${SAVED}, and copying into it has already begun. Nothing shows that ${RIGHT} is ` +
        `the same account, so nothing was changed. To reconnect this account, fill in ${SAVED} again. To use ${RIGHT}, ` +
        'add it as an account of its own and start a new migration.',
    },
    nl: {
      replace: 'Inloggegevens vervangen',
      reconnect: 'Opnieuw verbinden',
      username: 'Gebruikersnaam',
      password: /^Wachtwoord|^App-wachtwoord/,
      connect: 'Verbinden met Google',
      save: 'Controleren en vervangen',
      server: 'De server blijft zoals die is: hier vervangt u alleen de inloggegevens.',
      becomes: `Dit account is opgeslagen als ${SAVED}. U wijzigt dat in ${RIGHT}.`,
      changed: `Dit account is nu opgeslagen als ${RIGHT}.`,
      refused:
        `Dit account is opgeslagen als ${SAVED}, en het kopiëren naar dit account is al begonnen. Nergens blijkt uit dat ${RIGHT} ` +
        `hetzelfde account is. Daarom is er niets gewijzigd. Wilt u dit account opnieuw verbinden, vul dan weer ${SAVED} ` +
        `in. Wilt u ${RIGHT} gebruiken, voeg dat dan toe als apart account en start een nieuwe migratie.`,
    },
  } as const;
  const sent = () => apiBodies.filter((b) => b.key === STORES).map((b) => (b.body as { values: Record<string, string> }).values);

  it.each(['en', 'nl'] as const)('with a password: it says what it does, why it may not, and what it did (%s)', async (locale) => {
    const w = WORDS[locale];
    const refused = { error: 'address_not_changed', message: WORDS.en.refused, messageNl: WORDS.nl.refused, fields: ['username'] };
    FIXTURES['GET /api/connections'] = account('target', 'webdav', SAVED, { knownValues: { host: 'cloud.example.org', port: '443' } });
    FIXTURES['GET /api/provider-clients'] = { google: 'connection', dropbox: 'connection', microsoft: 'connection' };
    FIXTURES[STORES] = new Answer(409, {}, refused);
    try {
      const l = await open('/connections', { locale, phone: true });
      const { page } = l;
      const row = page.getByRole('listitem').filter({ hasText: SAVED }).first();
      await row.getByRole('button', { name: w.replace }).click();
      const box = page.getByRole('textbox', { name: w.username });
      expect(await box.inputValue(), 'the login it is saved as was not there to put right').toBe(SAVED);
      // WHERE ITS SERVER IS (2026-12-26): shown as what the account has, with
      // one sentence, and in no box. That door stores none of it, so a box
      // let somebody type another server and believe the account had moved.
      await page.getByText('cloud.example.org', { exact: true }).waitFor({ timeout: 10_000 });
      await page.getByText(w.server, { exact: true }).waitFor({ timeout: 10_000 });
      for (const typed of await page.locator('input').all()) {
        expect(['cloud.example.org', '443'], 'a setting of the server stands in a box').not.toContain(await typed.inputValue());
      }
      expect(await page.getByText(w.becomes).count()).toBe(0);
      await box.fill(RIGHT);
      await page.getByText(w.becomes).waitFor({ timeout: 10_000 });
      await expectItFitsAPhone(page, `${locale}: the panel with another address in it`);
      await page.getByLabel(w.password).fill('the-new-password');

      // Something was copied, and nobody can tell: said, with the panel as it was.
      await page.getByRole('button', { name: w.save }).click();
      await page.getByText(w.refused).waitFor({ timeout: 10_000 });
      expect(await box.inputValue()).toBe(RIGHT);
      await expectItFitsAPhone(page, `${locale}: the panel that says why the address stays`);

      // Nothing was: taken, and the row is the right one's from now on.
      const before = sent().length;
      FIXTURES[STORES] = new FromBody(() => {
        FIXTURES['GET /api/connections'] = account('target', 'webdav', RIGHT);
        return { ok: true, rotated: true };
      });
      await page.getByRole('button', { name: w.save }).click();
      await page.getByText(w.changed).waitFor({ timeout: 10_000 });
      await page.getByRole('listitem').filter({ hasText: RIGHT }).first().waitFor({ timeout: 10_000 });
      // The sign-in and whose account it is, and nothing of the server.
      expect(sent().slice(before)).toEqual([{ username: RIGHT, password: 'the-new-password' }]);
      await expectItFitsAPhone(page, `${locale}: the account under its right address`);
      await l.settled();
      expect(l.errors.filter((e) => !e.includes('status of 409')), 'the page raised errors in the browser').toEqual([]);
      expect(l.badResponses.filter((r) => !r.endsWith('-> 409'))).toEqual([]);
      await page.close();
    } finally {
      for (const key of ['GET /api/connections', 'GET /api/provider-clients', STORES]) delete FIXTURES[key];
    }
  });

  it('with Google: its window is asked for the address in the box, and its sign-in is stored under that one', async () => {
    const w = WORDS.nl;
    const api = (await import(join(REPO, 'apps/api/src/routes/migrations/google-consent.ts'))) as {
      readonly consentResultPage: (p: Readonly<Record<string, unknown>>) => string;
      readonly callbackPageHeaders: (html: string) => Record<string, string>;
    };
    const asked: Array<Record<string, unknown>> = [];
    const back = `${BASE}/api/migrations/google/callback`;
    const added: Record<string, unknown> = {
      'GET /api/connections': account('source', 'google', SAVED, { knownValues: { username: SAVED } }),
      'GET /api/provider-accounts': { google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' } },
      'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
      'POST /api/migrations/google/authorize': new FromBody((body) => {
        asked.push(body as Record<string, unknown>);
        const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        url.search = new URLSearchParams({ state: 'the-press', redirect_uri: back }).toString();
        return { url: url.toString(), redirectUri: back };
      }),
      'GET /api/migrations/google/callback': new PageAt(() => {
        const signIn = { verdict: 'same', signedInAs: RIGHT, named: RIGHT, isNamed: true };
        const outcome = { ok: true, refreshToken: 'ui-smoke, signed in', grantedScopes: [], connectionId: ID, signIn };
        const html = api.consentResultPage({ webOrigin: BASE, state: 'the-press', outcome });
        return { html, headers: api.callbackPageHeaders(html) };
      }),
      [STORES]: new FromBody(() => ({ ok: true, rotated: true })),
    };
    Object.assign(FIXTURES, added);
    try {
      const before = sent().length;
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      await page.context().route('https://accounts.google.com/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: `<!doctype html><a href="${back}?state=the-press&code=ui-smoke">Toestaan</a>` }),
      );
      await page.getByRole('listitem').filter({ hasText: SAVED }).first().getByRole('button', { name: w.reconnect }).click();
      await page.getByRole('textbox', { name: w.username }).fill(RIGHT);
      const popup = page.waitForEvent('popup', { timeout: 10_000 });
      await page.getByRole('button', { name: w.connect }).click();
      const google = await popup;
      const closed = google.waitForEvent('close', { timeout: 10_000 });
      await google.getByRole('link', { name: 'Toestaan' }).click();
      await closed;
      await page.getByText(w.changed).waitFor({ timeout: 10_000 });
      expect(asked).toEqual([expect.objectContaining({ account: RIGHT, connectionId: ID })]);
      expect(sent().slice(before)).toEqual([expect.objectContaining({ username: RIGHT, refreshToken: 'ui-smoke, signed in' })]);
      await expectItFitsAPhone(page, 'the account, signed in under its right address');
      await l.settled();
      expectClean(l, 'an address put right with Google');
      await page.context().close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * A TAB LEFT OPEN ACROSS A DEPLOY, IN A REAL BROWSER (workplan 0145). The
 * Billing screen and the two notes at *Start* are files of their own, loaded
 * the first time they are needed. A deploy replaces them under other names, so
 * a tab from before asks for names that are gone, and nginx says 404. That was
 * a blank page.
 */
describe('a tab left open across a deploy (workplan 0145)', () => {
  /** The deploy, as that tab meets it: another build is served, and these files are gone. */
  async function deploy(page: Page, files: RegExp): Promise<{ readonly refused: () => number }> {
    let refused = 0;
    await page.route('**/version.json', (route) => route.fulfill({ json: { version: '9.9.9', commit: 'b'.repeat(40) } }));
    await page.route(files, async (route) => {
      refused += 1;
      await route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>404 Not Found</h1>' });
    });
    return { refused: () => refused };
  }

  /** How often the page loads from now on: a reload is one. */
  function countLoads(page: Page): () => number {
    let loads = 0;
    page.on('load', () => {
      loads += 1;
    });
    return () => loads;
  }

  const brokeThePolicy = (l: Loaded) => l.errors.filter((e) => e.includes('csp: '));

  // Billing holds nothing typed before it is there, so the page reloads by
  // itself, once. Here the file is still gone after that, so the sentence and
  // the button must follow, and no second reload.
  it.each([
    ['en', 'Billing', 'Ownpace has been updated.', 'Reload the page'], // nav.billing, fault.updated, reload.button
    ['nl', 'Facturering', 'Ownpace is bijgewerkt.', 'Pagina opnieuw laden'],
  ] as const)('opening Billing says so and offers a reload, after one by itself (%s)', async (locale, billing, updated, button) => {
    const BILLING = /\/assets\/Billing-[^/]*\.js$/;
    const l = await open('/mappings', { locale });
    const { page } = l;
    await page.waitForSelector('[data-migration]');
    const { refused } = await deploy(page, BILLING);
    const loads = countLoads(page);

    await page.getByRole('link', { name: billing, exact: true }).click();
    await expect
      .poll(refused, { timeout: 15_000, message: 'the page did not reload itself and ask for the file again' })
      .toBe(2);
    const said = page.getByRole('alert').filter({ hasText: updated });
    await said.waitFor({ timeout: 15_000 });
    expect(new URL(page.url()).pathname).toBe('/billing');
    expect(await page.getByRole('heading', { level: 1 }).allTextContents()).toEqual([billing]);
    expect(await page.getByRole('link', { name: billing, exact: true }).isVisible(), 'the menu went with the page').toBe(true);
    expect(await page.innerText('body')).not.toContain('dynamically imported module');
    // And no more while the person reads.
    await page.waitForTimeout(1_500);
    expect(loads(), 'the page reloaded itself other than once').toBe(1);

    // The tab gets the new build: the button brings the page.
    await page.unroute(BILLING);
    await said.getByRole('button', { name: button }).click();
    await expect.poll(loads, { timeout: 15_000 }).toBe(2);
    await page.waitForLoadState('networkidle');
    expect(await page.getByText(updated).count(), 'the sentence stayed after the reload').toBe(0);
    expect(brokeThePolicy(l)).toEqual([]);
    await page.close();
  });

  it('at Start, both notes are gone: said once, the page is left to the person, and Start starts', async () => {
    const { NEW, added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    try {
      const l = await open('/mappings');
      const { page } = l;
      await page.waitForSelector('[data-migration]');
      const { refused } = await deploy(page, /\/assets\/(?:Ceiling|Paths)AtStart-[^/]*\.js$/);
      await page.goto(`${BASE}/mappings/${NEW}/confirm`, { waitUntil: 'networkidle', timeout: 30_000 });
      const loads = countLoads(page);

      const said = page.getByRole('alert').filter({ hasText: 'Ownpace has been updated.' }); // fault.updated
      await said.first().waitFor({ timeout: 15_000 });
      expect(refused(), 'one of the two notes was not asked for').toBe(2);
      expect(await said.count(), 'the same sentence twice, one above the other').toBe(1);
      expect(await said.getByRole('button', { name: 'Reload the page' }).isVisible()).toBe(true);

      const hitsBefore = apiHits.length;
      await page.waitForTimeout(1_500);
      expect(loads(), 'the page reloaded itself under what the person set up').toBe(0);
      await page.getByRole('button', { name: 'Start migration', exact: true }).click(); // confirm.start
      await expect.poll(() => apiHits.slice(hitsBefore), { timeout: 15_000 }).toContain(`/api/migrations/${NEW}/start`);
      expect(brokeThePolicy(l)).toEqual([]);
      // What a start reads afterwards is let through first. Closed at once, the
      // page's read of its migration was still on its way when this case took
      // its answers back, and landed in the next case as a door nobody answers
      // (seen 2026-12-29, in *the last step, on a phone*).
      await l.settled();
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * THE LAST STEP, ON A PHONE, IN DUTCH (workplan 0189 T1 and T20; the review of
 * 2026-12-27, F19 to F21).
 *
 * No case of this suite opened Finish, in any state: not before the press,
 * not after it, not with a check that never ran. It is the page where a
 * person switches over, which is the owner's second worry, and the review
 * found it by hand: buttons named after the machinery (*E-mail beëindigen*),
 * no word on what switching over means, a question that said nothing of a
 * check that had never run, and after the press one grey word.
 *
 * The unit tests hold each sentence. What only a browser shows is the page as
 * the served bundle draws it from the door's own answers, on a phone: the box
 * before the first step, mail's two presses waiting for step 4 with the reason
 * under them, the question with what the check said, the press reaching the
 * ending's own door, and the page a person is left on afterwards.
 */
describe('the last step, on a phone, in Dutch (0189 T1)', () => {
  const DETAIL = `GET /api/migrations/${MAPPING}`;
  const FAILURES = `GET /api/migrations/${MAPPING}/failures`;
  const MOVES = `GET /api/migrations/${MAPPING}/moves`;
  const DELETIONS = `GET /api/migrations/${MAPPING}/deletions`;
  const REPORT = `GET /api/migrations/${MAPPING}/verify/report`;
  const ADDRESSES = `GET /api/migrations/${MAPPING}/finish/addresses`;
  const END = `POST /api/migrations/${MAPPING}/domains/email/end`;

  it('says what switching over means, asks with what the check said, and says what stays once the copying has ended', async () => {
    const detail = FIXTURES[DETAIL] as Record<string, unknown>;
    const queue = (migrationStatus: string) => ({
      [MAPPING]: { migrationStatus, needsDecision: [], retrying: [], howToResolve: FAILURE_GUIDANCE },
    });
    const lane = (migrationStatus: string) => ({ [MAPPING]: { migrationStatus, open: [], confirmed: [], watching: [], acknowledged: [] } });
    /** The page's reads while mail is copied, and once its copying has ended. */
    const set = (status: 'active' | 'done') => {
      FIXTURES[DETAIL] = {
        ...detail,
        status,
        endingChoices:
          status === 'active'
            ? [{ domain: 'email', phase: 'active', stopped: false, offers: ['end', 'keep'] }]
            : [{ domain: 'email', phase: 'done', stopped: false, offers: ['keep'] }],
      };
      FIXTURES[FAILURES] = queue(status);
      FIXTURES[MOVES] = lane(status);
      FIXTURES[DELETIONS] = lane(status);
    };
    set('active');
    // No check has run: the question says so (F20).
    FIXTURES[REPORT] = { state: 'never-run' };
    // An address the provider keeps: nothing moves with MX, and nothing is read for it.
    FIXTURES[ADDRESSES] = { address: 'anna@gmail.example', ownDomain: null, receiving: null };
    // The ending's own door: from then on the page reads a migration that has ended.
    FIXTURES[END] = new FromBody(() => {
      set('done');
      return { changed: true, migration: { from: 'active', to: 'done' } };
    });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}/finish`, { locale: 'nl', phone: true });
      const { page } = l;

      // Before the first step: what switching over means (finish.switch.*).
      const box = page.locator('[data-finish-switch]');
      await box.waitFor({ timeout: 15_000 });
      expect(await box.innerText()).toContain('Wat overstappen betekent');
      expect(await box.innerText()).toContain('In het oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt.');
      const firstStep = page.getByText('1. Controleer of de kopie volledig is'); // finish.step1.title
      await firstStep.waitFor({ timeout: 10_000 });
      expect((await box.boundingBox())!.y, 'the box stands under the first step').toBeLessThan((await firstStep.boundingBox())!.y);

      // Mail's two presses say what they do to the copying, and wait for step 4, with the reason under them.
      const end = page.getByRole('button', { name: 'Kopiëren van e-mail beëindigen', exact: true }); // finish.ending.end
      const keep = page.getByRole('button', { name: 'E-mail blijven kopiëren', exact: true }); // finish.ending.keep
      await end.waitFor({ timeout: 10_000 });
      expect(await end.isDisabled()).toBe(true);
      expect(await keep.isDisabled()).toBe(true);
      expect(await page.getByRole('button', { name: 'E-mail beëindigen', exact: true }).count(), 'a button still ends "the mail"').toBe(0);
      // finish.button.disabledTitle
      await page.getByText('Vink eerst stap 4 aan. Zonder die stap komt nieuwe mail nog op het oude adres aan.', { exact: false }).waitFor();
      await expectItFitsAPhone(page, 'Finish before the press');

      // Step 4's tick, then the question: no check has run, so the yes is an "anyway", outlined and not filled.
      await page.getByLabel('Nieuwe e-mail komt nu aan bij de nieuwe aanbieder.').check(); // finish.step4.checkbox
      await end.click();
      await page
        .getByText('Er is nog geen verificatie uitgevoerd. Niemand heeft de twee accounts dus vergeleken. Voer eerst de verificatie uit (stap 1).', { exact: true })
        .waitFor({ timeout: 10_000 }); // finish.ending.check.noRun
      await page.getByText('U kunt dit niet ongedaan maken.', { exact: false }).waitFor(); // finish.ending.end.ask
      const anyway = page.getByRole('button', { name: 'Kopiëren van e-mail toch beëindigen', exact: true }); // finish.ending.end.anyway

      // THE QUESTION IS HEARD BEFORE ITS YES (0189 T17, F35). The press took
      // its own button away, and focus went with it to the top of the page.
      // Now the question has it, named by what the check said and by what
      // ends, so a screen reader says both before the yes is reached.
      const hasFocus = (it: Locator) => expect.poll(() => it.evaluate((el) => el === document.activeElement), { timeout: 5_000 });
      const question = page.getByRole('group', { name: /^Er is nog geen verificatie uitgevoerd\..*U kunt dit niet ongedaan maken\./ });
      await hasFocus(question).toBe(true);
      expect(await question.getByRole('button').allInnerTexts(), 'the yes and the way out stand inside the question').toEqual([
        'Kopiëren van e-mail toch beëindigen',
        'Nu niet', // lane.cancel
      ]);
      // *Nu niet* gives focus back to the button that asked, and asking again takes it into the question again.
      await question.getByRole('button', { name: 'Nu niet', exact: true }).click();
      await hasFocus(end).toBe(true);
      expect(await question.count(), 'the question is taken back').toBe(0);
      await end.click();
      await hasFocus(question).toBe(true);
      expect(await page.getByRole('button', { name: 'Ja, kopiëren van e-mail beëindigen', exact: true }).count()).toBe(0);
      const fill = await anyway.evaluate((b) => getComputedStyle(b).backgroundColor);
      expect(fill, 'the yes against the check is drawn as the plain yes').not.toBe('rgb(29, 78, 216)');
      await expectItFitsAPhone(page, 'Finish with its question open');

      // Said, and not blocked: the press reaches the ending's own door.
      const before = apiHits.length;
      await anyway.click();
      await expect
        .poll(() => apiHits.slice(before), { timeout: 15_000 })
        .toContain(`/api/migrations/${MAPPING}/domains/email/end`);

      // Afterwards: what stays, what is left to do, and not to close the old account yet (F21).
      const finished = page.getByText(
        'Afgerond. Er wordt niets meer gekopieerd, en over deze migratie wordt niets meer gemeld. Het oude account is zoals het was. Ownpace heeft daar niets verwijderd.',
        { exact: true },
      ); // finish.note.done
      await finished.waitFor({ timeout: 15_000 });
      // The line that says it worked takes focus, so it is said too (F35), and it is in view.
      await hasFocus(finished).toBe(true);
      expect(
        await finished.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const bar = document.querySelector('[data-top-bar]')!.getBoundingClientRect().bottom;
          return box.top >= bar - 1 && box.bottom <= window.innerHeight + 1;
        }),
        'the line that says it worked is on the screen, under the bar',
      ).toBe(true);
      const done = page.locator('[data-finish-done]');
      expect(await done.innerText()).toContain('Voor e-mail doet u zelf nog drie dingen. Geef het nieuwe adres door.'); // finish.done.mail
      expect(await done.innerText()).toContain('Zeg het oude account nog niet op.'); // finish.done.oldAccount
      // finish.ending.ended, under the data type that ended
      await page.getByText('Het kopiëren van e-mail is beëindigd. Wat gekopieerd is, blijft staan, en in het oude account is niets verwijderd.', { exact: true }).waitFor();
      expect(await box.count(), 'a finished migration is still told what switching over means').toBe(0);
      await expectItFitsAPhone(page, 'Finish after the press');

      expect(apiMisses.slice(missesBefore), 'Finish called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Finish on a phone, in Dutch');
      await page.close();
    } finally {
      FIXTURES[DETAIL] = detail;
      for (const key of [FAILURES, MOVES, DELETIONS, REPORT, ADDRESSES, END]) delete FIXTURES[key];
    }
  });
});

/**
 * THE LIST OF STEPS SAYS WHAT IS TRUE, ON A PHONE, IN DUTCH, WITH THE KEYBOARD
 * (workplan 0189 T1, finding F22; the owner, 2026-12-29). *Bevestigd* was
 * *Klaar* in green once the check passed, with nothing read back. And *Delen*
 * asked for nothing before the end, where the list of shares is read from the
 * old account and has to be there before the switch. The shares themselves come
 * right after it (ADR-0032), which is what Finish says now too.
 *
 * The unit tests hold each state. What only a browser shows is the walk: from
 * the list to each of the two pages and back, with what the press there did
 * said on the list, before the switch and after it. The check has passed the
 * whole time, so it changes nothing.
 */
describe('the steps before a switch, before anything was read back and after, on a phone, in Dutch (0189 T1, F22)', () => {
  const PROGRESS = 'GET /api/migrations/progress';
  const ATTENTION = 'GET /api/attention';
  const at = `/api/migrations/${MAPPING}`;
  const RUNS = `GET ${at}/runs`;

  it('asks for the list before the switch and for the shares after it, and calls Bevestigd done only once something was read back', async () => {
    const progress = FIXTURES[PROGRESS] as { mappings: Array<Record<string, unknown>> };
    const attention = FIXTURES[ATTENTION] as { mappings: Array<Record<string, unknown>> };
    const runs = FIXTURES[RUNS] as { runs: Array<Record<string, unknown>> };
    const detail = FIXTURES[`GET ${at}`] as Record<string, unknown>;
    /** The two reads the list is drawn from, as the API answers them now. */
    const readsSay = (now: { readBack?: true; sharingOpen: number; sharingNotRead?: true }) => {
      const { readBack, ...sharing } = now;
      const check = { state: 'passed', at: new Date(Date.now() - 2 * 86_400_000).toISOString() };
      FIXTURES[PROGRESS] = { ...progress, mappings: [{ ...progress.mappings[0], check, ...(readBack ? { readBack } : {}) }] };
      FIXTURES[ATTENTION] = { ...attention, mappings: [{ ...attention.mappings[0], ...sharing }] };
    };
    const theShare = {
      id: 'r1',
      subject: 'drive_item',
      onLabel: 'Begroting.xlsx',
      itemKey: 'r1',
      grantee: 'anna@example.org',
      role: 'reader',
      viaLink: false,
      raw: '{}',
      verdict: 'clean',
      verdictTarget: 'a share of this file, read only',
      verdictTargetNl: 'een deling van dit bestand, alleen lezen',
      state: 'open',
      scannedAt: new Date().toISOString(),
    };
    const sharingIs = (grants: Array<Record<string, unknown>>, beforeCutover: string[] = []) => {
      const open = grants.filter((g) => g.state === 'open').length;
      const summary = { total: grants.length, open, applied: 0, doneManual: grants.length - open, skipped: 0, openManual: 0 };
      FIXTURES[`GET ${at}/sharing`] = { migrationStatus: 'active', beforeCutover, summary, grants };
    };
    const confirmedIs = (state: RowState, lastPass: object) => {
      const list = confirmedList(
        [{ domain: 'email', state, collection: 'INBOX', naturalKey: 'Notulen', claim: 'byte-hash', confirmedAt: null }] as ConfirmedRowView[],
        { limit: 10 },
      );
      FIXTURES[`GET ${at}/confirmed-list`] = {
        [MAPPING]: { migrationStatus: 'active', verified: list.verified, total: list.total, byState: list.byState, rows: list.rows, lastPass },
      };
    };
    const added: Record<string, unknown> = {
      [`POST ${at}/sharing/rescan`]: new FromBody(() => {
        sharingIs([theShare], ['drive_item']);
        readsSay({ sharingOpen: 1 });
        return { open: 1, kindsRead: 1, notRead: [], blindSpots: [], blindSpotsNl: [] };
      }),
      [`POST ${at}/sharing/r1/decision`]: new FromBody(() => {
        const row = { ...theShare, state: 'done_manual', decidedBy: 'bea@example.org', decidedAt: new Date().toISOString() };
        sharingIs([row]);
        readsSay({ sharingOpen: 0, readBack: true });
        return { status: 'ok', grant: row };
      }),
      [`POST ${at}/confirm`]: new FromBody(() => {
        const [startedAt, finishedAt] = [new Date(Date.now() - 1_000).toISOString(), new Date().toISOString()];
        confirmedIs('verified', { state: 'done', startedAt, finishedAt });
        readsSay({ sharingOpen: 1, readBack: true });
        // Its run, which that page watches until it has ended.
        const run = { ...runs.runs[0], id: '22222222-2222-4222-8222-222222222222', type: 'confirm', kind: 'confirm', startedAt, finishedAt };
        FIXTURES[RUNS] = { runs: [run, ...runs.runs] };
        return { [MAPPING]: { started: true } };
      }),
    };
    // What Finish reads besides: no queue holds anything.
    const lane = { [MAPPING]: { migrationStatus: 'active', open: [], confirmed: [], watching: [], acknowledged: [] } };
    const finishReads: Record<string, unknown> = {
      [`GET ${at}/failures`]: { [MAPPING]: { migrationStatus: 'active', needsDecision: [], retrying: [], howToResolve: FAILURE_GUIDANCE } },
      [`GET ${at}/moves`]: lane,
      [`GET ${at}/deletions`]: lane,
      [`GET ${at}/verify/report`]: { state: 'never-run' },
      [`GET ${at}/finish/addresses`]: { address: 'anna@gmail.example', ownDomain: null, receiving: null },
    };
    Object.assign(FIXTURES, added, finishReads);
    readsSay({ sharingOpen: 0, sharingNotRead: true });
    sharingIs([]);
    confirmedIs('unchecked', { state: 'never-run' });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      const step = (key: string) => page.locator(`[data-step="${key}"]`);
      const chip = (key: string) => step(key).locator('.rounded-full');
      const theListAgain = async () => {
        await page.goBack();
        await page.waitForURL(`**/mappings/${MAPPING}`, { timeout: 10_000 });
      };

      // BEFORE: nobody read the list of shares, and nothing was read back.
      await step('sharing').getByText('Nog geen lijst', { exact: true }).waitFor({ timeout: 15_000 }); // person.step.sharing.noList
      expect(await chip('sharing').innerText()).toBe('Wacht op u'); // person.state.needsYou
      expect(await step('sharing').innerText()).toContain(
        "Wie bij uw gedeelde mappen en agenda's kon. Noteer het voordat u overstapt. Deel het daarna opnieuw bij de nieuwe aanbieder.", // hub.sharing.blurb
      );
      await step('confirmed').getByText('Niet nodig om over te stappen. Duurt uren.', { exact: true }).waitFor(); // person.step.confirmed.optional
      expect(await chip('confirmed').innerText()).toBe('Kan, hoeft niet'); // person.state.optional
      expect(await chip('check').innerText(), 'the check has passed').toBe('Klaar'); // person.state.done
      // In grey: not in the green of what is done, nor in the amber of what waits.
      const colour = (key: string) => chip(key).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(await colour('confirmed')).not.toBe(await colour('check'));
      expect(await colour('confirmed')).not.toBe(await colour('sharing'));
      await expectItFitsAPhone(page, 'the steps before anything was read back');

      // The list of shares is read in, and then it waits for the switch, in grey.
      await step('sharing').getByRole('link', { name: 'Delen', exact: true }).press('Enter'); // hub.sharing.name
      await page.getByRole('button', { name: 'Opnieuw inlezen uit het oude account…', exact: true }).press('Enter'); // sharing.rescan
      const row = page.getByRole('listitem').filter({ hasText: 'Begroting.xlsx' });
      await row.waitFor({ timeout: 10_000 });
      await page.getByText('Ownpace kan bestanden en mappen pas na de overstap voor u delen.', { exact: false }).waitFor(); // sharing.beforeSwitch
      await theListAgain();
      await step('sharing').getByText('1 voor na de overstap', { exact: true }).waitFor({ timeout: 10_000 }); // person.step.sharing.waits
      expect(await chip('sharing').innerText()).toBe('Nog niet'); // person.state.notYet
      expect(await colour('sharing')).toBe(await colour('confirmed'));

      // The read-back: it is still a choice, and the press on its page starts it.
      expect(await chip('confirmed').innerText()).toBe('Kan, hoeft niet');
      await step('confirmed').getByRole('link', { name: 'Bevestigd', exact: true }).press('Enter'); // hub.confirmed.name
      await page.getByText('Er is nog niets teruggelezen, dus niets is bevestigd.', { exact: false }).waitFor({ timeout: 10_000 }); // confirmed.neverRun
      await page.getByRole('button', { name: 'Alles teruglezen', exact: true }).press('Enter'); // confirmed.check
      await page.getByText('Er is nog niets teruggelezen', { exact: false }).waitFor({ state: 'detached', timeout: 10_000 });

      // AFTER.
      await theListAgain();
      await step('confirmed').getByText('Klaar om te lezen', { exact: true }).waitFor({ timeout: 10_000 }); // person.step.confirmed.done
      expect(await chip('confirmed').innerText()).toBe('Klaar');
      expect(await step('confirmed').innerText()).not.toContain('Duurt uren');
      expect(await colour('confirmed')).toBe(await colour('check'));
      await expectItFitsAPhone(page, 'the steps after a read-back');

      // Finish says the same of the shares: the list before, sharing right after.
      await step('finish').getByRole('link', { name: 'Afronden', exact: true }).press('Enter'); // hub.finish.name
      await page.getByRole('heading', { name: 'Deel opnieuw, meteen na de overstap', exact: true }).waitFor({ timeout: 10_000 }); // permissions.heading
      await page.getByText('Deelrechten gaan niet mee, dus haal de lijst op voordat u overstapt.', { exact: true }).waitFor(); // permissions.body
      await expectItFitsAPhone(page, 'Finish, with the panel on shares');

      // THE SWITCH, and the person who comes back after it: now the share is asked for.
      FIXTURES[`GET ${at}`] = { ...detail, status: 'cutover' };
      sharingIs([theShare]);
      await page.goto(`${BASE}/mappings/${MAPPING}`);
      await step('sharing').getByText('1 om door te lopen', { exact: true }).waitFor({ timeout: 15_000 }); // person.step.sharing
      expect(await chip('sharing').innerText()).toBe('Wacht op u');
      await step('sharing').getByRole('link', { name: 'Delen', exact: true }).press('Enter');
      await row.getByRole('button', { name: 'Afvinken', exact: true }).press('Enter'); // sharing.done
      await row.getByText('handmatig gedaan', { exact: false }).waitFor({ timeout: 10_000 }); // sharing.state.doneManual
      await theListAgain();
      await expect.poll(() => chip('sharing').innerText(), { timeout: 10_000 }).toBe('Klaar');
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'the steps before a switch');
      await page.close();
    } finally {
      for (const key of [...Object.keys(added), `GET ${at}/sharing`, `GET ${at}/confirmed-list`]) delete FIXTURES[key];
      FIXTURES[PROGRESS] = progress;
      FIXTURES[ATTENTION] = attention;
      FIXTURES[RUNS] = runs;
      FIXTURES[`GET ${at}`] = detail;
      for (const key of Object.keys(finishReads)) delete FIXTURES[key];
    }
  });
});

/**
 * SOMEBODY WHO SHARES NOTHING (workplan 0052 T8; 2027-01-02), ON A PHONE, IN DUTCH. The list of steps asked for the list of shares, and
 * went on asking after it was read, for a list without a row looked like one that nobody had read. And what the reading could not read, which
 * is theirs to note by hand before the switch, stood on the page until they left it. The unit tests hold each answer. What only a browser
 * shows is the walk: to the page, back to the steps, and to the page once more.
 */
describe('a list of shares that was read and has nothing on it, on a phone, in Dutch (0052 T8)', () => {
  const ATTENTION = 'GET /api/attention';
  const at = `/api/migrations/${MAPPING}`;

  it('is asked for once, and says on the next visit what it said on the first', async () => {
    const attention = FIXTURES[ATTENTION] as { mappings: Array<Record<string, unknown>> };
    const asks = (more: object): void => {
      FIXTURES[ATTENTION] = { ...attention, mappings: [{ ...attention.mappings[0], sharingOpen: 0, ...more }] };
    };
    const empty = { migrationStatus: 'active', beforeCutover: [], summary: { total: 0, open: 0, applied: 0, doneManual: 0, skipped: 0, openManual: 0 }, grants: [] };
    const byHand = { about: 'mailbox', en: 'said in Dutch', nl: 'Wie uw postvak nog meer kon openen of eruit kon verzenden. Dat staat in de instellingen van Gmail.', switched: false };
    const reading = { kindsRead: 2, fromOthers: false, apartInTheirs: false, notRead: [byHand] };
    asks({ sharingNotRead: true });
    FIXTURES[`GET ${at}/sharing`] = empty;
    FIXTURES[`POST ${at}/sharing/rescan`] = new FromBody(() => {
      asks({});
      FIXTURES[`GET ${at}/sharing`] = { ...empty, lastRead: { at: '2027-01-02T10:00:00Z', ...reading } };
      return { open: 0, blindSpots: [], blindSpotsNl: [], ...reading };
    });
    const missesBefore = apiMisses.length;
    try {
      const l = await open(`/mappings/${MAPPING}`, { locale: 'nl', phone: true });
      const { page } = l;
      const step = page.locator('[data-step="sharing"]');
      await step.getByText('Nog geen lijst', { exact: true }).waitFor({ timeout: 15_000 }); // person.step.sharing.noList
      await step.getByRole('link', { name: 'Delen', exact: true }).press('Enter'); // hub.sharing.name
      await page.getByText('Hier staat nog niets. Lees opnieuw in uit het oude account om te zien met wie u iets deelde.', { exact: true }).waitFor(); // sharing.empty
      await page.getByRole('button', { name: 'Opnieuw inlezen uit het oude account…', exact: true }).press('Enter'); // sharing.rescan
      const said = ['Niet gelezen. Noteer dit zelf voordat u overstapt:', byHand.nl, 'Wat wel is gelezen, deelt u met niemand.']; // sharing.notRead.before, sharing.empty.rest
      for (const words of said) await page.getByText(words, { exact: true }).waitFor({ timeout: 10_000 });
      await page.getByText(/^Laatst ingelezen: .*2027/).waitFor(); // sharing.lastRead
      await expectItFitsAPhone(page, 'the page right after a reading');

      // BACK AT THE STEPS nobody is asked for a list any more.
      await page.goto(`${BASE}/mappings/${MAPPING}`);
      await expect.poll(() => step.locator('.rounded-full').innerText(), { timeout: 15_000 }).toBe('Klaar'); // person.state.done
      expect(await step.innerText()).not.toContain('Nog geen lijst');

      // AND ON THE PAGE, the next time, it all still stands, with nothing pressed.
      await step.getByRole('link', { name: 'Delen', exact: true }).press('Enter');
      for (const words of said) await page.getByText(words, { exact: true }).waitFor({ timeout: 10_000 });
      await page.getByText(/^Laatst ingelezen: .*2027/).waitFor();
      expect(await page.getByText('Hier staat nog niets.', { exact: false }).count()).toBe(0);
      await expectItFitsAPhone(page, 'the page on a later visit');
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, 'a list of shares with nothing on it');
      await page.close();
    } finally {
      for (const key of [`GET ${at}/sharing`, `POST ${at}/sharing/rescan`]) delete FIXTURES[key];
      FIXTURES[ATTENTION] = attention;
    }
  });
});

/**
 * A SIGN-IN THAT GOOGLE ENDED (workplan 0189 T2, F15 and F16; the owner's Q2,
 * 2026-12-27). Google ends a sign-in after about seven days while its
 * application is in Testing, so a tester who leaves Google came back about
 * once a week to *Anna · Mislukt* on the first screen, with no reason. The way
 * back stood three presses further, in the smallest print. On a phone, in
 * Dutch, as a family member reads it: the chip says that it waits for them, the
 * card says what happened and that nothing is lost, and its one link opens the
 * page where the account's own button says the same word.
 */
describe('a sign-in that Google ended, on a phone, in Dutch (0189 T2)', () => {
  const LIST = 'GET /api/migrations';
  const PROGRESS = 'GET /api/migrations/progress';
  const ATTENTION = 'GET /api/attention';
  const ACCOUNTS = 'GET /api/connections';
  // Which providers the deployment has an application of its own for: the Accounts page asks, for its *Reconnect*.
  const CLIENTS = 'GET /api/provider-clients';
  const GOOGLE = 'c0000000-0000-4000-8000-0000000000b7';

  it('says Wacht op u, what happened and where it is mended, and a line still copying says when it last moved', async () => {
    const saved = {
      list: FIXTURES[LIST],
      progress: FIXTURES[PROGRESS],
      attention: FIXTURES[ATTENTION],
      accounts: FIXTURES[ACCOUNTS],
      clients: FIXTURES[CLIENTS],
    };
    const mapping = (FIXTURES[LIST] as { mappings: Record<string, unknown>[] }).mappings[0]!;
    const waiting = (FIXTURES[ATTENTION] as { mappings: Record<string, unknown>[] }).mappings[0]!;
    const weekAgo = new Date(Date.now() - 9 * 86_400_000).toISOString();
    FIXTURES[LIST] = { mappings: [{ ...mapping, sourceType: 'gmail', targetType: 'soverin', domains: ['email', 'calendar'] }] };
    FIXTURES[PROGRESS] = {
      mappings: [
        {
          mappingId: MAPPING,
          domains: [
            // Mail: its sign-in ended, after 12,450 of about 18,734.
            { domain: 'email', state: 'failed', phase: 'active', lastErrorCategory: 'auth_expired', itemsSynced: 12_450, itemsFound: 18_734, bytesTransferred: 0, lastSyncedAt: weekAgo },
            // The calendar is still in its first copy, and a pass touched it four minutes ago (F16).
            { domain: 'calendar', state: 'in_progress', phase: 'active', itemsSynced: 120, itemsFound: 400, bytesTransferred: 0, lastActiveAt: new Date(Date.now() - 4 * 60_000).toISOString() },
          ],
          check: { state: 'not_run' },
        },
      ],
    };
    FIXTURES[ATTENTION] = { mappings: [{ ...waiting, failing: ['email'] }] };
    // The accounts list says where it happened: at the Google account, which the member connected.
    FIXTURES[ACCOUNTS] = {
      connections: [
        {
          id: GOOGLE,
          role: 'source',
          kind: 'gmail',
          displayName: 'Anna Gmail',
          status: 'connected',
          createdAt: weekAgo,
          usedByMigrations: 1,
          knownValues: { username: 'anna@gmail.example' },
          standingFailures: [
            { mappingId: MAPPING, mappingName: 'Acme Families — mail', category: 'auth_expired', domains: ['email'], asOf: new Date(Date.now() - 2 * 86_400_000).toISOString(), side: 'source' },
          ],
        },
      ],
    };
    FIXTURES[CLIENTS] = { google: 'deployment' };
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/mappings', { locale: 'nl', phone: true });
      const { page } = l;
      const card = page.getByRole('region', { name: 'Anna' });
      await card.waitFor({ timeout: 15_000 });

      // The person and mail's line say that it waits for them, and nothing says it failed.
      const mail = card.locator('[data-domain="email"]');
      await mail.getByText('Wacht op u', { exact: true }).waitFor({ timeout: 10_000 }); // state.stage.needs_you
      await card.getByRole('heading', { name: 'Anna' }).locator('..').getByText('Wacht op u', { exact: true }).waitFor();
      expect(await page.getByText('Mislukt', { exact: true }).count(), 'a sign-in that ended still reads as a failure').toBe(0);
      expect(await mail.innerText()).toContain('12.450 van ~18.734');

      // Once, under the migration: what happened, that nothing is lost, and where it is mended (people.signIn.*).
      const said = card.locator('[data-sign-in-ended]');
      await said.waitFor({ timeout: 10_000 });
      expect(await said.count()).toBe(1);
      expect((await said.innerText()).replace(/\s+/g, ' ')).toBe(
        'Google heeft de aanmelding beëindigd, dus het kopiëren staat nu stil. Er is niets verloren. Verbind opnieuw, dan gaat het verder waar het was. Opnieuw verbinden',
      );

      // A sign of life on the line that still copies (people.line.lastActive).
      expect(await card.locator('[data-domain="calendar"]').innerText()).toContain('120 van ~400 · laatst actief 4 minuten geleden');
      await expectItFitsAPhone(page, 'Migrations with a sign-in that ended');

      // The link is named for the button it leads to, and opens that page, not the migration it stands in.
      await said.getByRole('link', { name: 'Opnieuw verbinden', exact: true }).click();
      await page.waitForURL('**/connections', { timeout: 10_000 });
      const row = page.getByText('Anna Gmail', { exact: true });
      await row.waitFor({ timeout: 10_000 });
      await page.getByRole('button', { name: 'Opnieuw verbinden', exact: true }).waitFor(); // connections.reconnect
      // The row's own line, which names that button (connections.standing.authExpired).
      await page.getByText('Druk hier op Opnieuw verbinden', { exact: false }).waitFor();
      await expectItFitsAPhone(page, 'Accounts with a sign-in that ended');

      expect(apiMisses.slice(missesBefore), 'the card or Accounts called endpoints with no fixture').toEqual([]);
      expectClean(l, 'a sign-in that Google ended, on a phone, in Dutch');
      await page.close();
    } finally {
      FIXTURES[LIST] = saved.list;
      FIXTURES[PROGRESS] = saved.progress;
      FIXTURES[ATTENTION] = saved.attention;
      for (const [key, was] of [[ACCOUNTS, saved.accounts], [CLIENTS, saved.clients]] as const) {
        if (was === undefined) delete FIXTURES[key];
        else FIXTURES[key] = was;
      }
    }
  });
});

/**
 * NOTHING LEFT TO DO: KEEP IT, OR FINISH IT? (terms §8, *you answer in one
 * click*; workplan 0189 T21, F30.) On the narrow phone, in Dutch, as the mail
 * opens it. Two answers under each other, each with what it does under its
 * button, so that somebody has read what *Houden* confirms before they press.
 * What only a browser shows: that it fits a phone of 320 pixels with a
 * migration's real name, that one press answers it and the keyboard lands on
 * the answer, and that the answer stays on *Wacht op u* once the list is read
 * again without the question.
 */
describe('a migration with nothing left to do, on a phone of 320 pixels, in Dutch (0189 T21)', () => {
  const LIST = 'GET /api/migrations';
  const ATTENTION = 'GET /api/attention';
  const DETAIL = `GET /api/migrations/${MAPPING}`;
  const KEPT = `POST /api/migrations/${MAPPING}/kept`;
  const NAME = 'Gmail anna.jansen-van-den-berg@gmail.example naar Soverin';

  it('is asked on Wacht op u and on its own page, and Houden answers it with one press', async () => {
    const saved = [LIST, ATTENTION, DETAIL].map((key) => [key, FIXTURES[key]] as const);
    const mapping = (FIXTURES[LIST] as { mappings: Record<string, unknown>[] }).mappings[0]!;
    const waiting = (FIXTURES[ATTENTION] as { mappings: Record<string, unknown>[] }).mappings[0]!;
    const asks = (question: Record<string, unknown> | undefined) => {
      FIXTURES[ATTENTION] = { mappings: [{ ...waiting, name: NAME, ...(question ? { keepOrFinish: question } : {}) }] };
    };
    FIXTURES[LIST] = { mappings: [{ ...mapping, name: NAME }] };
    FIXTURES[DETAIL] = { ...(FIXTURES[DETAIL] as Record<string, unknown>), name: NAME };
    asks({ why: 'copied', since: '2026-11-28T12:00:00.000Z', plan: 'small' });
    const added: Record<string, unknown> = {
      'GET /api/decisions': { decisions: [] },
      'GET /api/decisions/presets': { presets: [] },
      // Its answer, and from then on the list has no question.
      [KEPT]: new FromBody(() => {
        asks(undefined);
        return { id: MAPPING, kept: true, askedAgainFrom: '2027-03-30T12:00:00.000Z' };
      }),
    };
    Object.assign(FIXTURES, added);
    const [missesBefore, askedBefore] = [apiMisses.length, apiAsked.length];
    try {
      const l = await open('/decisions', { locale: 'nl', narrow: true });
      const { page } = l;
      const card = page.getByRole('group', { name: `${NAME}: houden of afronden?`, exact: true }); // keepOrFinish.of
      await card.waitFor({ timeout: 15_000 });
      expect((await card.innerText()).replace(/\s+/g, ' ')).toBe(
        [
          'Houden of afronden?',
          'Alles is gekopieerd sinds 28 november 2026. Tot u de migratie afrondt, telt ze mee voor uw pakket, deze maand Klein.',
          'Houden',
          'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket. We vragen het over drie maanden opnieuw.',
          'Afronden',
          'Het kopiëren stopt. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
        ].join(' '),
      );
      // What it does stands right under each button, not beside the other one's.
      const keep = card.getByRole('button', { name: 'Houden', exact: true });
      const finish = card.getByRole('link', { name: 'Afronden', exact: true });
      const under = async (button: Locator, words: string) => {
        const [b, w] = [(await button.boundingBox())!, (await card.getByText(words, { exact: false }).boundingBox())!];
        return w.y - (b.y + b.height);
      };
      for (const [button, words] of [
        [keep, 'Er verandert niets, en u bevestigt'],
        [finish, 'Het kopiëren stopt.'],
      ] as const) {
        const gap = await under(button, words);
        expect(gap, words).toBeGreaterThanOrEqual(0);
        expect(gap, words).toBeLessThan(16);
      }
      expect(await finish.getAttribute('href')).toBe(`/mappings/${MAPPING}/finish`);
      await expectItFitsAPhone(page, 'the question on Wacht op u', NARROW.viewport!.width);

      // One press. The list is read again, without the question, and the row keeps its answer.
      await keep.press('Enter');
      const said = page.getByText('U houdt deze migratie. Op 30 maart 2027 vragen we het opnieuw.', { exact: true }); // keepOrFinish.kept
      await said.waitFor({ timeout: 10_000 });
      await expect.poll(() => said.evaluate((el) => el === document.activeElement), { timeout: 5_000 }).toBe(true);
      await l.settled();
      expect(await said.isVisible(), 'the answer left with the question').toBe(true);
      expect(await card.count()).toBe(0);
      expect(apiAsked.slice(askedBefore).filter((key) => key === KEPT)).toEqual([KEPT]);
      await expectItFitsAPhone(page, 'the answer on Wacht op u', NARROW.viewport!.width);
      expectClean(l, 'the question keep or finish, on Wacht op u');
      await page.close();

      // PAUSED, and at no cost: the page its mail opens, and what comes before Finish by the name of its button.
      asks({ why: 'paused', since: '2026-11-28T12:00:00.000Z' });
      FIXTURES[DETAIL] = { ...(FIXTURES[DETAIL] as Record<string, unknown>), status: 'paused' };
      const own = await open(`/mappings/${MAPPING}`, { locale: 'nl', narrow: true });
      const there = own.page.getByRole('group', { name: `${NAME}: houden of afronden?`, exact: true });
      await there.waitFor({ timeout: 15_000 });
      const text = (await there.innerText()).replace(/\s+/g, ' ');
      expect(text).toContain('Gepauzeerd sinds 28 november 2026. Er wordt niets gekopieerd, en de migratie houdt haar plek. Dit kost u niets.');
      expect(text).toContain('Kies daarvoor eerst Controleer en start. Daarna helpt de app u er stap voor stap bij.');
      await own.page.getByRole('link', { name: 'Controleer en start', exact: true }).first().waitFor();
      await expectItFitsAPhone(own.page, "the question on the migration's page", NARROW.viewport!.width);
      expect(apiMisses.slice(missesBefore), 'a page called endpoints with no fixture').toEqual([]);
      expectClean(own, "the question keep or finish, on the migration's page");
      await own.page.close();
    } finally {
      for (const [key, was] of saved) FIXTURES[key] = was;
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * IT STOPS ON A DAY, SINCE NOBODY CONFIRMED IT FOR A YEAR (terms §8, *we do not
 * bill beyond twelve months without your explicit confirmation*; workplan 0189
 * T21, F30). On the narrow phone, in Dutch. The same question and the same two
 * answers, with the day and why above them, also where something is still left
 * to do. It is counted on its person's card, since something does stop. And once
 * it stopped, one sentence says since when, why, and how one goes on, where a
 * pause says what a pause means.
 */
describe('a migration that stops because nobody confirmed it, on a phone of 320 pixels, in Dutch (0189 T21)', () => {
  const LIST = 'GET /api/migrations';
  const ATTENTION = 'GET /api/attention';
  const PROGRESS = 'GET /api/migrations/progress';
  const DETAIL = `GET /api/migrations/${MAPPING}`;
  const KEPT = `POST /api/migrations/${MAPPING}/kept`;
  const NAME = 'Gmail anna.jansen-van-den-berg@gmail.example naar Soverin';

  it('says the day before it stops, and afterwards why it stands still and how to go on', async () => {
    const saved = [LIST, ATTENTION, PROGRESS, DETAIL].map((key) => [key, FIXTURES[key]] as const);
    const mapping = (FIXTURES[LIST] as { mappings: Record<string, unknown>[] }).mappings[0]!;
    const waiting = (FIXTURES[ATTENTION] as { mappings: Record<string, unknown>[] }).mappings[0]!;
    const detail = FIXTURES[DETAIL] as { domainStatus: Record<string, unknown>[] } & Record<string, unknown>;
    const progress = (FIXTURES[PROGRESS] as { mappings: ({ domains: Record<string, unknown>[] } & Record<string, unknown>)[] }).mappings[0]!;
    const asks = (question: Record<string, unknown> | undefined) => {
      FIXTURES[ATTENTION] = { mappings: [{ ...waiting, name: NAME, ...(question ? { keepOrFinish: question } : {}) }] };
    };
    const stands = (over: Record<string, unknown>, phase: string) => {
      FIXTURES[LIST] = { mappings: [{ ...mapping, name: NAME, ...over }] };
      FIXTURES[DETAIL] = { ...detail, name: NAME, ...over, domainStatus: [{ ...detail.domainStatus[0], phase }] };
      FIXTURES[PROGRESS] = { mappings: [{ ...progress, domains: [{ ...progress.domains[0], phase }] }] };
    };
    stands({}, 'active');
    asks({ why: 'a_year', since: '2027-02-12T12:00:00.000Z', plan: 'small', stopsFrom: '2028-02-01' });
    FIXTURES[KEPT] = new FromBody(() => {
      asks(undefined);
      // Something is left to do in it, so nothing asks again before the next year is over.
      return { id: MAPPING, kept: true, askedAgainFrom: null };
    });
    const [missesBefore, askedBefore] = [apiMisses.length, apiAsked.length];
    try {
      // MIGRATIONS: counted for its person, with the day in its line, and the way to the page where it is answered.
      const l = await open('/mappings', { locale: 'nl', narrow: true });
      const line = l.page.locator('[data-keep-or-finish-link]');
      await line.waitFor({ timeout: 15_000 });
      expect((await line.innerText()).replace(/\s+/g, ' ')).toBe(
        'U hebt deze migratie voor het laatst bevestigd op 12 februari 2027. Stopt op 1 februari 2028, tenzij u kiest. Houden of afronden?',
      );
      const counted = l.page.getByRole('region', { name: 'Anna' }).getByRole('link', { name: 'Wacht op u: 1 →', exact: true });
      expect(await counted.getAttribute('href')).toBe(`/people/${PERSON}#migrations`);
      await expectItFitsAPhone(l.page, 'the day in its line on Migrations', NARROW.viewport!.width);
      await line.getByRole('link', { name: `${NAME}: houden of afronden?`, exact: true }).tap(); // keepOrFinish.of
      await l.page.waitForURL((u) => u.pathname === `/mappings/${MAPPING}`, { timeout: 10_000 });

      // ITS OWN PAGE, where the mail about one migration leads too.
      const card = l.page.getByRole('group', { name: `${NAME}: houden of afronden?`, exact: true });
      await card.waitFor({ timeout: 15_000 });
      expect((await card.innerText()).replace(/\s+/g, ' ')).toBe(
        [
          'Houden of afronden?',
          'U hebt deze migratie voor het laatst bevestigd op 12 februari 2027. Tot u de migratie afrondt, telt ze mee voor uw pakket, deze maand Klein.',
          'We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt. Zonder antwoord wordt er vanaf 1 februari 2028 niets meer gekopieerd, en telt de migratie niet meer mee.',
          'Houden',
          'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket.',
          'Afronden',
          'Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
        ].join(' '),
      );
      await expectItFitsAPhone(l.page, "the day on the migration's page", NARROW.viewport!.width);
      await card.getByRole('button', { name: 'Houden', exact: true }).press('Enter');
      const said = l.page.getByText('U houdt deze migratie.', { exact: true }); // keepOrFinish.kept.noDay
      await said.waitFor({ timeout: 10_000 });
      await expect.poll(() => said.evaluate((el) => el === document.activeElement), { timeout: 5_000 }).toBe(true);
      await l.settled();
      expect(apiAsked.slice(askedBefore).filter((key) => key === KEPT)).toEqual([KEPT]);
      expectClean(l, 'the question with a day on it');
      await l.page.close();

      // NOBODY ANSWERED, and the day has come. Its lines say why it stands still, and the link opens the way on.
      stands({ status: 'paused', stoppedUnconfirmed: '2028-02-01' }, 'ready');
      const s = await open('/mappings', { locale: 'nl', narrow: true });
      const stopped = s.page.locator('[data-stopped-unconfirmed]');
      await stopped.waitFor({ timeout: 15_000 });
      expect((await stopped.innerText()).replace(/\s+/g, ' ')).toBe(
        'Gestopt op 1 februari 2028. U hebt deze migratie twaalf maanden niet bevestigd, dus ze telt niet meer mee voor uw pakket. Wat gekopieerd is, blijft staan. Om verder te gaan waar ze gebleven was, kiest u Controleer en start.',
      );
      expect(await s.page.locator('[data-paused]').count(), 'a pause keeps its place, and this one gave it back').toBe(0);
      await expectItFitsAPhone(s.page, 'one that stopped, on Migrations', NARROW.viewport!.width);
      await s.page.getByRole('link', { name: `${NAME}`, exact: true }).tap();
      await s.page.waitForURL((u) => u.pathname === `/mappings/${MAPPING}`, { timeout: 10_000 });
      await stopped.waitFor({ timeout: 15_000 });
      await expectItFitsAPhone(s.page, 'one that stopped, on its own page', NARROW.viewport!.width);
      expect(await stopped.getByRole('link', { name: 'Controleer en start', exact: true }).getAttribute('href')).toBe(`/mappings/${MAPPING}/confirm`);
      expect(apiMisses.slice(missesBefore), 'a page called endpoints with no fixture').toEqual([]);
      expectClean(s, 'a migration that stopped unconfirmed');
      await s.page.close();
    } finally {
      for (const [key, was] of saved) FIXTURES[key] = was;
      delete FIXTURES[KEPT];
    }
  });
});

/**
 * A PASSWORD THE MEMBER TYPES (workplan 0189 T4, F8), on a phone, in Dutch. The
 * card for another mail provider asked for *Wachtwoord* and said nothing under
 * it. A normal password came back refused, and nothing said what becomes of
 * one that is accepted. The box now says which password many providers want,
 * its fold says what an app password is, and under it stand what becomes of
 * the password and the privacy policy.
 */
describe('a card that takes a password, on a phone, in Dutch (0189 T4)', () => {
  it('says which password many providers want, what an app password is, and what becomes of it', async () => {
    const added: Record<string, unknown> = {
      'GET /api/connections': { connections: [] },
      'GET /api/provider-accounts': {},
      'GET /api/provider-clients': {},
    };
    const before = Object.fromEntries(Object.keys(added).map((key) => [key, FIXTURES[key]]));
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      await page.getByRole('button', { name: 'Account toevoegen', exact: true }).tap();
      const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
      await form.waitFor({ timeout: 10_000 });
      await form.getByRole('button', { name: /^Een andere mailaanbieder/ }).tap();
      const box = form.getByLabel(/^Wachtwoord/);
      await box.waitFor({ timeout: 10_000 });

      // Under the box: which password, and in its fold what an app password is (account.password.hint, .why).
      const hint = form.getByText('Veel aanbieders vragen hier een app-wachtwoord, niet het gewone wachtwoord.', { exact: true });
      await hint.waitFor({ timeout: 10_000 });
      expect((await hint.boundingBox())!.y, 'the sentence stands above the box it is about').toBeGreaterThan((await box.boundingBox())!.y);
      await openEveryFold(page);
      await form
        .getByText('Een app-wachtwoord is een apart wachtwoord dat u voor één app maakt, in de beveiligingsinstellingen bij de aanbieder.', { exact: false })
        .waitFor({ timeout: 10_000 });

      // What becomes of it, with the privacy policy beside it, before the button that sends it (account.password.kept).
      const notice = form.locator('[data-password-notice]');
      expect((await notice.innerText()).replace(/\s+/g, ' ')).toContain(
        'Wij bewaren het versleuteld, en geen scherm toont het nog. Wie de server van Ownpace beheert, kan het technisch gezien lezen. Verwijdert u het account onder Accounts, dan is onze kopie weg.',
      );
      const policy = notice.getByRole('link', { name: /^Privacyverklaring/ });
      expect(await policy.getAttribute('href')).toMatch(/^https:\/\/[^/]+\/nl\/privacy\.html$/);
      expect(await policy.getAttribute('target')).toBe('_blank');
      const send = form.getByRole('button', { name: 'Toevoegen en testen', exact: true }); // connections.addAndTest
      expect((await notice.boundingBox())!.y, 'the notice stands under the button').toBeLessThan((await send.boundingBox())!.y);
      await expectItFitsAPhone(page, 'the account form with a password box');

      expect(apiMisses.slice(missesBefore), 'the account form called endpoints with no fixture').toEqual([]);
      expectClean(l, 'a card that takes a password, on a phone, in Dutch');
      await page.close();
    } finally {
      for (const [key, was] of Object.entries(before)) {
        if (was === undefined) delete FIXTURES[key];
        else FIXTURES[key] = was;
      }
    }
  });
});

/**
 * BOXES A PHONE CAN FILL, IN DUTCH (workplan 0189 T11 and T20; the review of
 * 2026-12-27, F7).
 *
 * The review found the account form fighting the phone it was opened on. Every
 * box had letters of 14 pixels, so an iPhone zoomed in when one took focus and
 * stayed zoomed in. An address went into a plain text box, which starts with a
 * capital and corrects words. A password was marked as a new one, which invites
 * a phone to make one up. Nothing showed what was typed. And the Dutch screen
 * gave an English example.
 *
 * The unit tests hold the box and the two forms that draw it. What only a
 * browser shows is the size the letters are drawn at, which three rules in
 * `apps/web/src/index.css` decide between them. So this asks the served bundle:
 * on a phone, on a phone held sideways (wider than Tailwind's `sm`, and still a
 * finger), and on a desktop, which keeps its 14 pixels. `expectItFitsAPhone`
 * asks the same of every other screen this suite opens on a phone.
 */
describe('boxes a phone can fill, in Dutch (0189 T11)', () => {
  const added: Record<string, unknown> = {
    'GET /api/connections': { connections: [] },
    'GET /api/provider-clients': { google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' },
    'GET /api/provider-accounts': {},
  };
  const letters = (box: Locator): Promise<number> => box.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  /** *Add an account* with the card for any mail provider picked: a host, a port, an address and a password. */
  const theForm = async (page: Page): Promise<Locator> => {
    await page.getByRole('button', { name: 'Account toevoegen', exact: true }).click(); // connections.add
    const form = page.getByRole('region', { name: 'Account toevoegen', exact: true });
    await form.getByRole('button', { name: /^Een andere mailaanbieder/ }).click();
    await form.getByLabel(/^Gebruikersnaam/).waitFor({ timeout: 10_000 }); // account.sourceUsername
    return form;
  };

  it('Add an account on a phone: 16 pixels, the keyboard that fits, a Dutch example, no new password, and Tonen', async () => {
    Object.assign(FIXTURES, added);
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/connections', { locale: 'nl', phone: true });
      const { page } = l;
      const form = await theForm(page);

      const address = form.getByLabel(/^Gebruikersnaam/);
      expect(await address.getAttribute('placeholder')).toBe('naam@voorbeeld.nl'); // account.address.placeholder
      expect(await address.getAttribute('inputmode')).toBe('email');
      expect(await address.getAttribute('autocapitalize')).toBe('none');
      expect(await address.getAttribute('autocorrect')).toBe('off');
      expect(await address.getAttribute('aria-required')).toBe('true');
      expect(await letters(address)).toBe(16);

      const host = form.getByLabel(/^Host/); // account.host
      expect(await host.getAttribute('inputmode')).toBe('url');
      expect(await letters(host)).toBe(16);
      expect(await form.getByLabel(/^Poort/).getAttribute('inputmode')).toBe('numeric'); // account.port

      const password = form.getByLabel(/^Wachtwoord/); // account.sourcePassword
      expect(await password.getAttribute('autocomplete')).toBe('off');
      expect(await letters(password)).toBe(16);
      await password.fill('abcd-efgh-ijkl');
      await form.getByRole('button', { name: 'Tonen', exact: true }).tap(); // account.secret.show
      expect(await password.getAttribute('type')).toBe('text');
      expect(await password.inputValue()).toBe('abcd-efgh-ijkl');
      // Every box of the page, the folds open, and the button beside the password inside its card.
      await expectItFitsAPhone(page, 'Add an account with the password shown');
      await form.getByRole('button', { name: 'Verbergen', exact: true }).tap(); // account.secret.hide
      expect(await password.getAttribute('type')).toBe('password');

      expect(apiMisses.slice(missesBefore), 'the form called endpoints with no fixture').toEqual([]);
      expectClean(l, 'Add an account on a phone');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('a phone held sideways is wider than a narrow screen and still a finger: 16 pixels there too', async () => {
    Object.assign(FIXTURES, added);
    try {
      const sideways = devices['Pixel 7 landscape']!;
      expect(sideways.viewport.width, 'no longer wider than Tailwind’s sm, so this asks nothing').toBeGreaterThan(640);
      const l = await open('/connections', { locale: 'nl', device: sideways });
      const form = await theForm(l.page);
      for (const label of [/^Gebruikersnaam/, /^Host/, /^Poort/, /^Wachtwoord/]) {
        expect(await letters(form.getByLabel(label)), `${label} on a phone held sideways`).toBe(16);
      }
      expect(await boxesAPhoneFights(l.page), 'a box a phone held sideways fights').toEqual([]);
      expectClean(l, 'Add an account on a phone held sideways');
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });

  it('a desktop with a mouse keeps its 14 pixels', async () => {
    Object.assign(FIXTURES, added);
    try {
      const l = await open('/connections', { locale: 'nl' });
      const form = await theForm(l.page);
      for (const label of [/^Gebruikersnaam/, /^Host/, /^Wachtwoord/]) {
        expect(await letters(form.getByLabel(label)), `${label} on a desktop`).toBe(14);
      }
      expectClean(l, 'Add an account on a desktop');
      await l.page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});

/**
 * A PHONE OF 320 PIXELS, AND A LINK OF A REAL SHAPE (workplan 0189 T20, §8).
 *
 * The review found what the suite did not open: its links have hyphens, where
 * a browser can break a line, and a real link's secret is 43 characters with
 * none. And it opened the pages a member uses at 390 pixels only. Opened at
 * 320 with a link of a real shape, two pages were wider than the phone, which
 * zooms out to fit and makes every word smaller:
 *
 *  - on a person's page, the box that shows a link once it is made had a
 *    least width of 16rem, inside a box that is narrower than that;
 *  - on Team, four boxes had a fixed width or the browser's own.
 *
 * Each is as wide as its card on a phone now, and as it was on a desk. The
 * last case walks the pages a member uses, so that the next one is found here.
 */
describe('a phone of 320 pixels, and a link of a real shape (0189 T20)', () => {
  /** A link as the server makes one: its id, a full stop, and a secret of 43 characters with no hyphen. */
  const REAL = 'a0000000-0000-4000-8000-0000000000f2.Zk3Qw9LmN2pXr7TvB4yHc8JdF6gSa1UeO5iRt0PqWxY';
  const ORGANISATION = `GET /api/tenants/${TENANT}`;
  const organisation = {
    id: TENANT,
    name: 'Acme Families',
    slug: 'acme-families',
    createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
  };

  it.each([
    ['nl', 'Iemand uitnodigen', 'E-mailadres'],
    ['en', 'Invite someone', 'Email address'],
  ] as const)('Team fits, with each box as wide as its card (%s)', async (locale, heading, address) => {
    FIXTURES[ORGANISATION] = organisation;
    const missesBefore = apiMisses.length;
    try {
      const l = await open('/tenants', { locale, narrow: true });
      const { page } = l;
      await page.getByRole('heading', { name: heading, exact: true }).waitFor({ timeout: 15_000 }); // tenants.invite.heading
      await l.settled();
      await expectItFitsAPhone(page, `Team (${locale})`, NARROW.viewport!.width);
      // The four boxes that stuck out: each as wide as its card allows, and none squeezed.
      const boxes = [page.locator('#org-phone'), page.locator('#sender-name'), page.locator('#sender-phone'), page.getByLabel(address, { exact: true })];
      for (const box of boxes) {
        const drawn = await box.boundingBox();
        expect(drawn, 'a box of the page is not drawn').not.toBeNull();
        expect(drawn!.width, 'a box is squeezed').toBeGreaterThanOrEqual(200);
        expect(drawn!.x + drawn!.width, 'a box ends past the phone').toBeLessThanOrEqual(NARROW.viewport!.width);
      }
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, `Team at 320 pixels (${locale})`);
      await page.close();

      // On a desk the invite form is one row, as it was: the address, the role and the button.
      const wide = await open('/tenants', { locale });
      await wide.page.getByRole('heading', { name: heading, exact: true }).waitFor({ timeout: 15_000 });
      const form = wide.page.locator('form').filter({ has: wide.page.getByLabel(address, { exact: true }) });
      const [box, press] = [await form.getByLabel(address, { exact: true }).boundingBox(), await form.getByRole('button').boundingBox()];
      expect(Math.abs(box!.y + box!.height - (press!.y + press!.height)), 'on a desk the address and the button stand on two rows').toBeLessThan(4);
      expect(box!.width, 'on a desk the address box is not its usual width').toBe(288);
      await wide.page.close();
    } finally {
      delete FIXTURES[ORGANISATION];
    }
  });

  it("a person's page fits with their link made, of a real shape, in Dutch", async () => {
    // Their mail reads Gmail, so the one link is offered (workplan 0176 T4): one box, where there were two.
    const listKey = 'GET /api/migrations';
    const savedList = FIXTURES[listKey];
    FIXTURES[listKey] = {
      mappings: [{ ...(savedList as { mappings: Record<string, unknown>[] }).mappings[0], sourceType: 'gmail' }],
    };
    const myself = `PUT /api/tenants/${TENANT}/members/me`;
    FIXTURES[myself] = new FromBody((sent) => new Answer(200, {}, { displayName: null, phone: null, ...(sent as object) }));
    const made = `POST /api/people/${PERSON}/links`;
    FIXTURES[made] = new FromBody(() => ({
      id: 'd0000000-0000-4000-8000-0000000000d9',
      purpose: 'one',
      url: `${BASE}/link/${REAL}`,
      expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
      asksUntil: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      expiryDays: 30,
      distribution: 'Send this link yourself.',
      copies: { domains: ['email'], to: ['jmap'] },
      voice: 'nl',
    }));
    const missesBefore = apiMisses.length;
    /** Their link made, as a member makes it. */
    const makeBoth = async (page: Page): Promise<void> => {
      await page.getByRole('heading', { name: 'Voor Anna', exact: true }).waitFor({ timeout: 15_000 }); // person.forThem
      await page.getByLabel('Uw naam, zoals Anna u kent', { exact: true }).fill('Karin'); // personLink.name.label
      await page.getByLabel('Uw telefoonnummer, zoals Anna het heeft', { exact: true }).fill('020 000 0000'); // personLink.phone.label
      await page.getByRole('checkbox', { name: /^Ik heb Anna verteld dat er een link komt/ }).check(); // personLink.told
      await page.getByRole('button', { name: 'Link maken', exact: true }).click(); // personLink.one.issue
      await page.locator('input[readonly]').first().waitFor({ timeout: 10_000 });
      // Both its dates, under the box.
      await page.getByText(/^Anna kan verbinden tot .+\. De pagina werkt tot .+\.$/).waitFor({ timeout: 10_000 });
    };
    /** Each link's box with its *Kopiëren*: what it holds, how wide it is, and whether the button stands beside it. */
    const linkBoxes = (page: Page) =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLInputElement>('input[readonly]')].map((box) => {
          const [b, press] = [box.getBoundingClientRect(), box.nextElementSibling!.getBoundingClientRect()];
          return { holds: box.value, width: Math.round(b.width), right: Math.round(b.right), beside: Math.abs(press.top - b.top) < 12 };
        }),
      );
    try {
      const l = await open(`/people/${PERSON}`, { locale: 'nl', narrow: true });
      const { page } = l;
      await makeBoth(page);
      await l.settled();
      const narrow = await linkBoxes(page);
      // The link whole in its box: the box scrolls, and *Kopiëren* takes all of it.
      expect(narrow.map((b) => b.holds)).toEqual([`${BASE}/link/${REAL}`]);
      for (const box of narrow) {
        expect(box.right, 'a link’s box ends past the phone').toBeLessThanOrEqual(NARROW.viewport!.width);
        expect(box.width, 'a link’s box is squeezed').toBeGreaterThanOrEqual(200);
        expect(box.beside, 'at 320 pixels the button stands beside the box, which leaves the box no room').toBe(false);
      }
      await expectItFitsAPhone(page, "A person's page with their link made", NARROW.viewport!.width);
      expect(apiMisses.slice(missesBefore), 'the page called endpoints with no fixture').toEqual([]);
      expectClean(l, "a person's page at 320 pixels with their link made");
      await page.close();

      // On a desk each box has its button beside it, as it had.
      const wide = await open(`/people/${PERSON}`, { locale: 'nl' });
      await makeBoth(wide.page);
      for (const box of await linkBoxes(wide.page)) {
        expect(box.beside, 'on a desk the button stands under the box').toBe(true);
        expect(box.width).toBeGreaterThanOrEqual(256);
      }
      await wide.page.close();
    } finally {
      FIXTURES[listKey] = savedList;
      delete FIXTURES[myself];
      delete FIXTURES[made];
    }
  });

  it('every page a member uses fits, as it opens, in Dutch', async () => {
    FIXTURES[ORGANISATION] = organisation;
    // One page, walked from address to address: what is measured is each page as it first draws.
    const paths = [
      '/mappings',
      `/people/${PERSON}`,
      `/people/${PERSON}/report`,
      '/connections',
      '/start',
      '/decisions',
      '/deletions',
      '/moves',
      '/failures',
      `/mappings/${MAPPING}`,
      `/mappings/${MAPPING}/sharing`,
      `/mappings/${MAPPING}/verify`,
      `/mappings/${MAPPING}/confirmed`,
      `/mappings/${MAPPING}/finish`,
      `/mappings/${MAPPING}/report`,
      `/mappings/${MAPPING}/who-writes`,
      '/billing',
      '/tenants',
      '/give',
      '/docs',
      '/conditions',
      '/report',
      '/setup',
    ];
    try {
      const l = await open(paths[0]!, { locale: 'nl', narrow: true });
      const { page } = l;
      const wider: string[] = [];
      for (const path of paths) {
        if (path !== paths[0]) await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 30_000 });
        await l.settled();
        await openEveryFold(page);
        const width = await page.evaluate(() => ({ window: window.innerWidth, page: document.documentElement.scrollWidth }));
        const sticksOut = await whatSticksOutOfItsCard(page);
        const fights = await boxesAPhoneFights(page);
        if (width.window !== NARROW.viewport!.width || width.page > NARROW.viewport!.width + 1 || sticksOut.length > 0 || fights.length > 0) {
          wider.push(`${path}: window ${width.window}, page ${width.page}${sticksOut.length ? `, sticks out: ${sticksOut.join('; ')}` : ''}${fights.length ? `, a phone fights: ${fights.join('; ')}` : ''}`);
        }
      }
      expect(wider, 'pages that do not fit a phone of 320 pixels').toEqual([]);
      await page.close();
    } finally {
      delete FIXTURES[ORGANISATION];
    }
  }, 180_000);
});

/**
 * THE PAGE A RELATIVE'S SIGN-IN ENDS ON (workplan 0189 T20, §8; findings F24
 * and F27). The provider's screen ends on a page the API draws, with no app
 * behind it. The suite did not open it: not the first time, and not when it
 * is asked for again, which a phone does when the page is pulled down to
 * refresh or its tab is opened again a day later.
 *
 * The first time it says thank you, hands the person their own page as a
 * button first, and shows its address, which is a link of a real shape. The
 * address may break anywhere, so the page is no wider than the phone. *Link
 * kopiëren* is drawn by the page's own script, under the policy the page is
 * served with, so it is here that a policy that forbids the script would show.
 *
 * Asked for again, the sign-in is spent. The page then says what holds either
 * way, and neither that nothing was saved nor which button to press: the
 * person's sign-in was stored, and a relative has no such button.
 */
describe("the page a relative's sign-in ends on, on a phone of 320 pixels, in Dutch (0189 T20)", () => {
  it('says thank you with their own page first, fits with its address of a real shape, and says what holds when asked for again', async () => {
    const api = (await import(join(REPO, 'apps/api/src/routes/migrations/google-consent.ts'))) as {
      readonly grantResultPage: (outcome: Readonly<Record<string, unknown>>, locale?: string, register?: string) => string;
      readonly consentResultPage: (p: Readonly<Record<string, unknown>>) => string;
      readonly callbackPageHeaders: (html: string) => Record<string, string>;
      readonly CONSENT_NOT_AWAITED: { readonly en: string; readonly nl: string };
    };
    /** Their progress link as the ending mints it: a link of a real shape. */
    const OWN_PAGE = `${BASE}/view/a0000000-0000-4000-8000-0000000000f4.Zk3Qw9LmN2pXr7TvB4yHc8JdF6gSa1UeO5iRt0PqWxY`;
    const CALLBACK = 'GET /api/migrations/google/callback';
    let asked = 0;
    // As the route answers: the ending once, and from then on a sign-in nobody is waiting for.
    FIXTURES[CALLBACK] = new PageAt(() => {
      asked += 1;
      const html =
        asked === 1
          ? api.grantResultPage({ ok: true, provider: 'google', progressUrl: OWN_PAGE, permission: 'read-only' }, 'nl')
          : api.consentResultPage({ outcome: { ok: false, reason: api.CONSENT_NOT_AWAITED.nl }, locale: 'nl' });
      return { html, headers: api.callbackPageHeaders(html) };
    });
    try {
      const l = await open('/api/migrations/google/callback?state=the-press&code=ui-smoke', { locale: 'nl', narrow: true, signedIn: false });
      const { page } = l;
      const WIDTH = NARROW.viewport!.width;

      // THE FIRST TIME.
      await page.getByRole('heading', { level: 1, name: 'Dank u, het is gelukt', exact: true }).waitFor({ timeout: 10_000 }); // GRANT_ENDING.nl.done
      expect(await page.evaluate(() => document.documentElement.lang)).toBe('nl');
      // Their own page: a button first, as wide as the column and high enough for a thumb.
      const open1 = page.getByRole('link', { name: 'Uw eigen pagina openen', exact: true }); // GRANT_ENDING.nl.openIt
      expect(await open1.getAttribute('href')).toBe(OWN_PAGE);
      const button = (await open1.boundingBox())!;
      expect(button.height).toBeGreaterThanOrEqual(60);
      // The column is what the heading fills: the phone less the page's own edge on both sides.
      const column = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
      expect(Math.abs(button.width - column.width), 'the button is not as wide as the column').toBeLessThanOrEqual(1);
      expect(column.width, 'the column is squeezed').toBeGreaterThanOrEqual(WIDTH - 64);
      // Its address under it, whole, and broken over lines where a real link has no place to break.
      const address = page.locator('#progress-link');
      expect(await address.innerText()).toBe(OWN_PAGE);
      const written = (await address.boundingBox())!;
      expect(written.x + written.width, 'the address runs past the phone').toBeLessThanOrEqual(WIDTH);
      expect(await address.evaluate((el) => el.getClientRects().length), 'the address stands on one line').toBeGreaterThan(1);
      expect((await open1.boundingBox())!.y, 'the button stands under the address').toBeLessThan(written.y);
      // *Link kopiëren* is the script's: drawn only where the script ran, under the page's own policy.
      const copy = page.getByRole('button', { name: 'Link kopiëren', exact: true }); // GRANT_ENDING.nl.copy
      await copy.waitFor({ timeout: 5_000 });
      const copyBox = (await copy.boundingBox())!;
      expect(Math.min(copyBox.width, copyBox.height), 'Link kopiëren is smaller than a finger').toBeGreaterThanOrEqual(44);
      await copy.click();
      // Copied, or selected for the phone's own Copy where the browser said no. Said either way.
      const said = page.locator('#copy-status');
      await expect
        .poll(() => said.innerText(), { timeout: 5_000 })
        .toMatch(/^(Gekopieerd\.|Deze browser stond kopiëren niet toe\. De link is geselecteerd: kopieer hem vanaf daar\.)$/); // .copied, .copyRefused
      expect(await said.getAttribute('role')).toBe('status');
      const first = await page.locator('main').innerText();
      expect(first).toContain('U hoeft verder niets te doen, en deze link werkt niet meer.');
      expect(first).toContain('De toegang is alleen-lezen: aan uw kant wordt nooit iets verwijderd of gewijzigd.');
      expect(first).toContain('U kunt dit altijd weer stoppen op uw eigen pagina, hierboven.');
      await expectItFitsAPhone(page, "The page a relative's sign-in ends on", WIDTH);
      expectClean(l, "the page a relative's sign-in ends on");

      // ASKED FOR AGAIN: pulled down to refresh.
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1, name: 'Deze aanmelding kan hier niet meer worden afgerond', exact: true }).waitFor({ timeout: 10_000 }); // OWNER_ENDING.nl.notAwaited
      const again = await page.locator('main').innerText();
      expect(again).toContain('Zag u al dat het gelukt was? Dan is het gelukt, en hoeft u niets meer te doen.'); // .notAwaitedThen
      expect(again).toContain('Zo niet, dan is er niets opgeslagen. Ga terug naar waar u begon en begin opnieuw.');
      // Neither a button a relative does not have, nor a window they did not open.
      expect(again).not.toMatch(/Verbinden met|venster/);
      expect(await page.locator('button, a').count(), 'the page offers a press that goes nowhere').toBe(0);
      await expectItFitsAPhone(page, 'The same page, asked for again', WIDTH);
      expectClean(l, 'the ending, asked for again');
      expect(asked).toBe(2);
      await page.close();
    } finally {
      delete FIXTURES[CALLBACK];
    }
  });
});

/**
 * THE TAB SAYS THE PAGE (workplan 0189 T17, finding F37; criterion 2.4.2).
 *
 * A tab's title is what a screen reader says first on a new page, and what a
 * phone lists when a person holds Back. Three screens kept `index.html`'s
 * English line in Dutch: an address that is no screen, an invitation, and the
 * acceptance screen, which its own case above holds. Every screen of *Start a
 * migration* was called *Migraties*, and so were a person's page and report.
 */
describe('the tab says the page, in Dutch (0189 T17, F37)', () => {
  it('an address that is no screen, an invitation, each screen of Start a migration, a person and their report, and a guide', async () => {
    const { added } = startFlowFixtures();
    Object.assign(FIXTURES, added);
    try {
      // Signed out, straight to an address that is no screen: nothing set a title before it.
      const lost = await open('/hier-staat-niets', { locale: 'nl', signedIn: false });
      await lost.page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      expect(await lost.page.title()).toBe('Pagina niet gevonden — Ownpace'); // notFound.title
      // A guide, as the site's pages link it, before anybody signed in: which guide, then the page.
      await lost.page.goto(`${BASE}/docs/google`, { waitUntil: 'networkidle' });
      await lost.page.getByRole('heading', { level: 2, name: /^Google — / }).waitFor({ timeout: 15_000 });
      await expect.poll(() => lost.page.title(), { timeout: 5_000 }).toBe('Google — Handleidingen — Ownpace');
      await lost.page.close();

      const l = await open('/invitations', { locale: 'nl' });
      const { page } = l;
      await page.getByRole('heading', { level: 1, name: 'U bent uitgenodigd', exact: true }).waitFor({ timeout: 15_000 }); // invite.title
      expect(await page.title()).toBe('U bent uitgenodigd — Ownpace');

      // Start a migration: the screen, then the page. Each screen is one step of Back, with a name of its own.
      await page.goto(`${BASE}/start?person=${PERSON}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 2, name: 'Voor wie?', exact: true }).waitFor({ timeout: 15_000 }); // start.who.heading
      await expect.poll(() => page.title(), { timeout: 5_000 }).toBe('Voor wie? — Migratie starten — Ownpace');
      // The bar keeps the part of the menu the page belongs to.
      expect(await page.locator('[data-top-bar]').innerText()).toContain('Migraties');
      await page.getByRole('button', { name: 'Volgende', exact: true }).click();
      await page.getByRole('heading', { level: 2, name: 'Welk account verlaat of migreert u?', exact: true }).waitFor({ timeout: 10_000 }); // start.from.heading
      await expect.poll(() => page.title(), { timeout: 5_000 }).toBe('Welk account verlaat of migreert u? — Migratie starten — Ownpace');
      await page.goBack();
      await expect.poll(() => page.title(), { timeout: 5_000 }).toBe('Voor wie? — Migratie starten — Ownpace');

      // A person's page says whose it is, and their report whose report.
      await page.goto(`${BASE}/people/${PERSON}`, { waitUntil: 'networkidle' });
      await expect.poll(() => page.title(), { timeout: 10_000 }).toBe('Anna — Ownpace');
      await page.goto(`${BASE}/people/${PERSON}/report`, { waitUntil: 'networkidle' });
      await expect.poll(() => page.title(), { timeout: 10_000 }).toBe('Rapport: Anna — Ownpace'); // migrationReport.person.title

      // A guide, as *Instelstappen* opens it in a tab of its own: two guides open are two names.
      await page.goto(`${BASE}/docs/google`, { waitUntil: 'networkidle' });
      await expect.poll(() => page.title(), { timeout: 10_000 }).toBe('Google — Handleidingen — Ownpace');
      expect(await page.locator('[data-top-bar]').innerText()).toContain('Hulp'); // nav.help
      await page.goto(`${BASE}/docs/apple`, { waitUntil: 'networkidle' });
      await expect.poll(() => page.title(), { timeout: 10_000 }).toBe('Apple (iCloud) — Handleidingen — Ownpace');
      // The list of guides keeps the frame's name.
      await page.goto(`${BASE}/docs`, { waitUntil: 'networkidle' });
      await expect.poll(() => page.title(), { timeout: 10_000 }).toBe('Hulp — Ownpace');

      // And a page with no heading of its own keeps the frame's name for it.
      await page.goto(`${BASE}/mappings`, { waitUntil: 'networkidle' });
      await expect.poll(() => page.title(), { timeout: 10_000 }).toBe('Migraties — Ownpace');
      await page.close();
    } finally {
      for (const key of Object.keys(added)) delete FIXTURES[key];
    }
  });
});
