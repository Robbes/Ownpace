-- A LIST OF WHO WRITES, MADE FROM AN ACCOUNT (ADR-0056 and its amendment log;
-- workplan 0188 §12; migration 0078 made the three tables).
--
-- A list hung on a migration: one row per migration, keyed by its id. The
-- owner, on first using it (2026-12-26): *"I want to use this new features
-- after a mailbox was added as an account. So, even before it was added
-- within a migration."* An account that is in no migration has no migration's
-- id to hang a list on, so the key is given a name of its own and a second
-- thing it can be.
--
-- ## What a list hangs on
--
-- `anchor_id` is the key from here on, as `mapping_id` was until now. It is a
-- NEW column, in `correspondent_list` and in `correspondent`, filled from
-- `mapping_id` for every row there is. It is the id of ONE of two rows, and
-- the list's row says which:
--
--   - `mapping_id`: a migration (`mailbox_mapping`). Every list made before
--     this migration, and every list of the self-host appliance, which has no
--     accounts apart from its migrations.
--   - `connection_id`: an account (`connection`) that is in no migration of
--     mail, on managed.
--
-- Exactly one is set, and `anchor_id` is that one (the CHECK). Each keeps
-- its own ON DELETE CASCADE, so a list still goes with its migration, and a
-- list made from an account goes with the account.
--
-- ## A list that moves into a migration
--
-- When an account with a list is put into a migration, its list becomes that
-- migration's: the row's `connection_id` is emptied, its `mapping_id` set,
-- and `anchor_id` follows. The senders must follow in the same statement, so
-- their key to the list is ON UPDATE CASCADE from here on. What the person
-- marked hangs on the sender's own id, which does not move.
--
-- ## Only adding (ADR-0017: expand, then contract)
--
-- No column is renamed and none is dropped: a rename is a drop to a build
-- that still reads the old name, and the lint of both chains refuses one.
-- So `anchor_id` is added beside `mapping_id` and filled from it, and the
-- keys move onto it:
--
--   - in `correspondent_list`, `mapping_id` stays what it was, the migration
--     a list is of, and may now be empty (a list made from an account);
--   - in `correspondent`, `mapping_id` is NOT READ AND NOT WRITTEN any more:
--     a sender is on its list by `anchor_id`. The column stays, empty for
--     every sender found from here on, until a later migration of its own
--     drops it once no build that reads it can run.
--
-- Nothing is deleted and no row is lost: the two UPDATEs copy each existing
-- key, which is what `anchor_id` is for a migration's list. Run by the owner
-- of the tables, as every migration is, so row security does not hide a row
-- from them (`migrate.ts`). Three tables that hold a row per mailbox and per
-- sender of a feature behind a switch: small, and rewritten in a moment.
--
-- The system role's grants for the nightly clean-up are the managed chain's
-- (managed 0080).

-- The list's own key, and the account a list can be made from.
ALTER TABLE public.correspondent_list ADD COLUMN anchor_id uuid;
ALTER TABLE public.correspondent_list ADD COLUMN connection_id uuid;
UPDATE public.correspondent_list SET anchor_id = mapping_id;

ALTER TABLE public.correspondent ADD COLUMN anchor_id uuid;
UPDATE public.correspondent SET anchor_id = mapping_id;

-- The keys move from `mapping_id` onto `anchor_id`: the senders' key to their
-- list first, since it stands on the list's primary key.
ALTER TABLE public.correspondent DROP CONSTRAINT correspondent_list_fkey;
ALTER TABLE public.correspondent DROP CONSTRAINT correspondent_sender_key_key;
ALTER TABLE public.correspondent_list DROP CONSTRAINT correspondent_list_pkey;

ALTER TABLE public.correspondent_list ALTER COLUMN anchor_id SET NOT NULL;
ALTER TABLE public.correspondent_list
  ADD CONSTRAINT correspondent_list_pkey PRIMARY KEY (tenant_id, anchor_id);
-- A list made from an account is of no migration.
ALTER TABLE public.correspondent_list ALTER COLUMN mapping_id DROP NOT NULL;

ALTER TABLE public.correspondent ALTER COLUMN anchor_id SET NOT NULL;
-- Not written any more (above).
ALTER TABLE public.correspondent ALTER COLUMN mapping_id DROP NOT NULL;
ALTER TABLE public.correspondent
  ADD CONSTRAINT correspondent_sender_key_key UNIQUE (tenant_id, anchor_id, sender_key);
-- The senders follow a list that moves into a migration.
ALTER TABLE public.correspondent
  ADD CONSTRAINT correspondent_list_fkey FOREIGN KEY (tenant_id, anchor_id)
    REFERENCES public.correspondent_list(tenant_id, anchor_id) ON UPDATE CASCADE ON DELETE CASCADE;

-- A list made from an account goes with the account, as a migration's goes
-- with its migration (`correspondent_list_mapping_id_fkey`, which stays).
ALTER TABLE public.correspondent_list
  ADD CONSTRAINT correspondent_list_connection_id_fkey FOREIGN KEY (connection_id)
    REFERENCES public.connection(id) ON DELETE CASCADE;
-- One of the two, and the key is that one.
ALTER TABLE public.correspondent_list
  ADD CONSTRAINT correspondent_list_anchor_check
    CHECK ((((mapping_id IS NULL) <> (connection_id IS NULL))
      AND (anchor_id = COALESCE(mapping_id, connection_id))));

-- An account's lists are found by the account (the first door, the clean-up).
CREATE INDEX correspondent_list_connection_idx
  ON public.correspondent_list USING btree (connection_id) WHERE (connection_id IS NOT NULL);

COMMENT ON TABLE public.correspondent_list IS
  'The list of who writes to one mailbox, and the person''s yes to it (ADR-0056; workplan 0188 §8.3, §12). One row per mailbox: a migration''s (mapping_id) or, on managed, an account''s that is in no migration of mail (connection_id). No header line is read for the list while there is no row; deleting it takes the yes back and deletes the senders and what was marked for them.';
COMMENT ON COLUMN public.correspondent_list.anchor_id IS
  'What the list hangs on, and its key: the id of its migration (mapping_id) or of its account (connection_id), whichever is set. Never both.';
COMMENT ON COLUMN public.correspondent_list.mapping_id IS
  'The migration this list is of, or NULL for a list made from an account. Deleting the migration deletes the list.';
COMMENT ON COLUMN public.correspondent_list.connection_id IS
  'The account this list was made from while it was in no migration of mail, or NULL for a migration''s list. Deleting the account deletes the list. Emptied when the list moves into a migration of that account.';
COMMENT ON COLUMN public.correspondent.anchor_id IS
  'The list this sender is on, by the list''s own key (correspondent_list.anchor_id). It follows a list that moves into a migration.';
COMMENT ON COLUMN public.correspondent.mapping_id IS
  'Not read and not written since ledger 0079: a sender is on its list by anchor_id. Empty for every sender found since; kept until a later migration drops it (ADR-0017: expand, then contract).';
