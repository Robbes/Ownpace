-- THE SWITCH DROPPED, AND ONE QUEUED APPLY PER ROW (workplan 0173 T2, workplan
-- 0164 F13; the owner's "1 yes" of 2026-12-06, alpha.32's one-way batch with
-- managed 0071).
--
-- ## 1. `mailbox_mapping.allow_apply_deletions` is dropped
--
-- 0004 made it: ADR-0024's gate 1, a per-mapping switch for deleting by hand,
-- DEFAULT FALSE. The owner removed that switch on 2026-11-25 (workplan 0173,
-- ADR-0024's amendment of that day), and since alpha.21 (#2158) no route, job
-- or screen reads the column: `deleting-by-hand-needs-no-switch` in
-- `packages/shared` fails if code reads it again. It stayed, unread, so that
-- alpha.21 took no migration. It goes now. Nothing else names it: no view,
-- policy, trigger or index (0070's trigger reads `test_marker` alone), and
-- 0014's comment on `auto_apply_relocations` only compares the two.
--
-- What it held is lost with it, and that is meant: a boolean per migration
-- that nothing has read since alpha.21, holding no personal data. Like
-- every file in either chain, this makes live's deploy of alpha.32 one-way by
-- `deploy-live.sh`'s rule: an older build is refused against the migrated
-- schema (migrate.ts), and an alpha.31 build names the column in its schema.
--
-- ## 2. One queued receipt per mapping, row and action
--
-- Each apply door (`operating-routes.ts`) joins a press to a receipt still
-- queued for the same row and action: it reads the latest receipt and inserts
-- a queued one after. Two presses that both read before either inserted both
-- inserted, and two jobs were enqueued for one removal (gate 7's conditional
-- UPDATE still removed it once). This unique index lets one receipt per
-- mapping, natural key and action be `queued`; the door's insert meets it
-- (`ON CONFLICT … DO NOTHING`) and answers as a press of a queued row is
-- answered, enqueuing nothing. A receipt that ended (applied, refused,
-- failed) leaves the index, so the next press queues again, and every ended
-- receipt is kept. A deletion and a move of one row stay two questions
-- (0010), so `action` is in the key. `tenant_id` is not: a mapping belongs to
-- one organisation.
--
-- A database that already holds two queued receipts for one row and action
-- cannot take the index. Such a pair is the race this closes, left behind by
-- a job that never ended its receipt. This file does not choose which of the
-- two to end: it refuses, first, with the count, before it changes anything,
-- and the deploy sheet's read-only read (alpha.32) counts them beforehand.
--
-- Built inside the file's transaction, so not CONCURRENTLY: `apply_receipt` is
-- small (a row per removal a person ordered) and the build holds its SHARE
-- lock for that long. The squawk report says so; the runner's lock timeout
-- bounds the wait.

DO $$
DECLARE
  pairs bigint;
BEGIN
  SELECT count(*) INTO pairs
    FROM (SELECT 1
            FROM public.apply_receipt
           WHERE state = 'queued'
           GROUP BY mapping_id, natural_key_hash, action
          HAVING count(*) > 1) AS twice;
  IF pairs > 0 THEN
    RAISE EXCEPTION
      'ledger 0076 refused, nothing changed: % row(s) hold more than one queued apply_receipt for the same mapping, natural key and action, and the index allows one (workplan 0164 F13). End the extra queued receipts by hand (state ''failed'', finished_at, a reason), then start again.',
      pairs
      USING ERRCODE = 'check_violation';
  END IF;
END
$$;

-- atlas:nolint DS103
ALTER TABLE public.mailbox_mapping DROP COLUMN IF EXISTS allow_apply_deletions;

CREATE UNIQUE INDEX IF NOT EXISTS apply_receipt_one_queued
  ON public.apply_receipt (mapping_id, natural_key_hash, action)
  WHERE state = 'queued';

COMMENT ON INDEX public.apply_receipt_one_queued IS
  'One queued receipt per mapping, natural key and action (workplan 0164 F13, ledger 0076): two presses of one row in the same moment queue one job. The apply doors insert ON CONFLICT DO NOTHING against it and join the receipt already queued.';
