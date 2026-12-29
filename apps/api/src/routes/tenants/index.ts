// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Tenant Management Routes
 * 
 * CRUD operations for tenants and their members.
 * All endpoints require authentication and enforce tenant isolation.
 */

import { Router } from 'express';
import { NOT_FOUND, idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, requireTenantMatch, getDbPool, withTenantDb } from '../../middleware/auth.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import membersRoutes from './members.ts';
import { serverFault } from '../../server-fault.ts';
import { refuseInvalid } from '../../refuse-invalid.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { closeAccount, copiesKeptFromEnv, organisationClosure, reopenAccount } from '../../close-account.ts';
import { mailTheOperatorOfAClose, mailTheOrganisationOfItsClose } from './closure-mail.ts';
import { holdAnswer } from '../../organisation-hold.ts';
import {
  isCloseWindow,
  CLOSE_WINDOWS_DAYS,
  OrganisationClosedAlready,
  OrganisationNotReopenable,
  readOrganisationHold,
} from '@openmig/managed';
import { erasureScopeText, messagePair, organisationNameFrom } from '@openmig/shared';
import { eq } from 'drizzle-orm';
import { cancelRun } from '../../job-runner.ts';
import * as schema from '@openmig/ledger/schema-pg';
import {
  readTenantNotificationPrefs,
  withTenantNotificationPrefs,
  contactPhoneFrom,
  readTenantContactPhone,
  withTenantContactPhone,
} from '@openmig/shared';

// An organisation id that is no UUID is refused under the code an organisation
// that is not there is (`organisation_not_found`), in the check's own sentence
// (workplan 0182 T3); the members' doors under it too.
const router = idsThatAreNoUuid(Router(), {
  answers: {
    tenantId: (res: Response) => writeRefusal(res, 404, { error: 'organisation_not_found', message: NOT_FOUND }),
  },
});

/**
 * The refusals the doors here say alike, in the one shape (workplan 0182 T3):
 * no organisation on the request, as `authenticate` resolved none; and the
 * caller's organisation not there to read or write.
 */
const NOT_SIGNED_IN = { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' } as const;
const TENANT_NOT_FOUND = { error: 'organisation_not_found', message: 'Tenant not found' } as const;

// Global pool - created once and reused
// In production, this should be a singleton or dependency-injected
let _dbPool: ReturnType<typeof getDbPool> | null = null;
function getSharedPool() {
  if (!_dbPool) {
    _dbPool = getDbPool();
  }
  return _dbPool;
}

// Mount members routes
// The members' doors read the organisation of the path too (`mergeParams`
// in members.ts), and refuse one that is not the caller's, as every door
// here does (`requireTenantMatch`).
router.use('/:tenantId/members', membersRoutes);
/**
 * What the generic update may change: the name, and nothing else.
 *
 * It also took `settings.maxMappings` and `settings.maxUsers`, and nothing
 * anywhere read either, so an owner could store a limit that limited nothing
 * (workplan 0143 T2a). The cap on migrations is the deployment's now
 * (`MAX_MIGRATIONS_PER_ORGANISATION`, `migration-cap.ts`), and a cap on members
 * belongs with 0131's open question 6 and 0137. Values already stored stay
 * inert, because nothing reads them. Every other key in `settings` has its own
 * door (`/contact`, `/notifications`), and zod dropped the rest anyway.
 *
 * The SHAPE of the name is `organisationNameFrom`'s to judge, not zod's
 * (2026-12-25): the invitation mail carries the name to any address an owner
 * or admin names, so it may hold no web address, no e-mail address and no
 * second line, and the refusal is one sentence a person can act on. The cap
 * here only keeps an absurd body out of that check.
 */
const UpdateTenantSchema = z.object({
  name: z.string().min(1).max(255).optional(),
});

/** The closed set the digest task understands — nothing else is storable. */
const NotificationPrefsSchema = z.object({
  digest: z.enum(['daily', 'weekly', 'off']),
  locale: z.enum(['en', 'nl']),
});

/**
 * What `PUT …/contact` may carry: a phone number, or null (or empty) to show
 * none. The SHAPE of the number is `contactPhoneFrom`'s to judge, not zod's,
 * so the refusal is one sentence a person can act on rather than a schema
 * error. The length cap here only keeps an absurd body out of that check.
 */
const ContactSchema = z.object({
  phone: z.string().max(200).nullable(),
});

/**
 * GET /api/tenants
 * 
 * List all tenants for the authenticated user
 */
router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }
    
    const pool = getSharedPool();
    
    // Use withTenant to enforce RLS - tenant context is set automatically
    const tenants = await withTenantDb(tenantId, pool, async (db) => {
      return await db.select().from(schema.tenant);
    });

    res.json({
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        slug: (t.settings as Record<string, unknown>)?.slug || t.name.toLowerCase().replace(/\s+/g, '-'),
        createdAt: t.createdAt,
      })),
    });
  } catch (error) {
    serverFault(res, 'list_failed', 'listing your tenants', error);
  }
});

