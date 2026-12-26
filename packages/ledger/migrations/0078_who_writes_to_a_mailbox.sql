-- WHO WRITES TO A MAILBOX (ADR-0056, proposed 2026-12-25; workplan 0188 T3,
-- §8.3).
--
-- A person leaving an address has to tell every shop, bank, newsletter and
-- club that still holds it, and nobody knows that list by heart. The old
-- mailbox does: a list's and a machine's messages say so in their header
-- lines. These three tables hold the list a person asked for, read from those
-- lines and from nothing else of a message.
--
-- In the SHARED chain, because both editions get the list together (0188 §10
-- D3) and the rows are about a mailbox, not a customer. Support's view of
-- counts and the system role's grants are the managed chain's (managed 0079).
--
-- In code a sender on this list is a CORRESPONDENT: *subscription* already
-- means a customer's plan, and `sender.ts` already means the person who sends
-- a link (0188 §8.1).
--
-- ## The yes is a row, and everything hangs on it
--
-- `correspondent_list` has one row per mailbox, that is per migration, and it
-- is the person's yes: who said it, when, and to which notice. No header line
-- is read for the list while there is no row (ADR-0056). The senders hang on
-- that row and what the person marked hangs on the sender, each ON DELETE
-- CASCADE, so taking the yes back is one DELETE that leaves nothing, and
-- deleting the migration deletes the row.
--
-- The same row says how far the reading came (hard rule 9): the scan's state,
-- folders read of folders found, messages read, and why it stopped, as a
-- category and never a provider's words. `folder_cursors` is where each
-- folder's reading ended, in the source's own form, never a pass's cursor.
--
-- ## One row per sender, and no link
--
-- `correspondent` is keyed by `sender_key` (`list:‹list-id›`,
-- `bulk:‹domain›`, `auto:‹domain›`; `factsOfMessage`, `@openmig/shared`). It
-- holds counts and days, the name and the organisation's domain, and of the
-- newest message only where it is (`last_ref`, so that its lines can be read
-- again when the person opens the sender) and which KINDS of unsubscribe it
-- offers. Never a link: a link can be a key to somebody's account at a sender
-- (0188 §10 D7). There is no row for a person who simply wrote: the rules
-- make nothing of such a message, so nothing is ever inserted for it.
--
-- A sender that a new count has not found again yet has zero messages and no
-- days: when a folder gets a new numbering the whole list is counted again
-- from zero, and a row the person marked is kept through that.
--
-- ## One row per thing the person did
--
-- `correspondent_action` only grows while the list lives: `stopped`, `moved`,
-- `kept`, and `cleared` to take a mark off. A sender's state is its newest
-- row. Nothing is sent by any of them (0188 §10 D5): each is the person's own
-- word about what they did at the sender.
--
-- Only adding: three new tables, empty, which nothing reads until a person
-- says yes behind a switch that is off by default (`OWNPACE_WHO_WRITES`).

CREATE TABLE public.correspondent_list (
    tenant_id uuid NOT NULL,
    mapping_id uuid NOT NULL,
    consented_by text NOT NULL,
    consented_at timestamp with time zone DEFAULT now() NOT NULL,
    notice text NOT NULL,
    period_from timestamp with time zone,
    scan_state text DEFAULT 'never'::text NOT NULL,
    scan_started_at timestamp with time zone,
    scan_touched_at timestamp with time zone,
    scan_ended_at timestamp with time zone,
    folders_total integer,
    folders_read integer DEFAULT 0 NOT NULL,
    messages_read bigint DEFAULT 0 NOT NULL,
    stopped_because text,
    folder_cursors jsonb DEFAULT '{}'::jsonb NOT NULL,
    stamp_counts jsonb DEFAULT '{}'::jsonb NOT NULL,
    CONSTRAINT correspondent_list_pkey PRIMARY KEY (tenant_id, mapping_id),
    CONSTRAINT correspondent_list_scan_state_check
      CHECK ((scan_state = ANY (ARRAY['never'::text, 'queued'::text, 'reading'::text, 'finished'::text, 'stopped'::text]))),
    -- A category, never a provider's words.
    CONSTRAINT correspondent_list_stopped_because_check CHECK ((char_length(stopped_because) <= 40)),
    CONSTRAINT correspondent_list_notice_check CHECK ((char_length(notice) BETWEEN 1 AND 40)),
    CONSTRAINT correspondent_list_consented_by_check CHECK ((char_length(consented_by) BETWEEN 1 AND 200)),
    CONSTRAINT correspondent_list_counts_check CHECK (((folders_read >= 0) AND (messages_read >= 0))),
    CONSTRAINT correspondent_list_mapping_id_fkey FOREIGN KEY (mapping_id)
      REFERENCES public.mailbox_mapping(id) ON DELETE CASCADE,
    CONSTRAINT correspondent_list_tenant_id_fkey FOREIGN KEY (tenant_id)
      REFERENCES public.tenant(id) ON DELETE CASCADE
);

