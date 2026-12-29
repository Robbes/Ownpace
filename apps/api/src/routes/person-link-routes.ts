// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OWNER'S DOORS TO A PERSON'S LINK (ADR-0035, amended 2026-09-29; workplan
 * 0153 T5 (b), slice 2).
 *
 *  - `POST /api/people/:personId/links` mints one and says its URL once;
 *  - `GET /api/people/:personId/links` lists them, with their states, never a
 *    secret;
 *  - `DELETE /api/people/:personId/links/:linkId` is the kill switch;
 *  - `POST /api/people/:personId/links/:linkId/ask-again` opens the asking on
 *    the person's one link again, for thirty days (workplan 0176 §8.4);
 *  - `POST /api/people/:personId/links/:linkId/extend` extends its page to
 *    ninety days from now (§8.2);
 *  - `GET /api/people/:personId/awaiting-grant` says which of their migrations
 *    wait for their grant, and what it does to each when it lands
 *    (`start-when-granted.ts`), for their page to say beside each.
 *
 * They were `link-routes.ts`'s for a migration, and are the only doors that
 * issue a link since the owner's answer of 2026-10-03 (*"yes, replace the
 * per-migration links"*): owner or admin, the texts accepted before a grant
 * link is made (0139 T3), the deployment's web address known, the live-link
 * limit held under the same lock that still counts a migration's links sent
 * before, and the owner's own expiry. A grant link is refused while nothing of
 * the person's can be granted through it, with each migration's own reason, so
 * a link that works at issue is one the grant page can serve
 * (`person-grant-subject.ts` is both halves' reading).
 *
 * **When every account of theirs is connected**, a grant link asks each of
 * them again (`asksAgain`, managed migration 0036) instead of being refused: a
 * connection can stop working while its token is still held, and since that
 * answer no migration's own link can be made to ask for it instead.
 *
 * **A progress link too** (slice 3), now that the person's progress page
 * exists (`person-progress.ts`): `link-routes.ts`'s rule was that a purpose no
 * page honours is a link that opens nothing. As for a migration's, a progress
 * link grants nothing, so the texts are not asked and the limit does not count
 * it; only the deployment's address is.
 *
 * **One link for the whole journey** (workplan 0176 T4, §8; the owner,
 * 2026-11-26: *"Yes, we work with one link."*; managed migration 0082). Asked
 * for as `purpose: 'one'`: a page that lives ninety days and asks until its
 * ask date, thirty days unless the member chose one or seven (D5). It is
 * held to everything a grant link is held to, since it asks: the texts, the
 * limit, and something of the person's to connect. Its address is its own
 * (`/link/…`), so neither older page is reached through it.
 *
 * ## The owner sends it, Ownpace never does
 *
 * ADR-0035: *"the admin distributes the link, we never do."* So issuing returns
 * a URL to the owner's own screen and sends nothing: no email, no address
 * stored. Ownpace never learns the address, so it cannot leak it, and the
 * person deciding who gets access already knows who they are.
 *
 * ## Shown once
 *
 * The URL is in the `POST` response once. The table holds a sha256, so `GET`
 * answers with states and dates and could not show a URL. An owner who loses a
 * link revokes it and makes another.
 *
 * ## The refusal comes first
 *
 * Every reason a link could not work is checked before the row is written, so
 * a refusal leaves nothing to clean up and no dead link to revoke.
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { z } from 'zod';
import {
  DEFAULT_MAPPING_VIEW_LINK_EXPIRY_DAYS,
  MAPPING_LINK_LIFETIMES,
  MAPPING_LINK_PURPOSES,
  expiryFromDays,
  type MappingLinkPurpose,
} from '@openmig/ledger';
import {
  extendPersonLinkPage,
  listPersonLinks,
  readPerson,
  readPersonVoice,
  revokePersonLink,
  setPersonVoice,
} from '@openmig/managed';
import { DISCOVERY_DOMAINS, PERSON_NOT_FOUND, PERSON_VOICES, log, withoutTrailing, type DiscoveryDomain } from '@openmig/shared';
import { authenticate, getDbPool, requireRole, withTenantDb } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { serverFault } from '../server-fault.ts';
import { writeRefusal } from '../write-refusal.ts';
import { refusedUntilAccepted } from '../conditions-not-accepted.ts';
import { grantLinkAsk, viewLinkRefusal } from './migrations/grant-link-readiness.ts';
import { grantReadiness, readGrantRows } from './migrations/grant-subject.ts';
import { readPersonGrantSubject, type PersonGrantAccount } from './migrations/person-grant-subject.ts';
import { askAgainWithinTheLimit, atTheLimit, issuePersonLinkWithinTheLimit } from './migrations/live-link-limit.ts';
import { aLinkAsksFor } from './migrations/what-a-link-asks.ts';
import { awaitingTheirGrant } from './migrations/start-when-granted.ts';
import { onePageUrl } from './migrations/progress-page-url.ts';

const router = idsThatAreNoUuid(Router({ mergeParams: true }), {
  checkedByItsRoutes: {
    personId: 'its person reader after sign-in, 404 person_not_found (a-link-for-a-person.unit.test.ts)',
    linkId: 'checked by the one route that takes it, after its person (a-link-for-a-person.unit.test.ts)',
  },
});

let _dbPool: ReturnType<typeof getDbPool> | null = null;
function pool() {
  if (!_dbPool) _dbPool = getDbPool();
  return _dbPool;
}

/** The two roles that may hand out a door, as for a migration's link. */
const MAY_ISSUE = ['owner', 'admin'] as const;

/** An id's shape, checked before it reaches a uuid column (`people.ts`'s). */
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A link that is not this person's, or no link (404 `link_not_found`, as a migration's links say it). */
const NO_SUCH_LINK = 'No such link for this person';

