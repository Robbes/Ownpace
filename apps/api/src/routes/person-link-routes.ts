// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE OWNER'S DOORS TO A PERSON'S LINK (ADR-0035, amended 2026-09-29; workplan
 * 0153 T5 (b), slice 2).
 *
 *  - `POST /api/people/:personId/links` mints one and says its URL once;
 *  - `GET /api/people/:personId/links` lists them, with their states, never a
 *    secret;
 *  - `DELETE /api/people/:personId/links/:linkId` is the kill switch;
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
  MAPPING_LINK_LIFETIMES,
  MAPPING_LINK_PURPOSES,
  expiryFromDays,
  type MappingLinkPurpose,
} from '@openmig/ledger';
import { listPersonLinks, readPerson, readPersonVoice, revokePersonLink, setPersonVoice } from '@openmig/managed';
import { DISCOVERY_DOMAINS, PERSON_NOT_FOUND, PERSON_VOICES, log, withoutTrailing, type DiscoveryDomain } from '@openmig/shared';
import { authenticate, getDbPool, requireRole, withTenantDb } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { serverFault } from '../server-fault.ts';
import { writeRefusal } from '../write-refusal.ts';
import { refusedUntilAccepted } from '../conditions-not-accepted.ts';
import { grantLinkAsk, viewLinkRefusal } from './migrations/grant-link-readiness.ts';
import { grantReadiness, readGrantRows } from './migrations/grant-subject.ts';
import { readPersonGrantSubject, type PersonGrantAccount } from './migrations/person-grant-subject.ts';
import { atTheLimit, issuePersonLinkWithinTheLimit } from './migrations/live-link-limit.ts';
import { awaitingTheirGrant } from './migrations/start-when-granted.ts';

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
const IssueSchema = z
  .object({
    purpose: z.enum(MAPPING_LINK_PURPOSES).optional(),
    expiryDays: z.number().int().optional(),
    // How the person's own pages speak to them, kept with the person (0176
    // T7, D8 (a)): left out, it stays as it was; null unsets it.
    voice: z.enum(PERSON_VOICES).nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.expiryDays === undefined) return;
    const allowed: readonly number[] = MAPPING_LINK_LIFETIMES[value.purpose ?? 'grant'].days;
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
        const offered = MAPPING_LINK_PURPOSES.map((p) => `${p}: ${MAPPING_LINK_LIFETIMES[p].days.join(', ')}`).join('; ');
        return void writeRefusal(res, 400, {
          error: 'invalid_body',
          message:
            `Send { purpose, expiryDays, voice }. The expiries offered, in days, are — ${offered}. ` +
            `A voice is one of ${PERSON_VOICES.join(', ')}, or null.`,
        });
      }
      const purpose: MappingLinkPurpose = parsed.data.purpose ?? 'grant';
      // A progress link grants nothing, and is not asked about (0139 T3).
      if (purpose === 'grant' && (await refusedUntilAccepted(res, s.tenantId, req.userId, pool()))) return;

      const base = webUrl();
      const noAddress = viewLinkRefusal({ hasWebUrl: base !== null });
      if (noAddress) {
        if (noAddress.operatorDetail) log.warn(`[api] no person link (${noAddress.code}): ${noAddress.operatorDetail}`);
        return void writeRefusal(res, 409, { error: noAddress.code, message: noAddress.reason });
      }

      // A grant link asks for each account of theirs that is not connected,
      // or, when every one is, for each again (the header says why).
      let asksAgain: string[] | null = null;
      let copies: { domains: DiscoveryDomain[]; to: string[] } | null = null;
      if (purpose === 'grant') {
        const subject = await withTenantDb(s.tenantId, pool(), (db) =>
          readPersonGrantSubject(db, s.tenantId, s.personId),
        );
        const askable = subject?.accounts.filter((a) => a.ask.ok) ?? [];
        if (askable.length === 0) {
          const why = await whyNothingToGrant(s.tenantId, s.name, s.migrations);
          return void writeRefusal(res, 409, { error: 'nothing_to_grant', message: why });
        }
        if (askable.every((a) => a.granted)) asksAgain = askable.flatMap((a) => a.migrations.map((m) => m.mappingId));
        copies = whatTheLinkCopies(askable);
      }

      const days = parsed.data.expiryDays ?? MAPPING_LINK_LIFETIMES[purpose].fallback;
      const voiceGiven = parsed.data.voice;
      const { outcome, voice } = await withTenantDb(s.tenantId, pool(), async (db) => {
        const issued = await issuePersonLinkWithinTheLimit(db, {
          tenantId: s.tenantId,
          personId: s.personId,
          purpose,
          createdBy: req.userId ?? 'unknown',
          expiresAt: expiryFromDays(days),
          asksAgain,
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
        purpose,
        // The one time this exists in a response. The path is the purpose's
        // own word, so neither page is reached through the other's address,
        // and a token pasted into the wrong one is refused by the middleware.
        url: `${base}/${purpose}/${issued.token}`,
        expiresAt: issued.expiresAt.toISOString(),
        expiryDays: days,
        // Said, so the owner's screen can tell them why a link was made for
        // somebody whose accounts all read as connected.
        asksAgain: asksAgain !== null,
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
        purpose: l.purpose,
        state: l.state,
        createdAt: l.createdAt.toISOString(),
        createdBy: l.createdBy,
        expiresAt: l.expiresAt.toISOString(),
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
