# Workplan 0186 — The credentials' key changed, and no credential lost

> **In one line:** The stored credentials' version byte made a dispatcher, a second format written under a key it names, and the key rotated on live and the OTA stack with every row proven moved before the old key goes (ADR-0037 decision 4; 0185 T4; alpha.32).

## Status — 2026-12-25 (update this block at the end of every session)

**2026-12-25, records: the deploy T8 waited for is proven, and the rotation has no day yet.** T8 was
moved to after live's next deploy (the entry of 2026-12-23 below), then planned for 2026-12-25 and
of alpha.40 or alpha.41. Live left alpha.37 a day earlier, for alpha.44, and took alpha.45 that
evening and alpha.46 on 2026-12-25. alpha.46 was proven that afternoon, and the copy before it is
gone (0132's Status), so no deploy's copy stands in the way of `begin`, which takes one of its own.
The day is the owner's to name. If another deploy comes first, the rotation waits until that one is
proven, as it did for this one: `begin` refuses a copy that is older than its own start.

**2026-12-23, later: `begin` takes a copy of its own or none, and `check` asks something that
lasts.** Both are in `rotate-secret-key.sh`, and both matter to T8.

- **`begin` went on with a deploy's kept copy.** It refused only when `copy-before-update.sh take`
  failed, and `take` keeps a copy whose update is not proven, takes no second one, and exits 0. So
  the way back for a lost key could be the databases from before the last deploy: restoring them
  would undo that update, and everything done since, as well. The entry below says that `begin`
  takes its own copy once the deploy's is gone; now it holds to that. It reads the copy's note after
  the take, and refuses a copy older than its own start, in a dry run too. It says how that copy
  goes: a deploy's once its update is proven or after day 6, and one an earlier `begin` left, which
  no update proves, when it is removed by hand.
- **`check` read a line that wears out.** It looked for `credentials keys: …`, which the api and the
  worker each log once, at start, in a log that is capped (`managed.yml`, `x-logging`). `retire`
  comes days after `begin`, and `begin` and `retire` both ask `check`'s question first, so on a
  stack that had run for some days each of the three could refuse with nothing wrong. It now asks
  Docker which two values the running containers were started with, and compares their ids with
  `.env`'s. It prints ids, never a value, and names a value that is no key without printing it.
- **Proved.** `scripts/rotate-secret-key.unit.test.ts`, 34 cases: with the start line gone from the
  log, 26 of them failed before the change. The copy's cases run the real `copy-before-update.sh`.
- The tester guide names the copy a rotation takes (0134's Status).

**2026-12-23: T8 moves to after live's next deploy (the owner).** Asked whether live's rotation
runs after alpha.40's deploy, the owner answered *"4: yes, after"* (item 4 of a numbered list,
2026-12-23). Live's deploy from alpha.37 is planned for 2026-12-25, of alpha.40 or of alpha.41 in
its place (0132). `begin` takes its own copy, the way back if the new key is lost, once the copy
before that deploy is gone: `copy-before-update.sh take` keeps one copy and refuses a second.
`retire` waits until begin's copy is gone, removed by the operator once a pass under the new key
has succeeded or by the daily duties after day 6 (the runbook's step 9). The copy before alpha.33
plays no part any more: it expires on 2026-12-25.

**2026-12-20: T7 done, the rotation rehearsed on the OTA stack.** The owner ran the rehearsal from
the OTA stack's own checkout, pasting a sheet's checked blocks one at a time, the day after
alpha.33's tag, as decided on 2026-12-19 (item 8). Times are UTC. No key and no key's id is
recorded here.
- **Before.** E2E (managed) #699 on `main` at `3166e9a9` passed at 07:16, and `main` stayed there
  until the rehearsal's last run. The CI runner was off whenever `begin`, `retire` or a bring-up
  ran, since an E2E (managed) run copies the persisted `.env` in at its start and back at its Fill
  step. The checkout the bring-up builds from was moved to the commit the stack ran, from a release
  four weeks older, which had no `rotate-secret-key.sh`.
- **The rows before:** 91 stored credentials, all in `connection.secret_ref`, all readable: 5 in
  format 2 under the current key and 86 in format 1. The other three columns held no rows.
  `check-env-agreement.sh` found nothing ambiguous.
- **The hold** from 07:33:01 to 08:42:06, with no pass in flight. `begin --dry-run`, then `begin`:
  a new key made on the machine, the old one held as the previous, in one write through the link
  to the persisted `.env`; no copy, as on every stack but live. `.env` was copied off the machine
  before and after.
- **The bring-up, then `check`:** the api and the worker both held the new key and the old one.
  `operator.sh secrets rotate`: 91 rows moved, none already under the new key, none changed
  underneath, none unreadable. `operator.sh secrets`: all 91 in format 2 under the new key, none
  under the previous key, none in format 1, all 91 decrypting.
- **Run A**, E2E (managed) #700 on `main`, with both keys held: green, 08:42 to 08:49. After it, the
  same 91 rows, the same proof.
- **`retire`:** the previous key emptied in `.env`, after its dry run found no row needing it and
  no copy; the bring-up; `check`: both processes with the new key alone.
- **Run B**, E2E (managed) #701 on `main`, with the new key alone: green, 09:01 to 09:07. After it,
  all 91 rows readable and in format 2 under the new key, `previous=none`. The owner then removed
  the old key from every copy of the OTA stack's `.env` kept off the machine.
- **Found on the way:** `check-env-agreement.sh` named in remedies without the file it needs, and
  its `--fix` replacing a linked `.env` with a plain file (#2430).
- **T8** is live's rotation, a day after alpha.33's deploy on live is proven. Its `begin` keeps the
  copy before alpha.33 as the way back, and its `retire` waits until that copy is gone: the daily
  duties delete it on 2026-12-26.

**2026-12-19, later: the checker's remedy names the file, and its `--fix` follows a linked
`.env`.** Found while preparing T7's sheet, on the path an operator takes when
`rotate-secret-key.sh check` says the api and the worker hold different keys.
- **The remedy named no file.** `check-env-agreement.sh` takes the file as its argument, and
  without one it prints its usage and exits 64. Every place that sent an operator to it left the
  file out: `rotate-secret-key.sh`'s `--help` and five of its messages, the runbook's *Rotating
  the credentials key* (step 5 and its table) and §8's table here. Each now names it as the
  scripts run, from the checkout root:
  `./deploy/compose/check-env-agreement.sh deploy/compose/.env`, with `--fix` before the file
  where it fixes.
- **`--fix` replaced a linked `.env` with a plain file.** It made its working copy beside the path
  it was given and renamed it over that path. On the OTA stack `deploy/compose/.env` is a link to
  `~/.persistent/<project>/.env`, the file the nightly gate restores, so `--fix` would have left
  the fixed copy in the checkout as a plain file and the persisted file unfixed: two files again,
  which `env-upsert.sh` already avoids. `--fix` now resolves the link as `env-upsert.sh` does,
  refuses with 64 a link it cannot resolve, puts its working copy and backup beside the file the
  link points to, and leaves the link a link.

`scripts/a-value-two-parsers-read-differently.unit.test.ts` gains four cases: `--fix` given a link
(the link still a link to the same file, the value single-quoted in that file, the backup beside
it, nothing new beside the link); a link through a missing directory refused with 64 and nothing
written; and every instruction to run the checker naming the file, in what a compose script prints
or runs (`--help` included) and in the runbook. All four failed on the code before the change; the
missing directory was already refused with 64 there, as *not found*, so that case failed on its
message alone. All 38 cases pass after it. T7 and T8 are unchanged, and still the operator's.

**2026-12-19: the owner's answers on T7, T8 and the breach procedure.** Two items of a numbered
list of what blocked work, each with its advice, were put to the owner on 2026-12-19. The owner
answered: *"No wait in accept for now, drop the §4.4 sentence, rest as advised"*. The reply names
neither item, so each takes its advice.

- **Item 8, when T7 and T8 run.** Advice: rehearse the rotation on the OTA stack the day after
  alpha.33 is tagged, then rotate live's key a day after alpha.33's deploy on live is proven.
  Neither had run by 2026-12-18 (the entry of that day below). So:
  - **T7**, §7's steps on the OTA stack: the day after alpha.33's tag, once the stack's nightly
    gate is green (§10).
  - **T8**, live's rotation: a day after alpha.33's deploy on live is proven, and after T7.

  alpha.33 is not tagged on 2026-12-19, so neither has a date yet: each takes its day from its
  event. Decision 5 holds as it was: the rotation is a step of its own, never in a deploy's
  window, and rehearsed on the OTA stack first. Both stay the operator's.
- **Item 9, the breach procedure's step 5.** `docs/breach-procedure.md`'s *Tell the testers*
  told a tester only of a breach likely to result in a high risk to them, which is what GDPR
  Art. 34 requires. The privacy policy promises more, in both languages (§11, *If a breach
  happens*): *"If a breach of security affects your personal data, we report it to the Autoriteit
  Persoonsgegevens where the law requires that, and we tell you."* The Alpha conditions §4 say
  the same. Advice: make the procedure follow the texts. So step 5 now tells each tester whose
  personal data the breach affects, whatever the risk, and quotes the English promise word for
  word. It names Art. 34, with its exceptions, as the floor, and the texts' promise as what is
  done. Step 3, *Assess*, no longer sends only a high risk to step 5: the risk decides what the
  mail says, not whether it is sent. `docs/incident-runbook.md`, `docs/operator-runbook.md` and
  `SECURITY.md` were read for the same narrower statement, and none has it: the operator
  runbook's *Writing to the testers* already promises a mail after a breach of their data.
  `scripts/a-procedure-that-said-no-rotation.unit.test.ts` gains four cases: the privacy
  policy's promise in both languages, step 5 quoting it and telling whatever the risk, Art. 34
  named as the floor, and step 3. Three of the four failed on the procedure before the change;
  all eight cases passed after it. `site/legal/dpa.md`'s *Open* note under *Incidents* no longer
  says the step that tells a controller is the one for a high risk. Step 5 also tells a family
  member who gave access on a grant link, since Ownpace holds that access and their account's
  address (privacy §4.6). The guard gains two cases for these, the DPA's note and the family
  member; both failed on the documents before the change, and all ten cases pass after it.

**2026-12-18: the breach procedure says the key has a rotation.** `docs/breach-procedure.md`'s
*Keys* section still quoted `SECURITY.md` as saying the stored credentials have no rotation, two
releases after T9 changed `SECURITY.md` and the runbook; a read of the documents against each other
found it. An operator following it would have sent every tester to their provider for a leaked
key that the runbook's own steps answer. The section now says what a leak asks for by what may
have been read: the key alone (rotate, by *Rotating the credentials key* or its *In an emergency*
steps; no tester acts), the key and the stored values together (every credential is treated as
read and withdrawn at its provider; a rotation does not undo that), and a stack on a release before
alpha.32 (no rotation). `scripts/a-procedure-that-said-no-rotation.unit.test.ts` holds the two
documents together; three of its four cases failed before the change. T7 and T8 are unchanged,
and still the operator's.

**2026-12-08: T1 to T6 and T9 merged for alpha.32; T7 and T8 are the operator's, after its
deploy.** Times are UTC.
- **T1, T2 and T4** merged at 09:44:23 as #2368 (`0490e85f`). On its head `a25df178`, each green
  on its first attempt: E2E (self-hosted) on Postgres, run 48028082996 (#713), and on PGlite, run
  48029682061 (#714); then, last, E2E (managed), run 48031133151 (#675).
- **T3, T5, T6 and T9** merged at 10:12:22 as #2369 (`a8918a95`). Its branch was built on
  #2368's, and taking `main` in after #2368's squash changed no file. On its head `a35d4e65`,
  each green on its first attempt: E2E (self-hosted) on Postgres, run 48032565562 (#715), and on
  PGlite, run 48034325623 (#716); then E2E (managed), run 48035923169 (#676). No E2E lane rotates
  a key (§4): the rotation's proof is `every-row-onto-the-current-key.integration.test.ts`, as the
  entry below says.
- **On `main` at `133ea22e`**, which holds both, the scheduled runs were green: the PGlite night,
  run 48058105830 (#719), from 12:17, and E2E (managed), run 48084956930 (#677), from 14:44, the
  managed lane's first scheduled run on code that writes format 2.
- **Left:** T7, the rehearsal on the OTA stack after alpha.32's deploy, and T8, live's rotation a
  day after that deploy is proven, both the operator's (Decision 5).

**2026-12-08, later: T3, T5, T6 and T9 built; not merged.** On branch
`claude/ownpace-public-readiness-y7orc6-a32-key-rotation`, a draft pull request onto T1's branch,
to move to `main` after it. **T3:** `operator.sh secrets rotate` (`secret-rotation.ts`): per
column of `SECRET_SITES`, ids in batches of 100, one transaction per row, `SELECT … FOR UPDATE`,
a row already format 2 under the current key left as it is, otherwise decrypted through the
dispatcher and written as format 2 under the current key by an UPDATE comparing the value read;
text stays a JSON string, the jsonb column a bare envelope or its wrapper; a row no key reads left
and listed with its verdict. Ctrl-C stops after the row in hand; run again, it carries on. Counts,
ids and labels only; exit 1 while a readable row is left behind. `readSecretAt` has a verdict of
its own for a later format, `later-format`, which `secretSummary` no longer calls corruption.
**T5:** `rotate-secret-key.sh` `begin`, `check`, `retire`, each with `--dry-run`, and `retire
--give-up-the-copy`, as §6 and §7 write them; it reads `operator.sh secrets`'s new last line,
`secrets-proof: …` (counts and key ids), and the api's and the worker's start lines; on live
`begin` takes the copy (`copy-before-update.sh take <the running tag>`), and the OTA stack keeps
none. `deploy-live.sh --dry-run` calls a move of `secrets.ts`'s `VERSION` one-way, either way
round. **T6:** the deploy sheet (`docs/managed-bring-up.md`, *alpha.32: stored credentials in
format 2, one-way*), the runbook (*Rotating the credentials key*), `docs/cryptography.md`,
SECURITY.md, both `.env.example`s, both module headers, ADR-0037's amendment of 2026-12-08 and
its operative bullets. **T9:** the appliance's key places in ADR-0037's amendment and operative
section, `docs/selfhost-quickstart.md` and `docs/windows-appliance-runbook.md`; nothing built.
**Proved:** every new test seen failing first; the end-to-end proof is
`every-row-onto-the-current-key.integration.test.ts` on a throwaway database made by the test
(the shared migration chain, which holds every encrypted column, on `scripts/local-pg.sh`'s PostgreSQL here): all four
columns mixing format 1 and format 2 under two generated keys, a row no key reads and a later
format, the job stopped after seven rows and run again, every count at zero for the previous key
and format 1, every credential still read, and a Cirrux refresh racing the job both ways round;
without `FOR UPDATE` and the compare it fails (the refresh's successor overwritten). Unit:
`rotate-secret-key.unit.test.ts` (24, with two mutations seen caught), the deploy suite's three
new cases, `redact-evidence`'s previous key. **One deviation:** `copy-before-update.sh delete`
counts deploys, not rotations, so the copy `begin` takes goes after day 6, or sooner by hand; the
runbook says so. **Left:** T7 and T8, the operator's.

**2026-12-08, T1, T2 and T4 built; not merged.** On branch
`claude/ownpace-public-readiness-y7orc6-a32-key-format-2`, a draft pull request onto this plan's
branch, to move to `main` once this plan's own pull request merges. **T1:** `secrets.ts`'s version
byte dispatches: format 1 reads under the current key, then the previous one; every write is format
2, `{"v":2,"k","n","t","c"}`, with `k` the key's id as §3 defines it (label `ownpace credentials
key id`), no associated data; format 2 reads under the key `k` names and no other; *"Key not held:
written under key `<k>`, which this deployment does not hold."* and *"This credential was written in
format 3, which this release does not read. A later release wrote it."* are each their own refusal.
`k` is printed only once it is 16 hex characters, never as the blob gave it. JSON's own parse error,
which quotes the start of its input, is no longer passed on, in `parseEncryptedSecret` and in
`SecretStore.decryptCredentials` (whose input there is the plaintext). `secret-readability.ts` reads
*Key not held* as `wrong-key`, and reads the legacy column's `{encrypted, encryptedAt}` wrapper as
`SecretStore` does. The two module headers say what is true. **T2:** `SECRET_ENCRYPTION_KEY_PREVIOUS`
read and validated beside the current key; refused when equal (by id, in either encoding) and when
only it is set; the api and the worker log `credentials keys: current <id>, previous <id|none>` at
start, and the worker refuses in its one line what the api refuses; `managed.yml` passes it to both
as `${SECRET_ENCRYPTION_KEY_PREVIOUS:-}`; both `.env.example`s name it; `check-env-agreement.sh`
names it in its refusal. **T4:** `operator.sh secrets` says the key ids it holds, per column the rows
by format and key id from the blobs alone (the current key, the previous key, a key not held, format
1, a later format, not an envelope), and how many rows only the previous key reads. The guard on
`SECRET_SITES`, in a unit test over both migration chains and in the integration test against
`information_schema`, found `person_link.secret_hash` (managed migration 0034), a hash, in neither
list; it is in `NOT_A_DECRYPTABLE_SECRET` now. **Proved:** every new test seen failing on the old
code first; the unit suites of `packages/core`, `packages/orchestration`, `apps/api`, `apps/worker`
and `scripts/`; the integration tests of `secret-readability`, `sync-job`, `cirrux-grant-store` and
`a-grant-taken-back-is-read-by-nobody` on `scripts/local-pg.sh`'s database with both chains; lint and
typecheck. **The upgrade gates** (e2e.yml's, windows-payload.yml's upgrade phase,
`scripts/upgrade-drill.sh`) each upgrade the appliance forward, and the appliance stores no
credential, so none has an earlier release read what this build wrote. **Left:** T3, T5, T6 and T9
in a second pull request built from this branch; T7 and T8 the operator's.

**2026-12-07, decided.** The owner answered the seven decisions of §11 on 2026-12-07, in their
words: *"0186: all advised"*. So (a) for each: format 2 written from alpha.32's first start (1); rows
moved by the job and by every ordinary write, never on read (2); one previous key, held during a
rotation only (3); the old key retired once no row and no copy of the databases needs it (4); live's
rotation a step of its own, a day after alpha.32's deploy is proven, rehearsed on the OTA stack first
(5); nothing built for the appliance, its key places written down (6); no associated data in format 2
(7). T1 to T6 and T9 are built for alpha.32; T7 and T8 are the operator's steps after its deploy.

**2026-12-07, later: corrected on review.** No E2E lane rotates a key: the end-to-end proof is
T3's integration test on a throwaway database and T7's rehearsal (§4, §10). The copy before a
rotation is kept at most seven days, sooner if the operator deletes it (§6, decision 4). An
emergency rotation retires early with `retire --give-up-the-copy` (§6, §8, T5). The dry run's
*one-way* is T5's.

**2026-12-07: planned; nothing built.** Choice D of workplan 0185, which the owner put in alpha.32 on
2026-12-06 (*"A, B, C in alpha.31; D in alpha.32"*). This plan reads what exists (§1), names the gap
(§2), designs the change (§3 to §9) and puts seven decisions to the owner (§11). No task starts
before they are answered; the tasks below are sized on the advice.

| Task | State | Note |
|---|---|---|
| T0 This plan | ✅ Written 2026-12-07 | §1 to §11. |
| T1 The dispatcher and format 2 | ✅ **Merged 2026-12-08 at 09:44 UTC** as #2368 (`0490e85f`), for alpha.32 | M. `packages/core/src/secrets.ts`. §3. Draft pull request onto this plan's branch. |
| T2 Two keys from the environment | ✅ **Merged 2026-12-08 at 09:44 UTC** as #2368 (`0490e85f`), for alpha.32 | S. §4. Decision 3. The same pull request. |
| T3 The rotation job | ✅ **Merged 2026-12-08 at 10:12 UTC** as #2369 (`a8918a95`), for alpha.32 | M. `operator.sh secrets rotate`. §5. Decision 2. A second draft pull request, onto T1's. |
| T4 The proof that every row moved | ✅ **Merged 2026-12-08 at 09:44 UTC** as #2368 (`0490e85f`), for alpha.32 | S. `operator.sh secrets`, by format and key, and a guard on the list of columns. §5. The same pull request. |
| T5 The key's scripts | ✅ **Merged 2026-12-08 at 10:12 UTC** as #2369 (`a8918a95`), for alpha.32 | M. `rotate-secret-key.sh`: begin, check, retire. §4, §6. Decision 4. The second pull request. |
| T6 The papers | ✅ **Merged 2026-12-08 at 10:12 UTC** as #2369 (`a8918a95`), for alpha.32 | S. The deploy sheet, the runbook, `docs/cryptography.md`, SECURITY.md, the two module headers. §7. The second pull request. |
| T7 The rehearsal on the OTA stack | ✅ **Done 2026-12-20** on the OTA stack, the day after alpha.33's tag: 91 stored credentials moved to a new key, runs #700 and #701 green, the old key retired (Status) — *was:* 📋 Decided 2026-12-07: the operator's; scheduled 2026-12-19 for the day after alpha.33's tag | S. §7. Decision 5. The owner, 2026-12-19, item 8, as advised (Status): the day after alpha.33 is tagged, once the stack's nightly gate is green. alpha.33 was tagged on 2026-12-19, and the stack's E2E (managed) run on `main` was green the next morning. |
| T8 Live's rotation | 📋 Decided 2026-12-07: the operator's; **rescheduled 2026-12-23** for after live's deploy of alpha.40, or of alpha.41 in its place, is proven — *was:* scheduled 2026-12-19 for a day after alpha.33's deploy on live is proven; a day after alpha.32's deploy is proven | S, the operator's. §7. Decision 5. The owner, 2026-12-23, item 4: *"4: yes, after"* (Status). Its `begin` takes its own copy once the deploy's copy is gone, and its `retire` waits until begin's copy is gone. *Was:* the owner, 2026-12-19, item 8, as advised: a day after alpha.33's deploy on live is proven, and after T7, with the copy before alpha.33 as the way back; after alpha.32's deploy is proven. |
| T9 The appliance | ✅ **Merged 2026-12-08 at 10:12 UTC** as #2369 (`a8918a95`), for alpha.32: the places written down | S on the advice (the places written down), M otherwise. §4. Decision 6. The second pull request. |

## 1. What exists (read on `main` at `856e04f6`, 2026-12-07)

- **The cipher.** `packages/core/src/secrets.ts`: AES-256-GCM, one 32-byte key read from
  `SECRET_ENCRYPTION_KEY` (64 hex or 44 base64 characters) on every call, a fresh 96-bit nonce, a
  128-bit tag held on both sides (`authTagLength`, 0163 T4). The blob is JSON,
  `{"v":1,"n":…,"t":…,"c":…}`. `decryptSecret` **rejects** any `v` but 1 (*"Unsupported encryption
  version … Key rotation may be required"*). A failed tag is said as *"Authentication failed: …"*,
  and `secret-readability.ts` tells a wrong key from a malformed row by that prefix.
- **The store.** `packages/core/src/secret-store.ts` wraps it: `encryptCredentials` (a record as
  JSON) and `decryptCredentials`, which takes the blob as a string, as an object, or wrapped as
  `{encrypted, encryptedAt}`. Both module headers describe a rotation (*"decrypt with old key
  (version 1), re-encrypt with new key (version 2), update the env var"*) that nothing implements.
- **Where ciphertext lives.** Four columns, the list `SECRET_SITES` in
  `apps/api/src/scripts/secret-readability.ts` arrived at by asking `information_schema`:
  `connection.secret_ref` (text), `connection.encrypted_credentials` (jsonb, legacy: written by
  nothing, still read by `revoke-stored-credentials.ts`), `mailbox_mapping.source_secret_ref`
  (text, migration 0032) and `backup_target.secret_ref` (text). `mapping_link.secret_hash` is a
  hash and is left out on purpose. The managed chain (`packages/managed/migrations`) holds no
  ciphertext. No test ties `SECRET_SITES` to the schema: a fifth column would be missed silently.
- **Who encrypts and decrypts.** Managed only. The api's routes (`connections.ts`,
  `migrations/index.ts`, `grant-ending.ts`, `person-grant-ending.ts`, `person-progress.ts`,
  `withdraw-grant.ts`, `grant-subject.ts`, `operating-routes.ts`), the seed
  (`seed-managed.ts`), and in `packages/orchestration`, which the worker runs:
  `build-deps-from-mapping.ts` (every pass reads its credentials), `revoke-stored-credentials.ts`
  and `cirrux-grant-store.ts`. The worker's CLI `measure-google-sync.ts` and two `scripts/drive-*.ts`
  read the key from their own environment.
- **A pass that writes back** (ADR-0052). Only for Cirrux, whose refresh tokens rotate: under the
  connection row's lock (`SELECT … FOR UPDATE`), the successor encrypted by `SecretStore` and
  stored by an UPDATE that compares the ciphertext it read; a mismatch stores nothing. The
  disconnect and the password replacement (`removeCirruxDriveGrant`, `mergeKeepingTheDriveGrant`)
  take the same lock. A rotation that rewrites rows is a third writer of the same column.
- **The appliance** imports none of it (ADR-0037 fact 2, still true: no `SecretStore`, no
  `secret_ref` in `apps/selfhost/src`). Its credentials are `passwordFromEnv`/`tokenFromEnv`
  references, filled by its `.env` on Linux and by `secrets.cmd` in the data root on Windows,
  which `install-task.ps1` ACLs to the service account. ADR-0037 decision 2's key file for
  Personal is decided and not built; nothing on the appliance would use it yet.
- **Where the key is.** Live and the OTA stack: `deploy/compose/.env` (0600) in each stack's own
  checkout, passed by `managed.yml` to the api (`:?`, required) and the worker (`:-`).
  `ensure-env-secrets.sh` generates it when missing and **refuses to replace** an existing value
  of any kind; it says rotating deliberately is a procedure, which does not exist. The
  `.env.example` says *"Rotating SECRET_ENCRYPTION_KEY strands stored connection credentials —
  re-enter those via the API."* `check-env-agreement.sh` refuses a value two parsers would read
  differently. `redact-evidence.sh` redacts every variable named `*KEY*`.
- **What it cost once.** 2026-09-08: rows older than a key change nobody recorded failed a tenth
  of the reference deployment's runs for hours. `operator.sh secrets` (`secret-readability.ts`)
  was built from that: per column, readable, wrong key or malformed, by row id and label, never a
  value.
- **The copies.** `copy-before-update.sh` keeps live's databases from before an update until the
  update is proven, at most seven days. A copy holds ciphertext under the key of its day.

## 2. The gap

1. The version byte rejects. A blob written by any later format stops every pass that needs it,
   and every one before it.
2. A key can be added but not changed: one variable, one key, and nothing that moves a row.
   Changing the variable is what stranded rows on 2026-09-08.
3. Nothing tells which key wrote a row. `operator.sh secrets` can say *wrong key*, not *the old
   key*, so nothing can prove a rotation finished, and so nothing can say when the old key may go.
4. No procedure, no deploy-sheet step, no script.

## 3. The dispatcher, and format 2

`decryptSecret` reads `v` and hands the blob to that version's reader. A version without one is
refused in a sentence naming it (*"This credential was written in format 3, which this release
does not read. A later release wrote it."*), never tried as another.

| `v` | Shape | Cipher | Which key | Written |
|---|---|---|---|---|
| 1 | `{"v":1,"n","t","c"}` | AES-256-GCM, 96-bit nonce, 128-bit tag | Not named: the current key, then the previous one; GCM's tag tells which | Never again, from the first write of format 2 (decision 1) |
| 2 | `{"v":2,"k","n","t","c"}` | The same | The key whose id is `k`; no other is tried | Every write |

- **Format 2 changes one thing: it names its key.** `k` is the key's id: the first 8 bytes of
  HMAC-SHA-256 under that key of a fixed label, in hex. It is derived, so nobody configures it
  and two processes cannot disagree about it; it says nothing about the key; and it lets SQL
  count rows by key without decrypting one (§5). A later key is format 2 again with another `k`:
  the version byte moves only when the algorithm or the blob's layout does, which is what ADR-0037
  decision 4 asks of it.
- **A key not held** is refused before any decryption, as *"Key not held: written under key
  `<k>`, which this deployment does not hold"*. `secret-readability.ts` reads it as `wrong-key`,
  with the remedy it gives today.
- **v1 tries at most two keys.** A tag that fails under both is *"Authentication failed"* as
  today. Trying a second key costs one GCM pass and leaks nothing: the tag either checks or not.
- **No associated data in format 2** (decision 7): a blob is not bound to its row. Binding it
  would stop a ciphertext being moved to another row by someone who can write the database; it
  is a hardening of its own, with its own one-way step, so a format 3 if ever wanted, and not
  mixed into a key change.
- `parseEncryptedSecret` accepts `k` (a string, 16 hex characters) when `v` is 2 and refuses it
  when `v` is 1. `EncryptedSecret` gains `k?`. `SecretStore` changes nowhere else: every caller
  keeps calling `encryptCredentials` and `decryptCredentials`.

## 4. Where each edition keeps its key or keys

Two variables, read by the env provider, which always wins (ADR-0037 decision 2):

- `SECRET_ENCRYPTION_KEY` — **the current key.** Every write uses it; it reads its own rows.
- `SECRET_ENCRYPTION_KEY_PREVIOUS` — **one previous key**, during a rotation only (decision 3).
  Read, never written with. Empty outside a rotation.

The same key twice is refused at start, by id. A previous key without a current one is refused.
Each process logs at start the ids of the keys it holds, never the keys: the api and the worker
must log the same two ids, and T5's check compares them. *(2026-12-23: the check compares the keys
both containers were started with, which outlast the log line: the Status entry of that day.)*

| Where | Current | Previous, during a rotation | Notes |
|---|---|---|---|
| Live | `SECRET_ENCRYPTION_KEY` in `~/ownpace-live/deploy/compose/.env` | `SECRET_ENCRYPTION_KEY_PREVIOUS`, same file | `managed.yml` passes both to the api and the worker (`:-` for the previous). The operator's copy of `.env` kept off the machine follows each step (§6). |
| The OTA stack | The same names in `~/ownpace-managed/deploy/compose/.env` | The same | Its own keys, never live's. |
| CI's unit and integration lanes | A throwaway key, as today | A second throwaway key, in the integration test that runs a rotation end to end on a throwaway database (T3) | `images.yml`'s all-zero key stays a fixture. |
| The managed E2E lane | Its long-lived stack's own key, from that stack's `.env` | None: no run rotates it | `e2e-managed.yml` leaves its stack *in a state the next run can use*; a run that rotated would rewrite that `.env` every night, leave the operator's copy kept off the machine stale, and collide with T7's rehearsal. |
| The appliance, Linux | Nothing today: no stored credential | — | When the store arrives (ADR-0035's grant links on the appliance), ADR-0037 decision 2's key file: `/data/keys/credentials.key`, 0600, created at first store; the previous key beside it as `credentials.previous.key`, and the env variables above win. |
| The appliance, Windows | Nothing today | — | The same two files in the data root's `keys` directory, ACL'd as `secrets.cmd` is (`icacls /inheritance:r`, the service account and Administrators). |

The appliance gets the dispatcher for free, since it lives in `packages/core`; whether its key
file is built now is decision 6.

## 5. How a rotation runs, and what proves every row moved

**Rows move two ways, and never on read** (decision 2):

1. **Every write** already encrypts under the current key, so a credential entered, a grant
   stored or a Cirrux token refreshed after the key changes is in format 2 under it at once.
2. **A job does the rest:** `operator.sh secrets rotate`, cross-tenant like every operator verb
   (`requireCrossTenantSight`). For each column of `SECRET_SITES`, in batches of 100 by id, one
   transaction per row:
   - `SELECT … FOR UPDATE` on the row, the lock ADR-0052's refresh takes, so a refresh in flight
     stores its successor first and the job then moves that, or waits;
   - skip a row already format 2 under the current key (the job is idempotent and resumable);
   - decrypt through the dispatcher, encrypt under the current key, and write it by an UPDATE
     that compares the ciphertext it read, as ADR-0052 does; a mismatch writes nothing and the row
     is counted *changed underneath, run again*;
   - keep the column's shape: text stays a JSON string, the legacy jsonb column keeps its
     wrapper if it had one;
   - a row neither key reads is left exactly as it is and listed, with `secret-readability`'s
     verdict and remedy.

   It prints counts per column and the ids and labels of what it could not move, and exits
   non-zero while anything readable is left behind. Never a value, never a ciphertext.

Rewriting on read is not done: every read path would gain a write, inside transactions under row
security that today only read, and a pass that fails over a key would fail in the middle of
somebody's migration instead of in the operator's terminal.

**The proof, two halves, both in `operator.sh secrets`:**

- **By SQL, without decrypting:** per column, the rows by format and key id
  (`secret_ref::jsonb->>'v'`, `->>'k'`), said in the ids the processes logged: *format 2 under
  the current key: 41; under the previous key: 0; format 1: 0*. It runs in a second.
- **By decryption,** as today: every row is read, and the summary says how many under which key.

A rotation is finished when the first half says every row is format 2 under the current key,
apart from rows the second half calls unreadable under both keys (lost already, and listed). A
new guard (T4) compares `SECRET_SITES` with `information_schema`, as the list was first made, so
a column added later cannot be skipped by the job or the proof.

## 6. The old key's retirement

The previous key leaves `.env` (`rotate-secret-key.sh retire`) only when all three hold, and the
script checks each and refuses naming which:

1. **No row needs it:** the proof's first half shows no row under its id and no format-1 row the
   current key cannot read.
2. **No copy needs it:** no copy taken before the rotation began remains in
   `copy-before-update`'s directory (live: at most seven days, sooner if the operator deletes the
   copy once the rotation is shown to work). A copy restored without its key restores every credential as unreadable.
3. **The api and the worker run without it,** recreated by the bring-up, and a pass has
   succeeded since.

Then the operator removes it from the copy of `.env` kept off the machine. Until then it is kept
exactly as carefully as the current key. Decision 4 is whether to wait for the copy.

**An emergency rotation** (a key suspected exposed) cannot wait up to seven days for the last
rotation's copy, and `begin` refuses while a previous key is set. So the operator retires early,
by a flag that names what it gives up:
`rotate-secret-key.sh retire --give-up-the-copy`. It still refuses while a row needs the previous
key (condition 1: run the job first), and it skips condition 2 only, saying so: the copy taken at
the last `begin` stays, but its credentials become unreadable, so a restore from it means every
credential in it is entered again. Then `begin` at once, with the exposed key as the previous one.
If the exposed key is the **previous** one, the same flag retires it; if it is the **current**
one, the rotation that follows moves every row off it, and its own `retire` waits for nothing
but the rows.

## 7. Live's deploy sheet

The rotation is **not part of alpha.32's deploy** (decision 5): the deploy proves the dispatcher
reads live's rows, then the rotation is a step of its own, rehearsed first on the OTA stack (T7).

**alpha.32's deploy sheet** says: the dry run says one-way (decision 1, §8); `operator.sh secrets`
before the hold and after the bring-up, both all readable, the second showing format 1 under the
current key for the old rows and format 2 for anything written since; the api's and the worker's
start lines with the same key id.

**The rotation, on live, from `~/ownpace-live`, a day after the deploy is proven:**

1. Copy `.env` off the machine, as before any change to it.
2. Start the hold, wait for the drain.
3. `./deploy/compose/rotate-secret-key.sh begin` — refuses a stack where a previous key is already
   set, or where `operator.sh secrets` finds anything unreadable it was not told to accept; takes
   a copy (`copy-before-update.sh take`); moves the current value to
   `SECRET_ENCRYPTION_KEY_PREVIOUS` and writes a new current one with `env-upsert.sh`; prints
   neither, only the two ids.
4. Copy `.env` off the machine again: it now holds the only copy of the new key.
5. Bring the stack up (the api and the worker are recreated with both keys); check both logged
   the same two ids (`rotate-secret-key.sh check`).
6. `./deploy/compose/operator.sh secrets rotate`, then `./deploy/compose/operator.sh secrets`:
   every row format 2 under the new id.
7. Lift the hold; a pass succeeds (`live-pass-check.sh`).
8. When the copy is gone: `./deploy/compose/rotate-secret-key.sh retire`, the bring-up, and the
   old key out of the copy kept off the machine.

The operator runbook carries the same for the OTA stack, and SECURITY.md and
`docs/cryptography.md` say a rotation exists and how often (on a suspected exposure; otherwise
when the owner chooses).

## 8. Failure, the way back, and what is one-way

| What | Then | The way back |
|---|---|---|
| The job stops halfway (a drop, a restart) | Rows are mixed, both keys held, everything reads | Run it again; it skips what moved |
| A row changed under the job | Nothing written for it, counted | Run it again |
| A row neither key reads | Left as it was, listed with its remedy | The credential is entered again; it was lost before the rotation |
| The api and the worker hold different keys (a parser read `.env` differently) | `check` refuses; a write by one is unreadable by the other | `./deploy/compose/check-env-agreement.sh --fix deploy/compose/.env`, bring-up, `check` |
| The new key is lost while the old one is still held | Rows already moved are unreadable | Restore the copy taken at `begin`; the old key reads it |
| A key is suspected exposed while a previous key is still held | `begin` refuses | `retire --give-up-the-copy` (§6), which gives up the last `begin`'s copy for credentials, then `begin` |
| A key change goes wrong in a way nobody foresaw, before `retire` | — | Swap the two values in `.env`, bring-up, run the job: everything moves back under the old key, in format 2 |

**One-way:**

- **Format 2 itself.** No release before alpha.32 reads it. From alpha.32's first write of a
  credential (decision 1), going back to alpha.31's code without restoring the copy makes that
  credential unreadable. `deploy-live.sh --dry-run` must say so (T5), as it says it for pg-boss's
  schema.
- **`retire`, once the old key is gone from `.env`, the copy off the machine and every copy of the
  databases.** After that, nothing under it is readable again. That is the point of it, and why
  §6 waits for the copy. `retire --give-up-the-copy` makes the same step early, and makes the
  copy taken at the last `begin` unreadable for credentials.

Everything else in a rotation can be undone while the old key is held.

## 9. What never goes in a log

- Neither key, in any process, script, error, test output or evidence file; only its id.
  `redact-evidence.sh` already redacts every `*KEY*` variable, the previous one included; its test
  gains a value for it.
- A plaintext, at any step: the job holds one only between its decrypt and its encrypt, as
  `readSecretAt` does.
- A ciphertext: the job and the proof print counts, ids, labels and verdicts. An error never
  quotes the blob (today's do not; T1 keeps it so, and a test holds it).
- `.env`'s lines: `rotate-secret-key.sh` refuses xtrace as `ensure-env-secrets.sh` does, writes
  through `env-upsert.sh`, and prints neither value.

## 10. The tasks

| Task | Size | What | Proved by |
|---|---|---|---|
| T1 | M | `secrets.ts`: the dispatcher, format 2 with `k`, v1 under two keys, a key not held refused, an unknown version refused. `parseEncryptedSecret` and `secret-readability.ts` read `k` and the new refusal. The two module headers say what is true. | Unit: every row of §3's table, both directions; a blob of format 3 is refused naming it; a tampered `k`; no error carries a blob. |
| T2 | S | The two variables: read, validated, refused when equal or previous-only; the ids logged at start. `managed.yml`, both `.env.example`s, `check-env-agreement.sh`. | Unit; `scripts/` guards. |
| T3 | M | `operator.sh secrets rotate`: §5's job, under the row lock with the compare. | Integration on a real database: a mixed table moved; a Cirrux refresh racing the job (`two-refreshes-one-token`'s pattern); stopped and resumed; all on a throwaway database (Testcontainers) with two throwaway keys. The end-to-end proof is this test and T7's rehearsal by hand; no E2E lane rotates a key (§4). |
| T4 | S | `operator.sh secrets` by format and key id; the guard tying `SECRET_SITES` to `information_schema`. | Unit and integration. |
| T5 | M | `deploy/compose/rotate-secret-key.sh`: `begin`, `check`, `retire`, with §6's refusals; `retire --give-up-the-copy` for an emergency rotation (§6), which skips only the copy's condition and says what it gives up; `--dry-run` for each. `deploy-live.sh --dry-run` says *one-way* for alpha.32. | Unit against a fixture `.env`, as `rotate-db-passwords.unit.test.ts` does. |
| T6 | S | The deploy sheet (§7), the runbook, `docs/cryptography.md`, SECURITY.md, `.env.example`'s rotation paragraph, ADR-0037's amendment log. | `docs` checks. |
| T7 | S | The rehearsal on the OTA stack, §7's steps, after its nightly gate is green. The day after alpha.33's tag (the owner, 2026-12-19, item 8, as advised). | The proof's output in this plan's Status. |
| T8 | S | Live's rotation, the operator's, after live's deploy of alpha.40, or of alpha.41 in its place, is proven (the owner, 2026-12-23, item 4; *was:* a day after alpha.33's deploy on live is proven, and after T7, the owner, 2026-12-19, item 8; alpha.32's). | The same, and a pass. |
| T9 | S | The appliance on the advice: §4's places written into ADR-0037 and the appliance's docs; nothing built. (M if decision 6 is (b): the key-file provider on Linux and Windows.) | `docs` checks; (b): unit on both platforms' permissions. |

## 11. The owner's decisions

1. **When format 2 is first written.**
   (a) By alpha.32, from its first start: every new credential names its key; alpha.32's deploy
   is one-way, and the way back is the copy, as for pg-boss's schema.
   (b) alpha.32 reads format 2 and alpha.33 writes it: alpha.32 stays reversible, and the rotation
   waits a release.
   **Advice: (a).** The copy is already the way back for one-way deploys, and (b) moves D out of
   the alpha it was put in.

2. **How the rows move.**
   (a) A job plus every ordinary write; never on read.
   (b) Also rewritten whenever read.
   (c) On read and write only, no job.
   **Advice: (a).** It is the only one that can be proven finished in one command; (b) adds writes
   to every read path, and (c) never finishes for a credential nobody reads.

3. **How many old keys a deployment holds.**
   (a) One previous key, during a rotation only.
   (b) A list.
   **Advice: (a).** One rotation finishes before the next begins; a list invites keys nobody
   retires.

4. **When the old key is retired.**
   (a) When no row and no copy of the databases needs it (on live: at most seven days, sooner if
   the operator deletes the copy once the rotation is shown to work).
   (b) As soon as no row needs it, giving up a restore from the copy.
   (c) Kept off the machine indefinitely.
   **Advice: (a).** (b) throws away the way back; (c) keeps the exposure a rotation is for.

5. **When live rotates.**
   (a) A step of its own, a day after alpha.32's deploy is proven, rehearsed on the OTA stack
   first.
   (b) In the same window as the deploy.
   **Advice: (a).** Two one-way steps in one window leave one copy as the way back for both.

6. **The appliance.**
   (a) Nothing built in alpha.32: it stores no credential, it reads both formats once it does, and
   the places of its keys are written down (§4).
   (b) Build ADR-0037 decision 2's key file on Linux and Windows now.
   **Advice: (a).** A key file with nothing to encrypt is code to maintain and test for no row.

7. **Binding a credential to its row** (associated data).
   (a) Not in format 2.
   (b) In format 2.
   **Advice: (a).** It answers someone who can already write the database, it is a hardening with
   its own one-way step, and every place that writes a credential would have to be read for it
   first; a format 3 if ever wanted.
