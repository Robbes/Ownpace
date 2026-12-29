// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Tenant Members Routes
 * 
 * Manage users within a tenant (invite, remove, update roles).
 * All endpoints require authentication and enforce tenant isolation.
 * 
 * SECURITY: All tenant-data queries use withTenantDb for RLS enforcement.
 * tenant_id is ALWAYS from req.tenantId (authenticated context), never from client input.
 */

import { Router } from 'express';
import { NOT_FOUND, idsThatAreNoUuid } from '../../an-id-that-is-no-uuid.ts';
import type { Response } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { authenticate, requireRole, requireTenantMatch, getDbPool, withTenantDb } from '../../middleware/auth.ts';
import type { AuthenticatedRequest } from '../../types/api.ts';
import { eq, and, or, sql } from 'drizzle-orm';
import * as schema from '@openmig/managed/schema-managed';
import { PgLedger } from '@openmig/ledger';
import { endLinksMadeBy, forgetWhoInvited } from '@openmig/managed';
import type { PgDatabase } from '@openmig/ledger';
import { senderNameFrom, senderOnAPage, senderPhoneFrom, whoInvitedFrom, type TenantId, type WhoInvited } from '@openmig/shared';
import {
  countActiveOwners,
  demotesLastOwner,
  removesLastOwner,
  changesOwnerWithoutPermission,
  grantsOwnerWithoutPermission,
  isActiveOwnerAmong,
  isSelfRemoval,
} from './member-guards.ts';
import { serverFault } from '../../server-fault.ts';
import { refuseInvalid } from '../../refuse-invalid.ts';
import { writeRefusal } from '../../write-refusal.ts';
import { mailInvitation, SEND_AGAIN_AFTER, sendAgainAfterSeconds } from './invitation-mail.ts';

// `mergeParams`: the organisation is named in the path this router is mounted
// at (`/api/tenants/:tenantId/members`), and every door here refuses one that
// is not the caller's (`requireTenantMatch`). Its ids pass the UUID check as
// every router's do (`an-id-that-is-no-uuid.ts`), and a member id that is no
// UUID is refused under the code a member that is not there is
// (`member_not_found`), in the check's own sentence (workplan 0182 T3).
const router = idsThatAreNoUuid(Router({ mergeParams: true }), {
  answers: { memberId: (res: Response) => writeRefusal(res, 404, { error: 'member_not_found', message: NOT_FOUND }) },
});

/**
 * What a member's removal is recorded under in `audit_log`, as `operator.sh
 * leave` records its own (`MEMBERSHIP_REMOVED_ACTION`, `scripts/operator.ts`).
 *
 * The removal deletes the member row, so this record is what is left to say
 * the person was let in, and when. `deploy/compose/idp-strays.sh` reads it and
 * keeps their sign-in account until 7 days after the newest such record, then
 * removes it (workplan 0135 T8 and open question 13): privacy §9's 30 days
 * from creation are for an account "that we never let in".
 * `a-member-removed-is-recorded.unit.test.ts` holds the route, `operator.ts`
 * and the script to one spelling.
 */
export const MEMBER_REMOVED_ACTION = 'member.removed';

/**
 * AN INVITATION AND A ROLE CHANGE ARE RECORDED TOO (workplan 0137 T4, open
 * question 4). Beside `member.removed`, in the same transaction as the act,
 * with the caller as actor and, as every membership record, no address:
 * `member.invited` names the new row and the role it offers;
 * `member.role_changed` names the row, its subject, the role it had and the
 * role it has, and is written only when the role changed. An invitation sent
 * again changes no membership and is not recorded.
 * `an-invitation-and-a-role-change-are-recorded.unit.test.ts` holds them.
 */
export const MEMBER_INVITED_ACTION = 'member.invited';
export const MEMBER_ROLE_CHANGED_ACTION = 'member.role_changed';

/**
 * A refusal a membership change answers with, decided inside its transaction:
 * its status, and what it says in the one shape, `error` a code and `message`
 * the sentence (workplan 0182 T3).
 */
