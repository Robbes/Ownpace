-- The tick reads which orders for old copies go on (workplan 0058 T32; ADR-0030).
--
-- With one press somebody has the old copies of all files that moved removed. It
-- is an order, kept beside the migration's cursors, and the passes carry it out:
-- each gives it a quarter of an hour. Where that was too short the next pass is
-- to follow at once, and not when the schedule says so. The sync tick starts the
-- passes, and it runs as `ownpace_system` (managed 0033), which reads of the
-- cursors only the column that the purge picks rows with, `tenant_id`.
--
-- ## One row of a migration, and no other
--
-- As with an order to start over (0085): a grant on the table would be on every
-- row of it, for the role reads past row security, and a cursor's key is the path
-- of a folder. So it gets a view, and the table's own grant stays as it was. A
-- view reads with the rights of its owner.
--
-- ## What the role reads there
--
-- Of each migration that had such an order: which organisation and which
-- migration, and in `cursor_value` how far a pass is with it: of which order, by
-- its moment; how many old copies went, and how many stay and by which refusal;
-- when a round had no time left, and when and why it ended. A file is in there by
-- its key alone, which is a hash: the last one that was asked about, and the few
-- that are going. NO NAME AND NO PATH.
--
-- It writes nothing, and the view is nobody else's: the schema's default
-- privileges (ledger 0001) hand `app_user` all four on any view that is created
-- here, and this one reads past row security. So they are taken back.

CREATE VIEW public.old_copies_under_way WITH (security_barrier = true) AS
  SELECT c.tenant_id, c.mapping_id, c.cursor_value
    FROM public.cursor c
   WHERE c.folder_path = E'\x01old-copies-removed';

REVOKE ALL ON public.old_copies_under_way FROM PUBLIC, app_user;
GRANT SELECT ON public.old_copies_under_way TO ownpace_system;

COMMENT ON VIEW public.old_copies_under_way IS
  'What the sync tick reads of an order for old copies (workplan 0058 T32): of each migration that had one, how far a pass is with it, in numbers, moments, codes and the hashes of files. No name and no path. Read by ownpace_system and by nobody else.';