/**
 * POST /api/tenants
 *
 * Tenant creation is a cross-tenant BOOTSTRAP operation and cannot run through a
 * tenant-scoped request: RLS (`tenant_isolation_insert`, migration 0011) requires
 * the new row's id to equal `app.current_tenant`, which a freshly-created tenant
 * never satisfies. Rather than attempt a doomed insert and return an opaque 500,
 * be honest — tenants are provisioned via the onboarding/seed path, not here.
 *
 * 405, not 501 (workplan 0178, the running API's scan): a 501 says the server
 * cannot do this for any resource, which is a server error; what is true is
 * that this resource takes no POST, and a 405 names the methods it does take.
 */
router.post('/', authenticate, (_req: AuthenticatedRequest, res: Response) => {
  res.set('Allow', 'GET, HEAD');
  // A code that names what is refused: the status's own name is no code (0182 T3).
  writeRefusal(res, 405, {
    error: 'tenant_creation_unavailable',
    message:
      'Tenant creation is not available through the tenant-scoped API. Provision ' +
      'tenants via the onboarding/seed flow (a privileged, non-tenant-scoped path).',
  });
});

/**
 * GET /api/tenants/:tenantId
 * 
 * Get tenant details
 */
router.get('/:tenantId', authenticate, requireTenantMatch(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req.params;

    if (!tenantId || Array.isArray(tenantId)) {
      writeRefusal(res, 400, { error: 'tenant_id_required', message: 'Tenant ID is required' });
      return;
    }

    // Check that the authenticated user has a tenant context
    if (!req.tenantId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }

    const pool = getSharedPool();

    // Use withTenant to enforce RLS - this proves tenant isolation end-to-end
    const tenants = await withTenantDb(req.tenantId, pool, async (db) => {
      return await db.select().from(schema.tenant).where(eq(schema.tenant.id, tenantId));
    });

    const tenant = tenants[0];
    if (!tenant) {
      writeRefusal(res, 404, TENANT_NOT_FOUND);
      return;
    }
    
    res.json({
      id: tenant.id,
      name: tenant.name,
      slug: (tenant.settings as Record<string, unknown>)?.slug || tenant.name.toLowerCase().replace(/\s+/g, '-'),
      settings: tenant.settings,
      createdAt: tenant.createdAt,
    });
  } catch (error) {
    serverFault(res, 'read_failed', 'reading this tenant', error);
  }
});

/**
 * PUT /api/tenants/:tenantId
 *
 * Rename the organisation. Its settings each have their own door.
 */
router.put(
  '/:tenantId',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const body = UpdateTenantSchema.parse(req.body);
      
      if (!req.tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }

      // The name as it may be stored, or the sentence that says why not.
      const named = body.name === undefined ? undefined : organisationNameFrom(body.name);
      if (named !== undefined && !named.ok) {
        writeRefusal(res, 400, { error: named.code, ...messagePair(named.said) });
        return;
      }

      const tenantId = req.tenantId;
      const pool = getSharedPool();

      // Update tenant in database with RLS enforcement via withTenantDb
      const [updatedTenant] = await withTenantDb(tenantId, pool, async (db) => {
        const existing = await db
          .select()
          .from(schema.tenant)
          .where(eq(schema.tenant.id, tenantId));
        const updateData: Partial<typeof schema.tenant.$inferInsert> = {};
        if (named !== undefined) {
          updateData.name = named.name;
        }
        // Nothing to write is an answer, not an UPDATE with an empty SET.
        if (Object.keys(updateData).length === 0) return existing;

        return await db
          .update(schema.tenant)
          .set(updateData)
          .where(eq(schema.tenant.id, tenantId))
          .returning();
      });

      if (!updatedTenant) {
        writeRefusal(res, 404, TENANT_NOT_FOUND);
        return;
      }

      res.json({
        id: updatedTenant.id,
        name: updatedTenant.name,
        slug: (updatedTenant.settings as Record<string, unknown>)?.slug || updatedTenant.name.toLowerCase().replace(/\s+/g, '-'),
        settings: updatedTenant.settings,
        updatedAt: updatedTenant.createdAt, // Note: schema doesn't have updatedAt yet
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'update_failed', 'updating this tenant', error);
      }
    }
  }
);

