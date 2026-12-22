-- THE AUDIT LOG ONLY GROWS, ON THE REQUEST PATH (0006 §AF, question 11: an
-- outside, read-only check of 2026-12-22, and its proposal for alpha.39).
--
-- The baseline (0001) gave `app_user` all four privileges on `audit_log`, the
-- default it gives every table, and its row security has a policy for DELETE.
-- No code changes or removes an audit row on the request path: rows are written
-- by INSERT, the purge of a closed organisation deletes its rows as the system
-- role (managed 0033, `PURGED_TABLES`), and retention does not prune this table
-- (`retention.ts`). So the request path keeps what it uses, SELECT and INSERT
-- under its organisation's row security, and a session can no longer change or
-- remove what the log says it did. The system role and the owner are untouched.
--
-- Like every file in either chain, this makes the deploy that takes it one-way
-- by `deploy-live.sh`'s rule.

REVOKE UPDATE, DELETE ON TABLE public.audit_log FROM app_user;
