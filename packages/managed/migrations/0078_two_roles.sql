-- TWO ROLES: OWNER AND ADMIN (workplan 0137 T7; the owner, 2026-12-25:
-- *"Member to admin"*).
--
-- `tenant_member.role` could hold four: owner, admin, member, viewer. The
-- product stopped granting the last two on 2026-09-28 (0137 T7): the Team page
-- called a viewer read-only, and the write routes asked only whether the
-- caller belonged to the organisation, so a viewer could delete a migration or
-- repoint its target. A role whose name promises less than it allows was no
-- longer offered, and rows that held one stayed as they were.
--
-- The owner decided what becomes of them, asked on 2026-12-24 and answered on
-- 2026-12-25:
--
--   - a MEMBER becomes an ADMIN. They could do what an admin does already, on
--     every route but the Team page's own; the name now says so;
--   - a VIEWER loses access to the organisation. Somebody who should watch a
--     migration is given a progress link instead, which shows it and can change
--     nothing.
--
-- ## What this does, in the order it does it
--
-- 1. Every viewer's row goes, as the Team page's *Remove* takes one: the links
--    that person made end first, by the rule a removed member's end by
--    (`links-a-removed-member-made.ts`, 0137), and the organisation's own
--    record says so (`member.removed`), with how many links ended. A row that
--    granted nothing any more (declined, removed) goes without a record: there
--    was no access to end.
-- 2. Every member's row becomes an admin's, and the organisation's own record
--    says so (`member.role_changed`), for a row that grants something now or
--    can (active, invited, suspended).
-- 3. The column is held to the two roles, and has no default any more: every
--    row that is written says which of the two it is.
--
-- The records carry the fields the Team page's own records carry, and say
-- where they come from (`via`), so the organisation's export reads them as it
-- reads its own. The API also prints each record as a line for a log store
-- when it writes one (0129 T4); a migration prints none. These reach a log
-- store as whatever it missed does: by the operator's download, which reads
-- them back from the table (managed migration 0026).
--
-- ## A viewer's sign-in account
--
-- The record of a removal is also what the strays duty reads
-- (`idp-strays.sh`, by `detail.userId`): an account whose removal is recorded
-- was let in, and is kept seven days from the removal, unless it is a member
-- elsewhere or an invitation or a request waits for its address (privacy
-- statement, section 9). Without the record it would be weighed as an account
-- nobody ever let in, by the day it was made. So a viewer's account meets what
-- a removed member's meets, from the moment this runs.
--
-- ## Nothing here asks which organisation
--
-- This runs as the database's owner, past row security, as every data change
-- in this chain does (0021, 0059). Should it ever run as a role that row
-- security holds, the two statements below would find no row and change
-- nothing, and the constraint, which PostgreSQL checks against every row
-- whoever asks, would then refuse to be added: the file fails whole rather
-- than leave a role behind that the column no longer allows.
--
-- Like every file in either chain, this makes the deploy that takes it one-way
-- by `deploy-live.sh`'s rule. And it is one-way in itself: a viewer's row is
-- gone, and which admin was a member before is said only by the record.

DO $$
DECLARE
  gone record;
  ended integer;
  links integer;
  at_once timestamptz := now();
BEGIN
  -- 1. A viewer loses access.
  FOR gone IN
    SELECT id, tenant_id, user_id, role, status
      FROM public.tenant_member
     WHERE role = 'viewer'
     ORDER BY tenant_id, id
  LOOP
    links := 0;
    IF gone.status IN ('active', 'invited', 'suspended') THEN
      -- The links they made, by `LINKS_MADE_BY_END`'s rule: one that is still
      -- good, and not a person's own (a link somebody signed in on, and the
      -- progress link of a person who did).
      WITH e AS (
        UPDATE public.person_link l
           SET revoked_at = at_once
         WHERE l.tenant_id = gone.tenant_id
           AND l.created_by = gone.user_id
           AND l.revoked_at IS NULL
           AND l.expires_at > at_once
           AND NOT (l.purpose = 'grant' AND l.used_at IS NOT NULL)
           AND NOT (l.purpose = 'view' AND EXISTS (
                 SELECT 1 FROM public.person_link g
                  WHERE g.tenant_id = l.tenant_id AND g.person_id = l.person_id
                    AND g.purpose = 'grant' AND g.used_at IS NOT NULL))
        RETURNING 1)
      SELECT count(*) INTO ended FROM e;
      links := links + ended;
      WITH e AS (
        UPDATE public.mapping_link l
           SET revoked_at = at_once
         WHERE l.tenant_id = gone.tenant_id
           AND l.created_by = gone.user_id
           AND l.revoked_at IS NULL
           AND l.expires_at > at_once
           AND NOT (l.purpose = 'grant' AND l.used_at IS NOT NULL)
           AND NOT (l.purpose = 'view' AND EXISTS (
                 SELECT 1 FROM public.mapping_link g
                  WHERE g.tenant_id = l.tenant_id AND g.mapping_id = l.mapping_id
                    AND g.purpose = 'grant' AND g.used_at IS NOT NULL))
        RETURNING 1)
      SELECT count(*) INTO ended FROM e;
      links := links + ended;

      INSERT INTO public.audit_log (tenant_id, actor, action, entity, detail)
      VALUES (
        gone.tenant_id,
        'managed migration 0078',
        'member.removed',
        'member',
        jsonb_build_object(
          'memberId', gone.id,
          'userId', gone.user_id,
          'role', gone.role,
          'status', gone.status,
          'via', 'managed migration 0078'
        ) || CASE WHEN links > 0 THEN jsonb_build_object('linksEnded', links) ELSE '{}'::jsonb END
      );
    END IF;
    DELETE FROM public.tenant_member WHERE id = gone.id;
  END LOOP;

  -- 2. A member becomes an admin.
  INSERT INTO public.audit_log (tenant_id, actor, action, entity, detail)
  SELECT m.tenant_id,
         'managed migration 0078',
         'member.role_changed',
         'member',
         jsonb_build_object(
           'memberId', m.id,
           'userId', m.user_id,
           'from', 'member',
           'to', 'admin',
           'status', m.status,
           'via', 'managed migration 0078'
         )
    FROM public.tenant_member m
   WHERE m.role = 'member'
     AND m.status IN ('active', 'invited', 'suspended')
   ORDER BY m.tenant_id, m.id;

  UPDATE public.tenant_member SET role = 'admin', updated_at = at_once WHERE role = 'member';

  -- 3. The two roles, and no other. REPLACED in one block, as 0008 replaced
  -- the statuses: a table briefly without its check takes anything.
  ALTER TABLE public.tenant_member DROP CONSTRAINT IF EXISTS tenant_member_role_check;
  ALTER TABLE public.tenant_member ADD CONSTRAINT tenant_member_role_check
    CHECK (role = ANY (ARRAY['owner'::text, 'admin'::text]));
END
$$;

-- No default: `member` was it, and a row written without a role would now be
-- refused by the check with a sentence about a role nobody chose. Every writer
-- names the role it gives.
ALTER TABLE public.tenant_member ALTER COLUMN role DROP DEFAULT;

COMMENT ON COLUMN public.tenant_member.role IS
  'owner or admin, and no other (managed migration 0078; workplan 0137 T7). Until then also member and viewer: a member became an admin, and a viewer''s row was removed.';