type Refusal = { readonly status: 400 | 403 | 404; readonly said: { readonly error: string; readonly message: string } };

/** No organisation on the request: `authenticate` resolved none. */
const NOT_SIGNED_IN = { error: 'not_signed_in', message: 'Tenant ID not found in authentication context' } as const;
/** A path that names no member. */
const MEMBER_ID_REQUIRED = { error: 'member_id_required', message: 'Tenant ID and member ID required' } as const;
/** A member this organisation does not have. */
const MEMBER_NOT_FOUND = { error: 'member_not_found', message: 'Member not found' } as const;

const memberNotFound: Refusal = { status: 404, said: MEMBER_NOT_FOUND };
/** Only an owner makes an owner, and changes or removes one (0137 T3). */
const notPermitted = (message: string): Refusal => ({ status: 403, said: { error: 'not_permitted', message } });
/** A change that is refused for what it would do: `last_owner`, `self_removal`. */
const refusedChange = (error: string, message: string): Refusal => ({ status: 400, said: { error, message } });

/**
 * THE OWNER ROWS AND THE TARGET, LOCKED (workplan 0137 T3 (b); the owner,
 * 2026-10-04: "two demotions at once cannot both pass").
 *
 * Read with `FOR UPDATE` inside the transaction that writes, so the count a
 * guard reads is the count when the write lands. Two owners demoting or
 * removing each other at once queue here, and the second reads the rows the
 * first has written: a demoted owner's row no longer matches, a removed one is
 * gone. Every owner row is locked, whatever its status, so an invitation as
 * owner is not accepted or declined halfway through either. The target comes
 * in the same statement when it is not an owner. Postgres says which row is
 * the target, since it compares uuids and not strings: an id written in
 * capitals is the same member here as in GET.
 *
 * Only active owners count (`countActiveOwners`), as `other_owners` in
 * `apps/api/src/scripts/operator.ts` counts them: an invitation as owner, or
 * a declined one, used to count as a second owner and let the only real one
 * go.
 *
 * Whether the requester is an owner comes from the same rows
 * (`requesterIsOwner`). An owner's own row is one of the owner rows, so no
 * other read is needed. `authenticate` read the role before the lock: an owner
 * demoted or removed while their request waited was still an owner there, and
 * could demote or remove another owner, or make themselves owner again.
 */
async function lockOwnersAndTarget(
  db: PgDatabase,
  tenantId: string,
  memberId: string,
  requesterUserId: string | undefined,
) {
  const rows = await db
    .select({
      id: schema.tenantMember.id,
      userId: schema.tenantMember.userId,
      role: schema.tenantMember.role,
      status: schema.tenantMember.status,
      isTarget: sql<boolean>`${schema.tenantMember.id} = ${memberId}`,
    })
    .from(schema.tenantMember)
    .where(
      and(
        eq(schema.tenantMember.tenantId, tenantId),
        or(eq(schema.tenantMember.role, 'owner'), eq(schema.tenantMember.id, memberId)),
      ),
    )
    .for('update');
  return {
    target: rows.find((row) => row.isTarget),
    activeOwners: countActiveOwners(rows),
    requesterIsOwner: isActiveOwnerAmong(rows, requesterUserId),
  };
}

// Lazy pool initialization - created on first use, not at module load
let _dbPool: ReturnType<typeof getDbPool> | null = null;
function getSharedPool() {
  if (!_dbPool) {
    _dbPool = getDbPool();
  }
  return _dbPool;
}

/**
 * OWNER OR ADMIN, AND NO OTHER (workplan 0137 T7; the owner chose it on
 * 2026-09-28, T0 option (b), and on 2026-12-25 what became of the rest).
 *
 * `member` and `viewer` were roles too. The Team page called a viewer
 * read-only, and 36 write routes check only that the caller belongs to the
 * organisation, so a viewer could delete a migration or repoint its target
 * (0137 §1, §4). A role whose name promises less than it allows was no longer
 * offered from 2026-09-28, and since managed migration 0078 the database
 * holds neither: a member became an admin, and a viewer's row was removed
 * (the owner, 2026-12-25: *"Member to admin"*). Somebody who should only
 * watch is given a progress link.
 *
 * The refusal is a code the Team page says in the reader's language, with the
 * English beside it for everything else, as `too_many_tests` does.
 */
