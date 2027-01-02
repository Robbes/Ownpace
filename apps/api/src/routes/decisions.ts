// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The drift decision queue's routes (SAD §11.1/§11.2, workplan 0028 T1).
 *
 * The mapping-level lifecycle queue above the item-level ones: list what the
 * detectors raised, answer or dismiss. Reading is any member's; ANSWERING is
 * owner/admin — a decision changes what the migration does next, the same
 * altitude as the member and flag surfaces. The store's contracts do the
 * heavy lifting: raising is detector-side (no POST here creates decisions),
 * and an already-answered decision comes back 409, never overwritten.
 */

import { Router } from 'express';
import { NOT_FOUND, idsThatAreNoUuid } from '../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, getDbPool, withTenantDb } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../types/api.ts';
import { PgDecisionStore, PgPolicyPresetStore, PgGroupDefStore } from '@openmig/ledger';
import {
  DECISION_EFFECTS,
  UNKNOWN_DECISION_CATEGORY,
  asTenantId,
  asMappingId,
  decisionEffectFields,
  decisionResolvedEffect,
  isDecisionCategory,
  log,
  type DecisionStatus,
} from '@openmig/shared';
import { sharedAddressAnswer } from '@openmig/core';
import { serverFault } from '../server-fault.ts';
import { refuseInvalid } from '../refuse-invalid.ts';
import { writeRefusal } from '../write-refusal.ts';

// A decision id that is no UUID names no decision: `decision_not_found`, in the
// check's own sentence (workplan 0182 T3). A well-formed one the queue does
// not hold open is the 409 below, `not_pending`, since it may have been
// answered already.
const router = idsThatAreNoUuid(Router(), {
  answers: { decisionId: (res: Response) => writeRefusal(res, 404, { error: 'decision_not_found', message: NOT_FOUND }) },
});

/**
 * The queue's refusals, in the one shape (workplan 0182 T3): no organisation
 * on the request; a path that names no decision; and a decision that is not
 * open to answer, unknown or answered already, which the caller tells apart by
 * reading the queue again.
 */
const NOT_SIGNED_IN = { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' } as const;
const DECISION_ID_REQUIRED = { error: 'decision_id_required', message: 'Decision ID required' } as const;
const NOT_PENDING = {
  error: 'not_pending',
  message: 'This decision does not exist or has already been answered.',
} as const;

/** The two things a preset can say. Anything else is a 400, not a stored word. */
const PresetSchema = z.object({ action: z.enum(['auto', 'ask']) });

let _dbPool: ReturnType<typeof getDbPool> | null = null;
function getSharedPool() {
  if (!_dbPool) {
    _dbPool = getDbPool();
  }
  return _dbPool;
}

const ListQuerySchema = z.object({
  status: z.enum(['pending', 'resolved', 'auto_resolved', 'dismissed']).optional(),
  mappingId: z.string().uuid().optional(),
});

const ResolveSchema = z.object({
  // The answer is category-shaped and the server does not second-guess it
  // here — the detector that raised the decision documents what it accepts.
  resolution: z.record(z.string(), z.unknown()),
});

/**
 * GET /api/decisions — the queue, newest first.
 * Optional ?status= and ?mappingId= filters (the screen's reads).
 */
router.get('/', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }
    const query = ListQuerySchema.parse(req.query);

    const decisions = await withTenantDb(tenantId, getSharedPool(), async (db) => {
      const store = new PgDecisionStore(db);
      return store.list(asTenantId(tenantId), {
        ...(query.status ? { status: query.status as DecisionStatus } : {}),
        ...(query.mappingId ? { mappingId: asMappingId(query.mappingId) } : {}),
      });
    });

    res.json({ decisions });
  } catch (error) {
    if (error instanceof z.ZodError) {
      refuseInvalid(res, 'invalid_query', error.issues);
      return;
    }
    serverFault(res, 'list_failed', 'listing the decisions', error);
  }
});

/**
 * POST /api/decisions/:decisionId/resolve — record the owner's answer.
 * 409 when the decision is unknown or already answered: an answer must never
 * silently overwrite an earlier one, and the caller must learn which case
 * they are in by re-reading the queue.
 */
