# Box — files, through an app you create

Connecting one Box account? What you need is in the first five parts. The rest follows.

## What you need {#before}

Box has no button to give permission. So an app is needed once, which a Box administrator of your organisation authorises. Creating it yourself? [Connecting](#connect) says how, in three steps.

After that you need four things:

- The address of the Box account.
- The user ID of that account. It is a number, not an email address.
- The Client ID of the app.
- The Client Secret of the app.

A link cannot ask for a Box account. You enter somebody else's account yourself as well.

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose **Sources**. Open **More ways to connect**, and choose the **Box** card.
3. Under **Username**, type the address of the account.
4. Under **Box user ID (numeric)**, type the number.
5. Fill in **Client ID (application ID)** and **Client secret**.
6. Press **Add and test**.

The test fetches one listing, and only reads.

Starting a migration? Tick **Box** there. The boxes are the same, and the button is called **Check the sign-in**.

## What you will see at Box {#at-the-provider}

Nothing. No window opens at Box, and nobody signs in there. The permission is the administrator's, who authorised the app once.

Ownpace only reads. In step 1 the app gets only the right to read. So Ownpace cannot change or delete anything in your Box.

## If it does not work {#if-it-fails}

The test says what Box answered. Look which word is in it.

- It says unauthorized_client. Then the app is not authorised, or its rights changed afterwards. A Box administrator authorises it. [Step 2](#authorize) says how.
- It says invalid_client. Then the Client ID or the Client Secret is wrong. Copy them from the app again.
- It says invalid_grant. Then the user ID is wrong. It must be the number. [Step 3](#user-id) says where to find it.
- No answer comes. The test waits twenty seconds and then says so. Try again.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

A Box administrator removes the app where it was authorised. That is in Box's Admin Console, under **Apps**, in the **Custom Apps Manager**. Ownpace can then no longer read the account.

Delete the account on the **Accounts** page as well. Then Ownpace no longer keeps the sign-in.

Deleting the app in the Developer Console ends its access for good.

## Connecting {#connect}

A Box migration authenticates with **your own Box platform app** using the **Client Credentials Grant** — client id + client secret, plus the numeric **user id** of the account being migrated (one subject per migration).

**Why no refresh token, unlike Google and Dropbox:** Box rotates refresh tokens on every use — each refresh answers a new token and invalidates the one just spent. This service stores credentials once, encrypted, and never writes them back, so a stored Box refresh token would authenticate exactly one pass and break the second. The Client Credentials Grant has no rotating state, which is why it is the shape this connector refuses to deviate from.

The three steps below need this:

- Access to the [Box Developer Console](https://app.box.com/developers/console), to create the app.
- A **Box administrator** of the enterprise, who authorises the app once.
- The numeric user id of the account being migrated, which an administrator can read.

### 1. Create the app {#create-app}

[Box Developer Console](https://app.box.com/developers/console) → Create Platform App → **Custom App** → authentication method **Client Credentials Grant (Server Authentication)**.

On the **Configuration** tab:

- App Access Level: **App + Enterprise Access**
- Application Scopes: **Read all files and folders stored in Box** only — nothing that writes. Read-only by construction: with only the read scope this service could not write to a Box even if it wanted to.
- Advanced Features: enable **Generate user access tokens** (this is what lets the token name whose files it reads).

The **Client ID** and **Client Secret** on this tab are two of the three values.

### 2. Authorize it, once, as a Box admin {#authorize}

CCG apps must be approved by an enterprise admin before any token is minted: **Admin Console → Apps → Custom Apps Manager → Add app** (by Client ID), then authorize. Re-authorization is needed after scope changes.

### 3. Find the user id {#user-id}

The third value is the **numeric** user id of the account being migrated — Admin Console → Users & Groups → the user → the id in the URL or the user details. Not an email address: the field takes the number, and the token then reads exactly that account's files.

### 4. Enter it {#box}

Connecting this account for the first time? Then start at [What you press](#press).

On **Which account are you leaving or moving?**, tick **Box**. On **Connect your accounts**, its form asks for everything: the account's address under **Username**, the number from step 3 under **Box user ID (numeric)**, and the two values from step 1 under **Client ID (application ID)** and **Client secret**, the secret stored encrypted. **Check the sign-in** runs one read-only listing through exactly what a pass would build.

To move one folder rather than the whole account, choose **Only one folder**, under **Files** on **What moves?**. Once the account is connected, paste the folder's address from Box: the number at its end is the folder id. Box's folders are not listed there.

On the **Accounts** page, the Box form also has a **Root folder ID** field. Left empty it means `0`, the account root ("All Files"); a folder id scopes every migration of that account to that folder.

A folder somebody invited the account to (a **collaborated folder**) sits in the account's own tree and is copied as ordinary content; root a separate migration at its folder id to copy just it.

## What moves {#what-moves}

File bytes, verbatim and sha1-checked, and the folder tree are copied. Sharing state, collaborations, comments, tasks, Box Notes rendering guarantees, version history and **web links** (bookmarks — pointers, not files) stay behind.

### The trash, and why it matters {#trash}

Each pass reads the account's trash, read-only. An item the owner deleted is found where they put it, which is **positive** deletion evidence — the only kind that may gate removing the copy in the new account. Absence alone is never enough by design, so with no trash the Deletions queue can only tell the owner what to delete by hand.

Two enterprise settings therefore change what the owner can do, not just what they see:

- **Trash retention** (Admin Console → Enterprise Settings → Content & Sharing). Box's default keeps deleted items ~30 days. Deletions older than the window have left the bin, and those fall back to absence-counting.
- **Trash disabled** (permanent delete on). Nothing is ever in the bin, so every Box deletion stays `inferred` and the apply action is withheld by design.

Neither is a misconfiguration to fix — they are the customer's retention policy, and the migration reports honestly under both.

## When the test reports a problem {#when-test-says}

- **`unauthorized_client`**: the app has not been authorized in the enterprise, or its scopes changed since. The refusal names the **Custom Apps Manager** because Box's error does not: see [step 2](#authorize).
