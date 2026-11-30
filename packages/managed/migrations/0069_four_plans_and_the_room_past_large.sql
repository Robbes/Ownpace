-- FOUR PLANS, AND THE ROOM PAST LARGE (workplan 0180 T3, T4; ADR-0014,
-- Amendment 2026-11-30).
--
-- The owner decided on 2026-11-24: there are four plans, Free, Small, Medium
-- and Large. Extra large goes, and past Large the answer is "contact us": the
-- owner quotes it. Large is unchanged (24 migrations at the same time, 6 TB,
-- €40 a month). An organisation that picked Extra large during the Alpha
-- becomes a pick of Large, with the operator's room at 50 migrations at the
-- same time and 15 TB until the end of the Alpha, so nobody loses room they
-- picked. The expected count on live is zero: no pick is taken during the
-- Alpha (409 `nothing_charged_during_the_alpha`).
--
-- This file keeps information. It deletes no row, drops no column and narrows
-- no constraint. Rows that name `xl` in `data_allowance`, `contract_withdrawal`
-- and `credit_draw` stay as they were written, and the CHECKs of managed 0037,
-- 0044, 0049 and 0056 keep accepting `xl`, so history stays readable: every
-- reader of a stored tier id reads `xl` as Large (`tierIdOfRecord`,
-- packages/managed/src/tier-calculator.ts). Nothing writes `xl` any more: each
-- of the four writers takes a plan the code offers, and the code offers four.
-- Narrowing a CHECK to refuse `xl` is therefore not needed for correctness, and
-- is listed in workplan 0180 as a later step.
--
-- ## 1. The room past the plan: one row per organisation
--
-- Built like `grant_link_allowance` (0028). `paths` is how many migrations may
-- run at the same time, `data_gb` the data ceiling in decimal GB (1 TB = 1000
-- GB, ADR-0014's unit). While a row stands, each ceiling is the higher of the
-- plan's and the row's (`ceiling-override.ts`): the room never lowers what an
-- organisation agreed to. `until` ends it by itself, so room cannot outlive its
-- reason by being forgotten; NULL keeps it until it is cleared. `set_by` and
-- `set_at` say who and when, and `note` why.
--
-- The organisation reads its own row: the path ceiling, the question at Start,
-- the data ceiling, the Billing page and the grant-link limit read it under the
-- organisation's own policy. Nothing on the request path writes it: `app_user`
-- is granted SELECT and the rest is revoked, since the schema's default
-- privileges (ledger 0001) would grant it all. The operator writes it over the
-- owner connection (`operator.sh ceilings`), with an audit row in the same
-- transaction, and FORCE holds even that connection to the organisation it
-- names. The purge of a closed organisation deletes the row by `tenant_id` as
-- `ownpace_system` (`PURGED_TABLES`). The tick reads no room: it changes no
-- tier and no price, as the month bills the agreed plan.
--
-- ## 2. The room an Extra large pick gave, until the end of the Alpha
--
-- Written before the picks move, from the rows that still say `xl`. One row per
-- organisation that picked Extra large: 50 at the same time and 15 TB, Extra
-- large's numbers, with no day, because the Alpha has none: the operator
-- clears it when the Alpha ends (docs/ending-the-alpha.md). An organisation
-- whose yes named Extra large (`data_allowance`, a move up) without a pick gets
-- the same, as its yes reads as Large too. The note keeps the former plan and
-- its price, which the moved pick no longer says.
--
-- ## 3. A pick of Extra large becomes a pick of Large
--
-- With UPDATE, never DELETE: the row keeps its id, who picked and when, so the
-- month it counts in is unchanged (`pickedFloorOf`). Its price becomes Large's
-- monthly, €40, the price the list gives the plan it is now: left at Extra
-- large's €80, it would be the latest price agreed for Large and a month would
-- bill Large at €80 (`priceOfTier`, month-invoice.ts). The €80 stays in the
-- note above. `data_allowance` is not moved: a yes is read as Large where it is
-- read, and its row stays the record of what was agreed.

CREATE TABLE IF NOT EXISTS public.ceiling_override (
    tenant_id uuid NOT NULL,
    paths integer NOT NULL,
    data_gb integer NOT NULL,
    until timestamptz,
    set_by text NOT NULL,
    set_at timestamptz NOT NULL DEFAULT now(),
    note text,
    CONSTRAINT ceiling_override_pkey PRIMARY KEY (tenant_id),
    CONSTRAINT ceiling_override_tenant_id_fkey FOREIGN KEY (tenant_id)
      REFERENCES public.tenant(id) ON DELETE CASCADE,
    CONSTRAINT ceiling_override_paths_in_range CHECK (paths BETWEEN 1 AND 1000),
    CONSTRAINT ceiling_override_data_in_range CHECK (data_gb BETWEEN 1 AND 1000000),
    CONSTRAINT ceiling_override_note_short CHECK (note IS NULL OR length(note) <= 200)
);

ALTER TABLE public.ceiling_override ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.ceiling_override FORCE ROW LEVEL SECURITY;

-- NULL-safe, as 0004 made the policies a subject-scoped read runs beside:
-- `''::uuid` raises, and an unset tenant must read as no rows.
DROP POLICY IF EXISTS tenant_isolation ON public.ceiling_override;
CREATE POLICY tenant_isolation ON public.ceiling_override
  USING (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid);

GRANT SELECT ON public.ceiling_override TO app_user;
REVOKE INSERT, UPDATE, DELETE ON public.ceiling_override FROM app_user;

-- The purge deletes an organisation's row by the column it picks it with.
GRANT SELECT (tenant_id), DELETE ON TABLE public.ceiling_override TO ownpace_system;

COMMENT ON TABLE public.ceiling_override IS
  'The room past its plan the operator gives one organisation (workplan 0180 T4, ADR-0014 2026-11-30): migrations at the same time and data in decimal GB, until a day or until cleared. Each ceiling is the higher of the plan''s and this row''s. Written by operator.sh ceilings over the owner connection, and once by this migration for an organisation that picked Extra large during the Alpha.';

INSERT INTO public.ceiling_override (tenant_id, paths, data_gb, until, set_by, note)
SELECT DISTINCT p.tenant_id, 50, 15000, NULL::timestamptz, 'managed migration 0069',
       'was xl until the four plans (2026-11-24): Extra large picked during the Alpha, at €80 a month; now Large, with this room until the end of the Alpha'
  FROM public.tier_pick p
 WHERE p.tier_id = 'xl'
ON CONFLICT (tenant_id) DO NOTHING;

INSERT INTO public.ceiling_override (tenant_id, paths, data_gb, until, set_by, note)
SELECT DISTINCT a.tenant_id, 50, 15000, NULL::timestamptz, 'managed migration 0069',
       'was xl until the four plans (2026-11-24): a yes to Extra large, at €80 a month; now read as Large, with this room until the end of the Alpha'
  FROM public.data_allowance a
 WHERE a.tier_id = 'xl' AND a.kind = 'tier'
ON CONFLICT (tenant_id) DO NOTHING;

UPDATE public.tier_pick
   SET tier_id = 'large', price_eur = 40
 WHERE tier_id = 'xl';