/**
 * PUT /api/tenants/:tenantId/contact
 *
 * The organisation's phone number, shown on the grant page to the people it
 * asks (workplan 0108 T8a). The owner, 2026-09-23: *"If there is no phone
 * number, then add it, but leave optional: we show it at grant-migration-page,
 * but it's not required to have in the tenant profile."*
 *
 * A route of its own, like the notification preferences below, for their
 * reasons and one more: the generic settings PUT keeps only its two keys, so
 * this is the only door, and its check (`contactPhoneFrom`) is therefore the
 * only check. Only a phone number's characters get through, because the grant
 * page is the one screen a stranger could dress up. MERGED into `settings`,
 * never replacing it. Empty or null clears the number.
 *
 * Owner/admin only, like every other change on the Tenants screen.
 */
router.put(
  '/:tenantId/contact',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = ContactSchema.safeParse(req.body);
      if (!parsed.success) {
        writeRefusal(res, 400, { error: 'invalid_body', message: 'Send { phone }: a phone number, or null to show none.' });
        return;
      }
      const verdict = contactPhoneFrom(parsed.data.phone);
      if (!verdict.ok) {
        // The sentence once, as `message`, which every screen reads (0182 T3).
        writeRefusal(res, 400, { error: 'not_a_phone_number', message: verdict.reason });
        return;
      }

      if (!req.tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      const tenantId = req.tenantId;
      const pool = getSharedPool();

      const [updated] = await withTenantDb(tenantId, pool, async (db) => {
        const rows = await db
          .select()
          .from(schema.tenant)
          .where(eq(schema.tenant.id, tenantId));
        const current = rows[0];
        if (!current) return [];
        return await db
          .update(schema.tenant)
          .set({ settings: withTenantContactPhone(current.settings, verdict.phone) })
          .where(eq(schema.tenant.id, tenantId))
          .returning();
      });

      if (!updated) {
        writeRefusal(res, 404, TENANT_NOT_FOUND);
        return;
      }
      // What was STORED, read back through the reader the grant page uses.
      res.json({ contact: { phone: readTenantContactPhone(updated.settings) } });
    } catch (error) {
      serverFault(res, 'update_failed', 'saving the phone number', error);
    }
  },
);

/**
 * PUT /api/tenants/:tenantId/notifications
 *
 * How often this tenant wants the "what needs attention" summary, and in
 * which language (workplan 0030 T4). Read every morning by the
 * `managed-digest` task, which is the only thing that acts on it.
 *
 * A dedicated route rather than the generic settings PUT, for two reasons:
 * the values are a closed set and belong in a schema, and this one MERGES —
 * `withTenantNotificationPrefs` keeps every other key in `settings` intact,
 * so saving a cadence cannot quietly drop a neighbour.
 *
 * Owner/admin only, like every other change on the Tenants screen: choosing
 * who the organisation hears from is not a viewer's call.
 */
router.put(
  '/:tenantId/notifications',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const prefs = NotificationPrefsSchema.parse(req.body);

      if (!req.tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      const tenantId = req.tenantId;
      const pool = getSharedPool();

      const [updated] = await withTenantDb(tenantId, pool, async (db) => {
        const rows = await db
          .select()
          .from(schema.tenant)
          .where(eq(schema.tenant.id, tenantId));
        const current = rows[0];
        if (!current) return [];
        return await db
          .update(schema.tenant)
          .set({ settings: withTenantNotificationPrefs(current.settings, prefs) })
          .where(eq(schema.tenant.id, tenantId))
          .returning();
      });

      if (!updated) {
        writeRefusal(res, 404, TENANT_NOT_FOUND);
        return;
      }

      // Answer with what was STORED, read back through the same reader the
      // digest task uses — so the screen shows the value that will actually
      // be acted on, not the one that was posted.
      res.json({
        id: updated.id,
        notifications: readTenantNotificationPrefs(updated.settings),
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'notifications_failed', 'updating your notification preferences', error);
      }
    }
  },
);

/** "0, 7, 30 or 90": windows as a sentence lists them. */
function windowsInWords(windows: ReadonlyArray<number>): string {
  return windows.length > 1 ? `${windows.slice(0, -1).join(', ')} or ${windows[windows.length - 1]}` : windows.join('');
}