CREATE TABLE public.correspondent (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    mapping_id uuid NOT NULL,
    sender_key text NOT NULL,
    kind text NOT NULL,
    display_name text,
    name_at timestamp with time zone,
    domain text NOT NULL,
    list_id text,
    messages integer DEFAULT 0 NOT NULL,
    confirmed_messages integer DEFAULT 0 NOT NULL,
    first_seen_at timestamp with time zone,
    last_seen_at timestamp with time zone,
    last_ref text,
    offers_link boolean DEFAULT false NOT NULL,
    offers_mail boolean DEFAULT false NOT NULL,
    offers_one_click boolean DEFAULT false NOT NULL,
    last_confirmed boolean DEFAULT false NOT NULL,
    CONSTRAINT correspondent_pkey PRIMARY KEY (id),
    -- What a mark's key names: a sender AND its organisation (below).
    CONSTRAINT correspondent_id_tenant_key UNIQUE (id, tenant_id),
    CONSTRAINT correspondent_sender_key_key UNIQUE (tenant_id, mapping_id, sender_key),
    CONSTRAINT correspondent_kind_check
      CHECK ((kind = ANY (ARRAY['list'::text, 'automated'::text, 'unsure'::text]))),
    CONSTRAINT correspondent_sender_key_check CHECK ((char_length(sender_key) BETWEEN 6 AND 300)),
    CONSTRAINT correspondent_display_name_check CHECK ((char_length(display_name) <= 80)),
    CONSTRAINT correspondent_domain_check CHECK ((char_length(domain) BETWEEN 3 AND 253)),
    CONSTRAINT correspondent_list_id_check CHECK ((char_length(list_id) <= 255)),
    CONSTRAINT correspondent_last_ref_check CHECK ((char_length(last_ref) <= 1100)),
    CONSTRAINT correspondent_messages_check
      CHECK (((messages >= 0) AND (confirmed_messages >= 0) AND (confirmed_messages <= messages))),
    -- Counted, it has its days and its newest message; not found again yet, it has neither.
    CONSTRAINT correspondent_counted_check
      CHECK (((messages = 0) = (last_seen_at IS NULL)) AND ((messages = 0) = (first_seen_at IS NULL))
        AND ((messages = 0) = (last_ref IS NULL))),
    CONSTRAINT correspondent_list_fkey FOREIGN KEY (tenant_id, mapping_id)
      REFERENCES public.correspondent_list(tenant_id, mapping_id) ON DELETE CASCADE,
    CONSTRAINT correspondent_tenant_id_fkey FOREIGN KEY (tenant_id)
      REFERENCES public.tenant(id) ON DELETE CASCADE
);

CREATE TABLE public.correspondent_action (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    correspondent_id uuid NOT NULL,
    action text NOT NULL,
    acted_by text NOT NULL,
    acted_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT correspondent_action_pkey PRIMARY KEY (id),
    CONSTRAINT correspondent_action_action_check
      CHECK ((action = ANY (ARRAY['stopped'::text, 'moved'::text, 'kept'::text, 'cleared'::text]))),
    CONSTRAINT correspondent_action_acted_by_check CHECK ((char_length(acted_by) BETWEEN 1 AND 200)),
    -- The sender AND its organisation: a foreign key is checked past row
    -- security, so a key on the id alone would let a row of one organisation
    -- name a sender of another.
    CONSTRAINT correspondent_action_correspondent_fkey FOREIGN KEY (correspondent_id, tenant_id)
      REFERENCES public.correspondent(id, tenant_id) ON DELETE CASCADE,
    CONSTRAINT correspondent_action_tenant_id_fkey FOREIGN KEY (tenant_id)
      REFERENCES public.tenant(id) ON DELETE CASCADE
);

