-- THE NUMBERS ON THE SUPPORT PAGE (workplans 0183 and 0184; the owner,
-- 2026-12-21: "Also do a small stats in the UI: i need it before golive to
-- have some idea of number of visitors. Also record them for the www site
-- (if you did not do so already)." and, the same day: "I want live stats, not
-- just with each deploy.").
--
-- ## The website's visits a day, where the support page can read them
--
-- `deploy/compose/site-visits.sh` counts the visits to www.ownpace.eu from
-- the site's own server log, on live only (workplan 0183). Its day totals now
-- also go into `site_visit_day`, one row a day: the visits, the page views
-- and the pages not found, summed over the reports a deploy splits a day
-- into, and when the run that last wrote the day ran. The daily run writes
-- every day `totals.tsv` holds; `site-visits.sh --today`, every ten minutes
-- from `box-checks.sh`, writes today so far and yesterday. Totals only: no
-- page, no site a visit came from, no browser, no system, no hour, no
-- address. The names counted per ISO week stay in `totals.tsv` on the
-- machine.
--
-- Written by that script alone, as an upsert in one transaction, over the
-- owner connection: psql as the database's owner in the stack's own Postgres
-- container, as `operator.sh` and `support-read-prune.sh` reach it. A day's
-- numbers never go down, as a group's in `totals.tsv` never does. Nothing on
-- the request path writes it or reads it directly: row security is on and
-- FORCEd with no policy at all, and `app_user` holds no privilege on it, so
-- the one way in is `support_site_visits` below, whose owner reads past row
-- security as every support view's does (0009). No `tenant_id`: these are the
-- website's visits, not an organisation's, and no erasure touches them. The
-- OTA stack never counts its site (`site-visits.sh` refuses its `.env`), so
-- there the table stays empty and the support page says so.
--
-- Privacy §4.5, §5 and §9: totals that identify nobody, counted from the
-- server log only, kept "as long as we run this website". The site's
-- take-down in docs/managed-bring-up.md deletes these rows with the files.
--
-- ## The service's own counts, as `operator.sh numbers` makes them
--
-- `support_numbers` counts what `operator.sh numbers` counts
-- (apps/api/src/scripts/operator-numbers.ts, workplan 0184): access requests,
-- organisations, members, migration runs and checks of a migration, each by
-- its state today, in all and over the last 30 and 7 days, and the
-- organisations and memberships an operator is in. Each row is a kind, a
-- state and counts, or a kind and one count: no name, address, organisation
-- or id. The windows count back from `now()`, the moment of the read, by the
-- same times the command counts by; the route's test holds the two to the
-- same numbers on one fixture.
--
-- ## Both views carry the predicate every support view carries
--
-- A caller who is no operator reads no row from either. `support_numbers`
-- serves an operator two rows at least, its two single counts, so no row at
-- all means no operator, which the route answers as the hold's doors answer
-- one. SELECT and nothing else, for 0027's reason.

CREATE TABLE public.site_visit_day (
    -- A day of the site's log, which nginx writes in UTC on live.
    day date NOT NULL,
    visits integer NOT NULL,
    page_views integer NOT NULL,
    not_found integer NOT NULL,
    -- When the run that last wrote this day's totals ran. A day last written
    -- before it ended is a count so far.
    counted_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT site_visit_day_pkey PRIMARY KEY (day),
    CONSTRAINT site_visit_day_counts_check CHECK (visits >= 0 AND page_views >= 0 AND not_found >= 0)
);

ALTER TABLE public.site_visit_day ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.site_visit_day FORCE ROW LEVEL SECURITY;

-- The schema's default privileges (ledger 0001) hand app_user SELECT, INSERT,
-- UPDATE and DELETE on every new table: all taken back, so the view below is
-- the only way in.
REVOKE ALL ON TABLE public.site_visit_day FROM app_user;

COMMENT ON TABLE public.site_visit_day IS
  'The website''s visits a day (workplans 0183 and 0184): visits, page views and pages not found, '
  'summed over the reports of one day, totals only. Written by site-visits.sh over the owner '
  'connection; read by operators through support_site_visits. Deleted with the site''s take-down.';

CREATE OR REPLACE VIEW public.support_site_visits AS
  SELECT d.day, d.visits, d.page_views, d.not_found, d.counted_at
    FROM public.site_visit_day d
   WHERE EXISTS (
     SELECT 1 FROM public.platform_operator
      WHERE user_id = current_setting('app.current_user'::text, true)
   );

GRANT SELECT ON public.support_site_visits TO app_user;
-- A view over one table is one Postgres writes through (0026's reason).
REVOKE INSERT, UPDATE, DELETE ON public.support_site_visits FROM app_user;

COMMENT ON VIEW public.support_site_visits IS
  'The website''s visits a day, for the support page''s numbers (workplans 0183 and 0184). Guarded by '
  'the platform_operator predicate every support view carries.';

CREATE OR REPLACE VIEW public.support_numbers AS
  SELECT n.kind, n.state, n.in_all, n.last_30, n.last_7
    FROM (
      SELECT 'access_requests'::text AS kind,
             a.state::text AS state,
             count(*)::int AS in_all,
             (count(*) FILTER (WHERE a.created_at >= now() - interval '30 days'))::int AS last_30,
             (count(*) FILTER (WHERE a.created_at >= now() - interval '7 days'))::int AS last_7
        FROM public.access_request a
       GROUP BY a.state
      UNION ALL
      SELECT 'organisations',
             t.status::text,
             count(*)::int,
             (count(*) FILTER (WHERE t.created_at >= now() - interval '30 days'))::int,
             (count(*) FILTER (WHERE t.created_at >= now() - interval '7 days'))::int
        FROM public.tenant t
       GROUP BY t.status
      UNION ALL
      SELECT 'organisations_with_an_operator', NULL, count(*)::int, NULL, NULL
        FROM public.tenant t
       WHERE EXISTS (SELECT 1 FROM public.tenant_member m
                      WHERE m.tenant_id = t.id
                        AND m.status IN ('active', 'invited')
                        AND EXISTS (SELECT 1 FROM public.platform_operator p
                                     WHERE p.user_id = m.user_id
                                        OR lower(btrim(p.email)) = lower(btrim(m.email))))
      UNION ALL
      SELECT 'members',
             m.status::text,
             count(*)::int,
             (count(*) FILTER (WHERE COALESCE(m.joined_at, m.invited_at, m.created_at)
                                     >= now() - interval '30 days'))::int,
             (count(*) FILTER (WHERE COALESCE(m.joined_at, m.invited_at, m.created_at)
                                     >= now() - interval '7 days'))::int
        FROM public.tenant_member m
       GROUP BY m.status
      UNION ALL
      SELECT 'operator_memberships', NULL, count(*)::int, NULL, NULL
        FROM public.tenant_member m
       WHERE m.status IN ('active', 'invited')
         AND EXISTS (SELECT 1 FROM public.platform_operator p
                      WHERE p.user_id = m.user_id
                         OR lower(btrim(p.email)) = lower(btrim(m.email)))
      UNION ALL
      SELECT 'runs',
             r.status::text,
             count(*)::int,
             (count(*) FILTER (WHERE r.created_at >= now() - interval '30 days'))::int,
             (count(*) FILTER (WHERE r.created_at >= now() - interval '7 days'))::int
        FROM public.run r
       GROUP BY r.status
      UNION ALL
      SELECT 'checks',
             v.state::text,
             count(*)::int,
             (count(*) FILTER (WHERE v.started_at >= now() - interval '30 days'))::int,
             (count(*) FILTER (WHERE v.started_at >= now() - interval '7 days'))::int
        FROM public.verification_run v
       GROUP BY v.state
    ) n
   WHERE EXISTS (
     SELECT 1 FROM public.platform_operator
      WHERE user_id = current_setting('app.current_user'::text, true)
   );

GRANT SELECT ON public.support_numbers TO app_user;
REVOKE INSERT, UPDATE, DELETE ON public.support_numbers FROM app_user;

COMMENT ON VIEW public.support_numbers IS
  'The service''s own counts for the support page (workplan 0184), as operator.sh numbers makes them: '
  'a kind, a state and counts in all, in 30 days and in 7, or a kind and one count. No name, address '
  'or id. Guarded by the platform_operator predicate every support view carries.';
