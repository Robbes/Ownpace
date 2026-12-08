-- WHO SENT THE CODE (workplan 0177 §12, T9, step B; D3 (a); the owner,
-- 2026-11-26: *"yes"*, and on 2026-12-06: *"4 yes"*).
--
-- The door of a code names the member who made it, once the code is known,
-- and the yes mail does too. The name is the one 0176's T3 keeps for a
-- member (`tenant_member.display_name`, managed migration 0067): *as the
-- people they send links to know them*, asked once and written only by that
-- member. Nothing new is kept. A member who gave no name is named by nobody:
-- the door then says *the person you got the code from*, as before, and
-- never the member's address.
--
-- ## Why a function
--
-- The door reads a code in the code's own transaction (`withGiftCode`), where
-- `gift_sees_itself` (0065) opens that one gift row and nothing else.
-- `tenant_member` is held to `app.current_tenant`, so the code's session
-- reads no member. A policy could not lend it one member's name without
-- lending it that member's row: the address, the role, the number. So, as
-- 0066 does for letting a person in, a function reads the row as its owner
-- and answers one thing: the name of the member who made the code the
-- session holds (`giver_user_id` in the gift's own `tenant_id`), while that
-- code is unused. A used, withdrawn, expired or unknown code, a session with
-- no code, and a member's own session get NULL, and learn nothing else.
--
-- It takes no argument: the code is the session's (`app.current_gift`, the
-- fingerprint `withGiftCode` sets), so no caller can ask about a code it does
-- not hold. The managed edition's owner is a superuser (docs/rls-guide.md
-- §2), so the function reads past the policies; it is written to touch only
-- the rows it names. EXECUTE is `app_user`'s alone: PUBLIC's default is
-- revoked, so the system role may run no SECURITY DEFINER function
-- (a-system-role-that-is-not-the-owner.integration.test.ts), and the search
-- path is fixed so nothing a caller makes can stand in for what it calls.
--
-- The redeem asks it before the code is spent, in the same transaction, so
-- the yes mail names the same person the door did.
--
-- Personal data: none new. A member's name, which they chose to show to the
-- people they send something to, is now also shown to whoever holds their
-- unused code. The privacy text says so (§4.4, *Gifts*). The appliance
-- applies no managed migration and has neither table.

CREATE OR REPLACE FUNCTION public.the_giver_of_this_code()
    RETURNS text
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = pg_catalog, pg_temp
AS $$
  SELECT m.display_name
    FROM public.gift g
    JOIN public.tenant_member m
      ON m.tenant_id = g.tenant_id AND m.user_id = g.giver_user_id
   WHERE g.code_hash = NULLIF(current_setting('app.current_gift', true), '')
     AND g.redeemed_at IS NULL
     AND g.revoked_at IS NULL
     AND g.expires_at > now()
   LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.the_giver_of_this_code() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.the_giver_of_this_code() TO app_user;

COMMENT ON FUNCTION public.the_giver_of_this_code() IS
  'Workplan 0177 §12, T9: with an unused code in app.current_gift, the display_name of the member who made it (NULL when they gave none); NULL for anything else. A name, never a row and never an address.';