/**
 * DELETE /api/tenants/:tenantId — retired (workplan 0085 T1).
 *
 * This did a hard `DELETE FROM tenant`, which cascaded twenty-five tables —
 * `invoice` and `audit_log` among them — behind one call, with no
 * confirmation, no grace period, and nothing recording that it happened.
 *
 * Two things were wrong and only one was about safety. **A customer's billing
 * history is not ours to destroy on request**: Dutch tax law wants invoices
 * kept for years, so a literal "delete everything" swapped a GDPR obligation
 * for a tax one. And a purge with no window has nothing in which to catch a
 * mistaken click, or a bug in the purge itself.
 *
 * It refuses rather than being removed outright, so anything still calling it
 * gets an answer saying where to go (rule 9) instead of a 404 that reads as a
 * routing bug.
 */
/**
 * The 410 body, as a pure value so it can be tested without a database.
 *
 * Exported for the same reason `missingFieldsRefusal` is: the interesting part
 * of a refusal is what it tells somebody to do next, and that is worth pinning
 * without standing up Postgres to read one JSON object.
 *
 * The windows come from `CLOSE_WINDOWS_DAYS`, and only those above 0 are
 * promised a reopen (0006 §AD: an outside, read-only check of 2026-12-20,
 * RSK-01). The sentence once said of all four that the close "can be undone
 * until then"; at 0, `reopenTenant` finds no window still open and refuses,
 * as the close route's own refusal below says.
 */
export function deleteTenantRefusal(): {
  readonly error: 'use_close';
  readonly message: string;
  readonly neverTouched: string;
} {
  return {
    error: 'use_close',
    message:
      'Deleting a tenant outright is no longer available: it destroyed invoices that must be ' +
      'kept for tax purposes, and left no window in which to undo a mistake. Close the ' +
      `account instead — POST /api/tenants/:tenantId/close with windowDays of ${windowsInWords(CLOSE_WINDOWS_DAYS)}. ` +
      'Closing stops billing immediately, and from then on no new work starts with the access ' +
      'you gave: work already running finishes what it is doing, and then stops. ' +
      `With ${windowsInWords(CLOSE_WINDOWS_DAYS.filter((days) => days > 0))} the erasure runs when ` +
      'the window is up, and POST /api/tenants/:tenantId/reopen undoes the close until then; ' +
      '0 erases at the next purge and cannot be undone.',
    // The other half of the answer, and the half nobody thinks to ask for
    // (0085 T6). Somebody calling DELETE is trying to end the relationship, and
    // the refusal above tells them how — but not what it will do to the two
    // mailboxes they care about. Left unsaid, "erasure" is a word they have to
    // guess the scope of, and the frightening guess is the plausible one.
    neverTouched: erasureScopeText('en'),
  };
}

router.delete(
  '/:tenantId',
  authenticate,
  requireTenantMatch(),
  requireRole('owner'),
  (_req: AuthenticatedRequest, res: Response) => {
    const { neverTouched, ...said } = deleteTenantRefusal();
    writeRefusal(res, 410, said, { neverTouched });
  },
);

/**
 * GET /api/tenants/:tenantId/closure — whether the organisation is closed, and
 * what its close promised (workplan 0144 T8).
 *
 * Every member may read it, not only the owner: the line at the top of their
 * screens says that the organisation is closed and until when it can be
 * reopened, and the owner's screen shows the close's answer again after a
 * reload. The same days and the same sentences as the close's own answer,
 * read from what the close wrote (`organisationClosure`).
 */
router.get(
  '/:tenantId/closure',
  authenticate,
  requireTenantMatch(),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      res.json(
        await organisationClosure(getSharedPool(), req.tenantId, copiesKeptFromEnv(process.env)),
      );
    } catch (error) {
      serverFault(res, 'closure_read_failed', 'reading whether this organisation is closed', error);
    }
  },
);

/**
 * GET /api/tenants/:tenantId/hold — whether an operator holds this
 * organisation's migrations, and what they said about it (workplan 0143 T2d).
 *
 * Every member may read it, as the platform's hold is served to everybody
 * signed in: it is the reason nothing on their screens moves, and nothing else
 * on them says so. The sentence is the operator's own, as they typed it.
 */
router.get(
  '/:tenantId/hold',
  authenticate,
  requireTenantMatch(),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.tenantId;
      if (!tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      res.json(holdAnswer(await withTenantDb(tenantId, getSharedPool(), (db) => readOrganisationHold(db, tenantId))));
    } catch (error) {
      serverFault(res, 'hold_read_failed', 'reading whether this organisation is held', error);
    }
  },
);