/**
 * Both purposes, and the expiry checked against the purpose. The two lifetimes
 * differ by design (ADR-0035): a grant link's 1, 7 or 30 days on a progress
 * link would re-impose the credential's window on the page meant to outlive
 * it. `purpose` defaults to `'grant'`.
 *
 * Nothing asks how the person knows the member who makes the link: the
 * owner, 2026-11-26, reversing workplan 0176's D7 (*"Does the relationship
 * matter and need to be registered? I would like not to..."*). A `relation`
 * sent anyway is not read, as any other field this schema does not name.
 */
/**
 * What a member may ask for: the two purposes a link ever had, and the one
 * link that does both jobs (workplan 0176 T4). `one` is this door's word and
 * no purpose of the table's: its row is a page with an ask date.
 */
const ISSUE_PURPOSES = [...MAPPING_LINK_PURPOSES, 'one'] as const;
type IssuePurpose = (typeof ISSUE_PURPOSES)[number];

/** How long the one link asks when the member says nothing: thirty days (0176 §1, D5). */
const ONE_LINK_ASKS_DAYS = 30;

/** The lifetimes offered for what was asked for: the one link asks for as long as a grant link may. */
const offeredDays = (purpose: IssuePurpose): readonly number[] =>
  MAPPING_LINK_LIFETIMES[purpose === 'one' ? 'grant' : purpose].days;

const IssueSchema = z
  .object({
    purpose: z.enum(ISSUE_PURPOSES).optional(),
    expiryDays: z.number().int().optional(),
    // How the person's own pages speak to them, kept with the person (0176
    // T7, D8 (a)): left out, it stays as it was; null unsets it.
    voice: z.enum(PERSON_VOICES).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.expiryDays === undefined) return;
    const allowed = offeredDays(value.purpose ?? 'grant');
    if (!allowed.includes(value.expiryDays)) {
      ctx.addIssue({ code: 'custom', path: ['expiryDays'], message: 'not an offered expiry' });
    }
  });

/**
 * WHAT A PERSON'S LINK COPIES, AND WHERE TO (workplan 0176 T8, §12), for the
 * message the member sends with it: the data types its accounts are asked
 * for, in the scope table's order, and the destinations' kinds, in the order
 * met, a source's destinations first. Kinds and codes, never an address: the
 * member's screen words them in the person's language.
 */
function whatTheLinkCopies(accounts: ReadonlyArray<PersonGrantAccount>): { domains: DiscoveryDomain[]; to: string[] } {
  const domains = DISCOVERY_DOMAINS.filter((d) => accounts.some((a) => a.ask.ok && a.ask.domains.includes(d)));
  const to: string[] = [];
  const add = (kind: string) => {
    if (kind && !to.includes(kind)) to.push(kind);
  };
  for (const a of accounts.filter((x) => x.role === 'source')) for (const m of a.migrations) add(m.to.provider);
  for (const a of accounts.filter((x) => x.role === 'target')) add(a.provider);
  return { domains, to };
}

