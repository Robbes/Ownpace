# ADR-0052: A rotating refresh token is written back, one refresh at a time

- **Status:** **Accepted 2026-11-19** by the owner, for Cirrux Drive in alpha.12 (workplan 0160
  T5); built in that workplan, not yet run against a live Cirrux client (T2b). **Amended
  2026-12-22** by the owner, for Microsoft's successor in alpha.40, and **2026-12-23**, for
  how long a refresh waits and who finishes a sign-in (Amendment log).
- **Date:** 2026-11-19
- **Deciders:** owner
- **Relates to:** [ADR-0037](./0037-keys-credentials-and-transport-floors.md) (one credential
  store, which the write-back goes through), [ADR-0041](./0041-who-owns-the-oauth-client.md) (who
  owns the OAuth client: Cirrux's is the deployment's, and public),
  [ADR-0003](./0003-two-editions-one-core.md) (why the appliance has no Cirrux Drive),
  [workplan 0160](../workplans/0160-cirrux-as-a-destination.md) §6 (the two blockers this
  answers)

## Operative rules

<!-- What holds NOW. Amend these bullets in place when a later decision changes them;
     the narrative below stays append-only. Assembled into OPERATIVE.md by
     scripts/adr-operative.mjs (drift-guarded by scripts/adr-operative.unit.test.ts). -->

- **A pass writes a stored credential back only for a provider whose refresh tokens rotate**:
  Cirrux, and Microsoft since 2026-12-22, its successor stored on the row the token was read
  from, only over that token (`microsoft-grant-keeper.ts`). Every other connector never writes
  its credential; Box keeps its client-credentials grant (`box-token-provider.ts`).
- **One refresh at a time per connection**: from reading the stored token to storing its
  successor, the refresh holds the connection row's lock (`SELECT … FOR UPDATE`), so two runs
  never spend one token (`cirrux-grant-store.ts`; `two-refreshes-one-token.unit.test.ts`,
  `cirrux-grant-store.integration.test.ts`).
- **The successor goes through the one credential store** (ADR-0037): encrypted by
  `SecretStore`, in the same row, by an UPDATE that compares the ciphertext it read; a mismatch
  stores nothing. No token is logged, put in a URL, or handed to a browser.
- **An access token lives in memory only**, one per writer, refreshed single-flight in a process,
  and dropped when the Drive is disconnected: at once in that process (`forgetCirruxAccess`),
  within a minute in any other (`holdsGrant`).
- **A token Cirrux may have spent is never presented again**: a successor that never arrived, or
  `invalid_grant`, removes the stored token in the same transaction, and the person connects
  again. A `429` waits a minute at most; an answer that says nothing happened keeps the token.
- **Cirrux's OAuth client is the deployment's**: one public client per deployment, PKCE `S256`,
  no secret, `CIRRUX_OAUTH_CLIENT_ID` for the API and the worker. Unset, the Drive face is a
  measured no and no button is offered (`a-client-the-worker-never-got.unit.test.ts`).
- **The consent door's callback stores the grant**, onto the account the authorize call named, its
  caller signed in in that browser; removed alone by *Disconnect Cirrux Drive*, under the row's
  lock (`cirrux-oauth-routes.ts`).
- **The appliance has no Cirrux Drive**: its credentials live in its `.env`, which nothing
  writes back, and it has no consent door.

## Context

Cirrux Drive is reached only through Cirrux's own HTTP API, with a person's OAuth sign-in
(`https://cirrux.co/help/api`, `https://cirrux.co/help/api/drive`, read 2026-11-19). Its tokens:
an access token that lasts 15 minutes, and a refresh token that lasts 30 days, where **every
refresh returns a new refresh token and retires the old one, and using a retired one signs the
person out**. The client is public: no secret, PKCE `S256`, registered by Cirrux on request with
its redirect URLs and scopes.

Until now this product's stored credentials were written once and never written back by a pass.
Connectors read credentials; they do not mutate them. That posture is why Box uses its
client-credentials grant (workplan 0056): a stored Box refresh token would authenticate one pass
and break the next. Cirrux documents no client-credentials grant for Drive, so under the old
posture a Cirrux Drive writer could not exist: its stored token would be retired by the first
refresh, and the second pass would sign the person out.

