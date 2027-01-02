-- THE FOLDERS WE MADE (2027-01-02; workplan 0190 T2, ADR-0024 as amended).
--
-- A migration makes folders, calendars, address books and lists of tasks in the
-- new account, and finds others there. Nothing wrote down which is which. So
-- when its owner has the migration start over, nobody could say of an empty
-- folder whether it is ours to take away.
--
-- `place_made` has one row for each that a writer MADE, written right after the
-- server said so. One that it found has none. At the end of starting over these
-- go, the deepest first, and only while they are empty.
--
-- ## The key
--
-- The migration, the data type, and what the writer knows the place by: a path
-- under this migration's own folder, or the id that the server gave it
-- (`target_id`). Made again under the same id it is the same row. `name` is what
-- its owner calls it there, for the page that lists it. `depth` is how many
-- places it lies in, 0 at the top.
--
-- ## Another one under the same key
--
-- Its owner can throw a folder away and make another one of that name, and an
-- account can be set up anew, where the same small ids are given out again.
-- Such a one is not ours. So a place goes only while it has the `name` that is
-- written here, and is the one that was made (`made_as`): what the server says
-- of it that another one would have otherwise, as the numbering of a mailbox.
-- Null where a server says nothing like it. Then the name has to do.
--
-- ## No row is filled in here
--
-- Of what was made before this file nobody knows who made it. The page lists the
-- empty ones by name and asks.
--
-- A build from before this file runs on this schema too (ADR-0017): it neither
-- reads nor writes the table, and a folder that it makes is one that nobody
-- wrote down.
--
-- The name of a folder is its owner's, as it is on an item's row. It goes with
-- its migration when that is deleted, and with the organisation at erasure.
--
-- Only adding: a new table, empty. The system role's grants for the purge are
-- the managed chain's (managed 0084).

CREATE TABLE public.place_made (
    tenant_id uuid NOT NULL,
    mapping_id uuid NOT NULL,
    domain text NOT NULL,
    target_id text NOT NULL,
    name text NOT NULL,
    depth integer NOT NULL,
    made_as text,
    made_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT place_made_pkey PRIMARY KEY (mapping_id, domain, target_id),
    CONSTRAINT place_made_domain_check
      CHECK ((domain = ANY (ARRAY['email'::text, 'calendar'::text, 'contact'::text, 'file'::text, 'task'::text]))),
    -- A place without an id could not be asked for again.
    CONSTRAINT place_made_target_id_check CHECK ((target_id <> ''::text)),
    CONSTRAINT place_made_depth_check CHECK ((depth >= 0)),
    CONSTRAINT place_made_mapping_id_fkey FOREIGN KEY (mapping_id)
      REFERENCES public.mailbox_mapping(id) ON DELETE CASCADE,
    CONSTRAINT place_made_tenant_id_fkey FOREIGN KEY (tenant_id)
      REFERENCES public.tenant(id) ON DELETE CASCADE
);

-- Its key does not begin with the organisation, and the purge of a closed one
-- deletes by it.
CREATE INDEX place_made_tenant_idx ON public.place_made USING btree (tenant_id);

ALTER TABLE public.place_made ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.place_made FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_select ON public.place_made FOR SELECT USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_insert ON public.place_made FOR INSERT WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_update ON public.place_made FOR UPDATE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid)) WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_delete ON public.place_made FOR DELETE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.place_made TO app_user;

COMMENT ON TABLE public.place_made IS
  'The folders, calendars, address books and lists of tasks that a migration made in the new account (workplan 0190 T2), written as each was made. Never one that it found there. Starting over removes these at its end, the deepest first, and only while they are empty.';

COMMENT ON COLUMN public.place_made.target_id IS
  'What the writer knows the place by: a path under this migration''s own folder, or the id that the server gave it.';

COMMENT ON COLUMN public.place_made.name IS
  'What its owner calls it in the new account, for the page that lists it. Never in a log line.';

COMMENT ON COLUMN public.place_made.depth IS
  'How many places it lies in, 0 at the top, so that the deepest can go first.';

COMMENT ON COLUMN public.place_made.made_as IS
  'What the server says of this very one, where another one under the same target_id would have something else: the numbering of a mailbox (UIDVALIDITY), the number that a Nextcloud gives a folder, the folder that one in Cirrux was made in. Null where it says nothing like that.';
