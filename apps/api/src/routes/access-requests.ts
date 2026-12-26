// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * `POST /api/access-requests` — the front door somebody can actually knock on
 * (workplan 0093 T2).
 *
 * What it replaces: the website's only call to action was `mailto:`, so the
 * first step of becoming a customer was composing an email in whatever client
 * the visitor's browser opened, and the first record of them was an inbox.
 * Invite-only stays (owner decision, 2026-08-22) — this makes the ASKING part
 * of the service; granting is still the owner's own act.
 *
 * **Unauthenticated, on purpose, like `/health`, `/version` and `/metrics`** —
 * and unlike them it WRITES, which is the whole of the risk. Five things carry
 * that:
 *
 *  1. `access_request` grants `app_user` INSERT and nothing else, and its only
 *     RLS policy is for INSERT (migration 0002). Even if this route were
 *     tricked into reading, the database refuses — `permission denied for
 *     table access_request`, pinned by `access-request-under-rls.unit.test.ts`.
 *  2. Every stored field is length-capped here, before the insert. A public
 *     form is otherwise a free 100kb-per-request writeable store
 *     (express.json's default limit is the only other ceiling).
 *  3. A refusing rate limit (`knock-limit.ts`), which is a nuisance gate and
 *     says so — the real protection is the ingress. Sized as a SERVICE-WIDE cap,
 *     because without `TRUST_PROXY` every caller shares the ingress's address.
 *  4. **The response is the same whatever happens.** It never says whether an
 *     address is already known, already granted, or new: a public endpoint that
 *     distinguishes those is an account-enumeration oracle. It is also honest —
 *     from the asker's side all four cases genuinely are "we have it, a human
 *     will read it".
 *  5. A trap: one field, `website`, that the form hides from people
 *     (workplan 0093 T2d; the owner, 2026-10-04). A request that fills it is
 *     answered as received, and nothing is stored or mailed. See
 *     `TRAP_FIELD` below.
 *
 * It holds NO credentials and nothing about a mailbox (hard rule 3, §17): an
 * email address, a name, an organisation, a sentence, and which tier they think
 * they need — which is indicative only, because a tier is DERIVED from what
 * actually runs (ADR-0014) and never picked.
 */

import { Router } from 'express';
import { NOT_FOUND, idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import type { Request, Response } from 'express';
import { Pool } from 'pg';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { withSubject, withSubjectAndTenant, tenant as tenantTable } from '@openmig/ledger';
import { accessRequest, tenantMember } from '@openmig/managed/schema-managed';
import { giveBackDeclinedGift, settingsInLanguage } from '@openmig/managed';
import { authenticateSubject, getDbPool } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { drizzle } from 'drizzle-orm/node-postgres';
import { log, messagePair, organisationNameFrom, type Bilingual } from '@openmig/shared';
import {
  accessGrantedEvent,
  appUrl,
  tell,
  tellOperator,
  type TellOutcome,
} from '../access-notify.ts';
import { ALREADY_IN_AN_ORGANISATION } from '../one-organisation.ts';
import { serverFault } from '../server-fault.ts';
import { refuseInvalid } from '../refuse-invalid.ts';
import { writeRefusal } from '../write-refusal.ts';
import { createKnockLimiter, knockLimitFromEnv, type KnockLimiter } from '../knock-limit.ts';

// A request id that is no UUID is refused under the code a request that is not
// there is (`access_request_not_found`), in the check's own sentence (workplan
// 0182 T3).
const router = idsThatAreNoUuid(Router(), {
  answers: { id: (res: Response) => writeRefusal(res, 404, { error: 'access_request_not_found', message: NOT_FOUND }) },
});

/**
 * The operator's doors' refusals, in the one shape (workplan 0182 T3): no
 * subject on the request; a path that names no request; and a request the
 * subject's view does not hold, absent or not theirs to see alike.
 */
const NOT_SIGNED_IN = { error: 'not_signed_in', message: 'No subject on this request' } as const;
const REQUEST_ID_REQUIRED = { error: 'request_id_required', message: 'Name exactly one request id.' } as const;
const NO_SUCH_REQUEST = { error: 'access_request_not_found', message: 'No such access request.' } as const;

/** The knock's own, past its limit, in both languages: the form shows it to whoever filled it in. */
const TOO_MANY_KNOCKS: Bilingual = {
  en:
    'That is more requests than we expected from one place. Try again later, or write ' +
    'to us directly — nothing is lost.',
  nl:
    'Dat waren meer aanvragen dan wij van één plek verwachten. Probeer het later opnieuw, of ' +
    'schrijf ons rechtstreeks. Er gaat niets verloren.',
};

let _dbPool: Pool | null = null;
function getSharedPool(): Pool {
  if (!_dbPool) _dbPool = getDbPool();
  return _dbPool;
}

/**
 * Built on the first request rather than at import, matching `getSharedPool`
 * above — and for a reason beyond symmetry: the limit is read from the
 * environment, and a module-scope read happens at import time, which in a test
 * run is before the file that configures it has done anything. Reading it here
 * makes the configured value the one that is actually used, whoever imports
 * whom in what order.
 */
let _limiter: KnockLimiter | null = null;
function limiter(): KnockLimiter {
  if (!_limiter) _limiter = createKnockLimiter(knockLimitFromEnv());
  return _limiter;
}

/**
 * THE TRAP (workplan 0093 T2d). The owner's answer of 2026-10-04: *"Honeypot
 * now (Recommended)"* — one hidden field people never see or reach; a
 * submission that fills it gets the same answer, nothing is stored, no mail is
 * sent, and only a count is logged. Not chosen: a time check (the browser
 * supplies the timing, a bot can fake it, and a fast person with autofill
 * could be caught), and parking it behind the hourly limit.
 *
 * WHY `website`. A form-filling bot fills a field by that name readily, and a
 * person never meets it: `RequestAccess.tsx` draws it off-screen, under
 * `aria-hidden`, out of the tab order, with autofill off. No real field of
 * this form, this route or the `access_request` table is called that, and it
 * is not an autofill token (the one for a web address is `url`).
 */
const TRAP_FIELD = 'website';

/**
 * Caps chosen so a person is never truncated and a script gets nowhere. `note`
 * is the only one anybody could bump into: 2000 characters is several
 * paragraphs about what somebody is moving.
 */
const AccessRequestSchema = z.object({
  email: z.string().trim().email().max(320),
  name: z.string().trim().max(200).optional(),
  organisation: z.string().trim().max(200).optional(),
  note: z.string().trim().max(2000).optional(),
  /** ADR-0014's five, or nothing. Not validated against the tier list on
   *  purpose: a stale name here would refuse a request over a label, and the
   *  value is read by a human who knows what the tiers are called. */
  tier: z.string().trim().max(40).optional(),
  locale: z.enum(['en', 'nl']).default('en'),
  /** The trap. Any value, judged by `trapFilled` below, never by the schema:
   *  a type or a length check here would answer a filled trap with a 400 that
   *  names it. It is never stored, so it needs no cap. */
  [TRAP_FIELD]: z.unknown().optional(),
});

/**
 * Did the request fill the trap? Absent, `null`, `''` or only spaces is a
 * field left empty, which is what a person sends. Any other value is filled:
 * a non-empty string, and anything that is not a string at all (a number, a
 * list from a repeated form field), since no person can type one into it.
 */
const trapFilled = (value: unknown): boolean =>
  value === undefined || value === null
    ? false
    : typeof value === 'string'
      ? value.trim() !== ''
      : true;

/**
 * What every accepted knock is told: a new one, a second one while the first
 * is open (below), and one that filled the trap. One value, so the three
 * cannot drift apart. It carries no id and nothing from a row, which is why a
 * request that wrote no row can be answered with it exactly.
 */
const RECEIVED = {
  received: true,
  message: 'Thank you — we have your request. You will hear back by email.',
} as const;

/** Trapped requests since this process started: the only thing the log keeps of them. */
let trappedSinceStart = 0;

/**
 * Who is knocking, for the rate limit only.
 *
 * `req.ip` is Express's, which honours `trust proxy` — see `TRUST_PROXY` in
 * `index.ts`. Unset, this is the INGRESS's address and the limit is
 * service-wide, which is what `DEFAULT_KNOCK_LIMIT` is sized for. Set, it
 * becomes per-caller and the limit can be tightened with
 * `ACCESS_REQUEST_MAX_PER_HOUR`.
 */
const callerKey = (req: Request): string => req.ip ?? 'unknown';

router.post('/', async (req: Request, res: Response) => {
  try {
    if (!limiter().take(callerKey(req))) {
      const retryAfter = limiter().retryAfterSeconds(callerKey(req));
      res.set('Retry-After', String(retryAfter));
      writeRefusal(res, 429, { error: 'too_many_access_requests', ...messagePair(TOO_MANY_KNOCKS) });
      return;
    }

    const parsed = AccessRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      // The field-level detail is the asker's own form coming back to them, so
      // it is safe and it is what makes the form usable.
      refuseInvalid(res, 'invalid_body', parsed.error.issues);
      return;
    }
    const body = parsed.data;

    // WHAT THEIR ORGANISATION MAY BE CALLED (2026-12-25): the name they type
    // here becomes the organisation's when the request is granted, and its
    // invitation mails carry it. Part of the validation, so before the trap,
    // and answered with the one sentence, which the form shows as it is.
    if (body.organisation !== undefined && body.organisation !== '') {
      const named = organisationNameFrom(body.organisation);
      if (!named.ok) {
        writeRefusal(res, 400, { error: named.code, ...messagePair(named.said) });
        return;
      }
      body.organisation = named.name;
    }

    // THE TRAP, after the limit and the validation, so it changes neither: a
    // trapped request spends the caller's bucket like any other, and the answer
    // depends only on what a person could have typed. Its value is not logged,
    // stored or echoed, and neither is anything else from the request.
    //
    // Same status and body as an accepted request. It does not wait for a
    // mail, so it can come back sooner; the code is public, so that hides
    // nothing that matters.
    if (trapFilled(body[TRAP_FIELD])) {
      trappedSinceStart += 1;
      log.info(
        `[access-request] a request filled the trap field (${trappedSinceStart} since this ` +
          'process started); answered as received, nothing kept',
      );
      res.status(201).json(RECEIVED);
      return;
    }

    // NOT `withTenantDb`: there is no tenant. That is the point of this row,
    // and the reason `access_request` has no `tenant_id` on the way in.
    const db = drizzle(getSharedPool());

    /**
     * A SECOND KNOCK WHILE THE FIRST IS UNANSWERED IS NOT A SECOND REQUEST.
     *
     * Migration 0002 deliberately left `email` non-unique, and was right about
     * why: "somebody who asked a year ago may ask again". That reasoning is
     * about requests made in SEQUENCE. Several open at once is a different
     * thing — queue noise for the operator reading it, and until 2026-12-23,
     * when a grant began to ask first, two of them granted were TWO
     * ORGANISATIONS with that person as owner of both. Migration 0020's partial
     * unique index forbids it.
     *
     * THE RULE LIVES IN THE DATABASE BECAUSE IT CANNOT LIVE HERE. This route is
     * anonymous and `access_request` has no SELECT policy at all — knocking is
     * allowed, reading the queue is not — so nothing here can look for an
     * existing request, and a `WHERE NOT EXISTS` would see nothing and always
     * write.
     *
     * AND THE ANSWER IS THE SAME 201, deliberately. Every other outcome of this
     * route tells the caller the same thing, because a different answer for an
     * address that has already asked is a way to find out which addresses have.
     * The sentence stays true: we do have their request. Nothing is masked
     * (hard rule 9) — the duplicate is recorded in the log, where an operator
     * can see it and the stranger cannot.
     */
    // The request's own id, minted here rather than read back: the log names
    // the request by it, never by its address, and `RETURNING` would need a
    // SELECT policy this anonymous door does not have.
    const requestId = randomUUID();
    try {
      await db.insert(accessRequest).values({
        id: requestId,
        email: body.email,
        ...(body.name ? { name: body.name } : {}),
        ...(body.organisation ? { organisation: body.organisation } : {}),
        ...(body.note ? { note: body.note } : {}),
        ...(body.tier ? { tier: body.tier } : {}),
        locale: body.locale,
      });
    } catch (error) {
      // 23505 is unique_violation, narrowed to the index BY NAME so an unrelated
      // constraint still reaches the 500 it deserves.
      //
      // ON THE CAUSE, NOT THE ERROR. drizzle wraps failures in a
      // `DrizzleQueryError` and the driver's `code`/`constraint` live one level
      // down. Reading them off the outer object finds undefined, every time —
      // so the first version of this rethrew and answered a stranger 500 for
      // knocking twice. Caught by its own test, which is the only reason it is
      // not shipping.
      const cause = (error as { cause?: unknown }).cause;
      const pg = (cause ?? error) as { code?: string; constraint?: string };
      if (pg.code !== '23505' || pg.constraint !== 'ux_access_request_one_open_per_email') throw error;
      // Without the address, and so without naming whose request: this door
      // cannot read the queue, so it cannot find the open request's id.
      log.info(
        '[access-request] an address with a request still open asked again — ' +
          'not recorded twice, and told the same thing as the first time',
      );
      // BYTE FOR BYTE what the first knock answers, below. The first version of
      // this wrote `status: 'received'` where the real one says `received:
      // true` — a difference invisible to a person and perfectly visible to
      // anybody probing which addresses have already asked, which is the one
      // thing this arm exists not to reveal. Now both send `RECEIVED`.
      res.status(201).json(RECEIVED);
      return;
    }

    // Logged by the request's id, the one the queue lists it under, and
    // without the address, the note or the name: an access request is
    // somebody's contact details, and logs travel further than the database
    // does (§17).
    log.info(`[access-request] request ${requestId} asked for access (${body.locale})`);

    // TELL THE OPERATOR, and say so when nobody was told.
    //
    // Until this existed the row and that log line were the whole of it: the
    // queue was the intended channel, which works exactly as well as somebody's
    // habit of opening it. Awaited rather than fired and forgotten — an unawaited
    // promise here would let the process finish the response and log the failure
    // into nowhere — but its outcome cannot change the 201, because the request
    // IS recorded and telling the asker otherwise would be false.
    //
    // Note deliberately not passed: it stays in the database where the queue
    // shows it, behind authentication. See the event's own doc.
    const announced = await tellOperator({
      kind: 'access_requested',
      email: body.email,
      ...(body.organisation ? { organisation: body.organisation } : {}),
      ...(body.tier ? { tier: body.tier } : {}),
    });
    if (announced === 'off') {
      // Per request, not once per process. "Nobody was told about THIS one" is
      // a fact about this request, and an operator who believes they are being
      // notified is exactly who rule 9 protects.
      log.warn(
        `[access-request] nobody was told about request ${requestId} — no SMTP configured. ` +
          'Set SMTP_HOST, NOTIFY_FROM and NOTIFY_TO; the request is in the queue either way.',
      );
    } else if (announced === 'failed') {
      log.error(
        `[access-request] could not announce request ${requestId} — the request is recorded ` +
          'and is in the queue, but no mail went out.',
      );
    }

    // 201 and nothing about them. See point 4 above.
    res.status(201).json(RECEIVED);
  } catch (error) {
    serverFault(res, 'access_request_failed', 'recording this request', error);
  }
});

// ============================ Answering the door ============================
//
// Everything below is an OPERATOR's half of the conversation, and every one of
// these handlers is behind `authenticateSubject` rather than `authenticate`:
// an operator acts before any tenant exists, so resolving one would refuse them
// at the door (workplan 0093 T6).
//
// **The middleware is not what authorises them.** Migration 0005's policies
// are: `access_request` is invisible and unwritable unless
// `app.current_user` names a row in `platform_operator`, enforced against the
// `app_user` role the API really connects as. So a non-operator reaching these
// routes gets an empty list and a "not found", because to the database that is
// exactly what the row is. That is why nothing here re-checks "are you an
// operator" in application code and then trusts the answer — the check that
// matters already ran, one layer down, and a route that duplicated it would
// invite somebody to later "simplify" the real one away.

/**
 * The three states a request can be in, as a value rather than a comment.
 *
 * The column is an enum, so a plain `string` from the query string does not
 * type-check against it — which is the compiler asking the question the route
 * has to answer anyway: is what somebody typed in `?state=` one of these.
 */
const REQUEST_STATES = ['open', 'granted', 'declined'] as const;
type RequestState = (typeof REQUEST_STATES)[number];
const isRequestState = (value: unknown): value is RequestState =>
  typeof value === 'string' && (REQUEST_STATES as readonly string[]).includes(value);

/** The columns an operator is shown. `id` is what the decide routes take. */
const QUEUE_COLUMNS = {
  id: accessRequest.id,
  email: accessRequest.email,
  name: accessRequest.name,
  organisation: accessRequest.organisation,
  note: accessRequest.note,
  tier: accessRequest.tier,
  locale: accessRequest.locale,
  state: accessRequest.state,
  tenantId: accessRequest.tenantId,
  decidedBy: accessRequest.decidedBy,
  decidedAt: accessRequest.decidedAt,
  decisionNote: accessRequest.decisionNote,
  createdAt: accessRequest.createdAt,
};

/**
 * GET /api/access-requests — the queue.
 *
 * Open ones first and oldest first within that, because the queue is worked
 * from the top and somebody who asked on Monday should not be behind somebody
 * who asked on Friday. `?state=` narrows it; no filter shows everything, which
 * is what makes a decision reviewable afterwards.
 */
router.get('/', authenticateSubject, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }

    const asked = req.query.state;
    if (asked !== undefined && !isRequestState(asked)) {
      writeRefusal(res, 400, {
        error: 'invalid_query',
        message: `state must be one of ${REQUEST_STATES.join(', ')} — not ${JSON.stringify(asked)}.`,
      });
      return;
    }
    const state = isRequestState(asked) ? asked : undefined;

    const requests = await withSubject(getSharedPool(), userId, async (db) => {
      // `$dynamic()` because the filter is conditional: without it drizzle
      // types a stored builder as already finished and `.where` becomes
      // uncallable.
      const query = db.select(QUEUE_COLUMNS).from(accessRequest).$dynamic();
      const rows = await (state ? query.where(eq(accessRequest.state, state)) : query).orderBy(
        accessRequest.createdAt,
      );
      /**
       * THE GIFT'S MARK (workplan 0172). A request that came with a gift code
       * says so, and from whom: the giver's address, read through the support
       * view under the same operator predicate. Read beside the queue, not
       * joined into it, because `gift` is a row of its own and the queue's
       * columns stay the table's. A gift whose giver has since left reads as
       * a gift from nobody named.
       */
      const marks = (
        (await db.execute(sql`
          SELECT g.redeemed_request_id AS request_id,
                 (SELECT m.email FROM public.support_tenant_members m
                   WHERE m.user_id = g.giver_user_id AND m.tenant_id = g.tenant_id LIMIT 1) AS giver_email
            FROM public.gift g
           WHERE g.redeemed_request_id IS NOT NULL`)) as unknown as { rows: Array<Record<string, unknown>> }
      ).rows;
      const giftOf = new Map(
        marks.map((m) => [String(m.request_id), { from: m.giver_email === null ? null : String(m.giver_email) }]),
      );
      /**
       * LET IN BY A RECOMMENDATION (workplan 0177 §5, D6): a code let this
       * person in at the door, granted with nobody named as having decided it.
       * A request a card made before 0177 and the owner granted carries the
       * mark of its gift and a decider, and is not this.
       */
      return rows.map((r) => {
        const gift = giftOf.get(r.id) ?? null;
        return {
          ...r,
          gift,
          letInByRecommendation: gift !== null && r.state === 'granted' && r.decidedBy === null,
        };
      });
    });

    res.json({ requests });
  } catch (error) {
    serverFault(res, 'access_request_list_failed', 'reading the access queue', error);
  }
});

