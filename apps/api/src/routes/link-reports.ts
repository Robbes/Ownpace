// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * "Report this link" (workplan 0108 T8 (d)): a link holder's report, delivered
 * as a ticket on the owner's own Zammad, like every other report (0130), or,
 * on a service with no Zammad, as one mail to its support mailbox (the owner,
 * for the alpha, 2026-09-28; `services/report-channel.ts`).
 *
 * One router per kind of link, mounted beside that link's own routes:
 * `/api/grant/:link/report` for the grant page, `/api/view/:link/report` for
 * the progress page. Each authenticates its own kind of link, so neither page
 * can report through the other's address, and a link that no longer opens its
 * page cannot report either: nothing more can happen through it, and a person
 * who granted keeps the progress link to report from.
 *
 * A person's link reports through the same doors (ADR-0035, amended
 * 2026-09-29; 0153 T5 (b)). Its ticket names the person and every migration of
 * theirs, each as a migration's report names it.
 *
 * ## Nobody is signed in, so the limits are the link's and the service's
 *
 * The signed-in form limits each person. Here there is no person to count,
 * and the address a reporter types is theirs to make up. So:
 *
 * - **three reports a day per link.** A person reporting a link does it once,
 *   perhaps adds something later;
 * - **thirty an hour across the service**, for grant and progress links
 *   together, so that minting links to report from cannot fill the owner's
 *   helpdesk faster than somebody reads it. Both routers share the one count;
 * - **and, by mail, fifty a day** for every report mail together, this door's
 *   and the signed-in form's (`REPORT_MAIL_PER_DAY`), since the relay's login
 *   also sends the identity provider's sign-in codes (0133).
 *
 * Only a report that parses counts against either. A refusal costs nothing
 * and makes no ticket.
 *
 * ## What is never sent, logged or answered
 *
 * The link itself: the ticket carries its id, which is the half of the link
 * that grants nothing. The access log writes the path as `:link`
 * (`access-log.ts`), and nothing here writes it anywhere else.
 */