/** The browser-facing address, or null when this deployment cannot say. */
function webUrl(): string | null {
  const raw = process.env.WEB_URL;
  return raw ? withoutTrailing(raw, '/') : null;
}

/** The tenant and the person the route names, or the answer already sent. */
async function scopedPerson(
  req: AuthenticatedRequest,
  res: Response,
): Promise<{ tenantId: string; personId: string; name: string; migrations: readonly string[] } | null> {
  const tenantId = req.tenantId;
  if (!tenantId) {
    writeRefusal(res, 401, { error: 'not_signed_in', message: 'Tenant ID not found' });
    return null;
  }
  const personId = req.params.personId;
  const notFound = () =>
    writeRefusal(res, 404, { error: PERSON_NOT_FOUND, message: 'There is no such person in this organisation.' });
  if (typeof personId !== 'string' || !ID.test(personId)) {
    notFound();
    return null;
  }
  const person = await withTenantDb(tenantId, pool(), (db) => readPerson(db, tenantId, personId));
  if (!person) {
    notFound();
    return null;
  }
  return {
    tenantId,
    personId,
    name: person.displayName ?? 'This person',
    migrations: person.migrations.map((m) => m.id),
  };
}

/**
 * Why nothing of this person's can be granted through a link, in the owner's
 * words: each of their migrations' own reason from `grantLinkAsk`, once each.
 */
async function whyNothingToGrant(tenantId: string, name: string, migrations: readonly string[]): Promise<string> {
  if (migrations.length === 0) return `${name} has no migrations yet. Add one before making a link.`;
  const reasons = await withTenantDb(tenantId, pool(), async (db) => {
    const found: string[] = [];
    for (const mappingId of migrations) {
      const decided = grantLinkAsk(grantReadiness(await readGrantRows(db, tenantId, mappingId)));
      const reason = decided.ok ? null : decided.refusal.reason;
      if (reason && !found.includes(reason)) found.push(reason);
      // The deployment's side, by name, for whoever runs it (the owner,
      // 2026-10-14): the owner's sentence says only that it is ours.
      if (!decided.ok && decided.refusal.operatorDetail) {
        log.warn(
          `[api] no grant link for migration ${mappingId} (${decided.refusal.code}): ${decided.refusal.operatorDetail}`,
        );
      }
    }
    return found;
  });
  return (
    `None of ${name}'s migrations can be granted through a link. ` +
    (reasons.length > 0
      ? reasons.join(' ')
      : 'Each Google account of theirs is read through two different Google applications, so one sign-in ' +
        'cannot serve its migrations. Set them up with the same one.')
  );
}