/**
 * The `:id` from the path, or null if it is not one id.
 *
 * Express types a path parameter as `string | string[]` — a repeated one
 * arrives as an array — so `req.params.id!` is a lie that only shows up as a
 * type error at the query. `tenants/index.ts` guards the same way.
 */
function pathId(req: AuthenticatedRequest): string | null {
  const raw = req.params.id;
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

const DecisionSchema = z.object({
  /** Free text a human wrote about the decision. Not shown to the asker. */
  note: z.string().trim().max(2000).optional(),
  /** What to call the organisation. Defaults to what they told us. */
  organisationName: z.string().trim().min(1).max(200).optional(),
});

/**
 * A decline, which can be a quiet one.
 *
 * **`notify` exists on this decision and not on the other**, and that asymmetry
 * is the point rather than an oversight. A grant that is not announced is a
 * grant nobody can use — the person has no way to learn they may sign in — so
 * there is nothing to opt out of. A decline is a courtesy, and the form it
 * answers is PUBLIC and rate-limited: `test@test.test` and a line of casino
 * spam both reach this queue, and mailing a refusal to a forged address means
 * mailing a stranger who never wrote to us. The operator can see which is which;
 * the server cannot.
 *
 * Defaulted to true so the quiet path is always deliberate — an operator who
 * sends nothing has unticked a box, not forgotten to tick one.
 */
const DeclineSchema = DecisionSchema.extend({
  notify: z.boolean().default(true),
});

/**
 * What became of the courtesy email, as the operator's screen says it.
 *
 * `tell`'s three, plus the one it never gets an opinion about: `skipped` is a
 * decision a human made here, not something that happened to a send. Keeping it
 * out of `TellOutcome` keeps that module honest — it reports on attempts, and
 * this was not one.
 */
type NotifiedOutcome = TellOutcome | 'skipped';

/**
 * POST /api/access-requests/:id/grant — say yes, and mean it.
 *
 * Granting is not a flag. It creates the organisation and its first owner, in
 * the SAME transaction that marks the request granted, because the three facts
 * are one fact: a tenant nobody asked for, or a request pointing at an
 * organisation that does not exist, are both worse than a failure.
 *
 * **The owner row is an INVITATION, not a member.** The person has not signed
 * in yet — they have no subject, and there is no way to know one before they
 * do. Inventing one keyed on their email would mean anybody who can create an
 * account with that address gets the organisation. So the row is written the
 * way `members.ts` already writes one (`status: 'invited'`, a `pending:` user
 * id), and `claimRequestedMembership` binds it to a real subject on first
 * sign-in — only against an email the issuer says it VERIFIED, and only for
 * somebody in no organisation yet.
 */
router.post('/:id/grant', authenticateSubject, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }
    const id = pathId(req);
    if (!id) {
      writeRefusal(res, 400, REQUEST_ID_REQUIRED);
      return;
    }
    const parsed = DecisionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      refuseInvalid(res, 'invalid_body', parsed.error.issues);
      return;
    }
    // The name the operator types is held to the shape every typed name is
    // (2026-12-25), below, once the request is read: what comes back may be
    // the request's own word, which nobody typed.
    const typed = parsed.data.organisationName;

    // Minted here, not by the database: the tenant policies key on
    // `app.current_tenant`, so the scope has to be known BEFORE the insert.
    const tenantId = randomUUID();

    const outcome = await withSubjectAndTenant(getSharedPool(), userId, tenantId, async (db) => {
      // LOCKED, so a second press waits here and then reads what the first one
      // decided. Read without a lock, two presses at the same moment both found
      // it open and made two organisations (2026-12-23).
      const [request] = await db
        .select(QUEUE_COLUMNS)
        .from(accessRequest)
        .where(eq(accessRequest.id, id))
        .for('update');

      // Invisible and absent are the same answer here, deliberately: a
      // non-operator must not be able to tell whether an id exists.
      if (!request) return { kind: 'notFound' } as const;
      if (request.state !== 'open') return { kind: 'decided', state: request.state } as const;

      /**
       * IS THIS ADDRESS IN AN ORGANISATION ALREADY, OR INVITED TO ONE?
       *
       * An account has one organisation (`one-organisation.ts`), so a grant to
       * somebody who has one makes an organisation they can never open. It was
       * refused only for an OWNER, with a field that went ahead anyway, and
       * going ahead locked them out of both (2026-12-23). An open invitation
       * counts, as it does for a recommendation's code (managed 0076): one of
       * the two would be refused at the door, and here the operator can ask
       * which they want.
       *
       * Read through `support_tenant_members`, not `tenant_member`: this
       * transaction runs scoped to the NEW tenant, so tenant RLS would hide
       * every organisation except the one being created — the read would come
       * back empty and the check would pass for exactly the case it exists to
       * catch. The support view crosses that boundary on the strength of the
       * same `platform_operator` predicate this route already requires, so no
       * new authority is invented for it.
       *
       * `lower(btrim(...))` because that is how the rest of this system decides
       * two addresses are one person (`auth.ts`), and how migration 0020's index
       * decides it too. Three copies of a rule would be two too many; this
       * follows the one that was already there.
       *
       * Removed and declined rows do not count: somebody taken off an
       * organisation, or who said no to one, is not in it. Nor does a row
       * waiting in an organisation that is closed or being erased, which takes
       * nobody in (0139 T7 (b)).
       */
      const held = await db.execute(
        sql`SELECT DISTINCT t.tenant_name
              FROM public.support_tenant_members m
              JOIN public.support_tenants t ON t.tenant_id = m.tenant_id
             WHERE lower(btrim(m.email)) = lower(btrim(${request.email}))
               AND (m.status IN ('active', 'suspended')
                    OR (m.status = 'invited' AND t.tenant_status IN ('active', 'suspended')))
             ORDER BY t.tenant_name`,
      );
      const already = (held.rows as Array<{ tenant_name: string }>).map((r) => r.tenant_name);
      if (already.length > 0) {
        // Refused BEFORE the insert, so nothing half-happens: no tenant, no
        // membership, and the request stays open for whatever is decided next.
        return { kind: 'inOneAlready', organisations: already } as const;
      }

      // THE OWNER'S OWN NUMBER (workplan 0177 §20.4; the owner, 2026-11-26,
      // D17: "no, ik will count"): nothing here refuses a yes, at the number
      // or past it. The owner keeps count on the screens that show it, from
      // `GET /api/gifts/operator`.

      // A NAME SOMEBODY TYPED, OR THE REQUEST'S OWN WORD (2026-12-26). A name
      // typed on the operator's card is held to the shape every typed name is.
      // Until this day the card filled its box with what the request says,
      // their address when they gave nothing else, and sent that back as the
      // name. An address has not the shape of a name, so from 2026-12-25
      // nobody who had asked with an address alone could be let in: the owner
      // met it the morning after it went live. What is refused and stands in
      // the request as it came was typed by nobody, and the organisation is
      // named as with the box left empty. Any other address is still refused.
      let typedName: string | undefined;
      if (typed !== undefined) {
        const named = organisationNameFrom(typed);
        if (named.ok) {
          typedName = named.name;
        } else if (![request.organisation, request.name, request.email].some((own) => own?.trim() === typed)) {
          return { kind: 'nameRefused', code: named.code, said: named.said } as const;
        }
      }

      const name = typedName ?? request.organisation ?? request.name ?? request.email;

      // Its mails in the language they asked in, until its owner chooses.
      await db
        .insert(tenantTable)
        .values({ id: tenantId, name, status: 'active', settings: settingsInLanguage(request.locale) });

      await db.insert(tenantMember).values({
        tenantId,
        // Same placeholder shape `members.ts` uses, and for the same reason:
        // `user_id` is NOT NULL and unique per tenant, and the real subject
        // does not exist yet.
        userId: `pending:${randomUUID()}`,
        email: request.email,
        role: 'owner',
        status: 'invited',
        // WHERE THIS ROW CAME FROM (migration 0021, owner decision
        // 2026-09-01). The person asked, a human read the ask and said yes,
        // and this organisation was created for them with them as its only
        // owner. `claimRequestedMembership` binds it on their first verified
        // sign-in instead of showing them "You have been invited" and asking
        // whether they want the thing they asked for.
        origin: 'requested',
        invitedAt: new Date(),
      });

      await db
        .update(accessRequest)
        .set({
          state: 'granted',
          tenantId,
          decidedBy: userId,
          decidedAt: new Date(),
          ...(parsed.data.note ? { decisionNote: parsed.data.note } : {}),
        })
        .where(eq(accessRequest.id, id));

      // `locale` travels out because the mail is written in the language they
      // asked in (ADR-0013), and the transaction is the only place the row is read.
      return { kind: 'granted', tenantId, name, email: request.email, locale: request.locale } as const;
    });

    if (outcome.kind === 'nameRefused') {
      // Nothing was made, and the request stays open for a name that can be one.
      writeRefusal(res, 400, { error: outcome.code, ...messagePair(outcome.said) });
      return;
    }

    if (outcome.kind === 'inOneAlready') {
      // 409, and it names them: what to do next depends on WHICH one it is, and
      // a bare "already in one" sends the operator to go and look. In English
      // only, as every operator's screen is (ADR-0013).
      writeRefusal(
        res,
        409,
        {
          error: ALREADY_IN_AN_ORGANISATION,
          message:
            `That address is already in, or invited to: ${outcome.organisations.join(', ')}. An account can ` +
            'belong to only one organisation, so nothing was created and the request stays open. Ask them ' +
            'which one they want.',
        },
        { organisations: outcome.organisations },
      );
      return;
    }

    if (outcome.kind === 'notFound') {
      writeRefusal(res, 404, NO_SUCH_REQUEST);
      return;
    }
    if (outcome.kind === 'decided') {
      writeRefusal(res, 409, {
        error: 'already_decided',
        message:
          `That request was already ${outcome.state}. Deciding it twice would ` +
          'either create a second organisation or lose the first.',
      });
      return;
    }

    // By the request's id, as the queue lists it; not the address, the note or
    // the name (§17, same rule the knock above follows).
    log.info(`[access-request] granted request ${id}: tenant ${tenantId}`);

    // AFTER the commit, and outside it (workplan 0095 T3). Granting is three
    // writes or none; the email is not a fourth. A mail server that is down
    // must not roll back an organisation that was correctly created — and
    // equally the mail must only ever describe something that actually
    // happened, which is why it is here rather than inside the transaction.
    //
    // `tell` never throws. What it returns goes back to the operator, because
    // "nobody was told" means the manual step is back and they are the only
    // one who can take it.
    const where = appUrl();
    let notified: TellOutcome;
    if (where) {
      // During the alpha the mail says so (workplan 0131 T1): `OWNPACE_STAGE`
      // is read inside `accessGrantedEvent`.
      notified = await tell(
        outcome.email,
        outcome.locale,
        accessGrantedEvent({ organisation: outcome.name, appUrl: where, email: outcome.email }),
        `access request ${id}`,
      );
    } else {
      // `off` to the operator, because what they need to know is the same in
      // both cases: nobody was told, and the manual step is theirs. WHY goes to
      // the log, where it names the variable to set.
      log.error(
        `[access-request] WEB_URL is not set — granted request ${id} but sent no email, ` +
          'because it would have named no address to sign in at',
      );
      notified = 'off';
    }

    res.status(201).json({ tenantId, name: outcome.name, email: outcome.email, notified });
  } catch (error) {
    serverFault(res, 'access_request_grant_failed', 'granting this request', error);
  }
});

