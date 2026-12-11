-- THE PLANS' CHECKS REFUSE EXTRA LARGE (workplan 0180 L1; the owner's "1 yes"
-- of 2026-12-06, alpha.32's one-way batch with ledger 0076).
--
-- Since the four plans (0069, 2026-11-30) nothing writes `xl`: each writer
-- takes a plan the code offers, and the code offers four. 0069 left the CHECKs
-- of the four tables that store a plan accepting `xl`, so that history stayed
-- readable, and named narrowing them a later step, once an operator's read of
-- live and of a copy showed no row holds it. This is that step, in alpha.32:
--
--   data_allowance_tier_check       (0037)  small, medium, large
--   tier_pick_tier_check            (0044)  free, small, medium, large
--   contract_withdrawal_tier_check  (0049)  small, medium, large
--   credit_draw_tier_check          (0056)  small, medium, large
--
-- ## A row that still holds `xl`: refused first, nothing changed
--
-- This file deletes and moves no row. If any of the four tables holds a row
-- whose plan is `xl`, the first statement refuses the file with the count per
-- table, before any constraint is touched, and the runner rolls the file back
-- (one transaction per file), so the database stays as alpha.31 left it and
-- the API does not start on alpha.32. That is the answer the deploy sheet's
-- read-only read gives beforehand. What such a row should become is the
-- owner's to decide (0069 kept a yes of Extra large as written, on purpose),
-- not this file's.
--
-- ## Each CHECK replaced, never dropped and left
--
-- Each constraint is dropped and added again under the same name, in the
-- file's transaction, so no moment exists in which a table takes any plan.
-- Adding a CHECK reads the table once under its ACCESS EXCLUSIVE lock; these
-- four tables hold a row per yes, pick, withdrawal or year's month, a few per
-- organisation, so the read is short, and the runner's lock timeout bounds
-- the wait. `NOT VALID` and a later `VALIDATE` would only matter for a large
-- table, and inside one transaction they take the same lock.
--
-- The readers keep reading a stored `xl` as Large (`tierIdOfRecord`,
-- packages/managed/src/tier-calculator.ts): a copy restored from before this
-- file may still hold one. The appliance applies no managed migration and has
-- none of these tables.

DO $$
DECLARE
  in_allowance bigint;
  in_pick bigint;
  in_withdrawal bigint;
  in_draw bigint;
BEGIN
  SELECT count(*) INTO in_allowance FROM public.data_allowance WHERE tier_id = 'xl';
  SELECT count(*) INTO in_pick FROM public.tier_pick WHERE tier_id = 'xl';
  SELECT count(*) INTO in_withdrawal FROM public.contract_withdrawal WHERE tier_id = 'xl';
  SELECT count(*) INTO in_draw FROM public.credit_draw WHERE tier_id = 'xl';
  IF in_allowance + in_pick + in_withdrawal + in_draw > 0 THEN
    RAISE EXCEPTION
      'managed 0071 refused, nothing changed: rows still hold the plan xl (data_allowance %, tier_pick %, contract_withdrawal %, credit_draw %), and the CHECKs it narrows would refuse them (workplan 0180 L1). The owner decides what those rows become; then start again.',
      in_allowance, in_pick, in_withdrawal, in_draw
      USING ERRCODE = 'check_violation';
  END IF;
END
$$;

ALTER TABLE public.data_allowance DROP CONSTRAINT data_allowance_tier_check;
ALTER TABLE public.data_allowance
  ADD CONSTRAINT data_allowance_tier_check CHECK (tier_id IN ('small', 'medium', 'large'));

ALTER TABLE public.tier_pick DROP CONSTRAINT tier_pick_tier_check;
ALTER TABLE public.tier_pick
  ADD CONSTRAINT tier_pick_tier_check CHECK (tier_id IN ('free', 'small', 'medium', 'large'));

ALTER TABLE public.contract_withdrawal DROP CONSTRAINT contract_withdrawal_tier_check;
ALTER TABLE public.contract_withdrawal
  ADD CONSTRAINT contract_withdrawal_tier_check CHECK (tier_id IN ('small', 'medium', 'large'));

ALTER TABLE public.credit_draw DROP CONSTRAINT credit_draw_tier_check;
ALTER TABLE public.credit_draw
  ADD CONSTRAINT credit_draw_tier_check CHECK (tier_id IN ('small', 'medium', 'large'));
