-- ONE LINK FOR THE WHOLE JOURNEY (ADR-0035, amended 2026-11-26; workplan 0176
-- T4, §8; the owner, 2026-11-26: *"Yes, we work with one link."*).
--
-- A person was sent two addresses. One asked for permission and said *this
-- link will not work again* once it was used. The other showed how far the
-- copy was. Somebody of eighty kept the first, opened it a week later, and
-- read that it no longer worked.
--
-- One link does both jobs. It is the person's page for as long as it lives,
-- ninety days unless a member says otherwise, and it asks for permission
-- until its ask date: thirty days from the day it was made, or one or seven
-- where the member chose so (D5).
--
-- ## `asks_until`
--
-- The ask date, on the page's own row: a `view` row with a date is the one
-- link, and the doors that take a link that asks take it until then. NULL is
-- every link made before this, and every link that never asks: a progress
-- link a member made by itself, and the page an older grant link hands over
-- when its sign-in lands.
--
-- Held twice, as 0067 holds a name's shape. The code never writes a date on a
-- grant link, whose whole life is its asking (`issuePersonLink`). And the
-- table refuses one written any other way: a date on a grant link, and a date
-- after the page's own end, which would be a link that asks where no page is
-- left to come back to.
--
-- ## What does not change
--
-- A link is still signed, hashed at rest, shown once, revocable, and gone on
-- its date. A sign-in through it is still accepted only from the address the
-- page named. What a stranger holding it can do does not grow. What they can
-- read does: the asking half names the account's address and the sender for
-- as long as it asks, where the page that lived long named neither. The
-- owner chose that with *one link*, ADR-0035's amendment states it, and the
-- privacy text follows (workplan 0176 §8.2, §14).
--
-- ## Row security needs nothing new
--
-- The column is on rows the table's own policies already hold to their
-- organisation, and `link_sees_itself` (0034) reads the same rows as before.
-- Erasure purges the table whole (`PURGED_TABLES`). The appliance applies no
-- managed migration and has no links.
--
-- Only adding (ADR-0017): a build from before this reads no such column, and
-- a row it writes has none, which is a link that asks nothing more than it
-- did.

ALTER TABLE public.person_link ADD COLUMN IF NOT EXISTS asks_until timestamp with time zone;

ALTER TABLE public.person_link DROP CONSTRAINT IF EXISTS person_link_asks_until_check;
ALTER TABLE public.person_link
    ADD CONSTRAINT person_link_asks_until_check CHECK (
      asks_until IS NULL OR (purpose = 'view' AND asks_until <= expires_at)
    );

COMMENT ON COLUMN public.person_link.asks_until IS
  'For the one link (workplan 0176 T4): until when this page also asks for permission. A page with a date is taken where a link asks until then, and stays the person''s page until expires_at. NULL: it never asks, as every link made before this.';
