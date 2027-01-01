# Google Workspace setup — Drive, Gmail, Calendar and Contacts as migration sources

**Operator and self-host document.** The customer guide is [the Google guide](guides/en/google.md), served in the app at `/docs/google`.

The Microsoft equivalent of this guide is [`o365-setup.md`](./o365-setup.md).

This is what you do once, in **your own** Google Cloud project, to let Ownpace read a Google
account. It ends with three values — client id, client secret, refresh token — and one command
that proves they work.

## Start here: whose Google account is it?

This one answer decides whether you see security warnings at all, and it is the question the
rest of this guide assumes you have already answered. **Get it wrong and everything still
works, but with banners, a test-user list, and a token that quietly dies every seven days.**

> **A Workspace account, and you are migrating it inside its own organisation.**
> Choose **Internal** at the consent screen step below. Google skips verification entirely: no
> "Google hasn't verified this app" warning, no test-user list, no token expiry. This is most
> readers, and it costs nothing.
>
> **A personal Google account** (`@gmail.com`), or a Workspace account being read from a
> different organisation.
> Choose **External** — you have no other option — and then **set the publishing status to
> Production**. You will see an unverified-app warning once, and click through it. Do **not**
> leave the app in *Testing*: Google expires refresh tokens after **seven days** in that state,
> and a migration that runs for months will fail every week with `invalid_grant`, long after
> anyone remembers setting it up.

