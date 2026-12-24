# Workplan 0108 — the link that grants

> **In one line:** Grant links: the `mapping_link` bearer table and middleware, the public `/grant/:link` page where a migrated person gives Google consent for their own migration, with account binding, withdrawal, audit rows and a per-tier live-link limit.

## Status — 2026-12-24 (update this block at the end of every session)

**2026-12-24, later: the address of a saved account can be put right (T8 (e)).** *Reconnect* had
compared the account that signs in with the saved account's own address since the day before, and no
screen changed that address. The owner, asked whether somebody may change it (0006 §AH, question 12):
*"yes to all"* (2026-12-24). For alpha.44, merged in #2514 (*was:* built).

- **Where.** The username box that was already in the panel of *Reconnect* and *Replace credentials*
  is where. What is typed there is what the account becomes, for sources and destinations. A line
  under the box says from which address to which, and when that is possible, while another one is in
  it; the window of *Connect with …* is compared with the address in the box; a refusal is the
  server's sentence in the reader's language, with the panel as it was.
- **The rule** (`apps/api/src/routes/saved-address.ts`). A change never makes a migration read, or
  write, somebody else's account: what was copied from the first would be missing at the second, which
  this service reports as deleted there, and both would end in one destination. So:

  | Case | Answer | Why |
  |---|---|---|
  | The same name: other capitals, Gmail's dots at Google, a character nobody can see | As a plain *Reconnect* | One account. The character goes out of every copy; the spelling stays, because a calendar's place in the ledger can hold it. A login that is no address is only itself: a server may tell `Jan` from `jan` |
  | No migration on the account holds an item, and no pass of one runs | Taken | Whoever the new one is, nothing of the old one is there to go missing. Every migration on the account counts, whoever's data it names: mail is read under the account's own address |
  | The same, and a pass runs | Refused until it is done (`pass_running`) | It may be copying its first item from the old one |
  | Copied, and the sign-in the account has is the new one's account: the same name, and at Microsoft in the same directory | Taken, but not at Google where mail, a calendar or a contact was copied | Files and tasks, and everything at Microsoft and Dropbox, are the sign-in's own, so nothing changes in what is read. Google is asked for the other three by the address, and serves a calendar somebody shared: what was read under the old one was that account's |
  | Copied, and the sign-in the account has is somebody else's | Refused | Theirs is what was copied, whatever address stood beside it |
  | Copied, and that sign-in no longer works, or a password, a key, an app password or an organisation's own app | Refused (`address_not_changed`) | Nobody says that the two are one. A server says that a login fits its password, and not whose a second login is |
  | The same, and Microsoft names the old address for the new sign-in too | Refused. Under the saved address that sign-in is still taken, by a plain *Reconnect*, as since 2026-12-23 | An address moves: a successor's account has it as well, and a personal and a work account can have the same one |
  | An item that only failed | Counts as copied | Its state does not tell whether a copy stands behind it, and the folders of a migration are held by the same question (`hasCopiedAnything`). So the refusal says that copying has begun |
  | Two logins: Infomaniak's mailbox beside its account, and an account that goes by two names (below) | Each by the data types that go by it | A mistake in one is not kept by what the other one copied |
  | An account saved without an address: a Dropbox or a single Google Drive one from before 2026-12-23 | By the rows above, where the sign-in it has says whose it is. Taken where that one says nothing any more | There is no address to compare with. Nobody can tell then, so the page has shown who signed in, and asked; a refusal would leave each of those accounts without a way back |

  A refusal says both ways on: the address it is saved as, or the other one as an account of its own
  with a new migration.
- **What each kind did before, and does now.** It is one door for all, so one rule for all:

  | Kind | Until now |
  |---|---|
  | Google, Gmail, Google Calendar, Google Contacts, Google Drive, Microsoft, Dropbox (sign-in) | Refused, naming both. The address is compared, and Google's mail, calendars and contacts are asked for under it |
  | A Google account with a service account's key | Drive went on as the login that was typed, the rest under the saved one |
  | IMAP (both sides) | Tested and read under the saved login with the new password; the page showed the new login |
  | Apple | Mail under the saved login, the other data types and the test under the new one |
  | CalDAV, CardDAV, WebDAV (both sides), Nextcloud, Soverin, Cirrux, Infomaniak | Every migration went on with whichever login was typed. The box came up empty |
  | JMAP | Mail under the saved login, the rest under the new one |
  | Infomaniak's mailbox login | Mail went on into whichever was typed |
  | Box's user ID | Dropped, and answered as replaced |
  | Microsoft 365 through Graph or IMAP | The mailbox and, through Graph, the tenant stayed as they were, and it answered as replaced |

- **Every copy of the address** changes in one transaction: the account's settings and credentials, its
  mailbox row, each migration's own copy where it names the old one, and the account's name where that
  is its address. A migration's other settings stay, a calendar somebody shares that is copied anyway
  among them (0171 T6): that choice names the calendar, and not the account. An address in the record
  of what happened stays what it was: the audit log, a migration's name, the address a person is
  written to, a change of address somebody declared. Links and mails read the account when they are
  made, so they follow. Where nothing was copied, what was noted of the old address goes too (how far
  it was read, its counts, its check, its first copy, its list of shares), and a new count is asked
  for. At Google, after a change of the second kind, that holds for mail, calendars and contacts; its
  files are listed once in full, and none is copied twice. A finished migration keeps its record.
- **An account that goes by two names.** A replacement before this one stored another login in the
  credentials alone, and what goes by the one in the settings stayed there: the mail of an Apple or a
  JMAP account, and all but the files of a Google one with a key. A new password or key for the login
  beside it is taken, and leaves each where it is. Any other address is judged for each by what goes by
  it, and makes the two one again; so is a sign-in or an app password in place of a key, which has no
  login beside it. IMAP and Microsoft 365 read under their settings alone, so they have the one there.
- **Who comes meanwhile.** The change holds the account's row and its migrations' rows. A pass writes its
  run row before it reads the account, and that row waits for the migration's: it either ran first, and
  the change is refused, or it begins after and reads the new address. The question is asked again with
  the rows held, so a first item copied while the new sign-in was tested is seen too, and a person who
  connected it meanwhile. One who signs in or types a password on their link after that waits for the
  account's row, and is then compared with the new address (`holdForAGrant`), so nothing for the old
  one is kept. A plain *Reconnect* that was being tested when the address changed is refused
  (`changed_meanwhile`), or it would have signed the account in as the old one again. And an edit of a
  migration, which lays the settings over what it read, holds its row while it does (0137 T4), so it
  waits too and brings no old address back.
- **The doors.** All of *Reconnect*'s: a closed organisation, the texts not accepted, the budget of
  tests, a destination that a person connected. Two are this change's own, because it changes what is
  copied: an organisation the operator holds (409 `organisation_held`; a plain *Reconnect* under a hold
  goes on, as before), and a source a person signed in to on a migration of theirs
  (`connected_by_the_person`). There is no gate by role at these doors, for this as for *Reconnect*: it
  waits for the owner (0137 T2).
- **The record.** `connection.credentials_replaced`, as before, with `addressChanged` and
  `tenantChanged`: whether the one that was asked for was stored. Never an address.
- **Microsoft's tenant goes by the same rule**, at the same door, and is tested and stored where it
  is read. For an account that signs in, the sign-in it has must be the same account's as the new
  one, also where it was saved without a tenant, and where one is dropped because another app came
  without it: a guest in another directory has the same mail address there, and other files. Where
  the old sign-in no longer works, the directory of the new one can show it: the saved tenant is
  that directory's id, or the domain of the sign-in's own name. `common` is what is asked where none
  is saved, so dropping it changes nothing. A tenant stored in a form that is refused since alpha.27
  can be asked nothing any more, so the right one ends it, for a member's own account and not for a
  guest's or a personal one. Its box is in the panel now, beside the two of one's own app.
  `PUT /api/migrations/{mappingId}` refuses a tenant, an address and a user ID in words, where it
  answered 200 and stored none (0125).
- **Managed only.** The appliance has no saved accounts to reconnect: its accounts are its mapping
  file's, and it does not serve these routes. The refusal of `source.account` and `source.tenantId` is
  in the table both editions read, and is left out of what the appliance compares at boot: no snapshot
  stored before has them, so its first boot would have refused every running migration.
- **Left as it is.** The host, port and address of a server in the same panel are still not stored.
  An account that waits for a person's sign-in or password has no such panel, so one saved for them
  under a wrong address is saved again. An account whose sign-in turned out to be somebody else's
  goes back to the one it is saved as at a plain *Reconnect*, whatever was copied from the other:
  its address was right, and a *Test* has said to do so since alpha.42. One whose saved login cannot
  be read any more takes the one that is typed, as before: nobody can say which it was. The shared
  addresses that were found in a tenant's directory (0027) stay in their list when the tenant
  changes, as one that has gone since does; nothing is copied by that list. Who holds a sign-in is
  not kept beside it, so once the old one no longer works nobody can say that a new one is the same
  account's. A server with DAV or JMAP can name the account behind a login, as long as the old
  password still works; it is not asked.
- **Proved by** `an-address-put-right` (API, every kind on both sides; PostgreSQL, with a pass beside
  it; page, in both languages) and a case on a phone's width in `test/ui/managed-ui.ui.test.ts`.

**2026-12-23, later: a member's own sign-in is asked whose it is too (T8 (e)).** T8 (b) bound a
grant link to the account the page names. The member's own door never asked. *Connect with Google*,
*Microsoft* and *Dropbox* saved whatever sign-in came back under the address in the form, and
*Reconnect* saved it over the account. Google Drive and Tasks, and everything at Microsoft and
Dropbox, read the account that signed in. So a member who prepared a relative's move in a browser
of their own could copy their own files into the relative's new account, while every screen named
the relative.

