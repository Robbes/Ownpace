-- A LIST OF WHO WRITES, MADE FROM AN ACCOUNT: WHAT THE SYSTEM ROLE READS OF IT
-- (ADR-0056 and its amendment log; workplan 0188 §12; ledger 0079).
--
-- Ledger 0079 gave a list a key of its own, `anchor_id`, and two things it
-- can hang on: a migration (`mapping_id`) or an account (`connection_id`).
-- The nightly retention deletes by both now (`pruneCorrespondentLists`,
-- `@openmig/ledger`):
--
--   - a migration's list, 90 days after its mail migration finished, joined
--     to `path_lifecycle` by `mapping_id`, as before;
--   - an account's list, 90 days after its yes: `connection_id` says that it
--     is one, and `consented_at` when the yes was given.
--
-- It still reads no sender: the senders go by the cascade.
--
-- WHY EVERY COLUMN IS NAMED AGAIN. Managed 0079 granted SELECT on
-- `mapping_id`. On a database that had 0079 before the ledger's rename, that
-- grant is now on `anchor_id` (a grant stays with its column). On a database
-- made from nothing, the ledger's chain is applied first, so 0079 granted it
-- on the new `mapping_id`. Naming all of them here leaves both with the same
-- grants, whichever way they came.

GRANT SELECT (tenant_id, anchor_id, mapping_id, connection_id, consented_at)
  ON TABLE public.correspondent_list TO ownpace_system;
