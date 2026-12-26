# Workplan 0078 — what a connection already knows

> **In one line:** Prefilling the Connections page's credential-rotation form via `knownConnectionValues()` from `connection.config` only, never the encrypted record that holds Dropbox App keys and Google OAuth values, with a descriptor filter dropping any `secret` field.

## Status — 2026-12-26 (update this block at the end of every session)

**2026-12-26, afternoon: *Replace credentials* shows where the server is, and no longer asks for
it.** A rotation replaces a sign-in, and whose account it is where that was wrong; it does not
move an account to another server, because every migration on it is rooted there. The door, 0065
T2's, keeps the stored settings for that reason (`connections.ts`). It demanded the server's
address, host and port of every caller all the same and stored none of them, and the panel showed
them as boxes,
filled in and open to typing: somebody could type another server, see the check pass against the
old one, and believe the account had moved. One list now says which settings these are
(`SERVER_SETTING_KEYS`: `host`, `port`, `url`), shared by both sides. The door neither asks for
them nor reads them, and drops what a caller still sends of them before anything is shaped, so a
port nobody uses is not refused for not being a number. The panel shows them as what the account
has, with one sentence, *"The server stays as it is: here you replace the sign-in only."*, and
behind the fold that another server is another account; it sends none of them. T1's decision
stands: what is shown comes from `config` alone. Held against PostgreSQL (the check is made
against the server the account has, and a different address sent is not stored), by five cases
on the page, and in the browser suite on a phone in both languages. The owner asked for it the
same day (0093's Status).

**2026-12-26: the address a DAV account is rooted at is known too.** A Nextcloud destination asks
for its address and for no host, and that box is required. *Replace credentials* refuses an empty
required box, and `knownConnectionValues` had no `url`: so renewing an app password meant typing
the address again (*"To continue, fill in: DAV base URL"*), to a door that does not store it. The
list answers it now for every kind that has the box, from `config` alone, as T1 decided. **Never
an address that carries a sign-in of its own** (`https://name:secret@…`): nothing refuses such an
address when it is typed, and what stands before the `@` is a secret in a box that is not one. It
stays in the row, and that box stays empty. Held by four unit cases, and by one against PostgreSQL
that sends back what the list says with a new password and fails when the address is left out
again. Found by reading every form against its door (0093's Status).

**2026-12-24: one thing beside `knownValues`, what the account is saved as (0108 T8 (e); merged in
#2514).** The panel is where a wrong address is put right now, so it says which one is saved, for a
DAV account too, whose login is in the encrypted record alone. `GET /api/connections` answers it as
`savedAs`: the login, which a migration's own page has said since the owner asked for it (2026-09-17),
and a tenant only from the settings. `knownValues` is as it was, and T2's option, handing back
identifiers from that record, stays declined for every other one. The owner reads this one with the
rest of the change.

| Task | Status | Evidence |
|---|---|---|
| T1 rotation asked for values it already held | ✅ **Fixed 2026-08-19** (owner decision) | *Inloggegevens vervangen* presented every field empty, so fixing an expired secret meant retyping the server address and the account name that had not changed. The owner chose the boundary: **prefill from `connection.config` only.** That config is plain JSONB written by the create route's builders — which server a migration talks to, where it is rooted — and the encrypted credential record is never opened, so *SECRETS NEVER COME BACK OUT* needs no exception carved into it. `knownConnectionValues()` lives beside those builders because it is where two vocabularies meet: the builders write the ENGINE's names (`user`, `mailbox`), the descriptor and every form speak their own (`username`). One translation, tested. |
| T2 what the boundary does NOT cover | ⚠️ **Recorded, because it is the case that prompted it** | The owner met this on **Dropbox**, and Dropbox is the provider it helps least: its config holds only `rootPath`, so the App key — the field they were retyping — still has to be retyped, because it lives encrypted. IMAP sources and jmap/imap targets get host, port and account prefilled; Box gets its user id; Graph gets its tenant and mailbox; Dropbox and the Google OAuth trio get nothing. That is the chosen boundary working exactly as specified, and it is written down here rather than left to be rediscovered. Widening it means returning non-secret identifiers out of the encrypted record — the option the owner declined 2026-08-18, and the one to revisit if retyping App keys stays annoying. |
| T3 the property that lets it exist | ✅ **Locked 2026-08-19** | No secret can be returned, protected twice: the candidate map names only non-secret keys, and the descriptor filter drops anything marked `secret` whatever the map says. **Mutation-verified, with a non-obvious result worth recording**: removing the descriptor filter alone does NOT fail the test, because the candidate map still holds. What fails it is the realistic future mistake — adding a secret to the candidate map — which passes with the filter present and fails by name without it. The filter is not decoration; it is what makes the map safe to edit. |

## What this is

The smallest of the open findings, and the one whose value is mostly in where the line got
drawn rather than in the code.

The tempting version of this fix reads the encrypted record and hands back "the bits that
are not really secrets" — the OAuth client id, the App key, the account name. Every one of
those is defensible on its own, and together they turn a sentence with no exceptions into a
sentence with a list. `config` has no such problem: nothing in it was ever secret, so
nothing has to be argued about.

The cost is T2, and it is real: the provider that prompted the complaint is the one the fix
does least for. Recording that plainly is the point — a fix that quietly does not address
the reported case is worse than one that says so.