- **Built.** The press names the account. It is kept with the pending consent on the server, never
  in the redirect, and the callback compares it with the account the provider says signed in, by
  (b)'s own rules (`apps/api/src/routes/migrations/own-sign-in.ts`). Google offers it first;
  Microsoft asks which account. Google is asked for `openid` and `userinfo.email` beside the data,
  as a link asks; Microsoft and Dropbox were asked enough already.
- **Three answers.** The named account: its sign-in is saved at once, as before. Another account:
  nothing is handed back (403) and nothing is saved, and the window and the page say who signed in,
  who was named and what to do. Nobody can tell: the page says whose sign-in it is, or that the
  provider did not say, and saves nothing until the person presses the form's own button.
- **Why "nobody can tell" is no refusal here,** as it is on a link. A link's check keeps out
  somebody the link was forwarded to. Here the one who signs in is the member, who may save any
  sign-in they hold and can paste one by hand. The check is against a mistake, and a mistake is
  prevented by saying it. A refusal would leave somebody whose provider, or whose own app there,
  does not say who signed in with no way to connect anything at all.
- **The address is always there.** In the app the button is greyed out until the username is filled
  in, for all seven kinds with such a button, so it stays required: the API refuses a consent that
  names nobody (`account_required`). *Reconnect* names the saved account by its id, and its own
  address is read on the server; since 2026-12-24 another address in the box is the one compared.
- **The two kinds that kept no address,** Google Drive on its own card and Dropbox, asked for one
  and dropped it. Such an account is not refused for want of one: the page says whose sign-in it
  is, and since 2026-12-24 the sign-in it had is asked too (above). New ones keep the address, and an
  old one keeps the one typed at its next *Reconnect*. For the same reason a grant link for either
  was refused with `no_named_account`; it can be made now.
- **The doors that save a sign-in** ask the provider too (`apps/api/src/routes/whose-sign-in.ts`),
  because a refresh token can be pasted. Adding and replacing refuse another account's (409
  `another_account`), and the one it had stays. A *Test* takes nothing away: it says when a saved
  account holds another one's sign-in, and whose it is where the account has no address. For a
  member's sign-in from before this day Google names nobody, so Drive is asked where it may be read.
- **Left alone.** Connect Cirrux Drive, which is bound to its workspace (0160 T5). A migration
  created through the API with its sign-in in the same request: no screen sends one, and nothing at
  that door tests what it is sent.
- **Not seen yet:** a real provider's answer. Every test stands in for it; the walk with two
  accounts is `docs/owner-test-runbook.md`, Stage 8, step 2.
- **Read a second time the same day,** by somebody who had not built it. Changed for it:
  - Microsoft was sent the account's address and `prompt=select_account` together, which its
    [documentation](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc)
    rules out; its own sign-in library leaves the address out there, because the service refuses the
    two. Grant links had sent both since alpha.20 (0171 §3.3). Both doors send the question alone
    now. The address alone is the other choice, and was built for a few hours. But without the
    question the documented default is *"to either sign in the sole current user, show the account
    picker if there are multiple users, or show the login page"*, and no page says that a hint
    changes it. So somebody signed in to another account could have got that one back at every
    press. No real Microsoft link has been seen here yet.
  - With two saved accounts open on one page, an answer names the one it was for, and the other does
    not take it. Two windows can be open where the browser refused the first and the link was used.
  - A sign-in the person was asked about and did not say yes to goes out of the form with the
    question: at the next press, and when the panel or the form is closed. The form's own button is
    still there after that, and would have saved it without a word.
  - An account saved without an address keeps a typed one only where the provider confirmed it.
  - Characters nobody can see, as an address copied from a page can carry, make no other account, on
    a grant link either (2026-12-24). And no door saves one any more, for any account or login
    (`nameToSave`), a user name somebody types on their link's page (0174) among them. Google's mail,
    calendars and contacts are read under the saved address, so a link could let the right person in
    and the first pass still be refused. An account saved with one before keeps it until its next
    *Reconnect* (above): its link asks for the address as it reads, its passes for the one that is
    saved.
- **An answer names the press it is for** (2026-12-24, for alpha.43, in #2506): the `state` of the
  address that press was given. Until then it named the saved account it was for, and a new one has
  no name yet.
  So where two windows were open at once at one provider, two new accounts on one page (Gmail and
  Google Drive, on *Start a migration*) could take each other's answer, and of two saved ones the
  first heard nothing. Each takes its own now, whichever comes first. A press that is over takes
  nothing: a panel closed while the server was still asked opens no provider's page, offers no link,
  and closes the blank window it had opened. The answer names the saved account as well, for a page
  that was open before this.
- **For the owner, and answered on 2026-12-24** (above). *Reconnect* read the saved account's own
  address, and no screen changed that one. So an account saved under another address of the same
  person's, or with a typing mistake that nothing compared before, was refused at every try, naming
  both; the way out was a new account. So it was for a Google account saved with a character nobody
  can see: its mail, calendars and contacts were asked for under the address with it. A *Test* says
  who this is for, and takes nothing away.
- **Proved by** `a-sign-in-that-was-somebody-elses` (API, 68; page, 66),
  `an-answer-that-names-its-press` (page, 6) and `a-saved-sign-in-asked-whose-it-is` (API, 82).

**2026-12-23: a grant taken back stops a count, a check and a read-back that are running (T8 (c)).**
T8 (c) stopped the passes: a running one before its next data type, and since 2026-09-29 between two
items. A discovery, a verification and a confirmation asked only whether the organisation was closed
(0139 T7), so one that was under way when the person pressed *Withdraw access* read their account, or
the copies in the new system, to its end. They ask one question now, `accessEndedNow`
(`packages/ledger/src/organisation-open.ts`): has the organisation closed, or was this migration's
grant taken back? It is asked where 0139 T7 asked the first half: before each collection a discovery
lists, before each listing and each sample of a verification, and before each item a read-back reads.
A discovery and a verification end with the refusal the builders give; a read-back closes its row
`cancelled`, and *Confirmed* says that the permission was taken back. A read-back, or any part of
one, that begins after the withdrawal closes the same way, where it left every data type out and
called itself done. Once access is given again, a press starts a read-back of its own, also while a
job of the closed one is still on the queue (0117 T2). Not asked: whether the migration is paused,
which is where one that was not started yet is counted. Guard:
`apps/worker/src/jobs/a-run-that-read-on-after-the-close.unit.test.ts`, eight more cases.

**2026-10-05, later: the web image's error log writes critical errors only.** The owner, on the
known gap below: *"critical errors only"*, the recommended choice.
- **What changed.** The server in `apps/web/nginx.conf.template` now says
  `error_log stderr crit;`. nginx ends every error line with the raw request line, the upstream's
  address with the path, and the Referer, and cannot redact them. At the image's level, `notice`,
  a grant or view link was written whole: when the API's name did not resolve (the api container
  gone), when the API refused the connection (restarting), on a timeout, on a premature close, on
  a body above 8 MB, on a body nginx kept on disk (a warning), for a directory asked with a query,
  and when the page was missing from the image. None of those is critical, so none is written now.
- **The trade: no upstream detail in that log.** A 502, 504 or 413 still shows in the access log,
  with its status and `:link`. The API's own log says why only when the API itself failed. A 413
  is nginx's own refusal of a body above 8 MB, made before the API saw it, and its size is no
  longer logged anywhere. When nginx refuses the API's answer (a header too large or malformed: a
  502) or the answer is cut short (logged as a 200), the API's log shows the 200 it sent, and no
  log says why. When the API is down, the web container's log no longer says so:
  `docker compose ps api` and the API's log do. When the API is up and the web container cannot
  reach it, no log says why: the runbook's API row now asks the web container itself
  (`docs/incident-runbook.md`).
- **What crit still writes, it writes whole.** A file nginx cannot read for a reason other than
  its absence (permission denied, no file descriptors left), a full disk under a request body, no
  memory, no connections left (an `alert`). Each such line names the request that met the
  failure, link and all. Each is the machine failing, and somebody must see it.
- **Known gap, for the owner (the review of this change).** A visitor without a credential can
  bring some of those failures about: overload, when nginx runs out of connections or
  descriptors, and a disk filled by request bodies nginx buffers to it (up to 8 MB per `/api/`
  request). The line nginx then writes may name another visitor's request, with its link. Checked
  on nginx 1.24 with this template: both kinds were written to stderr with the link, and nothing
  reached the main level. On main the same lines were written at `notice` too, so this is not a
  regression. Only `emerg` would keep them out, and it would hide those failures with them. Left
  at `crit`, the owner's choice; the owner may revisit it.
- **`stderr`, not `/dev/stderr`.** The same place: Docker's pipe, where the image already sends
  its error log. nginx writes to `stderr` without opening it. Opening `/dev/stderr` fails where it
  is a socket: under the test runner, `nginx -t` refused it with *"open() "/dev/stderr" failed (6:
  No such device or address)"*.
- **The image's main level stays at `notice`.** A connection logs through its listening socket's
  log, which is the default server's, and a request through its server's. This server is the only
  one. So the main level keeps nginx's own lines: start, stop, signals, a worker's exit, a config
  it refuses, and the resolver's own errors (*"recv() failed (111: Connection refused) while
  resolving, resolver: …"*), which name the resolver and no request. Checked on nginx 1.24 with
  the resolver unreachable: that line went to the main level, and the request's own *"api could
  not be resolved"* line did not.