import { Router } from 'express';
import { idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import type { RequestHandler, Response } from 'express';
import type { Pool } from 'pg';
import { and, eq } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import type { LedgerDriver, PgDatabase } from '@openmig/ledger';
import { log, newAppEvent, newReference, recordAppEvent, viewGrantFor, loggableWords } from '@openmig/shared';
import { personMigration } from '@openmig/managed/schema-managed';
import { authenticateGrantLink, getDbPool, withTenantDb } from '../middleware/auth.ts';
import type { PersonLinkRequest } from '../types/api.ts';
import { serverFault } from '../server-fault.ts';
import { writeRefusal } from '../write-refusal.ts';
import { createKnockLimiter, type KnockLimiter } from '../knock-limit.ts';
import { isRefusal } from '../problem-report.ts';
import {
  linkReportMailFor,
  linkReportTicketFor,
  parseLinkReport,
  type LinkReportFacts,
  type MigrationLinkFacts,
  type PersonLinkFacts,
  type ReportedLink,
  type ReportedMigration,
} from '../link-report.ts';
import { createZammadTicket, ZammadRefused, zammadOwnUserId } from '../services/zammad.ts';
import {
  reportChannel,
  sendReportMail,
  takeReportMail,
  type ReportMailTransport,
} from '../services/report-channel.ts';
import { namedAccount, readAskedBy, readGrantRows, whereFromAndTo } from './migrations/grant-subject.ts';
import { readPersonLinkAskedBy } from './migrations/person-grant-subject.ts';

/** Three reports a day, per link. */
export const LINK_REPORT_PER_LINK = { windowMs: 24 * 60 * 60 * 1000, max: 3 } as const;
/** Thirty an hour, for every link on the service together. */
export const LINK_REPORT_OVERALL = { windowMs: 60 * 60 * 1000, max: 30 } as const;

/** The one key the service-wide count is kept under. */
const EVERY_LINK = 'every-link';

// Module-level, so the grant and progress routers count together.
const PER_LINK = createKnockLimiter(LINK_REPORT_PER_LINK);
const OVERALL = createKnockLimiter(LINK_REPORT_OVERALL);

export interface LinkReportDeps {
  readonly env?: NodeJS.ProcessEnv;
  readonly fetchImpl?: typeof fetch;
  /** How a report mail reaches the relay; `smtpTransport` unless a test fakes it. */
  readonly mailTransport?: ReportMailTransport;
  readonly perLink?: KnockLimiter;
  readonly overall?: KnockLimiter;
  /** The day's report mails, shared with the signed-in form unless a test gives its own. */
  readonly mailCap?: KnockLimiter;
  /** The database, resolved on the first request, as `grant.ts` resolves it. */
  readonly source?: () => Pool | LedgerDriver;
}

/** One migration as a report names it, inside the caller's tenant transaction. */
async function readReportedMigration(
  db: PgDatabase,
  tenantId: string,
  mapping: {
    readonly id: string;
    readonly state: string;
    readonly sourceSecretRef: string | null;
    readonly grantWithdrawnAt: Date | null;
  },
): Promise<ReportedMigration> {
  // Best effort: a migration whose source or destination is gone is still
  // worth reporting, and says so in the ticket.
  const grantRows = await readGrantRows(db, tenantId, mapping.id);
  return {
    mappingId: mapping.id,
    state: mapping.state,
    from: grantRows ? namedAccount(grantRows) : null,
    to: grantRows ? (whereFromAndTo(grantRows)?.to ?? null) : null,
    access: viewGrantFor(mapping).state,
  };
}

/** What the rows say about the link and its migration. */
async function readFacts(
  source: Pool | LedgerDriver,
  link: ReportedLink,
  ids: { linkId: string; tenantId: string; mappingId: string },
): Promise<MigrationLinkFacts | null> {
  const { linkId, tenantId, mappingId } = ids;
  return withTenantDb(tenantId, source, async (db) => {
    const rows = await db
      .select({
        organisation: schema.tenant.name,
        state: schema.mailboxMapping.status,
        sourceSecretRef: schema.mailboxMapping.sourceSecretRef,
        grantWithdrawnAt: schema.mailboxMapping.grantWithdrawnAt,
      })
      .from(schema.mailboxMapping)
      .innerJoin(schema.tenant, eq(schema.tenant.id, schema.mailboxMapping.tenantId))
      .where(and(eq(schema.mailboxMapping.id, mappingId), eq(schema.mailboxMapping.tenantId, tenantId)));
    const mapping = rows[0];
    if (!mapping) return null;
    return {
      link,
      linkId,
      tenantId,
      organisation: mapping.organisation,
      issuedBy: await readAskedBy(db, tenantId, linkId),
      ...(await readReportedMigration(db, tenantId, { id: mappingId, ...mapping })),
    };
  });
}

/**
 * What the rows say about a PERSON'S link (ADR-0035, amended 2026-09-29; 0153
 * T5 (b)): who issued it, and every migration of theirs, each named as a
 * migration's report names it. Null when the organisation is gone.
 */
async function readPersonFacts(
  source: Pool | LedgerDriver,
  link: ReportedLink,
  ids: { linkId: string; tenantId: string; personId: string },
): Promise<PersonLinkFacts | null> {
  const { linkId, tenantId, personId } = ids;
  return withTenantDb(tenantId, source, async (db) => {
    const org = await db.select({ name: schema.tenant.name }).from(schema.tenant).where(eq(schema.tenant.id, tenantId));
    const organisation = org[0]?.name;
    if (organisation === undefined) return null;
    const theirs = await db
      .select({
        id: schema.mailboxMapping.id,
        state: schema.mailboxMapping.status,
        sourceSecretRef: schema.mailboxMapping.sourceSecretRef,
        grantWithdrawnAt: schema.mailboxMapping.grantWithdrawnAt,
      })
      .from(personMigration)
      .innerJoin(schema.mailboxMapping, eq(schema.mailboxMapping.id, personMigration.mappingId))
      .where(and(eq(personMigration.personId, personId), eq(personMigration.tenantId, tenantId)))
      .orderBy(personMigration.addedAt, personMigration.mappingId);
    const migrations: ReportedMigration[] = [];
    for (const mapping of theirs) migrations.push(await readReportedMigration(db, tenantId, mapping));
    return {
      link,
      linkId,
      tenantId,
      organisation,
      issuedBy: await readPersonLinkAskedBy(db, tenantId, linkId),
      personId,
      migrations,
    };
  });
}

export function linkReportRoutes(link: ReportedLink, deps: LinkReportDeps = {}): Router {
  const router = idsThatAreNoUuid(Router());
  const perLink = deps.perLink ?? PER_LINK;
  const overall = deps.overall ?? OVERALL;

  let pool: Pool | LedgerDriver | null = null;
  const source = (): Pool | LedgerDriver => (pool ??= (deps.source ?? getDbPool)());
  // A migration's link or a person's (0153 T5 (b)), each at its own kind's door.
  const linkAuth: RequestHandler = (req, res, next) =>
    authenticateGrantLink(link, source())(req, res, next);

  /** Whether to offer the report at all: a report that can reach nobody is not offered. */
  router.get('/:link/report', linkAuth, (_req, res: Response) => {
    res.json({ available: reportChannel(deps.env) !== undefined });
  });

  router.post('/:link/report', linkAuth, async (req: PersonLinkRequest, res: Response) => {
    const channel = reportChannel(deps.env);
    if (!channel) {
      // Not set up is an answer about this service, not a fault: a 404, as for
      // a door it does not have, never a 5xx (workplan 0178).
      writeRefusal(res, 404, {
        error: 'reporting_unavailable',
        message: 'Reporting a link is not set up on this service.',
      });
      return;
    }
    const parsed = parseLinkReport(req.body);
    if (isRefusal(parsed)) {
      writeRefusal(res, parsed.status, { error: 'invalid_report', message: parsed.reason }, { field: parsed.field });
      return;
    }
    const person = req.personLink;
    const { linkId, tenantId } = person ?? req.mappingLink!;
    if (!perLink.take(linkId)) {
      res.set('Retry-After', String(perLink.retryAfterSeconds(linkId)));
      writeRefusal(res, 429, {
        error: 'too_many_reports',
        message: 'This link was reported several times today. Please wait before sending another.',
      });
      return;
    }
    if (!overall.take(EVERY_LINK)) {
      res.set('Retry-After', String(overall.retryAfterSeconds(EVERY_LINK)));
      writeRefusal(res, 429, {
        error: 'too_many_reports',
        message: 'Many reports reached us in the last hour. Please try again a little later.',
      });
      return;
    }

    let facts: LinkReportFacts | null;
    try {
      facts = person
        ? await readPersonFacts(source(), link, { linkId, tenantId, personId: person.personId })
        : await readFacts(source(), link, { linkId, tenantId, mappingId: req.mappingLink!.mappingId });
    } catch (error) {
      res.locals.tenantId = tenantId;
      serverFault(res, 'link_report_failed', 'reading the migration this link belongs to', error);
      return;
    }
    if (!facts) {
      // A link goes with its migration (ON DELETE CASCADE), and this one
      // verified a moment ago: the migration was deleted in between.
      writeRefusal(res, 410, {
        error: 'migration_gone',
        message: 'The migration this link belonged to no longer exists, so it can no longer read anything.',
      });
      return;
    }

    if (channel.kind === 'mail') {
      const today = takeReportMail(deps.mailCap);
      if (!today.ok) {
        res.set('Retry-After', String(today.retryAfter));
        writeRefusal(res, 429, {
          error: 'too_many_reports',
          message: 'Many reports reached us today. Please try again tomorrow.',
        });
        return;
      }
    }

    try {
      if (channel.kind === 'mail') {
        // No ticket number to give, so the report's own reference, which its
        // mail carries too: what the person quotes is what the mailbox finds.
        const reference = newReference();
        await sendReportMail(channel.mail, linkReportMailFor(parsed, facts, reference), deps.mailTransport);
        log.info(`[api] a link report was sent to the support mailbox [report ${reference}]`);
        res.status(201).json({ reference });
        return;
      }
      const config = channel.zammad;
      // A report without a reply address is filed under the helpdesk's own
      // user (the owner, 2026-09-24): asked only then, since an addressed
      // report's customer is the reporter.
      const ownUserId =
        parsed.replyTo === undefined ? await zammadOwnUserId(config, deps.fetchImpl) : undefined;
      const ticket = await createZammadTicket(
        config,
        linkReportTicketFor(parsed, facts, config.group, ownUserId),
        deps.fetchImpl,
      );
      res.status(201).json({ ticket });
    } catch (err) {
      // On the operator's log page (0129 T1), and on this line with its
      // reference, as the signed-in form records one. The person keeps what
      // they wrote: the form still holds it.
      const failed = newAppEvent({ level: 'error', event: 'report.not-delivered', tenantId });
      log.error(
        `[api] a link report could not be delivered [ref ${failed.reference}]:`,
        err instanceof ZammadRefused ? loggableWords(err) : err,
      );
      void recordAppEvent(failed);
      writeRefusal(res, 502, {
        error: 'report_not_delivered',
        message:
          'Your report could not be delivered just now. What you wrote is still in the form: ' +
          `try again in a moment. Reference ${failed.reference}.`,
      });
    }
  });

  return router;
}