router.post(
  '/:personId/links',
  authenticate,
  requireRole(...MAY_ISSUE),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scopedPerson(req, res);
      if (!s) return;
      const parsed = IssueSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const offered = ISSUE_PURPOSES.map((p) => `${p}: ${offeredDays(p).join(', ')}`).join('; ');
        return void writeRefusal(res, 400, {
          error: 'invalid_body',
          message:
            `Send { purpose, expiryDays, voice }. The expiries offered, in days, are — ${offered}. ` +
            `A voice is one of ${PERSON_VOICES.join(', ')}, or null.`,
        });
      }
      const asked: IssuePurpose = parsed.data.purpose ?? 'grant';
      // The one link is a page that asks: a `view` row with an ask date.
      const purpose: MappingLinkPurpose = asked === 'one' ? 'view' : asked;
      const asks = asked !== 'view';
      // A progress link grants nothing, and is not asked about (0139 T3).
      if (asks && (await refusedUntilAccepted(res, s.tenantId, req.userId, pool()))) return;

      const base = webUrl();
      const noAddress = viewLinkRefusal({ hasWebUrl: base !== null });
      if (noAddress) {
        if (noAddress.operatorDetail) log.warn(`[api] no person link (${noAddress.code}): ${noAddress.operatorDetail}`);
        return void writeRefusal(res, 409, { error: noAddress.code, message: noAddress.reason });
      }

      // A grant link asks for each account of theirs that is not connected,
      // or, when every one is, for each again (the header says why).
      let asksAgain: string[] | null = null;
      // Said to the member: every account was connected, so each is asked again.
      let everyConnected = false;
      // Said to the member: the new link asks again for what the person stopped.
      let asksAfterAStop = false;
      let copies: { domains: DiscoveryDomain[]; to: string[] } | null = null;
      if (asks) {
        const subject = await withTenantDb(s.tenantId, pool(), (db) =>
          readPersonGrantSubject(db, s.tenantId, s.personId),
        );
        const askable = subject?.accounts.filter((a) => a.ask.ok) ?? [];
        if (askable.length === 0) {
          const why = await whyNothingToGrant(s.tenantId, s.name, s.migrations);
          return void writeRefusal(res, 409, { error: 'nothing_to_grant', message: why });
        }
        everyConnected = askable.every((a) => a.granted);
        // THE ONE LINK asks by itself only for an account never connected
        // (0176 §8.4). A new one is a member's act, so it also names what the
        // person stopped themselves, and is asked for again on it.
        const stopped = asked === 'one' ? askable.filter((a) => a.stopped) : [];
        asksAfterAStop = stopped.length > 0;
        // A grant link made while every account is connected asks each again
        // (managed migration 0036). The one link does not: a connection that
        // stopped by itself is asked for by the link itself (§8.4), so a new
        // one made then is the person's page, and says so to the member.
        const again = asked === 'one' ? stopped : everyConnected ? askable : [];
        if (again.length > 0) asksAgain = again.flatMap((a) => a.migrations.map((m) => m.mappingId));
        copies = whatTheLinkCopies(askable);
      }

      // For the one link the member's one choice is how long it asks (D5):
      // its page lives ninety days whatever they chose.
      const days = parsed.data.expiryDays ?? (asked === 'one' ? ONE_LINK_ASKS_DAYS : MAPPING_LINK_LIFETIMES[purpose].fallback);
      const asksUntil = asked === 'one' ? expiryFromDays(days) : null;
      const voiceGiven = parsed.data.voice;
      const { outcome, voice } = await withTenantDb(s.tenantId, pool(), async (db) => {
        const issued = await issuePersonLinkWithinTheLimit(db, {
          tenantId: s.tenantId,
          personId: s.personId,
          purpose,
          createdBy: req.userId ?? 'unknown',
          expiresAt: expiryFromDays(asked === 'one' ? DEFAULT_MAPPING_VIEW_LINK_EXPIRY_DAYS : days),
          asksAgain,
          asksUntil,
        });
        // The voice goes with the link it was chosen for, in its transaction
        // (0176 T7): a link refused at the limit changes nothing.
        if (issued.kind === 'issued' && voiceGiven !== undefined) {
          await setPersonVoice(db, s.tenantId, s.personId, voiceGiven);
        }
        return { outcome: issued, voice: await readPersonVoice(db, s.tenantId, s.personId) };
      });
      if (outcome.kind === 'at_the_limit') {
        return void writeRefusal(
          res,
          409,
          { error: 'grant_links_at_limit', message: atTheLimit(outcome.live, outcome.allowed) },
          { live: outcome.live, limit: outcome.allowed.limit },
        );
      }
      const { issued } = outcome;
      res.status(201).json({
        id: issued.id,
        purpose: asked,
        // The one time this exists in a response. The path is the purpose's
        // own word, so neither page is reached through the other's address,
        // and a token pasted into the wrong one is refused by the middleware.
        // The one link has an address of its own, which is the person's page
        // before and after they connect.
        url: asked === 'one' ? onePageUrl(base ?? '', issued.token) : `${base}/${purpose}/${issued.token}`,
        expiresAt: issued.expiresAt.toISOString(),
        // The one link: until when it asks, which is what `expiryDays` chose.
        ...(issued.asksUntil ? { asksUntil: issued.asksUntil.toISOString() } : {}),
        expiryDays: days,
        // Said, so the owner's screen can tell them why a link was made for
        // somebody whose accounts all read as connected.
        asksAgain: asked !== 'one' && everyConnected,
        // The one link, made while every account is connected: it asks nothing
        // now, and is the person's page. Said, so the member's screen can say it.
        ...(asked === 'one' && everyConnected ? { asksNothing: true } : {}),
        // Said, so the member knows the new link asks again for an account
        // the person stopped themselves: theirs to send only if they agree.
        ...(asksAfterAStop ? { asksAfterAStop: true } : {}),
        // What the link asks for, as kinds and codes, for the message the
        // member sends with it (workplan 0176 T8): the screen words them.
        ...(copies === null ? {} : { copies }),
        // How the person's pages speak to them now (T7), which the message
        // sent with the link speaks in too.
        voice,
        // In the payload, not only on the screen, so ADR-0035's division of
        // labour survives a redesign.
        distribution:
          'Send this to the person yourself — Ownpace does not email it, and cannot show it ' +
          'to you again. If it goes astray, revoke it and issue another.',
      });
    } catch (error) {
      serverFault(res, 'person_link_issue_failed', "issuing this person's link", error);
    }
  },
);