router.post(
  '/:decisionId/resolve',
  authenticate,
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.tenantId;
      const { decisionId } = req.params;
      if (!tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      if (!decisionId || Array.isArray(decisionId)) {
        writeRefusal(res, 400, DECISION_ID_REQUIRED);
        return;
      }
      const body = ResolveSchema.parse(req.body);

      // Whether the answer changed something the migration reads: only a
      // pattern written back to a discovered group does.
      let changedSomething = false;
      const resolved = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const store = new PgDecisionStore(db);
        const row = await store.resolve(
          asTenantId(tenantId),
          decisionId,
          body.resolution,
          req.userId ?? 'unknown',
        );

        // The one category whose answer CHANGES something (workplan 0028 T3).
        // Applied inside the same tenant-scoped connection as the resolve, and
        // only after it succeeded: the conditional UPDATE is what guarantees
        // exactly one answer wins, so writing the pattern first would let a
        // second, losing answer rewrite `group_def` anyway.
        if (row?.category === 'shared_address_pattern' && row.subjectKey) {
          const pattern = sharedAddressAnswer(body.resolution);
          if (pattern) {
            const rows = await new PgGroupDefStore(db).setPattern(
              asTenantId(tenantId),
              row.subjectKey,
              pattern,
            );
            changedSomething = rows > 0;
            // Said, not swallowed: the decision IS answered either way, and an
            // answer that landed on no row means discovery has stopped seeing
            // the address — worth knowing, not worth a 500 (rule 9).
            if (rows === 0) {
              log.warn(
                `[decisions] answered ${row.subjectKey} as ${pattern} but no group_def row matched`,
              );
            }
          }
        }
        return row;
      });

      if (!resolved) {
        writeRefusal(res, 409, NOT_PENDING);
        return;
      }
      // What the answer did: the migration acts on a shared address's
      // pattern once it is written; every other answer is only recorded, and
      // says so, in English as `effect` and in Dutch as `effectNl`.
      res.json({ ...resolved, ...decisionEffectFields(decisionResolvedEffect(changedSomething)) });
    } catch (error) {
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
        return;
      }
      serverFault(res, 'resolve_failed', 'resolving this decision', error);
    }
  },
);

/**
 * POST /api/decisions/:decisionId/dismiss — close without acting.
 * Same 409 contract as resolve.
 */
router.post(
  '/:decisionId/dismiss',
  authenticate,
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.tenantId;
      const { decisionId } = req.params;
      if (!tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      if (!decisionId || Array.isArray(decisionId)) {
        writeRefusal(res, 400, DECISION_ID_REQUIRED);
        return;
      }

      const dismissed = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const store = new PgDecisionStore(db);
        return store.dismiss(asTenantId(tenantId), decisionId, req.userId ?? 'unknown');
      });

      if (!dismissed) {
        writeRefusal(res, 409, NOT_PENDING);
        return;
      }
      res.json({ ...dismissed, ...decisionEffectFields(DECISION_EFFECTS.dismissed) });
    } catch (error) {
      serverFault(res, 'dismiss_failed', 'dismissing this decision', error);
    }
  },
);

/**
 * GET /api/decisions/presets — the tenant's standing answers (0028 T5).
 *
 * Any member may READ them: knowing which categories answer themselves is
 * part of understanding what the queue is showing, and a queue whose silence
 * is unexplained is the thing this whole feature exists to avoid. Only
 * owner/admin may change them, below.
 */
router.get('/presets', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) {
      writeRefusal(res, 401, NOT_SIGNED_IN);
      return;
    }
    const presets = await withTenantDb(tenantId, getSharedPool(), async (db) =>
      new PgPolicyPresetStore(db).list(asTenantId(tenantId)),
    );
    // Categories absent from this list are `ask` — said here rather than
    // left for the client to infer, because inferring it the other way round
    // would show a tenant as auto-answering things it actually asks about.
    res.json({ presets, defaultAction: 'ask' });
  } catch (error) {
    serverFault(res, 'presets_failed', 'listing the policy presets', error);
  }
});

/**
 * PUT /api/decisions/presets/:category — set a standing answer.
 *
 * Owner/admin only, like answering a decision: choosing that a whole
 * CATEGORY answers itself is a larger version of the same act.
 */
router.put(
  '/presets/:category',
  authenticate,
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.tenantId;
      const { category } = req.params;
      if (!tenantId) {
        writeRefusal(res, 401, NOT_SIGNED_IN);
        return;
      }
      if (!category || Array.isArray(category)) {
        writeRefusal(res, 400, { error: 'category_required', message: 'Category required' });
        return;
      }
      if (!isDecisionCategory(category)) {
        writeRefusal(res, 400, UNKNOWN_DECISION_CATEGORY);
        return;
      }
      const { action } = PresetSchema.parse(req.body);

      await withTenantDb(tenantId, getSharedPool(), async (db) =>
        new PgPolicyPresetStore(db).set(asTenantId(tenantId), category, action),
      );
      res.json({ category, action });
    } catch (error) {
      if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
        return;
      }
      serverFault(res, 'preset_failed', 'setting this policy preset', error);
    }
  },
);

export default router;
