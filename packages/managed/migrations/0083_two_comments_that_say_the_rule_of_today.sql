-- TWO COMMENTS THAT SAY THE RULE OF TODAY (workplan 0189 T21).
--
-- Two tables of the billing said a rule that has changed since their files ran.
-- Nothing reads a comment. A person does, who opens the database to see what a
-- number means:
--
--  - `ceiling_override` (0069) said *decimal GB*. Since 2026-12-29 one GB is
--    1,024 MB in every size the product says, the operator's room included (the
--    owner: "use the same: 1,024 MB is 1 GB");
--  - `tier_pick` (0044) said that a month bills at least the pick standing when
--    it began. Since 2026-12-29 that holds for a month in which a migration
--    ran. In one in which none did the pick rests, but for what a year paid
--    ahead keeps of it (`keptForAYear`, `tier-pick.ts`).
--
-- No table, column, row or grant changes.

COMMENT ON TABLE public.ceiling_override IS
  'The room past its plan the operator gives one organisation (workplan 0180 T4, ADR-0014 2026-11-30): migrations at the same time and data in GB of 1,024 MB, until a day or until cleared. Each ceiling is the higher of the plan''s and this row''s. Written by operator.sh ceilings over the owner connection, and once by migration 0069 for an organisation that picked Extra large during the Alpha.';

COMMENT ON TABLE public.tier_pick IS
  'Each tier a person picked (workplan 0157 T6, ADR-0014 2026-10-04, evening, and 2026-12-29): a month in which a migration ran bills at least the pick standing when it began and every pick made during it, so a raise counts at once and a lower pick from the next month. In a month in which none ran the pick rests, but for what a year paid ahead keeps of it. Free is no floor. Append-only.';
