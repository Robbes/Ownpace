# Dropbox — files and Paper documents

Connecting one Dropbox account? What you need is in the first five parts. The rest follows.

## What you need {#before}

- The address of the Dropbox account, and its password.
- Does only one folder move? Then the name of that folder.

Is the account somebody else's? [Send a link](#somebody-else). They then sign in themselves, and you do not need the password.

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose the **Dropbox** card.
3. Under **Username**, type the address of the account.
4. Press **Connect with Dropbox**.

Starting a migration? The same card and the same button are there.

## What you will see at Dropbox {#at-the-provider}

Dropbox opens in a window of its own, and asks whether Ownpace may reach the account. Ownpace only reads. It cannot change or delete anything in your Dropbox.

Dropbox offers the account this browser is signed in with there. Look whether that is the account you typed.

Then the window closes by itself. The page says the account is connected, and tests it.

## If it does not work {#if-it-fails}

- No window opens. Your browser stopped it. The page then shows a link to Dropbox. Press it.
- Dropbox signed in another account. Then nothing was saved, and the page says which account it was. Sign out of Dropbox in this browser, and press the button again.
- There is no **Connect with Dropbox** button. Then this service has no Dropbox app of its own. [With your own app](#own-app) says what to do then.
- Dropbox says that the app is not valid. Then you ticked that Ownpace may read [who you share with](#sharing), and the Dropbox app has no permission for it. Untick it, and press the button again.
- The test gives no answer. It waits twenty seconds and then says so. Test the account again.
- The test reports something else. [When the test reports a problem](#when-test-says) says more.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

You can always take the access away yourself. You do that at Dropbox, in the account's settings, under **Connected apps**. Ownpace can then no longer read the account.

Delete the account on the **Accounts** page as well. Then Ownpace no longer keeps the sign-in.

With [your own app](#own-app), deleting the app in the App Console withdraws every consent given to it.

## Connecting {#connect}

A Dropbox migration authenticates with a Dropbox app — this service's, where it has one, or your own — and a refresh token consented by the account being migrated. Read-only by construction: the app asks only for the read scopes, so this service could not write to the Dropbox even if it wanted to — an enforced guarantee, not a promise in a document.

### Dropbox {#dropbox}

Connecting this account for the first time? Then start at [What you press](#press).

What to have ready, in more words:

- The Dropbox account whose files move, and its sign-in.
- If only one folder should move: its path, such as `/Team Docs`.

On **Connect your accounts**, the Dropbox form asks for the account's address, under **Username**, and for a **Refresh token**, which the button fills in.

**The short way: press Connect with Dropbox.** Where this service carries its own Dropbox app, **Start a migration** and the **Accounts** page show a **Connect with Dropbox** button under the address. It opens Dropbox's consent screen for the account being migrated, and when that account approves, the refresh token lands in the field by itself and the account is saved and tested in one go. Nothing is typed, and the App secret never leaves the server. You can still use your own app instead: open **Use your own Dropbox app** and enter the **App key** and the **Client secret** as a pair. [With your own app](#own-app) has the steps.

Dropbox offers the account this browser is signed in to there, which may not be the one you mean. So the account that signs in is compared with the address under **Username**, or, when you press **Reconnect** on the **Accounts** page, with the saved account. If it is another one, nothing is saved, and the page says which one signed in. Sign out of Dropbox in this browser, and press the button again. Was the account saved with a typing mistake, or under another address of the same account? Press **Reconnect**, fill in the right address under **Username**, and then press the button. That is possible while nothing has been copied. After that, only when Dropbox says that both are the same account; if it does not, nothing changes, and the page says what you can do instead.

To move one folder rather than the whole Dropbox, choose **Only one folder**, under **Files** on **What moves?**. Once the account is connected, type the folder's path, paste its address from the Dropbox website, or press **Show shared folders** and pick one added to the account. The migration's page then says which folder its files are read from. The same tree lands the same way either way.

A **mounted shared folder** lives in the account's tree and is copied like any other folder: its path is a valid folder path. **Show shared folders** lists what the account can see, paths included; an unmounted share is listed as not added to this Dropbox, since it has no path until the account adds it.

On the **Accounts** page, the Dropbox form also has a **Root folder path** field. Left empty, the account's migrations read the whole Dropbox; a path scopes them to that folder.

Test asks Dropbox for the top level of the root folder only, so it answers in seconds on a Dropbox of any size; the migration itself walks every folder. Beside the folder count, the Measured line says how much the Dropbox holds, from Dropbox's own space-usage figure.

## If the account is somebody else's {#somebody-else}

If the Dropbox account belongs to a colleague, a family member or a client, do not ask for their password. In **Start a migration**, under **Who signs in to the accounts?**, choose **They do, with a link**, and send them the link from the last screen. They press **Continue with Dropbox as** *their account* and sign in on Dropbox's own page; the token goes straight to their migration, encrypted, and nobody sees it, you included. Dropbox is asked which account signed in, and only the named one, with a verified address, is accepted. This needs the deployment's Dropbox app, or [your own](#own-app) on the connection.

## What moves {#what-moves}

File bytes and the folder tree. File requests and version history stay behind. So does who you share with, but Ownpace can [read that for you](#sharing).

A Paper doc arrives as an export: Dropbox hands one over only that way. **What moves?** asks which format under **Files**, as **Dropbox Paper docs**: Markdown, suggested, which Nextcloud's Text app opens, or HTML. Each doc arrives under its own name with the format's suffix added, so `Notes.paper` becomes `Notes.paper.md`; Paper templates follow the same choice. The last screen, **Check, then start**, says the format again, and **Change the format** opens the same choice there. You can change the format later under **Export format for Paper docs** on the migration's page: the next pass copies each doc again under its new name, and the copy in the old format stays, listed on the Deletions page as an earlier export. Leave them behind instead, and each one is listed by name on the Failures page. Any other document Dropbox keeps in a format of its own is not copied: it waits on the Failures page for you to export it from Dropbox yourself, or leave it behind. Every other file carries on. Paper docs kept outside your Dropbox files, on an older Paper account, are not seen at all.

Deletions are read from Dropbox's own record of deleted files, and otherwise found by counting what is missing (two clean passes); a Dropbox "rewind" is not read.

## Who you share with {#sharing}

Ownpace can read who you share folders and files with in Dropbox. Dropbox has a permission of its own for that, so Ownpace asks for it only when you say so.

1. Tick **Ownpace may also read who I share folders and files with**, above **Connect with Dropbox**.
2. Is the account connected already? Press **Reconnect** on the **Accounts** page, tick it there, and connect once more. A sign-in keeps what you gave it then.
3. Open **Sharing** on the migration's page, and press **Refresh from the old account**.

Each folder and file you share is then on the list, with the people who can open it. A large Dropbox takes a few minutes. Once your files have switched, you share them again in the new account from that list. Before that there is no button for it, and the page says when there will be. Ownpace shares only what it has copied. Sharing a folder there shares all that is in it there. Did you rename a folder after the switch? Then share it yourself. In the new account it still has its old name.

A link that anyone can open is on the list too, without its address. You make a new one yourself. Folders that somebody else shares with you are not on it, and the others in those do not come along to the new account. Links that have expired are not on it either.

Did you take back somebody's access in Dropbox, before your files switched? Then press **Refresh from the old account** again. Whoever can no longer open it goes off the list. After the switch nobody goes off it by itself, so you can empty your Dropbox without losing the list. Skip the rows that you no longer want.

Did somebody else connect the account, with a link you sent them? Then Ownpace cannot read this.

## When the test reports a problem {#when-test-says}

- A test that does not answer within 20 seconds says so and keeps the connection, so it can be tested again.
- **Show shared folders** refuses with Dropbox's own words, naming the `sharing.read` scope. Then you have not ticked that Ownpace may read [who you share with](#sharing), which is the same permission. Migrations work unchanged.

## With your own app {#own-app}

### 1. Create the app {#own-app-create}

[Dropbox App Console](https://www.dropbox.com/developers/apps) → Create app → **Scoped access** → **Full Dropbox** (or **App folder** if the migration should only ever see one folder). On the **Permissions** tab enable exactly:

- `files.metadata.read`
- `files.content.read`
- `sharing.read` — optional, read-only too: it powers **Show shared folders**, on **Connect your accounts**, and the list of [who you share with](#sharing). Without it migrations work unchanged.

**Connect with Dropbox** asks for the two scopes above and `account_info.read`, which Dropbox keeps on every app. It asks for `sharing.read` only when you tick that. Dropbox refuses the whole sign-in when you tick it and the app does not have it.

Nothing else. The **App key** and **App secret** on the Settings tab go in the **Use your own Dropbox app** fold, as a pair: the App key under **App key**, the App secret under **Client secret**.

### 2. The redirect address {#own-app-redirect}

For the button to work with your own app, the app must know where to send the browser back: **Settings → OAuth 2 → Redirect URIs**. Press **Connect with Dropbox** once with your App key and App secret entered, and the form shows the exact address to register under the button. It ends in `/api/migrations/dropbox/callback`.

### 3. Consent, once, as the migrated account {#own-app-consent}

Press **Connect with Dropbox**. The account being migrated approves on Dropbox's own screen, and the refresh token lands in the field by itself. Access tokens are minted from it per run; nothing long-lived is stored beyond the App key, the App secret and that token.
