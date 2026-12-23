-- A RECEIPT KEPT AS IT WAS WRITTEN (0006 §AF, question 6: an outside,
-- read-only check of 2026-12-22, and its proposal for alpha.39).
--
-- `erasure_record` is the evidence that an organisation asked to be erased,
-- when, under what promise, and what the purge removed and kept. 0001 revoked
-- DELETE from `app_user`, so the request path could not remove a receipt, but
-- left it UPDATE in every column: it could rewrite the window promised, the
-- date of the purge or the counts it recorded.
--
-- ## Two writers, and each keeps what it writes
--
-- - A reopen (`reopenTenant`, on the request path) records the withdrawal of
--   a request that stands: `withdrawn_at`, and nothing else (managed 0070).
--   That column alone is granted back to `app_user`.
-- - The purge, as the system role, completes the receipt: `purged_at`, the
--   retained invoices and their numbers, the counts and the revocations, in
--   one UPDATE of a row whose `purged_at` is NULL. Its column grants (managed
--   0033 and 0054) are unchanged.
--
-- ## And none after the purge, whoever asks
--
-- A completed receipt is the record of an erasure that happened: nothing
-- writes it again, so the trigger refuses any UPDATE of a row whose
-- `purged_at` is set, the owner's included. The purge's own UPDATE meets a
-- row it has not completed yet, and passes.
--
-- Like every file in either chain, this makes the deploy that takes it one-way
-- by `deploy-live.sh`'s rule.

REVOKE UPDATE ON TABLE public.erasure_record FROM app_user;
GRANT UPDATE (withdrawn_at) ON TABLE public.erasure_record TO app_user;

CREATE OR REPLACE FUNCTION public.erasure_record_kept_as_written()
  RETURNS trigger
  LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.purged_at IS NOT NULL THEN
    RAISE EXCEPTION
      'erasure_record % was completed at % and is kept as it was written (managed 0074)',
      OLD.id, OLD.purged_at
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS erasure_record_kept_as_written ON public.erasure_record;
CREATE TRIGGER erasure_record_kept_as_written
  BEFORE UPDATE ON public.erasure_record
  FOR EACH ROW EXECUTE FUNCTION public.erasure_record_kept_as_written();

COMMENT ON TRIGGER erasure_record_kept_as_written ON public.erasure_record IS
  'A completed receipt (purged_at set) is kept as the purge wrote it: no UPDATE, by any role (managed 0074; 0006 §AF, question 6).';