router.get('/:personId/links', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scopedPerson(req, res);
    if (!s) return;
    const links = await withTenantDb(s.tenantId, pool(), (db) =>
      listPersonLinks(db, { tenantId: s.tenantId, personId: s.personId }),
    );
    res.json({
      links: links.map((l) => ({
        id: l.id,
        // A page with an ask date is the one link (workplan 0176 T4).
        purpose: l.asksUntil ? ('one' as const) : l.purpose,
        state: l.state,
        createdAt: l.createdAt.toISOString(),
        createdBy: l.createdBy,
        expiresAt: l.expiresAt.toISOString(),
        ...(l.asksUntil ? { asksUntil: l.asksUntil.toISOString() } : {}),
        usedAt: l.usedAt ? l.usedAt.toISOString() : null,
        revokedAt: l.revokedAt ? l.revokedAt.toISOString() : null,
      })),
    });
  } catch (error) {
    serverFault(res, 'person_link_list_failed', "listing this person's links", error);
  }
});

/**
 * What waits for their grant (start when granted, per person; the owner,
 * 2026-10-03). Any member reads it, as any member reads their links: it names
 * migrations and what happens to them, and since 0174 §4.6 the accounts each
 * waits for, as the owner named them on the Accounts page every member reads,
 * with the refused tries of a password on the live link. Never a secret, and
 * never the server's words for a refusal.
 */
router.get('/:personId/awaiting-grant', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const s = await scopedPerson(req, res);
    if (!s) return;
    const migrations = await withTenantDb(s.tenantId, pool(), (db) =>
      awaitingTheirGrant(db, s.tenantId, s.personId),
    );
    res.json({ migrations });
  } catch (error) {
    serverFault(res, 'person_awaiting_grant_failed', "reading what waits for this person's grant", error);
  }
});

/** How long a member's *Ask again* opens the asking for (workplan 0176 §8.4). */
const ASK_AGAIN_DAYS = 30;

/** When a member's press named a link that is not the one link. */
const NOT_THE_ONE_LINK =
  'Only a link made as "A link for" a person can ask again or be extended. A grant link or a progress link sent before cannot. Make this person a new link.';

/**
 * A MEMBER ASKS AGAIN, ON THE SAME LINK (workplan 0176 T4, §8.4; D4, the
 * owner's answer (a)). The person keeps the address they have. From this
 * press, for thirty days, their link asks for each account that is not
 * connected: one never connected, and one they stopped themselves, which a
 * page never asks for by itself. An account that is connected is not asked
 * while another waits: one whose connection stopped by itself is asked by
 * the link itself, with no press at all. When every account is connected,
 * the press asks for each again, as making a grant link then did.
 *
 * Held to what making a link that asks is held to: owner or admin, the texts
 * accepted (0139 T3), and the limit on live links where the link no longer
 * counted. Ownpace sends nothing: the member tells the person to open their
 * link.
 */