const ALPHA_ROLES = ['owner', 'admin'] as const;

const OWNER_OR_ADMIN_ONLY = {
  error: 'owner_or_admin_only',
  message: 'During the Alpha, a person can only be an owner or an admin.',
} as const;

/**
 * True when the body named a role, as a string, and that role is the ONLY
 * thing wrong with it, so the answer is the alpha's sentence.
 *
 * Anything else keeps the validation answer with every issue in `details`: a
 * body with a bad address as well is told both at once rather than in two
 * round trips, and a body with no role at all is told the role is missing,
 * not about the alpha. (Zod 4 reports a missing or non-string enum as the same
 * `invalid_value` at `role` as a wrong one, so the body is asked, not the
 * issue.)
 */
function refusedOverRole(error: z.ZodError, body: unknown): boolean {
  const role = (body as { role?: unknown } | null | undefined)?.role;
  return (
    typeof role === 'string' &&
    error.issues.every(
      (issue) =>
        issue.path.length === 1 && issue.path[0] === 'role' && issue.code === 'invalid_value',
    )
  );
}

// Schema validation. The address is kept without the spaces around it, as an
// access request's is: an invitation binds to the signed-in address in any
// case and without those spaces (managed 0059), and the mail names it as kept.
const InviteMemberSchema = z.object({
  email: z.string().trim().email(),
  role: z.enum(ALPHA_ROLES),
});

const UpdateMemberRoleSchema = z.object({
  role: z.enum(ALPHA_ROLES),
});

/**
 * GET /api/tenants/:tenantId/members
 * 
 * List all members of a tenant
 */
router.get(
  '/',
  authenticate,
  requireTenantMatch(),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { tenantId: _tenantId } = req.params;
      const tenantId = req.tenantId;
      
      if (!tenantId) return void writeRefusal(res, 401, NOT_SIGNED_IN);

      const members = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        return await db.select({
          id: schema.tenantMember.id,
          tenantId: schema.tenantMember.tenantId,
          userId: schema.tenantMember.userId,
          email: schema.tenantMember.email,
          role: schema.tenantMember.role,
          status: schema.tenantMember.status,
          // So the page offers Send again only for an invitation it made
          // (0156 T3): a granted access request was mailed by its grant.
          origin: schema.tenantMember.origin,
          invitedAt: schema.tenantMember.invitedAt,
          joinedAt: schema.tenantMember.joinedAt,
          createdAt: schema.tenantMember.createdAt,
          updatedAt: schema.tenantMember.updatedAt,
          // How a person's page names each as its sender (workplan 0176 T3):
          // what each member said of themselves, read through the same rule.
          displayName: schema.tenantMember.displayName,
          phone: schema.tenantMember.phone,
        })
        .from(schema.tenantMember)
        .where(eq(schema.tenantMember.tenantId, tenantId));
      });

      res.json({
        members: members.map((m) => {
          const shown = senderOnAPage({ name: m.displayName, phone: m.phone });
          return { ...m, displayName: shown.name, phone: shown.phone };
        }),
      });
    } catch (error) {
      serverFault(res, 'list_failed', 'listing the members', error);
    }
  }
);

/**
 * POST /api/tenants/:tenantId/members
 * 
 * Invite a new member to the tenant
 */
