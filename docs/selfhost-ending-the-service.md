# Ending the service on the appliance

You own the disk. Deleting the data is one command and nobody can stop you —
that is what self-hosting means, and this page is not going to pretend
otherwise.

It exists because of the part that **deleting the disk does not do**.

## The one thing to get right

**Revoke before you wipe.** In that order, and the order is not recoverable.

The appliance keeps no credential in its database. Its credentials are in its
environment — `deploy/selfhost/.env`, beside the compose file — and what it
migrates is in the mapping files in `deploy/selfhost/config/`. `forget-me`
reads all three: the database, to know it has the appliance you mean; the
Google refresh tokens in its own environment, which it withdraws at Google; and
the mapping files, whose sources and targets decide what it lists as yours to
remove. So run it with the appliance's environment, with `CONFIG_DIR` set to
the mapping files, and with the appliance's storage (`DATABASE_URL`, or the
PGlite settings in [If the appliance will not start](#if-the-appliance-will-not-start)).

```sh
# 0. This shell gets the appliance's environment, and the mapping files.
set -a; . deploy/selfhost/.env; set +a
export CONFIG_DIR="$PWD/deploy/selfhost/config"

# 1. See what would happen. Nothing is withdrawn.
pnpm --filter @openmig/selfhost forget-me --dry-run

# 2. Withdraw what can be withdrawn, and print what only you can remove.
pnpm --filter @openmig/selfhost forget-me

# 3. Only once step 2 ended in "Done": delete the data.
docker compose -f deploy/selfhost/compose.yml down -v
```

`forget-me` ends in one of three ways. **Done**, exit 0, means it read the
database and no line says `failed`: each credential it found was withdrawn,
held nothing, or is one only you can remove, and that line or its list says
where. You may delete the data. **NOT DONE**, exit 1, means at least one line
says `failed`: that credential may still work, and the line says what to do —
most often a mapping reads a Google token from a variable that is not set where
`forget-me` ran, which step 0 is for. Do what it says and run `forget-me`
again, or remove that access yourself where its list says, before you delete
anything. **WITHOUT THE DATA**, exit 2, means it could not read the database:
its first lines say why, and [If you have already wiped](#if-you-have-already-wiped)
says what comes next. A dry run ends the way a real run would.

### If you have already wiped

Run steps 0 and 2 all the same. `down -v` deletes the database, not
`deploy/selfhost/.env` and not the mapping files, and the Google refresh tokens
in `.env` still work at Google. `forget-me` withdraws each one that is set, as
it does before a wipe; says it could not read the database, and why; lists
what only you can remove from the mapping files, or every provider's page when
those are gone too; and ends WITHOUT THE DATA, or NOT DONE when a line says
`failed`. It never says Done without the database. What the database held is
past reaching, but the appliance keeps its credentials in its environment, not
there. Then remove what the list names, in your own accounts, and delete
`.env`.

A wrong `DATABASE_URL` reads the same as a wiped appliance, so if you have
**not** deleted anything, check the address and run `forget-me` again before
you do.

## What each step actually removes

| | Removed by `down -v` | Removed by `forget-me` | Only you can remove |
|---|---|---|---|
| The ledger — what was copied where | ✅ | | |
| Your credentials, in `deploy/selfhost/.env` | ❌ a file, not a volume | | ✅ delete the file, after `forget-me` |
| Google refresh tokens | | ✅ withdrawn at Google: each of `GOOGLE_MAIL_REFRESH_TOKEN`, `GOOGLE_REFRESH_TOKEN`, `GOOGLE_CALENDAR_REFRESH_TOKEN` and `GOOGLE_CONTACTS_REFRESH_TOKEN` that is set where it runs, before the wipe or after it | ✅ the app under *Third-party apps with account access* |
| Google domain-wide delegation | | ❌ no refresh token to withdraw | ✅ Workspace Admin console |
| Microsoft admin consent | | ❌ no revocation endpoint exists | ✅ Entra console |
| Dropbox app link | | ❌ nothing here calls Dropbox: its call ends one access token, not the link | ✅ connected apps |
| Nextcloud / Proton app passwords | | ❌ nothing to call | ✅ their settings |
| Mail in the **source** | | | never touched, by anything |
| Mail in the **target** | | | it is yours, in your system |

The last two rows are the same guarantee the managed service makes: we forget
our record of a migration, we do not reach into either mailbox. Deleting the
appliance does not delete the mail it moved — that mail is in your own account
and stays there.

## Why there is no "close account" flow here

The managed service stages an erasure: close, a window in which to change your
mind, then a purge that leaves a receipt. Three quarters of that does not
transfer, and building it anyway would be theatre:

- **the window** exists so a mistaken click can be caught. You have root. We
  cannot withhold permission you already have;
- **the receipt** is evidence *we* produce for a customer. Here you are both.
  A receipt we generate proves nothing to you that you did not already know;
- **invoice retention** is a tax obligation on us as a processor. Yours is
  yours, and it is not ours to guess at.

What genuinely transfers is the credential problem, and that is what
`forget-me` is. The rest is a command you already have.

## If the appliance will not start

`forget-me` reads the database directly and does not need the server running.
Point it at the same storage the appliance uses, in the shell that step 0 above
gave the appliance's environment and `CONFIG_DIR`:

```sh
# Postgres
DATABASE_URL=postgres://... pnpm --filter @openmig/selfhost forget-me

# PGlite
SELFHOST_PERSISTENCE=pglite SELFHOST_PGLITE_DIR=/data/state/pglite \
  pnpm --filter @openmig/selfhost forget-me
```

`/data/state/pglite` is where the image and `compose.pglite.yml` keep PGlite's
database, inside the state volume. If you run `forget-me` outside the
container, point `SELFHOST_PGLITE_DIR` at wherever that directory is on your
machine. A directory with no database in it reads as a wiped appliance, and so
does one that is not there at all, nor the directory it would be in (after
`down -v`, say): `forget-me` says there is no database there, makes none, and
ends WITHOUT THE DATA, the same as a wrong `DATABASE_URL` below.

From 0.2.0-alpha.28, whose PGlite is PostgreSQL 19, `forget-me` takes the
database's lock before it looks, so it refuses while the appliance runs. A
PostgreSQL 18 directory, which the appliance of this release carries over at
its first start, it does not read: it withdraws the Google tokens in its own
environment, ends NOT DONE, and says the way on: the `forget-me` of the
release before (0.2.0-alpha.27 or older, from a checkout of its tag), which
reads that database, or one start of this release's appliance and `forget-me`
again. Beside a missing database, a kept `pglite.postgresql-18-…` directory or
a `pglite.carry-over` work area means that move stopped half way: the same
ending, and one start of this release's appliance finishes it.

A wrong `DATABASE_URL` looks exactly like an already-wiped appliance — neither
has an organisation in it for `forget-me` to read — so its WITHOUT THE DATA
ending names that possibility too. If you see it and you have **not** deleted
anything yet, check the address before you believe the bad news, and run it
again before you delete anything. A database that answers with an error, such
as a wrong password, or a PGlite directory whose database will not open, is
not a wiped appliance: `forget-me` stops there, before anything is withdrawn,
and says why.

## On the Windows appliance

The Windows appliance keeps the same three things under its data root,
`C:\ProgramData\OpenMigrate` unless `install-task.ps1` was given another
`-DataRoot`: its environment in `config\secrets.cmd`, its mapping files in
`config`, and its database in `pglite`. The zip holds the appliance, not
`forget-me`, so run it from a checkout of this repository with Node and pnpm
installed and `pnpm install` done, in an elevated `cmd` (`secrets.cmd` is
readable by administrators and the appliance's account alone), after stopping
the appliance's task, so its database is not open in two processes at once:

```bat
REM 0. This shell gets the appliance's environment, mapping files and database.
call C:\ProgramData\OpenMigrate\config\secrets.cmd
set CONFIG_DIR=C:\ProgramData\OpenMigrate\config
set SELFHOST_PERSISTENCE=pglite
set SELFHOST_PGLITE_DIR=C:\ProgramData\OpenMigrate\pglite

REM 1. and 2., as above.
pnpm --filter @openmig/selfhost forget-me --dry-run
pnpm --filter @openmig/selfhost forget-me
```

`uninstall-task.cmd -IncludeData` is this appliance's `down -v`, and it goes
further: it deletes the whole data root, `secrets.cmd` with it. After it no
token is left on the machine for `forget-me` to withdraw, and each still works
at Google until you remove the app at https://myaccount.google.com/permissions.
So run `forget-me` first.