- **The public site's nginx is unchanged** (`deploy/compose/www-nginx.conf`). It has no link
  route, its access log writes the request line whole by design, and the app's pages send it no
  Referer (`no-referrer`, 0158; across hosts a browser sends at most the origin anyway).

**Evidence:** the guard first, red on main at f2de156c:
`scripts/an-error-log-that-kept-the-link.unit.test.ts` 5 failed, 13 passed (18). It runs the
rendered template on a real nginx (1.24 here) behind the image's own main level and http block,
with the API by its name through a resolver, and makes nginx write each line above for a request
whose path and Referer carry a link. On main, the main-level log held 8 lines with the link, one
per case that writes one, and the two critical lines went there too. Green after: 18 of 18. After the run the main level holds 13
notices (start, stop, signals), nginx's stderr holds the two critical lines of a request without
a link, and the access log holds every status with `:link`. Mutations, each caught: the level
`notice`, `error` or `warn` (3 failed each), the directive removed (5), moved into
`location /api/` only (4) or `location /` only (3), `/dev/stderr` (1, and `nginx -t` refused it),
a location setting its own (1). The harness that runs the template on a real nginx moved to
`scripts/nginx-on-this-machine.ts`, shared with `what-a-browser-may-do-with-the-app` (60 of 60
before and after).

**2026-10-05: the logs drop the link in any case.** The owner asked for it: *"Redact link
credentials in logs regardless of case."* The review of #1495 found it. Every pattern that drops
a link knew `grant`, `view` and `api` in lower case only. The API's access log wrote the link of
every request those patterns missed, so `POST /API/GRANT/<link>/x` was written in full. Express
routes without regard to case, its default: `GET /API/GRANT/<link>` reaches the grant route's
link check. The web app's router matches without regard to case too (React Router's default;
`AppRoutes.tsx` sets no `caseSensitive`), so `/GRANT/<link>` opens the grant page. The web
image's nginx serves that page and logged its path in full. Each call the page makes carries that
address as its Referer, and both logs wrote it in full.
- **Fixed:** the route words now match in any case, in every place that drops a link:
  `LINK_SEGMENT` and `REFERRER_LINK_SEGMENT` in `apps/api/src/access-log.ts` (the `i` flag), the
  two link `map` rules in `apps/web/nginx.conf.template` (`~*`), and `reportablePage` in
  `apps/web/src/services/problem-report-service.ts`. The route keeps the case it came in; only
  the link becomes `:link`. A lower-case path is logged byte for byte as before.
- **And in any spelling (the review of this change).** React Router 8.4 decodes the path before
  it matches, so `/%67rant/<link>` opens the grant page too, and its calls carry that Referer.
  nginx wrote the page's path in full, and both logs wrote the Referer in full. We chose to
  redact these forms, not to refuse them: a refusal on the page would come after nginx had
  logged the request. Each letter of a route word may now be its percent escape, in every
  pattern above (`/%67rant/:link`). The pattern reads the escape as written and decodes nothing,
  so the route is kept as it came. An escape encoded twice opens no page and is left as it was.
  Express does not route an escape (a 404), but its line drops the link too.
- **The report page drops a link in any case and spelling too.** No grant or view page links to
  it: the report route is behind sign-in, and a link holder has no account.
- **The scheme is read as before.** A Referer whose scheme is not in lower case was never taken
  for a URL, and is still written "-". The API checks that first (`ABSOLUTE_URL`, unchanged). In
  nginx that rule now comes before the link rule, so the caseless rule sees only what the API's
  would. The host was always read in any case.
- **Two more lines kept a link (the review of this change).** A link with a malformed escape
  (`/api/grant/<link>%ZZ`) made Express's router throw "Failed to decode param '<link>%ZZ'". The
  last handler answered 500 and logged that message whole. Now `apps/api/src/undecodable-path.ts`
  answers it as the caller's 400, `path_unreadable`, and logs the method and the path with
  `:link`. And a request with an absolute target (`GET http://host/api/grant/<link>`) reaches
  the route by its path, but its line kept the link. `loggableUrl` now reads a scheme and a host
  before the route. Only a direct connection to the API can send that form; nginx passes the path
  alone.