router.post(
  '/',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { tenantId: _tenantId } = req.params;
      const tenantId = req.tenantId;
      const body = InviteMemberSchema.parse(req.body);

      if (!tenantId) return void writeRefusal(res, 401, NOT_SIGNED_IN);

      // Granting owner is owner-only on EVERY door (member-guards.ts): an
      // invitation as owner is a grant that lands on acceptance.
      if (grantsOwnerWithoutPermission(body.role, req.userRole === 'owner')) {
        return void writeRefusal(res, 403, { error: 'not_permitted', message: 'Only an owner can grant the owner role' });
      }

      const result = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        // Refuse a duplicate BEFORE inserting (0039 T5): the pending:UUID
        // placeholder below defeats the UNIQUE(tenant_id, user_id) constraint
        // by design, so without this check a second invite for the same email
        // silently created a second row — and which row's role wins on
        // acceptance was undefined. The refusal names the row that exists;
        // it renders verbatim through the screen's inviteError plumbing.
        //
        // IN ANY CASE (managed 0059): `Pat@Example.com` and `pat@example.com`
        // are one person to the invitation, so they are one person here too,
        // by the same `lower(btrim(...))` the policies use. The refusal names
        // the address as the row holds it, which is how the Team list shows it.
        const existing = await db
          .select({
            status: schema.tenantMember.status,
            role: schema.tenantMember.role,
            email: schema.tenantMember.email,
          })
          .from(schema.tenantMember)
          .where(
            and(
              eq(schema.tenantMember.tenantId, tenantId),
              sql`lower(btrim(${schema.tenantMember.email})) = lower(btrim(${body.email}))`,
            ),
          );
        const live = existing.find((m) => m.status === 'active' || m.status === 'invited');
        if (live) {
          return { duplicate: live } as const;
        }

        // Who invited, kept with the open invitation so the page where it is
        // answered can say it (workplan 0189 T18, i): read in this transaction.
        const invitedBy = await whoInvites(db, tenantId, req);
        const inserted = await db.insert(schema.tenantMember).values({
          tenantId,
          // The invitee has no user id until they accept. user_id is NOT NULL and
          // UNIQUE(tenant_id, user_id), so use a unique placeholder (never the
          // inviter's id — that both misattributes identity and collides on a
          // second invite). It's replaced with the real user id on acceptance.
          userId: `pending:${randomUUID()}`,
          email: body.email,
          role: body.role,
          status: 'invited',
          invitedAt: new Date(),
          invitedByEmail: invitedBy?.email ?? null,
          invitedByName: invitedBy?.name ?? null,
        }).returning();
        // The record, in the invitation's own transaction: both or neither.
        await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
          actor: req.userId ?? 'unknown',
          action: MEMBER_INVITED_ACTION,
          entity: 'member',
          detail: { memberId: inserted[0]!.id, role: body.role, via: 'the Team page' },
        });
        return { inserted: inserted[0] } as const;
      });

      if ('duplicate' in result && result.duplicate) {
        // Under the state of the row that is there: an open invitation, or a member.
        const invited = result.duplicate.status === 'invited';
        writeRefusal(res, 409, {
          error: invited ? 'already_invited' : 'already_member',
          message: invited
            ? `${result.duplicate.email} already has an open invitation (as ${result.duplicate.role}). ` +
              'Use Send again on that row, or remove it first if you want a new one.'
            : `${result.duplicate.email} is already a member of this organization (as ${result.duplicate.role}).`,
        });
        return;
      }

      // THE INVITED PERSON IS TOLD (workplan 0156 T3; the owner, 2026-10-03).
      // After the commit and outside it, as the access grant's mail is: the
      // invitation exists whatever the mail server does, and the answer says
      // what became of the mail so the screen can say what is left to do.
      const inserted = result.inserted!;
      const notified = await mailInvitation(
        getSharedPool(),
        tenantId,
        { memberId: inserted.id, email: inserted.email },
        inviterOf(req),
      );
      res.status(201).json({ ...inserted, notified });
    } catch (error) {
      if (error instanceof z.ZodError && refusedOverRole(error, req.body)) {
        writeRefusal(res, 400, OWNER_OR_ADMIN_ONLY);
      } else if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'invite_failed', 'inviting this member', error);
      }
    }
  }
);

/** Who an invitation mail says it is from: the inviter's address, when their token carried one. */
function inviterOf(req: AuthenticatedRequest): string | undefined {
  return req.userEmail?.trim() || undefined;
}

