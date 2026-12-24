-- A CLOSED ORGANISATION IS NO ACCESS (workplan 0177 §5; 0139 T7 (b)).
--
-- A recommendation's code lets nobody in whose address already has access, and
-- 0066 read that as any membership not removed or declined. So an address
-- whose organisation was closed before its person came *had access*: the door
-- left the code unspent and sent them to sign in, and no sign-in takes anybody
-- into a closed organisation (`itsOrganisationTakesMembers`, `auth.ts`). Until
-- the purge, neither door let them in.
--
-- The operator's own grant asks the same question and has left such a row out
-- since 2026-12-23 (`access-requests.ts`). This is that rule here, in the same
-- words:
--
--  - `active` or `suspended` in any organisation: already in. A person has one
--    organisation, and one that is closed counts until its data is deleted
--    (`one-organisation.ts`); they came, so signing in leads somewhere.
--  - `invited` in an organisation that takes its person in (`active` or
--    `suspended`): already in, as before.
--  - `invited` in one that is `closed` or `deleting`: not in. The code lets
--    them in, with an organisation of their own.
--
-- Should the closed one be opened again, its row still waits, and the first of
-- the two their sign-in finds is theirs (`claimRequestedMembership`), as after
-- a grant by the operator.
--
-- The function is 0066's whole, with that one question changed: a function is
-- replaced, not amended. Its rights (EXECUTE for `app_user` alone), its owner
-- and its comment stay, as CREATE OR REPLACE keeps them. It still answers a
-- word, so it tells nobody that an organisation was closed. No table, no
-- column and no row changes.
--
-- Like every file in either chain, this makes the deploy that takes it one-way
-- by `deploy-live.sh`'s rule. The appliance applies no managed migration and
-- has no codes.

CREATE OR REPLACE FUNCTION public.let_in_by_a_recommendation(
    p_email text,
    p_name text,
    p_locale text,
    p_google boolean
) RETURNS TABLE (answer text, request_id uuid, tenant_id uuid, organisation text, email text, by_recommendation boolean)
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = pg_catalog, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_code       text := NULLIF(current_setting('app.current_gift', true), '');
  v_user       text := NULLIF(current_setting('app.current_user', true), '');
  v_own        text := NULLIF(current_setting('app.current_tenant', true), '');
  v_email      text := NULLIF(btrim(p_email), '');
  v_typed      text := NULLIF(btrim(p_name), '');
  v_gift       uuid;
  v_ceiling    integer;
  v_in         integer;
  v_cards      integer;
  v_request    uuid;
  v_found      uuid;
  v_asked_as   text;
  v_their_name text;
  v_their_org  text;
  v_tenant     uuid;
  v_name       text;
  v_constraint text;