- **Covered without a change:** the server's own report page (`problem-report.ts`) and #1495's
  unreadable-body line (`unreadable-body.ts`, on main since #1495) both write the path through
  `loggableUrl`. That line is now guarded through the real app: a bad JSON body to
  `POST /API/GRANT/<marker>/x` is written `POST /API/GRANT/:link/x`. `pageForLog` (a page's
  unreadable-answer report) keeps lower-case words only and writes `:id` for anything else, so a
  capital was already dropped. The public site's nginx has no link route.
- **Known gaps, for the owner.** The web image's nginx **error log** writes the raw request line,
  the upstream URL and the Referer, link and all, in any case. nginx cannot redact it. It writes
  such a line when the API is down or restarting, on an upstream timeout, on a premature close,
  and on a body above 8 MB. The image keeps the stock level, `notice`, sent to the container
  log. This was there before, and has nothing to do with case. The fix is a decision about that
  log's level or where it goes: `error_log /dev/stderr crit;` in this server would drop the
  upstream lines (the access log still shows the 502, 504 or 413), at the cost of their detail.
  Follow-up: the owner decides. *(Decided later the same day, "critical errors only", and built:
  see the entry at the top.)* NetBird's proxy also keeps the full path in its own log (0139);
  that is outside this repository.

> **2026-10-05 (workplan 0158 T1):** the app's pages now send `Referrer-Policy: no-referrer`, so
> a call a grant or view page makes to `/api/` carries no Referer, and the error log's Referer
> field no longer holds the link. Its request line and its upstream URL still do, for every
> `/api/grant/<link>` and `/api/view/<link>` call, so the owner's decision on that log is still
> open. *(Decided later the same day: critical errors only. See the entry at the top.)*

**Evidence:** guards first, red on the unchanged patterns. The API's and the scripts'
`a-log-that-kept-the-link`: 12 failed, 51 passed (63). The web's `a-report-that-reaches-a-person`:
1 failed, 16 passed (17). Green after: 63 of 63, 17 of 17. One test goes through the real API
app: `POST /API/GRANT/<marker>/x`, `GET /API/GRANT/<marker>` (it reaches the grant route's link
check, not a 404) and `GET /Api/View/<marker>`, with mixed-case Referers. No line from the access
log, `log` or the console holds the marker. The scripts guard now reads each map's operator and
fails a link rule written with `~`. Two mutations were caught: the link rule moved back before
the scheme rule (1 failed), and the URI map back to `~` (9 failed). On a real nginx 1.24, the
rendered template passes `nginx -t`. Live requests through the old and the new template:
mixed-case paths and Referers kept the marker before and `:link` after, and every lower-case
line is the same.

**Evidence for the review's findings:** guards first again, on main at d6d5f5a1 (#1495 merged).
The API's `a-log-that-kept-the-link`: 14 failed, 24 passed (38). The scripts guard: 3 failed, 52
passed (55). The web test: 1 failed, 17 passed (18). Green after: 38, 55 and 18. Through the real
app: a page Referer `https://host/%67rant/<marker>`, `GET /api/%67rant/<marker>` (404), the bad
JSON body, `GET /api/grant/<marker>%ZZ` and `/api/view/<marker>%E0%A4%A` (400, no reference), and
two absolute targets on a raw socket. No line holds the marker. Five mutations were caught: no
escapes in `access-log.ts` (23 failed), no origin before the route (2), the decode handler
unmounted (1), the nginx URI rule back to the plain words (11), and no escapes in
`reportablePage` (1 in the scripts guard, 1 in the web test). On nginx 1.24 the rendered
template passes `nginx -t`, and the access log wrote `/%67rant/:link`, `/gr%61nt/:link?...`,
`/%56IEW/:link` and the Referer `https://app.example.test/%67rant/:link`. Its error log wrote
each of those requests in full.

**2026-09-24, night: a link can be reported without a reply address.** The owner, asked whether
it should: *"should link reports be allowed without a reply address? Yes"*.
- **The form:** the address is optional (*"Only if you want an answer; we use it for nothing
  else."*), and a report is sent once it says what makes the person doubt the link. An address
  that is typed is still checked, and an empty field counts as none. Sent without one, the person
  is told: *"Without an address, we cannot answer you."*
- **The ticket:** Zammad needs a customer for every ticket, so a report without an address is
  filed under the helpdesk's own user, the one `ZAMMAD_TOKEN` belongs to (`GET
  /api/v1/users/me`, asked only then). Nothing is sent to an address nobody gave. Its note says
  *"Reply to: none. The reporter left no address, so nobody can be answered"*. The helpdesk not
  saying who it is makes the report undelivered, with a reference, like any other failure.
- **What stays:** the limits (three a day per link, thirty an hour for every link), which are
  now the only thing between a minted link and the helpdesk; the internal note; and the facts.

**Evidence:** the API's `a-link-that-can-be-reported` 13 → 18: taken without an address and
filed under the helpdesk's own user with the note's line; an empty or blank field or `null` is no
address; nobody is asked who the helpdesk is when an address was left; undelivered, and no
ticket, when the helpdesk will not say; never built without somebody to file it under. The web's
10 → 11: the form sends without an address and says nobody can answer, the field is not
required and the button waits only for the words, and the service sends a body without one.

**2026-09-24, later: T8 (d)'s report is built: "Report this link" reaches the owner's helpdesk.**
The owner's answer on where a report goes: *"yes, the problem report forms"*, the Zammad of
workplan 0130. The person holding a link can tell the owner they doubt it, from the page,
without an account.

- **Where:** on the grant page, under *"Do you know who asked? …"*, and on the progress page,
  for somebody who granted and then had doubts. Only where a helpdesk is set up (`ZAMMAD_URL`
  and `ZAMMAD_TOKEN`, the setting 0130's form uses); otherwise it is not offered.
  *(2026-09-28: also where the API's mail is set up and there is no Zammad. The report then goes
  as one mail to the support mailbox, with no Reply-To (0130 T5). It is not offered only where
  neither is set up.)*
- **Who may report:** a link that still opens its page, at its own door (`POST
  /api/grant/:link/report`, `POST /api/view/:link/report`). A used, revoked or expired link
  cannot: nothing more can happen through it, and a person who granted keeps the progress
  link to report from.
- **What they give:** what makes them doubt the link, and an address to reply to, typed and
  not verified. Before anything is sent, the form says the report goes to the Ownpace team and
  not to the organisation that asked, and what goes with it.
- **The ticket:** a fixed title, the reply address as its customer, so the owner's reply
  reaches them, and one **internal note**. It is internal because a progress link does not
  show the addresses, neither page shows the ids, and the address the helpdesk knows the
  reporter by is only as good as their typing.
- **The note:** first the facts from the rows, one line each: the link's id (never the link),
  the organisation and the migration with their ids and state, who issued the link, from, to,
  and whether access was given. Then, under *What they wrote*, the reporter's words. The
  organisation typed its own name, accounts and host, and may be who the report is about, so
  a line break in any of them becomes a space: none can write a false line into the note.
- **The limits:** three reports a day per link, and thirty an hour for every link together,
  one count for both doors. Only a report that parses counts.
- **Afterwards:** the grant page says the person need not continue; the progress page points
  at withdrawing while there is access to withdraw.
- **The keyboard:** the line is a disclosure (`aria-expanded`), so opening it never loses the
  reader's place, and once the report is sent its answer takes the focus and is read out.

**Evidence:**
- `a-link-that-can-be-reported` in the API (13, on PGlite as `app_user` with both chains, only
  Zammad stubbed) and in the web app (10, the service's two among them);
- the guard on routes anybody can write through lists the door with its reasons
  (`knock-limit`), and the OpenAPI guard reads its router under both prefixes;
- 48 mutations, all killed: 30 in the API (the note made public, a typed title, another
  customer, each fact dropped, the link in place of its id, one kind at both doors, each limit
  switched off or loosened, a count per door, a refusal that counts, the link in the log, a
  fact kept as typed, and the reporter's words ahead of the facts) and 18 on the pages and the
  service (among them the disclosure not said open, a line that only opens, and an answer
  without the focus).

**2026-09-24: T8 (d)'s limit is built: as many live grant links as the tier runs migrations.**
The owner's answer, *"the Recommended"*: an organisation may hold as many grant links that can
still be used as its tier runs migrations at the same time (Tiny 1, Small 4, Medium 20, Large
50, Extra large 200), and past the end of the tier table the largest tier's number.

- **The tier** is the one the organisation's usage screen shows. It is derived from this
  month's peak, the paths holding a slot now, and the meter, and writes nothing
  (`grant-link-allowance.ts` in managed).
- **What counts:** only live grant links (`countLiveGrantLinks`, the `live` of `linkState`). A
  used, revoked or expired link does not count, and a progress link never does.
- **Where it is held:** in the issuing transaction, behind a per-organisation lock. A second
  issue waits for the first to commit, then counts its link (`live-link-limit.ts`).
- **The refusal:** a 409, `grant_links_at_limit`, with a sentence naming how many links there
  are, how many are allowed and why, and what makes room. The links panel shows it as it
  shows every refusal.
- **The operator's override** is per organisation (`grant_link_allowance`, managed migration
  0028, SELECT only for the request path). It is set with `operator.sh links <tenant-id> <n>
  [--until YYYY-MM-DD] [note]`, higher for a burst or lower, and cleared with `--tier`. One set
  through a day stops by itself. Each change writes an audit row in the same transaction.

The report address is still the owner's to name; the proposal stands (the problem report form,
0130).

**Evidence:**
- `as-many-links-as-the-tier-runs` in managed (13);
- `countLiveGrantLinks` in the link store (+3);
- the link routes (+5, on PGlite as `app_user` with both chains);
- `operator-links` (8) and its integration run on Postgres (5);
- `one-issue-at-a-time` on Postgres with two connections: the second issue waits, then is
  refused;
- 37 mutations, all killed. The one that first survived found a real gap: the guard that
  holds every audit field to a classification did not see a row written through a drizzle
  `sql` template, whose JSON sits inside the statement. It now reads every argument, and pins
  this writer.

**2026-09-24: T8 (c) is built: the person can take their grant back.** The progress page they
get once they have granted offers **Withdraw access**, with one question before it acts, and
says before the first press what stops, what stays, and that Google takes it back for the whole
application. `POST /api/view/:link/withdraw` (`withdraw-grant.ts`) revokes the stored token at
Google, deletes it here whatever Google answered (the owner: *"if we cannot revoke at the
sources, we do revoke/remove in our system and tell the person that revokes"*), records
`mapping.grant_withdrawn` with Google's answer, and tells the person which happened; when Google
did not confirm, they are sent to remove the app from their Google account themselves. Only the
grant a link stored is ever deleted: `source_secret_ref`'s one writer is `storeGrantedToken`, and
the organisation's own credential, on the connection, is never touched. **Found building it:**
deleting the token does not stop the migration. A pass would fail every hour on a missing
credential, or, where the connection holds a token of its own, the merge would hand the pass that
token and it would read the account the person had just said no to, with no line anywhere saying
so. So the mapping keeps when its grant was withdrawn (ledger migration 0063,
`grant_withdrawn_at`), and while it does, nothing reads the account: the tick starts no pass, a
running pass stops before its next data type with a line of its own (the cutover's final sync
says so rather than "paused or finished"), both source builders refuse by name in both
languages, and Start and Sync now tell the owner who stopped it and when. The owner's migration
page says it at the top. A new grant clears it, in the write that stores the new token; one that
lands mid-withdrawal is neither deleted nor lost, because the delete names the secret it read.
**Evidence:** the route on PGlite as `app_user` with Google's endpoint stubbed (12, new, one a second tab pressing at the same time); Start,
Sync now and the page's field (3); the shared state and refusal (4); the tick's own query (1); the
pass's re-read on real Postgres (1); both builders on real Postgres, with the organisation's
token as the control that shows the fallback (3); the cutover's report (1, and a pin on the
pass's line); the progress page (7); the owner's notice (2); the two parses (5); the new field classified for the audit export. 38
mutations, all killed.

**The owner, 2026-09-24, on what the build left open:**

- *A withdrawal also blocks the organisation's own credential:* **"yes, the cautious option."**
  Kept as built: while a withdrawal stands, nothing reads the account on any credential.
- *Should the grant page's consent sentence also name the progress page?* **"yes."** It does now,
  in both languages, and stays verbatim under the copy budget as a consent sentence.
- *(d)'s per-tier limit:* **"the Recommended."** The tier's own *migrations at the same time*
  (Tiny 1, Small 4, Medium 20, Large 50, Extra large 200), counting only live links, with an
  operator override per organisation for a burst. Next, as its own change. The report address
  had no recommendation to take, so it is put to the owner with one: the problem report form
  (0130), which already reaches a queue somebody reads.

**2026-09-23, night: the access logs no longer keep the link.** The API logged every request with `morgan('combined')`, which writes the full URL and the Referer, and the web image's nginx wrote its default log the same way. So a grant or view link, which is the credential, went to stdout on every use: in the page's address (`/grant/<link>`), in each API call it proxies (`/api/grant/<link>/...`), and as the Referer of all of them. So did an OAuth callback's `code` and `state`. That broke the privacy policy's promise (§4.5) that credentials do not appear in logs. Both logs now keep the combined format's fields with a link written as `:link` and a query kept only as `?...`: `apps/api/src/access-log.ts` on the API, and four `map`s and a `log_format` in `apps/web/nginx.conf.template`. A guard runs the template's own maps by nginx's rules and requires the API's answer for every input, so the two cannot drift. The template was checked on a real nginx (`nginx -t`, then live requests: no secret in the log).

**2026-09-23, later that evening: an ending that did not reach the link says so.** Google's own
error (Cancel), no code, a failed code exchange and a fault storing the token all leave the link
unspent, and every one of them still told the person to ask for a fresh link. Three also spoke
to the owner (*"check that the Client ID and client secret belong to the same OAuth client"*).
Each is now worded for the person on the link, by the rule `FOR_THE_LINK_HOLDER` follows, and
says their link was not used up. The exchange's failures carry a code (`unreachable`,
`refused`, `code_rejected`, `scope_missing`, `no_refresh_token`), and `invalid_grant` is told
apart from a refused client because it is the one a person can retry. The owner's sentence goes
to the server log with the migration's id. Only a link that can no longer be used asks for a
fresh one; `grant-links.md` has the table.

**2026-09-23, the same evening: T8 (d)'s audit line is built.** Every grant writes a
`mapping.granted` row to `audit_log` in its own transaction: which link, which account granted,
and which destination (the tenant and the moment are the row's own). Every sign-in the ending
refuses writes `mapping.grant_refused` with the refusal's code (`another_account`, `unconfirmed`,
`no_named_account`) and **without** the address that signed in, which belongs to somebody who
granted nothing in a table that is never pruned. The operator runbook has the query. **Still the
owner's:** the per-tier link limit and the report address.

**2026-09-23, later still: T8 (b) is built.** The account that signs in must be the one the page
names (the owner: *"bind to the account the page already named"*). The link's consent also asks
Google for `openid` and the basic email scope, which cost no verification. Google's ID token then
says who signed in, and the ending stores the token only for the account the migration reads,
compared in the same transaction that would store it. Any other account gets a page naming both
addresses: nothing is stored, and the link is rolled back to unspent, so the right account can
still use it. Gmail addresses match however their dots and `+suffix` are written, as Google
treats them; company domains match exactly, apart from capitals. A migration that names no
account gets no link (`no_named_account`). Google is told which account to offer first
(`login_hint`). **Found while building it:** the wrong account's token is dropped, not revoked at
Google. Revoking a token from a combined grant (`include_granted_scopes`) revokes every scope of
that grant, and the wrong account is often one the same person is migrating on another link
through the same application. The same fact bears on (c): withdrawing one migration's grant at
Google can withdraw another's on the same account. **Still the owner's:** the (d) link limit and
report address.

**2026-09-23, later: T6, T7 and T8 (a) are built.** A grant link now runs its consent against the
source connection's own Google client or, where it stores none, the deployment's. It asks a
Google account for exactly the data types the migration copies. The page says **from which
account and to which destination** (the kind of server, its host and the account on it), with
one question before the button: *do you know who asked, and is the destination yours or your
organisation's?* Issue and use ask one decision (`grantLinkAsk`) over one reading of the rows
(`grant-subject.ts`), so a link that is issued is a link that works. A migration with no
destination gets no link, because the page would have nothing to name. **Still the owner's:**
T8 (b), (c) and (d).

**The owner, 2026-09-23, on showing who asked:** *"yes, and perhaps other contact details. Like
phone number. It has to be clear who is facilitating a migration of someone else."* Built: the
page names the member who issued the link, by the address they sign in with (`askedBy`, read
from `tenant_member` through the link's `created_by`). T4 had left it out on purpose, and this
reverses that. **And a phone number, optional** (the owner, the same day: *"If there is no phone
number, then add it, but leave optional: we show it at grant-migration-page, but it's not
required to have in the tenant profile"*). The organisation sets it on its own screen (`PUT
/api/tenants/:id/contact`, owner or admin), and the page shows it beside who asked, as a number
a phone can dial. Only a phone number's characters are accepted (`contactPhoneFrom` in
`@openmig/shared`: digits, spaces and `+ ( ) - . /`, 6 to 15 digits), and the one reader,
`readTenantContactPhone`, shows nothing else wherever it is read, because the grant page is the
one screen a stranger could dress up and a free-text line there would carry a sentence as
easily as a number.

**And the company name the EU VAT register gave** (the owner, the same day: *"yes, build the
VIES-check-and-show-that-name. But it does require checks/lookup at fill-in of the VAT
number"*). The lookup at fill-in already exists: the billing screen asks VIES the moment a new
business number is saved (0111 T2). The page shows the name only when the latest answer for the
number as stored said valid and disclosed a name (`checkedCompanyName`), read through the
billing page's own reading (`services/vat-standing.ts`), so the two can never disagree about
whether a name was checked. A consumer's name is never shown.

**2026-09-23: reopened, by two findings and one question from the owner.** Grant links ignore
the deployment's own Google client, and they do not know the Google **account** connection the
wizard now creates by default, so on managed a link can be issued for neither kind of Google
source. The owner: *"Grant links: Yes, fix both"* (T6, T7). He then asked whether the person who
grants should be shown **where from and where to**, so that nobody's account can be migrated into
somebody else's target and read there. Yes, and more than that. The deployment's client makes that
attack cheaper and more convincing, so the protection ships with T6 and never after it (T8). Three
of T8's parts are open for the owner. See **Reopened 2026-09-23** below.

**The build started and finished on 2026-08-27**, on the owner's word, after the design and its
expiry amendment were merged. **All five tasks are built**, as four stacked pull requests
(T1+T2, T3, T4, T5). The design below stands as written; each row records what shipped against
it, and every departure from the plan is named in the row that made it.

**Three findings the build produced, none of them in the plan:**

1. **"Awaiting grant" needs no new `status` value** (T4). The plan left it open. A fifth value
   would touch a database CHECK, `MAPPING_LIFECYCLES` in the contract both editions serve, and
   ADR-0014's billing states — and would go stale the first time a credential was stored
   without clearing it. The condition is an observation about the rows, not a state somebody
   sets, so it is derived at the moment it is asked.
2. **`revoke-stored-credentials.ts` would have left a migrator's token live at Google** (T4).
   It read only the `connection` table, so erasure would have deleted the granted token from
   our database while it kept working — with the receipt reporting nothing to revoke. That is
   the same file's own founding mistake, against the one token in the product that reaches a
   private individual's mailbox rather than an account the customer administers.
3. **The openapi guard was blind one level down** (T3). It read `/api/migrations` as two files,
   but that router mounts three more on itself — and `POST /google/authorize` and
   `GET /google/callback`, one of them the beginning of an OAuth consent, were served and
   checked by nothing.

**Closed 2026-09-20:** ADR-0035 is formally Accepted (owner: "yes on all 3"); the 1/7/30-day
expiry presets stand as built.

| Task | Status | Evidence |
|---|---|---|
| T1 The `mapping_link` table, its RLS, and the link store | ✅ **Done 2026-08-27** | Migration 0031 + `mapping-link-store.ts`, declared in the Drizzle schema WITH the migration (the `rate_budget` invisibility lesson). The table holds a **sha256, never the secret** — a token is `<id>.<secret>`, returned exactly once, and a test asserts no column of the row contains the secret in any form. `verifyMappingLink` compares in constant time (length-checked first, so a malformed stored hash refuses rather than throwing), then checks purpose, revocation, expiry and — **for `grant` only** — single use; `'view'` is the longer-lived half of ADR-0035's pair and is meant to be re-opened. **One sentence answers all eight failure shapes**, pinned by a table-driven test that also asserts the sentence never names the cause. `spendMappingLink` re-checks revocation and expiry IN THE STATEMENT (the owner's kill switch must not lose a race to a consent in flight) and is idempotent on `used_at IS NULL`. Two policies do different jobs: `tenant_isolation_*` for the owner, and `link_sees_itself` for the verification read that happens **before any tenant is known** — bounding blast radius, never authenticating, which the hash does. Those tenant policies are **NULL-safe from birth**: permissive policies are OR'd and all evaluate, so a link-scoped read runs them too, and a bare `''::uuid` would 500 every verification that followed a tenant request down the same connection. 22 unit tests on PGlite **as `app_user`** (policies enforced, not merely present); `mapping_link` joined the offboarding purge list before `mailbox_mapping`. Proofs by breaking: the bare cast turned six tests red (the decay, exactly as documented), storing the raw secret four, and naming the cause in the refusal two. |
| T2 The middleware that grants nothing | ✅ **Done 2026-08-27** | `authenticateMappingLink(purpose, source)` in `auth.ts`, beside the `authenticateSubject` precedent it follows. Reads the secret from a **named path parameter and nowhere else** — never a query string, which lands in access logs, `Referer` headers and history, and never a general `?token=` convention a future route could inherit by accident. Attaches `{linkId, mappingId, tenantId, purpose}` and **no identity**: no `userId`, no role, no email, no `tenantId` on the request — a link holder is not a user, and `MappingLinkRequest` is its own interface so no route can read a field the link never fills. A refusal is 401 + the one sentence; **a database that cannot answer is 503**, never 401, because reporting an outage as a bad link sends the one person who cannot fix anything off to ask for a fresh one (hard rule 9). 8 unit tests against the real PGlite driver — an auth middleware asserted against a mock of the thing that authenticates is asserted against nothing. Proofs by breaking: a query-string fallback → red; collapsing the 503 into the refusal → red. |
| T3 The owner's surface: issue, list, revoke | ✅ **Done 2026-08-27** | `link-routes.ts` (POST/GET/DELETE `…/:mappingId/links`) mounted on the migrations router, plus `GrantLinksPanel` on the mapping's hub. **The refusal comes first and nothing is written on one**: `grant-link-readiness.ts` decides the four ways a grant link is dead on arrival — no source connection, a source that is not one of the four Google kinds, no client id or secret stored, or a deployment with no `WEB_URL` — each naming what to configure, and each answering **409** (well-formed, permitted, cannot be honoured) rather than 400. It takes **booleans, never values**: `hasClientSecret`, not `clientSecret`, so a decrypted secret cannot reach a function whose whole output is a sentence that gets logged. Ordered so the owner's own fixable problem is named before the deployment's. The consent kinds are a **table, not a transliteration**, guarded against `GOOGLE_SOURCE_SCOPES` so a kind can never map to a scope that does not exist. The URL is returned **once** (POST is the only response in the product that carries a bearer secret) with the chosen expiry beside it and ADR-0035's division of labour in the payload, not just the template; GET answers state and dates and **could not** produce a URL. DELETE is idempotent — `revoked: false` for a second press — and a link id belonging to another tenant answers 404 with the row untouched. Writes need owner/admin; the READ does not, because seeing that a door exists is not being able to open it. On the panel: three lifetimes with seven pre-filled, the copy button beside a real selectable input (a browser may refuse the clipboard), an **armed** two-click revoke, refusals rendered **verbatim** (ADR-0024's prose boundary) while the four states go through `StateChip`, and **`expired` deliberately not greyed away** — it is the one row that means somebody was asked and never answered, so it stays loud and carries the re-issue nudge. Renders nothing on the appliance, whose half is unbuilt rather than forbidden. 13 route tests on **PGlite as `app_user`** (the table is read directly after every refusal — a mocked store cannot tell a refused row from a hidden one), 13 decision tests, 11 panel tests. **Found and fixed while wiring**: the openapi guard read `/api/migrations` as two files, so the three sub-routers `migrations/index.ts` mounts on itself were partly invisible — `google-oauth-routes.ts` had served `POST /google/authorize` and `GET /google/callback`, one of them the beginning of an OAuth consent, checked by nothing. The guard now resolves sub-router mounts out of the parent, and all five operations are documented. Proofs by breaking: computing the refusal and dropping it → 8 red; writing the row before the refusal → 8 red; assuming credentials present → 1; the secret in another column → 2; the list handing out addresses → 1; the role gate dropped → 1; the deployment refusal jumping the queue → 1; a fifth Google kind with no scope → 3; and on the panel — rendering on the appliance, a generic refusal, a one-click revoke, the missing nudge → 1, 1, 2, 1. |
| T4 The migrator's page and the second ending of the consent flow | ✅ **Done 2026-08-27** | Migration 0032 gives `mailbox_mapping` a `source_secret_ref` — ADR-0035 decision 4's per-mapping credential home, `source_config_override`'s sibling and the same key-by-key merge, because the split is the same split: the client id and secret are the OWNER's on a connection several mappings may share, and the refresh token is the MIGRATOR's and true of one mapping only. `mergeMappingCredentials` is one function serving **both** credential paths (`buildDepsFromMapping` for mail, `loadDomainConnections` for the rest) so a grant cannot work for somebody's mail and not their calendar. `/grant/:link` is public, outside the chrome, and says who is asking, what is read, that it is read-only, the scope **as a scope** (ADR-0041), when the link stops working, and where the privacy policy is — all before the button. `POST /api/grant/:link/google/authorize` reads the client id **and secret server-side**; unlike the owner's route it refuses to take them from the body, so a link holder cannot aim the consent at a client of their own. **One callback serves both flows** — Google is registered against one redirect URI — and which ending runs is decided by the server's own pending state, never by the redirect. The migrator's ending calls `grantResultPage`, a function with **no parameter that could hold a token**: the owner's page hands the token to a wizard window, this one cannot. `storeGrantedToken` **spends the link before it writes**, in one transaction, so a link revoked mid-flight claims nothing and stores nothing. **Two findings.** (1) The workplan's open edge — a mapping awaiting its grant must not be runnable — needs **no new status value**: `mailbox_mapping.status` is load-bearing in a DB CHECK, in `MAPPING_LIFECYCLES` that both editions serve, and in ADR-0014's billing states, and a stored flag would go stale; waiting-for-a-grant is the *observation* that the credentials are not here yet, derived from the rows and composed exactly as a sync pass composes them. A service-account key satisfies it too — what is refused is having no way in, never a particular way in. (2) **`revoke-stored-credentials.ts` read only the `connection` table**, so a migrator's granted token would have been erased from the database and left live at Google, with the receipt reporting nothing to revoke — this file's own founding mistake, against the one token that reaches a private individual's mailbox rather than an account the customer administers. It now reads both tables. 13 flow tests on **PGlite as `app_user`** with only Google's token endpoint stubbed, 4 start-guard tests driving the real router, 5 decision tests, 9 page tests. Proofs by breaking: the link ending falling through to the owner's page → 3 red; the credential written before the link is claimed → 2; more than the migrator's half stored → 1; a caller-supplied client honoured → 1; internal ids in the read → 1; the start guard computed and dropped → 2; the guard ignoring the mapping's credential → 1; revocation narrowed back to one table → 1; and on the page, the scope shown only as a paraphrase → 1, a self-composed redirect → 1. |
| T5 The words: manual sentences and the invitation-vs-link distinction | ✅ **Done 2026-08-27** | `docs/grant-links.md` — the customer-served guide, written for the owner who has to explain this to somebody: issuing, the four early refusals with what to fix, what the other person actually sees, the four states with **expired-unused named as the one to act on**, and the support path ADR-0035 obliges us to have (*"my link says invalid"* — the message is the same for all four causes on purpose, so the answer is always "look at the list and re-issue", not "diagnose the sentence"). It also states the **three-way revocation split** as a table: you stop the link, they stop the access they granted, deleting the migration stops everything — three different people's switches, which is what layered revocation means in practice. `google-workspace-setup.md` step 4 gains the **third way to get a refresh token**, ahead of the other two, because both of those assume you can sign in as the account being migrated and often you cannot: *"the honest way to get this token is not to ask them for their password, and not to sit beside them while they sign in."* No workplan numbers in either (customer-served guides never cite them); indexed in `docs/README.md`. **The invitation-vs-link distinction is written in code, not only in prose**, because that is where the mistake would be made: `routes/invitations.ts` carries the long version — an invitation is an offer to JOIN, authorised by a verified email claim, carrying **no token at all**, while a grant link IS a bearer credential for somebody who will never have an account — and names the cheap mistake in its actual direction (*adding a token to an invitation "so people do not have to sign in"* would create a bearer credential for a **seat** with none of the machinery one needs). `routes/grant.ts` carries the pointer back. |
| T6 The deployment's client, when the connection stores none | ✅ **Built 2026-09-23** (decided the same day: *"fix both"*), with T8a | `grantLinkAsk` in `grant-link-readiness.ts` is the one decision, read at issue (`link-routes.ts`) and at use (`routes/grant.ts`) over one reading of the rows (`grant-subject.ts`). The source's own **whole** pair wins; with none stored, the deployment's (`googleDeploymentClient`); half a pair is refused rather than finished with the deployment's other half — `resolveGoogleClient`'s order, and the run path's (`withDeploymentGoogleClient`), so a token a link brings back belongs to the application that will use it. Mail and files through the deployment's client only where `GOOGLE_ACCOUNT_SCOPE_CLASS=restricted` is declared, asked of `providerAccountDomains`, the one reading of that setting. The refusal with no client anywhere names both ways out. The decision still takes booleans: the class arrives as its value, never as the environment it sits in, and the client values are read only by the grant route, only for the pair the decision named. **Evidence:** 31 new tests — the decision 18 → 31, the issuing route 20 → 25 and the grant route 18 → 25 (both on PGlite as `app_user`), the page 9 → 13, and 2 for the service's schema, which strips what it does not name. On the grant route the consent URL and Google's token endpoint both receive the deployment's client, its secret only in the exchange. **25/25 mutations killed**, across the decision, the rows, the route, the page and the schema. |
| T7 A link for a Google account | ✅ **Built 2026-09-23** (decided the same day: *"fix both"*) | `isGrantableSourceKind` admits `google` beside the four single-purpose kinds (own properties only, so `toString` is not a Google source). An account link asks for the migration's included `scope_selection` rows, the scheduler's reading (`enabledDomains`), through `googleAccountConsent` — the owner's own account consent, so the same migration cannot be asked for differently by its owner and by its link. A type switched off is not asked for; a migration that copies nothing is refused rather than defaulted; mail or files on a deployment that has not declared the class are refused in that function's own words. The start guard that waits for a grant (`awaitingGrantRefusal`) knows the account kind too. |
| T8 What the person who grants is told, and what binds the grant | (a) ✅ **Built 2026-09-23**, with T6, including who asked, an optional organisation phone number and the VIES-checked company name (the owner's decisions the same day); (b) ✅ **Built 2026-09-23**; (d) audit line ✅ **Built 2026-09-23**, the per-tier limit ✅ **Built 2026-09-24** (the owner: *"the Recommended"*), the report ✅ **Built 2026-09-24** (the owner: *"the problem report forms"*), without a reply address too ✅ **Built 2026-09-24** (the owner: *"Yes"*); (c) ✅ **Built 2026-09-24**; (e) ✅ **Built 2026-12-23** | (a) `GET /api/grant/:link` answers `checkedCompany` (the name VIES gave for the number as stored, when the latest check said valid), `askedBy` (the issuing member's sign-in address, `null` when they are no longer a member), `organisationPhone` (optional, and never anything that is not a phone number), `from` (the account the migration reads, the mapping's own over its connection's — the run path's merge) and `to` (the target kind, its host and the account on it); the page shows both before the button, with *"Do you know who asked? Is the destination yours or your organisation's? Only then continue."* A migration with no destination is refused at issue (`no_target`) and at use. Who asked was left out by T4 on purpose; the owner reversed that on 2026-09-23 (*"It has to be clear who is facilitating a migration of someone else"*). (b) The account that signs in must be the one the page named. **Built:** every link asks beside its data scopes for `openid` and `https://www.googleapis.com/auth/userinfo.email` (`SIGNED_IN_ACCOUNT_SCOPES`), and names the account as Google's `login_hint`. `exchangeCode` reads Google's ID token (`accountInIdToken`: Google's issuer, this application's `aud`, a verified address) and judges the two identity scopes by it rather than by how Google enumerates them. `storeGrantedToken` claims the link, compares the account the migration names, read in the same transaction (`sameGoogleAccount`: capitals everywhere; dots, `+suffix` and `googlemail.com` for Gmail only), and on any other account rolls the claim back and answers a page naming both addresses, with *"your link still works"*. A dead link says so first, whoever signed in. `no_named_account` refuses issue and use for a migration that names no address. The page says *"Sign in as … Google shares your address to confirm it; other accounts are refused."* before the button. The wrong account's token is dropped, not revoked: revoking a token of a combined grant revokes all of that grant's scopes, which another migration on the same account and application may be using. **Evidence:** `signed-in-account.unit.test.ts` (18, new); the consent 38 → 43, the decision 31 → 34, the issuing route 25 → 26 and the grant route 32 → 40 (both on PGlite as `app_user`, Google's token endpoint answering with an ID token); the page's sign-in line replaces its any-account fallback, and the service's schema refuses a subject with no account, 2 → 3. (c) The person can withdraw the grant from the page. **Built:** the status entry of 2026-09-24; `withdraw-grant.ts`, ledger migration 0063, `refuseAWithdrawnGrant`. (d) An audit line per grant, a way to report a link, and a per-tenant limit. **The audit line, built:** `storeGrantedToken` writes `mapping.granted` (actor `grant-link`, entity `mapping`, `detail` `{ mappingId, linkId, account, to }`) in the grant's own transaction, and a refused sign-in writes `mapping.grant_refused` (`detail` `{ mappingId, linkId, refused }`) in its own, after the claim has rolled back, logged rather than raised if it fails. No address that signed in is recorded for a refusal. **Evidence:** the grant route 40 → 43 (on PGlite as `app_user`, the rows read straight from `audit_log`): a grant's row with its link, account and destination and no token; no row when a revoked link refuses the grant; two refusals recorded by their codes with the wrong address nowhere in them. The reasoning is in **Reopened 2026-09-23** below. **The limit, built 2026-09-24:** the status entry of that day; `grant-link-allowance.ts`, managed migration 0028, `live-link-limit.ts`, `operator.sh links`. **The report, built 2026-09-24:** the later status entry of that day; `link-report.ts`, `routes/link-reports.ts`, `ReportThisLink.tsx`. (e) A member's own sign-in is compared with the account it is for, by (b)'s rules. **Built:** the status entry of 2026-12-23; `own-sign-in.ts`, `whose-sign-in.ts`. |

## Why this exists

[ADR-0035](../adr/0035-who-signs-in-and-who-gets-a-link.md) decided the model in one sentence:
*"the owner decides who gets a link to manage and **grant** their own migration"* — and, more
sharply: *"the link is not merely a status view — it is how the migrated person GRANTS their own
migration, which is the only place their source credential is ever handled."*

0089 T1 built the consent flow, but for the wrong person: it authenticates the **owner's**
session, and the refresh token it produces travels through the **owner's browser** (the popup
postMessages it into the wizard). For the owner setting up their own migration that is exactly
right. For a migrated person it is wrong twice over — they have no session to authenticate, and
their credential must never transit anything the owner operates, because *"only the migrated
person holds their own source credential"* is the sentence the whole ADR stands on.

Today, "grant your own migration" therefore still means a five-section manual and a refresh
token sent back over chat — precisely the transport this product exists to avoid.

**One finding shapes everything below** (established by a full sweep of `apps/api` on
2026-08-26): **there is no link-holder identity anywhere in this codebase.** Every route
authenticates a Bearer header; no token in a URL is ever treated as an identity. The invitation
flow (0095) deliberately carries **no token and no magic link** — an invitee proves their
address at the issuer, and RLS on the verified email claim does the authorising. That rule is
scoped to *membership* (identity belongs to the issuer, ADR-0042) and does not contradict
ADR-0035's migrator link — but this plan is inventing the repository's **first** bearer link,
and the difference must be built and written deliberately rather than drifted into.

## The decided ground (what this plan may not reinvent)

From ADR-0035, all owner-decided even though the ADR's formal status is still Proposed:

- **Owners sign in; migrated people get links, not accounts.** A migrated person is a
  **mapping** — no `tenant_member` row, no password, no session, no seat, in any deployment.
- The vocabulary is **migrator**, never "member".
- **One mechanism: mapping-scoped, signed, expiring, revocable** — with **two lifetimes**:
  credential supply is *short-lived and single-use*; the progress view is *longer-lived but
  revocable*. This plan builds the first and leaves the second a named door.
- **The admin distributes the link. We never do.** Copy-link per migrator; Ownpace sends no
  email carrying it.
- A signed link is a **bearer credential**, with everything that implies: expiry, revocation,
  re-issue, and a support path for "my link says invalid".
- Decision 4 names the concrete blocker verbatim: `secret_ref` exists on `connection` and
  `backup_target` and **not** on `mailbox_mapping` — a per-mapping credential home must exist
  before a migrator can grant one mapping without touching a connection shared by others.

From elsewhere:

- **ADR-0037**: one credential store. The granted token goes through
  `SecretStore.encryptCredentials` like every other credential, no special case.
- **ADR-0041 (accepted 2026-08-26)**: the flow runs against the customer's own client today
  and picks up the managed client automatically if T5/T8 of 0089 land — nothing here waits.
- **0089 T1's consent machinery is reused, not duplicated**: the same signed ten-minute
  single-use OAuth `state`, the same exchange, the same scope-read-off-the-answer refusals,
  the same raw-IP refusal (T6).

## The design

### 1. The link is a row: `mapping_link`

A persisted, mapping-scoped credential — persisted because ADR-0035 requires **revocable**, and
an in-process store (the shape 0089 T1's `ConsentFlowStore` uses for its ten-minute states)
can neither list, revoke, nor survive a restart.

- `id` uuid, `tenant_id`, `mapping_id` (cascade on mapping deletion: a deleted migration has
  no business keeping doors), `purpose` — `'grant'` now, `'view'` reserved (the two lifetimes,
  one table), `secret_hash`, `created_by`, `created_at`, `expires_at`, `used_at`, `revoked_at`.
- **The secret is hashed at rest.** The URL carries `<id>.<secret>`; the table holds only the
  hash, compared with `timingSafeEqual`. A leaked table must not mint working links — the same
  reason a password is never stored readable.
- **Shown once.** Issuing returns the full URL a single time; after that the owner can see
  that a link exists, when it expires, and whether it was used — never the link itself.
  Re-issue is the remedy for a lost one.
- **Single-use means used at the GRANT, not at the open.** `used_at` is set when a refresh
  token is actually stored — never when the page is first fetched. A chat app's link preview
  fetches URLs; a link that died on preview would be a support ticket generator with no
  attacker in sight. Until the grant lands, opening is repeatable; after it, the page says
  "already granted" and offers nothing.
- **Expiry is the owner's choice, made at issue time** (the owner's steer, 2026-08-26:
  control over comfort-by-default). The issue dialog offers **1 day / 7 days / 30 days**
  with **7 days pre-filled** — long enough to hand a link across a weekend, short enough to
  bound a forwarded or intercepted one — and the chosen date is shown beside the link the
  moment it is created, so the owner sends it knowing exactly what they sent. Re-issue is
  cheap and revocation immediate, whichever expiry was picked.
- **The person granting sees where they stand too**: the grant page states the link's
  validity in plain words (*"this link works until Thursday 4 September"*) before the
  button, so an expiry never lands as a surprise mid-intention — and the expiry bounds
  **beginnings, not completions**: it is checked when the flow starts, and a consent begun
  legitimately in the link's last minute finishes under the OAuth state's own ten-minute
  bound. **Revocation, by contrast, stops everything** — it is re-checked at the callback
  before anything is stored, because it is the owner's kill switch and a kill switch that
  loses to a race is not one.

### 2. A middleware that grants nothing

`authenticateMappingLink`, following `authenticateSubject`'s precedent (a second, narrower
middleware whose doc says plainly that it authorises nothing): parse `<id>.<secret>` from the
dedicated link routes' path parameter only — never a general query-token convention — load the
row, constant-time-compare the hash, check `revoked_at`, `expires_at`, and (for `grant`)
`used_at`, and attach `{ linkId, mappingId, tenantId, purpose }`. Deliberately **no** `userId`
and **no** role: a link holder is not a user.