/**
 * WHO AN OPEN INVITATION SAYS INVITED (workplan 0189 T18, small finding i;
 * managed migration 0081): the address the mail names (`inviterOf`), and the
 * name this member gave on the Team page, read from their own row in the
 * caller's transaction and through the rule a person's page reads it by
 * (`senderOnAPage`). Nobody when their sign-in carried no address: the mail
 * names nobody then, and a name alone could be anybody's (`whoInvitedFrom`).
 */
async function whoInvites(db: PgDatabase, tenantId: string, req: AuthenticatedRequest): Promise<WhoInvited | null> {
  const address = inviterOf(req);
  if (!address || !req.userId) return null;
  const [own] = await db
    .select({ name: schema.tenantMember.displayName })
    .from(schema.tenantMember)
    .where(
      and(
        eq(schema.tenantMember.tenantId, tenantId),
        eq(schema.tenantMember.userId, req.userId),
        eq(schema.tenantMember.status, 'active'),
      ),
    );
  return whoInvitedFrom({ email: address, name: senderOnAPage({ name: own?.name, phone: null }).name });
}

/**
 * POST /api/tenants/:tenantId/members/:memberId/resend
 *
 * Mail an open invitation again (workplan 0156 T3): the first mail went to
 * spam, or was never sent because this deployment had no mail then. Only an
 * invitation somebody made on this page (`origin = 'invited'`) and that is
 * still open; a person who joined or declined is not mailed about it again,
 * and a granted access request got its own mail. At most once in ten minutes
 * per invitation, and within the organisation's daily allowance.
 */
router.post(
  '/:memberId/resend',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.tenantId;
      const { memberId } = req.params;
      if (!tenantId || !memberId || Array.isArray(memberId)) {
        return void writeRefusal(res, 400, MEMBER_ID_REQUIRED);
      }

      const [member] = await withTenantDb(tenantId, getSharedPool(), (db) =>
        db
          .select({
            id: schema.tenantMember.id,
            email: schema.tenantMember.email,
            status: schema.tenantMember.status,
            origin: schema.tenantMember.origin,
          })
          .from(schema.tenantMember)
          .where(
            and(
              eq(schema.tenantMember.id, memberId),
              eq(schema.tenantMember.tenantId, tenantId),
            ),
          ),
      );
      if (!member) return void writeRefusal(res, 404, MEMBER_NOT_FOUND);
      if (member.status !== 'invited' || member.origin !== 'invited') {
        return void writeRefusal(res, 409, {
          error: 'no_open_invitation',
          message:
            member.status === 'invited'
              ? `${member.email} asked for access and was granted it, and was mailed then; there ` +
                'is no invitation of this page to send again.'
              : `${member.email} has no open invitation to send again (${member.status}).`,
        });
      }
      const wait = sendAgainAfterSeconds(member.id);
      if (wait > 0) {
        res.set('Retry-After', String(wait));
        return void writeRefusal(
          res,
          429,
          {
            error: 'too_soon',
            message:
              `This invitation was emailed less than ${SEND_AGAIN_AFTER.windowMs / 60_000} minutes ` +
              `ago. Send it again in ${Math.ceil(wait / 60)} minute(s).`,
          },
          { retryAfterSeconds: wait },
        );
      }

      // The invitation names whoever sends it again, as the mail below does
      // (workplan 0189 T18, i): the page and the mail say one name. Only on a
      // row that is still an open invitation; one answered meanwhile keeps
      // nobody, and is not mailed.
      const stillOpen = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const invitedBy = await whoInvites(db, tenantId, req);
        return db
          .update(schema.tenantMember)
          .set({ invitedByEmail: invitedBy?.email ?? null, invitedByName: invitedBy?.name ?? null })
          .where(
            and(
              eq(schema.tenantMember.id, member.id),
              eq(schema.tenantMember.tenantId, tenantId),
              eq(schema.tenantMember.status, 'invited'),
            ),
          )
          .returning({ id: schema.tenantMember.id });
      });
      if (stillOpen.length === 0) {
        return void writeRefusal(res, 409, {
          error: 'no_open_invitation',
          message: `${member.email} has no open invitation to send again any more.`,
        });
      }

      const notified = await mailInvitation(
        getSharedPool(),
        tenantId,
        { memberId: member.id, email: member.email },
        inviterOf(req),
      );
      res.json({ id: member.id, notified });
    } catch (error) {
      serverFault(res, 'resend_failed', 'sending this invitation again', error);
    }
  },
);

