-- WHO WRITES TO A MAILBOX, FOR THE SYSTEM ROLE AND FOR SUPPORT (ADR-0056,
-- proposed 2026-12-25; workplan 0188 T3, T9).
--
-- The three tables are the shared chain's (ledger 0078). What only the
-- managed edition has of them is here: the system role's grants, and
-- Support's view of counts.
--
-- ## The system role: the purge, and the 90 days
--
-- Closing an organisation deletes all three (`PURGED_TABLES`,
-- `packages/managed/src/offboarding.ts`), as `ownpace_system`, which names
-- the organisation in every statement: SELECT (tenant_id) and DELETE, as for
-- `address_change` (managed 0063).
--
-- The nightly retention also deletes a list 90 days after its mailbox's mail
-- migration finished (`pruneCorrespondentLists`, `@openmig/ledger`). That
-- statement joins the list to `path_lifecycle` by the migration, so the role
-- reads `mapping_id` too. It reads no sender: the senders go by the cascade.
--
-- ## Support sees counts, never a name
--
-- `support_tenant_correspondents` gives an organisation's lists and senders
-- as two numbers (0188 §10 D4), to an appointed operator only, as
-- `support_tenant_address_changes` does. No name, domain or key is in it.

GRANT SELECT (tenant_id, mapping_id), DELETE ON TABLE public.correspondent_list TO ownpace_system;
GRANT SELECT (tenant_id), DELETE ON TABLE public.correspondent TO ownpace_system;
GRANT SELECT (tenant_id), DELETE ON TABLE public.correspondent_action TO ownpace_system;

CREATE OR REPLACE VIEW public.support_tenant_correspondents AS
  SELECT
    t.id AS tenant_id,
    (SELECT count(*) FROM public.correspondent_list l WHERE l.tenant_id = t.id)::integer AS list_count,
    (SELECT count(*) FROM public.correspondent c WHERE c.tenant_id = t.id)::integer AS sender_count
  FROM public.tenant t
  WHERE EXISTS (
    SELECT 1 FROM public.platform_operator
     WHERE user_id = current_setting('app.current_user'::text, true)
  );

GRANT SELECT ON public.support_tenant_correspondents TO app_user;

-- A view is read, and nothing else (managed 0027).
REVOKE INSERT, UPDATE, DELETE ON public.support_tenant_correspondents FROM app_user;

COMMENT ON VIEW public.support_tenant_correspondents IS
  'An organisation''s lists of who writes to a mailbox, counted, for the operator''s screen (workplan 0188 D4): how many lists and how many senders, never a name. Guarded by the same EXISTS on platform_operator as the other support views.';
