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
remove.

It comes with the appliance, from 0.2.0-alpha.43 on, and runs as the appliance
does, with the same settings. There is nothing to install and nothing to set.
Run the steps in the folder you start the appliance from.

**The standard appliance, with its PostgreSQL:**

```sh
# 1. Stop the appliance. Nothing is deleted, and its database stays up.
docker compose -f deploy/selfhost/compose.yml stop app

# 2. See what would happen. Nothing is withdrawn.
docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs --dry-run

# 3. Withdraw what can be withdrawn, and print what only you can remove.
docker compose -f deploy/selfhost/compose.yml run --rm app forget-me.mjs

# 4. Only once step 3 ended in "Done": delete the data.
docker compose -f deploy/selfhost/compose.yml down -v
```

**The appliance without a database server (PGlite)** needs its second compose
file in every step. Without it, step 2 looks in a new and empty database:

```sh
# 1. Stop the appliance. Nothing is deleted.
docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml stop app

# 2. See what would happen. Nothing is withdrawn.
docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml run --rm app forget-me.mjs --dry-run

# 3. Withdraw what can be withdrawn, and print what only you can remove.
docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml run --rm app forget-me.mjs

# 4. Only once step 3 ended in "Done": delete the data.
docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml down -v
```

