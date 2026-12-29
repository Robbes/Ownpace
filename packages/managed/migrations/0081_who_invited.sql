-- WHO INVITED (workplan 0189 T18, small finding i; the owner, 2026-12-29:
-- "Yes, build both together").
--
-- The page where somebody answers an invitation named the organisation and
-- the role, and not who invited them. The invitation's mail does (0156 T3):
-- "The invitation comes from: …". Somebody who signs in without that mail in
-- front of them was asked to join a name they might not know, with nobody
-- behind it. `tenant_member` kept no inviter, so the page had nothing to say.
--
-- ## What is kept: an address, and a name where one was given
--
-- `invited_by_email` is the address the inviter signs in with, as the mail
-- names them. `invited_by_name` is the name that member gave on the Team page
-- (`display_name`, managed 0067), where they gave one. Both are copied onto
-- the invitation's own row when it is made, and again when somebody presses
-- *Send again*: the row then names whoever sent it again, as that mail does.
--
-- A COPY, AND NOT A KEY TO THE INVITER'S ROW. The invited person is no member
-- yet. Row security shows them one row, their own open invitation
-- (`see_own_invitation`, 0006 and 0059), and nothing else of the organisation.
-- A key to the inviter's row would need a policy that opens that row to them,
-- and a row is opened whole: the subject, the role, the number. The copy shows
-- two values and no row.
--
-- ## For as long as the invitation is open
--
-- The code empties both when the invitation is answered, yes or no, and when
-- the member who invited is removed from the organisation. A withdrawn
-- invitation is a deleted row. The audit log keeps who invited, under the
-- subject, as it did before this (`member.invited`).
--
-- NULL means the page says nothing: an invitation made before this file, one
-- that a granted access request made (`origin = 'requested'`, 0021), or one
-- whose inviter's sign-in carried no address.
--
-- ## Held to a shape twice
--
-- In the code (`whoInvitedFrom`, `@openmig/shared`), and here, so a row
-- written any other way still cannot put a sentence under an organisation's
-- name: an address of 3 to 254 characters with one @, no space and no control
-- character; a name of `display_name`'s shape; and no name without an address,
-- because the address is the one thing the sign-in service checked.
--
-- ## Row security needs nothing new
--
-- The columns are on rows the table's own policies already hold: the
-- organisation's members read and write them, and the invited person reads
-- their own open invitation. Emptying them is part of the answer that
-- `claim_own_invitation` and `decline_own_invitation` already allow, whose
-- checks pin `status` and `user_id` and no other column. Erasure purges the
-- table whole (`PURGED_TABLES`). The appliance applies no managed migration
-- and has no such table.
--
-- Personal data: a member's sign-in address and the name they chose to show,
-- shown to one person they invited, until that person answers. The mail
-- already says the address (privacy §4.6).
--
-- Only adding (ADR-0017): two nullable columns and their checks. An older
-- build reads and writes the table as before and leaves them NULL.

ALTER TABLE public.tenant_member ADD COLUMN IF NOT EXISTS invited_by_email text;
ALTER TABLE public.tenant_member ADD COLUMN IF NOT EXISTS invited_by_name text;

ALTER TABLE public.tenant_member DROP CONSTRAINT IF EXISTS tenant_member_invited_by_email_check;
ALTER TABLE public.tenant_member
    ADD CONSTRAINT tenant_member_invited_by_email_check CHECK (
      invited_by_email IS NULL OR (
        char_length(invited_by_email) BETWEEN 3 AND 254
        AND invited_by_email !~ '[[:cntrl:][:space:]]'
        AND invited_by_email ~ '^[^@]+@[^@]+$'
      )
    );

ALTER TABLE public.tenant_member DROP CONSTRAINT IF EXISTS tenant_member_invited_by_name_check;
ALTER TABLE public.tenant_member
    ADD CONSTRAINT tenant_member_invited_by_name_check CHECK (
      invited_by_name IS NULL OR (
        invited_by_email IS NOT NULL
        AND char_length(invited_by_name) BETWEEN 1 AND 60
        AND invited_by_name = btrim(invited_by_name)
        AND invited_by_name !~ '[[:cntrl:]]'
      )
    );

COMMENT ON COLUMN public.tenant_member.invited_by_email IS
  'On an open invitation: the sign-in address of the member who invited, or who last sent it again (workplan 0189 T18), as the invitation''s mail names them. Shown to the invited person on the page where they answer. Emptied when the invitation is answered or that member is removed. NULL: the page names nobody.';
COMMENT ON COLUMN public.tenant_member.invited_by_name IS
  'On an open invitation: the name the inviting member gave on the Team page (display_name), copied when the invitation was made or sent again (workplan 0189 T18). Never without invited_by_email. Emptied with it.';
