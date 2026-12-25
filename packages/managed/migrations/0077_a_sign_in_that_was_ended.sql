-- A SIGN-IN THAT WAS ENDED (workplan 0158; noted by the sweep of 2026-12-23).
--
-- A browser signs in by a cookie that holds the issuer's token, and the API
-- verifies that token by itself on every request: its signature, its issuer,
-- its audience and its time. Nothing in that asks anybody whether the person
-- has signed out since. So signing out cleared the cookie and ended the
-- issuer's session, and the token itself went on being a sign-in until its own
-- time ran out, for anybody who held a copy of it.
--
-- This is the list the verification now asks. A row says: the sign-in this
-- token was is over, refuse it. It is written when its person signs out, and
-- it is read on every request that carries a token.
--
-- ## What a row holds, and what it does not
--
-- The SHA-256 of the token's signed part, and when the token would have ended
-- by itself. No subject, no address, no organisation: nobody can be found in
-- this table, and a row cannot be turned back into a token. No personal data.
--
-- The signed part and not the whole token: a signature can be written in more
-- than one way that verifies, and a list of whole tokens would refuse only the
-- way it was first written.
--
-- ## Who may do what, and the database says so itself
--
-- The request path (`app_user`) asks, writes, and removes what no longer
-- matters. It may not change a row, and the one policy for removing lets go of
-- a row only once its token has ended by itself, from when the row says
-- nothing the verification does not already say. So nothing the API can be
-- made to do takes a sign-out back.
--
-- No organisation owns a row, so no policy asks for one: a sign-out happens
-- before anybody knows which organisation the person was in, and the question
-- "was this ended" is asked before the answer to "whose is it".
--
-- Like every file in either chain, this makes the deploy that takes it one-way
-- by `deploy-live.sh`'s rule.

CREATE TABLE IF NOT EXISTS public.ended_sign_in (
    -- SHA-256 of the token's signed part (its header and its claims, as
    -- signed), in hexadecimal.
    token_sha256 text NOT NULL,
    ended_at timestamptz NOT NULL DEFAULT now(),
    -- When the token itself ends. From then the row may be removed.
    token_ends_at timestamptz NOT NULL,
    CONSTRAINT ended_sign_in_pkey PRIMARY KEY (token_sha256),
    CONSTRAINT ended_sign_in_is_a_sha256 CHECK (token_sha256 ~ '^[0-9a-f]{64}$')
);

-- What the removal reads.
CREATE INDEX IF NOT EXISTS ix_ended_sign_in_token_ends_at ON public.ended_sign_in (token_ends_at);

ALTER TABLE public.ended_sign_in ENABLE ROW LEVEL SECURITY;
ALTER TABLE ONLY public.ended_sign_in FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS anybody_asks_whether_it_ended ON public.ended_sign_in;
CREATE POLICY anybody_asks_whether_it_ended ON public.ended_sign_in FOR SELECT
    USING (true);

DROP POLICY IF EXISTS a_sign_out_is_written ON public.ended_sign_in;
CREATE POLICY a_sign_out_is_written ON public.ended_sign_in FOR INSERT
    WITH CHECK (true);

-- The only removal: a row whose token has ended by itself.
DROP POLICY IF EXISTS only_what_ended_by_itself_is_removed ON public.ended_sign_in;
CREATE POLICY only_what_ended_by_itself_is_removed ON public.ended_sign_in FOR DELETE
    USING (token_ends_at < now());

REVOKE ALL ON TABLE public.ended_sign_in FROM app_user;
GRANT SELECT, INSERT, DELETE ON TABLE public.ended_sign_in TO app_user;

COMMENT ON TABLE public.ended_sign_in IS
  'Sign-ins ended by signing out: the SHA-256 of the token''s signed part, and when the token '
  'would have ended by itself. Read by the token verification on every request. No personal data.';