Migrating a whole Workspace with many accounts? Read
[domain-wide delegation](#domain-wide-delegation--one-admin-action-instead-of-n-consents)
first — it replaces one consent ceremony per person per product with a single admin action.

## Why you register the client and not us

**The same model as O365, for the same reasons.** The app registration lives in **your**
project, registered by you; the credential never leaves your custody; and revoking it is yours
— delete the OAuth client and every token dies.

That is a deliberate trade, and it is the reason this guide exists at all rather than a single
**Connect with Google** button. Ownpace is software you can run yourself, so a button backed by
*our* Google credentials would mean shipping those credentials to everyone who downloads it —
which is exactly the thing nobody should do with a secret.

What we can do — and now do — is run the consent step for you against
**your own** client: **Connect with Google**, on *Start a migration* and on the **Accounts**
page, opens Google's consent screen with your client ID and secret, and fills the refresh token
in for you. That removes
the whole of step 4 and changes step 3's redirect URI, while changing nothing about who
holds the credential. Both steps below keep their manual path for anyone who prefers it.

---

## What the token can do

`https://www.googleapis.com/auth/drive.readonly`, and nothing else. A migration reads. The
token this product mints cannot create, modify or delete anything in the source Drive, which
is a stronger guarantee than a promise in a document — it is enforced by Google.

It is a **delegated** credential: it reads the Drive of the person who consents, including the
shared drives that person can see. For a whole Workspace there is a second, opt-in path —
**[domain-wide delegation](#domain-wide-delegation--one-admin-action-instead-of-n-consents)**,
at the end of this guide. Per-user tokens stay the default: smallest access, revocable per
person, no admin needed.

## 1. The project and the API

1. [Google Cloud Console](https://console.cloud.google.com/) → create a project (or pick one).
2. **APIs & Services → Library →** enable the API behind every face this client will serve.
   Each is a separate switch, and a switch left off refuses the first request with
   `accessNotConfigured` — Google's sentence names the API and links the exact page, and this
   product shows that sentence at *Test connection* rather than the XML it arrives in.

   | face | enable | why |
   |---|---|---|
   | Files | **Google Drive API** | every Drive request |
   | Calendar | **CalDAV API** | Google's CalDAV endpoint is a Cloud API like any other |
   | Calendar, optional | **Google Calendar API** | tells a calendar somebody else shares with the account from its own, and who its own are shared with ([below](#calendar-and-contacts-as-sources)); without it every calendar is copied, and their sharing is said not to be read |
   | Contacts | **Google Contacts CardDAV API** | the same, for CardDAV |
   | Mail | **Gmail API** | IMAP itself needs no API; with this on, the `https://mail.google.com/` scope is listed in the consent screen's scope picker instead of having to be pasted in by hand |
   | Tasks | **Google Tasks API** | Google's tasks are not on its CalDAV; the Tasks face reads this API |

   Without the calendar one, a Google account connection whose consent went through cleanly
   is refused at Test with *CalDAV API has not been used in project … before or it is
   disabled* — and nothing before that point says the API exists.

## 2. The consent screen

**APIs & Services → OAuth consent screen.** Google's own page calls this place the *Google Auth
platform* (read 2026-12-25): its **Audience** page holds the user type and the test users.

You made this choice at the top of this guide. To restate it in the console's own words:

- **Internal** if the account is in the same Workspace organisation — the right answer for a
  migration, and it skips Google's verification review entirely.
- **External** only if the source is a personal Google account. Then **set the publishing
  status to Production** and accept the unverified-app warning. Leaving it in *Testing* caps
  you at 100 test users, requires adding the account as a test user, and — the one that
  actually hurts — **expires every refresh token after seven days**.
- Add the scope `https://www.googleapis.com/auth/drive.readonly`. Add nothing else: an
  unnecessary scope is a permission somebody has to justify later.

## 3. The OAuth client

**APIs & Services → Credentials → Create credentials → OAuth client ID.**

Pick **Web application** and add an authorised redirect URI:

- **Using the Connect with Google button:** add
  `https://<your Ownpace address>/api/migrations/google/callback` — the form shows the
  exact value to register when you press the button with your own client, so a mismatch is
  visible before Google refuses it.

  **If you browse to your Ownpace at a bare IP address** (say `https://100.64.0.1:3123`):
  Google does not accept a raw IP as a redirect URI, and the button will refuse with the
  same two ways out written here. Either **forward a local port** to the box and register
  `http://localhost:<port>/api/migrations/google/callback` — Google permits loopback over
  plain http, because it only redirects your browser, which is exactly where the forward
  lives — or **give the box a hostname** under a domain you own and register the callback
  under that name (a private address in public DNS is fine; Google's objection is to the
  IP literal, not the network). Until either is in place, the manual path below keeps
  working.
- **Using the manual Playground path (step 4):** add
  `https://developers.google.com/oauthplayground` instead.

Either way the redirect exists only to obtain the refresh token once; migrations use the
refresh token directly from then on.

Copy the **client ID** and **client secret**.

## 4. The refresh token

The one value that cannot be read out of a console, and there are **three ways to get it** —
the third one exists because the first two both assume you can sign in as the account being
migrated, and often you cannot.

> ### Migrating somebody else's account? Send them a link instead.
>
> If the account belongs to a colleague, a family member or a client, the honest way to get
> this token is **not** to ask them for their password, and not to sit beside them while they
> sign in. Open the person on the **Migrations** page, press **Create link**, and send
> them the link yourself. It is one link for all of their migrations: they sign in to each
> Google account of theirs once.
>
> They open it, see who is asking and exactly what will be read, sign in to Google on Google's
> own page, and press one button per account. The token goes straight into each of their
> migrations that reads that account. **You never see it, and neither does anyone else** — it
> is stored encrypted against those migrations, and not against the connection, so it gives
> nothing away about any other account.
>
> You choose how long they can connect through the link. That is a day, a week or a month.
> The same link is also their own page, with how far the copying is, for ninety days from the
> day you make it. If Google ends the sign-in, the link asks for that account again. You can revoke
> the link at any moment. If it goes astray, revoke it and make another.
>
> **We never send the link.** You do, however you normally reach that person. Ownpace never
> learns their address, which means Ownpace cannot leak it. See
> [grant links](./grant-links.md) for the whole of it, including what to say when somebody
> tells you their link does not work.

**Connect with Google does this step for you** — enter the client ID and secret from step 3
(under **Use your own Google client**, where the deployment carries a client of its own), press
it, consent in the popup, and the token lands in the field. That one is for an account you can
sign in to yourself. Sign in as the account under **Username**: Google offers it first, and its
screen also asks to share the account's email address, so the two can be compared. When another
account signs in, nothing is saved and the page says which one it was. Manually, using Google's own
[OAuth Playground](https://developers.google.com/oauthplayground/):

1. Gear icon → **Use your own OAuth credentials** → paste the client ID and secret.
2. In the scope box on the left, enter `https://www.googleapis.com/auth/drive.readonly` →
   **Authorize APIs**, and sign in as the account whose Drive is being migrated.
3. **Exchange authorization code for tokens.** Copy the **refresh token**.

> The playground is a convenience, not a requirement. Any OAuth2 authorization-code flow
> against your own client works, as long as it asks for `access_type=offline` — without that
> Google returns an access token only, which expires in an hour and cannot be renewed.

### A personal Gmail account can skip all of this — and Google would rather you did not

For **mail only**, and only on a **personal** Google account, there is a shorter road: an
**app password**. Paste it into the Gmail form's *App password* field, under
*Use an app password instead* on *Start a migration* (or set `GOOGLE_MAIL_APP_PASSWORD` on an
appliance), and leave the three OAuth fields empty. Everything
else about the migration is identical: same folders, same messages, same duplicate-detection.

**Google recommends against app passwords, and so do we.** That is not a formality:

- an app password **opens the whole mailbox**, where a consented token opens the one thing it
  was consented for. It is the wider credential, not the narrower one;
- it needs **2-step verification** on the account before Google will create one at all. Without
  2SV there is no app-password screen to find;
- **it does not exist on a Workspace account** — administrators can withdraw it, and Google has
  been removing it. If the account is in a Workspace, use the Internal consent path above: it
  has no warnings, no verification review, and no seven-day expiry.

The one real advantage, and the reason this path is offered at all: **withdrawing it is theirs
alone.** One row in the account's own app-password list, deleted, and the access is gone —
without touching Ownpace, without an administrator, and without deleting an OAuth client that
other migrations may be using. For somebody lending their personal mailbox to a migration for a
fortnight, that is worth something real.

If it is used, the daily download ceiling is **exactly the same** — Google enforces it on the
IMAP endpoint, not on the credential — so nothing about throughput changes either way.

**Treat the refresh token as a password.** It grants read access to that Drive until it is
revoked, and it does not expire on its own. It does die if:

1. **the app is External and still in *Testing*** — Google expires the token after **seven days**,
   no matter how healthy everything else looks. Check this first: it is the only cause
   on this list that recurs, and the fix is one dropdown (publishing status → Production);
2. the account's password changes;
3. an admin revokes the app;
4. the OAuth client is deleted;
5. it goes six months unused.

All five produce the same `invalid_grant` from Google, and the error message names them.

## 5. Configure it

Appliance — in `.env`:

```sh
GOOGLE_CLIENT_ID=…apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=…
GOOGLE_REFRESH_TOKEN=…
```

Managed — the same three, on the **Google Drive** form: on *Start a migration*'s
**Connect your accounts**, for **Files** under **Google** where the deployment has not declared
Google's restricted scopes (where it has, the Google account's form takes them), or on the
**Accounts** page. They are stored encrypted on the source connection under exactly these names: `clientId`,
`clientSecret`, `refreshToken`.

Then the mapping's file domain:

```json
"domains": {
  "files": {
    "enabled": true,
    "source": { "type": "google-drive" },
    "target": { "…": "your file target" }
  }
}
```

`"rootFolderId"` roots the migration somewhere other than My Drive — a **shared drive** is
named by its own id, and so is a **folder somebody shared with this account**:
"Shared with me" is a view, not a folder, so its contents never appear under My
Drive's tree — rooting a separate mapping at the shared folder's id is how such a folder
migrates. To see the ids this credential can reach, choose **Only one folder** under
**Files** on *Start a migration*'s **What moves?**, and press
**Show shared drives and shared folders** under the account on **Connect your accounts** once
it is connected — a
read-only listing through the same connector a migration uses. (Running from configuration
files instead? `pnpm exec tsx scripts/list-shared-drives.ts` and
`pnpm exec tsx scripts/list-shared-folders.ts` answer the same question.) Loose shared *files* — shared with you but not inside a folder you
can root at — stay out of scope, stated in `docs/feature-matrix.md`. `"nativeFilePolicy"` decides what happens to Google Docs; read the next
section before setting it.

## 6. Prove it, before migrating anything

**From the repo root.** The path is relative to it, and `deploy/compose` is not it — run it
from there and Node reports a missing module under a path nobody wrote.

```sh
pnpm exec tsx scripts/drive-export-stability.ts
```

Read-only, writes nothing, and answers two things at once:

- **Do the credentials work?** It mints a token and reports the scope Google actually granted,
  which can be narrower than the one requested.
- **Is a Google Doc export byte-stable?** It exports the same unchanged document twice and
  compares the bytes.

That second question used to decide whether a format could carry a given kind of file. A
Google Doc has no bytes; exporting one produces a rendering, and this product hashes what it
writes, so while a rewrite followed the bytes, two exports that differed made every pass see a
changed document and copy it again. Now a document is copied again only when Drive says it was
edited, and a renamed one is paired by its Drive id, so every format carries every kind and
nothing is refused for what it measured. The table
below is what the measurement found on one real tenant, kept as a record. Run it on your own
Drive if you want your own answer.

Run it for `export-odf`, for `export-office` and for `export-pdf` — three different renderers,
and one can be stable while another is not — and ideally against a Doc, a Sheet and a Slide.
Then keep a note of what you found.

**What we have measured, on one real tenant, five exports of each unchanged file, finished
2026-09-17.** Every combination has now been run — four kinds of file, three formats:

| | `export-odf` | `export-office` | `export-pdf` |
| --- | --- | --- | --- |
| **Doc** | **differs between exports** | the same | the same |
| **Sheet** | the same | the same | the same |
| **Slides deck** | the same | **differs between exports** | the same |
| **Drawing** | the same | the same | the same |

Two cells differ, for one reason: two exports of the same unchanged file do not come back byte
for byte the same. A Doc's `.odt` rewrites its `settings.xml` (view settings such as zoom and
cursor position, not the text), and a deck's `.pptx` changes its relationship files and themes.
**They are copied all the same**: a document is copied again only when Drive says it was
edited, and a renamed one is recognised by its Drive id, so the bytes decide nothing. Several of
the other cells come back as the same content in a re-stamped zip, which this product compares
by the document's parts rather than by the whole file, so a re-stamp is not a change; that is
what "the same" means here.

**Every format carries every kind, and you choose per kind.** Docs can arrive as `.docx` and
decks as `.odp`, or any other combination. The trade that is left is editability: OpenDocument
and Office keep a file editable, and PDF is a picture of the document rather than a document
anyone can edit again. *Start a migration* says which kinds arrive as a PDF where you choose,
under **Files** on **What moves?**, and so does the migration's own page.

***Start a migration* starts each kind on a format you can edit** since 2026-12-28 (ADR-0046,
amended): Microsoft Office for Docs, Sheets and Slides, and SVG for Drawings. You can choose
another format for each kind there, or leave a kind behind. The last screen says which format
each kind arrives in, and **Change the format** opens the same choice there. Where it names a
kind left behind, the choice is already open.

**In a mapping file, `refuse` is still what an unset `nativeFilePolicy` means**: nothing is
copied and nothing is guessed at, each file is reported by name, and you decide. A migration
that exists keeps the formats it was made with. If you want to go on editing your files you
want OpenDocument or Office, and PDF if you only need to keep what they look like.

**What "the same" is and is not.** A difference settles a cell: one counterexample answers the
question. A pass is weaker —
five tries that did not break it, on one file of that kind, on one tenant, on one day. In
particular the deck measured under `export-pdf` was a thin one; a deck carrying images, embedded
fonts or charts gives a PDF renderer more to vary, and that measurement is worth taking on your
own files if decks are what you care about.

One more thing worth knowing before you choose, because you are billed for the bytes we copy:
that same document came back as 17644 bytes of Office, 195869 of PDF, and 3127560 of ODF. That
is the same content weighing 177 times more in one format than another.

### Which credentials it reads, and where

The script goes through the same token provider a migration does, so it reads its credentials
the way that edition stores them. **Nothing secret is typed in either case.**

**Appliance** — the same three values as the step above, as environment variables:

```sh
export GOOGLE_CLIENT_ID=…apps.googleusercontent.com
export GOOGLE_CLIENT_SECRET=…
export GOOGLE_REFRESH_TOKEN=…
```

**Managed** — name a *connection*, not a mapping, and the grant is decrypted here through the
same secret store the API uses. The other three values come out of the stack's own `.env`:

```sh
cd /path/to/your/checkout            # the repo root, not deploy/compose

# SECRET_ENCRYPTION_KEY and the deployment's GOOGLE_OAUTH_CLIENT_ID / _SECRET,
# straight from the file the stack already runs on.
set -a; . deploy/compose/.env; set +a

# The in-container DATABASE_URL names `pgbouncer:6432`, which does not exist on the
# host. Ask compose which port Postgres is published on rather than assuming 5432 —
# on a shared host that port may belong to something else entirely.
hostport="$(docker compose -f deploy/compose/managed.yml port postgres 5432 | tail -1)"
export DATABASE_URL="postgresql://${POSTGRES_USER:-openmigrate}:${POSTGRES_PASSWORD}@localhost:${hostport##*:}/${POSTGRES_DB:-openmigrate}"

export DRIVE_CONNECTION_ID=…            # the Google connection's uuid, from Connections
export DRIVE_EXPORT_POLICY=export-odf   # then export-office, then export-pdf

pnpm exec tsx scripts/drive-export-stability.ts
```

A connection carrying its own client pair overrides the deployment's, as at every other door.
A Drive with no connection row yet can still be measured on managed, using the three variables
above instead of `DRIVE_CONNECTION_ID`.

### What each policy produces

One policy per migration, chosen by the owner. Every one of them asks Drive to render the
document server-side; nothing is converted here.

| Google type | `export-odf` | `export-office` | `export-pdf` |
| --- | --- | --- | --- |
| Docs | `.odt` | `.docx` | `.pdf` |
| Sheets | `.ods` | `.xlsx` | `.pdf` |
| Slides | `.odp` | `.pptx` | `.pdf` |
| Drawings | `.svg` | `.svg` | `.pdf` |

**A Drawing is the odd one.** Drive offers a Drawing only PNG, JPEG, SVG and PDF — there is no
ODG and no Office equivalent — so both document policies use SVG. It is the only vector form on
offer, it opens in LibreOffice Draw and in Word, and a PNG would be a diagram nobody can edit
again.

**Forms, My Maps, Sites, Jamboards and Apps Scripts have no export in any format.** No policy
changes that; they are reported one by one with a reason that says so, rather than pointing at
a setting that would not help.

The exported file lands under the document's name **plus the extension of whatever was
rendered** — a Doc called "Voorbeeldtekst" arrives as `Voorbeeldtekst.odt`. Without that
suffix the file holds ODT bytes under a name that claims nothing, and neither Nextcloud nor a
desktop offers anything to open it with.

### Recording a fixture while you are there

Google Drive cannot be containerised, so the connector cannot be gated in CI the way the
WebDAV one is. The substitute is a **recording** of what Drive really answered, replayed in
CI forever. Add one variable and the same run produces it:

```sh
DRIVE_CAPTURE_FILE=./drive-capture.json pnpm exec tsx scripts/drive-export-stability.ts
```

**What lands in that file is redacted**, because a fixture ends up in a public repository:
file and folder names, ids and page tokens become pseudonyms (`f1.pdf`, `folder-1`, `id-1`),
and export bodies become a sha256 and a byte length. Mime types, sizes, checksums,
timestamps, status codes and the shape of every response are kept exactly as Google sent
them — that is what a replay checks. `packages/testing/src/drive-capture.ts` states the
rule and its tests enforce it.

So the recording pins that this product parses what Drive actually sends. It says nothing
about any particular document of yours — the byte-stability verdict above is the part that
speaks to that, and it is printed rather than stored.

**Point it at a folder that has a subfolder with files in it.** When capturing, the script
also walks the folder tree and lists the first subfolder, because a Drive file has no path —
only an id and a name — so the natural key the whole ledger turns on is *composed* by this
product. That composition is the thing most likely to be wrong, and a recording of one flat
listing of the root cannot gate it. The script says so if it finds no subfolder.

---

## Gmail as a mail source

The same project, the same consent screen, the same OAuth client — steps 1–3 above are done
once and serve both. What differs is the **consent** the refresh token carries and the name
it is stored under.

**The scope is `https://mail.google.com/`, and there is no narrower choice.** Ownpace
reads Gmail over IMAP (XOAUTH2 at `imap.gmail.com:993`), and that is the only scope Google's
IMAP endpoint accepts — the granular `gmail.readonly` scopes belong to the REST API and are
refused at the IMAP door. The scope *reads as* full mail access; this product never writes
through it (the source connector has no write path, and Gmail is never a migration target),
but unlike Drive's `drive.readonly` that is a property of the product, not one Google
enforces. It is stated here because pretending otherwise is a lie an audit finds in a minute.

Mint the refresh token exactly as in step 4, with two changes:

1. The scope box gets `https://mail.google.com/` instead of the Drive scope.
2. Sign in as the **Gmail account being migrated**.

**A Drive-consented token will not work.** A refresh token carries the scopes it was
consented with, and one minted for `drive.readonly` answers `invalid_scope` the first time a
mail token is requested. That is why Ownpace stores the mail token under its own name:

```sh
GOOGLE_CLIENT_ID=…apps.googleusercontent.com   # the same client as Drive
GOOGLE_CLIENT_SECRET=…                          # the same secret as Drive
GOOGLE_MAIL_REFRESH_TOKEN=…                     # the MAIL-consented token
```

Managed — the same three, on the **Gmail** form: on *Start a migration*'s
**Connect your accounts**, for **Email** under **Google** where the deployment has not declared
Google's restricted scopes, or on the **Accounts** page. Stored
encrypted on the source connection as `clientId`, `clientSecret`, `refreshToken`.

Or, for a **personal** account only, the app password instead of all three —
`GOOGLE_MAIL_APP_PASSWORD` on an appliance, `appPassword` on the Gmail form (under
*Use an app password instead* on *Start a migration*). Read
[the section above](#a-personal-gmail-account-can-skip-all-of-this--and-google-would-rather-you-did-not)
before choosing it: Google recommends against it, it needs 2-step verification, it does not
exist on a Workspace account, and it is the wider credential rather than the narrower one.
**Configuring both changes nothing** — OAuth wins whenever it is complete, so an app password
left behind from an earlier attempt cannot quietly take over.

The mapping needs only the address, because everything else is fixed by Google:

```json
"source": { "type": "gmail", "user": "owner@example.com" }
```

**What happens to labels.** Gmail's IMAP surface presents each label as a folder, and those
migrate as folders. Its sent mail and drafts lie in `[Gmail]`, a name that holds no mail, and
go to the new account's own folders for them (2026-12-31; before, they became folders in a
folder by that name). It also presents three *views* that contain other folders' messages
again — All Mail, Starred and Important. Starred and Important are dropped (recognised by
Google's own `\Flagged`/`\Important` attributes, which survive localisation). **All Mail is
read last** (by its `\All` attribute), after INBOX, the labels, Sent and Drafts: the ledger
keys mail by Message-ID and copies a message once, into the folder where a pass first sees
it, so All Mail adds only what no other folder carried — mail archived without a label, and
mail under a label hidden from IMAP — into a folder called **Archive** on the target (JMAP:
the account's `archive`-role mailbox; IMAP: the folder the server marks `\Archive`, RFC 6154,
and a folder called `Archive` only on a server that marks none). Up to and including alpha.19 that mail was not copied at all. A
message under several labels is copied once and is not reported as a move; a sighting in All
Mail is never one. Trash and Spam are excluded from the copy by default like every other IMAP
source, while the bin is still read for deletion evidence. Mail archived after it was copied
stays where it was copied: neither a deletion nor a move. The Check compares against Gmail's
own All Mail count, so a message no pass copied fails it. It counts from All Mail's listing
only what arrived (`INTERNALDATE`) before the last completed pass started, a few minutes'
margin for the two clocks aside, and one per Message-ID, so neither new mail nor two messages
sharing an id fails it. A 90-day migration (workplan 0170) counts only its window: All Mail
is listed with the window's `since` (`UID SEARCH SINCE`) and what arrived before it is left
out. Mail left behind by the owner's choice (`left_behind`) is added to the recorded side, so
it never reads as never copied. After the switch, when Gmail cannot be asked (the account deleted, or
access withdrawn), the Check counts against the ledger, as it did before, and says so.

## Calendar and Contacts as sources

The same project, consent screen and OAuth client again. Google still speaks the protocols
this product already implements — CalDAV for calendars, CardDAV for contacts — so these
sources are the ordinary DAV connectors aimed at Google's endpoints, with one difference:
**Google's DAV endpoints take OAuth only**, so requests carry a Bearer token minted from your
refresh token instead of a password.

Both need their API switched on in the project — **CalDAV API** and **Google Contacts CardDAV
API**, under APIs & Services → Library, as in the first step of this guide. The OAuth consent
does not do that for you, and a face whose API is off refuses its first PROPFIND with
`accessNotConfigured`, naming the API and the page to enable it on.

**Whose each calendar is** needs one API more, since 2026-12-24 (workplan 0171 T6). A migration
leaves a calendar somebody else shares to its owner's own migration, and Google's CalDAV does not
say whose a calendar is. So a listing of the calendars also reads the account's calendar list
from the **Google Calendar API**: for each calendar its id, what this account may do with it, and
its owner's address. The consent is the same: that call accepts the calendar scope below. The
API is a switch of its own in the project, and nothing fails while it is off: every calendar is
copied, as before, and the log says that Google did not say whose each one is.

**Who each calendar is shared with** comes from the same API, on the same consent, since the same
day (workplan 0171 T7), and only when somebody asks for the sharing list or the report: the access
list (`acl`) of each calendar the account owns. While the API is off, or where Google refuses a
list, both say that it was not read, with Google's status and its one-word reason. They never say
that nothing is shared. What a real Google account answers has not been seen by this code yet: it
follows Google's published reference.

Each product has its own scope, and the refresh token must be consented with it:

| source | scope | appliance variable |
|---|---|---|
| Google Calendar | `https://www.googleapis.com/auth/calendar` | `GOOGLE_CALENDAR_REFRESH_TOKEN` |
| Google Contacts | `https://www.googleapis.com/auth/carddav` | `GOOGLE_CONTACTS_REFRESH_TOKEN` |
| Google Tasks | `https://www.googleapis.com/auth/tasks.readonly` | — (a Google account connection only; there is no variable for it) |

Mint each token exactly as in step 4, entering the scope above. One consent CAN carry
several scopes — if you authorize calendar and carddav together, the same refresh token
value goes in both variables — but the variables stay separate so "which consent is this"
is visible in the config. A token consented for Drive or mail answers `invalid_scope` here.

The mapping needs only the address, like Gmail:

```json
"domains": {
  "calendar": {
    "enabled": true,
    "source": { "type": "google-calendar", "user": "owner@example.com" },
    "target": { "…": "your CalDAV target" }
  }
}
```

(`"type": "google-contacts"` for the contacts domain, with a CardDAV or JMAP target.)
Managed — the Google account, which *Start a migration* uses for **Calendar** and **Contacts**
under **Google**: client ID, client secret and refresh token on its form on
**Connect your accounts**, stored encrypted as
`clientId`, `clientSecret`, `refreshToken`. The **Google Calendar** and **Google Contacts**
cards make no new migrations since workplan 0153: the **Accounts** page keeps them for the
accounts added with them, and *Start a migration* offers such a saved account where it carries
exactly what was ticked.

**What only a real account can prove** (owner runbook, Stage 6): that Google's principal
URLs answer this connector's discovery walk and that its sync-token behaviour matches the
RFC 6578 path this product uses everywhere else. The connectors are proven against
RFC-shaped servers; Google's dialect is the thing to verify once before trusting a schedule.

## What a Drive migration does not do yet

Stated here rather than discovered:

- **No incremental delta.** Every pass lists every folder. The ledger still makes the second
  pass copy nothing — it costs a listing, not a re-copy. (Drive's `changes.list` reports the
  whole drive, and using it per folder would reproduce a defect this product has already paid
  for once.)
- **Deletions are never taken from Drive's `removed` signal.** Google sets it for losing
  access and for sharing changes, which are not deletions, and this product treats a reported
  removal as *known* rather than suspected — so a Drive source still reports none of those.
  What it DOES read is the owner's **bin**: a file found trashed is a deletion the owner
  performed, reported at once with positive evidence, and the Deletions queue may offer
  removing the target's copy on it. An emptied bin falls back to absence-counting.
- **A moved or renamed file leaves the old copy on the target.** It is detected and reported;
  making the target follow it is an action you approve per file, from the Moves queue. Every file
  is recognised by its Drive id, so renaming one is reported as a move, never as a deletion, also
  when it changed meanwhile, and a Google Doc, Sheet, Slides deck or Drawing whatever format it is
  exported in.
- **Two files with the same name in the same folder both come along, under two names.** The
  natural key is the path, so the oldest keeps the name and the next get a number before the
  ending: `scan.pdf`, `scan (2).pdf`. Two folders of one name are copied as one, and a slash in a
  folder's name becomes a dash (workplan 0042 T11).

## Google Photos, and the device backups

**Photos are not migrated, and the reason is Google's, not ours.** Since 31 March 2025 the
Photos Library API no longer lets a third-party application read a person's library: an app
may see only the items it uploaded itself, or items the person picks by hand in Google's own
picker, one selection at a time. A complete, unattended copy of a photo library through the API
is therefore not possible for any product, and a connection that offered it would be promising
something Google refuses. The complete route Google leaves open is **Google Takeout** — the
person exports their library as an archive — which is a snapshot to download rather than an
account to read, and so a different kind of migration than the account faces on this page.
The **Export archive** card reads a Takeout of Google Photos:
[`archive-setup.md`](archive-setup.md) says how to ask Google for one, and where it has to be
for the card to read it.

**And the obvious hope does not rescue it.** Google publishes a Data Portability API for
people in the European Economic Area, the United Kingdom and Switzerland, built to satisfy
the Digital Markets Act, which sounds like exactly the answer. Its full list of scopes was
read on 4 September 2026, and again on 28 September 2026, when it held 73: **Google Photos is
not among them**, nor is Drive, Gmail, Contacts or Calendar. What it carries is search and
activity history, Chrome, Maps contributions, Play and YouTube, and since 11 December 2025
Pixel and Nest data too. The two scopes that look like photos are not: one is what you
posted *on Maps*, the other is Street View uploads. So a photo library now has two separate
reasons to be out of reach, and Takeout is not a workaround while something better arrives —
it is the only complete route there is. (The three regions and the Pixel and Nest date are
from Alphabet's [EU DMA compliance report](https://storage.googleapis.com/transparencyreport/report-downloads/pdf-report-bb_2025-3-7_2026-3-6_en_v1.pdf)
of 6 March 2026, paragraph 53 and its footnote 25; the scopes are from the API's own
discovery documents, `v1` and `v1beta`, at their revision of 24 September 2026.)

**Device backups** (the "Back-up van apparaat" line in Google's storage overview) are Android's
own app-and-settings backups, readable only by an Android device signing in. They are not data
this product can or should read, and they stay where they are.

That is why the measured Drive figure on a connection matches Google's own *Google Drive* line
and not the storage total: photos, backups and Gmail are counted by Google under their own
headings, and Ownpace measures each face it can reach under its own.

---

## Domain-wide delegation — one admin action instead of N consents

A Workspace admin can authorise a **service account** to impersonate users, once, for an
enumerated list of scopes. Use it when per-user consent ceremonies do not scale; skip it
for a handful of accounts. **Read the width before choosing it: the key can read every
user in the domain for the authorised scopes.** Each mapping still names exactly one
account (the subject); what widens is the credential, not any mapping.

1. **Create a dedicated service account** (IAM → service accounts) in any Google Cloud
   project — no roles, nothing else on it. Its only job is this migration.
2. **Generate a JSON key** (keys → add key → JSON). This file is now the most sensitive
   secret in the migration; treat it like one.
3. **Authorise it in the Admin console**: Admin → Security → Access and data control →
   API controls → **Domain-wide delegation** → add the service account's *client id* with
   ONLY the scopes the chosen products need — never a superset "to be safe":

   | product | scope |
   |---|---|
   | Drive | `https://www.googleapis.com/auth/drive.readonly` |
   | Gmail | `https://mail.google.com/` |
   | Calendar | `https://www.googleapis.com/auth/calendar` |
   | Contacts | `https://www.googleapis.com/auth/carddav` |
   | Tasks | `https://www.googleapis.com/auth/tasks.readonly` |

4. **Configure it**: on *Start a migration*'s Google form, answer **Yes** to
   *Is this a company account with an administrator?* (on the **Accounts** page the field is
   in plain view), paste the whole key file into "Service account key", and state each
   migration's account under **Username**. (If you run Ownpace yourself from
   configuration files, the same key goes in `GOOGLE_SERVICE_ACCOUNT_KEY`, with each
   mapping's account as `user` — for Drive too.) The
   refresh-token fields stop being required; the refusals will say so if something is
   missing.
5. **Revoke at cutover.** Delete the Admin-console delegation entry (and the key) when the
   migration finishes — the credential's lifetime is the migration's, and this step is as
   much part of the runbook as step 3.

A mint-time `unauthorized_client` means step 3 is missing or lists the wrong scope — the
error names the client id and scope to add. An `invalid_grant` usually means the subject
is not a user in the domain.
