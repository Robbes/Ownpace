-- WHERE AN ITEM THAT MOVED IS NOW (2026-12-31; workplan 0092 T15).
--
-- An appointment that its owner moves to another calendar keeps its UID, and
-- its copy stays in the calendar it was copied to: where a copy stands is for
-- its owner to say. The row keeps the source's handle of the calendar it was
-- copied from. So nothing the source said of the appointment after that could
-- be matched to it. One set an hour later kept its old hour in the new account,
-- and one that was called off stayed there with nothing said.
--
-- `moved_ref` is the source's own handle for the item in the collection it
-- moved to, beside `moved_to_collection`. What is listed under it is this item,
-- and what the source reports as removed under it is this item too. NULL where
-- nothing moved, and where a move was told that nobody could be sure of.
--
-- ## No row is filled in here
--
-- A row whose item moved before this file gets it when a pass lists the item
-- where it went, and can tell that it left the first place.
--
-- A build from before this file runs on this schema too (ADR-0017): it neither
-- reads nor writes the column.
--
-- No personal data: an address of an object at the old account, as
-- `source_ref_href` beside it is. It goes with its row.
--
-- Only adding (ADR-0017): one nullable column, which PostgreSQL adds without
-- rewriting the table, and an index on the rows that have it.

ALTER TABLE public.item ADD COLUMN IF NOT EXISTS moved_ref text;

COMMENT ON COLUMN public.item.moved_ref IS
  'The source''s own handle for an item in the collection it moved to under the same key (workplan 0092 T15), beside moved_to_collection. NULL where nothing moved, or where nobody could be sure.';

CREATE INDEX IF NOT EXISTS ix_item_moved_ref
  ON public.item (tenant_id, mapping_id, domain, moved_ref)
  WHERE moved_ref IS NOT NULL;