The **database still authorises**, in the house pattern (the GUC-plus-RLS shape of the
invitation migrations): a link-scoped db context can read exactly its own mapping's row and
write exactly nothing directly — the credential write happens inside one transaction whose
statements are already narrowed to that mapping. The route refuses with one honest sentence
for unknown/forged/expired/revoked/used alike — distinguishing them would teach a forger which
part failed — and the sentence names the remedy that is always true: *"ask the person who set
up your migration for a fresh link."*

The public link routes take the existing knock rate limiter (the one already protecting the
public access-request door).

### 3. The owner's surface: issue, list, revoke

On the mapping's view: **Create grant link** → `POST /api/migrations/:mappingId/links`
(authenticated, owner's session, expiry chosen in the dialog) → the URL, once, with the
chosen expiry stated beside it and ADR-0035's division of labour made visible: *you* send
this to the person, we never do. Beside it: the list (issued when, expires when,
used/revoked state) and a revoke button — and a link that **expired unused** shows
prominently rather than greyed away, because it means somebody was asked and never managed
to answer: the one-click follow-up is re-issue, and the list should make that the obvious
next move rather than a hunt.

**Issuing refuses early when the link could not succeed** — the same principle as 0089 T6's
"refused HERE, not at Google's screen". A grant link needs the mapping's source to be a Google
consent source and its client id + secret already configured by the owner; missing either, the
refusal names what to configure instead of handing out a link that dies in the migrator's
browser, where the error would land on the one person who cannot fix it.

### 4. The migrator's page, and the second ending of the consent flow

`https://<web>/grant/<id>.<secret>` shows the smallest honest surface, **consent-only** (the
recommendation of this plan — the 'view' half stays out until it is its own task):

- who asked (the tenant's name), which object types this migration reads, that access is
  **read-only** and nothing is ever deleted at the source;
- the scopes **as scopes** (ADR-0041's operative rule), with the privacy policy and terms
  beside the button, before any redirect — this is the in-product disclosure the verification
  checklist already requires, built once and shared;
- one button: **Connect with Google**.

The button starts the same consent flow with a different beginning and a different ending:

- **Beginning**: `POST /api/grant/:link/google/authorize` — authenticated by the link. The
  owner's client id and **secret are read server-side** from the mapping's stored
  configuration and decrypted only inside the API; the migrator's browser never receives
  them. (0089 T1's owner-wizard beginning takes them from the request body because the owner
  is entering them; the link beginning must not, because the link holder must not hold them.)
  The OAuth `state` is the same signed, single-use, ten-minute machinery, now also carrying
  which link and mapping the flow belongs to.
- **Ending**: the callback, on a link-flow state, exchanges the code and **stores the refresh
  token server-side** — encrypted through `SecretStore.encryptCredentials` into the
  **per-mapping credential home** that ADR-0035 decision 4 prescribes (a nullable ref on
  `mailbox_mapping`, shaped like `source_config_override`, with `buildDepsFromMapping`
  preferring it over the connection's) — then marks the link used and renders a page that
  says *done, nothing else to do* and contains **no token at all**. The owner-wizard ending
  (postMessage to the wizard window) stays exactly as shipped; the one honest difference
  between the two endings is who may see the token, and in the link ending the answer is
  nobody.
- The granted-scope reading, narrower-grant refusal, no-refresh-token refusal and raw-IP
  refusal are the shipped ones, unchanged.

**One open edge, named rather than designed around**: a mapping awaiting its migrator's grant
exists with an empty credential home and must not be runnable until the grant lands. The
existing mapping status machinery is the tool; wiring "awaiting grant → may activate" is T4's
first job, and if it turns out to need a status value of its own, that is a finding for the
build, not a decision smuggled in here.

### Least privilege, stated as properties

- A grant link authorises exactly two things: starting a consent for **this** mapping's
  ticked domains (the scope derives from the mapping — never a scope no ticked domain
  needs), and having the resulting token stored on **this** mapping. It reads no other row,
  changes no configuration, and answers no tenant question beyond the one mapping it names.
- The owner's client secret crosses nothing new: decrypted server-side for the exchange, as
  the token provider already does at sync time.
- The refresh token is never in a URL, a log, a page, or anyone's browser in the link flow.
- Revocation is layered and each layer is somebody's own: the owner revokes the link, the
  migrator revokes the grant in their own Google settings, and deleting the mapping cascades
  the links away.

## Asks of the owner (the review)

1. **Consent-only first?** The migrator page shows disclosure + one button; the progress
   'view' link stays a reserved `purpose`, built when it is its own ask.
2. ~~Seven days as the default expiry?~~ **Steered by the owner, 2026-08-26**: expiry is
   the owner's choice at issue time, for control on both sides — designed above as a
   1/7/30-day picker with 7 pre-filled, validity shown to the migrator on the grant page,
   expiry bounding beginnings while revocation stops everything. The preset values
   themselves are still adjustable in this review.
3. **ADR-0035's formal status** — it is still Proposed while four of its decisions are
   recorded as owner-decided. This plan builds on it; accepting it (or amending it) in the
   same review would close that gap.

## Where the cost is

Engineering only, and modest: one table and its migration, one middleware, three thin routes,
one web page, and the decision-4 column with its `buildDepsFromMapping` preference. The
consent machinery, credential store, rate limiter, and refusal vocabulary all exist. The real
recurring cost is the one ADR-0035 already admitted: a bearer credential means expiry,
revocation, re-issue and a support sentence, forever.

## Reopened 2026-09-23: the deployment's client, the account kind, and what the granter is told

### Two findings, and the owner's answer

1. **The link never inherited the deployment's client.** *Not in this plan* below says the link
   flow *"uses whatever client the mapping carries; when the managed option exists on the owner's
   side, the link inherits it unchanged"*. The managed option exists since ADR-0041. The link did
   not inherit it: both `grant-link-readiness.ts` and `loadSubject` read `clientId` and
   `clientSecret` from the source connection's stored credentials, and a connection made with the
   deployment's client stores neither. So on managed a grant link could be issued only by an owner
   who brought his own Google client, which ADR-0041 exists to make unnecessary (*"this is where
   ADR-0035's grant link finally pays off"*).
2. **The link does not know the Google account.** Its table of consent kinds predates the account
   kind. The wizard now makes `google`, and a link refuses it with a sentence telling a Google
   source that only Google sources can be granted.

**The owner, 2026-09-23: *"Grant links: Yes, fix both."*** T6 and T7.

### The owner's question: should the granter see where from and where to?

*"Should someone that is asked to grant be only asked the combination of the source and target,
so he/she can validate from where to where all is migrating? This to prevent abuse like migrate
someones source into someone else's target/account and steal all data."*

**What the page says today** (T4): the organisation's name, what is read, that it is read-only,
the scope as a scope, when the link stops working, and the privacy policy. **It does not say where
the data goes.** Neither does Google's consent screen, which names only the app.

**The attack.** Somebody with a tenant, their own or one they took over, sets up a migration
from the victim's Google account into a target they control, and sends the link with a plausible
story (*"IT is moving everyone to the new system"*). Everything the victim then sees is genuine:
Ownpace's page, and Google's own consent screen. One press, and their mail, calendars, contacts
and files are copied to a stranger, read-only at the source, so nothing looks wrong afterwards.
This is consent phishing, and the tool is doing exactly what it was built to do.

**T6 makes it cheaper and more convincing, which is why the answer cannot wait.** Today the
attacker has to bring their own Google client. Google names that client on its consent screen,
and verifies it before it may ask for Gmail or Drive. With the deployment's client, Google's
screen says **Ownpace**, a verified app. The fallback lends Ownpace's name, and Google's
verification of it, to every link a tenant issues. It is Ownpace's own risk as well: Google can
suspend a client that is used for abuse, and every customer on the deployment would lose Google
at once. So the page has to carry the information the victim needs, and it ships **with** T6,
never after it.

**Recommended (T8):**

- **(a) Say who, from where, to where, before the button.** Who asked: the organisation's name,
  which anyone can choose, and the address of the owner who issued the link, which they cannot. From:
  the account the migration expects. To: the destination's provider, its host and the account on
  it. What: the data types, read-only. How long, and how to stop it. Then one plain sentence: continue only
  if you know who asked and the destination is yours or your organisation's. It costs one read
  of rows the route already joins. It shows the destination to whoever holds the link, which is
  acceptable for a single-use link that expires, and it is information the person granting is
  entitled to. **Ships with T6.**
- **(b) Bind the grant to the account the page named.** After the sign-in, the account that
  granted must be the one the migration expects. A mismatch refuses and stores nothing. It closes
  the forwarded-link case, and it makes "From" a fact rather than a label. Reading the signed-in
  address needs Google's basic `email` scope, which costs no verification. **For the owner:** an
  owner who has not named the account would have to name it when issuing the link. That is one
  field, and it is the field that makes the check possible.
- **(c) Let the person withdraw.** A page they can return to, the 0122 progress link, offers
  *withdraw my grant*. It revokes the token at Google, deletes it here, and the migration stops
  for want of a credential. Today their only switch is Google's security settings, which most
  people never find. **For the owner:** yes or no.
- **(d) What the operator can see and do.** An audit line per grant: which tenant, which link,
  which account granted, which destination, and when. Most of it is already in `mapping_link` and
  the credential home. A *report this link* address on the grant page, and a per-tenant limit on
  open grant links. **For the owner:** the report address is a commitment to read it.

- **(e) Ask the same of the member's own door** *(added 2026-12-23)*. (b) made a link's *From* a
  fact. The member's own *Connect with …* and *Reconnect* still saved whoever signed in under the
  address in the form. The same check, and one difference: where nobody can say who signed in, a
  link refuses and this door asks the person (the status entry of 2026-12-23 says why).

**The owner, 2026-09-23, on (b), (c) and (d):**

- *"B: yes, bind to the account the page already named (so filled in by the
  requester/facilitator)."* A link is issued only for a migration that names its source account,
  and the account that signs in must be that one.
- *"C: yes, after B. Also: if we cannot revoke at the sources, we do revoke/remove in our system
  and tell the person that revokes."* Withdrawing always removes the grant here; revoking it at
  Google is attempted, and the person is told which of the two happened.
- *"D: yes, all those, so auditline, limit and report. Regarding limit: might need to grow with
  the tier? Like free tier: 1 link simultaneously, higher more simultaneously?"* The proposed
  answer, **open until the owner confirms it**: the tier's own *migrations at the same time*
  (Tiny 1, Small 4, Medium 20, Large 50, Extra large 200), counting only live links, with an
  operator override per organisation for a burst. The report address is **open** too: it is a
  commitment to read it, so the owner names it.

**The owner, 2026-09-24, on the report address:** *"yes, the problem report forms"*. Reports of a
link go to the Zammad that 0130's form reports to, and so reach a queue somebody reads.

**The owner, 2026-09-24, on a report without a reply address:** *"should link reports be allowed
without a reply address? Yes"*. A report is taken without one. It is filed under the helpdesk's
own user, and nobody can be answered.

**Not recommended:** guessing at abuse, for example warning when a company account's destination
is on another domain. It is wrong often enough to teach people to ignore it, and (a) and (b) give
the person what they need to judge for themselves.

## Not in this plan

- The **'view' / progress page** — the second lifetime. The `purpose` column reserves it.
- **Any email from Ownpace carrying a link** — ADR-0035: the admin distributes it, we never do.
- **The managed client choice** (0089 T5/T8) — the link flow uses whatever client the mapping
  carries; when the managed option exists on the owner's side, the link inherits it unchanged.
- **Microsoft's equivalent** — the same argument almost certainly applies to the O365 path and
  is deliberately not made here.
- **Any change to what a token may read** — same scopes, same read-only posture, same
  revocation. A link changes who clicks Allow, never what Allow means.
