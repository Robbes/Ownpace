-- A MAIL IN TWO FOLDERS (2026-12-31; workplan 0092 T13).
--
-- A mail server keeps a message once for every folder it lies in. One that
-- somebody sent to themselves lies in *Inbox* and in *Sent*, with the same
-- Message-ID in both. The ledger has one row per Message-ID, so the message was
-- copied into the first folder only, and the second was put on record as if the
-- message had moved there. Nobody had moved it, and the count of what was found
-- was never reached by what was copied.
--
-- `place_of` makes room for the second copy without touching the rule that an
-- item has one row (ADR-0020). The first folder keeps the row it always had. A
-- further folder gets a row of its own, under a key made of the item's own key
-- and the folder, and `place_of` holds the item's own key: which item this is a
-- further place of. NULL for every row that is not one, which is every row
-- written before this file.
--
-- ## No row is filled in here
--
-- What was copied into one folder stays so until a pass reads the second one
-- again.
--
-- A build from before this file runs on this schema too (ADR-0017). It writes no
-- such row, and reads one as an item like any other, by its own key.
--
-- No personal data: a hash, as `natural_key_hash` beside it is. It goes with its
-- row.
--
-- Only adding (ADR-0017): one nullable column, which PostgreSQL adds without
-- rewriting the table, and an index on the rows that have it.

ALTER TABLE public.item ADD COLUMN IF NOT EXISTS place_of text;

COMMENT ON COLUMN public.item.place_of IS
  'For a mail that lies in more than one folder of the old account: the natural_key_hash of the row of its first folder (workplan 0092 T13). This row is its copy in a further folder. NULL for every other row.';

CREATE INDEX IF NOT EXISTS ix_item_place_of
  ON public.item (tenant_id, mapping_id, domain, place_of)
  WHERE place_of IS NOT NULL;
