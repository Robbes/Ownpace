-- WHAT A SIGN-IN RECORDED, AND WHEN (workplan 0189 T15, F24; the owner,
-- 2026-12-29: "Yes, build both together").
--
-- A person who signs in at their provider through a link ended on a page of
-- the API's own, at the callback's address. That address answers once: its
-- state is used up by the first answer. So somebody who pulled to refresh, or
-- came back to a tab their phone had dropped, was told "this sign-in can no
-- longer be finished here", just after being told it had worked and to keep
-- an address that page alone had shown.
--
-- The sign-in now ends on the person's own page, whose address answers as
-- often as it is asked. For that page to say what the ending said, two facts
-- of the grant are kept where its token is kept, on the migration:
--
-- `source_grant_permission`: what the permission the provider recorded
-- allows, by the ending's own three words (workplan 0144 T3 (c)):
--
--   - `read-only`: every data scope recorded is one the provider holds to
--     reading;
--   - `allows-changes`: the link asked for a scope that also allows changes,
--     and the page before the button said so;
--   - `widened`: the link asked only for reading, and the provider's answer
--     carries a permission this account had already given the same
--     application, one that allows changes.
--
-- It was said once, at the ending, and kept nowhere, so no later page could
-- say it. The person's own page says it now for as long as the grant stands.
--
-- `source_granted_at`: when the person gave what `source_secret_ref` holds.
-- Their pages say the thanks while that is recent, by the server's own clock.
-- Nothing rides in an address: a page that thanked whoever asked it to would
-- say "it worked" to somebody whose sign-in never arrived.
--
-- ## Written with the token, and emptied with it
--
-- The two writers of a sign-in's token (`storeGrantedToken`,
-- `storePersonGrant`) write both in the token's own statement. A password a
-- person types on their link writes when, and no permission: no provider
-- recorded one. Taking the access back empties both with the token
-- (`withdraw-grant.ts`, `person-progress.ts`).
--
-- NULL is not known: a grant from before this file, no grant at all, or a
-- credential that came another way. A page then says nothing about either,
-- as it did.
--
-- ## Of the token beside them, and of no other: the database holds it
--
-- A build from before this file runs on this schema too (ADR-0017), and it
-- stores a sign-in, and takes one back, without knowing these columns. So
-- does the replay after a rollback (`deploy/compose/copy-before-update.sh`,
-- step 5). Left alone, the two facts would then describe a grant that is
-- gone: "read-only" beside a later sign-in the provider recorded as more,
-- which is the one thing a page must never say.
--
-- So a BEFORE UPDATE trigger, the defence 0070 put on this table's marker,
-- keeps them to the token they were written with:
--
--   - a row with no token holds neither, whatever the statement names;
--   - a statement that replaces the token and leaves both as they were did
--     not know them, and both are emptied. A page then says nothing, as it
--     did before this file.
--
-- A statement that writes a token together with either fact is believed:
-- that is a sign-in stored by a build that knows them. The trigger fires
-- only for statements that name one of the three columns, so the updates a
-- pass sends all day do not run it.
--
-- One writer replaces a token for the SAME grant: a Microsoft rotation
-- (`microsoft-grant-keeper.ts`). It cannot be told from the older build's
-- sign-in by its statement, so it writes both facts back itself, under the
-- row's lock, in a statement that does not name the token. An older build's
-- rotation empties them, which costs a sentence on a page and says nothing
-- false.
--
-- No personal data: a word out of three, and a moment. Both go with the
-- migration when it is deleted, and with the organisation at erasure.
--
-- Only adding (ADR-0017): two nullable columns, one check, one trigger. An
-- older build reads and writes the table as before.

ALTER TABLE public.mailbox_mapping ADD COLUMN IF NOT EXISTS source_grant_permission text;
ALTER TABLE public.mailbox_mapping ADD COLUMN IF NOT EXISTS source_granted_at timestamptz;

ALTER TABLE public.mailbox_mapping DROP CONSTRAINT IF EXISTS mailbox_mapping_source_grant_permission_check;
ALTER TABLE public.mailbox_mapping
    ADD CONSTRAINT mailbox_mapping_source_grant_permission_check CHECK (
      source_grant_permission IS NULL
      OR source_grant_permission = ANY (ARRAY['read-only'::text, 'allows-changes'::text, 'widened'::text])
    );

CREATE OR REPLACE FUNCTION public.mailbox_mapping_grant_facts_follow_the_token()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.source_secret_ref IS NULL THEN
    -- No grant: nothing recorded of one.
    NEW.source_grant_permission := NULL;
    NEW.source_granted_at := NULL;
  ELSIF NEW.source_secret_ref IS DISTINCT FROM OLD.source_secret_ref
        AND NEW.source_grant_permission IS NOT DISTINCT FROM OLD.source_grant_permission
        AND NEW.source_granted_at IS NOT DISTINCT FROM OLD.source_granted_at THEN
    -- Another token, written by a statement that named neither fact: they
    -- were the token's before it, and nobody recorded this one's.
    NEW.source_grant_permission := NULL;
    NEW.source_granted_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mailbox_mapping_grant_facts_follow_the_token ON public.mailbox_mapping;
CREATE TRIGGER trg_mailbox_mapping_grant_facts_follow_the_token
  BEFORE UPDATE OF source_secret_ref, source_grant_permission, source_granted_at ON public.mailbox_mapping
  FOR EACH ROW
  EXECUTE FUNCTION public.mailbox_mapping_grant_facts_follow_the_token();

COMMENT ON COLUMN public.mailbox_mapping.source_grant_permission IS
  'What the permission the provider recorded for the grant on source_secret_ref allows: read-only, allows-changes or widened (workplan 0189 T15; 0144 T3 (c)). Written with the token by a sign-in through a link, emptied with it, and emptied by a BEFORE UPDATE trigger when a statement replaces the token and names neither this nor source_granted_at. NULL: not known, and the person''s page says nothing of it.';
COMMENT ON COLUMN public.mailbox_mapping.source_granted_at IS
  'When the person gave what source_secret_ref holds, through a link (workplan 0189 T15). Their pages thank them while it is recent. Emptied when the access is taken back, and by the same trigger as source_grant_permission. NULL: not known.';
