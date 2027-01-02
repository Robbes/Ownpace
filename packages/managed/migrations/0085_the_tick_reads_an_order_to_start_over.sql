-- The tick reads an order to start over (workplan 0190 T5; ADR-0024, amended
-- 2027-01-02).
--
-- Somebody can have a migration start over: what it copied is counted, and once
-- they confirmed that, removed. Both are done by runs on the passes' own queue,
-- and the sync tick starts those. An order is kept beside the migration's
-- cursors, and the tick runs as `ownpace_system` (managed 0033), which reads of
-- that table only the column that the purge picks rows with, `tenant_id`.
--
-- It now reads, of the rows, which migration each is of, under which key it
-- stands, and what it says. The tick asks for three keys by their name, and for
-- no folder's cursor (`orders-to-start-over.ts`). A column grant cannot say
-- that, so the role could read where each folder's listing ended, and the
-- folder's path. It reads each account's own rows already (0033), and it still
-- writes nothing here.
--
-- Added to the grant of 0033; nothing is taken away. Granted again whatever was
-- there, so running this twice changes nothing.

GRANT SELECT (tenant_id, mapping_id, folder_path, cursor_value) ON TABLE public.cursor TO ownpace_system;
