-- THE ROLLBACK FROM THE COPY BEFORE AN UPDATE: what changed after the copy,
-- done again in the restored app database. Written 2026-12-24T10:51:28Z by
-- deploy/compose/copy-before-update.sh since, from 'openmigrate' in ownpace-live-db,
-- for the copy taken 2026-12-24T07:51:26Z before v0.2.0-alpha.2
-- (docs/operator-runbook.md, "The copy before an update").
--
-- Apply it once, AFTER the app's database is restored from the copy and BEFORE
-- the stack comes back, as the owner, from live's checkout:
--
--   docker exec -i ownpace-live-db sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d openmigrate' < since-the-copy-20261224T105128Z.sql
--
-- One transaction: an error stops it, and nothing it did stays. It refuses a
-- database none of whose organisations it lists. It prints what it did, and,
-- last, the sign-in accounts to remove again once the hourly purge has erased
-- the organisations in 1.
--
-- What it does again: organisations erased since are closed and due at once,
-- for the hourly purge (managed-purge-closed); every other organisation's
-- status and closure are as they were when this was written; the erasure
-- records are all of them, a request withdrawn since withdrawn again;
-- connections, migrations (with their sharing lists), people and memberships
-- deleted since are deleted again; a grant withdrawn since loses its token
-- again. Everything else testers did after the copy is lost with the rollback.
--
-- It holds ids and dates: no name, address or credential. It is part of the
-- copy, and goes with it.

BEGIN;

CREATE TEMP TABLE since_tenant (id uuid PRIMARY KEY, status text NOT NULL, closed_at timestamptz, purge_after timestamptz, closed_by text) ON COMMIT DROP;
CREATE TEMP TABLE since_erasure (id uuid PRIMARY KEY, tenant_ref text NOT NULL, requested_at timestamptz NOT NULL, window_days integer NOT NULL, withdrawn_at timestamptz, backup_retention_days integer, backups_expire_at timestamptz, purged_at timestamptz, retained_invoice_ids uuid[] NOT NULL, invoice_numbers text[] NOT NULL, revocations jsonb NOT NULL, purged_counts jsonb NOT NULL, created_at timestamptz NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_kept (kind text NOT NULL, key text NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE since_withdrawn (id uuid PRIMARY KEY, at timestamptz NOT NULL) ON COMMIT DROP;

-- Every organisation when this was written.
INSERT INTO since_tenant (id, status, closed_at, purge_after, closed_by) VALUES
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'active', NULL::timestamptz, NULL::timestamptz, NULL),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'closed', '2026-12-24T08:51:25.999000Z'::timestamptz, '2026-12-31T08:51:25.999000Z'::timestamptz, 'owner-subject'),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'active', NULL::timestamptz, NULL::timestamptz, NULL),
  ('e0000000-0000-4000-8000-000000000005'::uuid, 'active', NULL::timestamptz, NULL::timestamptz, NULL),
  ('e0000000-0000-4000-8000-000000000006'::uuid, 'active', NULL::timestamptz, NULL::timestamptz, NULL),
  ('e0000000-0000-4000-8000-000000000009'::uuid, 'active', NULL::timestamptz, NULL::timestamptz, NULL);

