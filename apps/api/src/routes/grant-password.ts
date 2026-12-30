// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * PUT /api/grant/:link/password — A PASSWORD THE PERSON TYPES THEMSELVES
 * (workplan 0174 §5.3 to §5.7, §7; the owner's D1 to D5 of 2026-11-25; T3).
 *
 * The owner, 2026-11-25: *"I want all sources/targets that supports granting
 * to be able to use the others-grant-page."* The point: no person's password
 * ever has to pass through the one who sets up the migration. So the person
 * types it on their own link, it is tested as the create door tests, and it
 * is stored only when it works.
 *
 *     { "ref": "<the card's ref from GET>", "values": { "password": "…" }, "locale": "nl" }
 *
 * ## The order (§5.3)
 *
 * 1. The caller's limit (§7.4): thirty tests an hour per `req.ip`, before the
 *    link is even read. Then the link: a PERSON'S grant link only (a
 *    migration's own link answers 404, §13), and an open organisation.
 * 2. The body: `application/json` only (415), at most 4 KiB (413), the keys
 *    `ref`, `values` and `locale` and no other, and `values` exactly the
 *    card's person fields, each a non-empty string (400). Nothing of it is
 *    ever echoed.
 * 3. Already connected through this link: 409 `already_connected`, and no
 *    test (§7.2: a replay makes no login and counts no try).
 * 4. A server the owner named by an IP literal: 409 `server_not_a_name`, no
 *    test (§5.8, D3 (a)). A name that resolves inside a private network: 409
 *    `server_not_public`, no test, read by the probe's own rule
 *    (`reachableHost`, 0136 T1) before a try is claimed. A kind whose
 *    provider publishes its server (Apple, Cirrux, Infomaniak) is tried only
 *    against that server, whatever the row says (`pinnedToPublished`).
 * 5. A try is claimed (§5.5, `person-link-tries.ts`): none left, 423
 *    `card_locked` (`locked` until workplan 0182 T3: a code is never its
 *    status's own name), and no test. The sixth try is never tested.
 * 6. The test (§5.4, `password-test.ts`), within the door's budget.
 * 7. A failure: the try kept for `refused_login` (D4) and given back for
 *    anything else, `mapping.grant_refused` written, 422 with the category
 *    and the tries left. Nothing else is written.
 * 8. A success: one transaction (`storePersonPassword`), the link checked
 *    live again inside it (§7.5: a revoke mid-test stores nothing, 401 the
 *    one sentence).
 * 9. After commit: `startWhenGranted`, and the person's progress link, as a
 *    sign-in's ending does. The answer: `{ connected, faces, linkSpent,
 *    progressUrl }`. Never a value.
 *
 * ## The password in no log, audit row, response or URL (§5.6)
 *
 * The route logs the category and the card's `ref`, never `req.body`. The
 * probe's failure is said from its parts and its full text logged under a
 * reference (`probeAnswers`), never returned. A body the parser could not
 * read is answered by `unreadable-body.ts`, which prints none of it. The
 * guard is a test, not a promise: `a-password-the-link-never-says.unit.test.ts`.
 *
 * ## CSRF (§7.3)
 *
 * No cookie and no session ride here: the link is in the path and must be
 * known. JSON only, which a cross-site form cannot send without a preflight.
 *
 * The words for each answer are the page's (T4): this route answers codes,
 * in the one shape every refusal answers since workplan 0182 T3, each with a
 * sentence of ours (`message`), and in both languages (`messageNl`) where the
 * server has the Dutch: the sentences a person may need to forward, and the
 * two its store answers too. The rest the page words itself.
 */

import type { Pool } from 'pg';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { and, eq } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import {
  LINK_SPENT,
  log,
  messagePair,
  pinnedToPublished,
  withoutTheMigrationsOwn,
  type Bilingual,
  type DiscoveryDomain,
  withoutTrailing,
} from '@openmig/shared';
import { HostInsideOurNetwork, reachableHost } from '@openmig/shared/reachable-host';
import { withTenantDb } from '../middleware/auth.ts';
import { refusedAsClosed } from '../closed-organisation.ts';
import { registerOfPerson } from '../person-register.ts';
import { createKnockLimiter, type KnockLimiter } from '../knock-limit.ts';
import { probeAnswers } from '../probe-answer.ts';
import { serverFault } from '../server-fault.ts';
import { writeRefusal } from '../write-refusal.ts';
import type { PersonLinkRequest } from '../types/api.ts';
import { DOOR_BUDGET_MS } from './qualify-and-remember.ts';
import { readGrantRows, storedCredentials } from './migrations/grant-subject.ts';
import {
  PASSWORD_TRIES_PER_LINK,
  readPersonGrantSubject,
  type PersonGrantAccount,
  type PersonGrantSubject,
} from './migrations/person-grant-subject.ts';
import { onePageUrl } from './migrations/progress-page-url.ts';
import { ASK_DATE_PASSED, STOPPED_BY_YOU, whatALinkAsksOf } from './migrations/what-a-link-asks.ts';
import {
  ALREADY_CONNECTED,
  NOTHING_LEFT_TO_GRANT,
  mintPersonProgressLink,
  recordPasswordRefused,
  storePersonPassword,
  type PersonPasswordTarget,
} from './migrations/person-grant-ending.ts';
import { claimATry, giveTheTryBack, keepTheTry } from './migrations/person-link-tries.ts';
import { nameToSave, valueToSave } from './migrations/signed-in-account.ts';
import { startWhenGranted } from './migrations/start-when-granted.ts';
import { runPasswordTest, type PasswordTestDeps, type PasswordTestRun } from './password-test.ts';
import { isAddressLiteral } from './grant-server-domain.ts';
import type { PasswordKind, PasswordTestInput } from './grant-providers.ts';

/** The largest body this route reads (§5.3 step 2). */
export const PASSWORD_BODY_LIMIT_BYTES = 4 * 1024;

/** The longest one value may be: a password, not a document. */
const VALUE_LIMIT = 1024;

/** Tests per caller per hour (§7.4): one process, keyed by `req.ip`, as `knock-limit.ts` says. */
export const PASSWORD_TESTS_PER_HOUR = 30;

/**
 * What each refusal says that answered a code alone until workplan 0182 T3
 * gave every refusal a sentence: ours, in English, for whatever reads the
 * answer. The page words each of these itself, in the reader's language (T4):
 * a test that failed by its category, a locked card by its status, and the
 * rest as a page that went wrong. So none has Dutch here (0182 §3), and none
 * repeats anything that was sent (§5.6).
 */
const SAID = {
  too_many_tests: 'Too many passwords were tested from one place in the last hour. Try again later.',
  json_only: 'Send the password as JSON (application/json).',
  body_too_large: `The body is larger than the ${PASSWORD_BODY_LIMIT_BYTES / 1024} KiB this route reads.`,
  body_not_an_object: 'Send a JSON object with "ref", "values" and "locale".',
  unknown_key: 'Send only "ref", "values" and "locale".',
  ref_missing: 'Send the "ref" of the card, as the grant page read it.',
  values_missing: 'Send "values", an object of the fields the card asks for.',
  values_not_the_fields: `Send exactly the fields the card asks for, each filled in with at most ${VALUE_LIMIT} characters.`,
  refused_login: 'The server did not accept this password.',
  unreachable: 'The server could not be reached. This is not a problem with your password. Try again in a few minutes.',
  face_missing: 'Your password works, but the server gives no access to some of what this link copies.',
  card_locked: 'Too many tries on this link. Ask the person who sent you the link for a new one.',
} as const;

/** The body's refusals (§5.3 step 2), by code. */
type BodyRefused = 'json_only' | 'body_too_large' | 'body_not_an_object' | 'unknown_key' | 'ref_missing' | 'values_missing' | 'values_not_the_fields';

/** When the owner named the server by a number, so the password is not sent to it (§5.8, D3 (a)). */
export const SERVER_NOT_A_NAME: Bilingual = {
  en:
    'This link names its server by a number instead of a name, so your password is not sent to it. ' +
    'Tell the person who sent you the link.',
  nl:
    'Deze link noemt de server met een nummer in plaats van een naam, dus uw wachtwoord wordt er niet ' +
    'naartoe gestuurd. Laat het weten aan de persoon die u de link stuurde.',
  // With je, for a person whose pages say je (workplan 0176 T7, §11).
  nlJe:
    'Deze link noemt de server met een nummer in plaats van een naam, dus je wachtwoord wordt er niet ' +
    'naartoe gestuurd. Laat het weten aan de persoon die je de link stuurde.',
};

type PersonLink = NonNullable<PersonLinkRequest['personLink']>;

/**
 * When the owner named a server that resolves inside a private network, so
 * the password is not sent to it (§5.8, D3 (a)). The probe would refuse it
 * too, by its own rule (`tenantFetch`, `reachableHost`, 0136 T1), but only as
 * `unreachable`, which tells the person to try again in a few minutes. This
 * says what is true: it will never be reached, and the one who sent the link
 * must change it.
 */
export const SERVER_NOT_PUBLIC: Bilingual = {
  en:
    'This link names a server inside a private network, so your password is not sent to it. ' +
    'Tell the person who sent you the link.',
  nl:
    'Deze link noemt een server in een afgeschermd netwerk, dus uw wachtwoord wordt er niet ' +
    'naartoe gestuurd. Laat het weten aan de persoon die u de link stuurde.',
  nlJe:
    'Deze link noemt een server in een afgeschermd netwerk, dus je wachtwoord wordt er niet ' +
    'naartoe gestuurd. Laat het weten aan de persoon die je de link stuurde.',
};

/**
 * Whether a host resolves inside a network, by the probe's own rule: the
 * same check, the same lookup, the same allow list (`reachableHost`, which
 * answers the host as typed when the rule is off, as on the appliance). A
 * name that does not resolve is not answered here: the test says
 * `unreachable`, as before, and counts nothing.
 */
export async function insideANetwork(host: string): Promise<boolean> {
  try {
    await reachableHost(host);
    return false;
  } catch (error) {
    if (error instanceof HostInsideOurNetwork) return true;
    return false;
  }
}

/** The source of the database, resolved on first use, as `grant.ts` does. */
export type PoolSource = () => Pool | LedgerDriver;

/** What the route reaches outside itself, so a test can record the servers. */
export interface PasswordRouteDeps {
  readonly test?: PasswordTestDeps;
  readonly limiter?: KnockLimiter;
  /** Whether a host resolves inside a network (`insideANetwork`), for a test that records the lookup. */
  readonly inside?: (host: string) => Promise<boolean>;
}

/** The limiter, ahead of the link check: a guessed link spends from it too. */
export function passwordLimit(limiter: KnockLimiter): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? 'unknown';
    if (limiter.take(key)) return next();
    res.setHeader('Retry-After', String(limiter.retryAfterSeconds(key)));
    writeRefusal(res, 429, { error: 'too_many_tests', message: SAID.too_many_tests });
  };
}

/**
 * The limiter the route is mounted with: `PASSWORD_TESTS_PER_HOUR`, or
 * `GRANT_PASSWORD_TESTS_PER_HOUR` when a deployment sets it, which, like
 * `ACCESS_REQUEST_MAX_PER_HOUR`, is refused rather than ignored when it is
 * not a positive whole number (hard rule 9). Unless `TRUST_PROXY` is set the
 * key is the ingress, so this is a service-wide cap (`knock-limit.ts`).
 */
export function passwordLimiter(env: NodeJS.ProcessEnv = process.env): KnockLimiter {
  const raw = env.GRANT_PASSWORD_TESTS_PER_HOUR;
  let max = PASSWORD_TESTS_PER_HOUR;
  if (raw !== undefined && raw.trim() !== '') {
    max = Number(raw);
    if (!Number.isInteger(max) || max < 1) {
      throw new Error(
        `GRANT_PASSWORD_TESTS_PER_HOUR must be a positive integer; got ${JSON.stringify(raw)}. ` +
          'It is how many passwords one caller may test on grant links per hour.',
      );
    }
  }
  return createKnockLimiter({ windowMs: 60 * 60 * 1000, max });
}

/** A refusal of the body: its status and its code, said in `SAID`'s words. */
const bodyRefused = (status: 400 | 413 | 415, error: BodyRefused) =>
  ({ ok: false, status, error, message: SAID[error] }) as const;

/** The body, checked (§5.3 step 2): the ref and the values, or the code of what is wrong. */
function readBody(
  req: Request,
):
  | { readonly ok: true; readonly ref: string; readonly values: Record<string, string> }
  | ReturnType<typeof bodyRefused> {
  if (!req.is('application/json')) return bodyRefused(415, 'json_only');
  const declared = Number(req.get('content-length'));
  const body: unknown = req.body;
  const size = Number.isFinite(declared) && declared > 0 ? declared : Buffer.byteLength(JSON.stringify(body ?? null));
  if (size > PASSWORD_BODY_LIMIT_BYTES) return bodyRefused(413, 'body_too_large');
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return bodyRefused(400, 'body_not_an_object');
  const b = body as Record<string, unknown>;
  if (Object.keys(b).some((k) => k !== 'ref' && k !== 'values' && k !== 'locale')) {
    return bodyRefused(400, 'unknown_key');
  }
  if (typeof b.ref !== 'string' || b.ref === '' || b.ref.length > 64) return bodyRefused(400, 'ref_missing');
  const v = b.values;
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bodyRefused(400, 'values_missing');
  const values: Record<string, string> = {};
  for (const [k, value] of Object.entries(v as Record<string, unknown>)) {
    if (typeof value !== 'string' || value.length > VALUE_LIMIT) return bodyRefused(400, 'values_not_the_fields');
    // The login as it reads, without what nobody can see in it; a password as
    // it came, whatever is in it.
    const kept = valueToSave(k, value);
    if (kept === '') return bodyRefused(400, 'values_not_the_fields');
    values[k] = kept;
  }
  return { ok: true, ref: b.ref, values };
}

/** A config object, or nothing. */
function objectOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** The string values of a record. */
function stringValues(record: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(Object.entries(record).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

/**
 * What the test is handed (§5.4): the owner's config with the migration's own
 * account over it, and the stored credentials (the connection's, and for a
 * source the migration's own) with the person's values over them, key by
 * key. Read from the card's first migration: every migration of one card
 * reads one connection and one account.
 */
async function testInput(
  source: Pool | LedgerDriver,
  link: PersonLink,
  account: PersonGrantAccount & { readonly ask: { readonly ok: true; readonly way: 'password'; readonly kind: PasswordKind } },
  values: Record<string, string>,
): Promise<{ readonly input: PasswordTestInput; readonly filled: ReadonlyArray<string> } | null> {
  const first = account.migrations[0];
  if (!first) return null;
  return withTenantDb(link.tenantId, source, async (db) => {
    const rows = await readGrantRows(db, link.tenantId, first.mappingId);
    if (!rows) return null;
    const conn = account.role === 'source' ? rows.source : rows.target;
    if (!conn) return null;
    const override = withoutTheMigrationsOwn(objectOf(account.role === 'source' ? rows.sourceOverride : rows.targetOverride));
    // A kind whose provider publishes its server is tried only there,
    // whatever the row says (§5.8, D3 (a); `pinnedToPublished`). The store
    // writes the same config to the row, so the pass goes where the test went.
    const config = pinnedToPublished(account.ask.kind, { ...objectOf(conn.config), ...override });
    let mine: Record<string, string> = {};
    if (account.role === 'source') {
      const [m] = await db
        .select({ ref: schema.mailboxMapping.sourceSecretRef })
        .from(schema.mailboxMapping)
        .where(and(eq(schema.mailboxMapping.id, first.mappingId), eq(schema.mailboxMapping.tenantId, link.tenantId)));
      mine = stringValues(storedCredentials(m?.ref ?? null));
    }
    const stored = { ...stringValues(storedCredentials(conn.secretRef)), ...mine };
    // A row saved for the person by its address alone (0174 §8.2) keeps the
    // account in its config: the DAV and JMAP logins read `username`. One saved
    // before 2026-12-24 can hold a character nobody can see.
    const user = nameToSave(typeof config.user === 'string' ? config.user : typeof config.username === 'string' ? config.username : '');
    // Stored with the password when the record had none, so the pass logs in
    // as the test did.
    const filled = user && !stored.username && !values.username ? ['username'] : [];
    const credentials = { ...(user ? { username: user } : {}), ...stored, ...values };
    return {
      input: {
        role: account.role,
        kind: account.ask.kind,
        config,
        credentials,
        faces: account.ask.domains as ReadonlyArray<DiscoveryDomain>,
      },
      filled,
    };
  });
}

/** The test, or `unreachable` when it outlived the door's budget (§5.3 step 5). */
async function withinTheDoor(run: Promise<PasswordTestRun>): Promise<PasswordTestRun> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<PasswordTestRun>((resolve) => {
    timer = setTimeout(() => resolve({ test: { ok: false, category: 'unreachable' } }), DOOR_BUDGET_MS);
  });
  try {
    return await Promise.race([run, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The handler, mounted behind the limiter and the link check (`grant.ts`). */
export function passwordThroughLink(pool: PoolSource, deps: PasswordRouteDeps = {}): RequestHandler {
  return async (req: Request, res: Response) => {
    const link = (req as PersonLinkRequest).personLink;
    // A migration's own link has no password page (§13): as if no door were
    // here, in the code and sentence of an address with nothing at it (0182 T3).
    if (!link) return void writeRefusal(res, 404, { error: 'route_not_found', message: 'There is nothing at this address.' });
    const body = readBody(req);
    if (!body.ok) return void writeRefusal(res, body.status, { error: body.error, message: body.message });
    try {
      if (await refusedAsClosed(res, link.tenantId, pool())) return;
      // The person's register (0176 T7): each sentence below says its Dutch in it.
      const register = await registerOfPerson(pool(), link.tenantId, link.personId);
      const subject: PersonGrantSubject | null = await withTenantDb(link.tenantId, pool(), (db) =>
        readPersonGrantSubject(db, link.tenantId, link.personId, process.env, { linkId: link.linkId }),
      );
      const account = subject?.accounts.find((a) => a.ref === body.ref);
      if (!account || account.way !== 'password' || !account.ask.ok || account.ask.way !== 'password') {
        // What the page showed has changed since it was opened: the one
        // sentence this route says for the code, as its store says it too.
        return void writeRefusal(res, 409, { error: 'not_this_account', ...messagePair(NOTHING_LEFT_TO_GRANT, register) });
      }
      const ask = account.ask;
      // Exactly the card's person fields: none missing, none added (§5.3 step 2).
      const personKeys = (account.fields ?? []).filter((f) => f.who === 'person').map((f) => f.key);
      const given = Object.keys(body.values);
      if (given.length !== personKeys.length || !personKeys.every((k) => given.includes(k))) {
        return void writeRefusal(res, 400, { error: 'values_not_the_fields', message: SAID.values_not_the_fields });
      }
      // A replay, or a second tab, tries no login (§7.2): the store's own
      // sentence for it, which says this case too.
      const asked = whatALinkAsksOf(link, account);
      if (asked === 'connected') {
        return void writeRefusal(res, 409, { error: 'already_connected', ...messagePair(ALREADY_CONNECTED, register) });
      }
      // Stopped by the person: the one link holds back, and tries no login (0176 §8.4).
      if (asked === 'stopped') {
        return void writeRefusal(res, 409, { error: 'stopped_by_you', ...messagePair(STOPPED_BY_YOU, register) });
      }
      // Never connected, and the one link's ask date has passed.
      if (asked === 'closed') {
        return void writeRefusal(res, 409, { error: 'ask_date_passed', ...messagePair(ASK_DATE_PASSED, register) });
      }
      // A password is sent to a name, never a number (§5.8, D3 (a)).
      if (account.server && !account.server.published && account.server.hosts.some(isAddressLiteral)) {
        return void writeRefusal(res, 409, { error: 'server_not_a_name', ...messagePair(SERVER_NOT_A_NAME, register) });
      }
      // Nor to a name inside a private network (§5.8, D3 (a)): refused before
      // a try is claimed, so nothing is counted and nothing is sent.
      if (account.server && !account.server.published) {
        const inside = deps.inside ?? insideANetwork;
        for (const host of account.server.hosts) {
          if (await inside(host)) {
            log.info(`[grant] a password on a person's link: server_not_public (ref ${account.ref})`);
            return void writeRefusal(res, 409, { error: 'server_not_public', ...messagePair(SERVER_NOT_PUBLIC, register) });
          }
        }
      }

      const target: PersonPasswordTarget = { linkId: link.linkId, tenantId: link.tenantId, personId: link.personId, ref: account.ref };
      const mappingIds = account.migrations.map((m) => m.mappingId);
      const claim = await claimATry(pool(), target);
      if (!claim.claimed) {
        log.info(`[grant] a password on a person's link: locked (ref ${account.ref})`);
        await recordPasswordRefused(pool(), target, mappingIds, 'locked');
        return void writeRefusal(res, 423, { error: 'card_locked', message: SAID.card_locked });
      }

      const prepared = await testInput(pool(), link, { ...account, ask }, body.values);
      if (!prepared) {
        await giveTheTryBack(pool(), target);
        return void writeRefusal(res, 409, { error: 'not_this_account', ...messagePair(NOTHING_LEFT_TO_GRANT, register) });
      }
      const answers = probeAnswers('testing a password on a grant link', link.tenantId);
      const run = await withinTheDoor(
        runPasswordTest(prepared.input, [...personKeys, ...prepared.filled], answers, deps.test),
      );
      const left = (refusedNow: number) => Math.max(0, PASSWORD_TRIES_PER_LINK - refusedNow);

      if (!run.test.ok) {
        const { category } = run.test;
        let tries: { left: number; locked: boolean };
        if (category === 'refused_login') {
          tries = await keepTheTry(pool(), target);
        } else {
          await giveTheTryBack(pool(), target);
          tries = { left: left(claim.refused - 1), locked: false };
        }
        log.info(`[grant] a password on a person's link: ${category} (ref ${account.ref})`);
        await recordPasswordRefused(pool(), target, mappingIds, category);
        return void writeRefusal(
          res,
          422,
          { error: category, message: SAID[category] },
          { ...(run.test.faces === undefined ? {} : { faces: run.test.faces }), tries },
        );
      }

      // A login that worked is no try.
      await giveTheTryBack(pool(), target);
      const stored = await storePersonPassword(pool(), target, run.test.secret, run.qualification);
      if (!stored.ok) {
        log.info(`[grant] a tested password was not stored: ${stored.code} (ref ${account.ref})`);
        const status = stored.code === 'link_spent' ? 401 : 409;
        const said = stored.code === 'link_spent' ? LINK_SPENT : stored.reason;
        return void writeRefusal(res, status, { error: stored.code, ...messagePair(said, register) });
      }
      log.info(`[grant] a password on a person's link: connected (ref ${account.ref})`);
      // After the commit, as a sign-in's ending: neither can undo the grant.
      await startWhenGranted(pool(), { tenantId: link.tenantId, mappingIds: stored.granted, side: account.role });
      // The one link is their page already: its own address, and no second
      // link (workplan 0176 T4, §8). Every other link is handed its page.
      const base = process.env.WEB_URL === undefined ? undefined : withoutTrailing(process.env.WEB_URL, '/');
      const token = req.params.link;
      const progress =
        link.asksUntil && base && typeof token === 'string'
          ? onePageUrl(base, token)
          : await mintPersonProgressLink(pool(), link);
      res.json({ connected: true, faces: run.test.faces, linkSpent: stored.linkSpent, progressUrl: progress ?? null });
    } catch (error) {
      // A try claimed before a fault stays counted: the safe direction for
      // somebody's password (`person-link-tries.ts`).
      serverFault(res, 'grant_password_failed', 'testing a password on a grant link', error);
    }
  };
}