BEGIN
  SELECT r.recommendation_ceiling INTO v_ceiling FROM public.gift_rule r;
  v_ceiling := COALESCE(v_ceiling, 0);
  -- The people let in by a recommendation (§20.1): requests a card points
  -- to, granted or still waiting. A declined one and an erased one do not count.
  SELECT count(*) INTO v_in
    FROM public.access_request r
   WHERE r.state IN ('open', 'granted')
     AND EXISTS (SELECT 1 FROM public.gift g WHERE g.redeemed_request_id = r.id);

  -- No code: a member's own session may ask about its own organisation.
  -- Compared as text: a setting that is not an id names no organisation.
  IF v_code IS NULL THEN
    IF v_email IS NOT NULL OR v_user IS NULL OR v_own IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.tenant_member m
       WHERE m.user_id = v_user AND m.tenant_id::text = v_own AND m.status = 'active'
    ) THEN
      answer := 'refused';
      RETURN NEXT;
      RETURN;
    END IF;
    SELECT count(*) INTO v_cards
      FROM public.gift g
     WHERE g.redeemed_at IS NULL AND g.revoked_at IS NULL AND g.expires_at > now();
    answer := CASE WHEN v_in + v_cards < v_ceiling THEN 'room' ELSE 'full' END;
    by_recommendation := EXISTS (
      SELECT 1 FROM public.access_request r
       WHERE r.tenant_id::text = v_own AND r.state = 'granted'
         AND EXISTS (SELECT 1 FROM public.gift g WHERE g.redeemed_request_id = r.id)
    );
    RETURN NEXT;
    RETURN;
  END IF;

  -- A code, while it is unused. Letting in takes the Alpha's one lock first,
  -- then the gift's row, and counts again behind them.
  IF v_email IS NULL THEN
    SELECT g.id INTO v_gift
      FROM public.gift g
     WHERE g.code_hash = v_code AND g.redeemed_at IS NULL AND g.revoked_at IS NULL AND g.expires_at > now();
  ELSE
    PERFORM pg_advisory_xact_lock(hashtextextended('alpha:recommendations', 0));
    SELECT g.id INTO v_gift
      FROM public.gift g
     WHERE g.code_hash = v_code AND g.redeemed_at IS NULL AND g.revoked_at IS NULL AND g.expires_at > now()
       FOR UPDATE;
    SELECT count(*) INTO v_in
      FROM public.access_request r
     WHERE r.state IN ('open', 'granted')
       AND EXISTS (SELECT 1 FROM public.gift g WHERE g.redeemed_request_id = r.id);
  END IF;
  IF v_gift IS NULL THEN
    answer := 'refused';
    RETURN NEXT;
    RETURN;
  END IF;
  IF v_in >= v_ceiling THEN
    answer := 'full';
    RETURN NEXT;
    RETURN;
  END IF;
  IF v_email IS NULL THEN
    answer := 'room';
    RETURN NEXT;
    RETURN;
  END IF;

  -- An address that already has access gets no second organisation (§5). A
  -- row still waiting counts only in an organisation that takes its person in
  -- (0139 T7 (b)); somebody who came is in theirs, closed or not.
  IF EXISTS (
    SELECT 1 FROM public.tenant_member m
      JOIN public.tenant t ON t.id = m.tenant_id
     WHERE lower(btrim(m.email)) = lower(v_email)
       AND (m.status IN ('active', 'suspended')
            OR (m.status = 'invited' AND t.status IN ('active', 'suspended')))
  ) THEN
    answer := 'already_in';
    RETURN NEXT;
    RETURN;
  END IF;

  -- The request: the address's waiting one (D15 (a)), or a new one.
  SELECT r.id, r.email, r.name, r.organisation INTO v_found, v_asked_as, v_their_name, v_their_org
    FROM public.access_request r
   WHERE r.state = 'open' AND lower(btrim(r.email)) = lower(v_email)
     FOR UPDATE;
  IF v_found IS NULL THEN
    BEGIN
      v_request := gen_random_uuid();
      INSERT INTO public.access_request (id, email, name, locale)
      VALUES (v_request, v_email, v_typed, COALESCE(p_locale, 'en'));
      v_asked_as := v_email;
    EXCEPTION WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
      IF v_constraint IS DISTINCT FROM 'ux_access_request_one_open_per_email' THEN
        RAISE;
      END IF;
      -- One arrived from the same address in the same moment: that one is granted.
      SELECT r.id, r.email, r.name, r.organisation INTO v_found, v_asked_as, v_their_name, v_their_org
        FROM public.access_request r
       WHERE r.state = 'open' AND lower(btrim(r.email)) = lower(v_email)
         FOR UPDATE;
      IF v_found IS NULL THEN
        RAISE;
      END IF;
    END;
  END IF;
  IF v_found IS NOT NULL THEN
    v_request := v_found;
  END IF;

  v_name := COALESCE(NULLIF(btrim(v_their_org), ''), NULLIF(btrim(v_their_name), ''), v_typed, v_asked_as);
  v_tenant := gen_random_uuid();
  INSERT INTO public.tenant (id, name, status, settings) VALUES (v_tenant, v_name, 'active', '{}'::jsonb);
  INSERT INTO public.tenant_member (tenant_id, user_id, email, role, status, origin, invited_at)
  VALUES (v_tenant, 'pending:' || gen_random_uuid()::text, v_asked_as, 'owner', 'invited', 'requested', now());
  UPDATE public.access_request r
     SET state = 'granted',
         tenant_id = v_tenant,
         decided_by = NULL,
         decided_at = now(),
         note = CASE
                  WHEN p_google THEN concat_ws(E'\n\n', NULLIF(r.note, ''),
                                               'Said at the door: this address is a Google account to move.')
                  ELSE r.note
                END
   WHERE r.id = v_request;
  UPDATE public.gift g
     SET redeemed_at = now(), redeemed_request_id = v_request
   WHERE g.id = v_gift AND g.redeemed_at IS NULL AND g.revoked_at IS NULL;
  IF NOT FOUND THEN
    -- The row is locked above, so this cannot happen; if it ever does, nothing stays.
    RAISE EXCEPTION 'gift %: spent while it was being used (workplan 0177 §5)', v_gift;
  END IF;

  answer := 'let_in';
  request_id := v_request;
  tenant_id := v_tenant;
  organisation := v_name;
  email := v_asked_as;
  RETURN NEXT;
END;
$$;