/**
 * The body of `PUT …/members/me`: the name and the number a member shows the
 * people they send a person's link to. Each optional: absent leaves it, empty
 * or null clears it. Nothing else, so a body cannot name another member.
 */
const SenderOfMyselfSchema = z
  .object({
    displayName: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
  })
  .strict();

/**
 * PUT /api/tenants/:tenantId/members/me
 *
 * WHAT A MEMBER SAYS OF THEMSELVES on a person's page (workplan 0176 §7, T3;
 * D11): their name as the people they send a link to know them, and their
 * own number. Their own row only, the signed-in member's, and never another
 * member's: it is what they say about themselves, so no role gives it to
 * anybody else. Each value is held to its shape (`senderNameFrom`,
 * `senderPhoneFrom`), and a refusal is a code the page words in its own
 * language, with the English beside it, as `owner_or_admin_only` is.
 * Answers what is stored now. Like every door here it refuses an
 * organisation in its path that is not the caller's (`requireTenantMatch`),
 * so a member of two names the one they are signed in to.
 */
router.put(
  '/me',
  authenticate,
  requireTenantMatch(),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const tenantId = req.tenantId;
      const userId = req.userId;
      if (!tenantId || !userId) return void writeRefusal(res, 401, NOT_SIGNED_IN);
      const parsed = SenderOfMyselfSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return void writeRefusal(res, 400, {
          error: 'invalid_body',
          message: 'Send { displayName, phone }: each a string, null or left out.',
        });
      }
      const set: { displayName?: string | null; phone?: string | null } = {};
      if (parsed.data.displayName !== undefined) {
        const name = senderNameFrom(parsed.data.displayName);
        if (!name.ok) return void writeRefusal(res, 400, { error: name.code, message: name.reason });
        set.displayName = name.name;
      }
      if (parsed.data.phone !== undefined) {
        const phone = senderPhoneFrom(parsed.data.phone);
        if (!phone.ok) return void writeRefusal(res, 400, { error: phone.code, message: phone.reason });
        set.phone = phone.phone;
      }

      const rows = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const mine = and(eq(schema.tenantMember.tenantId, tenantId), eq(schema.tenantMember.userId, userId));
        if (Object.keys(set).length > 0) {
          await db
            .update(schema.tenantMember)
            .set({ ...set, updatedAt: new Date() })
            .where(mine);
        }
        return db
          .select({ displayName: schema.tenantMember.displayName, phone: schema.tenantMember.phone })
          .from(schema.tenantMember)
          .where(mine);
      });
      const row = rows[0];
      if (!row) return void writeRefusal(res, 404, MEMBER_NOT_FOUND);
      const shown = senderOnAPage({ name: row.displayName, phone: row.phone });
      res.json({ displayName: shown.name, phone: shown.phone });
    } catch (error) {
      serverFault(res, 'sender_update_failed', 'saving your name and number', error);
    }
  }
);

/**
 * GET /api/tenants/:tenantId/members/:memberId
 *
 * Get member details
 */
router.get(
  '/:memberId',
  authenticate,
  requireTenantMatch(),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { memberId } = req.params;
      const tenantId = req.tenantId;
      
      if (!tenantId || !memberId || Array.isArray(memberId)) {
        return void writeRefusal(res, 400, MEMBER_ID_REQUIRED);
      }

      const members = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        return await db.select({
          id: schema.tenantMember.id,
          tenantId: schema.tenantMember.tenantId,
          userId: schema.tenantMember.userId,
          email: schema.tenantMember.email,
          role: schema.tenantMember.role,
          status: schema.tenantMember.status,
          invitedAt: schema.tenantMember.invitedAt,
          joinedAt: schema.tenantMember.joinedAt,
          createdAt: schema.tenantMember.createdAt,
          updatedAt: schema.tenantMember.updatedAt,
        })
        .from(schema.tenantMember)
        .where(
          and(
            eq(schema.tenantMember.id, memberId),
            eq(schema.tenantMember.tenantId, tenantId),
          )
        );
      });

      if (members.length === 0) {
        writeRefusal(res, 404, MEMBER_NOT_FOUND);
        return;
      }

      res.json(members[0]);
    } catch (error) {
      serverFault(res, 'read_failed', 'reading this member', error);
    }
  }
);