-- Every erasure record when this was written.
INSERT INTO since_erasure (id, tenant_ref, requested_at, window_days, withdrawn_at, backup_retention_days, backups_expire_at, purged_at, retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at) VALUES
  ('e0000000-0000-4000-8000-000000000051'::uuid, 'b73e3b2ef30a92dd1e3e209b7dbd3603e2a701dccc392431a9c8693e4e62c6b0', '2026-12-23T10:51:25.797000Z'::timestamptz, '30'::integer, '2026-12-24T09:51:25.999000Z'::timestamptz, '7'::integer, '2027-01-29T10:51:25.797000Z'::timestamptz, NULL::timestamptz, '{}'::uuid[], '{}'::text[], '{}'::jsonb, '{}'::jsonb, '2026-12-24T10:51:25.797000Z'::timestamptz),
  ('e0000000-0000-4000-8000-000000000055'::uuid, '56ac720706241f3eb22b6268f4e53fcf7eacdf75020ae95ac4388ffb34d78900', '2026-12-15T10:51:25.797000Z'::timestamptz, '7'::integer, NULL::timestamptz, '7'::integer, '2026-12-29T10:51:25.797000Z'::timestamptz, '2026-12-22T10:51:25.797000Z'::timestamptz, '{}'::uuid[], '{2026-0003}'::text[], '[{"kind": "imap", "outcome": "not_applicable"}]'::jsonb, '{"tenant": 1, "connection": 2}'::jsonb, '2026-12-24T10:51:25.797000Z'::timestamptz),
  ('e0000000-0000-4000-8000-000000000056'::uuid, '29561c17323709beddba049815e9716b23d58c11f7153bfdd09823805f691b58', '2026-12-17T09:51:25.797000Z'::timestamptz, '7'::integer, NULL::timestamptz, '7'::integer, '2026-12-31T10:51:25.797000Z'::timestamptz, '2026-12-24T10:11:25.999000Z'::timestamptz, '{}'::uuid[], '{2026-0005}'::text[], '[]'::jsonb, '{"tenant": 1}'::jsonb, '2026-12-24T10:51:25.797000Z'::timestamptz),
  ('e0000000-0000-4000-8000-000000000052'::uuid, 'a1a32e9651d97ec2e2fd234a78023f4962a1ca38b3dab73e61d004e8f806b8d1', '2026-12-24T08:51:25.999000Z'::timestamptz, '7'::integer, NULL::timestamptz, '7'::integer, '2027-01-07T10:51:25.999000Z'::timestamptz, NULL::timestamptz, '{}'::uuid[], '{}'::text[], '{}'::jsonb, '{}'::jsonb, '2026-12-24T10:51:25.999000Z'::timestamptz),
  ('e0000000-0000-4000-8000-000000000053'::uuid, '0d8839d7237a9b0cb77cdece2a79438eab7235973d1834eeea9df777aea62604', '2026-12-24T09:21:25.999000Z'::timestamptz, '0'::integer, NULL::timestamptz, '7'::integer, '2026-12-31T10:51:25.999000Z'::timestamptz, '2026-12-24T09:31:25.999000Z'::timestamptz, '{}'::uuid[], '{2026-0007}'::text[], '[{"kind": "imap", "outcome": "not_applicable"}]'::jsonb, '{"tenant": 1}'::jsonb, '2026-12-24T10:51:25.999000Z'::timestamptz),
  ('e0000000-0000-4000-8000-000000000054'::uuid, '0d8839d7237a9b0cb77cdece2a79438eab7235973d1834eeea9df777aea62604', '2026-12-24T07:51:25.999000Z'::timestamptz, '30'::integer, '2026-12-24T08:21:25.999000Z'::timestamptz, '7'::integer, '2027-01-30T10:51:25.999000Z'::timestamptz, NULL::timestamptz, '{}'::uuid[], '{}'::text[], '{}'::jsonb, '{}'::jsonb, '2026-12-24T10:51:25.999000Z'::timestamptz);

-- Every connection, migration and membership, and every person when this was written.
INSERT INTO since_kept (kind, key) VALUES
  ('connection', 'e0000000-0000-4000-8000-000000000012'),
  ('connection', 'e0000000-0000-4000-8000-000000000071'),
  ('connection', 'e0000000-0000-4000-8000-000000000072'),
  ('connection', 'e0000000-0000-4000-8000-000000000073'),
  ('connection', 'e0000000-0000-4000-8000-000000000074'),
  ('connection', 'e0000000-0000-4000-8000-000000000075'),
  ('connection', 'e0000000-0000-4000-8000-000000000076'),
  ('connection', 'e0000000-0000-4000-8000-000000000077'),
  ('connection', 'e0000000-0000-4000-8000-000000000078'),
  ('connection', 'e0000000-0000-4000-8000-000000000079'),
  ('connection', 'e0000000-0000-4000-8000-000000000080'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000032'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000033'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000035'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000036'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000371'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000372'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000373'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000374'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000376'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000377'),
  ('mailbox_mapping', 'e0000000-0000-4000-8000-000000000378'),
  ('tenant_member', 'e0000000-0000-4000-8000-000000000001 100004'),
  ('tenant_member', 'e0000000-0000-4000-8000-000000000005 100001'),
  ('person', 'e0000000-0000-4000-8000-000000000042'),
  ('person', 'e0000000-0000-4000-8000-000000000043'),
  ('person', 'e0000000-0000-4000-8000-000000000045');

-- Every migration whose granted token was withdrawn, and when.
INSERT INTO since_withdrawn (id, at) VALUES
  ('e0000000-0000-4000-8000-000000000032'::uuid, '2026-12-24T10:21:25.999000Z'::timestamptz);

