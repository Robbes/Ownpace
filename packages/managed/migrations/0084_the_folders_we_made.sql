-- THE FOLDERS WE MADE, FOR THE PURGE (2027-01-02; workplan 0190 T2; ledger 0084).
--
-- The ledger's `place_made` holds the names of folders and calendars that a
-- migration made in somebody's new account. Closing an organisation deletes them
-- (`PURGED_TABLES`, `packages/managed/src/offboarding.ts`), as `ownpace_system`,
-- which names the organisation in every statement: SELECT (tenant_id) and
-- DELETE, as for `address_change` (managed 0063). It reads no name.
--
-- No other job of that role asks for the table, and retention prunes none of it:
-- a row is of use for as long as its migration is there, and goes with it.

GRANT SELECT (tenant_id), DELETE ON TABLE public.place_made TO ownpace_system;
