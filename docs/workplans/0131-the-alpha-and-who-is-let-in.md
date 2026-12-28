# Workplan 0131 — The alpha, and who is let in

> **In one line:** Umbrella for the managed alpha: its decisions (free, invite-only, Dutch, no backups), an alpha note on pages and grant mail, experimental labels on `SOURCE_CARDS`, Billing wording, end-of-alpha fate, go/no-go list for 0132 to 0150 and 0152 to 0154.

## Status — 2026-12-25 (update this block at the end of every session)

**2026-12-25: the Dutch of alpha.42 to alpha.46 stands (records).** Docs only. The sentences those
five releases added or changed in Dutch were put to the owner on 2026-12-25, who answered: *"They
stand"*. None of them waits for a read, and one changes when the owner says so.

**2026-12-24: the *Experimental* tag's fold links the page of known limitations (T2 (b)).** Built
with that page (0144 T2), for alpha.43; merged in #2506. The link is the fold's last line, in the
reader's language, and opens in a new tab: every place that shows the fold is a form half filled in.
With it T2 has nothing left to build.

**2026-12-23: 0137's open question 4 is answered and merged, for alpha.40 (records).** Docs only.
The owner answered it on 2026-12-23, *"3: yes"*, and invitations and role changes are recorded in
the audit log since #2467 (`8c6befd3`), folded into alpha.40 (#2471). Live has them from alpha.40's
deploy (0132). Every other row the entry of 2026-12-22 lists as the owner's is still open.