-- The database this is applied to must be the one the copy was taken from.
DO $check$
BEGIN
  IF EXISTS (SELECT 1 FROM since_tenant) AND EXISTS (SELECT 1 FROM tenant)
     AND NOT EXISTS (SELECT 1 FROM tenant t JOIN since_tenant s ON s.id = t.id) THEN
    RAISE EXCEPTION 'none of the organisations this file lists is in this database, so it is not the database the copy was taken from. Nothing was changed.';
  END IF;
END
$check$;

-- 1. Organisations erased since the copy, back with the restore: closed, and
--    due at once, so that the hourly purge erases them again. The closure
--    keeps the time the erasure was asked for, where its record says it: the
--    request that stood, never one a reopen withdrew before it.
CREATE TEMP TABLE since_erased ON COMMIT DROP AS
  SELECT t.id FROM tenant t WHERE NOT EXISTS (SELECT 1 FROM since_tenant s WHERE s.id = t.id);
-- The sign-in accounts to remove again, read before the memberships go.
CREATE TEMP TABLE since_subjects ON COMMIT DROP AS
  SELECT DISTINCT m.user_id FROM tenant_member m
   WHERE m.tenant_id IN (SELECT id FROM since_erased)
      OR (m.tenant_id IN (SELECT id FROM since_tenant)
          AND NOT EXISTS (SELECT 1 FROM since_kept k
                           WHERE k.kind = 'tenant_member' AND k.key = m.tenant_id::text || ' ' || m.user_id));
UPDATE tenant SET status = 'closed' WHERE id IN (SELECT id FROM since_erased);
INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
  SELECT e.id,
         coalesce((SELECT min(r.requested_at) FROM since_erasure r
                    WHERE r.tenant_ref = encode(sha256(convert_to(e.id::text, 'UTF8')), 'hex')
                      AND r.withdrawn_at IS NULL AND r.window_days <> -1), now()),
         now(), 'the rollback from the copy before an update'
    FROM since_erased e
  ON CONFLICT (tenant_id) DO UPDATE SET purge_after = least(tenant_closure.purge_after, EXCLUDED.purge_after);

-- 2. Every other organisation: its status and its closure as they were when
--    this was written. Closed since: closed, with the dates it was given.
--    Reopened since: open, and nothing scheduled.
UPDATE tenant t SET status = s.status FROM since_tenant s WHERE s.id = t.id AND t.status IS DISTINCT FROM s.status;
DELETE FROM tenant_closure c USING since_tenant s WHERE s.id = c.tenant_id AND s.closed_at IS NULL;
INSERT INTO tenant_closure (tenant_id, closed_at, purge_after, closed_by)
  SELECT s.id, s.closed_at, s.purge_after, s.closed_by FROM since_tenant s JOIN tenant t ON t.id = s.id
   WHERE s.closed_at IS NOT NULL
  ON CONFLICT (tenant_id) DO UPDATE
     SET closed_at = EXCLUDED.closed_at, purge_after = EXCLUDED.purge_after, closed_by = EXCLUDED.closed_by;