/**
 * PATCH /api/tenants/:tenantId/members/:memberId
 *
 * Update member role. Only an owner may make an owner or change an owner's
 * role, and the last active owner keeps theirs (0137 T3).
 */
router.patch(
  '/:memberId',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { memberId } = req.params;
      const tenantId = req.tenantId;
      const body = UpdateMemberRoleSchema.parse(req.body);

      if (!tenantId || !memberId || Array.isArray(memberId)) {
        return void writeRefusal(res, 400, MEMBER_ID_REQUIRED);
      }

      // The guards and the write in ONE transaction, with the owner rows and
      // the target locked (0137 T3 (b)): the count a guard reads is the count
      // when the write lands, and so is whether the caller is an owner.
      const outcome = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const { target, activeOwners, requesterIsOwner } = await lockOwnersAndTarget(
          db,
          tenantId,
          memberId,
          req.userId,
        );
        if (!target) return { refused: memberNotFound };

        // Granting the owner role is owner-only — an admin must not self-escalate.
        if (grantsOwnerWithoutPermission(body.role, requesterIsOwner)) {
          return { refused: notPermitted('Only an owner can grant the owner role') };
        }

        // Demoting an owner is owner-only too (0137 T3 (c)).
        if (changesOwnerWithoutPermission(target.role, requesterIsOwner)) {
          return { refused: notPermitted("Only an owner can change an owner's role") };
        }

        // Never demote the tenant's last active owner (would leave it with no
        // owner). Only the one active owner demoting themselves gets here.
        if (demotesLastOwner(target, body.role, activeOwners)) {
          return { refused: refusedChange('last_owner', 'Cannot demote the last owner') };
        }

        const [updated] = await db.update(schema.tenantMember)
          .set({ role: body.role, updatedAt: new Date() })
          .where(
            and(
              eq(schema.tenantMember.id, memberId),
              eq(schema.tenantMember.tenantId, tenantId),
            )
          )
          .returning();
        if (!updated) return { refused: memberNotFound };
        // The record, in the change's own transaction, only for a change.
        if (target.role !== body.role) {
          await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
            actor: req.userId ?? 'unknown',
            action: MEMBER_ROLE_CHANGED_ACTION,
            entity: 'member',
            detail: {
              memberId: updated.id,
              userId: target.userId,
              from: target.role,
              to: body.role,
              status: target.status,
              via: 'the Team page',
            },
          });
        }
        return { updated };
      });

      if (outcome.refused) {
        writeRefusal(res, outcome.refused.status, outcome.refused.said);
        return;
      }
      const updatedMember = outcome.updated;

      res.json({
        id: updatedMember.id,
        tenantId: updatedMember.tenantId,
        role: updatedMember.role,
        updatedAt: updatedMember.updatedAt,
      });
    } catch (error) {
      if (error instanceof z.ZodError && refusedOverRole(error, req.body)) {
        writeRefusal(res, 400, OWNER_OR_ADMIN_ONLY);
      } else if (error instanceof z.ZodError) {
        refuseInvalid(res, 'invalid_body', error.issues);
      } else {
        serverFault(res, 'update_failed', 'updating this member', error);
      }
    }
  }
);

/**
 * DELETE /api/tenants/:tenantId/members/:memberId
 *
 * Remove a member from the tenant, or withdraw an invitation. Nobody removes
 * themselves, only an owner removes an owner, and the last active owner stays
 * (0137 T3).
 */