/**
 * POST /api/tenants/:tenantId/close — end the service (workplan 0085 T2).
 *
 * Stops syncs and billing now; schedules the erasure for the window the
 * customer chose. Owner only, because it is the one action that ends the
 * relationship. From then on no pass starts and no door that would start work
 * or use the stored access goes through (0085 T2, `closed-organisation.ts`);
 * reading, and the reopen below, stay open.
 */
router.post(
  '/:tenantId/close',
  authenticate,
  requireTenantMatch(),
  requireRole('owner'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      const windowDays = (req.body as { windowDays?: unknown } | undefined)?.windowDays;
      if (!isCloseWindow(windowDays)) {
        writeRefusal(
          res,
          400,
          {
            error: 'bad_window',
            message:
              `windowDays must be one of ${CLOSE_WINDOWS_DAYS.join(', ')} — days before erasure. ` +
              '0 erases as soon as the purge next runs, and cannot be undone.',
          },
          { allowed: CLOSE_WINDOWS_DAYS },
        );
        return;
      }

      // One function, which `operator.sh close` calls too (0139 T7 (a)): the
      // same close, the same answer, and the passes in flight read in this
      // organisation's own context.
      const answer = await closeAccount(
        getSharedPool(),
        {
          tenantId: req.tenantId,
          windowDays,
          closedBy: req.userId ?? 'unknown',
          via: 'screen',
          closedAt: new Date(),
          copies: copiesKeptFromEnv(process.env),
        },
        { cancelRun },
      );
      res.json(answer);
      // After the answer, which waits for no mail server: the organisation is
      // closed whatever becomes of either, and neither throws. Side by side,
      // because a window of 0 may erase the rows both read within the minute.
      await Promise.all([
        mailTheOperatorOfAClose(getSharedPool(), req.tenantId, answer),
        mailTheOrganisationOfItsClose(getSharedPool(), req.tenantId, answer, req.userEmail),
      ]);
    } catch (error) {
      // Its window stands until a reopen undoes it, as the support page's
      // Close answers (0006 §X, RSK-01 F11): a second close wrote a second
      // erasure request beside the first.
      if (error instanceof OrganisationClosedAlready) {
        writeRefusal(res, 409, {
          error: 'not_open',
          message:
            'It is closed already: its window stands until a reopen undoes it. ' +
            'For another window, reopen it while its window is open, then close it again.',
          messageNl:
            'De organisatie is al gesloten, en de gekozen termijn blijft gelden. ' +
            'Wilt u een andere termijn? Heropen de organisatie dan zolang dat kan, en sluit haar opnieuw.',
        });
        return;
      }
      serverFault(res, 'close_failed', 'closing this account', error);
    }
  },
);

/**
 * POST /api/tenants/:tenantId/reopen — undo a close while the window is open.
 *
 * The reason the staged flow exists: a mistaken click, a resolved dispute, or
 * a bug in the purge spotted before it ran.
 *
 * Nothing is restored by hand: the close left every migration as it was, and
 * the tick, the pass and the doors read the organisation's status, which this
 * sets back to `active` (0085 T2). The next tick picks the migrations up. The
 * route goes through `authenticate`, which is why the close is never checked
 * there.
 *
 * One function, which the support page's Reopen calls too (0139 T7 (b)): the
 * same refusal once the window has run out, and the same audit row
 * (`tenant.reopened`), here naming the owner and `via: screen`.
 */
router.post(
  '/:tenantId/reopen',
  authenticate,
  requireTenantMatch(),
  requireRole('owner'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      // In the organisation's own context, as the close: the tenant UPDATE
      // needs `app.current_tenant`.
      await reopenAccount(getSharedPool(), {
        tenantId: req.tenantId,
        reopenedBy: req.userId ?? 'unknown',
        via: 'screen',
        reopenedAt: new Date(),
      });
      res.json({ status: 'active' });
    } catch (error) {
      // A closed window is a REFUSAL, not a fault: the caller asked for
      // something no longer possible and needs to be told which. In a sentence
      // of ours, never the error's own text, which names the organisation by
      // its id (workplan 0182 §3).
      if (error instanceof OrganisationNotReopenable) {
        writeRefusal(res, 409, {
          error: 'cannot_reopen',
          message: 'This organisation cannot be reopened: it is not closed, or the time to reopen it has passed.',
          messageNl:
            'Deze organisatie kan niet worden heropend: zij is niet gesloten, of de termijn om haar te heropenen is voorbij.',
        });
        return;
      }
      serverFault(res, 'reopen_failed', 'reopening this account', error);
    }
  },
);

export default router;
