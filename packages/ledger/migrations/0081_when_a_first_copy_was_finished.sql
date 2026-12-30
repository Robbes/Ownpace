-- WHEN A FIRST COPY WAS FINISHED (2026-12-30; workplan 0157 T7, workplan 0189
-- T21).
--
-- `completed_at` says when a pass over a data type last reached the end.
-- `markCompleted` writes it after every such pass, and the screens show it as
-- the last sync. The managed edition's automatic cadence read it as something
-- else: as the moment the first copy finished, from which it counts 14 days
-- to look every 6 hours and 30 to look once a day (the owner, 2026-10-05).
-- Each hourly pass that got through set that count back to nothing, so
-- neither step ever came, and the mail that says one never went.
--
-- `first_completed_at` is the moment that was meant: the end of the first pass
-- that reached the end, and no later pass moves it. *Copy everything* opens a
-- first copy again (`reopenFirstCopy`), and then the pass that finishes it is
-- the first.
--
-- ## No row is filled in here
--
-- A row from before this file keeps NULL until its next pass gets through.
-- That pass writes the end it finds on the row, the last one an older build
-- kept, and not its own. When the first copy really finished is nowhere on
-- record any more, so for a migration that already ran the days count from
-- about when it takes this build. A reader takes `completed_at` where this is
-- NULL, so it never reads as unfinished what the row says is finished.
--
-- A build from before this file runs on this schema too (ADR-0017), and it
-- writes `completed_at` without knowing this column. What it leaves is one of
-- the two rows above. The one it cannot leave right is a first copy it opened
-- again, with an older moment still here: so the writer goes by
-- `completed_at`, and a pass that finishes a row without one is the first,
-- whatever this column says.
--
-- No personal data: a moment. It goes with its migration when that is
-- deleted, and with the organisation at erasure.
--
-- Only adding (ADR-0017): one nullable column, which PostgreSQL adds without
-- rewriting the table.

ALTER TABLE public.migration_status ADD COLUMN IF NOT EXISTS first_completed_at timestamptz;

COMMENT ON COLUMN public.migration_status.first_completed_at IS
  'When a pass over this data type first reached the end: its first copy finished (workplan 0157 T7). No later pass moves it; completed_at beside it is the last one. Emptied when Copy everything opens the first copy again. NULL with a completed_at: a row from before this column, whose next completed pass fills it in.';