router.delete(
  '/:memberId',
  authenticate,
  requireTenantMatch(),
  requireRole('owner', 'admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { memberId } = req.params;
      const tenantId = req.tenantId;
      
      if (!tenantId || !memberId || Array.isArray(memberId)) {
        return void writeRefusal(res, 400, MEMBER_ID_REQUIRED);
      }

      // The guards, the removal and its record in ONE transaction, with the
      // owner rows and the target locked (0137 T3 (b)): the count a guard
      // reads is the count when the removal lands, and a record that cannot
      // be written rolls the removal back, never a removal left unrecorded.
      const refused = await withTenantDb(tenantId, getSharedPool(), async (db) => {
        const { target, activeOwners, requesterIsOwner } = await lockOwnersAndTarget(
          db,
          tenantId,
          memberId,
          req.userId,
        );
        if (!target) return memberNotFound;

        // Prevent removing yourself — compare the member's USER id (not its row id,
        // which is what :memberId is) to the authenticated user's id.
        if (isSelfRemoval(req.userId, target.userId)) {
          return refusedChange('self_removal', 'Cannot remove yourself from the tenant');
        }

        // Removing an owner is owner-only (0137 T3 (c)).
        if (changesOwnerWithoutPermission(target.role, requesterIsOwner)) {
          return notPermitted('Only an owner can remove an owner');
        }

        // Prevent removing the last active owner. No request reaches this
        // today: the caller is an active owner other than the target, so two
        // are left. It stays in case either guard above ever changes.
        if (removesLastOwner(target, activeOwners)) {
          return refusedChange('last_owner', 'Cannot remove the last owner');
        }

        // The detail names the subject, which is what the record is for, and
        // no address (0137 T4). It names the row as the delete found it. The
        // lock keeps an invitee's first sign-in (claimRequestedMembership,
        // auth.ts), which turns a `pending:` placeholder into their subject,
        // from landing in between; a record of the placeholder would leave the
        // strays duty taking their account for one nobody let in (0135 T8).
        const [gone] = await db.delete(schema.tenantMember)
          .where(
            and(
              eq(schema.tenantMember.id, memberId),
              eq(schema.tenantMember.tenantId, tenantId),
            )
          )
          .returning({
            id: schema.tenantMember.id,
            userId: schema.tenantMember.userId,
            email: schema.tenantMember.email,
            role: schema.tenantMember.role,
            status: schema.tenantMember.status,
          });
        if (!gone) return memberNotFound;
        // Their name leaves the open invitations they made, in this
        // transaction (workplan 0189 T18, i): the invitations stand, since the
        // organisation invited, and name nobody. Only for somebody who was in:
        // a withdrawn invitation invited nobody, and an address it shares with
        // a member (rows from before managed 0059) is that member's still.
        // The statement is `operator.sh leave`'s too (`forgetWhoInvited`).
        if (gone.status !== 'invited') await forgetWhoInvited(db, { tenantId, email: gone.email });
        // The links they made end with their membership, in this transaction
        // (the owner, 2026-12-24; `links-a-removed-member-made.ts`): a link
        // asks nobody who made it, so theirs worked on until its date. The
        // record says how many, and nothing where there were none.
        const ended = await endLinksMadeBy(db, { tenantId, userId: gone.userId });
        const linksEnded = ended.personLinks + ended.migrationLinks;
        await new PgLedger(db).recordAuditEvent(tenantId as TenantId, {
          actor: req.userId ?? 'unknown',
          action: MEMBER_REMOVED_ACTION,
          entity: 'member',
          detail: {
            memberId: gone.id,
            userId: gone.userId,
            role: gone.role,
            status: gone.status,
            via: 'the Team page',
            ...(linksEnded > 0 ? { linksEnded } : {}),
          },
        });
        return null;
      });

      if (refused) {
        writeRefusal(res, refused.status, refused.said);
        return;
      }
      res.status(204).send();
    } catch (error) {
      serverFault(res, 'remove_failed', 'removing this member', error);
    }
  }
);

export default router;