CREATE INDEX correspondent_action_newest_idx
  ON public.correspondent_action USING btree (correspondent_id, acted_at DESC, id DESC);

-- Its other keys do not begin with the organisation, and the purge of a closed
-- one deletes by it.
CREATE INDEX correspondent_action_tenant_idx
  ON public.correspondent_action USING btree (tenant_id);

ALTER TABLE public.correspondent_list ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.correspondent_list FORCE ROW LEVEL SECURITY;
ALTER TABLE public.correspondent ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.correspondent FORCE ROW LEVEL SECURITY;
ALTER TABLE public.correspondent_action ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.correspondent_action FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_select ON public.correspondent_list FOR SELECT USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_insert ON public.correspondent_list FOR INSERT WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_update ON public.correspondent_list FOR UPDATE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid)) WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_delete ON public.correspondent_list FOR DELETE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));

CREATE POLICY tenant_isolation_select ON public.correspondent FOR SELECT USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_insert ON public.correspondent FOR INSERT WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_update ON public.correspondent FOR UPDATE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid)) WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_delete ON public.correspondent FOR DELETE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));

CREATE POLICY tenant_isolation_select ON public.correspondent_action FOR SELECT USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_insert ON public.correspondent_action FOR INSERT WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_update ON public.correspondent_action FOR UPDATE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid)) WITH CHECK ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));
CREATE POLICY tenant_isolation_delete ON public.correspondent_action FOR DELETE USING ((tenant_id = (NULLIF(current_setting('app.current_tenant'::text, true), ''))::uuid));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.correspondent_list TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.correspondent TO app_user;
-- What a person did is written once and never changed: a mark taken off is a
-- row of its own (`cleared`). The rows go with their sender, by the cascade,
-- or with a closed organisation, by the system role. So the request path may
-- add and read, and no more. A REVOKE, because the baseline's default
-- privileges grant all four on every new table.
GRANT SELECT, INSERT ON TABLE public.correspondent_action TO app_user;
REVOKE UPDATE, DELETE ON TABLE public.correspondent_action FROM app_user;

COMMENT ON TABLE public.correspondent_list IS
  'The list of who writes to one mailbox, and the person''s yes to it (ADR-0056; workplan 0188 §8.3). One row per migration. No header line is read for the list while there is no row; deleting the row takes the yes back and deletes the senders and what was marked for them.';

COMMENT ON COLUMN public.correspondent_list.consented_by IS
  'Who said yes: a sign-in subject on managed, operator for the appliance''s page. Said to a person in words, never as an id.';

COMMENT ON COLUMN public.correspondent_list.notice IS
  'Which version of the notice on the screen the yes was given to (CORRESPONDENT_NOTICE, @openmig/shared).';

COMMENT ON COLUMN public.correspondent_list.stopped_because IS
  'Why a scan that did not finish stopped, as a category (a time limit, a refusal by the source), never a provider''s words.';

COMMENT ON COLUMN public.correspondent_list.folder_cursors IS
  'Where each folder''s reading of header lines ended, by folder path, in the source''s own form. Never a pass''s cursor.';

COMMENT ON COLUMN public.correspondent_list.stamp_counts IS
  'Which mail server stamped how many of the messages read (the name a server gives itself in Authentication-Results, or the empty name), at most twelve names. The name on at least half of them is the mailbox''s own provider, and only its line confirms a sender (workplan 0188 §2.5). Never a sender.';

COMMENT ON TABLE public.correspondent IS
  'One sender that writes to a mailbox: a list or a machine, never a person who simply wrote (ADR-0056; workplan 0188 §2.4). Counts and days, a name and the organisation''s domain, and of its newest message where it is and which kinds of unsubscribe it offers. Never a link.';

COMMENT ON COLUMN public.correspondent.sender_key IS
  'What its messages are grouped by: list:<list-id>, bulk:<organisation''s domain> or auto:<organisation''s domain> (factsOfMessage, @openmig/shared).';

COMMENT ON COLUMN public.correspondent.last_ref IS
  'The source''s own reference to its newest message, so that its header lines can be read again when the person opens the sender. Not a link, and not an address.';

COMMENT ON TABLE public.correspondent_action IS
  'One thing the person did about a sender: stopped, moved, kept, or cleared to take a mark off (ADR-0056; workplan 0188 §6.3). The person''s own word; nothing is sent. A sender''s state is its newest row.';