-- 3. The erasure records, all of them: nothing deletes one, so the copy's are
--    a part of these, and each says what it said when this was written, the
--    numbers of the invoice copies its purge deleted with it. A request
--    withdrawn by a reopen is withdrawn again: at its time, where the
--    restored database has `withdrawn_at` (managed 0070); in one restored
--    from before it, by the mark a reopen wrote then, a window of -1, which
--    0070's purge reads as withdrawn once that release is deployed again
--    (0006 §X, RSK-01 F11). A receipt the restored database holds completed is
--    left as it is: nothing writes one after its purge, so it says the same
--    here, and since managed 0074 the database refuses any UPDATE of it, which
--    stopped this whole file. One completed after the copy is still open in
--    the restored database, and is completed here.
DO $erasure$
BEGIN
  -- Every copy kept on live is from after managed 0054: say so, rather than
  -- stop at a column the INSERT below names.
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'erasure_record' AND column_name = 'invoice_numbers') THEN
    RAISE EXCEPTION 'the restored database is older than managed migration 0054, and no copy this script keeps is that old: it is not the copy. Nothing was changed.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'erasure_record' AND column_name = 'withdrawn_at') THEN
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, withdrawn_at, backup_retention_days,
                                backups_expire_at, purged_at, retained_invoice_ids, invoice_numbers, revocations,
                                purged_counts, created_at)
      SELECT id, tenant_ref, requested_at, window_days, withdrawn_at, backup_retention_days, backups_expire_at,
             purged_at, retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at
        FROM since_erasure
      ON CONFLICT (id) DO UPDATE
         SET tenant_ref = EXCLUDED.tenant_ref, requested_at = EXCLUDED.requested_at, window_days = EXCLUDED.window_days,
             withdrawn_at = EXCLUDED.withdrawn_at, backup_retention_days = EXCLUDED.backup_retention_days,
             backups_expire_at = EXCLUDED.backups_expire_at, purged_at = EXCLUDED.purged_at,
             retained_invoice_ids = EXCLUDED.retained_invoice_ids, invoice_numbers = EXCLUDED.invoice_numbers,
             revocations = EXCLUDED.revocations, purged_counts = EXCLUDED.purged_counts, created_at = EXCLUDED.created_at
       WHERE erasure_record.purged_at IS NULL;
  ELSE
    INSERT INTO erasure_record (id, tenant_ref, requested_at, window_days, backup_retention_days, backups_expire_at,
                                purged_at, retained_invoice_ids, invoice_numbers, revocations, purged_counts, created_at)
      SELECT id, tenant_ref, requested_at, CASE WHEN withdrawn_at IS NULL THEN window_days ELSE -1 END,
             backup_retention_days, backups_expire_at, purged_at, retained_invoice_ids, invoice_numbers, revocations,
             purged_counts, created_at
        FROM since_erasure
      ON CONFLICT (id) DO UPDATE
         SET tenant_ref = EXCLUDED.tenant_ref, requested_at = EXCLUDED.requested_at, window_days = EXCLUDED.window_days,
             backup_retention_days = EXCLUDED.backup_retention_days, backups_expire_at = EXCLUDED.backups_expire_at,
             purged_at = EXCLUDED.purged_at, retained_invoice_ids = EXCLUDED.retained_invoice_ids,
             invoice_numbers = EXCLUDED.invoice_numbers, revocations = EXCLUDED.revocations,
             purged_counts = EXCLUDED.purged_counts, created_at = EXCLUDED.created_at
       WHERE erasure_record.purged_at IS NULL;
  END IF;
END
$erasure$;

-- 4. Deleted since the copy, in the organisations still here, deleted again:
--    migrations, each with its sharing list as its delete took it (share_grant
--    has no foreign key to cascade on), then connections (and the access each
--    held), then people, then memberships. The erased organisations go whole
--    with the purge.
WITH gone AS (
  DELETE FROM mailbox_mapping m USING since_tenant s
   WHERE s.id = m.tenant_id
     AND NOT EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'mailbox_mapping' AND k.key = m.id::text)
  RETURNING m.id, m.tenant_id
)
DELETE FROM share_grant g USING gone WHERE g.mapping_id = gone.id AND g.tenant_id = gone.tenant_id;
DELETE FROM connection c USING since_tenant s
 WHERE s.id = c.tenant_id
   AND NOT EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'connection' AND k.key = c.id::text);
DO $people$
BEGIN
  IF to_regclass('public.person') IS NOT NULL THEN
    DELETE FROM person p USING since_tenant s
     WHERE s.id = p.tenant_id
       AND NOT EXISTS (SELECT 1 FROM since_kept k WHERE k.kind = 'person' AND k.key = p.id::text);
  END IF;
END
$people$;
DELETE FROM tenant_member m USING since_tenant s
 WHERE s.id = m.tenant_id
   AND NOT EXISTS (SELECT 1 FROM since_kept k
                    WHERE k.kind = 'tenant_member' AND k.key = m.tenant_id::text || ' ' || m.user_id);

-- 5. A grant withdrawn since the copy: its token gone again, and the
--    withdrawal as it was.
UPDATE mailbox_mapping m SET source_secret_ref = NULL, grant_withdrawn_at = w.at
  FROM since_withdrawn w
 WHERE w.id = m.id AND (m.source_secret_ref IS NOT NULL OR m.grant_withdrawn_at IS DISTINCT FROM w.at);

-- What it did, and the sign-in accounts to remove again once the hourly purge
-- has erased the organisations in 1 (idp-strays.sh refuses one that still
-- belongs somewhere).
SELECT format('since: %s organisation(s) erased after the copy are closed and due; the hourly purge erases them again.', count(*)) FROM since_erased;
SELECT './deploy/compose/idp-strays.sh --subject ' || user_id || ' --remove' FROM since_subjects ORDER BY 1;

COMMIT;
