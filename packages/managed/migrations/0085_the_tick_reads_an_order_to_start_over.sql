-- The tick reads an order to start over (workplan 0190 T5; ADR-0024, amended
-- 2027-01-02).
--
-- Somebody can have a migration start over: what it copied is counted, and once
-- they confirmed that, removed. Both are done by runs on the passes' own queue,
-- and the sync tick starts those. An order is kept beside the migration's
-- cursors, and the tick runs as `ownpace_system` (managed 0033), which reads of
-- that table only the column that the purge picks rows with, `tenant_id`.
--
-- ## Three rows of a migration, and no others
--
-- A grant on the table would be on every row of it, for the role reads past row
-- security: where each folder's listing ended, and the folders' paths with it.
-- So the role gets this view, and the table's own grant stays as 0033 made it.
-- A view reads with the rights of its owner, as every support view does (0009).
--
-- ## What the role reads there
--
-- Of each migration that has an order: which organisation and which migration,
-- and in `cursor_value`
--
--  - what was ordered: when, for which kinds of data, when it was confirmed and
--    with what number, how many things are shared there and with how many people,
--    when it was stopped and why, and when somebody answered about the empty
--    folders at its end, and which of them may go, by their number in the list
--    that the page asked about;
--  - what was counted, and how far the removal is: of each kind how many go and
--    how many of those to a bin, how many are gone or stay and for which reason,
--    how many bytes those were, how many an order before this one took out, and
--    which round this is; how many folders, calendars and lists went, and how
--    many empty ones are left; how many runs had no answer; and when and why it
--    ended.
--
-- An item is in there by its key alone, which is a hash: the last one that was
-- asked about, the one that is being removed, and the first signs of those that
-- stay or were gone. NO NAME, NO SUBJECT, NO PATH AND NO ADDRESS: those are kept
-- under another key (`START_OVER_NAMES_KEY`), which is not in the view.
--
-- It writes nothing: SELECT and nothing else. And the view is nobody else's. The
-- schema's default privileges (ledger 0001) hand `app_user` all four on any view
-- that is created here, and this one reads past row security. So they are taken
-- back. `security_barrier`, so that no condition of a query is asked of a row
-- that the view leaves out.

CREATE VIEW public.order_to_start_over WITH (security_barrier = true) AS
  SELECT c.tenant_id, c.mapping_id, c.folder_path, c.cursor_value
    FROM public.cursor c
   WHERE c.folder_path IN (E'\x01start-over-ordered', E'\x01start-over-counted', E'\x01start-over-removed');

REVOKE ALL ON public.order_to_start_over FROM PUBLIC, app_user;
GRANT SELECT ON public.order_to_start_over TO ownpace_system;

COMMENT ON VIEW public.order_to_start_over IS
  'What the sync tick reads of an order to start over (workplan 0190 T5): of each migration that has one, what was ordered, what was counted and how far the removal is, in numbers, kinds, moments and the hashes of items. No name, no subject, no path and no address. Read by ownpace_system and by nobody else.';