/**
 * POST /api/access-requests/:id/decline — say no, and keep the record.
 *
 * No tenant, and nobody deletes the row: `access_request` has no DELETE grant
 * for any person, so a refusal cannot be made to disappear afterwards. That is
 * the queue's whole value as a record. It ages out on a stated date instead:
 * the nightly retention job deletes a declined request 30 days after the
 * decision (workplan 0139 T6, `pruneDeclinedAccessRequests`).
 *
 * **The person is told, unless the operator says not to** (workplan 0095 T5).
 * Somebody who wrote to a business and heard nothing back does not conclude
 * "declined"; they conclude the form is broken, and write again — which is why
 * a silent refusal costs more support than a spoken one. The mail carries no
 * reason and, in particular, NOT the decision note: the queue labels that field
 * "Note (for you, not for them)", and that promise is kept in the type — the
 * `access_declined` event has no fields at all, so there is nothing to leak
 * through and no later edit here can add one.
 */
router.post('/:id/decline', authenticateSubject, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }
    const id = pathId(req);
    if (!id) {
      writeRefusal(res, 400, REQUEST_ID_REQUIRED);
      return;
    }
    const parsed = DeclineSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      refuseInvalid(res, 'invalid_body', parsed.error.issues);
      return;
    }

    const outcome = await withSubject(getSharedPool(), userId, async (db) => {
      const [request] = await db
        .select(QUEUE_COLUMNS)
        .from(accessRequest)
        .where(eq(accessRequest.id, id));

      if (!request) return { kind: 'notFound' } as const;
      if (request.state !== 'open') return { kind: 'decided', state: request.state } as const;

      await db
        .update(accessRequest)
        .set({
          state: 'declined',
          decidedBy: userId,
          decidedAt: new Date(),
          ...(parsed.data.note ? { decisionNote: parsed.data.note } : {}),
        })
        .where(eq(accessRequest.id, id));

      // A request that came with a gift gives the gift back to its giver
      // (workplan 0172 §7, question 2; the owner, 2026-11-25), in this
      // transaction: declined and given back are one fact.
      await giveBackDeclinedGift(db, id);

      // `locale` for the same reason the grant carries it: the refusal is
      // written in the language they asked in (ADR-0013), and this transaction
      // is the only place the row is read.
      return {
        kind: 'declined',
        id: request.id,
        email: request.email,
        locale: request.locale,
      } as const;
    });

    if (outcome.kind === 'notFound') {
      writeRefusal(res, 404, NO_SUCH_REQUEST);
      return;
    }
    if (outcome.kind === 'decided') {
      writeRefusal(res, 409, { error: 'already_decided', message: `That request was already ${outcome.state}.` });
      return;
    }

    log.info(`[access-request] declined request ${outcome.id}`);

    // AFTER the commit and outside it, exactly like the grant: the refusal is
    // recorded whether or not the mail server is reachable, and the mail only
    // ever describes something that already happened.
    //
    // No `appUrl()` here — there is nowhere to send them, which is the whole
    // difference between this email and the other one. So a deployment with no
    // `WEB_URL` can still be polite.
    let notified: NotifiedOutcome;
    if (parsed.data.notify) {
      notified = await tell(outcome.email, outcome.locale, { kind: 'access_declined' }, `access request ${outcome.id}`);
    } else {
      // Logged because it is a decision a person made about another person, and
      // the queue row records the decision but not that it was kept quiet.
      log.info(`[access-request] declined request ${outcome.id} without telling them (operator's choice)`);
      notified = 'skipped';
    }

    res.json({ declined: true, id: outcome.id, notified });
  } catch (error) {
    serverFault(res, 'access_request_decline_failed', 'declining this request', error);
  }
});

export default router;