If you use a compose file of your own beside these, or a project name (`-p`),
give it in every step too. The Windows appliance has
[its own steps](#on-the-windows-appliance), and so has
[a checkout](#from-a-checkout).

Changed your mind after step 2? `start app` in place of `stop app` starts the
appliance as it was. After step 3 it starts too, but a Google token that was
withdrawn is gone, and a mapping that reads Google needs a new one.

If step 2 answers `Cannot find module '/app/forget-me.mjs'`, the appliance is
from before 0.2.0-alpha.43, and nothing has happened. Upgrade it first
([Upgrades](./selfhost-quickstart.md#upgrades)), and begin again at step 1.

`forget-me` ends in one of three ways. **Done**, exit 0, means it read the
database and no line says `failed`: each credential it found was withdrawn,
held nothing, or is one only you can remove, and that line or its list says
where. You may delete the data. **NOT DONE**, exit 1, means at least one line
says `failed`: that credential may still work, and the line says what to do —
most often a mapping reads a Google token from a variable that is not set in
`.env`. Do what it says and run `forget-me` again, or remove that access
yourself where its list says, before you delete anything. **WITHOUT THE DATA**,
exit 2, means it could not read the database: its first lines say why, and
[If you have already wiped](#if-you-have-already-wiped) says what comes next. A
dry run ends the way a real run would.

### If you have already wiped

Run step 3 all the same. `down -v` deletes the database, not
`deploy/selfhost/.env` and not the mapping files, and the Google refresh tokens
in `.env` still work at Google. `forget-me` withdraws each one that is set, as
it does before a wipe; says it could not read the database, and why; lists
what only you can remove from the mapping files, or every provider's page when
those are gone too; and ends WITHOUT THE DATA, or NOT DONE when a line says
`failed`. It never says Done without the database. What the database held is
past reaching, but the appliance keeps its credentials in its environment, not
there.

To run it, compose makes the appliance's network and volumes again, and on the
standard appliance a new, empty database: that is the one `forget-me` says
holds none of the appliance's tables. Step 4 once more takes them away. Then
remove what the list names, in your own accounts, and delete `.env`.

The wrong database reads the same as a wiped appliance, so if you have **not**
deleted anything, look at the compose files you gave first — the appliance
without a server needs both, in every step — and run `forget-me` again before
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

`forget-me` reads the database itself and does not need the appliance running,
so the same steps end one that does not start.

On PGlite one process at a time may have the database open, so `forget-me`
takes its lock before it looks, and refuses while the appliance runs. It says
so, gives the command that stops the appliance, and withdraws nothing. The
appliance is in another container, whose lock it first watches, for a little
over a minute. A lock that an appliance left behind when it was killed, it
takes over by itself in the same time.

From 0.2.0-alpha.28 on, PGlite is PostgreSQL 19. A PostgreSQL 18 directory,
which the appliance carries over at its first start, `forget-me` does not read:
it withdraws the Google tokens in its own environment, ends NOT DONE, and says
the way on, which is one start of this release's appliance, and `forget-me`
again; or the `forget-me` of 0.2.0-alpha.27 or older, which reads that
database, [from a checkout](#from-a-checkout) of its tag. Beside a missing
database, a kept `pglite.postgresql-18-…` directory or a `pglite.carry-over`
work area means that move stopped half way: the same ending, and one start of
this release's appliance finishes it.

An empty database looks exactly like an already-wiped appliance — neither has
an organisation in it for `forget-me` to read — so its WITHOUT THE DATA ending
names that possibility too. If you see it and you have **not** deleted anything
yet, check that you gave the appliance's own compose files, or its own address,
before you believe the bad news, and run it again before you delete anything. A
database that answers with an error, such as a wrong password, or a PGlite
directory whose database will not open, is not a wiped appliance: `forget-me`
stops there, before anything is withdrawn, and says why.

## On the Windows appliance

The Windows appliance keeps the same three things under its data root,
`C:\ProgramData\OpenMigrate` unless `install-task.ps1` was given another
`-DataRoot`: its environment in `config\secrets.cmd`, its mapping files in
`config`, and its database in `pglite`. `forget-me.mjs` is in the zip, beside
`start.mjs`, from 0.2.0-alpha.43 on, and runs on the zip's own `node.exe`.

Open a Command Prompt as an administrator, because `secrets.cmd` is readable by
administrators and the appliance's account alone. `C:\Program Files\OpenMigrate`
stands for the folder the appliance runs from, the `-PayloadPath` it was
installed with:

```bat
REM 1. Stop the appliance, and go to its folder. Nothing is deleted.
schtasks /End /TN OpenMigrateAppliance
cd /d "C:\Program Files\OpenMigrate"

REM This window gets the appliance's settings: its passwords, files and database.
call C:\ProgramData\OpenMigrate\config\secrets.cmd
set SELFHOST_PERSISTENCE=pglite
set SELFHOST_PGLITE_DIR=C:\ProgramData\OpenMigrate\pglite
set CONFIG_DIR=C:\ProgramData\OpenMigrate\config

REM 2. See what would happen. Nothing is withdrawn.
node.exe forget-me.mjs --dry-run

REM 3. Withdraw what can be withdrawn, and print what only you can remove.
node.exe forget-me.mjs

REM 4. Only once step 3 ended in "Done": delete the data. It asks first.
scripts\uninstall-task.cmd -PayloadPath "C:\Program Files\OpenMigrate" -IncludeData
```

Windows takes a moment to end a task. If step 2 says that the database is open,
wait a few seconds and give it again. Close the window when you are done: the
passwords are in it until then.

`uninstall-task.cmd -IncludeData` is this appliance's `down -v`, and it goes
further: it deletes the whole data root, `secrets.cmd` with it. After it no
token is left on the machine for `forget-me` to withdraw, and each still works
at Google until you remove the app at https://myaccount.google.com/permissions.
So run `forget-me` first.

## From a checkout

If you run the appliance from its source, with Node and pnpm and
`pnpm install` done, `forget-me` is a script of its own. It gets nothing from
compose, so give it what the appliance has: its environment, its mapping files,
and its database.

```sh
# This shell gets the appliance's environment, and the mapping files.
set -a; . deploy/selfhost/.env; set +a
export CONFIG_DIR="$PWD/deploy/selfhost/config"

# PostgreSQL
DATABASE_URL=postgres://... pnpm --filter @openmig/selfhost forget-me --dry-run

# PGlite: the directory the appliance keeps its database in
SELFHOST_PERSISTENCE=pglite SELFHOST_PGLITE_DIR=/path/to/pglite \
  pnpm --filter @openmig/selfhost forget-me --dry-run
```

Then the same without `--dry-run`. It cannot reach the standard appliance's
database this way: that PostgreSQL publishes no port, and the PGlite directory
is inside a Docker volume. Use the steps above for those. A `DATABASE_URL` that
is not the appliance's, or a directory with no database in it, reads as a wiped
appliance: `forget-me` makes none there, and ends WITHOUT THE DATA.