**2026-12-22: the alpha is launched, and T5's rows read forward (records).** Docs only. The
owner, 2026-12-21: *"We launch Tuesday morning."* Live runs `v0.2.0-alpha.37` since that morning's
deploy, made before the launch (0132's Status). T5's table below stands as it did on 2026-11-30.
This entry reads each of its rows against the plans' own Status blocks on `main` at `d8893b0b`; the
table's cells are left as they were.

- **Done, where the table says open:**
  - 0146, the tag the first invitation waits for: alpha.37, deployed before the launch (0146's and
    0132's Status, 2026-12-22).
  - 0149, the runs §4's minimum asks for: recorded in 0149's Status of 2026-11-30.
  - 0134, the list of testers: the support mailbox is the list, and `operator.sh testers` prints
    their addresses (#2242; 0134's Status, 2026-11-29).
  - 0139, the texts: changed after 2026-11-29, and read again by the owner on 2026-12-21 (*"Other
    texts: ok, go with that."*), still at version 1.0. Live serves them since alpha.37 (0139's and
    0132's Status).
  - 0144 T6, the support line: since #2246 (2026-11-30) a deploy refuses a support address that is
    empty or not one address. The owner's read of the line on live is not recorded.
  - 0132 T3 (c), the second tripwire: merged as #2020 (`4c5384dd`).
- **The owner's, none of them recorded as done:**
  - the check of a forged `X-Forwarded-For` (0132 T3 (d), 0093 T2c);
  - the walk with an outside inbox (0133 T4);
  - each consent screen reached on live with the providers' callbacks (0140 T11), and each
    tester's Google address as a test user (0140 T0);
  - the walk with two strangers and the organiser canary (0141 T12, T9 (a));
  - the test alert with its recovery, and T3's test mail (0142 T0);
  - the box's sizing sitting and its numbers (0143 T9, T0);
  - the retest, the Dutch read and the walk on two phones (0145 T0, T6, T10);
  - the Dutch card guides against live (0148 T0);
  - the new site copy (0152 T0);
  - a report of about 5 MB from live with its build line (0130, 0146);
  - the note and the Billing page on live (T5's row for 0131);
  - this plan's open question 5, the label on target cards.
- **Built for the owner's answer:** 0137's open question 4, invitations and role changes in the
  audit log, on a branch of its own (0137's Status, 2026-12-22).

**2026-12-19: the guide's three passages accepted (0144).** The three changes to the Dutch guide
that waited for the owner's read (#2158, #2198, #2196; the entry of 2026-11-30 below) were put to
the owner on 2026-12-19, as item 7 of a numbered list of what blocked work, with the advice to
accept them with one fix: *Wij sturen ze nooit* / *We never send them*, where the guide said
*hem* / *it*. The owner answered: *"No wait in accept for now, drop the §4.4 sentence, rest as
advised"*. The reply does not name item 7, so item 7 takes its advice. The fix is made, and T1's
read now covers those three passages as they read with it (0144's Status). T5's row for 0144 says
so. Those three passages no longer hold T5; this entry changes nothing else in it.

**2026-12-18, index pass (0147 T3): T1 and T3 are done.** Docs only. Both rows still opened with
*Decided*, with every part of each merged. T1: (a), the setting, the note and the mail's paragraph,
in #1160 (2026-09-24), and (b), their links to the conditions and the guide, in #1460 (2026-10-04,
`db67747f`); the note is `apps/web/src/components/AlphaNote.tsx`. T3: (a), the Billing line and the
request hint, in #1172 (2026-09-25), and (b), the measurement cards without money icons, in #1465
(2026-10-04, `c48001e4`); run rows stay unpruned during the Alpha, with nothing to build. T2 stays
🔨: its (b), the link from the tag's *why* to a page of known limitations, waits for 0144 T2. T4 and
T5 are not touched, and T5's table below is as it stood on 2026-11-30: this pass did not bring its
*Today* column forward.

**2026-11-30, records: T5's *Today* column after alpha.23 on live.** On the branch
`claude/ownpace-public-readiness-y7orc6-a24-records`, read on 2026-11-30 from the Status blocks of
0132, 0134, 0139, 0143, 0144, 0146 and 0167; times are UTC. `ownpace-live` runs `v0.2.0-alpha.23`
since the owner's deploy on the evening of 2026-11-29, reversible over alpha.22. Since alpha.14 it
ran alpha.16 and alpha.17 from 2026-11-23, alpha.18 from 2026-11-24, alpha.20 from 2026-11-26 and
alpha.22 from 2026-11-29; alpha.15, alpha.19 and alpha.21 were never deployed to live. Every row
that said live runs alpha.14 now says it runs alpha.23, with the tags it ran before.
- **0132, 0134 and 0146.** The rows for 0132 and 0146 add each deploy since alpha.14, newest
  first: whose script ran it, why it was one-way or reversible, and its copy. The rows for 0132
  and 0134 say what became of each copy since, and which copy live keeps now: the copy before
  alpha.23, of alpha.22's databases, whose last day starts on 2026-12-04 at 20:01. The row for
  0146 adds the tags since alpha.13, each released with its nights waived in the owner's words.
- **Trigger.dev, removed by alpha.18 (0167 T9).** The rows for 0131, 0143 and 0146 gain a dated
  note: the background tasks' history is pg-boss's, and the end of the Alpha empties it there; the
  plane, its machine presets and its environment limit are gone, and each pass runs in its stack's
  worker under the same cap; alpha.18 removed the task image and its base.
- **0139.** The owner's approval of the final texts, given again on 2026-11-29 at version 1.0, for
  the texts with privacy §9's row on the support mailbox's copies (#2245); live serves that row
  from alpha.24's deploy.
- **0141.** Every tag since alpha.12, to alpha.23, was released with its nights waived in the
  owner's words, as `WAIVER_VERSIONS` lists them.
- **0144.** Since the owner's read of the Dutch guide on 2026-10-17, six more pull requests changed
  its Dutch. Firefox first is the owner's instruction, and the family member's part was read
  (#2180, #2197); three changes wait for the owner's read (#2158, #2198, #2196). And live's deploy
  refuses a support address testers cannot use, from the deploy after alpha.24 is on live (#2246).

What T5 waits on is unchanged, but for those three passages of the guide.

**2026-11-28, records: the two test organisations closed on live, and their sign-in accounts.** On
2026-11-18 the owner closed the two test organisations on live from the support page: one with a
window of 0 days, erased at that day's next hourly purge, and one with a window of 7, erased after
2026-11-25. Their members' sign-in accounts stay at the identity provider until `idp-strays.sh`
removes them, 30 days after the provider made them (privacy §9; 0135 T8). On 2026-11-28 the owner
ran it on live, first to list and then with `--remove`. Nothing was due, so nothing was removed by
hand: what had come due was gone already, and the daily duty `strays` (`box-duties.sh`)
removes what comes due next, unless somebody lets it in.

**2026-11-22, records: T5's *Today* column after alpha.14 on live, and the copy before alpha.12
deleted by hand.** On the branch `claude/ownpace-public-readiness-y7orc6-records-alpha14-live`, read
on 2026-11-22 from 0132's, 0139's and 0146's Status of that day; times are UTC. `ownpace-live` runs
`v0.2.0-alpha.14` since the owner's deploy of 2026-11-22, one run of alpha.12's `deploy-live.sh`
(the checkout's), which took at 09:20:23, one-way over alpha.12 by ledger migration 0070, managed
migration 0062 and the Trigger.dev pin; alpha.13 never ran on live. First, on the owner's word, the
copy before alpha.12, of alpha.11's databases and not proven, was deleted by hand, so its take made
a copy of alpha.12's databases and the task runner's, the way back from alpha.14; the checks after
it passed, and the hold, on from 09:00:52, came off at 09:51:03. No invitation is recorded yet (T5's
row for 0146). Every row that said live runs alpha.12 now says it runs alpha.14, with alpha.12 among
the tags it ran before, and the rows for 0132, 0141 and 0146 also say that alpha.13 was never
deployed to live; the rows for 0132 and 0134 say that the copy before alpha.12 was deleted by hand,
and which copy live keeps now: the copy before alpha.14, kept to its day 6, since no pass can prove
alpha.14 while the only organisation on live is closed (0139's Status). What T5 waits on is
unchanged.

**2026-11-20, records: T5's *Today* column after alpha.12 on live, the copy before alpha.11 deleted
by hand, and alpha.12 tagged without the O365 lane.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-alpha12`, read on 2026-11-20 from the tag and from
0132's, 0141's and 0146's Status of that day; times are UTC. `ownpace-live` runs `v0.2.0-alpha.12`
since the owner's deploy of 2026-11-20, one run of alpha.11's `deploy-live.sh` (the checkout's),
which took at 17:22:57, one-way over alpha.11 by ledger migrations 0068 and 0069, managed migration
0061 and the identity provider's pin. First live's `API_URL` was set to its outside address, and, on
the owner's word, *"A: fix with the deploy"*, the copy before alpha.11, of alpha.10's databases and
not proven, was deleted by hand, so its take made a copy of alpha.11's databases, the way back from
alpha.12; the checks after it passed, and the hold, on from 17:00:21, came off at 18:01:46. No
invitation is recorded yet (T5's row for 0146). Every row that said live runs alpha.11 now says it
runs alpha.12, with alpha.11 among the tags it ran before, and the rows that said no migration had
run on live by alpha.10's deploy now name alpha.11's. The rows for 0132, 0141 and 0146 also name
alpha.12's tag (`b4d11ee7`, Release run 44726032197) and its nights waived in the owner's words
(#1958); the rows for 0132 and 0134 say that the copy before alpha.11 was deleted by hand, and which
copy live keeps now; row 0140 records live's `API_URL`; and row 0141 records alpha.12 tagged without
the O365 lane, with no waiver of it recorded (0141's Status). What T5 waits on is unchanged.

**2026-11-18, records: T5's *Today* column after alpha.11 on live, the copy before alpha.8 deleted
by hand, and the O365 lane waived for alpha.11.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-a11`, read on 2026-11-18 from the tag and from
0132's, 0141's and 0146's Status of that day; times are UTC. `ownpace-live` runs
`v0.2.0-alpha.11` since the owner's deploy of 2026-11-18, one run of alpha.10's `deploy-live.sh`
(the checkout's), which took at 09:51:50, one-way over alpha.10 by managed migration 0060. Under
the owner's waiver, *"I waive the proving, I want to deploy now"*, the copy before alpha.8, of
alpha.7's databases and not proven, was deleted by hand first, so its take made a copy of
alpha.10's databases, the way back from alpha.11; the checks after it passed, and the hold, on
from 08:48:14, came off at 11:26:43. No invitation is recorded yet (T5's row for 0146). Every row
that said live runs alpha.10 now says it runs alpha.11, with alpha.10 among the tags it ran
before, and the rows that said no migration had run on live by that deploy now name alpha.10's.
The rows for 0132, 0141 and 0146 also name alpha.11's tag (`95ccf152`, Release run 44254015396)
and its nights waived in the owner's words (#1926); the rows for 0132 and 0134 say that the copy
before alpha.8 was deleted by hand, and which copy live keeps now; and row 0141 records the O365
lane waived for alpha.11, in the owner's words of 2026-11-17, *"Waive O365"* (0141's Status).
What T5 waits on is unchanged.

**2026-11-16, records: T5's *Today* column after alpha.10 on live, the O365 lane waived for alpha.10,
and T11's `.env` part on live.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a10-live`, read on 2026-11-16 from the tag and from 0132's,
0140's and 0141's Status of that day; times are UTC. `ownpace-live` runs `v0.2.0-alpha.10` since the
owner's deploy of 2026-11-16, one run of alpha.9's `deploy-live.sh` (the checkout's), which took at
07:02:20, reversible over alpha.9, since no migration file and none of the Trigger.dev,
identity-provider and ClickHouse pins moves between the two tags; its take kept the copy before
alpha.8 and took no other; the checks after it passed, and the hold, on from 06:47:20, came off at
07:16:17. No invitation is recorded yet (T5's row for 0146). Every row that said live runs alpha.9
now says it runs alpha.10, with alpha.9 among the tags it ran before. The rows for 0132, 0141 and
0146 also name alpha.10's tag (`fe0b1be2`, Release run 43763395814) and its nights waived in the
owner's words (#1917). 0141's row records the O365 lane waived for alpha.10, in the owner's words of
2026-11-16, *"2: yes"*, the answer to whether to record it as waived as for alpha.4 to alpha.9.
0140's row records T11's `.env` part done, by the owner's check of 2026-11-16, and T1 decided on
2026-11-15: Testing for the first testers (0140's Status).

**2026-11-15, records: T5's *Today* column after alpha.9 on live, and the owner's approval of the
legal texts.** Docs only, on the branch `claude/ownpace-public-readiness-y7orc6-a9-live-records`,
read on 2026-11-15 from the tags and from 0132's and 0139's Status of that day; times are UTC.
`ownpace-live` runs `v0.2.0-alpha.9` since the owner's deploy of 2026-11-15, one run of alpha.8's
`deploy-live.sh` (the checkout's), which took at 16:29:16, one-way over alpha.8 by the ClickHouse
pin, after ClickHouse's volume was copied by hand; its take kept the copy before alpha.8 and took no
other; the checks after it passed, and the hold, on from 15:14:44, came off at 16:57:19. No
invitation is recorded yet (T5's row for 0146). Every row that said live runs alpha.8 now says it
runs alpha.9, with alpha.8 among the tags it ran before. The rows for 0132, 0141 and 0146 also name
alpha.9's tag (`2524db42`, Release run 43690849909) and its nights waived in the owner's words
(#1905: *"I waive all waitings, so we can work efficiently."*); the rows for 0132 and 0134 say that
alpha.9's deploy kept the copy before alpha.8, and that ClickHouse's volume was copied by hand
before it and removed after; and the row for 0136 says live's registry moved to a network of its own
with it (#1902). The O365 lane: alpha.9 was tagged without a run of it, under the owner's waiver
(0141's Status, 2026-11-14, last), which row 0141 now names. Row 0139: the owner approved the
alpha's legal texts on 2026-11-15 at 14:47, in their words *"I approve the alpha's legal texts,
version 1.0, on 15 Nov 2026."* (0139's Status, 2026-11-15), the dated approval D4 as amended puts in
place of the lawyer's pass for the Alpha; the lawyer's pass stays before the first paid tier. What
else T5 waits on is unchanged by alpha.9: each row's owner's half, named in its cell.

**2026-11-14, records, later: T5's *Today* column after alpha.8 on live.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-live-a8`, read on 2026-11-14 from the tags and from 0132's
Status of that day; times are UTC. `ownpace-live` runs `v0.2.0-alpha.8` since the owner's deploy of
2026-11-14, one run of alpha.7's `deploy-live.sh` (the checkout's), which took at 15:05:12, one-way
over alpha.7, after taking the copy before the update at 15:01:07; the checks after it passed, and
the hold, on from 13:24:43, came off at 15:37:49. No invitation is recorded yet (T5's row for
0146). Every row that said live runs alpha.7 now says it runs alpha.8, with alpha.7 among the tags
it ran before. The rows for 0132, 0141 and 0146 also name alpha.8's tag (`20a1c0e1`, Release run
43583062424) and its nights waived in the owner's words (#1885: *"Yes, waive alpha.8's waiting
nights."*); the rows for 0132 and 0134 name the copy before alpha.6, which the daily duty deleted
on 2026-11-14, past its day 6, and the copy before alpha.8, which its deploy took; and the row for
0135 says live's identity provider moved to v4.20.3 with it. The O365 lane: alpha.8 was tagged
without a run of it, under the owner's waiver (row 0141; the entry below). What T5 still waits on
is unchanged by alpha.8: each row's owner's half, named in its cell.

**2026-11-14, records: T5's row for 0141, the O365 lane's waiver.** Docs only, with alpha.8's fold
(0146, Status of the same day). The owner waived the O365 lane for alpha.6, alpha.7 and alpha.8 on
2026-11-12; 0141's Status of 2026-11-14 quotes the question and the answer. T5's row for 0141 said
the question for alpha.6 was not yet answered and that no waiver for alpha.7 was recorded: it
names the answer now, with its *was:*. The lane stays owed for a later alpha. Nothing else in T5
moves here: live runs `v0.2.0-alpha.7`, and the rows that name what live runs wait for alpha.8's
deploy.

**2026-11-12, records: T5's *Today* column after alpha.7 on live.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-live-alpha7`, read on 2026-11-12 from the tags and
from 0132's Status of that day; times are UTC. `ownpace-live` runs `v0.2.0-alpha.7` since the
owner's deploy of 2026-11-10, one run of alpha.6's `deploy-live.sh` (the checkout's), which took at
14:21:09, reversible over alpha.6; the checks after it passed on 2026-11-12, and the hold, on from
14:11 on 2026-11-10, came off at 07:55:49 on 2026-11-12. No invitation is recorded yet (T5's row for 0146). Every
row that said live runs alpha.6 now says it runs alpha.7, with alpha.6 among the tags it ran
before; the rows for 0132, 0134, 0141 and 0146 also name alpha.7's tag (`45375ac2`, Release run
42605474898), its nights waived in the owner's words (#1860), and the copy before alpha.6, which
alpha.7's deploy kept and the daily duties delete on 2026-11-14. The O365 lane: alpha.7 was tagged
without a run of it, like alpha.4 to alpha.6, and no waiver of it for alpha.7 is recorded (row
0141). *(Waived on 2026-11-12: the entry of 2026-11-14.)* What T5 still waits on is unchanged by alpha.7: each row's owner's half, named in its cell.

**2026-11-08, records: T5's *Today* cells after alpha.7's build, and the outside probe of that
morning.** Docs only, on the branch `claude/ownpace-public-readiness-y7orc6-a7-records-2`, read
from GitHub and from the plans' Status of 2026-11-08; times are UTC. alpha.7's eight pull requests
merged on 2026-11-08 between 03:03 and 06:14 (#1840 to #1847). No tag carries them yet, so live
still runs alpha.6. Rows brought up to date:
- **0132.** A push runs CI and the repository scan on GitHub's hosted arm64 runner during the
  alpha (open question 1, #1842). The OTA names stay public for now, the owner's *"11: c, leave
  public for now."* (open question 7). And the probe's run below.
- **0135.** Open question 4: the console cannot be refused off the mesh at today's front, so
  nothing is built (#1845); open question 7: self-registration stays on (#1843). The probe asked
  live's form that founds an organisation for the first time, and it answered 404.
- **0139.** The probe's first run with `site_name=required` held `www.ownpace.eu` to live's front.
- **0133, 0136, 0140** (#1844): Proton publishes no sending limit for this login; 0136's open
  question 1 needs no answer, T1 and T3 being merged; Google's seven days are read from Google.
- **0141.** The O365 lane asks for the runner labels the two E2E lanes ask for (#1841). It has had
  no run since 2026-11-02, and whether it is waived for alpha.6 is still the owner's to say.
  *(Waived on 2026-11-12: the entry of 2026-11-14.)*
- **0144.** The cell said the owner's read of the guide's new sentence was owed: the Dutch is the
  owner's own words, and only the English waits for their read.
- **0145.** The Alpha's build on a phone merged as #1814 on 2026-11-05; the cell said on a branch.
- **The probe.** Exposure probe run 42448301600, dispatched by the owner on `main` at `200185fd`
  with `ota_names=report` and `site_name=required`, from 04:48:51 to 04:49:20, passed. No tried
  port answered on the front's two addresses but the front's own 5432, which said nothing in
  PostgreSQL's protocol. The four public names answered over TLS with no NetBird sign-in in front,
  and the issuer was `https://id.ownpace.eu`. Live's form that founds an organisation answered 404,
  and the app's headers matched the template at alpha.6's commit, read through the front for the
  first time (0158 T4). The OTA names answered over TLS, recorded in report mode, and
  `EXPOSURE_PROBE_HOST` is not set (0132's Status, 2026-11-08, later still).

Also: every Status entry of 2026-11-08 that named an alpha.7 branch, here and in 0119, 0132 to
0136, 0140, 0141, 0143 to 0146 and 0158, now names its merge, and so do 0159's entry of #1847 and
this plan's of #1839.

**2026-11-08, later, records: the invitation's tag, and open question 3 (T5).** Docs only, on the
branch `claude/ownpace-public-readiness-y7orc6-a7-records`, merged as #1843 (`d227b15f`). The owner,
at about 01:50 UTC: *"Tag with first invitation is 7 or even later. I did not decide yet"*, and
*"Build the recommended for alpha 7."*
- **The tag.** The first invitation waits for `v0.2.0-alpha.7` or a later tag; its date is not
  decided. Recommended was alpha.6, live since that morning, with the owner's dated acceptance of
  its waived nights. So alpha.6 is not the invitation tag, and alpha.7 is planned with its two
  counted nights run, not waived (0141 T14). T5's row for 0146 says so.
- **Open question 3**, with 0141's open question 1: (a), with one exception, as this plan
  recommended. A tester who names a source does not wait for that source's live proof: the
  experimental label answers it (D6). The exception is Microsoft 365 calendars, whose fetch of an
  event as iCalendar is unconfirmed (0059 T5): a tester who names them waits for the owner's own
  Microsoft 365 sitting (0141 T2). T5's row for 0141 says so.
- **Also recorded:** 0135's open question 7, self-registration kept on; and the tester guide's
  one copy before an update, now with its 7 days (0144 T1), which T5's rows for 0134 and 0144
  note.
- **Corrected:** T1 (b) and T3 (b) still said *not merged*: #1460 and #1465 merged on
  2026-10-04 (read from GitHub on 2026-11-08). Their rows say so, each with its *was:*.

**2026-11-08, records: T5's *Today* column after alpha.6 on live.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-live-alpha6`, merged as #1839 (`b832d027`), read on
2026-11-08 from the tags and from 0132's Status of that day; times are UTC. `ownpace-live` runs
`v0.2.0-alpha.6` since the owner's deploy of 2026-11-08, one run of alpha.4's `deploy-live.sh` (the
checkout's), which took at 00:32:28, one-way because the identity provider's pin moved
(`ghcr.io/zitadel/zitadel:v4.20.0 -> v4.20.1`); Trigger.dev (v4.8.3) and ClickHouse (26.8.36.3)
did not move. The hold was on from about 00:15 to about 01:08, and every check after the deploy
passed (0132's Status, 2026-11-08). Every row but 0147's is changed: each that said live runs
alpha.4 (all but 0134's) now says it runs alpha.6, with alpha.4 among the tags it ran before, and
0132's and 0134's say where live's copies stand. Facts that moved with it:
- **The tags.** Release run 42329960790 cut `v0.2.0-alpha.5` on 2026-11-07 at 02:38 on
  `c159a88e`, and Release run 42367456781 cut `v0.2.0-alpha.6` at 11:19:28 on `59b91458` (tag
  object `0b68615c`), both with their counted nights waived in the owner's words, listed in
  `WAIVER_VERSIONS`; alpha.6's tag message quotes them, *"we waive the night counts"* (rows 0132,
  0141 and 0146). alpha.5 was never deployed to live. alpha.6 was tagged without a run of the
  O365 lane, as alpha.4 and alpha.5 were; whether that is recorded as waived for alpha.6 is the
  owner's to say (asked 2026-11-07, 0141 T13), so row 0141's sentence on the lane stands.
- **The copies before an update.** On 2026-11-08 between 00:12 and 00:17 the owner removed
  alpha.4's copy (taken 2026-11-04 22:51) and ClickHouse's copy volume by hand, and set
  `COPY_DELETE_WHEN_PROVEN` back to `true` (one line). The deploy then took a new copy at
  00:29:17: the app's database, the sign-in service's database and the roles (5 entries; no
  Trigger.dev database, since its pin did not move). No migration has run on live, so nothing has
  proven alpha.6: the copy is kept until a pass proves the update, and the daily duties delete it
  after its day 6 in any case (rows 0132 and 0134).
- **The identity provider.** Live ran Zitadel v4.20.0 from alpha.2's deploy, and runs v4.20.1
  since alpha.6's (row 0135).

What T5 still waits on is unchanged by alpha.6: each row's owner's half named in its cell, the
owner's choice of the tag the first invitation waits for (row 0146), and the owner's own steps
below the table.

**2026-11-05, records: T5's *Today* column after alpha.4 on live.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-gonogo-alpha4`, read from GitHub and from the tag on
2026-11-05; times are UTC. `ownpace-live` runs `v0.2.0-alpha.4` since the owner's deploy of
2026-11-04 at 22:55:26, one run of alpha.3's script, ClickHouse's volume copied by hand first
(0132's Status, 2026-11-05), and every row that said live runs alpha.3 says so now. Facts that
moved with it:
- **The copies before an update.** Live keeps the copy alpha.4's deploy took (22:51) and
  ClickHouse's copy volume, with `COPY_DELETE_WHEN_PROVEN=false`, until the owner removes both,
  by 2026-11-10 (rows 0132 and 0134). No migration had run on live by that deploy.
- **Refusals that hold from live's next deploy.** #1752 (merged 2026-10-31) makes
  `deploy-live.sh` refuse a reachable-hosts list that names a host and `MOLLIE_API_KEY` set
  during the Alpha; `v0.2.0-alpha.4` carries it, but its own deploy ran alpha.3's script (rows
  0131 and 0136, and the owner's step 6). #1765 (merged 2026-11-01, in alpha.4) makes
  `setup-zitadel.sh` refuse a sign-in provider's key on a `.env` that may be live's, run by hand
  or by the bring-up (row 0140).
- **The tag.** Release run 41769231540 cut alpha.4 on `69f35528` with its nights waived in the
  owner's words, listed in `WAIVER_VERSIONS` with the fold (#1807); the O365 lane was waived for
  alpha.4 on 2026-11-02 and is owed for a later alpha (the tag: rows 0141, 0146 and 0149;
  the lane: row 0141). The six legal
  texts read 1.0 at the tag (row 0139).
- **Not run since.** The exposure probe's newest run is 40835664486 of 2026-10-29, so live's
  `/ui/login/register/org` has not yet been asked by it (row 0135). It is dispatched by hand,
  when the owner is there.

What T5 still waits on is unchanged by alpha.4: each row's owner's half named in its cell, the
owner's choice of the tag the first invitation waits for (row 0146), and the owner's own steps
below the table.

**2026-11-03, later, records: the deploy shell's Node is 26.13.0.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-1103-b`. The recommendation below was taken: between
about 09:50 and 10:30 UTC the owner installed Node 26.13.0 by `managed-bring-up.md`'s step 3, the official
tarball into a directory of their own, checked against nodejs.org's `SHASUMS256.txt` (OK, arm64),
beside the Node another tool of theirs keeps, which stays as it was. In a new login shell:
`node -v` v26.13.0, `command -v node` the new directory's `bin/node`, `pnpm -v` 11.28.9 in the
checkout, `libatomic1` installed. The first try put the `PATH` line in `~/.bashrc` alone, and a
new login shell still found 26.10.0: Ubuntu's stock `~/.profile` reads `~/.bashrc` and then puts
`~/.local/bin`, where the other tool's Node is linked, in front. The same line at the end of
`~/.profile` fixed it, and step 3 now says so.

**2026-11-03, records: the alpha.4 deploy's prerequisite, read in the shell the owner deploys
from, is met.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-03`; 0119's Status entry of the same
day has the rest. At about 03:20 UTC the owner read, as themselves in that shell: (a) `node -v`
v26.10.0, their own Node, first on their `PATH`, not the system's; (b) `pnpm -v` 11.28.9,
`packageManager`'s version; (c) `libatomic1` installed. The three checks of the entry of
2026-11-01 below hold, so the deploy can run from that shell. **Recommended before the alpha.4
deploy:** that Node to 26.13.0, the newest of the line (2026-10-28, the first marked LTS, and
the version the images run), since 26.12.1 (2026-10-21), which came after 26.10.0, was a
security release (`nodejs.org/dist/index.json`, read 2026-11-03); then `node -v` again.
`managed-bring-up.md`, *The Node in the shell you deploy from*, has the steps (its step 3
fetches 26.13.0 and checks it against `SHASUMS256.txt`).

**2026-11-02, records: 0141's *Today* cell, the O365 lane (T5).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-records-2026-11-02`. The cell said run 41273625023 was
queued for want of the runner label named after the machine. It was cancelled on 2026-11-02 at 02:00 UTC without
a runner; the owner added the label at about 07:40 UTC, and the lane's first run on a runner,
41418432093 on `main`, failed at its secrets check, `O365_CLIENT_ID` and `O365_TENANT_ID` not
set as repository secrets. Setting them is the owner's, 0141 T13 (a) (0141's Status of the same
day). The cell says so now, and so does a dated note on the entry of 2026-11-01, later, below,
which said the same.

**2026-11-01, later, records: five *Today* cells of T5 brought up to date (0135, 0136, 0139,
0141, 0146).**
Docs only, on the branch `claude/ownpace-public-readiness-y7orc6-records-2026-11-01-later`.
Read from GitHub on 2026-11-01; times are UTC.
- **0135.** Its cell, and the entry of 2026-10-31 below, said the exposure probe's ask of
  `/ui/login/register/org` was on a branch, not merged. #1753 merged it on 2026-10-31 at 23:05
  (`d669141d`); no *Exposure probe* has been dispatched since (its newest runs are of 2026-10-29),
  so live's page has not been asked by it yet. The same cell dated #1604 and #1611 2026-10-17
  and #1651 2026-10-23; GitHub's `merged_at` reads 2026-10-16 22:36 and 23:24 UTC and
  2026-10-22 22:39 UTC (`664dbbba`, `2493d81c`, `721c6ea8`), and the cell says so now.
- **0136.** Its cell said `deploy-live.sh`'s refusal of a list that names a host was built as
  #1752, not merged. #1752 merged on 2026-10-31 at 22:47 (`fca784f7`), as the entry of
  2026-10-31 below says, and the cell says so now; no tag carries it yet (`v0.2.0-alpha.3` is
  the newest), so no deploy of live's has run it.
- **0139.** Its cell dated #1317's merge 2026-09-29; GitHub's `merged_at` is
  2026-09-28T22:02:55Z (`df74a08f`), as 0139's rows now say.
- **0141.** The organiser canary's nightly half, 0141 T9 (b), merged as #1759 on 2026-10-31 at
  23:44 (`8c0654b3`), and the scheduled E2E (managed) of 2026-11-01 (run 41298604750) seeded
  event 3 and found nothing addressed to the canary at the catcher; (a), the owner's sitting, is
  still open. The O365 lane has still never run: `e2e-o365.yml` asks for a runner labelled
  after the machine as well as `self-hosted`, `linux` and `arm64` (`runs-on` at :85), and the self-hosted
  runner does not carry it, so a third run, 41273625023 (for #1767), has been queued since 04:34,
  while E2E (managed), which asks for the other three labels only, ran on that runner at 10:41.
  The step is the owner's, 0141 T13 (a): add that label to the runner, or drop it from `runs-on`,
  the choice #1137 left to the owner. *(2026-11-02: run 41273625023 was cancelled at 02:00 UTC
  without a runner; the owner added the label at about 07:40 UTC, and the lane's first run on a
  runner, 41418432093, stopped at its secrets check: the entry of 2026-11-02, records, above.)*
- **0146.** alpha.4's first preflight, Release run 41300769431 on `82d0c945`, refused 8 checks,
  each one the fold, `main`'s CI then queued, or the nights (0146's Status of the same day).
  Whether the first invitation waits for alpha.4 stays the owner's choice (the entry of
  2026-10-31, late evening, below).

**2026-11-01: what has to be Node 26 for the alpha.4 deploy is the shell it runs from, not
the machine.** Docs here; the refusal is in `deploy-live.sh` and `stand-up-live.sh` on the
same branch (0119's Status of the same day). `deploy-live.sh` runs `pnpm install`, the task
deploy and the site build on the `node` first on the `PATH` of the shell it is run from, and
live's timers run no Node, so only that node has to be 26; a system Node another service on
the host runs on stays where it is. The entry below said to move the host's Node (NodeSource's
line from `node_24.x` to `node_26.x`, `sudo npm install -g pnpm`), which on a host where
another service runs on the system's Node would move that service too, and is not needed.
**Still the owner's, before deploying alpha.4,** *(read on 2026-11-03 and met: the entry
above)* in the shell they deploy from, as themselves
(not under `sudo`, whose `secure_path` finds the system's node), in `~/ownpace-live`: (a)
`command -v node` and `node -v` name a Node 26 (one of their own, put first on their `PATH`
with nvm, fnm or a tarball in a directory they own, when the system's is 24); (b) `pnpm -v`
says `packageManager`'s version, `pnpm@11.28.9` at alpha.4 (any pnpm that runs it there is
enough; installing it into their own Node 26 needs no `sudo`); (c)
`dpkg-query -W -f='${Status} ${Version}\n' libatomic1` says `install ok installed` (Node 26's
binaries need it). **For the alpha.4 deploy that reading is the check:**
the deploy runs alpha.3's `deploy-live.sh`, the copy in the checkout before it moves, which
reads no Node. From the deploy after alpha.4 the script refuses a node below the tag's
`engines` itself, naming its path and version. The steps are in `managed-bring-up.md`, *The
Node in the shell you deploy from*, and `release.md` §5 lists them with the deploy's other
checks. The same machine's self-hosted runner needs `libatomic1` before the pull request's E2E
runs there.

**2026-10-31, late evening: the alpha.4 deploy has a prerequisite on live's host, Node 26.**
Docs only, here. The owner decided Node 26 for alpha.4, with `engines` at `>=26` (0119 §3
item 7, taken, and 0119's Status of the same day). `deploy-live.sh` runs `pnpm install`, the
task deploy and the site build on the host's own Node, and pnpm only warns when that Node is
below `engines`, so nothing stops a deploy from a host left on 24. The owner's steps this
entry gave for the host are corrected by the entry above (2026-11-01): the shell the deploy
runs from is what moves to Node 26, not the system's Node. **And after it, before inviting
anyone:** Node 26's `fetch` offers HTTP/2, and no gate reaches Google's APIs, Dropbox or Box
(E2E (managed) builds their consent URLs and never opens them), while the o365 lane reaches
Graph only through its own client, not the product's connectors. So the first HTTP/2 traffic
from the product's connectors to those four is a migration on live after the alpha.4 deploy.
One small migration from each of those the owner has an account with (a Microsoft one
through the product too) is that proof, and it is best had before a tester's. Whether the
first invitation waits for alpha.4 stays the owner's open choice (the entry below).

**2026-10-31: 0135's *Today* cell says the exposure probe asks live's organisation sign-up page
(T5).** Docs only, with 0135 T1's outside check, on branch
`claude/ownpace-public-readiness-y7orc6-exposure-probe-registration`, merged as #1753 on 2026-10-31 at 23:05 UTC
(`d669141d`). The cell said
the probe did not yet ask whether that page answers 404; it now says the probe asks
`/ui/login/register/org` at `id.ownpace.eu` on every dispatch and fails unless it answers 404.
No other cell is changed.

**2026-10-31: `deploy-live.sh` refuses Mollie's key during the Alpha, and a host in live's list
at any time.** Built on branch `claude/ownpace-public-readiness-y7orc6-deploy-live-alpha-refusals`,
#1752, merged as `fca784f7`. Before, §3 T3's *"`ownpace-live` keeps `MOLLIE_API_KEY` empty, which is a T5 check"*
and 0136 T2's empty list on live were the owner's to read, and T5's row for 0136 said `deploy-live.sh` did not refuse a list
(`stand-up-live.sh` did, at the first bring-up only). With it, every deploy and every dry run refuses,
before the fetch and any docker call, by key and never by value, beside the sign-in keys:

- `OWNPACE_REACHABLE_HOSTS` naming a host, whatever the stage, since 0136 T2's rule for live is not
  the Alpha's;
- `MOLLIE_API_KEY` set while `OWNPACE_STAGE` is `alpha`. Mollie's live key goes in with the switch
  that ends the Alpha, in the same change that empties the stage: `docs/ending-the-alpha.md`,
  *Before* step 2 and *The switch* step 4, and `docs/managed-bring-up.md` 8i and *Not part of
  the stand-up* say so now (they said *"before the alpha ends"*).

Each is read as Compose hands it to the app: one pair of double quotes off, so `KEY=""` is empty
and `OWNPACE_STAGE="Alpha"` is the Alpha; the stage trimmed and in any case, as `alphaFrom` and
`holdsAtCeiling` read it; the list as `reachableHostsFrom` reads it, a name being what is left
between commas and whitespace. An `.env` shaped like live's (the Alpha's stage, both keys empty,
on the lines `managed.env.example` writes) still deploys.

- **Proved.** `scripts/a-deploy-from-a-named-tag.unit.test.ts` gains 17 cases:
  `managed.env.example` writes the three lines, the keys empty; a full deploy on an `.env` shaped
  like live's takes; six `.env`s whose keys are empty as the app reads them, or that set Mollie's
  key with no Alpha, pass the dry run; nine are refused, in the deploy and the dry run. Against `main`'s script the nine fail and the eight that pass still pass.
- **Mutations:** 8, all killed: either check dropped, the list's check gated on the Alpha or made
  to count commas, Mollie's check on any stage, the double quotes kept, the stage compared in its
  case, and untrimmed.
- **When they start to apply.** `deploy-live.sh` runs the copy of itself that was in the
  checkout before it moves, so the refusals bind from the deploy after the one that moves live
  onto a tag carrying them: live's deploy to that tag runs alpha.3's script, which has neither.
  For that deploy the owner's reading of both keys in live's `.env` is still the check; on
  2026-10-29 both read empty (the entry below).

**2026-10-31: live runs `v0.2.0-alpha.3`, and the owner's readings of 2026-10-29 (T5).** Docs
only. Every *Today* cell that said live runs `v0.2.0-alpha.2` now says it runs `v0.2.0-alpha.3`
since the owner's deploy of 2026-10-30. The cells for 0130, 0131, 0134, 0135, 0136 and 0146
carry what the owner read on live on 2026-10-29, on alpha.2; those for 0132, 0141, 0146 and 0149
the release and its waived nights; 0142's the box timers read before the deploy; 0152's #1743,
merged. Read against `origin/main` (`e1b21aac`, the tag's commit), GitHub's tag, release and
runs, and the owner's record of the deploy (0132's Status, 2026-10-31).

- **Live.** `v0.2.0-alpha.3` was tagged on 2026-10-30 on `e1b21aac` by Release run 41066208430
  (#16), its counted nights waived by the owner for that version alone (0141 T14, #1741), and
  the owner deployed it to live the same evening: it took at 23:44 UTC, in the two runs 0146 T13
  needs. Neither copy before an update is kept: the owner removed both by hand, so live's way
  back from alpha.3 is forward only. No migration has run on live.
- **Read by the owner on live, 2026-10-29, between about 21:20 and 21:40 UTC, on alpha.2:**
  `BACKUP_RETENTION_DAYS` 7 in live's `.env` and in its API container (0134 T0 step 3, PASS);
  `OWNPACE_STAGE` `alpha` and `MOLLIE_API_KEY` empty in both (0131); `OWNPACE_REACHABLE_HOSTS`
  empty in both (0136, PASS); `/api/version` and `/version.json` both `0.2.0-alpha.2` `f62bcbe2`
  (0146, PASS for those two); `REPORT_MAIL_TO` empty, so the form did not name the mailbox, then
  set to `support@ownpace.eu` at 21:36 UTC with the API recreated, and read back (0130, PASS
  after the fix); at 21:37 UTC one organisation counted on live, and from outside the
  organisation sign-up page answering 404 (0135 T3, and T0's outside check).
- **The tag the first invitation waits for.** It was `v0.2.0-alpha.2` (the owner's *"Two
  tags"*, the entry of 2026-10-05 below). Live now runs `v0.2.0-alpha.3`, which carries all
  that alpha.2 did. The owner has not said whether the first invitation now waits for alpha.3
  or for another tag; that choice is left open here.
- **Still the owner's, and not recorded as done:** the entry of 2026-10-29 below lists them;
  of that list, 0134's read-back of 7, 0136's reading, 0146's `/api/version`, and 0130's
  `REPORT_MAIL_TO` are done. 0135 T0's read-back of the restrictions themselves was not run
  (optional in the owner's steps), and a user of another organisation refused on live is not
  recorded. 0142: both box timers read active on live on 2026-10-30; T0's test alert and its
  recovery, and the test mail, are not recorded.

**2026-10-29: T5's *Today* column says what `main` has, and what the plans record of live.** Docs
only. Every *Today* cell is rewritten, 0140's and 0147's included, against `origin/main`
(`e8dd2c1e`), the code where a cell names it, GitHub's tags, releases and workflow runs, and the
owner's record of live's launch; each change names its pull request and the date it merged
(Europe/Amsterdam). The previous column, the 2026-10-16 refresh's, is at `e8dd2c1e`. No other
plan is changed.

- **Live.** `ownpace-live` runs `v0.2.0-alpha.2` since the owner's deploy of 2026-10-28; the
  Release workflow (#1682) cut the tag on 2026-10-27, and `www.ownpace.eu` serves live's site
  since 2026-10-28. The exposure probe passes from outside since its later runs of 2026-10-29:
  443 over TLS on the four names, no NetBird sign-in in front of them, TCP 5432 a note (#1730).
  On 2026-10-29 a fresh sign-in on live got the acceptance screen at 1.0, and
  `operator.sh check role-below-admin` exited 0 there. No migration has run on live yet.
- **Still the owner's, and not recorded as done.** 0131: a look at the note and the Billing page
  on live. 0132 and 0093 T2c: 0132 T3 (d)'s check, one log line of each on live, which also
  settles `TRUST_PROXY`. 0133: T4's walk with an outside inbox. 0134: the read-back of 7 on live,
  and T4, which the owner chose on 2026-10-29 not to do for now. 0135: T0 on live. 0136: a
  reading that live's `OWNPACE_REACHABLE_HOSTS` is still empty. 0139: the dated approval of the
  final texts. 0140: T11 on live, T1 and T0. 0141: the walk with two strangers, the organiser
  canary and the sittings for *Live proofs*. 0142: T0's test alert and its recovery on live, and
  T3's units installed there. 0143: T9's sitting. 0144: the guide's page and the support line
  read on live. 0145: T0's retest, the Dutch wording (T6) and T10's walk on two phones. 0146:
  live's build stamp, `/api/version`, the task deploy's output and a problem report from live.
  0148: T0, the Dutch card guides, and T8's tenant walks. 0150: T8's result. 0152: T0, the
  owner's read. 0130: `REPORT_MAIL_TO` in live's `.env` and the test report near 5 MB, with its
  reply.
- **No step left to the owner in the cell:** 0137, 0138, 0147, 0149, 0153 and 0154.

**2026-10-16: T5's *Today* column, and the plans' task tables, say what `main` has.** Docs only.
Many cells still read *"Proposed, nothing built"*, *"built on branch …, not merged"* or *"not
yet tagged"* for work merged since 2026-09-28. Each was read against `git log` on `origin/main`
(`60ac8fb5`), the code where a cell names it, and GitHub's tags, releases and workflow runs, and
rewritten:

- **T5's go/no-go table.** Every *Today* cell but 0140's and 0147's is rewritten, naming the
  pull request and the date it merged (Europe/Amsterdam). Among them: 0152, 0153 and 0154, which
  read *"Proposed, nothing built"* or *"The rest is proposed"*, are built; 0138's T1, T2 and T3
  step 2 are merged (#1323, #1330, #1358, #1403); 0137 T7 is merged (#1294); 0145 T5 is
  merged (#1308); 0150's Paper docs are refused by name (#1297); 0143's tasks name their
  machine (#1338) and the tick caps the passes in flight (#1296); `v0.2.0-alpha.1` is tagged
  and published (2026-10-06), `v0.2.0-alpha.2` is not; the managed gate's scheduled runs are
  green from #252 to #256. The column says what `main` has and what the plans record of live;
  what runs on `ownpace-live` is not read from here. The previous column is at `60ac8fb5`.
  0140's cell is about the owner's Google console and 0147's about other plans' notes; nothing
  on `main` changes either, and both stay as they were.
- **The task tables.** Rows whose status said built and not merged, or 🟡, for work on `main`
  now say ✅ with the pull request and its merge date, and keep what they said under
  *— was:*, in 0093, 0130, 0132, 0134 to 0139, 0142, 0144 to 0148 and 0152. No plan's Status
  block but this one is changed: other branches are editing several of them.

**2026-10-05, later: D4 amended: the Alpha opens on the owner's approval of the texts, and the
lawyer reads them before the first paid tier.** Plans only. Asked whether the lawyer's pass still
comes before the first invitation, or whether the Alpha opens on the owner's own approval of the
texts with the lawyer before the first paid tier, the owner: *"Lawyer is fine, we move forward.
Finalize what is left."* Read as the second. So the first invitation waits for the owner's
approval of the final texts, dated in 0139's Status block, and not for a lawyer's pass. Nothing
records a pass by a lawyer, so the words are not read as one. D4's amendment of today, T5's row
for 0139 and the owner's step 1 say so; 0139 has the whole record (D1's amendment).

Two more of the owner's answers of the same day change T5's rows, each recorded in full in its own
plan:

- **0140:** live's consent address goes on the OTA stack's Google client for the Alpha (*"We
  reuse the current Google OTA-client for the apha."*), not on a new client as 0140 T11 advised,
  and Microsoft and Dropbox first try the OTA stack's registrations, with live's own only if
  that cannot work (the owner's correction of the same evening: *"correction: we will first try to reuser the Microsoft and Dropbox oauth client. If that cannot work, i'll register a new client."*). T5's row for 0140 and
  the owner's step 4 carry a dated note.
- **0146:** two tags (*"Two tags"*). `v0.2.0-alpha.1` stands live up and is rehearsed on;
  `v0.2.0-alpha.2` carries the final texts and is the tag the first invitation waits for. T5's
  row for 0146 carries a dated note.

**2026-10-05: Current usage says what has moved, by kind, in place of the four measurement
cards.** The owner asked what the cards told a customer: *"billing shows 'Storage', but why? we
dont store much for real, right? and what would API calls tell customers, why show it? Also for
Compure hours: why? Perhapse we just need to show the usages that counts: data moved and number of
objects moved. Reason if we should show per kind or all sum up?"* That replaces the 2026-10-04
answer below (*"Keep, no money icons"*).
- **What the four were.** *Storage* was the bytes written to the new home that month, though
  Ownpace keeps none of the data. *Data Transfer* was the same bytes again (the metering sets the
  one to the other). *Compute Time* was the hours the passes ran, and *API calls* the number of
  passes. All four are Ownpace's own costs. None is something the customer moved or pays for.
- **What Current usage shows now**, under *What has moved*, in total, across every migration:
  - *All data* first, from the meter the tier reads, the alpha's share included, in MB below a GB
    (the owner, on the first version, which left the size to the tier block: *"it now does not
    show moved MB or GB? It should also show that"*);
  - then one card per data type the app moves, tasks included, each with its data type's own icon
    and its count, 0 for one that moved none (the owner: *"and how about tasks? We still dont show
    tasks"*; the first version left out a kind that had moved nothing);
  - under them, as before, the tier block, with *Data moved, in total*, the figure the tier counts.
- **Items per kind, not a sum** (the owner's question). An email, a contact and a 4 GB film are not
  one unit, so a sum of items is a number nobody can check, and it decides nothing. A kind is what
  a person can hold against their old account. The data is the one total, because the tier counts
  it as one. Sizes per kind are not shown: they come from the items' own sizes, which do not add
  up to the meter's first copies, and two figures that should agree and do not are worse than one.
- **One count, not a new one.** The items are the counts each migration's page shows (0154 T2),
  read from the same answer (`GET /api/migrations/progress`), so the two cannot disagree. There is
  no API change: `/api/billing/usage` still serves the four quantities, which `/usage/history` and
  the invoice freeze (0121) read.
- **Guarded** in `a-bill-nobody-will-send` and `Billing.unit.test.tsx`, run against main's page
  first, where all fourteen new cases fail:
  - all the data first, as a size from the meter, in MB below a GB;
  - every kind with its count summed over every migration, in the app's order, tasks included at
    0, the list walked from `DISCOVERY_DOMAINS`;
  - each card wears its data type's own icon, and none reads as money;
  - the four labels are gone in both languages;
  - *"Nothing has moved yet."* when nothing has, and a failed read is said, never shown as zero.

**2026-10-04: the request form gets a spam trap.** The owner chose *"Honeypot now
(Recommended)"*, not a time check and not parked. It is built as 0093 T2d on branch
`claude/ownpace-public-readiness-y7orc6-a-knock-no-person-made`, not merged. T5's 0093 row
carries the note.

**2026-10-04: the end of the alpha has a runbook.** [docs/ending-the-alpha.md](../ending-the-alpha.md)
names every place the stage enters a process, what each does during the alpha and after it, what
must be true first, the switch on live (`.env`, then `deploy-live.sh`), and the checks that it
reached every part. One fact it surfaces for §3 T4's (b): the API asks for the texts **only while
the stage is `alpha`** (`acceptanceAsked`), so emptying the stage as the code stands asks nobody
to accept the new conditions. Guard: `scripts/the-end-of-the-alpha-names-every-switch.unit.test.ts`
(a file that starts reading the stage fails until the runbook names it).

**2026-10-04, later still: T3's last two items decided; the measurement cards keep their
figures, with neutral icons.** The owner answered the two items T3 still held as **Proposed**.

- **The four measurement cards:** *"Keep, no money icons (Recommended)"*, not *"Hide during the
  Alpha"* (this plan's proposal) or *"Remove for good"*. That keeps 0121 T4's decision of
  2026-09-09 (*"i want to offer customers the insight"*). On every deployment the cards keep
  their labels, figures and layout. Their icons were a rising trend, a dollar sign, a credit card
  and a document. They are now a hard drive, two arrows, a stopwatch and a pulse line. The
  Payment Methods card keeps its credit card. §3 T3 has the details.
- **Run rows:** *"Accept (Recommended)"*. They are not pruned during the Alpha. 0143 T6 stays
  parked, its trigger unchanged, and 0143 T9's sitting will count the rows, which is what they
  cost. Nothing to build.

Proved by a guard written first. `a-bill-nobody-will-send` gains 12 cases, in English and Dutch:
during the Alpha, outside it, and with the edition flag set to the appliance (a page the
appliance itself never routes to, `AppRoutes.tsx`). Each card shows its figure and carries the
neutral icon named for it, and no icon in the Current usage section has a name on the guard's
money list. The guard reads each icon's name from the class lucide-react gives it. It also finds
the Payment Methods card's credit card, so it can see an icon at all. On the unchanged code 6 of
the 12 failed, each naming `trending-up`, `dollar-sign` and `credit-card`. All 35 cases in the
file pass after. Seven mutations each failed cases: the dollar sign back (6), a euro on Compute
Time (6), a card without its icon (6), a figure dropped (6), the cards hidden during the Alpha
(4, the Alpha's own), a rising column chart, a candlestick chart and a price tag in place of the
first three icons (6), and the old document icon back on API calls (6). The last two passed
before review pinned each card's icon by name. On branch
`claude/ownpace-public-readiness-y7orc6-measurements-not-money`, not merged.

**2026-10-04, later: the note is the owner's welcome (D4's amendment).** The owner gave the note
new words, and minutes later changed their second half. D4's amendment quotes both messages and
the two answers that followed. The note now says NL *"Welkom bij de Alpha! Probeer Ownpace
rustig aan uit, en help anderen makkelijker over te stappen naar Europese alternatieven."*, EN
(a translation; the owner wrote only the Dutch) *"Welcome to the Alpha! Try Ownpace at your own
pace, and help others move to European alternatives more easily."*, and then its two links. Nothing else (*"Welcome only"*). It is the
same note on every signed-in page, on `/login` and on `/request-access`.

- **Both mails** (access-granted and invitation) open their Alpha paragraph with the same
  welcome. Then the facts follow, word for word as before: nothing is charged, the Alpha can end,
  no backups apart from one copy kept up to 7 days, keep your old account (*"Welcome, then the
  facts"*). Then the conditions' line and the guide's line. The old first sentence, *"Alpha: a
  small invited group is trying this service out."*, is gone from the note and the mails: the
  welcome takes its place.
- **The dictionary.** `alpha.note.lead` holds the first sentence, in bold. A new key,
  `alpha.note.welcome`, holds the second. `alpha.note.terms` and `alpha.note.keep` are deleted:
  nothing read them any more.
- **Where the facts still reach a tester:** both mails, the Alpha conditions (accepted on the
  acceptance screen), the tester guide, and the Billing line and the request hint
  (`alpha.nothingCharged`, unchanged). The guide names the one copy before an update, but not
  its 7 days: only both mails and the conditions §6 give those.

Proved by guards changed first to the new decision. On aa8a576e, 54 cases failed. In web, 34:
`an-alpha-said-out-loud` (the note is exactly the welcome and its two links; both mails open
with the note's own words and then the facts; the note carries none of the facts) and
`what-the-app-says` (the request form's note says nothing about backups, and both mails name the
one copy). In node, 20: `the-alpha-by-its-name`, the grant and invitation mail tests in shared,
and the three api tests that find the paragraph by its first words. `a-bill-nobody-will-send`
now holds *"charged"* to both mails instead of the note. `what-the-mails-say` pins the one-copy
sentence in the invitation mail too. All are green after. Same branch, not merged.
After review, `an-alpha-said-out-loud` also holds the note's shape: the first sentence is its
only bold text, and the two links' names are the owner's, written out in the test.

**2026-10-04: T1 (b) built, and the Alpha spelt as the conditions spell it.** On #1439 the owner
answered *"akkoord, Alpha"*. So the test phase is *Alpha*, a proper name with a capital, in the
running text of both languages: *de Alpha kan stoppen*, *the Alpha can end*. The glossary's old
rule, *alfa* in lower case, is gone. Every sentence a tester or an applicant reads changed: the
note, the Billing line and the request hint, the ceiling lines, the too-large lines and the
engine's sentence behind them, the Team page's refusal with the API's 400, the API's 409, both
mails, and the tester guide. The guide's Dutch address moved with it, to
`/nl/alpha-handleiding.html` (0144's Status). And T1 (b) is built:

- **The note links the Alpha conditions and the tester guide** after its words, in the reader's
  language, each by its own title, in a new tab, through `LegalLinks` (always shown, the owner's
  choice of 2026-10-03). On the acceptance screen the list below the note links the conditions
  as well: the note keeps one shape everywhere.
- **The access-granted mail** ends its alpha paragraph with the conditions' line and then the
  guide's: EN *"Read the guide to the Alpha before you start:"*, NL *"Lees de handleiding voor
  de Alpha voordat u begint:"*, then the address.
- **The invitation mail** (0156 T3) carries the same two lines after its alpha paragraph, in the
  organisation's language. The privacy line stays last.
- **The OTA site's documented build** hands the stack's own `OWNPACE_STAGE` to
  `node site/build.mjs` (`www.yml`, the bring-up's site section, and the command the build prints
  when `OWNPACE_APP_URL` is missing), so the guide the OTA app links is there when that stack runs
  the alpha. Documentation only: a person rebuilds that site.

Proved by guards written first. `scripts/the-alpha-by-its-name.unit.test.ts` is new: it reads the
dictionary, both mails, every string in the source (with TypeScript's parser, so no comment is
read and none hides code), and every page the site writes, and 13 of its 17 cases failed on
cd318823. On the same code `an-alpha-said-out-loud` failed 23 of 50 with its link cases,
`a-policy-link-that-answers` 7 of 45 (the mails' guide address, and the OTA build command in
`www.yml`, the bring-up and the build's own refusal), and the mail and invitation tests in api
and shared 19, the invitation in both languages. With the tests that quote the old words and the
renamed guide's cases, 54 node cases and 39 web cases failed; all are green after. The invitation
that cannot make its addresses from `LEGAL_SITE_URL` answers `failed`, sends nothing and spends
no allowance; that case passed before too, and fails when the guard around the addresses is
removed. On branch `claude/ownpace-public-readiness-y7orc6-the-alpha-by-its-name`, not merged.

**2026-10-03: session M may run the managed gate on `main` itself after a merge** (§6). Asked
whether it should dispatch E2E (managed) on `main` after a merge rather than wait for the
nightly run, knowing that a dispatch deploys `main` to the OTA stack and restarts, for a few
minutes, the containers the owner's own migrations write to, the owner answered *"Yes"*. The
first such run was dispatched the same evening, on `main` with #1410 and #1411.

**2026-09-28, late evening: the three UX plans are whole plans in the minimum, and R builds
them as group R8.** Asked the three plans' open questions, the owner answered:

- *"before we start Alpha i want this fixed/completed."* So T5's rows for 0152, 0153 and 0154
  are now each the whole plan. Nothing in them waits for `WWW_LIVE` or the first invoice any
  more.
- *"you draft the workplans and UX/visual image elements we might need or explain in the
  workplans how/with what the other session should make those."* So the session that wrote the
  plans drafted their drawings in `docs/design/0152-0154/`, and §6 gives the work to R as group
  R8, after R2 and R4.

Two of 0153 T1's faults are already open as #1315 and #1316. 0152 now carries the price list the
owner set the same evening (0152 D9–D12), so T5's 0152 row also names 0111's yearly invoicing and
refunds and the lawyer's check of the price wording.

**2026-09-28, evening: three UX plans join the minimum (0152, 0153, 0154).** The owner asked for
the site and the app to become more intuitive, and answered four questions. One was how that work
sits against this list: *"Before the first invitation"*. So T5 gains three rows:

- **0152:** the site says the alpha, names the destinations and shows the move.
- **0153:** one move per person, built from the Migrations page, with four faults the audit
  found fixed first.
- **0154:** progress with totals, a time range and the cutover steps' counts.

Each plan's own minimum is in its Status table. What only a search engine or a paying customer
meets waits for `WWW_LIVE` or the first invoice (0152 open question 1). §6 gives the three plans
no group yet: who builds them is 0153's open question 1, because their files overlap R1, R2 and
R4's.

**2026-09-28: 0145's row and R4's wait, on branch
`claude/ownpace-public-readiness-y7orc6-a-consent-window-opened-by-the-press`, not merged.** 0145's
Status records T0's first press: in Safari on an iPhone, with *Block Pop-ups* on, *Connect with
Google* did nothing. T5's row for 0145 still said whether Safari blocks the window was T0's to
find out, and §6's R4 still waited on T0 before step 3. The row now says what the press found,
and R4's wait says it is met. T0's retest after T5, and its repeat from the mail app's browser,
are still the owner's (0145 T0).

**2026-09-28, afternoon: Paper export moves before the alpha (0150 D6, amended).** M8's steps 1
and 2 merged (#1297, #1298). Asked whether steps 3 and 4 should come before the alpha after all,
the owner answered *"yes, paper export before the alpha"*. So T5's 0150 row adds 0150 T3 and T4 to
the minimum, and §6's M8 row puts steps 3 and 4 before the alpha and step 5 after it. 0150 T2's
listing of the owner's account still comes before step 3.

**2026-09-28, later: the owner answered open questions 1 and 6, and T5 follows 0134's and 0138's
answers of the same day.**

- **Open question 1, the end of the alpha: (b).** *"End of aplha: we continue, perhapse move off
  [the machine] to other hoster."* Everything carries on under new conditions, perhaps on another host
  than the reference machine. T4 is decided, and §3 T4 now lists what (b) needs. §3 T3's run rows
  keep growing after the alpha, so 0143 T6's trigger (*"its organisations carry on after it"*)
  fires when the alpha ends.
- **Open question 6: (a)**, through the owner's (b) for 0137 T0: *"6. The Roles (0137 T0): b"*
  ("6." is the owner's own item number in that message). 0137's (b) is its (a) with T7: testers
  are asked to invite nobody and to share progress links; if they invite anyway, the product
  offers owner and admin only (0137 T7), and the tester answers for whom they invite.
  Invitations are not switched off, which was this question's (b).
- **T5's 0131 row** says both answers, and that 0137 T7 is built on branch
  `claude/ownpace-public-readiness-y7orc6-an-owner-or-an-admin-for-the-alpha`, not merged.
- **T5's 0134 row:** the minimum now asks that the conditions, T1's note and the grant mail all
  say what live keeps: no backups, only a copy made before each update, kept at most N days
  (0134 open question 1 (b); N is 7, *"7 days is ok"*). §3 T1 records that the note's and the mail's *"nothing is backed
  up"* changes with N; that is not built. The minimum also asks for 0134 T0's new step 4: the
  owner deletes a copy older than N days, whether or not a deploy followed it.
- **T5's 0138 row:** T1, T2 and T3 step 2 are built before the first invitation (0138 T0 (a),
  *"0138 T0: build the fix first."*), and the minimum also asks for the owner's one-off deletion
  of the stored `DIRECT_DATABASE_URL` on each plane that holds it. Its *Today* cell says that T2
  waits on 0138 open question 3. §6 group R6 gains T1 with T2 and T3 step 2 as steps 4 and 5, and
  waits on 0138 open questions 2 and 3, no longer on 0137 T0.
- **Follow-ups in other plans, for (b), not changed here.** Each still reads the end of the alpha
  as (a):
  - 0140 §3 T0: the owner removes the testers' Google test-user entries at the end of the alpha.
    Under (b) the testers carry on, and removing the entries would break their Google
    connections.
  - 0144 §3 T1: the guide says what happens at the end of the alpha *"once it is decided"*.
  - 0139 §3 T7: *"The end of the alpha (0131 T4, option a) uses the same command for every
    organisation."*

T5's 0133 row already asks for T4's walk before the first invitation, which 0133's answers of the
same day keep (no interim catcher on live), so it is unchanged.

**2026-09-28: four more *Today* cells caught up, on branch
`claude/ownpace-public-readiness-y7orc6-rows-that-said-not-merged`, not merged.** T5's cells for
0133, 0136, 0142 and 0143 still said what pull requests that merged on 2026-09-27 and 2026-09-28
had made untrue. Each now says what is on `main`, citing them: 0133 (#1245, #1249, #1260), 0136
(#1230), 0142 (#1244, #1252, #1263) and 0143 (#1243, #1252, #1258, #1259, #1262, #1266). Each also
says what is still open: the owner's steps (0133 T0, 0142 T0, 0143 T0 and T9's sitting), and
`ownpace-live`, which is not stood up (0132 T1b). The other rows and the minimums are unchanged.

**2026-09-27, evening: the rows that caught up.** Twenty-nine task rows in 0132 to 0148 still
said a task was built on one of this session's branches and not merged, and each branch's pull
request had merged into `main`. The marker of the part that merged now reads ✅ **done** in the
pull request, with the date `main` took it (the merge commit's own date, at +02:00, as the rows
already written that way have it). What a row still leaves open (📋, ⏳, 🅿️, a part not built) and any *was:* tail are
unchanged, and so are the dated notes that say *not merged*, which held when each was written.

- #1155 (2026-09-24): 0147 T1, T2, T3 (a) and T4.
- #1171 (2026-09-25): 0141 T1, and 0140 T8 (a) and T9 (a), the labels.
- #1175 (2026-09-25): 0136 T5. #1178 (2026-09-25): 0148 T9, which was stacked on it.
- #1188 (2026-09-26): 0144 T3 (a) and (c). #1191 (2026-09-26): 0148 T4 (b).
- #1194 (2026-09-26): 0140 T7 (b). #1195 (2026-09-26): 0140 T2 (b), T3 (a) and T6 (b).
- #1205 (2026-09-27): 0148 T5 (a). #1213: 0144 T7. #1214: 0134 T1 (a) and (b). #1217: 0133
  T1's guide subsection. #1218: 0138 T5 step 1.
- #1208 (2026-09-27): 0145 T6, and T4's Grant and View lines, which went in with it.
- #1215 (2026-09-27): 0141 T7 (a) and T12 (a1), and 0145 T10's runbook stage.
- #1222 (2026-09-27): 0138 T3 step 1 and T4. #1219, from the same branch, was closed unmerged
  and #1222 replaced it.
- #1231 (2026-09-27): 0146 T6 (a). #1232 (2026-09-27): 0132 T6 (b), in the words the open pull
  requests #1233 and #1236 already carry for that row.

**T5's table.** Nine *Today* cells said what these merges had made untrue, and now say what is on
`main`, citing the pull request: 0136 (the rule is merged and off; the network check is on), 0141
(T1's section, T10 (a), Stage 8), 0144 (the grant page, the Connect line, the sign-in link), 0145
(the menu, the grant page's language), 0146 (`node-24`, 0146's Status has a line), 0147 (the three
notes; 0009's T13), 0148 (the guides, the archive, the hints, the tag, the renderer, the
profiles), 0149 (T1 to T5), and 0130 (`managed.yml` hands the API the helpdesk settings since
#1148, 2026-09-24). The other rows were read against `main` and still hold. What a cell says about
the owner's consoles, a live instance or CI's run history (0135, 0140, 0141's run #191) was not
read again.

**Left, and whose.** The other session's rows, on `claude/mailbox-sync-errors-c2xsw2-*`: 0136 T1
and T3 (the open #1230 and #1234 rewrite them), 0139 T6, and 0149's. 0132 T1, T1f, T3 and the
T1g/T1b text: the open #1233 and #1236 change them, and are the only ones still open for 0132's
rows. 0143 T9 was left while #1235 was open; #1235 merged at 18:25 on 2026-09-27, and the same
change then marked the script done there too.
Rows that already said *merged* in their own words: this plan's T1 to T3, 0145 T1, and 0148 T1, T2, T3, T4 (a), T6 and T8.
0147 T5, built in #1155 as well, never said *not merged*, and the owner still confirms its rule
(0147 open question 5), so it stays 🔨. 0145 T6's Dutch wording stays ⏳ **Owner** as written:
#1208 merged, and whether the owner read the Dutch first is not recorded here. 0145's task table was
cut in two by a blank line after a stray copy of its T1 row, so the index counted 2 of its 11 rows;
a change of its own removed the stray row, and fixed 0144 T6's note that the report form's
settings were not yet on `main` (they are, since #1148).

**Two more, in the same pull request.** `docs/managed-bring-up.md`, *Rotating
`TRIGGER_ENCRYPTION_KEY`*: the one-variable repair starts at the checkout's root and does `cd
apps/worker`, so its way back is `cd ../..`; it said `cd ..`, which lands in `apps/`, where
`./deploy/compose/set-task-env.sh` does not exist. And
`scripts/a-database-without-a-container.unit.test.ts` stands its cluster up in a directory made
for the run, on a port the OS hands out: with the fixed pair, two runs of `scripts/` at once found
each other's cluster, and both failed. The directory is made under `/tmp`, as the script's own
default is, and not under `os.tmpdir()`: as root the script runs initdb as `postgres`, and a
`TMPDIR` that is a root-only 0700 directory stopped initdb with *Permission denied*.

**2026-09-27, later: the index refuses a plan held twice.** `node scripts/workplan-index.mjs
--check` now fails when a plan repeats a `## ` heading outside fenced code, and names the plan and
the heading. With `main`'s copy of this plan it names the six headings that stood twice; with this
one it passes. 0147's Status has the guard.

**2026-09-27: T1, T2 and T3 (a) are merged.** Their task rows said *not merged*, and T5's 0131
row said *Nothing built*. But #1160 merged T1 (a) on 2026-09-24, and #1171 and #1172 merged T2 (a)
and T3 (a) on 2026-09-25. The three rows now say so. T5's 0131 row says so too, and that none of
them is on `ownpace-live` yet, which is not stood up (0132 T1b). No marker changes: T1 and T3 still
open with the decision's 📋, and T2 stays 🔨 because its (b) is not built. The dated notes below
keep *not merged*, which is what held when each was written.

**2026-09-26, later still: one copy.** The merge of 2026-09-25 (536f56ab) had left §1 to §6 and
the open questions twice. The first copy was `main`'s. The second was T3's branch, from the middle
of §1's list of unproven sources on, with `main`'s T2 task row dropped into the paragraph
*"Letting someone in is already one person's act."* The copies already differed at the merge:
`main`'s body was still the one T3's branch started from, and the second copy carried that
branch's edits (the Billing line, the invoice details card, the guard's wording, and open question
7 with its answer). After the merge only the first copy was edited (the 0150 row, and M8 with M1
to M8, 2026-09-26); the second was not touched. The plan now holds one copy, in the first copy's
section order. Each difference, and the text kept:

- **T2's task row.** The Status table had the row from before T2 (a) was built. The built row,
  which `main` carried before the merge, was the stray row in §1. The built row is back in the
  table and the stray row is gone, so the index counts T2 as 🔨 again.
- **§3 T3, the Billing line.** The first copy had the eighteen-word second sentence. Kept: the
  second copy's free-tier sentence, from open question 7's answer (2026-09-24, night).
- **§3 T3, the invoice details card.** Kept: the second copy's sentence that during the alpha the
  card shows the free tier's *not needed* on every tier (the same answer).
- **§3 T3, its guard.** The first copy said the guard finds none of the four metered labels. Kept:
  the second copy's *"once the **Proposed** hiding is decided"*, which is what the T3 build
  records.
- **T5's 0150 row** (2026-09-26), only in the first copy: kept.
- **§6, M works M1 to M8, and the M8 row** (2026-09-26), only in the first copy: kept. The second
  copy still said M1 to M7.
- **Open question 7 and its answer** (2026-09-24), only in the second copy: kept, after open
  question 6.

The paragraph under the 0150 note that described the duplicate is removed. No decision in this
plan changes.

**2026-09-26, later: 0150 D9.** The owner answered 0150 open question 4 with (a): before 0150 T3 a
Paper doc states `policy_refused`, and the Failures page, in its rows and its group panel, chooses
the remedy by the migration's source as well as by its category, so a Dropbox migration is not
sent to Google's setting. So T5's 0150 row says so, and M8's step 1 now also changes the web app's
failure remedy and the failures payload: `strings.ts` (R1's), `failure-key.ts`, `Failures.tsx`,
`FailureGroupPanel.tsx`, the shared failures contract, and both editions' failures routes, managed's
among `apps/api`'s migration routes (R2's). M8 is no longer connector work alone, and the out-of-turn
rule applies from its step 1, not its step 2. Neither the 0150 row nor M8 waits on 0150 open
question 4 any more. The paragraph below, and its *"Nothing else in this plan changes"*, describe
the change before D9.

**2026-09-26: 0150 joins T5's list and §6's groups.** Workplan 0150 covers Dropbox Paper docs and
the other entries Dropbox lists as files but will not download. The owner's decisions on it were
recorded on 2026-09-26. Its alpha minimum (0150 D6) is its T5 and T6 (a), T9's lines in the
Dropbox docs and guides and its feature-matrix row, and a 0144 known-limitations entry, which is
written once 0144 T2's page exists, after the first invitation; until then the Dropbox guides
carry the limit. Exporting Paper docs comes after. So T5's table gains a 0150 row, and its range
reads 0132 to 0150. §6 gives the work to M, as M8, because it is connector work (0150 D7), and M
now works M1 to M8. Nothing else in this plan changes.

**2026-09-24, night: open question 7 answered; the Billing line and the invoice details card say the
free tier's sentence.** The owner: *"Billing: show the free tier's 'not needed' text instead, also
in the seconde sentence"*, and, asked which wording, chose the free tier's text verbatim over an
alpha variant. So during the alpha the invoice details card shows `billing.party.notNeeded` on every
tier, *"Not needed while your tier is free: nothing is invoiced."* / *"Niet nodig zolang uw pakket
gratis is: er wordt niets gefactureerd."*, where a paid tier showed the amber ask; the form stays.
And the Billing line's second sentence is that same key: *"Nothing is charged during the alpha. Not
needed while your tier is free: nothing is invoiced."* The eighteen-word sentence,
`billing.alpha.measured`, and its `ALLOWED_OVER` entry are gone, so the line fits the copy budget. A
viewer or member, who is shown neither figures nor the form, still reads the first sentence alone.
On the same branch; the guard gains a case for the card on a paid tier (it fails with the card's old
condition) and its control half now holds the amber ask without the setting.

**2026-09-24, build: T3 (a) built on branch
`claude/ownpace-public-readiness-y7orc6-a-bill-nobody-will-send`, stacked on T1 (a)'s branch, not
merged.** With `OWNPACE_STAGE=alpha`, the Billing page's subtitle gives way to §3's line, in
English and Dutch, word for word: *"Nothing is charged during the alpha. What you see here is
measured so you can see how it works; it is not a bill."* The request form keeps its package
question, and the question's hint ends with the line's first sentence. Both read T1's `isAlpha()`,
so there is no second setting, and neither shows on the appliance. `main` now carries 0109 T8,
*Tiny is free*: on Tiny the tier block says *"Free: nothing is invoiced on this tier"* and the
invoice details card asks for nothing. The line stands above that unchanged, and the two agree.
The alpha's word is *charged*, as T1's note says it, and a tier's is *invoiced*; the glossary
gains a row for the difference. On a paid tier the block keeps its prices, as §3 says. A viewer or
member is shown no figures, so their Billing page carries the first sentence alone. The second
sentence is eighteen words in English and seventeen in Dutch, over the copy budget (0118). It
stays verbatim and is named in `ALLOWED_OVER`, as `alpha.note.terms` is. §3 gives the hint's
sentence in English only; its Dutch is the Billing line's first sentence, from the same key. The
guard, `apps/web/src/pages/a-bill-nobody-will-send.unit.test.tsx`, has 21 cases. 8 of them failed
on the unchanged code, and each of 7 mutations made at least 2 fail. With the setting on, it says
nothing about the four metered cards: hiding them is **Proposed**, and with them hidden the guard
still passes. Leaving run rows unpruned is **Proposed** too, and nothing here touches retention.
The build review adds three things. First, on a paid tier the invoice details card still shows the
amber *"Not provided yet. Invoices cannot be issued until this is filled in."* under the alpha
line. That asks the tester to fill the form in, which contradicts §3's *"the alpha asks nobody to
fill it in"*, and most testers will see it: Tiny carries one path, so moving two data types lands
on a paid tier. The code is left as §3 says, and open question 7 asks the owner. Second, the
second sentence is in `ALLOWED_OVER` on the authority of §3's Decided text, not of 0118's rule for
consent, safety and remedy sentences, since its first clause explains; open question 7 asks about
that too. Third, the request hint on screen is now `access.tierHint` and the new sentence in one
paragraph: 21 words in three sentences, where each key alone is within budget.

**2026-09-24, build review: T2 (a) fixes on the same branch
(`claude/ownpace-public-readiness-y7orc6-a-card-that-says-it-is-unproven`), not merged.** Two
reviewers read the build, and main was merged in (its T1 (a) notes and 0148 D11 are kept below,
newest first). The Connections page now shows the whole-domain option's why too, in a fold beside
the service-account key and outside its label, so both doors say the same thing about it; before,
only the wizard did. That why now names the option as the fold it joins does: *Domain-wide
delegation* / *Domeinbrede delegatie*, not *Whole-domain delegation* / *Delegatie voor het hele
domein*. The Dutch whys say *Houd uw oude account aan*. The web guard gains a case and asserts
more. It checks the card's accessible name as well as its text, at both doors, in the data-type
step and on the service-account key's box. Before, a tag hidden from a screen reader passed all 30
cases, and with `aria-hidden` on the tag 21 of 31 now fail. It pins the words *Experimental* and
*Experimenteel* and §3's English why as literals, because a Dutch door showing the English word
passed every case. It also finds the Connections fold beside the box. On the unchanged code, 1 of
its 31 cases fails (the Connections fold). The Dutch word set to the English one fails 1, and the
fold moved inside the label fails 1. `FrontDoorChooser`'s comment no longer claims a row of cards
stays one height with a fold under one of them: a tagged card's button ends a fold's height above
an untagged neighbour's. 0141's Status records that the Google account's file face is the
builder's addition to §1's proven list, put to the owner.

**2026-09-24, build: T2 (a), the table and the *Experimenteel* tag, built with 0141 T1 on branch
`claude/ownpace-public-readiness-y7orc6-a-card-that-says-it-is-unproven`, not merged.**
`SOURCE_PROOFS` in `packages/shared/src/front-door.ts`, beside `FRONT_DOOR_FAMILIES`, holds a
verdict for each source kind and, for the four account kinds, one for each face. A proven verdict
names its row in the new "Live proofs" section of `docs/feature-matrix.md` (0141 T1). The tag,
*Experimental* / *Experimenteel*, is text inside the card's `<button>` at both doors
(`FrontDoorChooser`, which now takes the side it draws, so a target card is never tagged: open
question 5). Its why folds beside the card, through `Hint`, whose line may now be left out for
this. The data-type step tags an experimental face the same way, and the service-account key, the
whole-domain option on the Google cards, carries the word in its label and the why in its fold.
Both editions, and nothing is hidden on either: the export archive card stays at both doors on
managed and carries the tag there (0148 D10), and so does *Via IMAP* (0148 D5). The first content
follows §1's list, read with 0141 §1's table: experimental are every Microsoft 365 face, *Via
IMAP* and *Via the Graph API* (no run behind the matrix's ✅ is recorded; 0148 D5), Dropbox, Box,
the Apple account, Google Tasks, whole-domain delegation, the export archive (a fixture Takeout
only) and Soverin as a source (not offered). Proven are IMAP (a server we run), the four Google
product cards and the Google account's calendar, contacts and files. The Google account's mail
face is experimental: no run through the account is recorded. The guards:
`apps/web/src/components/a-card-that-says-it-is-unproven.unit.test.tsx` failed 28 of its 30 cases
on `main` and passes 30 of 30. Ten of them look for the export archive and *Via IMAP* by name on
the screen, at both doors, on a managed build as on the appliance, in English and Dutch, and ask
that each is offered and tagged. `packages/orchestration/src/a-face-that-arrives-without-a-verdict.unit.test.ts`
failed 5 of 5 and passes 5 of 5. Each of ten mutations fails one of them: the fold moved inside
the card's button, the chooser tagging whatever the side, no tag in the data-type step, an account
card tagged when any one face is experimental, the whole-domain tag dropped on the Connections
page, the tag an icon with no word, Microsoft To Do without a verdict, the archive card left out
of both doors' lists on managed (4 of 30 fail, and only the new cases: the walks over the lists
stay green), the archive's tag dropped on managed only (9 of 30), and the archive's verdict set to
proven (10 of 30, and 0141 T1's guard). 0141 T1's guard is in 0141's Status. Not built: (b), the
why's link to 0144 T2's known-limitations page. 0136 T5, the managed API refusing a typed disk
path, and 0148 T3's *to be tested* tag on the Apple export are separate steps. Found while writing
the guard, not fixed: the wizard's `sourceKindOf` answers `o365` for `microsoft`, `apple` and
`archive`, so a stored connection of those kinds is never offered for reuse on the source step.

**2026-09-24, build review: T1 (a) fixes on the same branch
(`claude/ownpace-public-readiness-y7orc6-the-alpha-said-out-loud`), not merged.** Two reviewers
read the build, and this note replaces two statements in the build note below. First, the Dutch
middle sentence is §3's draft again, word for word: *"Er wordt niets in rekening gebracht, er
worden geen back-ups gemaakt en de alfa kan stoppen."* It is sixteen words, one over the copy
budget, and it stays long because 0118 records that safety sentences are not shortened; the
budget's `ALLOWED_OVER` names `alpha.note.terms` with that reason. Second, "every signed-in page"
now includes `/invitations`, which sits outside `Layout` (0099). An invited member never passes
`/request-access` and never receives the grant mail, so the note stands under that screen's
title. `/request-access` also keeps the note after the request is sent. The web guard covers
both, on, off and on the appliance (39 cases, 6 of which failed before the change). The grant
route's call to `accessGrantedEvent` is now held too.
`apps/api/src/routes/access-request-grant-alpha.unit.test.ts` drives the real route against
PGlite and reads the mail the transport is handed. With the route's old inline event it fails 2
of 5. `an-alpha-both-halves-know-about` also refuses an `access_granted` event written anywhere
else in the API. The glossary gains *alpha* / *alfa*. Whether invitations stay open during the
alpha is still open question 6; the note only makes sure an invited member is told.

**2026-09-24, build: T1 (a) built on branch
`claude/ownpace-public-readiness-y7orc6-the-alpha-said-out-loud`, not merged.** One setting,
`OWNPACE_STAGE`, empty by default, so the note is off unless a deployment sets it. `managed.yml`
passes it to the API, and to the web build as the build argument `VITE_OWNPACE_STAGE`, which
`apps/web/Dockerfile` declares; Vite exposes only `VITE_` names. `managed.env.example` and step 8g
of `docs/managed-bring-up.md` say how to switch it on. With `OWNPACE_STAGE=alpha`, the note stands
at the top of every signed-in page (`Layout.tsx`, above the pause banner) and under the title of
`/login` and `/request-access` (`AlphaNote.tsx`), in the pause banner's amber `role="note"` shape.
The access-granted mail ends with the same words as a paragraph of its own (`accessGrantedEvent`
in `apps/api/src/access-notify.ts`, `grantedAlpha` in `notifications.ts`). Both are in English and
Dutch. The appliance never shows the note, whatever its bundle was built with
(`apps/web/src/services/stage.ts`). The three guards §3 names are in place, and each failed on the
unchanged code: `an-alpha-said-out-loud.unit.test.tsx` 12 of 25, the mail's test beside
`notifications.ts` (`a-grant-mail-that-says-alpha.unit.test.ts`) 4 of 7, and
`scripts/an-alpha-both-halves-know-about.unit.test.ts` 8 of 14. Two things differ from §3's draft.
The Dutch middle sentence reads *"Niets wordt in rekening gebracht, …"*, because the draft's
sixteen words are one over the copy budget (0118). The mail carries the note's three sentences as
one paragraph rather than one sentence, so the pages and the mail say the same words, and a test
holds them together. T1 (b), the links to the alpha conditions and the tester guide, waits on 0139
T2 and T10 and on 0144 T1; `AlphaNote.tsx` and the mail's paragraph mark where they go. The site
build's half is 0144 T1's guard.

**2026-09-24, night: the export read from the tester's own files (0148 D11).** The owner answered
0148's open question 6: *"the wizard should be able to read a Takeout export from a folder in the
tester's Nextcloud or other target files-kind supporting target."* So the archive card gains a way
to complete on managed: the export in a folder of the migration's own Nextcloud or WebDAV files.
0148 T9 builds it in R2, stacked on 0136 T5 (§6), and T5's row for 0148 names it. The card keeps
T2's tag until 0141 records a run.

**2026-09-24, night: the archive card is labelled, not hidden (0148 D10).** The owner: *"Hide the
archive card on manage: I don't want them hidden. I want labelled as 'expirimental'."* So T2's table
gives the export archive card the *experimental* verdict, and it keeps its place at both doors on
managed. Open question 4 is answered a second time, the other way. 0136 T5, the managed API refusing
a typed disk path, moves into the minimum with it, and joins R2 in §6. T5's row for 0148 and §6's R2
say so.

**2026-09-24, evening: the plans are being built, in fourteen groups split between two sessions
(§6).** The owner answered how: *"One PR per task"*, the order *"3 (tester-facing) then 1
(safety/foundation) then 2 (live)"*, and *"Yes, but create logical groups you can stack, and
devide between you and the other session."* §6 lists each group as a stack of pull requests, and
which session builds it. What a tester meets (R1 to R5) comes first; the engines and the
operator's side (M1 to M5) are built beside it by the other session; `ownpace-live` itself (R7)
and the identity provider (M7) come last. T5's list is unchanged: it still says what must be true
before the first invitation, whoever builds it.

**2026-09-24: opened from the owner's answers.** A read-only readiness review on 2026-09-23
listed what stands between the managed edition and a small public test: eleven groups of
blockers and a set of questions. The owner answered them on 2026-09-24 and asked that the test be
called an **alpha**. This plan is the umbrella for it. It records the decisions that shape the
alpha as a whole (§2, D1–D7), holds the three small builds that follow from them (T1–T3), asks
what happens when the alpha ends (T4), and keeps the list of what must be true before the first
invitation goes out (T5). The work itself is split over nine plans opened the same day, 0132 to
0140. Nothing in this plan is built. A few fixes it depended on were drafted in the consistency
PR, #1137. It merged on 2026-09-24, and each fix is named where it occurs.

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137
merged.** Testers now use a second stack, `ownpace-live`, on the production names, while the OTA
stack stays CI's and the demo's (D3), so the nightly gate no longer reaches testers' data and open
question 2 is answered. T5's 0132 row is now 0132's new minimum, the fixes #1137 carried are
marked done where they occur, and §5 says which further work the owner had written up as 0141 to
0147.

**2026-09-24, cross-plan review: 0141 to 0147 are in T5 and §5.** T5 gains a row for each of
0141 to 0147, taken from that plan's own alpha minimum; 0142, 0143 and 0146 drafted their rows in
their §4. §5's summaries now say what those plans carry. Open question 3 is now one question with
0141's open question 1, which recommends the other answer. T1 and T2 take up what 0144 and 0145
ask of them: the note also links the tester guide, the site build receives the setting, and the
experimental tag stays text inside the card's button with its fold beside the card. 0130's row
records that the managed API is handed the helpdesk settings on this branch (2c564a5), not yet on
`main`. §1's gate failures of 21 to 23 September were re-checked in 0141 §1.

**2026-09-24, later still: W15 and W18 opened as 0148 and 0149, and the owner's three checks
recorded.** In one message the owner answered the three things there were to check, W15 in four
points, and W18. W15 is now 0148, *A guide written for the person using it*, and W18 is 0149,
*Removal fails closed, and reads stay reads* (§5). T5 gains a row for each, from that plan's own
alpha minimum. 0148 D3 answers open question 4: the export archive card is to be hidden on managed,
so T2's "Appliance only" tag is dropped. Under 0149 D1, *apply deletions* stays on offer during the
alpha. That answers 0144's open question 3 against its recommendation to leave the switch off, so
removal has to fail closed before the first invitation (0149 T1 to T3). T5's 0132 row now says that
the owner sets live's database passwords in its `.env` before the first bring-up (0132 D8) and that
every network live joins is its own (0132 D9). Its 0140 row now gives what the one Google client
holds, as the owner read it in the console (0140 D5). The owner's own steps follow both. 0149 D2
decides 0009's section headed T9, and 0009's Status block carries a dated note of it, so T5's 0147
row and §5's W19 entry say so.

**2026-09-24, cross-plan sync: 0148's and 0149's open questions answered.** The owner answered
0148's five and 0149's first two. T5's 0148 row now keeps *Via IMAP* on managed, tagged
experimental until the owner's run is recorded (0148 D5), and asks for every guide in Dutch and
English (0148 D8). Its 0149 row says that removal refuses a row without a version while a rewrite
of it goes ahead (0149 D3). §5's entries say the same, and that the owner confirmed 0149's reading
of the gate answer.

| Task | Status | Notes |
|---|---|---|
| T1 The word "Alpha" wherever a tester meets the service | ✅ **Corrected 2026-12-18 (0147 T3): both parts merged, (a) in #1160 and (b) in #1460** — *was:* 📋 **Decided 2026-09-24** (D1, D4); spelt *Alpha* in both languages since 2026-10-04 (#1439). (a) 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-the-alpha-said-out-loud`, merged (#1160, 2026-09-24).** (b) ✅ **Merged** as #1460 on 2026-10-04 (`db67747f`; *was:* 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-the-alpha-by-its-name`, not merged, 2026-10-04): the note, the grant mail and the invitation link the conditions and the guide. The backup clause changed in 0139 T4 (2026-09-29, §3). The note's words are the owner's welcome (2026-10-04, D4's amendment), in the same pull request (*was:* built on the same branch, not merged). The mails open with it and keep the facts | §3. A note on every signed-in page, on the sign-in and request pages, and one sentence in the grant mail, in Dutch and English. Managed only. Off unless the deployment sets it. (a) is the setting, the note and the mail's paragraph; (b) is their links to the conditions and the tester guide. |
| T2 An "experimental" label on sources nobody has run against a real account | ✅ **Done 2026-12-24.** **(a) Built on branch `claude/ownpace-public-readiness-y7orc6-a-card-that-says-it-is-unproven` (2026-09-24), merged (#1171, 2026-09-25)**: the table, the tag at both doors on both editions (the export archive card included, offered and tagged on managed: 0148 D10), in the data-type step and beside the whole-domain option, with 0141 T1. 📋 **Decided 2026-09-24** (D6); (b), the why's link to 0144 T2's page, ✅ **merged 2026-12-24** in #2506, for alpha.43 — *was:* 🔨, with (b) not built | §3. One table in shared, read by both doors and by the wizard's data-type step. Both editions. |
| T3 Billing says nothing is charged during the alpha | ✅ **Corrected 2026-12-18 (0147 T3): both parts merged, (a) in #1172 and (b) in #1465** — *was:* 📋 **Decided 2026-09-24** (D1); its last two items **decided 2026-10-04**. (a) 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-a-bill-nobody-will-send`, merged (#1172, 2026-09-25)**: the Billing line and the request hint, and the invoice details card's *not needed* during the alpha (open question 7, answered). (b) ✅ **Merged** as #1465 on 2026-10-04 (`c48001e4`; *was:* 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-measurements-not-money`, not merged, 2026-10-04): the four measurement cards stay on every deployment, with icons that are not money (owner: *"Keep, no money icons"*). Run rows stay unpruned during the Alpha (owner: *"Accept"*); nothing to build | §3. One sentence on the Billing page and one on the request form. The four measurement cards stayed, with neutral icons, until the owner replaced them on 2026-10-05 with the items moved per kind (Status). Run rows are not pruned during the Alpha. |
| T4 What the end of the alpha does to organisations, credentials and identities | 📋 **Decided 2026-09-28** (open question 1): (b), everything carries on under new conditions, perhaps on another host | §3 and open question 1. What exists today, and three options; the owner chose (b). |
| T5 Go/no-go before the first invitation | 🟡 **Launched 2026-12-22** on `v0.2.0-alpha.37`. The Status entry of that day reads each row; what it lists as the owner's is still open, but for 0137's question 4 (Status, 2026-12-23) — *was:* 📋 **Proposed** | §3. For each of 0132–0150, 0152–0154 (rows added 2026-09-28), 0093 T2c and 0130, the minimum that must be true, plus the owner's own steps. |

## 1. What there is today

Each fact below was checked at the current checkout on 2026-09-24. Where a fact comes from the
review and was not re-checked here, it says so.

**Nothing tells a tester it is a test.** No string in `apps/web/src/i18n/strings.ts` or
`packages/shared/src/notifications.ts` calls the service an alpha, a beta, a trial or a test.
"Alpha", "beta" and "trial" do not occur at all, and "test" occurs only for testing a
connection. The request page's introduction (`access.intro`) says *"Invite-only for now: tell us
what you want to move, and we will email you."* The grant mail's subject is *"Ownpace — your access is ready"*, and its body
does not mention a test. The website's front page says *"From … for the first month. Prices
published in full — no quote, no sales call."* (`heroFine` in `site/copy.mjs`).

**Billing shows prices, and nothing can charge.** `POST /api/billing/invoices/generate` answers
`409 billing_model_retired` to every owner or admin who calls it (`NO_TIER_BILLING_CODE` in
`apps/api/src/routes/billing/no-bill-we-do-not-sell.ts`), and no worker job issues an invoice.
`managed.env.example` says to leave
`MOLLIE_API_KEY` blank *"until billing is wired end-to-end"*. The Billing page
(`apps/web/src/pages/Billing.tsx`) is in the managed menu for owners and admins, and it still
reads like a bill:

- its subtitle is *"Manage your subscription, usage, and payments"*;
- four cards show Storage, Data Transfer, Compute Time and API calls. The first three are the
  quantities the metered model priced before ADR-0014 replaced it with tiers, and the fourth is a
  count from the same metering;
- the tier block shows the tier's set-up fee and monthly price.

The terms (`site/legal/terms.md` §8) say *"Billing is **monthly in arrears** … through our
payment provider Mollie."*

Billing nothing has one side effect. Managed retention prunes a tenant's run rows only as far back
as its newest issued invoice, and *"a tenant with none is skipped entirely, keeping all of its
runs"* (`apps/worker/src/jobs/managed-retention.ts`). Run logs (`run_event`) are pruned
regardless. So in a free alpha, no tenant's run rows are pruned.

**Unproven sources look like proven ones.** Both doors read one list of cards, `SOURCE_CARDS` in
`apps/web/src/components/front-door-cards.ts`. The wizard reads it through
`migratableSourceCards()`, and the connections page through `frontDoorCards()`.
`FrontDoorChooser` renders a name and a hint, and says nothing about proof. Whether a source has
met a real account is written down in two places, and the screen reads neither:
`docs/feature-matrix.md` (the ⏳ marker) and, for CI, `scripts/connector-coverage.unit.test.ts`
(driven, owed or uncoverable). By the matrix, the following are built but have not yet run
against a real account:

- the Microsoft 365 account's calendar, contacts, OneDrive and To Do faces (`graph-calendar`,
  `graph-contacts`, `graph-drive` and `graph-todo` in `source-face-builders.ts`: *"⏳ wired; a
  live connection Test, no migration measured"*);
- Dropbox and Box (⏳ in the Files table; the gap table at the end of the matrix does not list
  them);
- the Apple account (*"⏳ built, unproven"*);
- the Google account's Tasks face (*"unmeasured against a live account"*, 0126);
- whole-domain Google through delegation (*"⏳ built, awaiting first contact with a real
  Workspace"*, 0053).

Gmail, Google Calendar and Google Contacts are marked ✅, and the matrix says what that covers:
the owner's own Google account, *"not yet against a second one"*. The export archive card is a
different case. A managed pass cannot read a local path (0116 T4: *"a local path can never reach
a managed pass"*), yet the wizard asks for one (`sourceArchivePath` in `CreateMapping.tsx`). The
reader can also open an archive that sits inside the migration's own file target (`where` on the
archive source, 0116 T4), but no control in the wizard sets it; 0116 leaves that to the relay
page, which is not built. So a tester who picks this card on managed cannot get it to work.

**The machine.** The OTA stack (`app.ota.ownpace.eu`, `id.ota.ownpace.eu`) runs on the reference
machine, which is also this repository's self-hosted runner:

- `ci.yml` runs there on a push to `main`, and on GitHub-hosted runners for a pull request
  (`runs-on: ${{ github.event_name == 'push' && 'self-hosted' || 'ubuntu-24.04' }}`);
- the nightly gates `e2e.yml` and `e2e-managed.yml` run there on a schedule.

`e2e-managed.yml` brings the stack up with `bootstrap-managed.sh --from data --with-demo
--no-smoke`, and its header says *"the run recreates the halves it owns: the API, the web app,
the worker image and the seed."* `managed.yml` fixes the names of the compose project
(`ownpace-managed`) and the database container (`ownpace-db`). The review found that the gate
therefore rebuilds the same stack the OTA addresses serve. The same file gives 17 services a fixed
`container_name`, so a second compose project cannot start on the machine while this one's
containers exist (0132 T1). The runbook's own rule is that this
must end first: *"before the first non-demo tenant is onboarded, CI and production must not
share this machine"* (`docs/operator-runbook.md`, "This box also runs CI"). The same item is in
`docs/release.md`'s checklist.

The review also recorded that `e2e-managed.yml` failed its scheduled runs of 2026-09-21, 22 and
23, and that a run started by hand passed on 2026-09-23. 0141 §1 re-read that history from GitHub
on 2026-09-24: scheduled runs #193 to #195 failed, dispatched run #196 passed, and the last green
scheduled run is #191, of 2026-09-20. It gives the review's causes: the tasks' Node 21 for #193 and
#194 (0146 T6), and an API restart in the middle of the run for #195 (0132 §1).

The repository does not settle whether a person off the mesh can reach the OTA addresses.
`docs/google-oauth-verification.md` says *"Anyone not on the mesh gets a timeout"*, and 0091
says *"Routing and TLS are netbird's, not this repository's."* The review's DNS lookup found the
OTA names resolving to the mesh provider's hosted ingress. 0132 T3 establishes which is true, for
these names and for the production names testers will use (D3).

**Letting someone in is already one person's act.** `/request-access` is public and managed-only
(`AppRoutes.tsx`). It stores a request and creates nothing. The operator's access queue
(`AccessRequests.tsx`, 0093 T7) grants or declines each request. Granting creates the
organisation and sends the grant mail (0095), and the person becomes its owner at first sign-in.
`POST /api/tenants` answers 501, so apart from the demo seed the queue is the only way a new
organisation is made.

The queue is not the only way into an organisation. An owner or admin of one can invite anyone
by email address (`POST /api/tenants/:tenantId/members`, `requireRole('owner', 'admin')`); no
mail is sent. The invited person signs in with that address, verified, accepts the invitation,
and is in without passing the queue. 0137 covers what they may then do, and open question 6 asks
whether testers may invite at all.

A request that was granted is purged with its organisation at erasure (`access_request` is in
`PURGED_TABLES` in `offboarding.ts`). An open or declined request names no organisation and is
kept: the application role has no DELETE on `access_request`, and no job removes one.

The form accepts 60 requests an hour, counted per `req.ip`. Since #1137 (merged 2026-09-24),
`managed.yml` passes `TRUST_PROXY` and `ACCESS_REQUEST_MAX_PER_HOUR` to the API. Both are empty
in `managed.env.example`, and with `TRUST_PROXY` empty the API trusts no proxy, so behind an
ingress every caller shares one count until a deployment sets it (`apps/api/src/knock-limit.ts`).
This is 0093 T2c, which the owner deferred on 2026-09-01 until self-service arrives: while
granting is the operator's act, sixty an hour for the whole service is enough. The alpha keeps
granting as the operator's act. The form has no spam protection.
*(2026-10-04: the owner chose a hidden trap field, 0093 T2d; built on branch
`claude/ownpace-public-readiness-y7orc6-a-knock-no-person-made`, not merged.)*

**Ending an organisation has no button.** `POST /api/tenants/:tenantId/close` exists: owner only,
with a window of 0, 7, 30 or 90 days (`CLOSE_WINDOWS_DAYS` in
`packages/managed/src/offboarding.ts`). Nothing in the web app calls it.
`deploy/compose/operator.sh` has no close or erase command, and an operator belongs to no
organisation.

Erasure revokes stored credentials (`packages/orchestration/src/revoke-stored-credentials.ts`)
and purges an explicit list of tables. It does not remove the person's identity at the identity
provider: `offboarding.ts` makes no call to it, and ADR-0042 rules out an issuer-specific API.
Finishing a migration keeps its credentials on purpose (the finish route answers *"Set the
mapping's status back to 'active' to resume"*). Deleting a connection revokes its credential
(`revokeCredentialRow` in `connections.ts`). Deleting a migration removes the row and revokes
nothing, even when the row holds a credential (`apps/api/src/routes/migrations/index.ts`).

For a stop across the whole platform there is the operator hold (managed migration 0023). It
stops the sync tick from starting new passes (`readOpenPause` in `managed-sync-tick.ts`) and
shows every signed-in customer a sentence. A pass a customer started by hand was not checked
against it: the manual sync route did not read the hold. Since 0132 T6 (b) (2026-09-27) every
enqueue in the API asks it first and answers 409 with its sentence (`enqueueUnlessHeld`).

**Language.** The app has English and Dutch (`nl` is typed against the English keys), and it
picks Dutch for a Dutch browser. The in-app guides do not have Dutch: `Docs.tsx` serves
`docs/*-setup.md`, and those are English only.

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words and the answer as given, typos included. Where
an answer needed a reading, the reading is stated.

**D1 — what the alpha is.** *Is the test free or paid, for how many people, for how long, and in
which language?* — *"Free and invite only. 10 to 20 people max. Dutch."* On the posture of the
test: *"Free. A few weeks. No obligations both sides."* The name comes from the legal question
(D4): *"Alpha"*.

So the alpha is free and by invitation, for at most 20 people, in Dutch, for a few weeks, with no
obligations on either side. Nothing is invoiced: no route or job in the code can issue an invoice
today (§1).

**D2 — who lets people in.** Four answers bear on this:

- *What may a member and a viewer do, and should only owners and admins invite?* — *"I am the
  gate for letting people in the test."*
- *For Google: move the consent client to production, or keep it in Testing with pre-registered
  testers?* — *"Ill add people by hand"*
- *A tester stack separate from CI and the nightly gate, reachable from the internet?* — *"Yes,
  but its a controlled rest. I Let people in and support them. Max 10/20 people"* ("rest" is read
  as "test").
- *The Google client is in Testing, so tokens expire after about seven days* — *"I add people,
  controlled small test Group."*

So the owner grants every organisation from the access queue, adds each tester's Google address
as a test user by hand, and supports the testers directly. The first answer is about who enters
the alpha. One door is not the owner's today: a tester who owns an organisation can invite
others into it without the queue (§1). Whether that stays open during the alpha is open
question 6. *(2026-12-24: a second door opened with alpha.21. A recommendation's code lets its
person in at once, with an organisation of their own; 0177 says who may give one and how many people
it lets in. Somebody it let in counts as let in by the owner: "yes to all", 0006 §AH, 1.)* What a
member or a viewer may do inside a tester's organisation is still open, and
0137 covers it.

**D3 — where it runs.** *Where do testers run, and under which host names?* — *"This machine, ci
states. The OTA address. It's all controlled by me and invite only."* ("ci states" is read as
"CI stays".) On exposure: *Are ports 5432, 3001, 3090, 3443 and 3126 reachable from outside, were
the database passwords changed, and does the live identity provider hold other organisations?* —
*"No, these ports are not reachable outside of private network/NetBird. Usernamea changed. No
other organisations are hosted."*

So the alpha runs on the reference machine, and CI stays on it. The first answer placed it at the
OTA address. Later the same day the owner asked: *"check, can't i just (as a start) host a
'ownpace-live' as production, next to the current 'ownpace-managed' on OTA-domain? What would i
need to do to keep alle seperate from each other?"* The proposal back was to make that the
decision in 0132, with testers on `ownpace-live`. The owner's answer: *"Yes! [The machine] has a lot
free memory and disk, it will fit."*

Testers therefore use a second compose project, `ownpace-live`, beside the OTA stack
`ownpace-managed` on the same machine, at the production names of 0091: `app.ownpace.eu`,
`id.ownpace.eu` and, for the status page, `status.ownpace.eu` (`docs/status-page.md`). 0091 T4,
*"`app` stays dark until it means production"*, is thereby answered: it now means production.
`ownpace-managed` stays at `app.ota.ownpace.eu` and `id.ota.ownpace.eu`, as the nightly gate's
target and the demo, and CI never touches `ownpace-live`.

The separation is by name on one Docker daemon, not a security boundary: both stacks' Trigger.dev
planes can use the Docker socket, and so can the self-hosted runner (§4). That is accepted for a
hand-picked alpha. A separate virtual machine, or a rootless daemon for each stack, is the step if
the separation must become a boundary. So this still departs from the runbook's rule (§1), which
names a shared Docker daemon as the class of problem. 0132 records the decision and the work that
makes a second stack possible, starting with its T1, since today's fixed container names stop a
second project from starting (§1). It also covers what changes in the runbook and the release
checklist so that neither contradicts this decision.

**D4 — the legal surface comes first.** *A lawyer's pass before the first invitation, or a
labelled beta notice? And can you supply the address, the btw-id and the hosting details?* —
*"Yes before, Alpha, and i can supply."* On the legal blocker: *"I will update"*.

So the lawyer's pass happens before the first invitation, the test is labelled "Alpha", and the
owner supplies the facts the drafts leave as placeholders. 0139 carries this.

**D4, amended 2026-10-04: how the note greets a tester.** The owner asked for new words on the
note: *"Change the note in: Welkom in bij de Alpha! Probeer Ownpace rustig aan uit, en help met
het nog beter maken voor een ieder die naar Europese alternatieven wil overstappen."* Minutes
later the owner changed the second half: *"Small change "en help met het nog beter maken voor
een ieder die naar Europese alternatieven wil overstappen." Into "en help anderen makkelijker
over te stappen naar Europese alternatieven.""* The second message holds the final words.
*"Welkom in bij"* is read as *"Welkom bij"*, an evident slip. Every other word is the owner's, as
written; *"rustig aan"* stays.

Asked two questions, the owner answered:

- *Does the welcome replace the whole note, or only its first sentence?* — *"Welcome only"*. The
  note is the welcome and its two links (*Voorwaarden voor de Alpha* · *Handleiding voor de
  Alpha*), and nothing else.
- *What should the access-granted and invitation mails say in their Alpha paragraph?* —
  *"Welcome, then the facts (Recommended)"*. The paragraph opens with the welcome, both
  sentences. The facts follow, word for word as they were. Then the conditions' line and the
  guide's line.

So the note says:

- NL: *"Welkom bij de Alpha! Probeer Ownpace rustig aan uit, en help anderen makkelijker over te
  stappen naar Europese alternatieven."*
- EN: *"Welcome to the Alpha! Try Ownpace at your own pace, and help others move to European
  alternatives more easily."*

The owner wrote only the Dutch. The English is its translation, not the owner's words. It says
*"move"* for *"overstappen"*, and not *"switch"*: here *overstappen* is a general move to
European alternatives, not the cutover, which the glossary calls *switch* / *overstap*.

The facts are no longer in the note: nothing is charged, the Alpha can end, there are no
backups apart from one copy kept up to 7 days, and keep your old account until you have checked
what arrived. A tester still meets them in both mails, in the Alpha conditions (accepted on the
acceptance screen) and in the tester guide. The guide names the one copy before an update, but
not how long it is kept: the 7 days are in both mails and the conditions §6 (*2026-11-08: and
in the guide, with §6's 7 days; 0144 T1*). The Billing line
and the request hint still say that nothing is charged. The safety sentences are not shortened
(0118): both mails keep them, word for word, after the welcome. The note's old first sentence,
*"Alpha: a small invited group is trying this service out."*, is read as replaced by the
welcome, in the note and in the mails alike: it was the note's lead, not one of the facts the
second answer keeps. D1 stands as written. Managed only, during the Alpha only; never the
appliance.

**D4, amended 2026-10-05: the Alpha on the owner's approval, the lawyer before the first paid
tier.** *The lawyer before the first invitation, or the Alpha on your own approval of the texts
with the lawyer before the first paid tier?* — *"Lawyer is fine, we move forward. Finalize what is
left."* Read as the second. So the first invitation waits for the owner's own approval of the
final texts, dated in 0139's Status block, not for a lawyer's pass; the lawyer's pass comes
before the first paid tier. Nothing records a pass by a lawyer, so the words are not read as one.
The rest of D4 stands: the test is labelled "Alpha", and the owner supplies the facts. 0139 (D1's
amendment) carries it.

**D5 — no backups during the alpha.** *How much loss is acceptable, how fast must service come
back, and where are backups kept?* — *"None during the test"*. On the missing database backup:
*"No obligations during controlled test"*.

So nothing is backed up during the alpha, and testers are told so before they start. 0134 makes
that statement true everywhere the product now suggests otherwise.

**D6 — unproven sources are labelled.** *For sources nobody has run against a real account:
prove them first, hide them, or label them experimental?* — *"Label"*. This is T2.

**D7 — nobody else gets onto the machine.** *If the current stack is reused, its demo secrets
must be rotated* — *"Who would need/het credentials? I aupporrthe test. No one will be added to
NetBird network. Devs need to setup own private test/dev environments. GitHub PRs and git is the
bridge."* ("het" is read as "get", and "aupporrthe" as "support the".)

So no tester, contributor or developer gets a login on the machine, a place on the mesh or a
copy of its secrets. Developers run their own environments, and code reaches the machine only
through a merged pull request. §4 answers the question inside this answer. With `ownpace-live`
(D3), testers are not on the current stack at all: live starts from its own `.env`, and the OTA
stack keeps its secrets as a demo (§4).

**The other answers, and the plans that carry them.**

| Question, in plain words | The answer, as given | Carried by |
|---|---|---|
| Which EU mail relay and sending domain, and does a person read support@? | *"I'll register a ownpace ampt, a todo"*. Read as: the owner will register a mail-sending (SMTP) account for Ownpace, as a to-do. | 0133 |
| Mail must leave the box | *"I will practically forward / help"* | 0133 |
| Close public organisation registration at the identity provider | *"Advice"* | 0135 |
| The database is published with a password the repository contains | *"Ill change user and pass. But not reached from internet."* | 0132 |
| Requests to hosts a tester types (SSRF) | *"Explain risk and Advice"* | 0136 |
| Roles do not restrict writes | *"Explain risk and advice. Are permissions not implemented?"* | 0137 |
| Microsoft: an ADR for the deployment's multi-tenant app, and publisher verification now? | *"Explain"* | 0140 |

## 3. What each task does

### T1 — the word "Alpha" wherever a tester meets the service

**One setting, read in three places.** A deployment setting in `deploy/compose/.env` (for the
alpha, `ownpace-live`'s own), unset by default. Its name is for the build to settle;
`OWNPACE_STAGE=alpha` is the working name. `managed.yml` passes it to the web build as a build
argument, as it already does for `VITE_OIDC_ISSUER`. It also passes it to the API service, whose
environment is an explicit list. The third reader is the site build: 0144 T1 hands it to
`node site/build.mjs`, as `OWNPACE_APP_URL` is handed today, and the site renders the tester guide
only while it is set.

It is a build argument, not a value the web app reads from the API, because the request page and
the sign-in page have no session. A note that disappears when a read fails would go silent exactly
when something is wrong. The appliance never sets the setting.

**Where it shows.**

- At the top of every signed-in page, in `Layout.tsx` beside `PlatformPauseBanner`. It uses the
  same amber `role="note"` shape, which the pause banner adopted so that two kinds of platform
  news do not look like two different kinds of thing.
- On `/login` and `/request-access`, under the title.
- In one sentence of the access-granted mail (`access_granted` in `notifications.ts`), in both
  languages.

**What it says.** This is a draft. It must match 0139's alpha conditions once they exist.

- EN: *"Alpha: a small invited group is trying this service out. Nothing is charged, nothing is
  backed up, and the Alpha can end. Keep your old account until you have checked what arrived."*
- NL: *"Alpha: een kleine, uitgenodigde groep probeert deze dienst uit. Er wordt niets in rekening
  gebracht, er worden geen back-ups gemaakt en de Alpha kan stoppen. Houd uw oude account tot u
  hebt gecontroleerd wat er is aangekomen."*

**2026-09-28: the backup clause follows 0134's N.** 0134 open question 1 (b) keeps a copy of
live's databases before each deploy, for at most N days; the owner set N to 7 the same day. From the first copy, the close
response says that backups still holding the data expire within N more days, and *"nothing is
backed up"* / *"er worden geen back-ups gemaakt"* says less than that. So the note's and the
grant mail's backup clause change with N, before the first invitation (T5's row for 0134). A
draft of the middle sentence, whose final words follow 0139's alpha conditions and the lawyer's
pass: EN *"Nothing is charged, nothing is backed up (only a copy before each update, kept at most
N days), and the alpha can end."*; NL *"Er wordt niets in rekening gebracht, er worden geen
back-ups gemaakt (alleen een kopie vóór elke update, hoogstens N dagen bewaard) en de alfa kan
stoppen."* Not built: `alpha.note.terms` in `strings.ts` and `access_granted` in
`notifications.ts` still say the first form.
*(2026-09-29: reworded in 0139 T4 (ops-app-sentences (a)); 0139's Status block says where that
stands. The note and the grant mail's alpha paragraph now say EN *"Nothing is charged, and the
alpha can end. There are no backups, apart from one copy before each update, kept up to 7
days."*; NL *"Er wordt niets in rekening gebracht en de alfa kan stoppen. Er worden geen
back-ups gemaakt, op één kopie vlak voor elke update na, die hoogstens 7 dagen wordt
bewaard."*)*

Once 0139 publishes the alpha conditions, the note links to them in the reader's language. Beside
them it links 0144 T1's tester guide, and the access-granted mail's sentence carries the same
link. The app builds both addresses through 0139 T10's module; until that lands, the mail and the
owner's own invitation carry the guide's link (0144 T1). Writing the tester guide, a
known-limitations page and a close-account screen is not part of T1. They belong to 0144 (W14,
§5).
*(2026-10-03: 0139 T4 links the conditions in the access-granted mail, as the alpha paragraph's
last line, in the mail's language: EN *"Read the Alpha conditions here:"*, NL *"Lees hier de
voorwaarden voor de Alpha:"*, and the address. The request form links them under the form during
the alpha. The note itself, and the tester guide's link, are still to do; 0139's Status block
says where the rest stands.)*
*(2026-10-04: built. The note links the conditions and then the guide, after its words, in the
reader's language, through `LegalLinks`. The access-granted mail's paragraph ends with the
conditions' line and the guide's, EN *"Read the guide to the Alpha before you start:"*, NL
*"Lees de handleiding voor de Alpha voordat u begint:"*, and the invitation mail's with the same
two, in the organisation's language. The words are spelt *Alpha* since the owner's *"akkoord,
Alpha"* on #1439; the Status block says what proved it.)*
*(2026-10-04, later: the owner's welcome; see D4's amendment. The note now says exactly the
welcome, NL *"Welkom bij de Alpha! Probeer Ownpace rustig aan uit, en help anderen makkelijker
over te stappen naar Europese alternatieven."*, EN (its translation) *"Welcome to the Alpha!
Try Ownpace at your own pace, and help others move to European alternatives more easily."*, and
then its two links. Both mails' Alpha paragraph opens with the welcome and keeps the facts word for word, then the
conditions' line and the guide's line. The rule above, that the words must match the Alpha
conditions, now applies to the mails.)*

**Guards.** Each of these fails on today's code:

- `apps/web/src/components/an-alpha-said-out-loud.unit.test.tsx`: with the setting on, `Layout`,
  `Login` and `RequestAccess` render the note in English and Dutch. Without it, none of them do,
  and an appliance build never does.
- A test beside `notifications.ts` in shared: with the setting on, the access-granted mail carries
  the sentence in both languages, and without it the mail does not.
- `scripts/an-alpha-both-halves-know-about.unit.test.ts`: `managed.yml` passes the setting to
  both the web build and the API. Today it passes it to neither. The pattern to follow is
  `a-client-the-worker-never-got.unit.test.ts`.
- The site build's half is 0144 T1's guard, a case in `site/site.unit.test.ts`: with the setting
  the build writes the tester guide, and without it the build does not.

### T2 — an "experimental" label, from one table

**The table.** It lives in `packages/shared/src/front-door.ts`, beside `FRONT_DOOR_FAMILIES`, so
that both doors and the wizard read the same thing. It holds a verdict for each source kind, and
for the account kinds a verdict for each face (the faces `source-face-builders.ts` maps in
orchestration). There are two verdicts:

- **proven**: a complete pass has run against a real account of this kind, and the entry says
  where that run is recorded;
- **experimental**: built, but not yet run against a real account.

Its first content is §1's list. A face moves to proven when its live run is recorded. The live
runs themselves belong to 0141 (W11, §5). The matrix stays the long-form record and
the table is what the screen reads. A change to one goes into the same PR as the matching change
to the other.

**Where it shows.**

- On the card, in `FrontDoorChooser`, so the wizard and the connections page both show it. It is a
  small tag, *"Experimental"* / *"Experimenteel"*, and uses the Hint component's *why* to say:
  *"Built, not yet run against a real account of this kind. Keep your old account and check what
  arrives."* The card is a `<button>`, and 0145 T2 needs two things of it. The tag stays text
  inside the button, never an icon alone, so that a screen reader reads it as part of the card's
  name; 0145 T2's guard checks that name. The Hint's fold sits beside the card, not inside it,
  because a fold inside the button could not be opened on its own. Once 0144 T2's
  known-limitations page exists, the *why* links to it, as 0144 T2 asks.
- In the wizard's data-type step (the domain list in `CreateMapping.tsx`), beside any face of the
  chosen account that is experimental, for example the Microsoft 365 account's calendar.
- Beside the whole-domain option on the Google cards.

**Both editions.** Whether a connector has met a real account is a fact about the connector, not
about the edition. The label therefore also shows on the appliance, which offers the same cards.

**The export archive on managed** is not experimental: as the wizard offers it, it cannot work
there at all (§1). The proposal here was a different tag on managed only, *"Appliance only"* /
*"Alleen op de appliance"*, with the card disabled. The owner chose to hide it instead: *"cards
that cant work: hide on manged"* (0148 D3, where "manged" is read as "managed"). 0148 T3 builds
that, so T2 carries no such tag, and open question 4 is answered.

**2026-09-24, later: labelled after all (0148 D10).** The owner: *"Hide the archive card on manage:
I don't want them hidden. I want labelled as 'expirimental'."* So the archive card is not hidden.
T2's table gives it the *experimental* verdict, and the tag shows on it at both doors, on both
editions. Its why is the general one; that the card cannot complete on managed yet is said by the
refusal 0136 T5 adds, and 0148's open question 6 asks whether the wizard learns the one place a
managed pass can read an export. The owner answered yes the same night: a folder in the tester's
Nextcloud or WebDAV files (0148 D11), built by 0148 T9.

**Guards.** Each of these fails on today's code, because the table does not exist:

- `apps/web/src/components/a-card-that-says-it-is-unproven.unit.test.tsx`: every `SOURCE_CARDS`
  id has a verdict, and every *proven* verdict says where its run is recorded. An experimental
  card shows the tag in the wizard and on the connections page, and a proven card does not.
- In orchestration, beside `source-face-builders.ts`: every face that `everyFaceClaimedBy`
  returns for an account kind has a verdict. This stops a new face from arriving without one.

### T3 — Billing says nothing is charged during the alpha

**The Billing page, when the setting says alpha:**

- The subtitle is replaced, and the page opens with one line. EN: *"Nothing is charged during the
  Alpha. Not needed while your tier is free: nothing is invoiced."* NL: *"Tijdens de Alpha wordt
  niets in rekening gebracht. Niet nodig zolang uw pakket gratis is: er wordt niets
  gefactureerd."* The second sentence is the free tier's own (`billing.party.notNeeded`), by the
  owner's answer to open question 7 (2026-09-24); it replaced *"What you see here is measured so
  you can see how it works; it is not a bill."* A viewer or member, who is shown neither figures
  nor the invoice details form, reads the first sentence alone (the T3 build's reading).
  *(2026-12-28, workplan 0189 T6, finding F29: a tester read the second sentence over a tier's
  price, where it had lost the form it speaks of. It now reads "This page shows what you use. It
  is not a bill." / "Deze pagina laat zien wat u gebruikt. Het is geen rekening." The free tier's
  sentence stays on the invoice details card, whose form is folded shut during the Alpha, and a
  paid tier's price is one sentence about after the Alpha. This takes back the owner's choice of
  2026-09-24 for this one place, by the owner's answer of 2026-12-27 to change such sentences and
  list them; the pull request lists it first.)*
- The tier block stays, prices included, under that line. The measurement is one of the things
  worth trying: 0121 T4 records the owner's decision of 2026-09-09 that the customer gets to see
  it. The prices shown are ADR-0014's (`MANAGED_TIERS` in
  `packages/managed/src/tier-calculator.ts`), which `tier-calculator.unit.test.ts` holds to the
  ADR's table and to the site's calculator.
- **Decided 2026-10-04: the four measurement cards stay, with icons that are not money.** This
  plan proposed hiding them while the setting says alpha. They show the quantities of the model
  ADR-0014 replaced, and on a page that says nothing is charged they looked like a meter that is
  running. Asked *"What should happen to the four measurement cards on the Billing page?"*, the
  owner chose *"Keep, no money icons (Recommended)"*: *"Keeps your 2026-09-09 'insight' decision.
  The € and credit-card icons become neutral ones, so the cards read as measurements, not a
  meter. Same on every deployment; nothing is hidden."* The options not chosen were *"Hide during
  the Alpha"* (this plan's proposal) and *"Remove for good"*. The 2026-09-09 decision is 0121 T4:
  *"i want to offer customers the insight."*
  - The cards keep their labels, figures and layout, during the Alpha and outside it.
  - Their icons were a rising trend (Storage), a dollar sign (Data Transfer; the answer calls it
    the €), a credit card (Compute Time) and a document (API calls). They are now a hard drive,
    two arrows left and right, a stopwatch and a pulse line: `HardDrive`, `ArrowLeftRight`,
    `Timer` and `Activity` in lucide-react. Each says what is measured.
  - The tints stay. Each card has its own hue, and the green one read as money only beside the
    dollar sign.
  - The Payment Methods card keeps its credit card: it is about payment methods.
  - Built on branch `claude/ownpace-public-readiness-y7orc6-measurements-not-money`, not merged.
- Unchanged: the invoice list, which is empty, and the payment methods, where the page offers
  no way to add one. The *"Invoice details"* form (who invoices are addressed to, with an address
  and a VAT number) also stays as it is; the alpha asks nobody to fill it in, and T1's note says
  nothing is charged *(2026-10-04: since the owner's welcome, both Alpha mails, the Billing line
  and the request hint say it; the note welcomes and no longer does)*. So during the alpha the
  card shows the free tier's *"Not needed while your tier is free: nothing is invoiced."* on every
  tier, in place of the amber ask (open question 7, answered 2026-09-24).

**The request page.** The package question (*"Which package looks right?"*) stays, because it
tells the owner roughly how large a request is. Its hint gains the sentence *"Nothing is charged
during the Alpha."*

**Nothing to build on the server.** The invoice route already refuses every call.
`ownpace-live` keeps `MOLLIE_API_KEY` empty, which is a T5 check. *(2026-10-31: and
`deploy-live.sh` refuses live's `.env` with it set while the stage is `alpha`, from the deploy
after the one that moves live onto a tag carrying that refusal; Mollie's live key goes in with
the switch that ends the Alpha, `docs/ending-the-alpha.md` step 4. Status.)*

**Run rows (decided 2026-10-04: accepted).** Run rows are not pruned during the Alpha while
nothing is invoiced. Asked *"The plan also proposes leaving run records unpruned during the Alpha
(at most 20 organisations; the 60-day window means nothing would be pruned in a few weeks anyway).
Accept that?"*, the owner chose *"Accept (Recommended)"*: *"Record it as decided. The retention
rule for never-billed organisations stays parked (0143 T6) until the Alpha ends, and 0143 T9 keeps
measuring what the rows cost."* Nothing is built for it. The rows grow with every pass, for at
most 20 organisations. Since open question 1's answer (b) (2026-09-28), those organisations carry
on after the alpha, so the rows keep growing after it as well. A retention rule for tenants that
are never billed is 0143 T6, 🅿️ **Parked (trigger: the alpha runs past the 60-day run window, or
its organisations carry on after it)**, and with (b) the second half of that trigger fires when
the alpha ends. The run window is 60 days, so nothing a few weeks of alpha writes would be old
enough to prune even with the rule changed, and 0143 T9 measures what the rows cost meanwhile.
If the Alpha runs past the 60-day window, the trigger's first half fires before the Alpha ends,
and the question goes back to the owner.

**Guard.** `apps/web/src/pages/a-bill-nobody-will-send.unit.test.tsx`: with the setting on, the
Billing page shows the line in both languages. Without the setting, the page is as it is today;
that half is the control. The first half fails on today's code. Since 2026-10-04 it also holds the
cards' decision during the Alpha and outside it, and with the edition flag set to the appliance,
which the appliance itself never routes to (`AppRoutes.tsx`). Each card shows its figure and
carries the neutral icon named for it, and no icon in the Current usage section has a name on the
guard's money list. The Payment Methods card keeps its credit card.

### T4 — the end of the alpha

**What there is to end, for each tester:**

- an organisation and its members;
- migrations that keep running on their schedule;
- stored credentials, on connections and on migration rows;
- an identity at the identity provider;
- an access request;
- a Google test-user entry;
- run history.

Two things are not the service's to end: the copies at the tester's target, which belong to the
tester, and the source account, which no connector writes to.

**The options.**

- **(a) Everything ends.** The owner starts the operator hold, which stops scheduled passes, and
  its sentence says the alpha has ended. A pass a tester asks for by hand is refused too (§1). Each
  organisation is then closed with a 0-day or short window. The close route stops that
  organisation's passes in flight (`stopPassesInFlight`), and erasure revokes its stored
  credentials when the window ends. The owner deletes each tester's identity at
  `ownpace-live`'s identity provider and removes their Google test-user entry. Testers keep what
  arrived at their targets. *Recommended as the default.* D1's *"No obligations both sides"* is
  only true at the end if none of a tester's credentials is still stored.
- **(b) Everything carries on** into whatever follows, a longer test or the paid service, and new
  conditions are accepted first.
- **(c) Each tester chooses** between (a) and (b), and anyone who does not answer gets (a).

**Decided 2026-09-28: (b)** (open question 1). Everything carries on under new conditions,
perhaps on another host than the reference machine. The first list below is what (b) needs; the
second is what (a) needed, kept as it was written.

**The switch itself** is [docs/ending-the-alpha.md](../ending-the-alpha.md): every place
`OWNPACE_STAGE` enters a process, what each does during the alpha and after it, what must be true
before the switch (this list among it), and the checks that it reached the api, the tasks, the web
bundle and the site.

**What (b) needs that does not exist yet.**

- New conditions, and each tester's acceptance of them before their migrations carry on under
  them. 0139 T3 records acceptance with a version and a time, so the alpha conditions and what
  follows them are two versions, and each tester accepts the second. What happens to a tester
  who does not accept is for the new conditions to say. If they are closed, the owner closes
  them with `operator.sh close` (0139 T7 (a), merged as #1237).
- If the service moves to another host, a way to move it: live's application and identity
  databases, the roles and its `.env`, restored on the new host and checked. That is a restore
  procedure, which 0134 T5 builds, and T5's trigger, the end of the alpha, fires then. The
  managed edition's restore has never been drilled (the operator runbook's *Backup & restore*).
- The new host named as a sub-processor in the privacy texts before a tester's data goes there
  (0139 T5).
- A retention rule for run rows: 0143 T6, whose trigger fires when the alpha ends (§3 T3).
- The testers' Google test-user entries kept, not removed. Three plans still read the end as
  (a): 0140 T0, 0144 T1 and 0139 T7 (the Status block lists them).

**What (a) needs that does not exist yet.**

- A way for the owner to close an organisation. The close API is for an organisation's own owner,
  and neither the web app nor `operator.sh` offers a path. A close screen is 0144 T8; an audited
  operator command is the smaller build, and 0139 T7 proposes it. *(Both exist now: the
  operator's command and button since 0139 T7, and since alpha.42 an owner closes their own
  organisation from its Team page, 0144 T8, built 2026-12-23.)*
- A runbook step for the identity provider, because erasure does not reach it.
- An answer for credentials whose migration a tester deleted before the end. That row is gone, so
  erasure can no longer revoke its credential, and the delete did not revoke it either (§1). 0139
  T6 proposes that deleting a migration revokes its credential, as deleting a connection does,
  and owns the wording that promises revocation.

Under (a), each tester's granted access request goes with their organisation, because erasure
purges it (§1). A declined request is kept under every option, and nothing removes it. 0139 T6
proposes how long it is kept and what the privacy policy says about it.

### T5 — go/no-go before the first invitation

The first invitation goes out when every row below is either done or has the owner's written,
dated acceptance beside it. The table is the minimum, not the whole plan: each sibling plan
contains more than its row.

| Plan | The minimum before the first invitation | Today |
|---|---|---|
| 0131 The alpha (this plan) | T1 and T3 on `ownpace-live` with the setting on. T2 built. T4 decided, and 0139's conditions say what the end does. Open question 6 answered, and the answer in place. | T1 (a), T2 (a) and T3 (a) merged (#1160, #1171, #1172), and since then T1's *Alpha* by its name with the owner's welcome (#1460) and T3's Billing page (#1465), both merged 2026-10-04. `v0.2.0-alpha.2`, tagged 2026-10-27, carries them, and so do `v0.2.0-alpha.3`, tagged 2026-10-30, and `v0.2.0-alpha.4`, tagged 2026-11-04. `ownpace-live` runs `v0.2.0-alpha.23`, which carries them as well, since the owner's deploy of 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28). On alpha.2 a fresh sign-in there got the acceptance screen at 1.0 (2026-10-29), which live asks only while its stage is `alpha`, so the setting was on in its API and its web build; the same evening the owner read `OWNPACE_STAGE` as `alpha`, and `MOLLIE_API_KEY` empty, in live's `.env` and in its API container. Since #1752 (merged 2026-10-31, in alpha.4) `deploy-live.sh` refuses live's `.env` with that key set while the stage is `alpha`; alpha.4's own deploy ran alpha.3's script, so the refusal holds from live's next deploy. The note and the Billing page on live are the owner's to look at, not recorded. T4 decided 2026-09-28: (b), and §3 T4 lists what (b) needs; `docs/ending-the-alpha.md` names every switch (#1480, merged 2026-10-04), and since #1667 (merged 2026-10-22) the step that empties the task runner's history, as privacy §9 promises for the end. *(2026-11-23: since alpha.18 that history is pg-boss's, in its own schema, and the step empties it (`docs/ending-the-alpha.md`, step 3; 0167 T9).)* Open question 6 answered 2026-09-28: (a), with 0137 T7, merged in #1294 on 2026-09-28: during the alpha a person is an owner or an admin, nothing below; on live `operator.sh check role-below-admin` exits 0 (2026-10-29). |
| 0132 ownpace-live beside the nightly gate, on one box | 0132's T1, T1b to T1e, and T3 (D3). **T1:** container names, networks and scripts take the stack from `COMPOSE_PROJECT_NAME`, and a guard fails on a fixed stack name and on any hard-coded `ownpace-managed_` name. Every network live's containers join, the one its task runs join included, is live's own and named after it (0132 D9: *"all need to land in their own seperate docker network, with names corresponding with 'ownpace-live'."*). **T1b:** `ownpace-live` has its own checkout and `.env`, fresh secrets from its first bring-up, its own ports and no demo. The owner sets its database passwords in live's `.env` before that bring-up (0132 D8: *"ill set them in .env for the ownpace-live before bringup."*), and its application role is created with its own password before anything migrates, because otherwise the baseline creates it with the repository's literal. **T1c:** its own Trigger.dev plane, never the OTA one. **T1d:** its own identity provider at `id.ownpace.eu`, and a web build that names it as the issuer. **T1e:** the production names routed to live's ports. **T3:** checked from a machine off the mesh, port 443 on the production names answers over TLS, the OTA names answer as 0132's open question 7 decides, and nothing else answers; every port that need not be reachable is bound to loopback in both stacks (T1f). The result is written in 0132. Deploying live by hand from a tag (T1g) goes with 0146. The tag live first runs names a commit on which both nightly gates are green on their last N scheduled runs (0132 T6, step 1). 0141 T14 states that rule: scheduled runs only, since a dispatched run's moment was chosen, and a failed or cancelled scheduled run resets the count. The review suggested five, and the owner names N. The runbook and the release checklist say what D3 decided (0132 T1g). | T1 merged in #1233 (2026-09-27): every container, volume and network is named after its compose project. T1b to T1e: `stand-up-live.sh`, live's first bring-up from a release tag, merged in #1309 (2026-09-28); the owner ran it on live on 2026-10-07, and its first refusal, a missing `zitadel` role read as a wrong password, was fixed in #1545 the same day (0132's Status). Live runs `v0.2.0-alpha.23` since 2026-11-29 21:03:58 UTC, deployed by the owner from the tag in one run of alpha.22's script, the checkout's, reversible, since no migration in either chain and no pin moved, the copy before alpha.22 deleted first, on the owner's word (0132's Status, 2026-11-29, evening); before it `v0.2.0-alpha.22` from 2026-11-29 11:42:18 UTC, by alpha.20's script, one-way because managed migrations 0064 to 0068 were added and the identity-provider pin moved (`v4.20.5 -> v4.20.6`), while the ledger chain gained no file and pg-boss stayed at 12.39.0, the copy before alpha.20 deleted first, on the owner's word (0132's Status, 2026-11-29), `v0.2.0-alpha.20` from 2026-11-26 09:16:22 UTC, one-way because pg-boss moved (`12.38.2 -> 12.39.0`), its schema from version 46 to 47, and the identity-provider pin moved (`v4.20.4 -> v4.20.5`), while neither migration chain gained a file, the copy before alpha.18 deleted first, on the owner's word, and what was left of Trigger.dev removed after it (0132's Status, 2026-11-26), `v0.2.0-alpha.18` from 2026-11-24 14:37:44 UTC, by alpha.17's script, one-way because ledger migration 0075 was added, its bring-up removing the containers of Trigger.dev's plane, and the owner its volumes and networks on 2026-11-25, the copy before alpha.17 deleted first, on the owner's word (0167, decision 3 and T9; 0132's Status, 2026-11-24, afternoon, and 2026-11-26), `v0.2.0-alpha.17` from 2026-11-23 19:11:57 UTC, in one run of alpha.16's script, the checkout's, one-way because ledger migrations 0071 to 0074 and managed migration 0063 were added, while none of the Trigger.dev, identity-provider and ClickHouse pins moved, the copy before alpha.14 deleted by hand first, on the owner's word (0132's Status, 2026-11-23, evening), `v0.2.0-alpha.16` from 2026-11-23 06:52:30 UTC, by alpha.14's script, the checkout's, reversible, since no migration file and none of the Trigger.dev, identity-provider and ClickHouse pins moved, its bring-up running the jobs on pg-boss and stopping Trigger.dev's plane, the copy before alpha.14 kept (0132's Status, 2026-11-23, morning), `v0.2.0-alpha.14` from 2026-11-22 09:20:23 UTC, in one run of alpha.12's script, the checkout's, one-way because ledger migration 0070 and managed migration 0062 were added and the Trigger.dev pin moved (`v4.8.5 -> v4.8.8`), while none of the identity-provider and ClickHouse pins did, the copy before alpha.12 deleted by hand first (0132's Status, 2026-11-22), `v0.2.0-alpha.12` from 2026-11-20 17:22:57 UTC, in one run of alpha.11's script, one-way because ledger migrations 0068 and 0069 and managed migration 0061 were added and the identity-provider pin moved (`v4.20.3 -> v4.20.4`), while none of the Trigger.dev and ClickHouse pins did, its `API_URL` set to live's outside address first (0132's Status, 2026-11-20), `v0.2.0-alpha.11` from 2026-11-18 09:51:50 UTC, in one run of alpha.10's script, one-way because managed migration 0060 moved, while none of the Trigger.dev, identity-provider and ClickHouse pins did (0132's Status, 2026-11-18), `v0.2.0-alpha.10` from 2026-11-16 07:02:20 UTC, in one run of alpha.9's script, reversible, since no migration file and none of those three pins moved (0132's Status, 2026-11-16), `v0.2.0-alpha.9` from 2026-11-15 16:29:16 UTC, in one run of alpha.8's script, one-way because the ClickHouse pin moved (`26.8.36.3 -> 26.8.37.168`), while no migration file did, ClickHouse's volume copied by hand first (0132's Status, 2026-11-15), `v0.2.0-alpha.8` from 2026-11-14 15:05:12 UTC, in one run of alpha.7's script, one-way because the Trigger.dev and identity-provider pins moved (`v4.8.3 -> v4.8.5`, `v4.20.1 -> v4.20.3`), while no migration file did (0132's Status, 2026-11-14), `v0.2.0-alpha.7` from 2026-11-10 14:21:09 UTC, in one run of alpha.6's script, reversible, since no migration file and none of the Trigger.dev, identity-provider and ClickHouse pins moved (0132's Status, 2026-11-12), `v0.2.0-alpha.6` from 2026-11-08 00:32:28 UTC, in one run of alpha.4's script, one-way because the identity provider's pin moved (`ghcr.io/zitadel/zitadel:v4.20.0 -> v4.20.1`) (0132's Status, 2026-11-08), `v0.2.0-alpha.4` from 2026-11-04 22:55:26 UTC, in one run of alpha.3's script, ClickHouse's volume copied by hand first (0132's Status, 2026-11-05), `v0.2.0-alpha.3` from 2026-10-30, deployed in two runs, alpha.2's script and then the tag's (0146 T13), and `v0.2.0-alpha.2` from 2026-10-28, after a rollback rehearsal to alpha.1 that worked; `v0.2.0-alpha.5`, `v0.2.0-alpha.13`, `v0.2.0-alpha.15`, `v0.2.0-alpha.19` and `v0.2.0-alpha.21` were never deployed to live. The Release workflow (#1682, 2026-10-23) cut alpha.2 on 2026-10-27, alpha.3 on 2026-10-30, alpha.4 on 2026-11-04, alpha.5 and alpha.6 on 2026-11-07, alpha.7 on 2026-11-09, alpha.8 on 2026-11-14 (on `20a1c0e1`, Release run 43583062424), alpha.9 on 2026-11-15 (on `2524db42`, Release run 43690849909), alpha.10 the same day (on `fe0b1be2`, Release run 43763395814), alpha.11 on 2026-11-18 (on `95ccf152`, Release run 44254015396) and alpha.12 on 2026-11-20 (on `b4d11ee7`, Release run 44726032197), and tags only a commit on which both nightly gates' counted scheduled runs are green (0141 T14, N two nights), unless the owner waives them in writing for a version `WAIVER_VERSIONS` lists: alpha.3's were waived (#1741, merged 2026-10-30), and so were alpha.4's (added with the fold, #1807, merged 2026-11-04), alpha.5's (#1830, merged 2026-11-06), alpha.6's (added with the fold, #1834, merged 2026-11-07), alpha.7's (#1860, merged 2026-11-09), alpha.8's (#1885, merged 2026-11-13, *"Yes, waive alpha.8's waiting nights."*), alpha.9's (#1905, merged 2026-11-14, *"I waive all waitings, so we can work efficiently."*), alpha.10's (#1917, merged 2026-11-15, *"I waive the waitings"*), alpha.11's (#1926, merged 2026-11-17, *"A, waive alpha.11's nights"*) and alpha.12's (#1958, merged 2026-11-19, *"I waive waiting time / nights if needed."*), and each tag's message quotes the owner. The owner removed both earlier copies before an update by hand on 2026-10-30/31, and the copy alpha.4's deploy took (2026-11-04 22:51 UTC) and ClickHouse's copy volume, kept with `COPY_DELETE_WHEN_PROVEN=false`, by hand on 2026-11-08 between 00:12 and 00:17 UTC, setting it back to `true`. The copy alpha.6's deploy took (2026-11-08 00:29:17 UTC: the app's database, the sign-in service's database and the roles, 5 entries), which alpha.7's reversible deploy kept, was deleted by the daily duty on 2026-11-14 at 13:17, past its day 6, unproven. The copy alpha.8's deploy took (2026-11-14 15:01:07 UTC: the app's database, the sign-in service's database and the roles, and the task runner's database, since its pin moved, 6 entries), which alpha.9's and alpha.10's deploys kept, its update not proven, was deleted by the owner by hand on 2026-11-18 before alpha.11's deploy, under their waiver, *"I waive the proving, I want to deploy now"*: it held alpha.7's databases, so it was no way back from alpha.10, and while it was there the take would have kept it and taken no copy of alpha.10's. ClickHouse's volume was copied by hand before alpha.9's deploy (2026-11-15 16:19:35 UTC), and the owner removed that copy the same day, after the deploy. The copy alpha.11's deploy took (2026-11-18 09:49:21 UTC: the app's database, the sign-in service's database and the roles, 5 entries), its update not proven, was deleted by the owner by hand on 2026-11-20 before alpha.12's deploy, on their word, *"A: fix with the deploy"*: it held alpha.10's databases, so it was no way back from alpha.11, and while it was there the take would have kept it and taken no copy of alpha.11's. The copy alpha.12's deploy took (2026-11-20 17:20:23 UTC: the app's database, the sign-in service's database and the roles, 5 entries, with no task runner's database), its update not proven, was deleted by the owner by hand on 2026-11-22 before alpha.14's deploy, on their word: it held alpha.11's databases, so it was no way back from alpha.12, and while it was there the take would have kept it, added the task runner's database to it and taken no copy of alpha.12's. The copy alpha.14's deploy took (2026-11-22 09:16:21 UTC: the app's database, the sign-in service's database and the roles, and the task runner's database, since the Trigger.dev pin moved, 6 entries), which alpha.16's reversible deploy kept, not proven, since no pass can run while the only organisation on live is closed, was deleted by the owner by hand on 2026-11-23 before alpha.17's take, on their word: it held alpha.12's databases, and while it was there the take would have kept it and taken no copy of alpha.16's. The copy alpha.17's deploy took (2026-11-23 19:09:31 UTC, of alpha.16's databases: the app's database, the sign-in service's database and the roles, 5 entries, and, with the jobs on pg-boss, no task runner's database) was deleted on 2026-11-24 before alpha.18's take, on the owner's word that day; the copy alpha.18's deploy took (2026-11-24 14:35:25 UTC, of alpha.17's databases, 5 entries) on 2026-11-26 before alpha.20's take, on the owner's word; the copy alpha.20's deploy took (2026-11-26 09:13:36 UTC, of alpha.18's databases, 5 entries) on 2026-11-29 before alpha.22's take, on the owner's word; and the copy alpha.22's deploy took (2026-11-29 11:39:29 UTC, of alpha.20's databases, the identity provider's included, 5 entries) the same day before alpha.23's take, on the owner's word. While each was there, the take would have kept it and taken no copy of the release live ran (0132's Status, 2026-11-22 to 2026-11-29, evening). Live keeps the copy alpha.23's deploy took (2026-11-29 21:01:41 UTC, 5 entries), of alpha.22's databases, the identity provider's included. The daily duties keep it for at most 7 days: its last day starts on 2026-12-04 at 20:01 UTC, it can go from 2026-12-05 at 20:01 UTC, and the daily duties delete it at their run on 2026-12-06 (0132's Status, 2026-11-29, evening). T1e, the owner's: `www.ownpace.eu` is routed to live's front since 2026-10-28, and the probe's runs of 2026-10-29 and 2026-11-08 find all four production names answering over TLS (T3 below). T1f, every port on loopback, merged in #1236 (2026-09-27); a database of another project on the machine, found published on every address on 2026-10-28, the owner bound to loopback. T2 is done for the five database keys (#1504, #1521, #1527, all merged 2026-10-05), and the owner changed the OTA stack's passwords the same day (T0 step 2). T3: (a) #1236; (b) and (c), the exposure check and the outside probe, #1271 (2026-09-28), with #1534 and #1538 (2026-10-06, 2026-10-07) and #1730 (2026-10-29): a port the front answers by itself, listed in `EXPOSURE_PROBE_FRONT_PORTS`, is a note on a production name's address unless it answers PostgreSQL's handshake. TCP 5432 answering on the front's addresses, the one finding of the probe's runs of 2026-10-28 and early 2026-10-29, reached nothing on the machine in the owner's captures across three probe runs; the owner listed it, and the probe's later runs of 2026-10-29 pass: 443 over TLS on the four names, no NetBird sign-in in front of them, 5432 a note. So does run 42448301600 of 2026-11-08, the next, dispatched by the owner on `main` at `200185fd`: besides those, live's form that founds an organisation answered 404 (0135 T1), the app's page carried its policy, HSTS and the three beside them as the template at alpha.6's commit states them, the first read of them through the front (0158 T4), and `site_name=required` held `www.ownpace.eu` to live's front (0139 T10; 0132's Status, 2026-11-08, later still). `EXPOSURE_PROBE_LIVE_PORTS` is set since 2026-10-28; `EXPOSURE_PROBE_HOST`, optional, is not, so the machine's own address is not tried. Open question 7, the OTA names: answered on 2026-11-08 for the mesh only once testers are on the production names, then left public for now the same day, the owner's *"11: c, leave public for now."*; the probe records them in report mode, and its `mesh-only` input, built for the owner's step, waits until after the first invitation (#1845, #1843). (d)'s code half #1362 (2026-09-29); its check, one log line of each on live, is the owner's and not yet recorded as done. Open question 1: since #1842 (merged 2026-11-08) a push to `main` or a tag runs CI and the repository scan on GitHub's hosted arm64 runner, so no merge runs beside live's Docker socket during the alpha; the nightly gates still run `main` on the machine, and the repository variable `CI_PUSH_ON_SELF_HOSTED` set to `true` sends the push jobs back. |
| 0133 Mail that reaches a tester | On `ownpace-live`, one address outside the owner's own domains walks through the request, the grant mail, the identity provider's verification mail and the first sign-in, and every mail arrives in that inbox. SPF, DKIM and DMARC pass for the sending domain. Live's API and its identity provider both send through the relay, the provider with a login: `setup-zitadel.sh` hands it `SMTP_USER` and `SMTP_PASSWORD` since #1137 (merged 2026-09-24). The notice that a request has arrived reaches the owner. | The relay is chosen and proved by hand (0133 T0, 2026-09-28): Proton Mail's SMTP submission, SPF, DKIM and DMARC passing, to a Proton mailbox and to a Microsoft 365 inbox; its values go in live's `.env`, from `support@ownpace.eu`. `managed.env.example` still defaults `SMTP_HOST` to `mailpit`. The bring-up gates Mailpit and notes a sender still at `.invalid` (T3 (b), (c), #1260, merged 2026-09-28); the identity provider reaches a relay over TLS and is updated from `.env` (T2 items 2 to 4, #1249), and the API's and the tasks' mail never logs in without TLS (T2 item 5, #1245), both merged 2026-09-27; `setup-zitadel.sh` splits a display-name `NOTIFY_FROM`, which Proton refused whole, since #1548 (merged 2026-10-07). The identity provider's sign-up, address-verification and password-reset mails say Ownpace's own words in Dutch and English (0135 T6, #1604), and so do its password-change and passkey-link mails (#1611), both merged 2026-10-17 and in every tag since `v0.2.0-alpha.2`; `ownpace-live` runs `v0.2.0-alpha.23` since 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28), and on alpha.2 a password-reset mail from live's identity provider arrived on 2026-10-28 (the owner). T4's walk with an outside inbox (request, the notice to the owner, grant mail, verification mail, first sign-in and Join, headers at two providers) is the owner's and not yet recorded as done (📋 Proposed). Proton publishes no sending limit for a paid plan with a custom domain, the kind `support@ownpace.eu` sends from, so the API's 50 report mails a day stays a guess, and on a busy day the login's one limit could hold up a tester's sign-in code; asking Proton's support for the number is the owner's (0133's Status, 2026-11-08). |
| 0134 No backups during the alpha, said truthfully | The alpha conditions, T1's note and the grant mail all say what live keeps: no backups, only a copy made before each update, kept at most N days (0134 open question 1, answered 2026-09-28: (b)). T1's note and the grant mail no longer say *"nothing is backed up"* without that qualification (§3 T1). *(2026-10-04: since the owner's *"Welcome only"* (D4's amendment), the conditions §6 and both Alpha mails say it, and the note does not: it is the welcome and its links. The tester guide names the one copy before an update, but not how long it is kept.)* *(2026-11-08: the guide says its 7 days too, in the conditions' §6 words (0144 T1).)* Live's `BACKUP_RETENTION_DAYS` is N from the first copy, and `0` only while no copy exists (0134 T0). The owner deletes a copy older than N days, whether or not a deploy followed it, and checks that none is left (0134 T0 step 4). Nothing the product shows promises a backup that does not exist. The owner has written down what a lost database costs a tester. | The application database has no backup (review); on `ownpace-live` it holds the testers' data. N is 7 (0134 open question 1 (b), *"7 days is ok"*); `stand-up-live.sh` refuses live's `.env` without a whole number of days above 0 (0132 T1b, #1309, merged 2026-09-28), and on 2026-10-29, on alpha.2, the owner read 7 back on live, in its `.env` and in its API container (0134 T0 step 3: PASS). T0 step 3 said `exec api printenv`, which the distroless API (#1709, merged 2026-10-28), live's since alpha.3, cannot answer; since 2026-11-05 it reads the value with `docker container inspect`, as the bring-up guide does since #1710 (merged 2026-10-28). The Alpha conditions §6 and both Alpha mails say there are no backups, only the copy before each update, kept at most 7 days (0139 T4, #1375, merged 2026-09-29), final since #1532 (merged 2026-10-07); §6 keeps it in the texts the owner approved on 2026-10-19 (#1639, merged 2026-10-19), version 1.0 again since #1655 (merged 2026-10-21), and live's site publishes them, read back from outside on 2026-10-29; since the owner's welcome the note says nothing about backups. No reading of the grant mail on live is recorded: 0133 T4's mail walk on live, which includes it, is not yet done. Since #1361 (merged 2026-09-29) `deploy-live.sh` takes that copy right before its checkout (`copy-before-update.sh`), refused while the daily duties' timer is not active, and the daily duties delete any copy after 6 days less an hour (0132 T6 step 4, T7). Since #1724 (merged 2026-10-28) live's box checks delete it once the update is proven and mail the owner *Update proven* (`COPY_DELETE_WHEN_PROVEN=false` gives that back to the owner); live has this since alpha.3 (2026-10-30). Neither of live's copies could be proven, since no migration has run on live, and the owner removed both by hand: the copy before alpha.2 (taken 2026-10-27) on 2026-10-30, before alpha.3's deploy, so that the deploy would take a fresh one of alpha.2, and that one (taken 2026-10-30 23:30 UTC) early on 2026-10-31 (UTC); live kept no copy until alpha.4's deploy took one, on 2026-11-04 at 22:51 UTC, with ClickHouse's volume copied by hand beside it; the owner set `COPY_DELETE_WHEN_PROVEN=false` and kept both until they removed them by hand on 2026-11-08, between 00:12 and 00:17 UTC, setting it back to `true`. alpha.6's deploy then took a new copy at 00:29:17 UTC, of the app's database, the sign-in service's database and the roles; alpha.7's deploy of 2026-11-10, reversible, took none and kept it, and the daily duty deleted it on 2026-11-14, past its day 6, with no migration run on live to prove alpha.6 or alpha.7. alpha.8's deploy of 2026-11-14, one-way, took the copy before it at 15:01:07 UTC, of the app's database, the sign-in service's database and the roles, and the task runner's database; alpha.9's deploy of 2026-11-15, one-way, took none and kept it, with ClickHouse's volume copied by hand beside it, which the owner removed the same day, after the deploy; alpha.10's deploy of 2026-11-16, reversible, took none and kept it as well. Nothing proved alpha.8, alpha.9 or alpha.10, and on 2026-11-18 the owner deleted that copy by hand before alpha.11's deploy, under their waiver, *"I waive the proving, I want to deploy now"*, so that its take would copy alpha.10's databases: it did, at 09:49:21 UTC, of the app's database, the sign-in service's database and the roles (5 entries), the way back from alpha.11, which managed migration 0060 makes one-way. Nothing proved alpha.11, and on 2026-11-20 the owner deleted that copy by hand before alpha.12's deploy, on their word, *"A: fix with the deploy"*, so that its take would copy alpha.11's databases: it did, at 17:20:23 UTC, of the app's database, the sign-in service's database and the roles (5 entries), the way back from alpha.12, which ledger migrations 0068 and 0069, managed migration 0061 and the identity provider's pin make one-way. Nothing proved alpha.12, and on 2026-11-22 the owner deleted that copy by hand before alpha.14's deploy, on their word, so that its take would copy alpha.12's databases: it did, at 09:16:21 UTC, of the app's database, the sign-in service's database and the roles, and the task runner's database (6 entries), the way back from alpha.14, which ledger migration 0070, managed migration 0062 and the Trigger.dev pin make one-way. Nothing proved alpha.14, since no pass can while the only organisation on live is closed; alpha.16's deploy of 2026-11-23, reversible, took none and kept that copy, and the same day the owner deleted it by hand before alpha.17's deploy, on their word, so that its take would copy alpha.16's databases: it did, at 19:09:31 UTC, of the app's database, the sign-in service's database and the roles (5 entries), and, with the jobs on pg-boss, no task runner's database, the way back from alpha.17, which ledger migrations 0071 to 0074 and managed migration 0063 make one-way. Each deploy since did the same, first deleting the copy the deploy before it took, on the owner's word each time, so that its take copied the databases of the release live ran: alpha.18's took its copy on 2026-11-24 at 14:35:25 UTC, of alpha.17's databases; alpha.20's on 2026-11-26 at 09:13:36 UTC, of alpha.18's; alpha.22's on 2026-11-29 at 11:39:29 UTC, of alpha.20's, the identity provider's included; and alpha.23's, reversible, the same day at 21:01:41 UTC, of alpha.22's, the identity provider's included. Live keeps that copy, the copy before alpha.23: the daily duties keep it for at most 7 days, its last day starts on 2026-12-04 at 20:01 UTC, it can go from 2026-12-05 at 20:01 UTC, and the daily duties delete it at their run on 2026-12-06 (0132's Status, 2026-11-23 to 2026-11-29, evening). What a lost machine costs is in the runbook (T3, #1238, merged 2026-09-27). T4, the keys and the list of testers off the machine, is the owner's and not done: on 2026-10-29 the owner chose not to copy live's `.env` off the machine for now. |
| 0135 The sign-in page is the front door | Public organisation registration is off at `ownpace-live`'s identity provider (`id.ownpace.eu`), and the setting has been read back; 0135 applies the same to the OTA instance. A user of another organisation cannot sign in to the project. | T1 and T2 merged in #1261 (2026-09-28): public organisation registration off, by `managed.yml` on a fresh instance and `setup-zitadel.sh` on an existing one, and the project admits its own organisation only, each read back; every full bring-up, and every `deploy-live.sh` run (`bootstrap-managed.sh --from data`), runs `setup-zitadel.sh`, which stops unless both read back. On the OTA instance both are set and read back (E2E (managed) #203, 2026-09-27); on live they are the owner's (0135 T0): live runs `v0.2.0-alpha.23` since the owner's deploy of 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28). On 2026-10-29, on alpha.2, the owner asked from outside, and `id.ownpace.eu/ui/login/register/org` answered 404: organisation sign-up is closed; and on live `setup-zitadel.sh --count-organisations` printed *organisations on this instance: 1, as it should be*, exit 0 (T3). The read-back of the restrictions themselves (T0) was not run, optional in the owner's steps, and a user of another organisation refused there is not recorded; the exposure probe passed from outside on 2026-10-29 without asking that page, and since #1753 (merged 2026-10-31, `d669141d`) it asks live's `/ui/login/register/org` on every dispatch and fails unless it answers 404 (0135 T1's outside check); its first dispatch since, run 42448301600 of 2026-11-08, on alpha.6 and Zitadel v4.20.1, passed with the page answering 404. It is dispatched by hand, when the owner is there to act on what it finds. Every `setup-zitadel.sh` run counts the organisations (T3 (a), #1272, merged 2026-09-28), and the sign-in page links the privacy policy and the terms (T5, #1440, merged 2026-10-04). Since then, on `main` and in alpha.2: the lockout at 10 wrong passwords and a second factor offered, not forced (T4 (b), (c)), and `setup-zitadel.sh` naming live's organisation Ownpace, its id kept (open question 8), all in #1612, merged 2026-10-17; the sign-in mails in Ownpace's words (T6 (b), (c), #1604 and #1611, both merged 2026-10-16, `664dbbba` and `2493d81c`); the identity provider on Zitadel v4.19.5 (#1651, merged 2026-10-22, `721c6ea8`), then v4.20.0 (#1680, merged 2026-10-25), which live ran from the deploy of alpha.2, inside T7's seven days to 2026-10-29 (T7), until alpha.6's deploy of 2026-11-08 moved it to v4.20.1, and alpha.8's of 2026-11-14 to v4.20.3 (#1897; T7). On live, the identity provider's password-reset mail arrived (2026-10-28), and on 2026-10-29 a fresh sign-in reached the acceptance screen and passkeys read allowed on its sign-in service. The owner reports that no other organisations are hosted on the OTA instance (D3). Two open questions answered on 2026-11-08: the console from the mesh only (open question 4) cannot be had at today's front, NetBird's shared proxy, which cannot tell a peer of the mesh from a stranger, so nothing is built and T4's second factors and lockout carry the risk (#1845); and self-registration stays on (open question 7, #1843). |
| 0136 A host we are asked to reach | 0136's minimum, after its explanation. A host a tester types is refused before any connection when it resolves to loopback, a private or link-local range, or a compose service name, and redirects are checked too. The Docker networks and their gateway are among the refused ranges, because through them a container can reach the other stack's host-published ports (D3). The alternative is the owner's written acceptance, given in the knowledge that every tester is someone the owner let in. | The rule is merged (#1216), every client of a tenant's host goes through it (#1223), and #1230 switches it on in the managed API at start-up and in every task module as it loads, admitting only the exact names in the operator's `OWNPACE_REACHABLE_HOSTS` (0136 T1 (a)'s third slice, T2); the appliance never switches it on. The bring-up refuses a Docker network outside the rule's ranges (0136 T1 (b), #1224). All four merged 2026-09-27. T3's second step, the failures a pass records said in our words, and T7, the threat model, merged in #1499 (2026-10-05). T3 is done since: a share the new system refuses on apply is said in our words, in English and Dutch (#1606, merged 2026-10-16), and the Sharing page says which rows a folder press did not share, and why (#1645, merged 2026-10-21); of 0136's tasks only T4, the second lock at the network layer, is left, and it comes after the first invitation. So the build meets the minimum, and open question 1, the owner's written acceptance in its place, needs no answer (0136's Status, 2026-11-08). The gate's demo phase lists the demo's two compose names, and 0136's Status (2026-10-05) records E2E (managed) passing on `main` with the rule on in run 206 (2026-09-28) and run 236 (2026-10-04), its smoke reaching the demo Nextcloud by its compose name. Live's list is to stay empty: `stand-up-live.sh` refuses a live `.env` that sets it, and live's stand-up passed those checks on 2026-10-07 (it reached its `trigger` phase, 0132's Status); `deploy-live.sh` did not refuse it, though the bring-up it runs prints the list on every deploy; *(2026-10-31: it refuses a list that names a host at every deploy and dry run, whatever the stage, from the deploy after the one that moves live onto a tag carrying it, built on branch `claude/ownpace-public-readiness-y7orc6-deploy-live-alpha-refusals`, #1752, merged 2026-10-31, `fca784f7`; this plan's Status)* *(2026-11-05: `v0.2.0-alpha.4` carries it, and its own deploy ran alpha.3's script, so it holds from live's next deploy.)* Live runs `v0.2.0-alpha.23`, which carries all of the above, since the owner's deploy of 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28), and with it T4's registry on a network of its own (#1902), which alpha.9 brought: after alpha.9's deploy the registry is alone on it, and the API container does not resolve its name (0136's Status, 2026-11-15). On 2026-10-29, on alpha.2, the owner read live's list empty, in its `.env` and in its API container (PASS). |
| 0137 Roles that mean what they say | A viewer or member cannot delete, cut over, repoint credentials or apply deletions. Until that is built, testers invite nobody below admin, and the conditions say so. An admin cannot invite an owner: done in #1137 (merged 2026-09-24), where the invite route answers 403. | Most write routes still admit every role (review; T2 is 📋 Proposed). During the alpha a person is an owner or an admin, nothing below, since T7, merged in #1294 (2026-09-28), and §8 of the Alpha conditions (version 1.0) says so since the final texts, #1532 (merged 2026-10-07): invite nobody, or only as an admin. Only an owner can demote or remove an owner, and the last owner is counted in one locked transaction (T3 (b), (c), #1484, merged 2026-10-04). Since T4, merged in #1648 (2026-10-21), deleting a migration or a connection, replacing a connection's credentials and preparing a cutover each leave an `audit_log` row naming who did it; invitations and role changes are not recorded (open question 4, the owner's). `ownpace-live` ran `v0.2.0-alpha.2`, which has all of these, from 2026-10-28, and T7's check, `operator.sh check role-below-admin`, exited 0 there (2026-10-29); it ran `v0.2.0-alpha.3`, which has them too, from 2026-10-30, ran `v0.2.0-alpha.4`, which has them as well, from 2026-11-04, ran `v0.2.0-alpha.6`, which has them as well, from 2026-11-08, ran `v0.2.0-alpha.7`, which has them as well, from 2026-11-10, ran `v0.2.0-alpha.8`, which has them as well, from 2026-11-14, ran `v0.2.0-alpha.9`, which has them as well, from 2026-11-15, ran `v0.2.0-alpha.10`, which has them as well, from 2026-11-16, ran `v0.2.0-alpha.11`, which has them as well, from 2026-11-18, ran `v0.2.0-alpha.12`, which has them as well, from 2026-11-20, ran `v0.2.0-alpha.14`, which has them as well, from 2026-11-22, ran alpha.16 and alpha.17 from 2026-11-23, alpha.18 from 2026-11-24, alpha.20 from 2026-11-26 and alpha.22 from 2026-11-29, each of which has them as well, and runs `v0.2.0-alpha.23`, which has them as well, since 2026-11-29. |
| 0138 Tasks under row security | Built: T1, T2 and T3 step 2, with T3 step 1 and T4, before the first invitation, proven on the OTA stack before live takes them from a tag (0138 T0, decided 2026-09-28: (a), *"0138 T0: build the fix first."*). And the owner's one-off deletion of the stored `DIRECT_DATABASE_URL` on each plane that holds it (0138, Status 2026-09-27). | All four tasks the alpha needs are merged. T1: every handle a pass uses is scoped to its tenant (step 1, #1302), and the per-tenant tasks read and write as `app_user` through `openTaskPools` (step 2, #1323), both 2026-09-28. T2: the digest, the drift detector and group discovery take the list of organisations from `activeOrganisations` and read each as itself (#1330, 2026-09-28). T3: no run carries the owner's direct connection string (step 1, #1222, 2026-09-27); the jobs across organisations connect as `ownpace_system` (step 2, #1358, 2026-10-03), granted `person_link` in managed migration 0035 (#1403, 2026-10-03), with a unit-tier guard that every table the purge empties is one the role may delete from (#1406, 2026-10-03); its bring-up deletes step 1's stored value, so the owner's one-off is done wherever it runs. T4's guard (#1222) lost its ratchet with #1323. T5 step 2, the documents, is 📋 Proposed. No pull request of 0138's has merged since 2026-10-03. Live takes 0138's work from a tag: `v0.2.0-alpha.1`, `v0.2.0-alpha.2` (released 2026-10-27), `v0.2.0-alpha.3` (released 2026-10-30) and `v0.2.0-alpha.4` (released 2026-11-04) all carry #1358 and #1403, and live runs `v0.2.0-alpha.23`, which carries them as well, since the owner's deploy of 2026-11-29, after alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30 and alpha.2 from 2026-10-28 (0132's Status, 2026-11-18). Each deploy's bring-up asks about the system role before the upload and, after the tasks deploy, forgets the owner's names and reads the list back, failing the deploy when either is still there; what it printed on live is not recorded. |
| 0139 The legal gate for the alpha | The lawyer's pass is done (D4) and the placeholders hold the owner's facts. *(2026-10-05: D4 amended: for the Alpha, the owner's dated approval of the final texts stands in place of the lawyer's pass, which comes before the first paid tier.)* The alpha conditions are published in Dutch and English: free, no obligations, a few weeks, no backups, and how it ends. The pages describe the service at the production names (D3). The privacy policy and the conditions are linked from the request page and the grant page; since #1137 (merged 2026-09-24) the grant page links to the privacy policy and the terms on `www.ownpace.eu`, in the reader's language. Each tester's acceptance is recorded with the version and the time. | The placeholders are filled (#1317, merged 2026-09-28, `df74a08f`), and the texts are final, without draft words (#1532, merged 2026-10-07); their words changed since. Privacy and terms were numbered 1.0, with the same words, by #1597 (merged 2026-10-14), as the Alpha conditions already were. On 2026-10-19 the owner approved new words for all three, *Yes* to all four cards of 0159 row 24; #1639 (merged 2026-10-19) numbered them 1.1, and #1655 (merged 2026-10-21) numbered them 1.0 again on the owner's word, no tester having accepted: all six files read 1.0, last updated 2026-10-19. D4 as amended 2026-10-05: the Alpha opens on the owner's dated approval of the final texts, and the lawyer reads them before the first paid tier (0139 T1); 0139's Status records the approval of 2026-10-19 as one of new words, and the dated approval of the final texts for the Alpha, given on 2026-11-15 at 14:47 UTC in the owner's words *"I approve the alpha's legal texts, version 1.0, on 15 Nov 2026."* (0139's Status, 2026-11-15; *was:* the owner's and not yet recorded as done). *(2026-11-29: given again, version 1.0 kept, in the owner's words *"approve the alpha's legal texts, keep it version 1.0, today."*, for the texts as they read with privacy §9's row for the support mailbox's copies (#2245, merged 2026-11-30): privacy last updated 2026-11-29, the terms and the Alpha conditions 2026-11-25 (0139's Status, 2026-11-29). Live serves that row from alpha.24's deploy.)* Each tester's acceptance is recorded with the version and the time (T3, #1360, merged 2026-09-29), asked from the release that carries the final texts, `v0.2.0-alpha.2`, tagged and released 2026-10-27 (`f62bcbe2`, with #1639 and #1655), and `v0.2.0-alpha.3`, released 2026-10-30, and `v0.2.0-alpha.4`, released 2026-11-04, carry them at the same versions, 1.0 (all six read 1.0 at the alpha.4 tag); live ran alpha.2 from the owner's deploy of 2026-10-28, and on 2026-10-29 a fresh sign-in there was shown the acceptance screen at 1.0; it ran alpha.3 from 2026-10-30, alpha.4 from 2026-11-04, alpha.6 from 2026-11-08, alpha.7 from 2026-11-10, alpha.8 from 2026-11-14, alpha.9 from 2026-11-15, alpha.10 from 2026-11-16, alpha.11 from 2026-11-18, alpha.12 from 2026-11-20, alpha.14 from 2026-11-22, alpha.16 and alpha.17 from 2026-11-23, alpha.18 from 2026-11-24, alpha.20 from 2026-11-26 and alpha.22 from 2026-11-29, and runs `v0.2.0-alpha.23`, which carries them as well, since 2026-11-29 (0132's Status, 2026-11-29). A notice stands wherever a tester's data is collected (T4, #1375, #1440). `deploy-live.sh` builds and serves the tag's site (T10, #1306, merged 2026-09-28): `www.ownpace.eu` is live's copy since 2026-10-28 (`WWW_LIVE=true`), and on 2026-10-29 all six texts read 1.0, dated 2026-10-19, from outside. Since #1644 (merged 2026-10-21, in alpha.2), `stand-up-live.sh` and `deploy-live.sh` refuse live's `.env` while any sign-in provider's key holds a value, so that live's sign-in page offers no provider's button, as privacy §4.4, §7 and §8 say (0139 T0 fact 4). Passkeys, which privacy §4.4 names since the words of 2026-10-19, are allowed on live's sign-in service (2026-10-29); the rest of privacy's to-do for those words, the lock after ten wrong passwords and the second factors set on live, is not recorded. The exposure probe, from outside, passed on 2026-10-29 with no NetBird sign-in in front of the four names, the passing dispatch 0139 T5 owed, and again on 2026-11-08 (run 42448301600), the first run with `site_name=required`: `www.ownpace.eu` held to live's front, answering over TLS and with the site itself (0139 T10). |
| 0140 Consent screens a tester can pass | **T11:** `ownpace-live`'s Google client carries live's consent address, `https://app.ownpace.eu/api/migrations/google/callback`, and live's sign-in address only if T10 keeps a Google sign-in. Microsoft and Dropbox know live's redirect addresses (D3), and each reaches its consent screen with the owner's own account. The owner left the Google choice open, *"I'll need to add one for app.ownpace.eu or create a new oauth-client"* (0140 D5); 0140 T11 advises a new client, separate from the OTA stack's test client. *(2026-10-05: decided, not as advised: live's consent address is added to the OTA stack's Google client for the Alpha, *"We reuse the current Google OTA-client for the apha."*, and Microsoft and Dropbox first try the OTA stack's registrations, with live's own only if that cannot work (the owner's correction, *"correction: we will first try to reuser the Microsoft and Dropbox oauth client. If that cannot work, i'll register a new client."*; 0140, Status).)* **T1**'s measurement and choice, then each tester's Google address a test user for live's client before they connect (T0). **T10** decided: which sign-in buttons live offers. Testers know Google will ask them to reconnect: after about seven days while the client is in Testing, a figure to confirm on Google's pages. A tester with a Microsoft work or school account knows, before pressing Connect, what their organisation's consent policy may do (0140 explains). Dropbox, Box and Apple carry T2's label. | One Google client exists, the test (OTA) client registered on 2026-08-20 (ADR-0041). The owner read its redirect URIs in the console on 2026-09-24: it holds two, both the OTA stack's, the identity provider's sign-in callback at `id.ota.ownpace.eu` and the migration consent's at `app.ota.ownpace.eu`, and no production address (0140 D5). The `/oauth/…` production entry that `docs/google-oauth-verification.md` §4b records for 2026-08-20 is not among them. The client is in Testing (0089 T2 names the seven-day expiry). **T10** decided: email and password only (0139 T0 fact 4, the owner's answer of 2026-09-28), so live's sign-in address does not go on the client; held by #1644, merged 2026-10-21 (`a4763981`): `stand-up-live.sh` and `deploy-live.sh` refuse live's `.env` while any sign-in provider's `IDP_*` key holds a value. It is in every tag since `v0.2.0-alpha.2`, and `ownpace-live` runs `v0.2.0-alpha.23` since 2026-11-29. Live's `API_URL`, from which every consent's redirect is built, says live's outside address since 2026-11-20, before alpha.12's deploy: until then Google refused the owner's first connect on live with `redirect_uri_mismatch`, the redirect naming a local address (0140's Status, 2026-11-20). Since #1765 (merged 2026-11-01, in alpha.4) `setup-zitadel.sh` itself refuses such a key on a `.env` that may be live's, run by hand or by the bring-up, before it generates a secret or asks anything of the identity provider; a hand run of `bootstrap-managed.sh` reaches that refusal through it (0140, Status). On `main` since September: the *Reconnect* button and the sentence before *Connect with Microsoft* (#1195, merged 2026-09-26), Dropbox's read-only consent (#1194, merged 2026-09-26), and the experimental label on Dropbox, Box and Apple (#1171, merged 2026-09-25). The tester guide gives T2 (a)'s steps for a Google tester in both languages: every Google address sent first so it can be made a test user, Google's warning that it has not checked the app, and *Reconnect* when Google asks again after about seven days (#1439, merged 2026-10-04); during the Alpha a line above the first Google sign-in sends the tester to that section (#1633, merged 2026-10-18). 0140's table still marks T2 (a) proposed. The seven days are read from Google's own page since 2026-11-08: a consent screen in Testing gets a refresh token that expires in 7 days, so the guide's *about seven days* stands; Google's user cap for an unverified app is given there with no number (0140's Status, 2026-11-08). T11's `.env` part is done: on 2026-11-16 the owner's check, by key name alone, read each of the eight keys it needs set in live's `.env` and equal to the OTA stack's, the Google, Dropbox and Microsoft client pairs, the Google scope class and the Microsoft tenant (0140's Status, 2026-11-16). T1 is decided: Google stays in Testing for the first testers (the owner, 2026-11-15, after its first measurement on the OTA stack's demo; 0140's Status, 2026-11-15). Not recorded as done: the rest of the owner's T11 on live (live's consent address on the OTA client, live's callbacks on the OTA stack's Microsoft and Dropbox registrations, each consent screen reached on live with the owner's own account), and each tester's Google address a test user (T0). |
| 0141 Proof before strangers | Before the first invitation: 0141's T1, the "Live proofs" section of the feature matrix that this plan's T2 verdicts point at; T9, the organiser canary; T12's walk with two strangers on `ownpace-live`; T14's rule, read before live's first bring-up from a tag; and T11's true sentence, if a first tester brings a Microsoft 365 account. Before a tester who uses a source is granted, if open question 3 settles that such a tester waits: that source's sitting (0141 T2 the Microsoft 365 account, T3's Dropbox half, T4 Apple, T5 Google Tasks, T7 Soverin as a target, which runs on the OTA stack). *(2026-11-08: open question 3 answered (a), with one exception: only a tester who names Microsoft 365 calendars waits, for 0141 T2's sitting.)* Before a tester on a Microsoft card, whatever open question 3 settles: T10's move of shared mailboxes to Partial, or the consent run first, as 0141's open question 4 settles. | T1's *Live proofs* table is in the feature matrix since #1171 (merged 2026-09-25), and has no row yet (read 2026-10-29): no source's sitting (T2 to T5, T7) is recorded, and each is the owner's. T10 (a), shared mailboxes under *Partial*, is merged (#1187, 2026-09-26), as 0141's open question 4 settled on 2026-09-25, and T11's true sentence is merged (#1246, 2026-09-27). T12's runbook stage, Stage 8, is merged (#1215, 2026-09-27), and T12 (b), the grant and progress links opened in a real browser in both languages and on a phone, is merged (#1646, 2026-10-21); the walk with two strangers on `ownpace-live` is the owner's and not yet recorded as done. T14's rule is read by code since #1682 (merged 2026-10-23): the Release workflow reads the nights before it tags, and it cut `v0.2.0-alpha.2` on 2026-10-27 on the fold (#1706, merged 2026-10-25, `f62bcbe2`), which live ran from 2026-10-28. It cut `v0.2.0-alpha.3` on 2026-10-30 on `e1b21aac` with its counted nights waived: the owner waived them in writing for that version alone (#1741, merged 2026-10-30, `7e2fbbbe`), the waiver's first use, and the tag's message quotes the owner's words (Release run 41066208430). It cut `v0.2.0-alpha.4` on 2026-11-04 on `69f35528` with its nights waived the same way, in the owner's words of 2026-11-03 (Release run 41769231540), `v0.2.0-alpha.5` on 2026-11-07 on `c159a88e` (Release run 42329960790) and `v0.2.0-alpha.6` the same day on `59b91458` (Release run 42367456781), `v0.2.0-alpha.7` on 2026-11-09 on `45375ac2` (Release run 42605474898), `v0.2.0-alpha.8` on 2026-11-14 on `20a1c0e1` (Release run 43583062424), `v0.2.0-alpha.9` on 2026-11-15 on `2524db42` (Release run 43690849909), `v0.2.0-alpha.10` the same day on `fe0b1be2` (Release run 43763395814), `v0.2.0-alpha.11` on 2026-11-18 on `95ccf152` (Release run 44254015396) and `v0.2.0-alpha.12` on 2026-11-20 on `b4d11ee7` (Release run 44726032197), each with its nights waived the same way, in the owner's words (alpha.8's *"Yes, waive alpha.8's waiting nights."*, #1885; alpha.9's *"I waive all waitings, so we can work efficiently."*, #1905; alpha.10's *"I waive the waitings"*, #1917; alpha.11's *"A, waive alpha.11's nights"*, #1926; alpha.12's *"I waive waiting time / nights if needed."*, #1958), and every tag since, to `v0.2.0-alpha.23` on 2026-11-29, was released the same way (`WAIVER_VERSIONS` in `scripts/release-nights.mjs`; 0146's Status); live ran alpha.4 from the owner's deploy of 2026-11-04, alpha.6 from 2026-11-08, alpha.7 from 2026-11-10, alpha.8 from 2026-11-14, alpha.9 from 2026-11-15, alpha.10 from 2026-11-16, alpha.11 from 2026-11-18, alpha.12 from 2026-11-20, alpha.14 from 2026-11-22, alpha.16 and alpha.17 from 2026-11-23, alpha.18 from 2026-11-24, alpha.20 from 2026-11-26 and alpha.22 from 2026-11-29, and runs alpha.23 since the owner's deploy of 2026-11-29; alpha.5, alpha.13, alpha.15, alpha.19 and alpha.21 were never deployed to live. The organiser canary is open (0103 T3): the owner's, not yet recorded as done; its nightly half, 0141 T9 (b), merged as #1759 (2026-10-31, `8c0654b3`) and passed in the scheduled E2E (managed) of 2026-11-01 (run 41298604750). `e2e-o365.yml` has two runs, both cancelled on 2026-09-06, and none completed (read from GitHub on 2026-10-29); a third, run 41273625023, queued from 2026-11-01 04:34 UTC because the self-hosted runner did not carry the label named after the machine, was cancelled on 2026-11-02 at 02:00 UTC without a runner; the owner added the label at about 07:40 UTC, and the fourth, run 41418432093 on `main`, failed at its secrets check: `O365_CLIENT_ID` and `O365_TENANT_ID` are not set as repository secrets, and setting them is the owner's, 0141 T13 (a) (read 2026-11-02). The owner waived the lane for alpha.4 on 2026-11-02 (*"Accept all, within alpha 4"*); it is owed, with its secrets, for a later alpha, and has had no run since (read 2026-11-08). alpha.6 and alpha.7 were tagged without a run of it too, and the owner waived it for both, and for alpha.8, on 2026-11-12 (*"Postgres yes, MinIO yes, O365 waived."*, the reply offered with the question; 0141's Status, 2026-11-14), after the fact for the two tagged; alpha.9 was tagged without a run of it as well, under the owner's waiver for alpha.9 (0141's Status, 2026-11-14, last, and 2026-11-15), and so was alpha.10, for which the owner waived it after the fact on 2026-11-16 (*"2: yes"*, the answer to whether to record it as waived as for alpha.4 to alpha.9; 0141's Status, 2026-11-16), and so was alpha.11, under the owner's waiver of 2026-11-17, before its fold (*"Waive O365"*; 0141's Status, 2026-11-17 and 2026-11-18); alpha.12 is tagged without it too, and no waiver of the lane for alpha.12 is recorded (0141's Status, 2026-11-20); it stays owed for a later alpha (*was:* whether it is waived for alpha.6 too was the owner's to say, asked on 2026-11-07 and not yet answered, and no waiver of it for alpha.7 was recorded, 2026-11-12). ⛔ **Moot 2026-11-21**: the O365 lane was deleted in #1980, merged on 2026-11-21 at about 02:13 UTC (`a4e9f331`), without having run a test, so nothing of it is owed for any alpha (0141 T13 (a)). Since #1841 (merged 2026-11-08) `e2e-o365.yml` asked for `[self-hosted, linux, arm64]`, as the two E2E lanes do, and no longer for the label named after the machine. Open question 3 is answered (2026-11-08): only a tester who names Microsoft 365 calendars waits, for T2's sitting, the owner's and not yet recorded; every other source's tester is granted on the label. |
| 0142 Alerts someone reads | 0142's T0: its test alert arrived on live, and its recovery too. Its T1 and T2 are on `ownpace-live` with the switch on, and off on the OTA stack. T6, the incident runbook, is in `docs/`. | `gatus.yaml` mails the owner after three failures of any of the seven Ownpace rows, and again on recovery (T1, #1263, merged 2026-09-28). `managed.yml` defaults `ALERT_ENABLED` to `false`, and since #1472 (merged 2026-10-04) `stand-up-live.sh` and `deploy-live.sh` refuse a live `.env` without `ALERT_ENABLED=true` (T0). The tick records a beat on each run and `GET /api/ready/scheduler` reads it (T2 (a), #1244); the public page's *Scheduled syncs* row reads that route, and `docs/incident-runbook.md` has a row per status row and 0143 T2d's step (T2, T6, #1252); both merged 2026-09-27. 0133's relay is chosen and proved (0133 T0, 2026-09-28), and live's password-reset mail arrived (2026-10-28). Live ran `v0.2.0-alpha.2` (tagged 2026-10-27), which carries all of these, from the owner's deploy of 2026-10-28, ran `v0.2.0-alpha.3`, which carries them too, from 2026-10-30, ran `v0.2.0-alpha.4`, which carries them as well, from 2026-11-04, ran `v0.2.0-alpha.6`, which carries them as well, from 2026-11-08, ran `v0.2.0-alpha.7`, which carries them as well, from 2026-11-10, ran `v0.2.0-alpha.8`, which carries them as well, from 2026-11-14, ran `v0.2.0-alpha.9`, which carries them as well, from 2026-11-15, ran `v0.2.0-alpha.10`, which carries them as well, from 2026-11-16, ran `v0.2.0-alpha.11`, which carries them as well, from 2026-11-18, ran `v0.2.0-alpha.12`, which carries them as well, from 2026-11-20, ran `v0.2.0-alpha.14`, which carries them as well, from 2026-11-22, ran alpha.16 and alpha.17 from 2026-11-23, alpha.18 from 2026-11-24, alpha.20 from 2026-11-26 and alpha.22 from 2026-11-29, each of which carries them as well, and runs `v0.2.0-alpha.23`, which carries them as well, since 2026-11-29. T0's test alert and its recovery on live are the owner's, and are not recorded. #1664 (T3, merged 2026-10-21, in alpha.2) adds `tell-owner.sh`, which mails the owner when a run of live's daily duties fails (`OnFailure=` on the duties' unit), and `box-checks.sh`, which runs every ten minutes and mails once when the disk goes below its floor and once when it recovers, once when the duties' last pass is more than 26 hours old, and a summary a day. They run on live once its five units are installed there: on 2026-10-30, before alpha.3's deploy, both box timers, `ownpace-box-duties` and `ownpace-box-checks`, read active on live (0132's Status, 2026-10-31). The test mail is the owner's and is not recorded, so no mail from them on live is recorded yet. #1666 (merged 2026-10-21) adds a daily clock watch from GitHub on the production certificates, security.txt and the Entra secret's date, and it has required the site since 2026-10-28; it does not ask whether live is up. A failed pass and the queue still tell nobody, and nothing off the machine watches whether live is up (0142 T4 and T5, after the first invitation). |
| 0143 A box with a known size | 0143's T1, T2a, T3a and T4 are on `ownpace-live`, and live's caps are uploaded. T9 passed with live standing beside the OTA stack, and its numbers and the runway are written in 0143's Status block. T0's final numbers are set. T2d's step for stopping one organisation is in 0142 T6's runbook. | Every task names its machine, `small-1x`, half a CPU and 512 MB (T1 step 2, #1338, merged 2026-09-29), and the tick starts no more passes than the box was sized for: 3 at once unless the stack's `.env` says otherwise, 2 per organisation, 6 for live from its stand-up (#1296, merged 2026-09-28); the plane runs at the cap plus two (#1410, merged 2026-10-03); *(2026-11-23: alpha.18 removes Trigger.dev's plane, its machine presets and its environment limit (0167 T9): each pass runs in its stack's worker, the tick's cap stands, and the worker holds every queue together to the cap plus two (0143's Status).)* the bring-up's *Before you start* gives the memory and CPU this needs, about 7 GB for one stack at 3 and about 18 GB for live at 6 beside the OTA stack at 3 and the appliance's nightly, and half a CPU per pass, with the resident services' measured figure still T9's (T1's last part, #1601, merged 2026-10-16). An organisation may have six unfinished migrations (T2a, #1258; six since the owner's decision of 2026-10-14, #1598) and no longer sets `maxMappings`; no schedule runs faster than 15 minutes (T2b, #1348), and how fast a migration asks its providers is the operator's (T2c, #1350); T2d's step is in 0142's runbook (#1252). A JMAP target refuses a file over its limit in words that name WebDAV (T3a, #1243) and takes a streamed file up to its own upload limit (T3b, #1355); a managed file pass refuses one over 10 GB before its download, as `too_large` (T4 (a), #1259). Small data types go first in a pass (T5, #1262). Live runs `v0.2.0-alpha.23` (tagged 2026-11-29) since 2026-11-29, after `v0.2.0-alpha.22` from 2026-11-29, `v0.2.0-alpha.20` from 2026-11-26, `v0.2.0-alpha.18` from 2026-11-24, `v0.2.0-alpha.17` from 2026-11-23, `v0.2.0-alpha.16` from 2026-11-23, `v0.2.0-alpha.14` from 2026-11-22, `v0.2.0-alpha.12` from 2026-11-20, `v0.2.0-alpha.11` from 2026-11-18, `v0.2.0-alpha.10` from 2026-11-16, `v0.2.0-alpha.9` from 2026-11-15, `v0.2.0-alpha.8` from 2026-11-14, `v0.2.0-alpha.7` from 2026-11-10, `v0.2.0-alpha.6` from 2026-11-08, `v0.2.0-alpha.4` from 2026-11-04, `v0.2.0-alpha.3` from 2026-10-30 and `v0.2.0-alpha.2` (tagged 2026-10-27, after every pull request above) from 2026-10-28, so T1, T2a, T3a and T4 are on live; each live deploy's tasks phase uploads the cap in live's `.env` and sets its plane to it plus two, but which cap live's `.env` holds (6, as the bring-up's step for live says) and whether the OTA stack went back to 3 are not recorded. T0's numbers are provisional, and T9's sitting, the owner's, which runs on the OTA stack with live standing beside it, as live now does, is not yet done, so the stack has never been measured under load. |
| 0144 Saying what is true to a tester | 0144's T0: the address testers write to, and the owner's answer on the site copy. T1's tester guide in Dutch, in its short form. T3's line beside *Connect with Google* and its site copy, and its grant page if testers send grant links (0140 open question 2). T6: a person to write to, before and after sign-in. T7: *Request access* on the sign-in page. | The Dutch tester guide is on the site, built for the alpha only (T1, #1439), spelt *Alpha*, at `/nl/alpha-handleiding.html`, and linked by the alpha note, the access-granted mail and the invitation (#1460), both merged 2026-10-04; the owner read it in Dutch and answered *"ok"* on 2026-10-17 (T0, recorded in #1612, merged 2026-10-17), for that guide alone, whose text is unchanged since 2026-10-11. *(2026-11-08: one sentence added in both languages under *Geen back-ups* / *No backups*, how long the copy before an update is kept, the 7 days of the conditions' §6: the Dutch in the owner's own words, given that day on reading the first draft, and the English, made to follow it, waiting for their read (0152 T0, 0144 T1).)* *(2026-11-30: six more pull requests changed the Dutch guide since. Firefox comes first among the browsers on the owner's instruction (#2142; 0140's Status, 2026-11-25), and the owner read the part on a family member's link and its closing sentence (#2180, #2197; 0176's Status). Three changes wait for the owner's read: *U kiest zelf wat er wordt verwijderd* (#2158); the sentence under *Google-adressen eerst* for a person who came in with a code (#2198); and, under *Als een familielid een link krijgt*, the link's choices, the printed sheet, and the name and number the page shows (#2196).)* *(2026-12-19: the three accepted with the fix *Wij sturen ze nooit* / *We never send them*, by the owner's *"rest as advised"* to item 7 of 2026-12-19; 0144's Status.)* The site says Ownpace only reads and names the permissions that allow more, in the owner's words (T3 (b), #1529, merged 2026-10-05), and the home page's first paragraph (0144's P5a) drops *big bang* on the owner's yes (#1631, merged 2026-10-18, 0159 row 25); the grant page says *"read-only"* only where Google enforces it, and a line beside *Connect with Google* says what Google's screen describes (T3 (a), (c), #1188, merged 2026-09-26), and during the Alpha one line above the Google cards and above the grant page's Google button links to the guide's *When you connect Google* (#1633, merged 2026-10-18, 0159 row 30). A person to write to is shown before and after sign-in (T6 (a), #1269, merged 2026-09-28; live shows it once `VITE_SUPPORT_EMAIL` is in its `.env`, which no record says) *(2026-11-30: live's deploy refuses a `.env` whose `VITE_SUPPORT_EMAIL` is empty, or is not one address (#2246, merged 2026-11-30), from the deploy after alpha.24 is on live; alpha.24's own deploy reads the key by hand, by key and never the value (0144's Status, 2026-11-30).)*, and GitHub's issue chooser sends a tester of the hosted Alpha to a person first (T6 (c), #1600, merged 2026-10-16). `Login.tsx` links to `/request-access` since #1213 (merged 2026-09-27). All of it is in every tag since `v0.2.0-alpha.2`; `ownpace-live` runs `v0.2.0-alpha.23` since 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28), and www.ownpace.eu serves live's copy of the site since 2026-10-28; that the guide's page and the support line answer on live is the owner's to check, and not yet recorded. |
| 0145 Phones, screen readers and in-app browsers | 0145's T0, one press of *Connect with Google* on an iPhone, on today's code. T1, the phone menu takes focus and gives it back. T3 (a), each wizard step and each new page starts at the top. T5, the consent window opens on the press itself, with T7 (a). T6, the consent endings in Dutch, and the grant half if testers send grant links. T9 (a), one paragraph in 0144 T1's guide. T10, the walk on two phones, on `ownpace-live`. | The consent window opens on the press itself, and a greyed-out Connect button says why (T5, T7 (a), #1308, merged 2026-09-28); T0's first press (2026-09-28) found Safari blocking the window that replaced, and T0's retest after the fix is the owner's, not recorded (0145's Status). The closed phone menu is out of the tab order since #1169 (merged 2026-09-25), and each wizard step and new page starts at the top since #1206 (T3 (a), merged 2026-09-27). The grant page's "what will be read" phrase and the consent endings are in the page's language since #1208 (merged 2026-09-27); whether the owner read the Dutch wording is not recorded (0145 T6). T1, T3 (a), T5, T6 and T7 (a) are all in every tag since `v0.2.0-alpha.2`; `ownpace-live` runs `v0.2.0-alpha.23` since 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28); T10's walk on two phones there (the runbook's Stage 9, #1215, merged 2026-09-27) is the owner's and not yet done, and T9 (a)'s paragraph in the tester guide, written after that walk, is not on `main`. The grant and progress links are checked at 390 px, in Dutch, since #1646 (merged 2026-10-21, with 0141 T12 (b)); since 2026-11-05 the sign-in and request-access pages, Migrations with its menu's focus and every screen of *Start a migration* with its top and focus are checked at 390 px too (T8 (a), #1813), and so is the Alpha's build, which live serves: its note above Migrations and `AlphaGoogleLine` on *Start a migration* and on a grant link (T8 (a)'s last part, #1814, merged 2026-11-05, `1b203759`, so in every tag since alpha.5); axe reads these screens, and two pages open as an Android phone and, in WebKit, as an iPhone (T8 (b), (c), built 2026-12-23, for alpha.42 — *was:* nothing runs axe or WebKit, 📋 Proposed). |
| 0146 A release testers can name | The alpha tag exists (0146 T0 recommends `v0.2.0-alpha.1`), and its release is published with its images and SBOM. *(2026-10-05: two tags, the owner's *"Two tags"*: `v0.2.0-alpha.1` stands live up and is rehearsed on; the tag the first invitation waits for is `v0.2.0-alpha.2`, which carries the final texts (0146, Status).)* *(2026-11-08: the first invitation waits for `v0.2.0-alpha.7` or a later tag, the owner's *"Tag with first invitation is 7 or even later. I did not decide yet"* (0146, Status).)* `ownpace-live`'s build stamp and `/api/version` name that tag's version and commit. A problem report sent from `ownpace-live`, whose form this table's row for 0130 requires since 2026-09-28, carries the build line, whether it arrives as a ticket or as a mail. The tasks on `ownpace-live` were built on `node-24`: the task deploy's build output names `triggerdotdev/node:24-bookworm`, where run #193's named `node:21-bookworm`. 0146 T0's answers are written in 0146. Also before the first invitation, carried by 0135 T7: the identity provider's release watch and response window. | `v0.2.0-alpha.1` is tagged and published as a pre-release (2026-10-06, on `90a23e9b`). `v0.2.0-alpha.2`, the version since #1558 (merged 2026-10-11), is tagged on 2026-10-27 on `f62bcbe2`, the fold of #1706 (merged 2026-10-25), by the Release workflow (T2, #1682, merged 2026-10-23): its run #13 is green through the preflight, the owner's approval, the gate scan, the tag, the scan, images and Windows zip on the tag, and verify, and the release is a pre-release with `bom.json`, the SBOM (all read from GitHub on 2026-10-29). The build names itself and a tag whose names disagree publishes nothing (T2, #1305 and #1274, merged 2026-09-28). 0146 T0's answers are written in 0146 (2026-09-28). `trigger.config.ts` names `runtime: 'node-24'` since #1231 (merged 2026-09-27). alpha.2's tasks build on `triggerdotdev/node:24-bookworm` with the API image's Node copied over it (#1689, merged 2026-10-25). On `main` since #1716 (merged 2026-10-28, with #1697 and #1708 the same day, for alpha.3), they build on the image `apps/api/Dockerfile` builds FROM, `node:24.22.1-trixie-slim`, with `triggerdotdev/node:24-bookworm-build` only as the build stage, so alpha.3's task deploy output names those instead. *(2026-11-30: live's jobs run on pg-boss since alpha.16, and alpha.18 removed Trigger.dev's code, the task image and its base (0132's Status, 2026-11-23, morning; 0167 T9; 0146 Status, 2026-11-23).)* `v0.2.0-alpha.3` is tagged on 2026-10-30 on `e1b21aac` by the same workflow: its run #16 is green through the preflight, the owner's approval, the gate scan, the tag, the scan, images and Windows zip on the tag, and verify, with the counted nights waived by the owner for that version alone (#1741, merged 2026-10-30; the tag's message quotes the owner), and the release is a pre-release with `bom.json` (read from GitHub on 2026-10-31). `ownpace-live` ran `v0.2.0-alpha.3` from the owner's deploy of 2026-10-30, in the two runs 0146 T13 needs, after `v0.2.0-alpha.2` from 2026-10-28, which followed a first deploy and a rollback rehearsal to alpha.1 that worked; the owner's removals of 2026-10-28 ended live's way back to alpha.1, and the owner's removal of both copies before an update on 2026-10-30/31 leaves live's way back from alpha.3 forward only (0132's Status of 2026-10-31). On 2026-10-29, on alpha.2, the owner read `/api/version` and `/version.json`: both `0.2.0-alpha.2` `f62bcbe2` (PASS); on alpha.3, `deploy-live.sh` said *the deploy took*, which it says only once both name the tag's version and commit, and the task deployment read `DEPLOYED` on 4.8.1 with the tick completed on it. Live's build stamp in the sidebar, the task deploy's build output and a problem report from live carrying the build line are not recorded: reading them is the owner's. The tag the first invitation waits for was `v0.2.0-alpha.2` (the owner's *"Two tags"*, 2026-10-05); live now runs alpha.23, and on 2026-11-08 the owner answered that the first invitation waits for `v0.2.0-alpha.7` or a later tag, its date not decided (*"Tag with first invitation is 7 or even later. I did not decide yet"*): alpha.6 is not that tag. alpha.7 was planned with its two counted nights run, and after the first passed on its commit the owner waived them on 2026-11-09 (*"Waive the waiting"*, 0146 Status, 2026-11-09). `v0.2.0-alpha.4` is tagged on 2026-11-04 on `69f35528` by the same workflow: Release run 41769231540, dispatched and approved by the owner, is green through the preflight (run 41769063021, nothing refused), the gate scan, the tag, the scan, images and Windows zip on the tag, and verify, with the counted nights waived by the owner in their words, which the tag's message quotes; the release is a pre-release with `bom.json` (0146 Status, 2026-11-05). `ownpace-live` ran it from the owner's deploy of 2026-11-04 at 22:55:26 UTC, one run of alpha.3's script that said *the deploy took*, ClickHouse's volume copied by hand first; its hold was lifted at about 23:23 UTC (0132's Status, 2026-11-05). `v0.2.0-alpha.5` is tagged on 2026-11-07 at 02:38 UTC on `c159a88e` (Release run 42329960790), and `v0.2.0-alpha.6` the same day at 11:19:28 UTC on `59b91458` (tag object `0b68615c`, Release run 42367456781), by the same workflow, each with the counted nights waived by the owner in their words, which the tag's message quotes (0146 Status, 2026-11-07); alpha.5 was never deployed to live. `v0.2.0-alpha.7` is tagged on 2026-11-09 at 11:04:07 UTC on `45375ac2` (tag object `db38802d`, Release run 42605474898) by the same workflow, its counted nights waived by the owner in their words, which the tag's message quotes (0146 Status, 2026-11-09, later). `v0.2.0-alpha.8` is tagged on 2026-11-14 at 10:02:25 UTC on `20a1c0e1` (tag object `2332d217`, Release run 43583062424) by the same workflow, its counted nights waived by the owner in their words, *"Yes, waive alpha.8's waiting nights."* (#1885), which the tag's message quotes (0146 Status, 2026-11-14, later). `v0.2.0-alpha.9` is tagged on 2026-11-15 at 07:41:12 UTC on `2524db42` (tag object `d9624fa8`, Release run 43690849909) by the same workflow, its counted nights waived by the owner in their words, *"I waive all waitings, so we can work efficiently."* (#1905), which the tag's message quotes (0146 Status, 2026-11-15, later). `v0.2.0-alpha.10` is tagged the same day at 21:26:26 UTC on `fe0b1be2` (tag object `b3d6fa9f`, Release run 43763395814) by the same workflow, its counted nights waived by the owner in their words, *"I waive the waitings"* (#1917), which the tag's message quotes (0146 Status, 2026-11-15, after the fold). `v0.2.0-alpha.11` is tagged on 2026-11-18 at 06:52:17 UTC on `95ccf152` (tag object `99dbec69`, Release run 44254015396) by the same workflow, its counted nights waived by the owner in their words, *"A, waive alpha.11's nights"* (#1926), which the tag's message quotes (0146 Status, 2026-11-18). `v0.2.0-alpha.12` is tagged on 2026-11-20 at 11:28:26 UTC on `b4d11ee7` (tag object `0a2b3244`, Release run 44726032197) by the same workflow, its counted nights waived by the owner in their words, *"I waive waiting time / nights if needed."* (#1958), which the tag's message quotes, as *"I waive waiting time / nights."* (0146 Status, 2026-11-20). From `v0.2.0-alpha.13`, tagged on 2026-11-21, to `v0.2.0-alpha.22`, tagged on 2026-11-29, every tag is made by the same workflow, its counted nights waived by the owner in their words, which the tag's message quotes, and its version listed in `WAIVER_VERSIONS` in `scripts/release-nights.mjs` (0146 Status, 2026-11-21 to 2026-11-29). `v0.2.0-alpha.23` is tagged on 2026-11-29 at 20:17:38 UTC on `61f71459` (tag object `71b3e947`, Release run 46305319050) by the same workflow, its counted nights waived by the owner in their words, *"And I waive all night and waiting for this alpha"* (#2241), which the tag's message quotes, as *"waived"* (0146 Status, 2026-11-29, evening). `ownpace-live` runs alpha.23 since the owner's deploy of 2026-11-29, by alpha.22's script, the checkout's, which took at 21:03:58 UTC, reversible, since no migration in either chain and no pin moved, the copy before alpha.22 deleted first, on the owner's word, so that the take made a copy of alpha.22's databases, the identity provider's included; its hold was on from 20:53:50 to 21:09:15, the app answered with alpha.23's commit, and the checks after the lift were as the sheet expects (0132's Status, 2026-11-29, evening); alpha.13, alpha.15, alpha.19 and alpha.21 were never deployed to live. Before it, live ran alpha.22 from the owner's deploy of 2026-11-29, by alpha.20's script, which took at 11:42:18 UTC, one-way by managed migrations 0064 to 0068 and the identity provider's pin, the copy before alpha.20 deleted first, on the owner's word, so that the take made a copy of alpha.20's databases, the identity provider's included; its hold was on from 10:53:30 to 11:58:25, and the checks after the lift were as the sheet expects (0132's Status, 2026-11-29). Before alpha.22, live ran alpha.20 from the owner's deploy of 2026-11-26, which took at 09:16:22 UTC, one-way by pg-boss's schema and the identity provider's pin, the copy before alpha.18 deleted first, on the owner's word, so that the take made a copy of alpha.18's databases; its hold was on from 09:02:39 to 09:35:18, the checks after the lift were as the sheet expects, and what was left of Trigger.dev was removed after it (0132's Status, 2026-11-26). Before alpha.20, live ran alpha.18 from the owner's deploy of 2026-11-24, by alpha.17's script (0167's decision 3), which took at 14:37:44 UTC, one-way by ledger migration 0075, its bring-up removing the containers of Trigger.dev's plane (0167 T9), the copy before alpha.17 deleted first, on the owner's word, so that the take made a copy of alpha.17's databases; its hold was on from 14:20:17 to 14:45:55, and the checks after the lift were as the sheet expects (0132's Status, 2026-11-24, afternoon). Before alpha.18, live ran alpha.17 from the owner's deploy of 2026-11-23, one run of alpha.16's script, the checkout's, which took at 19:11:57 UTC, one-way by ledger migrations 0071 to 0074 and managed migration 0063, the copy before alpha.14 deleted by hand first, on the owner's word, so that the take made a copy of alpha.16's databases; its hold was on from 18:55:16 to 19:26:06, and every check after the deploy was as the sheet expects (0132's Status, 2026-11-23, evening). Before alpha.17, live ran alpha.16 from the owner's deploy of 2026-11-23, by alpha.14's script, the checkout's, which took at 06:52:30 UTC, reversible, since no migration file and none of the three pins moved, its jobs on pg-boss and Trigger.dev's plane stopped, the copy before alpha.14 kept; no hold times are recorded, and the check after the lift found no hold open, no pass in flight and the copy unchanged (0132's Status, 2026-11-23, morning). Before alpha.16, live ran alpha.14 from the owner's deploy of 2026-11-22, one run of alpha.12's script, the checkout's, which took at 09:20:23 UTC, one-way by ledger migration 0070, managed migration 0062 and the Trigger.dev pin, the copy before alpha.12 deleted by hand first, on the owner's word, so that the take made a copy of alpha.12's databases and the task runner's; its hold was on from 09:00:52 to 09:51:03, and every check after the deploy passed (0132's Status, 2026-11-22). Before alpha.14, live ran alpha.12 from the owner's deploy of 2026-11-20, one run of alpha.11's script, the checkout's, which took at 17:22:57 UTC, one-way by ledger migrations 0068 and 0069, managed migration 0061 and the identity provider's pin, its `API_URL` set to live's outside address and the copy before alpha.11 deleted by hand first, on the owner's word, *"A: fix with the deploy"*, so that the take made a copy of alpha.11's databases; its hold was on from 17:00:21 to 18:01:46, and every check after the deploy passed (0132's Status, 2026-11-20). Before alpha.12, live ran alpha.11 from the owner's deploy of 2026-11-18, one run of alpha.10's script, the checkout's, which took at 09:51:50 UTC, one-way by managed migration 0060, the copy before alpha.8 deleted by hand first, under the owner's waiver, *"I waive the proving, I want to deploy now"*, so that the take made a copy of alpha.10's databases; its hold was on from 08:48:14 to 11:26:43, and every check after the deploy passed (0132's Status, 2026-11-18). Before alpha.11, live ran alpha.10 from the owner's deploy of 2026-11-16, one run of alpha.9's script, the checkout's, which took at 07:02:20 UTC, reversible, since no migration file and none of the three pins moved, and the copy before alpha.8 kept; its hold was on from 06:47:20 to 07:16:17, and every check after the deploy passed (0132's Status, 2026-11-16). Before alpha.10, live ran alpha.9 from the owner's deploy of 2026-11-15, one run of alpha.8's script, the checkout's, which took at 16:29:16 UTC, one-way because the ClickHouse pin moved, ClickHouse's volume copied by hand first and the copy before alpha.8 kept; its hold was on from 15:14:44 to 16:57:19, and every check after the deploy passed, the sign-in service's after the lift (0132's Status, 2026-11-15). Before alpha.9, live ran alpha.8 from the owner's deploy of 2026-11-14, one run of alpha.7's script, the checkout's, which took at 15:05:12 UTC, one-way because the Trigger.dev and identity-provider pins moved, its copy before the update taken at 15:01:07; its hold was on from 13:24:43 to 15:37:49, and every check after the deploy passed (0132's Status, 2026-11-14). Before alpha.8, live ran alpha.7 from the owner's deploy of 2026-11-10, one run of alpha.6's script, the checkout's, which took at 14:21:09 UTC, reversible; its hold was on from 14:11 on 2026-11-10 to 07:55:49 on 2026-11-12, and every check after the deploy passed (0132's Status, 2026-11-12). Before that, live ran alpha.6 from the owner's deploy of 2026-11-08, one run of alpha.4's script, the checkout's, which took at 00:32:28 UTC, one-way because the identity provider's pin moved (`ghcr.io/zitadel/zitadel:v4.20.0 -> v4.20.1`), alpha.4's copy before the update and ClickHouse's copy volume removed by hand first; its hold was on from about 00:15 to about 01:08 UTC, and every check after the deploy passed (0132's Status, 2026-11-08). |
| 0147 An index that writes itself | 0147's T3 (a): three dated notes, on 0009, on 0008 T7 and on 0026 row 14, because the owner reads those plans when deciding go or no-go; 0009's note was written on 2026-09-24, and its table row remains. If the session writing the alpha's plans is not idle by then, they go as their own small pull request. | The three notes are on `main`: 0009's since #1148, and those on 0008 T7 and 0026 row 14 since #1155, which also added 0009's row T13 (both merged 2026-09-24). 0009's section headed T9 was an open owner decision until 2026-09-24; 0149 T4 built it (#1211, merged 2026-09-27), and 0009's table now carries it as T13, with a dated note above the decision's. 0008 T7 reads 🟡, harness built and acceptance not met: no run is linked, and both runs of `e2e-o365.yml` were cancelled. 0026 row 14 still calls publisher verification moot, under a dated note that 0114's deployment registration changed its premise (0147 §1, T3). |
| 0148 A guide written for the person using it | T3: the Apple export tagged *to be tested* on both editions; the export archive stays offered on managed with T2's tag (0148 D10), and 0136 T5 refuses a typed disk path there. 0148 T9: the export read from a folder in the migration's own Nextcloud or WebDAV files (0148 D11). *Via IMAP* stays, tagged experimental until the owner's run is recorded (0148 D5). T2 (a), (b) and (d): where `ownpace-live` carries Google's, Dropbox's or Microsoft's app, no about-line, redirect line, checklist or create refusal tells a tester to create one or register an address on it. T1 and T4 for every card live offers: a customer guide in Dutch and English (0148 D8), served in the app, with no operator material, read by the owner against live's screens (T0). The Microsoft guide carries 0148 T8's two recipes (D5). T6's first half, the parts of the renderer those guides use, and T2 (c). T5's profiles for Apple, Nextcloud and Soverin, and the Google account card's. | Eleven customer guides are served, in Dutch and English, with the operator material left in `docs/` (T1 #1173, T4 (a) #1189, T4 (b) #1191), and open without an account (#1487, merged 2026-10-05); since then the provider guides speak plainly and agree with the app (#1617, 0159 T5) and a guide opens with its outline and a way back (#1618, 0159 T6), both merged 2026-10-17. The managed Accounts page no longer offers the export archive card (#1467, merged 2026-10-04, the owner's "6. A" in 0153); 0136 T5 refuses a typed path there (#1175) and T9 reads the export from the migration's own files (#1178). T2 is done: (a), (b) and (d) (#1177) and (c), the own-app fold (#1173). The Apple export is tagged (T3, #1176) and *Via IMAP* stays tagged experimental (0131 T2 (a), #1171, merged 2026-09-25; D5); the Microsoft guide carries T8's two recipes (#1189), checked against Microsoft's pages, not walked. The renderer keeps a guide's tables, quotes and list items (T6 (a) #1159, (b) #1584, merged 2026-10-12), every link in a guide resolves and a refusal links its guide (T7, #1491, #1585), and T5 (a)'s profiles are merged (#1205). All of it is in every tag since `v0.2.0-alpha.2`; `ownpace-live` runs `v0.2.0-alpha.23` since 2026-11-29, alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28 (0132's Status). T0, the owner's reading of the Dutch card guides against live's screens, is the owner's and not yet recorded as done: the Dutch tester guide beside it (0144 T0) was read 2026-10-17 (*"ok"*, recorded in #1612, merged 2026-10-17), the guides under `docs/guides/nl/` were not. The tenant walks of T8's two recipes are the owner's and not recorded (D5); (b)'s walk is the *Via IMAP* run that would lift its tag. |
| 0149 Removal fails closed, and reads stay reads | 0149's T1 to T5, merged and in the alpha tag `ownpace-live` first runs, so that no row on live is written by the old code: a DAV 412 on create is an adoption (T1), a lookup that fails is not an absence (T2), removal and rewrite carry the version, removal refuses a row without one, and a rewrite of such a row goes ahead (T3, D3), the cutover gate holds when a target that can hash compared nothing (T4, 0009's option 1), and the IMAP source opens folders read-only (T5). T1 to T3 are in the minimum because testers may arm *apply deletions* (0149 D1). The first scheduled run of the appliance nightly after T3 and T4 is green, its three apply legs and its verification leg included, or a red result is explained in writing and dated; the managed smoke's apply half is green on the OTA stack on the same commit. | T1 to T5 are merged: #1209 (T1, T2), #1210 (T3), #1211 (T4) and #1212 (T5), all on 2026-09-27. `v0.2.0-alpha.1` (2026-10-06), `v0.2.0-alpha.2` (2026-10-27), `v0.2.0-alpha.3` (2026-10-30) and `v0.2.0-alpha.4` (2026-11-04) carry them. `ownpace-live` runs `v0.2.0-alpha.23`, which carries them as well, since the owner's deploy of 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28), and no migration had run on live by alpha.11's deploy, so no row there was written by older code. T6, the deletion warning per data type (with 0144 T4), is merged as #1607 (2026-10-17) and is in every tag since alpha.2. The first scheduled appliance nightly after T3 and T4, run #238 (2026-09-28, on `3be0ef03`), is green, its verification and apply-deletion gates included. No E2E (managed) run used that commit. On alpha.2's commit (`f62bcbe2`), the appliance nightly's runs #296, #297, #300 and #301 and E2E (managed) #283 and #284 are green: the two counted nights the Release workflow read before it tagged (0141 T14). alpha.3 was tagged with its counted nights waived by the owner (0141 T14); on its commit (`e1b21aac`) the dispatched E2E (managed) run 41054735625 and E2E (self-hosted) run 41056013045 are green. alpha.4 was tagged with its counted nights waived too; on its fold (`a1a239e8`) E2E (managed) and E2E (self-hosted) on Postgres and on PGlite are green, and C (`69f35528`) changed only the scan's Trivy install after it (0146's Status, 2026-11-04 and 2026-11-05). 0149 does not record any of these runs yet. |
| 0150 Dropbox native formats (row added 2026-09-26, 0150 D6) | 0150's T5 and T6 (a): a Paper doc, and any entry Dropbox lists as a file but will not download, is refused by name with a stated category and parked on its first attempt. Until 0150 T3 lands, the refusal points to no setting: it states `policy_refused`, and the Failures page chooses its remedy by the migration's source as well, so a Dropbox migration is not sent to Google's setting (0150 D9). T9's lines: `docs/dropbox-setup.md`, the Dropbox guides and a feature-matrix row say what the code then does. The 0144 known-limitations entry is written when 0144 T2's page is built, after the first invitation; until then the Dropbox guides carry the limit (0150 D6). Exporting Paper docs (0150 T3 and T4) joins the minimum since 2026-09-28 (0150 D6, amended; the owner: *"yes, paper export before the alpha"*): a format chosen per kind on the migration, and the export in it. | A Paper doc, and any entry Dropbox lists as not downloadable, is refused by name before any download and parked on its first attempt (T5, T6 (a), #1297), and the docs, the guides and the matrix say so (T9, #1298). Paper docs arrive in the format chosen for the migration (T3, T4: #1301, #1310, #1311), and Start waits for the new count (#1351). All merged 2026-09-28, #1351 on 2026-09-29. `v0.2.0-alpha.1` (2026-10-06), `v0.2.0-alpha.2` (2026-10-27), `v0.2.0-alpha.3` (2026-10-30) and `v0.2.0-alpha.4` (2026-11-04) carry them, and `ownpace-live` runs `v0.2.0-alpha.23`, which carries them as well, since 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28); no migration had run there by alpha.10's deploy. T8's live proof is the owner's: begun on the owner's migration on the OTA stack on 2026-09-28 (#1322), its result is not recorded, and it can count as 0141 T3's Dropbox half only if run on `ownpace-live`. |
| 0152 A front door that shows the move (row added 2026-09-28; the whole plan since the owner's *"before we start Alpha i want this fixed/completed"*) | All of 0152, T0 to T9: the owner's reading of every new sentence (with *migratie* for *verhuizing*), the alpha line, the menu, the hero drawing, the destinations named, the six *Leaving…* pages, pricing with the owner's list (Free · €5/€30 · €12/€72 · €40/€240 · €80/€480, no setup fees), the switch that opens on yearly within the price-comparison guardrails, renewal and the withdrawal button, the principle that the price pays for the work, the calculator's button, claims that link their guards, and the sign-in pages in the site's look. It waits on the owner's ADR-0014 amendment, 0111's yearly invoicing, refunds and renewal reminder, the lawyer's check of the discount, refund and withdrawal wording (0139), and 0139's company details for the footer. | Built and merged, except where named: the alpha line, the menu, the hero and the destinations (T1 to T4, #1493, #1471, #1483, #1474), the *Leaving…* pages (T5 (a), (b), #1479; (c), the canonical and absolute hreflang addresses and the `llms.txt` lines for search, merged as #1743 on 2026-10-30, so it is in `v0.2.0-alpha.3` and not in `v0.2.0-alpha.2`; the address it waited for, www.ownpace.eu, serves live's site since 2026-10-28), pricing with the owner's list, the switch, the withdrawal button, the year's credit and the principle (T6 (a) to (g), ADR-0014's amendment in force, the last merged 2026-10-12, #1579), the calculator's button (T7), claims that link their guards and the company in the footer (T8, #1478, #1599, merged 2026-10-16), and one look from the site to the app (T9, #1501). Since 2026-10-16, main also has 0159's sweep of the site, in the builder's words: Dutch numbers and plain words on pricing, the estimate and the home page, legal pages that read on a phone, the *Leaving…* pages in the app's words, link names that read their words (#1625, merged 2026-10-17; #1627, #1628, merged 2026-10-18); and five site lines in words the owner chose on 2026-10-18: one Google sign-in where the stack asks once, no *free preflight*, a proof link that says it opens code, the home page's first paragraph without *big bang*, the Dutch source promise said one way (#1630, #1631, merged 2026-10-18). All of it is in `v0.2.0-alpha.2` (tagged 2026-10-27), `v0.2.0-alpha.3` (tagged 2026-10-30) and `v0.2.0-alpha.4` (tagged 2026-11-04); live runs `v0.2.0-alpha.23`, which carries it as well, since 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28), with its site on (WWW_LIVE=true). Every other new sentence, the sweep's and the *Leaving…* pages' included, waits for T0, the owner's read, which is not yet recorded as done. Drawings in `docs/design/0152-0154/`. |
| 0153 One move per person, built from the Migrations page (row added 2026-09-28; the whole plan since the owner's *"before we start Alpha i want this fixed/completed"*) | All of 0153, T0 to T8: its four faults fixed (T1), ADR-0050 accepted and its tables in `packages/managed/migrations` (T2), Migrations listing people as the landing page with the Dashboard gone and *Accounts* in the menu (T3), *Start a migration* (T4) with its words and defaults (T6, T7), a page per person (T5), the appliance's person page (T8), and the four-step wizard retired once the new flow reaches every card. | Every task is built and merged, 2026-09-28 to 2026-10-04: ADR-0050 accepted (T0, T2, #1327) with the tables and `/api/people` (#1332); T1 (#1315, #1316, #1349); the Migrations page lists people and is the landing page (T3, #1341, #1343); *Start a migration* is the one way a migration is made, and the wizard is retired (T4, #1378, #1463); a page and one link per person (T5, #1353; #1394, #1396, #1401, #1402, #1407, #1408, #1409 and #1413); the words and the defaults (T6, T7, #1342, #1347, #1378); the appliance's person page (T8, #1415). Since then 0159's sweep has made the Migrations list and a person's page say what is true and fit a phone (#1615), and *Start a migration* say what each step does and show only what the tester chose (#1616), both merged 2026-10-17, with the owner's words for the migration pages (#1632, 2026-10-18) and one pair of tiles per migration on a phone (#1638, 2026-10-19). `v0.2.0-alpha.1` (2026-10-06) carries every task, `v0.2.0-alpha.2` (2026-10-27), `v0.2.0-alpha.3` (2026-10-30) and `v0.2.0-alpha.4` (2026-11-04) the sweep too, and `ownpace-live` runs `v0.2.0-alpha.23`, which carries both as well, since 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28); no migration had run on live by alpha.11's deploy. Group R8 (§6). |
| 0154 Progress a person can read (row added 2026-09-28; the whole plan since the owner's *"before we start Alpha i want this fixed/completed"*) | All of 0154: the stage line (T1), totals (T2), time left as a range before Start and during the copy (T3), the cutover steps with counts (T4), the report of what arrived as a page (T5), internals folded away (T6), the person's own progress page (T8), and T7's first-copy email if the owner says yes. | Every task is built and merged, 2026-09-28 to 2026-10-04: T1 (#1326, #1422, #1445), T2 (#1420), T3 (b) (#1427, with (a) on 0153 T4's screen), T4 (#1353, #1424), T5 (#1433), T6 (#1425), T7 (#1443, once per person, the owner's answer of 2026-09-28) and T8 (#1438). Group R8 (§6). Since then a migration's time and steps say what is true at every stage, the person's progress link included (0159 T7, #1619, merged 2026-10-17). The pages its stages, steps and report sit on or lead to now read on a phone: the Migrations list and a person's page say what is true and fit a phone (0159 T3, #1615); Verify and the Report read in the reader's numbers (T11, #1623); Finish and Confirmed say what blocks and name things once (T12, #1624), all three merged 2026-10-17. On a phone, a migration draws its two tiles once, under its name (0159 row 19, the owner's answer of 2026-10-19, #1638, merged 2026-10-19). `v0.2.0-alpha.2` (tagged 2026-10-27), `v0.2.0-alpha.3` (tagged 2026-10-30) and `v0.2.0-alpha.4` (tagged 2026-11-04) carry all of it, and `ownpace-live` runs `v0.2.0-alpha.23`, which carries it as well, since the owner's deploy of 2026-11-29 (alpha.22 from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04, alpha.3 from 2026-10-30, alpha.2 from 2026-10-28); no migration had run on live by alpha.11's deploy, so none of it is recorded as seen there. |
| 0093 T2c The request door | `TRUST_PROXY` and `ACCESS_REQUEST_MAX_PER_HOUR` reach the API (done in #1137, merged 2026-09-24), and `TRUST_PROXY` is set in `ownpace-live`'s `.env` for the ingress that 0132 settles. Spam protection is 🅿️ **Parked (trigger: junk in the queue, or the request address published)**: the owner reads every request, and a decline can be quiet. *(2026-10-04: the owner chose to build it now, *"Honeypot now (Recommended)"*: one hidden field a person never sees or reaches. Not a time check, and not parked. The question was whether the form needs it before the site goes public, which is not the first invitation, so it is not added to this minimum.)* | Both are empty in `managed.env.example`, so every caller shares one count (§1); `stand-up-live.sh` refuses a live `.env` whose `TRUST_PROXY` is not 2 or 3 (0132 T3 (d), #1362, merged 2026-09-29). On 2026-10-23 the owner confirmed, for alpha.1's release note, that live's `TRUST_PROXY` is a hop count, 2 (0146, #1684, merged 2026-10-23). Whether 2 is right for live's ingress, or 3, is 0132 T3 (d)'s check: from outside, a request with a forged `X-Forwarded-For` to `https://app.ownpace.eu/api/version` and one to `https://www.ownpace.eu/`, then one log line of each on live (`docs/managed-bring-up.md`, *After the script*, step 6). Live serves the site since 2026-10-28 and runs `v0.2.0-alpha.23` since 2026-11-29, so both halves can run; the check is the owner's and not yet recorded as done. The spam trap, 0093 T2d, is merged (#1490, 2026-10-05), and a body the parser refuses is the caller's 4xx, with nothing of it in the log (0093 T2e, #1495, merged 2026-10-05); both are in every tag since `v0.2.0-alpha.2`. |
| 0130 A problem report that reaches a person | A tester can reach a person. The report form works on `ownpace-live` (the owner, 2026-09-28: on for the whole alpha, *"yes, we need that. I haven't seen it funcitonal yet."*): by mail to the support mailbox (the owner's *"b"* of the same day), or with a Zammad configured. A test report sent from live through the public name, with a screenshot near 5 MB, arrives in the support mailbox, and a reply to it reaches the tester. That report is a request of about 7 MB, so the ingress in front of the machine must take about 8 MB, and so must the front on `ZAMMAD_URL`'s name where there is a Zammad, since the API hands it a ticket of the same size (`docs/managed-bring-up.md`, 8f). The check for the reply, since the mail goes from `support@ownpace.eu` to itself: open the report in Proton's own client, press Reply, and the To field shows the tester's sign-in address (the mail's Reply-To); the body's `Reply to:` line names the same address. If To shows the support address, the reply goes by a new mail to that line's address, and 0130 records it. | Built. Without a Zammad, a report goes by mail to `REPORT_MAIL_TO` (else `NOTIFY_TO`) through the API's own relay (0130 T5, #1318, merged 2026-09-28), and says what it sends, facts from our records and from the browser (T6, #1356, #1359, merged 2026-09-29); an operator who belongs to no organisation no longer gets a 403 from the form's availability check (#1549, merged 2026-10-07); the form says under its pale send button why it waits, picks the screenshot with a button in its own words, and after sending links back to the page the person came from (#1614, merged 2026-10-17). `managed.yml` passes `ZAMMAD_URL`, `ZAMMAD_TOKEN` and `ZAMMAD_GROUP` to the API, empty by default, since #1148 (merged 2026-09-24). The web image's nginx lets 8 MB through to `/api/` since 0130's change of 2026-09-28, and still does on nginx 1.31.8-alpine-slim (#1707, merged 2026-10-28). Live runs `v0.2.0-alpha.23` since 2026-11-29, which carries all of this, #1707 included, as alpha.22 did from 2026-11-29, alpha.20 from 2026-11-26, alpha.18 from 2026-11-24, alpha.17 from 2026-11-23, alpha.16 from 2026-11-23, alpha.14 from 2026-11-22, alpha.12 from 2026-11-20, alpha.11 from 2026-11-18, alpha.10 from 2026-11-16, alpha.9 from 2026-11-15, alpha.8 from 2026-11-14, alpha.7 from 2026-11-10, alpha.6 from 2026-11-08, alpha.4 from 2026-11-04 and alpha.3 from 2026-10-30 (alpha.2, from 2026-10-28, carried all but #1707); the exposure probe of 2026-10-29 reaches app.ownpace.eu over TLS from outside with no NetBird sign-in in front; live's password-reset mail, the identity provider's and not a report, arrived on 2026-10-28. No Zammad runs for `ownpace-live`. On 2026-10-29, on alpha.2, the owner found `REPORT_MAIL_TO` empty on live, with `NOTIFY_TO` `support@ownpace.eu`: reports already reached support@ through the fallback, but the form did not name the mailbox (0130 T6). At 21:36 UTC the owner set `REPORT_MAIL_TO=support@ownpace.eu` and recreated the API alone with `--no-deps`, and the read-back after it passed (0130's Status, 2026-10-31). Whether the ingress in front of live (NetBird's) takes 8 MB is not in this repository; 8f's test report near 5 MB is what proves it. The test report from live through the public name, with a screenshot near 5 MB, its arrival in the support mailbox and the reply (the Reply check in Proton's client) are the owner's and not yet recorded as done (0130's Status). |

**The owner's own steps.**

1. The lawyer's pass, with the registered address, the btw-id and the hosting details supplied to
   0139 (D4). *(2026-10-05: D4 amended: for the Alpha, the owner's own approval of the final
   texts, dated in 0139; the lawyer's pass before the first paid tier.)*
2. The mail-sending account, and the DNS records for the sending domain (0133).
3. `ownpace-live` brought up from its own checkout and `.env`, never a copy of the OTA stack's,
   with its database passwords set by the owner in that `.env` before the first bring-up (0132 D8)
   and the application role created with its own password before anything migrates (0132 T1b).
   Every network live's containers join is its own and named after `ownpace-live`, checked as 0132
   T0 step 5 says (0132 D9). D3's answer says the user names are changed, and the answer on the
   database says the user and password will be; that was about the OTA stack, where 0132 T2 changes
   them with `ALTER ROLE`, and 0132 records which of these is done there.
4. Live's own Trigger.dev account, project and access token, and the production names routed to
   `ownpace-live` in NetBird (0132 T1c, T1e). Live's Google client, carrying live's consent
   address, and live's addresses at Microsoft and Dropbox (0140 T11): a new Google client, as
   0140 advises, or live's address added to the one client there is, which the owner's answer
   also allows (0140 D5). *(2026-10-05: the second, for the Alpha: live's consent address added
   to the OTA stack's client; and Microsoft and Dropbox first on the OTA stack's registrations,
   live's own only if that cannot work (0140,
   Status).)*
5. For each tester, before they connect: grant their request in `ownpace-live`'s access queue,
   and add their Google address as a test user for live's Google client (D2, 0140 T0).
6. On `ownpace-live`: the alpha setting from T1 switched on, and `MOLLIE_API_KEY` left empty.
   *(2026-10-31: `deploy-live.sh` refuses live's `.env` with the key set while the setting is on,
   from the deploy after the one that moves live onto a tag carrying that refusal; Status. 2026-11-05: `v0.2.0-alpha.4` carries it, and live moved onto it on 2026-11-04 with alpha.3's script, so it holds from live's next deploy.)*
7. Name N for the nightly gates (0132 T6, 0141 T14), and answer the open questions below.

## 4. Explaining the risk: who would need the credentials (D7)

The owner asked: *"Who would need/het credentials?"* Nobody. Rotation is not about who will be
given the secrets. It is about copies that already exist outside the owner's control.

- Workplan 0020 records that the stack's generated values (the database password,
  `SECRET_ENCRYPTION_KEY` and a Trigger.dev key) *"have appeared in pasted logs"*. It also says
  that *"trigger runner debug output prints the full task env, so treat runner logs as
  secret-bearing."* 0020 does not say where those logs were pasted. The machine also runs this
  public repository's CI (D3), and a public repository's workflow logs are not private.
- The application role's password is a literal in the shared baseline migration
  (`packages/ledger/migrations/0001_baseline.sql`), which this public repository contains.
  Nothing in the repository changes it (0132 T2), and the baseline creates the role with it on
  every new stack.
- The demo seed (`--with-demo`) creates demo organisations whose credentials are in the
  repository's scripts.

D7 stops new copies from being made. It does nothing about the copies that already exist.

**What D3 changes.** The logged values are the OTA stack's. `ownpace-live` does not inherit them:
it has its own `.env`, and at its first bring-up `ensure-env-secrets.sh` generates fresh values
for the secrets it knows (the signing and encryption keys, Trigger.dev's secrets, the identity
provider's master key and passwords, and the pooler's password). Live is never brought up with
`--with-demo`. So 0026 row 24 closes for `ownpace-live`, which never had demo secrets, and stays
parked with its trigger for the OTA stack, which remains a demo (0132 T5). The script does not
generate the database passwords: the database owner's is whatever live's `.env` says at the first
bring-up, and the application role gets the baseline's literal unless it is created with its own
password before anything migrates (0132 T1b).

**The advice.**

- For `ownpace-live`: copy nothing from the OTA stack's `.env`. Before the first bring-up, set the
  database owner's password in live's `.env`, and ClickHouse's and MinIO's, which
  `bootstrap-managed.sh` reports while they are at their shipped defaults. The owner will set them
  there (0132 D8). Changing the database owner's password once the volume exists changes nothing
  inside it (`bootstrap-managed.sh`). Create the application role with its own password before
  anything migrates (0132 T1b); if the baseline got there first, change it with `ALTER ROLE` before
  the first invitation (0132 T2). Keep live's `SECRET_ENCRYPTION_KEY` as its first bring-up made
  it. Stored credentials are encrypted under that key, and SECURITY.md states there is *"no
  rotation"*: a new key after testers have connected would make every stored credential unreadable,
  and every tester would have to reconnect.
- For the OTA stack: row 24's rotation waits for its trigger. When it fires, re-running
  `ensure-env-secrets.sh`, which row 24 names as the way to rotate, does not do it: the script
  says *"re-running it never rotates anything"*. 0132 carries the steps.

**The bridge D7 names is also a gate.** A pull request runs on GitHub-hosted runners (`ci.yml`),
so a contributor's code does not run on the machine before the owner merges it. After the merge
it does, on the nightlies' schedules: the nightly gates build `main` on the self-hosted runner.
A push to `main` no longer runs there during the alpha. Since 2026-11-08 (0132 open question 1)
`ci.yml`'s push jobs and `security-scan.yml`'s run on GitHub's hosted arm64 runner, and the
repository variable `CI_PUSH_ON_SELF_HOSTED`, set to `true`, sends them back. *Was: a push to
`main` runs on the self-hosted runner.* SECURITY.md says of that runner: *"trusted workflows only
(docker socket + root = RCE risk)"*. So the owner's merge is the gate for code, just as the access
queue is the gate for people. The advice is to keep the self-hosted runner off `pull_request`
events, as it is today, and to read any change to `.github/workflows/` before merging it with the
same care as a change to the stack itself. D3's separation is by name on one Docker daemon, so a
workflow that runs on that runner can reach `ownpace-live` as well as the OTA stack.

## 5. Further work, and where it is planned

The review found more than the ten plans above cover, and this section first named the rest W11
to W19 so that they were not lost. On 2026-09-24 the owner chose, item by item: *"W11 write, W12
write, W13 write, W14 write, W15 explaoin, W16 write, W17 write, W18 explain, W19 write"*
("explaoin" is read as "explain"). The seven the owner said "write" to were opened the same day,
each under the next free number. The two the owner asked to have explained were explained, and
later the same day the owner answered both. They were opened under the next free numbers, 0148
and 0149.

**Opened 2026-09-24, at the owner's word "write":**

- **W11 → 0141 Proof before strangers:** live runs of the sources T2 labels, the 0103 organiser
  canary (T9), the 0105 Soverin supervised run (T7), and a browser walk of the managed journey
  (T12). It also moves shared mailboxes to Partial until one is copied (T10), has the detectors and
  the permission report tell a Connect-with-Microsoft tester the true reason (T11), makes the O365
  and live-target lanes count only when they ran the product against a real account (T13), and
  sets the nightly managed gate's readiness rule (T14). Live proofs run on `ownpace-live`. T7 runs
  on the OTA stack, not live: its source is that stack's demo Nextcloud, and the lane it arms reads
  that stack's `.env`. The OTA stack's nightly gate stays the CI signal (D3).
- **W12 → 0142 Alerts someone reads:** somebody is told when the stack, the tick, the disk or a
  pass fails, on `ownpace-live` first.
- **W13 → 0143 A box with a known size:** capacity for both stacks on the one machine, each with
  its own Trigger.dev plane (D3), caps on passes and on migrations per organisation (T1, T2), a
  stated largest file that is refused before a byte moves (T4), and one measured rehearsal of the
  alpha's shape (T9). JMAP files over 8 MB (T3) are split in two: T3a, a refusal that names the
  real reason, is in 0143's alpha minimum, and T3b, the streamed upload, comes after. Run retention for
  tenants that are never billed is parked (0143 T6, and T3 here). A manual sync's
  `concurrencyKey` is done: since #1137 (merged 2026-09-24) the manual sync route sets it to the
  mapping's id.
- **W14 → 0144 Saying what is true to a tester:** a tester guide (T1), known limitations (T2), the
  "read-only" wording (T3), the warning in front of the delete switch (T4), a destination that is
  not empty (T5), a person to write to before and after sign-in (T6), *Request access* on the
  sign-in page (T7), and a close-account screen (T8). The notice itself is not 0144's: it is T1
  here, and the alpha conditions are 0139 T2.
- **W16 → 0145 Phones, screen readers and in-app browsers.**
- **W17 → 0146 A release testers can name:** an alpha tag (0146 T0 recommends `v0.2.0-alpha.1`),
  with the build written into every problem report (T2); `ownpace-live` running only a release tag
  (T5); and the Node runtime of the tasks (T6). The watch on identity provider releases is 0135
  T7, and 0146 T8 extends it to the other pinned images Dependabot leaves alone. `ownpace-live` is
  deployed by hand from a tag, while the OTA stack keeps following `main` nightly (0132 T1g).
- **W19 → 0147 An index that writes itself:** the workplan index's table generated from each
  plan's own first line, Status heading and task table (T1), with the hand-written sections kept as
  history (T2), and the Status blocks that contradict themselves or the code corrected as dated
  notes (T3). T3 (a), the notes on 0008 T7, 0009 and 0026 row 14, comes before the first
  invitation; the rest after. 0009's note, on the decision 0149 T4 carries, was written on
  2026-09-24.

**Opened 2026-09-24, at the owner's word after the explanation:**

- **W15 → 0148 A guide written for the person using it.** The owner answered in four points:
  *"Audience: the in-app guide should target the endusers/testers, not the operators/self-hosters
  (they are more technical, and do need to edit env files/run commands)"*; *"Contradict:
  self-hosters need to make those, but endusers dont, or not in the ownpace-managed deployment. Stop
  the false hints on managed."*; *"cards that cant work: hide on manged"*; and *"Gaps: write also
  dutch guides for each source and target."* ("manged" is read as "managed".) So under 0148 the app
  serves a guide written for the person who connects an account, and the operator material stays in
  `docs/` (T1). Where the deployment carries a provider's app, nothing tells a tester to create one
  or register an address on one (T2). A card that cannot work on managed is hidden there, the export
  archive first (T3), which answers open question 4. (The owner later kept the archive card,
  labelled: 0148 D10.) Each source and target card gets a guide in Dutch and in English, Dutch first
  (T4). The owner then answered 0148's five questions. *Via IMAP* stays on managed (D5), the
  renderer in `Docs.tsx` is extended (D6), and the Apple export stays on the appliance, tagged *to
  be tested* (D7). The five new guides are written in English as well before the first invitation
  (D8), and the appliance's `/docs` points to the operator documents (D9).
- **W18 → 0149 Removal fails closed, and reads stay reads.** The owner: *"write as a plan. But we
  do offer 'apply deletions'. And do hold the cutover-gate when nothing was compared."* So a tester
  may arm *apply deletions* (0149 D1), and 0149 makes removal fail closed before the first
  invitation: a DAV 412 on create is an adoption (T1), a lookup that fails is not an absence (T2),
  and removal carries the version and refuses without one (T3). A row without a version is
  still rewritten from the source, the owner's answer to 0149's open question 2 (D3). The cutover
  gate holds when a target that can hash compared nothing (T4, D2). 0149 read that as 0009's
  option 1, and the owner confirmed the reading.
  0149 also proposes that the IMAP source opens folders read-only, with EXAMINE rather than SELECT
  (T5), and puts it in its alpha minimum.

## 6. Who builds what, and in which order (2026-09-24)

On 2026-09-24 the owner asked for the plans to be built. Three answers set how:

- **One pull request per task:** *"One PR per task"*. Each task is built on its own branch, named
  with the building session's prefix, and has its own guard. A task too small to stand alone
  rides with the task beside it in its group, and the pull request says so.
- **The order:** *"3 (tester-facing) then 1 (safety/foundation) then 2 (live)"*. What a tester
  meets comes first, then what keeps a tester's data safe, then the second stack itself.
- **Two sessions:** *"Yes, but create logical groups you can stack, and devide between you and the
  other session."* So the tasks of 0131 to 0149 that an agent can build are put in groups. A group
  is a **stack**: its pull requests are built in the order listed, and one that needs another
  group member's unmerged change is branched from that member's branch and says so. Each group
  belongs to one session, so that two sessions never edit the same files at once.

On 2026-10-03 a fourth answer set when the managed gate runs:

- **The gate after a merge:** asked whether session M should dispatch E2E (managed) on `main`
  itself after a merge, rather than wait for the nightly run, the owner answered *"Yes"*. A
  dispatch deploys `main` to the OTA stack and restarts, for a few minutes, the containers the
  owner's migrations write to; the owner knew that when answering. M dispatches one after
  merging a change to the bring-up or to what the stack runs, so that a bring-up that breaks has
  one change to look at. Never on a branch: a dispatch deploys the branch it runs on.

The two sessions are named here by their branch prefixes:

- **R**, `claude/ownpace-public-readiness-y7orc6-…`, the session that wrote 0131 to 0149;
- **M**, `claude/mailbox-sync-errors-c2xsw2-…`, the session that built most of the plans before
  0131, 0128 among them.

R takes what a tester meets, because those groups share the web app's strings, the wizard and
the cards, and one session can keep them from colliding. M takes the engines, the connectors, the
worker and the operator's side, which it built most recently. The owner's own steps are not in the
groups: they are in each plan's task table and in T5's list. R works R1 to R7 in order and M
works M1 to M8 (M8 added 2026-09-26 for 0150; its steps 3 and 4 come before the alpha since
2026-09-28, and its step 5 after), each group
in its numbered order.

| Group | The stack, in order | Mostly touches | Waits on the owner for |
|---|---|---|---|
| **R1. The alpha, said out loud** | 1. 0131 T1 (a), the alpha setting and note. 2. 0131 T3 (a), nothing charged. 3. 0144 T7, *Request access* under the sign-in button. 4. 0144 T6 (a) and (c), a person to write to. 5. 0134 T1 (a) and (b), the erasure wording and the start-up check. 6. 0139 T10 (c) and (a), the `--no-drafts` switch and the one link module. 7. 0139 T4 (a), (b) and (d), the notices. 8. 0131 T1 (b), the links. 9. 0139 T3, acceptance recorded at first sign-in. | `Layout.tsx`, `Login.tsx`, `RequestAccess.tsx`, `Billing.tsx`, `strings.ts`, `notifications.ts`, the access-request routes, `site/` | 0144 T0 (the address testers write to, answered 2026-09-27 in 0133 as `support@ownpace.eu`, and read so in 0144); 0139 T2 (the conditions) for steps 7 to 9 |
| **R2. Cards and hints** | 1. 0141 T1 with 0131 T2 (a), the live-proof record and the *Experimenteel* tag, which the export archive card carries on managed (0148 D10) and 0140 T8 (a) and T9 (a) carry too. 2. 0136 T5, the managed API refuses a typed disk path, with the sentence it says instead (moved here with D10). 3. 0148 T9, the export read from a folder in the migration's own Nextcloud or WebDAV files (0148 D11), stacked on step 2. 4. 0148 T3's Apple tag (D7), on both editions. 5. 0148 T2 (a), (b) and (d), no hint to create an app the deployment carries. 6. 0144 T3 (a) and (c), the line beside *Connect with Google* and the grant page's "read-only". 7. 0140 T2 (b), T3 (a), T6 (b) and T7 (b), the consent screens' own lines. 8. 0141 T10 (a), shared mailboxes to Partial. (0148 T3 (a), the hiding, is dropped: D10.) | `front-door-cards.ts`, `FrontDoorChooser.tsx`, `CreateMapping.tsx`, `Setup.tsx`, `provider-setup.ts`, the create route, `microsoft-consent.ts`, `feature-matrix.md`, `apps/api`'s connection and migration routes (0136 T5, 0148 T9), `credential-fields.ts`, `smoke-managed.sh`'s archive steps | none |
| **R3. Guides** | 1. 0148 T6 (a), the renderer's first half. 2. 0148 T1 with T2 (c) and T8 (c), customer guides served and operator material left in `docs/`. 3. 0148 T4 (a) with T8 (a) and (b), the Google, Microsoft, Dropbox, Box and Apple guides in Dutch and English. 4. 0148 T4 (b), the IMAP, JMAP, DAV, Nextcloud and Soverin guides. 5. 0148 T5 (a), the checklist profiles. | `Docs.tsx`, `docs/guides/`, the end-user-docs lint, `ci.yml`'s filter | 0148 T0, the reading, after step 4 |
| **R4. Phones and screen readers** | 1. 0145 T1 (a), the phone menu's focus. 2. 0145 T3 (a), each step starts at the top. 3. 0145 T5 (a) with T7 (a), the consent window on the press. 4. 0145 T6 (a) and (b), one language through the consent and the grant. 5. 0145 T4 (a), errors announced. | `Layout.tsx`, `CreateMapping.tsx`, `ProviderConsent.tsx`, the grant and view pages | 0145 T0 (one press on an iPhone) before step 3, pressed 2026-09-28 and recorded in 0145's Status, so step 3 no longer waits; T0's retest comes after it |
| **R5. What a tester reads outside the app** | 1. 0144 T3 (b), the site stops saying "read-only". 2. 0144 T1 (a) with T5 (a) and 0145 T9 (a), the tester guide's short form. 3. 0141 T12 (a1), 0145 T10 (a) and 0141 T7 (a), the runbook stages and the Soverin corrections. 4. 0133 T1 (a), passing mail on by hand. | `site/`, the owner test runbook, `docs/managed-bring-up.md` | 0144 T0 (the site copy), 0139 T2 |
| **R6. Roles and row security** | 1. 0137 T7 (a), nobody invited below admin until 0137 T2. 2. 0138 T5 (a) and (b), the documents say where row security holds. 3. 0138 T3 (a) with T4, the tasks lose the owner's connection string, with the guard. Added 2026-09-28, because 0138 T0 (a) puts them before the first invitation: 4. 0138 T1 with T2, after 0138 open question 3. 5. 0138 T3 step 2. Each is proven on the OTA stack before live takes it from a tag. | the team and member routes, `apps/worker`, `packages/ledger`'s stores, `docs/rls-guide.md`, the architecture document | 0138 open question 3 before step 4, and open question 2 for step 5's end state (0137 T0, answered 2026-09-28, no longer waited on) |
| **R7. `ownpace-live` on the reference machine** | 1. 0132 T1, names that follow the project. 2. 0132 T3 (a) with T1f, loopback binds. 3. 0132 T2 (b), roles that follow `.env`. 4. 0132 T6 (b), the hold covers every enqueue. 5. 0146 T6 (a), `node-24` for the tasks. 6. 0146 T2 (a), the version and the build line. 7. 0132 T1g and T6 (a) with 0146 T5 (a), `deploy-live.sh` from a tag. 8. 0132 T3 (b) to (d) and T7, the exposure checks and the gate for live. 9. 0139 T10 (b), the site's second copy. 10. 0143 T9 (a), the rehearsal script. | `deploy/compose/`, `scripts/`, `.github/workflows/`, `trigger.config.ts` | 0146 T0 (the tag); 0132 T1b to T1e are the owner's bring-up |
| **R8. One person's migrations, and the front door** (added 2026-09-28) | 1. 0153 T1 (a) and (d), open as #1315 and #1316; then T1 (b) and (c). 2. 0152 T6 (a), one VAT sentence, with 0152 T0's *migratie* change. 3. 0153 T2, ADR-0050 and the tables, after the owner's acceptance: built beside R, named *person* (`/api/people`, #1332). 4. 0153 T3 with T6's words, Migrations as the landing page, and *Accounts*: the page listing people built beside R (#1341); the landing page, the Dashboard's going and the menu (#1343, stacked on it); the menu's count (#1346, stacked on #1343). 5. 0154 T1 (a) and T2, the stage table and the totals. 6. 0153 T4 with T7, *Start a migration*. 7. 0153 T5 with 0154 T1 (b)–(d), T4 and T6, the person's page: its first slice, with T4's person half, built beside R (#1353). 8. 0154 T3, T5 and T8. 9. 0152 T1, T2, T9, T3 and T4, the site's first screen. 10. 0152 T5 and T8, the *Leaving…* pages and linked claims. 11. 0152 T6 (b)–(g) and T7, pricing and the calculator, after the ADR-0014 amendment and 0111's yearly invoicing. 12. 0153 T8, and the four-step wizard's retirement. | `site/`, `CreateMapping.tsx`, `Mappings.tsx`, `MappingDetail.tsx`, `Layout.tsx`, `strings.ts`, `GLOSSARY.md`, `packages/managed/migrations`, `prices.mjs` | 0152 T0 (every sentence), ADR-0050 before step 3 (accepted 2026-09-28, #1327), the ADR-0014 amendment before step 11, 0154 T7's answer (given 2026-09-28: one email per person) |
| **M1. Removal fails closed** | 1. 0149 T2 with T1, in the engines. 2. 0149 T3. 3. 0149 T4, beside 1 and 2. 4. 0149 T5, beside them. 5. 0141 T8 (c), the nightly's legs on targets we do not run. | the DAV and JMAP writers, `dav-remove.ts`, `domain-sync.ts`, `apply-deletion.ts`, `verification.ts`, `imapflow-source.ts`, ADR-0024 | none |
| **M2. A host we are asked to reach** | 1. 0136 T1 (a), internal addresses refused after DNS. 2. 0136 T2, the operator's allowlist. 3. 0136 T3 (a), a probe answer that says what happened (after 0129 T1). 4. 0136 T1 (b), the bring-up checks Docker's ranges. 5. 0136 T6 (a), guards and mutation runs. | `packages/connectors`, `probe-connection.ts`, the bring-up scripts | none |
| **M3. What is kept, and what is removed** | 1. 0139 T6 (b), deleting a migration revokes its credential. 2. 0139 T6 (a), a declined request deleted after 30 days. 3. 0139 T7 (a), `operator.sh close`. 4. 0139 T6 (d) and 0134 T1 (c), the task runner's stores. 5. 0134 T3, what a lost machine costs. 6. 0139 T8 (a) and T9, the breach procedure and `SECURITY.md`. 7. 0139 T7 (b), after 0135 T8. | the access-request and retention jobs, `scripts/operator.sh`, `docs/` | 0139 T0 and T1 for the texts |
| **M4. A box with a known size, and alerts** | 1. 0143 T3a, the JMAP file refusal. 2. 0143 T4 (a), a file no pass can carry refused up front. 3. 0143 T2a, a cap on migrations. 4. 0143 T5, every data type gets a turn. 5. 0142 T2 (a), a tick that says it ran. 6. 0143 T1, every task names its machine. 7. 0142 T1, the status page tells the owner. 8. 0142 T6 with 0143 T2d (a), the incident runbook. | `apps/worker`, `packages/scheduler`, the JMAP file target, the API's ready routes, the status page's config | 0143 T0 (a) (the machine preset) before step 6; 0142 T0 before step 7 |
| **M5. Mail that reaches a tester** | 1. 0133 T2 (c), `requireTLS` with a login. 2. 0133 T3 (b) and (c), Mailpit only with the demo, and a note on `.invalid` addresses. 3. 0133 T2 (b), the identity provider's relay. 4. 0133 T5, after 0139 T1. | the API's mail transport, the bring-up scripts, `setup-zitadel.sh` | 0133 T0 (the relay) |
| **M6. What Microsoft is asked, said truthfully** | 1. 0141 T11 (a), the detectors and the permission report. 2. 0141 T14 (a), the gate's readiness rule. | the permission report, the detectors in orchestration, the gate's docs | 0141 T14's N |
| **M7. The front door** | 1. 0135 T1 and T2, organisation registration off and the project check. 2. 0135 T3 (a), the organisation count. 3. 0135 T6 (a), the identity provider's languages. 4. 0135 T7 (a) and (c), the release notes and the weekly pin check. 5. 0135 T5, after 0139 T10. | `setup-zitadel.sh`, `managed.yml`, `.github/workflows/` | none |
| **M8. Dropbox native formats** (added 2026-09-26: 0150 D6, D7, D9) | 1. 0150 T5 with T6 (a), a Paper doc refused by name and parked on its first attempt, and its remedy chosen by source on the Failures page, in its rows and its group panel (D9). 2. 0150 T9's lines in the Dropbox docs and guides, and its feature-matrix row. Before the alpha since 2026-09-28 (0150 D6, amended): 3. 0150 T3, the format per kind, named at listing. 4. 0150 T4, the export. After the alpha: 5. 0150 T7 (a), Paper docs outside the file tree detected. | `dropbox-file-source.ts` and its types, and from step 1 `failure-category.ts`'s comment, `strings.ts` (R1's), `failure-key.ts`, `Failures.tsx` and `FailureGroupPanel.tsx`, and the source kind on the failures payload (`operating-contract.ts`, managed's failures route among `apps/api`'s migration routes (R2's), and the appliance's in `apps/selfhost/src/index.ts`), D9; from step 2 `docs/dropbox-setup.md`, `docs/guides/*/dropbox.md` (R3's `docs/guides/`) and `feature-matrix.md` (R2's); from step 3 also `config.ts`, the create and update routes, `CreateMapping.tsx`, `ExportPolicyPanel.tsx`. From step 1 on, these are files R's groups touch (the out-of-turn rule below) | 0150 open question 1 (T1's evidence) before step 1; 0150 T2's listing of the owner's account before step 3 |

**Group R8 (added 2026-09-28, the owner's word): 0152, 0153 and 0154.** The owner: *"you draft
the workplans and UX/visual image elements we might need or explain in the workplans how/with
what the other session should make those."* The plans and their drawings
(`docs/design/0152-0154/`) come from the session that wrote them. R builds them, because their
files overlap R's:

- `site/` with R5;
- `CreateMapping.tsx` with R2 and R4;
- `strings.ts` with R1.

R8 starts after R2 and R4 have merged, or stacks on them. Two of its steps are already open
from the writing session, #1315 and #1316, and R reviews rather than rebuilds them.

**Split, 2026-09-28 (the owner's word).** Asked whether the writing session or R should build
R8, the owner agreed to split it by file: *"i agree, but do check if not too much overlapping
with the other 2 sessions."* The writing session builds, beside R, the parts that touch no file
R's or M's groups are changing:

- the tiles and the six icons (0153 §5);
- 0154 T1 (a), the stage table in `packages/shared`;
- ADR-0050's draft (0153 T2), which the owner accepted on 2026-09-28 (#1327);
- R8's step 3, T2's tables and API (#1332), taken on at the owner's word *"Take it on"* the same night.
  The owner named them *person* in code (ADR-0050's amendment), because `/moves` is the
  moved-items queue. They add one mount to `apps/api/src/index.ts`, a route file of their own
  and a managed migration. No open pull request of R's or M's changes those files.
- R8's step 4, T3's first half (the Migrations page listing people, #1341), at the owner's word
  *"continue on the rest"*, after the owner answered the four questions it raised (T6 (b)'s
  words, one stage per person, T1 (c), and 0154 T7). It changes `Mappings.tsx`,
  `CreateMapping.tsx`, `ConfirmMapping.tsx`, `strings.ts`, `GLOSSARY.md` and
  `test/ui/managed-ui.ui.test.ts`. No open pull request of R's or M's changes those files.
  T3's second half (#1343), stacked on it, also changes `Layout.tsx`, `AppRoutes.tsx`, `Decisions.tsx`,
  `Setup.tsx`, `Docs.tsx`, the three sign-in doors, and deletes `Dashboard.tsx`; none is in an
  open pull request of R's or M's either.
- At the owner's word on 2026-09-29 (*"Yes, but check first if it did not already land during
  tonight"*), four more:
  - R8's step 6, 0153 T4 with T7, *Start a migration*;
  - the rest of step 7, the person's page;
  - the draft of the ADR-0014 amendment that step 11 waits on;
  - the legal texts' *migratie*, 0139's texts, for the lawyer's pass.

  Checked on `main` at `5f74ebc`: T4 and T7 are still proposed, ADR-0014 has no amendment for
  the new prices, and the Dutch legal texts say *verhuizing* 85 times. No branch or open pull
  request of R's or M's changes them. R's open #1362 changes `site/legal/privacy.md` and
  `privacy.nl.md` beside the legal texts' change; whichever merges second keeps both.

R builds the rest in the order above. 0154 T2's totals stay with R, because they change
`apps/api`'s migration routes, which are R2's.

**2026-10-03, the owner's word: the writing session takes the rest of R8.** Step 12's first half,
0153 T8, was built out of turn and merged at the owner's *"If you don't see PRs from session R on
what you already build (like 1415), then you proceed: you where first"* (#1415). Asked whether to
take on the wizard's retirement and 0154's progress work next, the owner answered *"Take on
both"*. So the writing session builds R8's steps 5 (0154 T2), 7's remainder (0154 T1 (b) to (d),
T4 and T6), 8 (0154 T3, T5 and T8, with T7) and 12's second half (the four-step wizard's
retirement). No pull request of R's or M's was open when the work began (`main` at `cd9a75e`).

**Rules for both sessions.**

- **A task's pull request** carries its guard, updates its plan's Status block, and names its
  group and step in its description. Once 0147 T1 has landed, it also runs
  `node scripts/workplan-index.mjs --write`.
- **Out of turn.** A group of the other session is not started without the owner's word. A task
  that turns out to touch a file the other session is changing waits for that pull request, or is
  rebased on it, and the description says which.
- **A group whose owner step is missing** goes on with the steps that do not need it, and the
  pull request says what waits.
- **0147 T3 (a)**, the dated notes on 0008 and 0026, is R's and goes with 0147 T1's pull request.

## Open questions

1. **The end of the alpha (T4).** (a) everything ends, which is recommended; (b) everything
   carries on under new conditions; or (c) each tester chooses, with (a) for anyone who does not
   answer. **Answered 2026-09-28: (b)**, *"End of aplha: we continue, perhapse move off [the machine]
   to other hoster."* ("aplha" is read as "alpha", "perhapse" as "perhaps", and "[the machine]" is the
   reference machine, as in D3.) So everything carries on under new conditions, and the service
   may move to another host.
2. **Is the nightly managed gate paused during the alpha?** *Answered 2026-09-24, by D3: no.* The
   gate, scheduled for 03:30 UTC (`cron: '30 3 * * *'`), keeps rebuilding and seeding the OTA
   stack `--with-demo`, and testers are on `ownpace-live`, which CI never touches. 0132's earlier
   options for its T1, pausing the gate for the alpha's weeks among them, are superseded.
   `ownpace-live` is deployed by hand from a tag (0132 T1g, 0146).
3. **Does a tester who names a source wait for that source's live proof (0141, W11)?** This is
   also 0141's open question 1, and one answer serves both plans. The request's *"What are you
   moving?"* tells the owner which sources a person needs before the owner grants, so the answer
   applies per source. (a) No: the label is the answer for every source (D6). (b) Yes, where the
   proof is one sitting on the owner's own accounts: the Microsoft 365 account (0141 T2), Dropbox
   (T3's first half), Apple (T4), Google Tasks (T5) and Soverin as a target (T7). The label alone
   carries Box, a second Google account and whole-domain delegation, whose proofs need a tester or
   a Workspace (0141 T3, T6). The two plans recommend differently. This plan recommends (a), with
   one exception worth weighing. The Microsoft 365 account's calendar face fetches each event from
   `…/events/{id}/$value` with an iCalendar preference header (`graph-calendar-source.ts`), and
   0059 T5 records that nobody has confirmed Graph serves that combination. If it does not, the
   face needs rebuilding, not fixing. 0141 recommends (b), because each of those proofs is one
   sitting, and the calendar may need a rebuild rather than a fix.
   **Answered 2026-11-08: (a), with one exception**, as this plan recommended, on the owner's
   *"Build the recommended for alpha 7."* A tester who names a source does not wait for that
   source's live proof: the experimental label answers it. The exception is Microsoft 365
   calendars: their fetch of an event as iCalendar is unconfirmed (0059 T5), so a tester who
   names them waits for the owner's own Microsoft 365 sitting (0141 T2), which starts with the
   calendar. 0141's open question 1 takes the same answer.
4. **The export archive card on managed:** keep it with an "Appliance only" tag and disabled (T2's
   proposal), or hide it on managed? 0136 open question 3 is the same question: 0136 T5 makes the
   managed API refuse the disk path and advises hiding the card. One answer serves both plans.
   *Answered 2026-09-24, by 0148 D3: hide.* The owner: *"cards that cant work: hide on manged"*.
   0148 T3 is to hide the card on managed; it returns when an upload or relay path exists (0148's
   parked trigger). *Answered again 2026-09-24, by 0148 D10: label.* The owner: *"Hide the archive
   card on manage: I don't want them hidden. I want labelled as 'expirimental'."* The card stays,
   with T2's tag, and 0136 T5 refuses the disk path on managed.
5. **Target cards:** should T2's label also go on targets? Soverin has no recorded live run as a
   target: 0105 T3's supervised run still waits for the owner, and 0141 T7 plans it, on the OTA
   stack. JMAP contacts and files have integration tests and no nightly leg: 0031 T2 says JMAP
   contacts are *"Not yet in the nightly e2e"*, and 0141 §1 found that the only e2e fixture that
   uses `jmap` maps mail. 0141 T8 (a) proposes the legs that map contacts and files to `jmap` in
   the appliance nightly. Until this is answered, the owner's grant is the only gate in front of a
   target card (0141 §1).
6. **Invitations inside a tester's organisation.** The owner is the gate for organisations (D2),
   but an owner or admin of one can invite anyone by email address, and that person gets in
   without the queue (§1). (a) Keep invitations during the alpha, limited to owner and admin as
   0137 T7 proposes, and let the conditions say that whoever a tester invites is the tester's
   responsibility. (b) Turn invitations off on `ownpace-live`, so that every person passes the
   queue. (b) matches *"I am the gate for letting people in the test."* more closely; (a) keeps a
   family or a small office able to try the service together. 0137 open question 1 asks the same
   question from the side of roles, with (b) here as its option (d). **Answered 2026-09-28: (a)**,
   through 0137 open question 1, where the owner chose (b): *"6. The Roles (0137 T0): b"*. The
   "6." is the owner's own item number in that message, not this question's. 0137's (b) is its
   (a) with T7: testers are asked to invite nobody and to share progress links with anyone who
   wants to watch; if they invite anyway, the product offers owner and admin only (0137 T7), and
   the tester answers for whom they invite. So invitations are not switched off.
7. **The invoice details card, and the long sentence, on a paid tier during the alpha (T3).**
   With the setting on, a tester on a paid tier reads *"Nothing is charged during the alpha"* and,
   a few cards lower, the amber *"Not provided yet. Invoices cannot be issued until this is filled
   in."* §3 keeps the form as it is because *"the alpha asks nobody to fill it in"*, and on that
   page the notice does ask. (a) Leave it, as §3 says today. (b) Treat the alpha as 0109 T8 treats
   the free tier: when `isAlpha()`, show `billing.party.notNeeded` (*"Not needed while your tier is
   free: nothing is invoiced."*), or an alpha variant of it, in place of the amber notice; the form stays. The T3 build
   points to (b). Separately: the Billing line's second sentence is eighteen words, over the copy
   budget, and is kept verbatim on the authority of §3's Decided text. (a) Keep it verbatim, which
   is how it is built; or (b) keep *"it is not a bill"* on screen and move the explanation into a
   fold. *Answered 2026-09-24: (b) for the card, with the free tier's text verbatim, and the same
   text in place of the second sentence.* The owner: *"Billing: show the free tier's 'not needed'
   text instead, also in the seconde sentence"*; asked which wording, the owner chose the free
   tier's text verbatim.