Two things can spend one token at once: two processes (a pass in the worker and a Test in the
API, or two passes), and two items inside one pass, which run concurrently.

## Decision

**A rotating refresh token is written back after every refresh, and only for a provider whose
tokens rotate.** The rule every other connector keeps is unchanged; this is a named exception,
held by a store a writer has to be handed.

1. **Single-flight per connection, across processes.** The refresh runs inside one database
   transaction that first takes the connection row's lock (`SELECT secret_ref … FOR UPDATE`),
   reads and decrypts the stored token, calls the token endpoint with it, encrypts the
   successor and stores it, then commits. A second refresh for the same connection waits on the
   lock and then reads the successor, never the token just spent. A row lock rather than an
   advisory lock, because it also serialises against every other UPDATE of the row: a person
   replacing the app password, or connecting Drive again, waits for the refresh in flight.
2. **Single-flight inside a process.** A writer holds one token provider; concurrent items share
   one refresh in flight, and the access token is kept in memory until a minute before it
   expires. Nothing but the refresh token is ever stored.
3. **Compare-and-swap on what was read.** The UPDATE carries `WHERE secret_ref = <the ciphertext
   read>`. Under the lock nothing else can have changed it; the comparison is the second lock,
   for a writer that ever forgets the first, and a mismatch stores nothing and fails the pass.
4. **Through the one credential store** (ADR-0037): the same `SecretStore`, the same column, the
   same key. The token is never logged, never in a URL, never in a response.
5. **A token Cirrux may have spent is never presented again.** Presenting a retired token signs
   the person out, so the outcome of each refresh is sorted three ways:
   - **rotated**: a readable successor came back, and it is stored;
   - **spent**: the old token may be retired and no successor is in hand (a `2xx` whose body
     names none, a connection lost after the request was sent), or Cirrux answered
     `invalid_grant`. The stored token is removed in the same transaction, the Drive reads as not
     connected with that reason, and the person presses **Connect Cirrux Drive** again;
   - **kept**: Cirrux said nothing was done (a `429`, retried after its `Retry-After`; a `5xx`;
     a connection that never opened). The token stays for the next attempt.

   No design can store a successor it never received; what this one guarantees is that a token
   which may be spent is never sent a second time.
6. **The client.** One public OAuth client per deployment, registered by Cirrux per redirect URL
   (`<API_URL>/api/migrations/cirrux/callback`), PKCE `S256`, with the scopes `user.profile
   workspace.read drive.read drive.create drive.update drive.delete`. `drive.delete` is used only
   to move a file to the trash when the person approved removing it because it was deleted at the
   source; never a permanent delete. The client ID comes from the deployment's environment
   (`CIRRUX_OAUTH_CLIENT_ID`), read by the API (the consent door, the Test) and by the worker (a
   pass refreshes). It is no secret, but it is the deployment's: the connection stores none.
7. **The grant never reaches a browser.** The consent door's callback exchanges the code and
   stores the refresh token on the account the authenticated authorize call named, held in the
   signed single-use state on the server. The page tells the opening window only that the Drive
   is connected.

## Consequences

- Cirrux Drive can be a destination: the file face of the existing `cirrux` account kind, which
  exists once a Drive grant is stored, on a deployment that has a client.
- Every refresh is a database transaction that holds a pool connection for the length of one
  call to Cirrux's token endpoint, bounded by that call's timeout.
- A Test of a connected account refreshes too, so a Test rotates the token as a pass does.
- The token endpoint is rate limited per IP for requests without a bearer token (60 a minute,
  `https://cirrux.co/help/api`). One refresh per writer per 15 minutes stays far below it on a
  small deployment; a deployment with many connected Drives would meet it first at the start of
  a tick.
- A grant unused for 30 days expires and the person connects again.
- The appliance does not gain the face: it stores no credential in its database, it has no
  consent door, and its owner would need a Cirrux client of their own.

## Alternatives considered

**Write nothing back, as Box does.** Cirrux documents no client-credentials grant for Drive, so
this is no Cirrux Drive at all.

**Ask for a new sign-in every pass.** A headless pass on a schedule cannot open a browser; the
same contradiction ADR-0025 names for Proton Drive.

