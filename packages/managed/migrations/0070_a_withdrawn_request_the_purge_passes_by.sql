-- A WITHDRAWN REQUEST THE PURGE PASSES BY (0006 §X: an outside, read-only
-- check of 2026-12-01, RSK-01 F11; the owner decided on 2026-12-01 that it
-- may take a managed migration).
--
-- Closing an organisation writes an `erasure_record` (0001): the request, the
-- window it was given and the dates that window promised. Reopening the
-- organisation while the window is open withdraws the request, and until this
-- file the reopen said so by overwriting `window_days` with -1. The window the
-- close had promised was lost from the record, and -1 was a mark nothing else
-- read: the purge completes every record of the organisation it erases that is
-- not completed yet (`purged_at IS NULL`). So a close, a reopen, a second close
-- and the purge completed the withdrawn request as well: two completed records
-- for one erasure, each naming the same kept invoices and numbers, which the
-- operator's lists of what an erasure kept (0011, 0054) then showed twice.
--
-- ## What this adds
--
-- `withdrawn_at`: when the request was withdrawn. NULL is a request that
-- stands. A reopen sets it on the organisation's records that stand and are
-- not completed, and leaves `window_days` as the close promised it; the purge
-- completes only a record that stands (`packages/managed/src/offboarding.ts`).
-- A time and a number of days: no personal data.
--
-- ## A request withdrawn before this file
--
-- Keeps its -1 and gets no time: nothing recorded when it was withdrawn, and a
-- time written now would be one nobody saw. The reopen and the purge read -1
-- as withdrawn too, so such a record is neither given a time later nor
-- completed. This file changes no row.
--
-- ## Who reads it
--
-- The purge runs as the tasks' system role, `ownpace_system` (0033), and its
-- statement now picks the record by `withdrawn_at` and `window_days`, so the
-- role may read those two columns, beside `tenant_ref` and `purged_at`. It
-- writes neither. The reopen runs as `app_user`, whose UPDATE on the whole
-- table (0001) covers the new column. The appliance applies no managed
-- migration and has no such table.

ALTER TABLE public.erasure_record
    ADD COLUMN IF NOT EXISTS withdrawn_at timestamp with time zone;

COMMENT ON COLUMN public.erasure_record.withdrawn_at IS
  'When the request was withdrawn: the organisation was reopened while its window was open (0006 §X, RSK-01 F11). NULL: the request stands. The purge completes only a record whose request stands. A request withdrawn before managed 0070 has NULL here and -1 in window_days, the mark a reopen wrote then.';

COMMENT ON COLUMN public.erasure_record.window_days IS
  'The window the close promised, in days; a withdrawal (withdrawn_at) leaves it as promised. -1 only on a request withdrawn before managed 0070, when a reopen overwrote the window to mark it.';

GRANT SELECT (window_days, withdrawn_at) ON TABLE public.erasure_record TO ownpace_system;
