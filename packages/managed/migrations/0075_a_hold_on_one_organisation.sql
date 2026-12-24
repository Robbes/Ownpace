-- A HOLD ON ONE ORGANISATION (workplan 0143 T2d; the plan's §3).
--
-- 0023's hold is platform-wide, and said so: "A per-tenant hold is a different
-- feature (it would need to say WHICH customer and why, and would arrive on a
-- screen beside a platform one), and nothing here forecloses it." This is that
-- feature. When one organisation's migrations have to stop, because of a
-- tester's report or a mistake of ours that touches their data alone, everybody
-- else goes on. Until now it took statements by hand, as the owner of live's
-- database (`docs/incident-runbook.md`).
--
-- ## A log, not a switch, as 0023's
--
-- Rows accumulate: `started_at`, and `ended_at` when the hold is lifted. The
-- OPEN hold is the row with `ended_at IS NULL`, and the partial unique index
-- allows one per organisation. "When was this organisation stopped, by whom,
-- and what did we tell them" is asked afterwards.
--
-- Nothing of the organisation itself changes: `tenant.status` stays `active`
-- and each migration keeps its own status. So a lift puts nothing back; the
-- next tick finds everything as it was.
--
-- ## Who reads it
--
-- The organisation, its own OPEN hold: the sentence explains their screen, the
-- doors that start work refuse with it, and a pass that is copying asks for it
-- (`readOrganisationHold`). An operator reads every row, open and closed. The
-- sync tick and the two nightly jobs that read each organisation's accounts
-- ask which organisations are held, as `ownpace_system`, which reads past row
-- security: the columns that say so, and never the sentence or who wrote it.
--
-- ## Who writes it
--
-- An appointed operator, in the organisation's scope and in their own name,
-- and the database says so itself, as 0062 does for a test organisation: the
-- policies ask `platform_operator` about `app.current_user`. An `app_user`
-- that is no operator writes nothing here, whatever the API does.
--
-- A hold is written twice, and only so: it begins, and it ends. The two
-- columns that end it are the only ones `app_user` may update, on a row that is
-- still open, and the update must end it. What it said, since when and by whom
-- stays as it was written. It is deleted with its organisation, by the purge
-- (`PURGED_TABLES` in offboarding.ts), and by nobody else.
--
-- ## The view
--
-- `support_tenants` gains two columns, appended, because `CREATE OR REPLACE
-- VIEW` may add columns at the end and never reorder them (0010's rule):
-- since when the organisation is held, and what its members read. Both are NULL
-- while it is not. Written out in full with the `platform_operator` predicate,
-- as every support view is (`support-views.unit.test.ts`); it keeps its grants.
--
-- Like every file in either chain, this makes the deploy that takes it one-way
-- by `deploy-live.sh`'s rule.

CREATE TABLE IF NOT EXISTS public.organisation_hold (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES public.tenant(id) ON DELETE CASCADE,
    started_at timestamptz NOT NULL DEFAULT now(),
    -- NULL means the hold is still on. Set when it is lifted; never unset.
    ended_at timestamptz,
    -- The operator's own words, shown VERBATIM to the organisation's members.
    -- Optional: the screen and the doors carry a default sentence.
    message text,
    -- The OIDC subject that started it, and the one that ended it
    -- (`platform_operator.user_id`).
    started_by text NOT NULL,
    ended_by text,
    CONSTRAINT organisation_hold_pkey PRIMARY KEY (id),
    -- A hold cannot end before it began, and an ended one says who ended it.
    CONSTRAINT organisation_hold_ends_after_start CHECK (ended_at IS NULL OR ended_at >= started_at),
    CONSTRAINT organisation_hold_ended_by_somebody CHECK ((ended_at IS NULL) = (ended_by IS NULL))
);

-- At most one hold open per organisation. It is also the index every reader of
-- the open hold uses.
CREATE UNIQUE INDEX IF NOT EXISTS organisation_hold_one_open
    ON public.organisation_hold (tenant_id)
    WHERE ended_at IS NULL;

-- The purge deletes an organisation's rows by this column, open or ended.
CREATE INDEX IF NOT EXISTS ix_organisation_hold_tenant ON public.organisation_hold (tenant_id);

ALTER TABLE public.organisation_hold ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.organisation_hold FORCE ROW LEVEL SECURITY;

-- NULL-safe, as 0004 made the policies: an unset tenant reads as no rows.
DROP POLICY IF EXISTS tenant_reads_its_open_hold ON public.organisation_hold;
CREATE POLICY tenant_reads_its_open_hold ON public.organisation_hold FOR SELECT
    USING (
      ended_at IS NULL
      AND tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid
    );

-- An operator sees every hold, open and closed. The lift needs it too: an
-- UPDATE that names a column is checked against the SELECT policies with the
-- row as it becomes, and a lifted hold is no longer an open one.
DROP POLICY IF EXISTS operator_reads_every_organisations_hold ON public.organisation_hold;
CREATE POLICY operator_reads_every_organisations_hold ON public.organisation_hold FOR SELECT
    USING (EXISTS (
      SELECT 1 FROM public.platform_operator
       WHERE user_id = current_setting('app.current_user'::text, true)
    ));

DROP POLICY IF EXISTS operator_holds_an_organisation ON public.organisation_hold;
CREATE POLICY operator_holds_an_organisation ON public.organisation_hold FOR INSERT
    WITH CHECK (
      tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid
      AND started_by = current_setting('app.current_user'::text, true)
      AND ended_at IS NULL
      AND EXISTS (
        SELECT 1 FROM public.platform_operator
         WHERE user_id = current_setting('app.current_user'::text, true)
      )
    );

DROP POLICY IF EXISTS operator_lifts_an_organisations_hold ON public.organisation_hold;
CREATE POLICY operator_lifts_an_organisations_hold ON public.organisation_hold FOR UPDATE
    USING (
      ended_at IS NULL
      AND tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid
      AND EXISTS (
        SELECT 1 FROM public.platform_operator
         WHERE user_id = current_setting('app.current_user'::text, true)
      )
    )
    WITH CHECK (
      ended_at IS NOT NULL
      AND ended_by = current_setting('app.current_user'::text, true)
      AND tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid
      AND EXISTS (
        SELECT 1 FROM public.platform_operator
         WHERE user_id = current_setting('app.current_user'::text, true)
      )
    );

-- Begun and ended by the doors, read by them, by the screens and by a pass;
-- changed in no other column and never deleted by them. Taken back first: the
-- baseline's ALTER DEFAULT PRIVILEGES hands every new table all four verbs.
REVOKE ALL ON TABLE public.organisation_hold FROM app_user;
GRANT SELECT, INSERT ON TABLE public.organisation_hold TO app_user;
GRANT UPDATE (ended_at, ended_by) ON TABLE public.organisation_hold TO app_user;

-- Which organisations are held, for the tick and the two nightly jobs; and the
-- purge, which deletes by the column it picks a row with.
GRANT SELECT (tenant_id, ended_at), DELETE ON TABLE public.organisation_hold TO ownpace_system;

COMMENT ON TABLE public.organisation_hold IS
  'Operator holds on one organisation (workplan 0143 T2d): while one is open (ended_at IS NULL, at most one per organisation) no pass of its migrations starts, one that is copying stops, and every door that would start work refuses. A log: rows are begun and ended by an appointed operator, in their own name (the policies ask platform_operator), and changed in no other way. The organisation reads its own open hold, with the sentence its members are shown; the purge deletes the rows with the organisation.';

CREATE OR REPLACE VIEW public.support_tenants AS
  SELECT
    t.id            AS tenant_id,
    t.name          AS tenant_name,
    t.status        AS tenant_status,
    t.created_at    AS joined_at,
    (SELECT count(*) FROM public.mailbox_mapping m WHERE m.tenant_id = t.id)
                    AS migration_count,
    (SELECT count(*) FROM public.migration_status s
      WHERE s.tenant_id = t.id AND s.state = 'failed')
                    AS failing_domain_count,
    (SELECT count(*) FROM public.decision d
      WHERE d.tenant_id = t.id AND d.status = 'pending')
                    AS pending_decision_count,
    (SELECT count(*) FROM public.connection c WHERE c.tenant_id = t.id)
                    AS connection_count,
    (SELECT count(*) FROM public.tenant_member tm
      WHERE tm.tenant_id = t.id AND tm.status = 'active')
                    AS member_count,
    (SELECT max(r.created_at) FROM public.run r WHERE r.tenant_id = t.id)
                    AS last_pass_at,
    tc.closed_at    AS closed_at,
    tc.purge_after  AS purge_after,
    tor.marker      AS test_marker,
    -- Appended by this migration: the organisation's open hold, NULL while it
    -- has none. At most one row joins (organisation_hold_one_open).
    oh.started_at   AS held_since,
    oh.message      AS hold_message
  FROM public.tenant t
  LEFT JOIN public.tenant_closure tc ON tc.tenant_id = t.id
  LEFT JOIN public.test_organisation tor ON tor.tenant_id = t.id
  LEFT JOIN public.organisation_hold oh ON oh.tenant_id = t.id AND oh.ended_at IS NULL
  WHERE EXISTS (
    SELECT 1 FROM public.platform_operator
     WHERE user_id = current_setting('app.current_user'::text, true)
  );

COMMENT ON VIEW public.support_tenants IS
  'Level 1 of the operator surface (workplan 0110 T2, T5; 0139 T7 (b); 0162 T1; 0143 '
  'T2d): every organisation, metadata only. `pending_decision_count` is a COUNT and '
  'never the decisions themselves; their summary and detail carry addresses. '
  '`member_count` counts ACTIVE members only, and `last_pass_at` is the latest pass, not '
  'the audit log''s last line, which the digest writes too. `closed_at` and `purge_after` '
  'are NULL while the organisation is open, `test_marker` while it is not a test, and '
  '`held_since` and `hold_message` while no operator holds it.';