**An advisory lock instead of the row lock.** It serialises only refreshes that ask for it; an
UPDATE from another door would not wait, and could replace the row between our read and write.
The compare-and-swap would then refuse, but only after Cirrux had already retired the token.

**Store the access token too, and share it between processes.** It lives 15 minutes, a pass
refreshes once or twice, and a stored access token is one more secret at rest for no gain.

**Hand the refresh token to the wizard window, as the Dropbox and Google doors do.** That puts a
30-day bearer credential in a browser, for a page that only needs to know the Drive is connected.

**Retry a refresh whose answer was lost, with the same token.** If Cirrux had retired it, the retry
is the reuse that signs the person out, and a token kept after such a failure would be presented
again by every pass after it.

## Amendment log

- **2026-11-19** — **Disconnect Cirrux Drive** (workplan 0160). A person can remove the Drive
  grant from a Cirrux account without deleting the account or replacing its app password:
  `POST /api/migrations/cirrux/disconnect` takes the row's lock, as a refresh does, removes
  `CIRRUX_DRIVE_GRANT_KEY` alone from the encrypted record by a compare-and-swap on what it
  read, writes the record's file face as its measured no and the audit line
  `connection.cirrux_drive_disconnected` in the same transaction, and then drops the access
  tokens the API process holds for the account. A provider in another process stops handing out
  its access token once its store, asked at most every minute, holds no grant. Cirrux documents
  no revocation an app can call (`https://cirrux.co/help/api`, read 2026-11-19), so nothing is
  sent to Cirrux and the answer's revocation status is `unsupported`; the person ends the
  sign-in at Cirrux under Settings → Security (`https://cirrux.co/help/security`). The door is
  open to a closed organisation, since it ends access and starts nothing.
- **2026-12-22** — **Microsoft's successor is stored too** (0006 §AG; the owner, asked whether a
  pass should store Microsoft's new refresh token after each refresh: *"A, B: yes."*). An outside,
  read-only check of 2026-12-22 found `MsalTokenProvider` redeeming the refresh token it was given
  for as long as it lived. Microsoft's page *Refresh tokens in the Microsoft identity platform*
  (`https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens`, updated
  2026-12-10, read 2026-12-22): refresh tokens *"replace themselves with a fresh token upon every
  use"*; the platform *"doesn't revoke old refresh tokens when used to fetch new access
  tokens"* and asks to *"securely delete the old refresh token after acquiring a new one"*; a
  confidential client's lasts 90 days, and *"Refresh token lifetime isn't configurable."* A pass
  starts from the token stored where the grant is kept, so a person's grant stopped working 90
  days after their consent, however often their sync had run since. The provider now redeems the
  newest token it holds, and hands each successor, with the token it succeeded, to a keeper the
  pass binds to the row the token was read from. What differs from Cirrux, and why: Microsoft
  retires no token on use, so no lock is held across its call, and two passes that redeem one
  token both succeed; the first to store moves the row on, and the other's successor stays in its
  memory. A withdrawal is never undone: a migration whose grant was withdrawn is not written to,
  whatever a pass that started before it holds. The first rule above names Microsoft beside
  Cirrux, and the second is new.
- **2026-12-23** — **A refresh waits a minute at most, and a sign-in is finished by the member who
  began it** (workplan 0160). (1) Decision 5 kept the token after a `429` and slept for as long as
  its `Retry-After` named, inside the row's lock: a pass, and every other refresh of that account,
  could wait as long as the other side said. A `Retry-After` of a minute or less is waited out as
  before, the cap `rate-limit-once.ts` gives Google's and Microsoft's; a longer one keeps the
  token, frees the row and fails that data type as `rate_limited`, and the next pass asks again.
  (2) Decision 7's callback acts on the signed, single-use state. It now also asks who is signed in
  in the browser the answer came back to (`signedInMember`, from the session cookie), before the
  code is exchanged: the member who pressed *Connect Cirrux Drive*, still a member of that
  organisation, or nothing is stored and the page says so. Google, Microsoft and Dropbox hand their
  answer to the window that asked, and it is stored by whoever is signed in there; Cirrux's is
  stored by the callback itself, so the question is asked in it. A person's grant link signs nobody
  in and keeps what binds it: the link, the app password stored first, and the workspace (0174
  §4.4).