router.post(
  '/:personId/links/:linkId/ask-again',
  authenticate,
  requireRole(...MAY_ISSUE),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scopedPerson(req, res);
      if (!s) return;
      const { linkId } = req.params;
      if (typeof linkId !== 'string' || !ID.test(linkId)) {
        return void writeRefusal(res, 404, { error: 'link_not_found', message: NO_SUCH_LINK });
      }
      if (await refusedUntilAccepted(res, s.tenantId, req.userId, pool())) return;

      const now = new Date();
      const asksUntil = expiryFromDays(ASK_AGAIN_DAYS);
      const answer = await withTenantDb(s.tenantId, pool(), async (db) => {
        const subject = await readPersonGrantSubject(db, s.tenantId, s.personId);
        const askable = subject?.accounts.filter((a) => a.ask.ok) ?? [];
        // What the person stopped is named on the link, so it is asked for
        // again. What was never connected is asked by the date alone. And
        // when every account is connected, each is named: a connection can
        // stop working while its token is still held, before a pass has
        // seen it fail (managed migration 0036's rule, which making a grant
        // link applied; the press is where a member says it now).
        const everyConnected = askable.length > 0 && askable.every((a) => a.granted);
        const named = (everyConnected ? askable : askable.filter((a) => a.stopped)).flatMap((a) =>
          a.migrations.map((m) => m.mappingId),
        );
        const outcome = await askAgainWithinTheLimit(db, {
          tenantId: s.tenantId,
          personId: s.personId,
          linkId,
          asksUntil,
          asksAgain: named,
          now,
        });
        if (outcome.kind !== 'changed') return outcome;
        // For how many accounts the link can be pressed now, by the one rule.
        const asks = askable.filter((a) => aLinkAsksFor({ asksUntil: outcome.asksUntil, asksAgain: named }, a, now)).length;
        return { ...outcome, asks, everyConnected };
      });
      if (answer.kind === 'no_such_link') {
        return void writeRefusal(res, 404, { error: 'link_not_found', message: NO_SUCH_LINK });
      }
      if (answer.kind === 'not_the_one_link') {
        return void writeRefusal(res, 409, { error: 'not_the_one_link', message: NOT_THE_ONE_LINK });
      }
      if (answer.kind === 'at_the_limit') {
        return void writeRefusal(
          res,
          409,
          { error: 'grant_links_at_limit', message: atTheLimit(answer.live, answer.allowed) },
          { live: answer.live, limit: answer.allowed.limit },
        );
      }
      res.json({
        id: linkId,
        asksUntil: answer.asksUntil.toISOString(),
        expiresAt: answer.expiresAt.toISOString(),
        asks: answer.asks,
        // Said, so the member's screen can say why connected accounts are asked.
        ...(answer.everyConnected ? { asksEachAgain: true } : {}),
      });
    } catch (error) {
      serverFault(res, 'person_link_ask_again_failed', "asking again through this person's link", error);
    }
  },
);

/**
 * A MEMBER EXTENDS THE PAGE (workplan 0176 §8.2): *"A member can extend its
 * date. A link never extends itself."* Ninety days from this press, the
 * page's own lifetime, and never sooner than it already ended. It asks
 * nobody for anything, so the texts and the limit are not asked.
 */
router.post(
  '/:personId/links/:linkId/extend',
  authenticate,
  requireRole(...MAY_ISSUE),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scopedPerson(req, res);
      if (!s) return;
      const { linkId } = req.params;
      if (typeof linkId !== 'string' || !ID.test(linkId)) {
        return void writeRefusal(res, 404, { error: 'link_not_found', message: NO_SUCH_LINK });
      }
      const answer = await withTenantDb(s.tenantId, pool(), (db) =>
        extendPersonLinkPage(db, {
          tenantId: s.tenantId,
          personId: s.personId,
          linkId,
          expiresAt: expiryFromDays(DEFAULT_MAPPING_VIEW_LINK_EXPIRY_DAYS),
        }),
      );
      if (answer.kind === 'no_such_link') {
        return void writeRefusal(res, 404, { error: 'link_not_found', message: NO_SUCH_LINK });
      }
      if (answer.kind === 'not_the_one_link') {
        return void writeRefusal(res, 409, { error: 'not_the_one_link', message: NOT_THE_ONE_LINK });
      }
      res.json({ id: linkId, asksUntil: answer.asksUntil.toISOString(), expiresAt: answer.expiresAt.toISOString() });
    } catch (error) {
      serverFault(res, 'person_link_extend_failed', "extending this person's page", error);
    }
  },
);

router.delete(
  '/:personId/links/:linkId',
  authenticate,
  requireRole(...MAY_ISSUE),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const s = await scopedPerson(req, res);
      if (!s) return;
      const { linkId } = req.params;
      if (typeof linkId !== 'string' || !ID.test(linkId)) {
        return void writeRefusal(res, 404, { error: 'link_not_found', message: NO_SUCH_LINK });
      }
      const revoked = await withTenantDb(s.tenantId, pool(), (db) =>
        revokePersonLink(db, { tenantId: s.tenantId, personId: s.personId, linkId }),
      );
      if (revoked) return void res.json({ revoked: true });
      const existing = await withTenantDb(s.tenantId, pool(), (db) =>
        listPersonLinks(db, { tenantId: s.tenantId, personId: s.personId }),
      );
      if (existing.some((l) => l.id === linkId)) return void res.json({ revoked: false });
      writeRefusal(res, 404, { error: 'link_not_found', message: NO_SUCH_LINK });
    } catch (error) {
      serverFault(res, 'person_link_revoke_failed', "revoking this person's link", error);
    }
  },
);

export default router;
