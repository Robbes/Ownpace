# Microsoft 365 — mail, calendars, contacts, OneDrive and tasks

Connecting one Microsoft account? What you need is in the first five parts. The rest follows, card by card.

## What you need {#before}

- The address of the Microsoft account, and its password. It can be a personal account, or one from work or school.
- The phone that belongs to that account. Microsoft sometimes asks for a code.

Is it an account from work or school? Then an administrator sometimes has to approve Ownpace first. A personal account does not need that.

## What you press {#press}

1. Go to **Accounts** and press **Add an account**.
2. Choose the **Microsoft 365 account** card.
3. Under **Username**, type the address of the account.
4. Under **What this account will serve**, look at what is ticked. Microsoft asks permission for that and nothing else.
5. Press **Connect with Microsoft**.

Starting a migration? The same card and the same button are there.

## What you will see at Microsoft {#at-the-provider}

Microsoft opens in a window of its own, and asks three things.

- Which account. Choose the one you typed.
- Your password, and sometimes a code on your phone.
- Whether Ownpace may have access to the account. Microsoft shows what Ownpace wants to read. Accept.

Ownpace asks only to read. It cannot change or delete anything in this account.

Then the window closes by itself. The page says that you are signed in, and tests the account.

## If it does not work {#if-it-fails}

- No window opens. Your browser stopped it. The page then shows a link to Microsoft. Press that.
- You chose another account at Microsoft. Nothing was saved. Press **Connect with Microsoft** again and choose the right one.
- Microsoft says an administrator has to approve. Trying again does not help then. Ask your organisation's administrator to approve Ownpace.
- The page was opened inside another app, such as a chat or mail app. Open it in your usual browser.
- The test names a code you do not know. [When the test reports a problem](#when-test-says) says what each message means.

Still stuck? Press **Report a problem** in the menu.

## Stopping {#leaving}

You can always take the access away again yourself. You do that at Microsoft: [My Account](https://myaccount.microsoft.com), then Privacy, then **Apps and services you have given access to**.

Delete the account on the **Accounts** page as well. Then Ownpace no longer keeps the sign-in. The permission at Microsoft stays until you remove it there, because Microsoft gives us no way to do that for you.

## Connecting {#connect}

From here on, everything is card by card, with what an administrator needs.

The **Microsoft 365 account** card authenticates with an **app registration in Microsoft Entra ID** and a refresh token consented by the account being migrated. That card is read-only by construction: the consent asks only for the `.Read` delegated permissions listed under [With your own app](#own-app), so this service could not write to the mailbox, calendar, contacts or OneDrive even if it wanted to — an enforced guarantee, not a promise in a document. The **Via the Graph API** and **Via IMAP** cards work differently, with an administrator's registration: see [the registration these two cards need](#application).

**Most people need only the first card.** Where this service has its own registration, **Start a migration** and the **Accounts** page show a **Connect with Microsoft** button, and nothing under [With your own app](#own-app) is your problem. Read it if you would rather use your own registration.

What you may need for those:

- Where the organisation requires an administrator to approve applications, that administrator. The consent says so if it is needed: see [When the test reports a problem](#when-test-says).
- For the **Via IMAP** and **Via the Graph API** cards, which are under **More ways to connect** on the **Accounts** page: an app registration in your own tenant, with an administrator's consent. See [the registration they need](#application).

### Microsoft 365 account {#microsoft}


Connecting this account for the first time? Start at [What you press](#press).
One Microsoft 365 account, one sign-in: mail, calendars, contacts and OneDrive, whichever you tick.

**The short way: press Connect with Microsoft.** It opens Microsoft's consent screen for the account being migrated, and when that account approves, the refresh token lands in the **Refresh token** field by itself and the connection is saved and tested in one go. Nothing is typed, and the client secret never leaves the server.

The screen asks **which account** before it asks anything else, deliberately: pick the one under **Username**. Without that question, somebody already signed in to the wrong Microsoft account grants that one, silently, and the migration reads the wrong mailbox — a failure that looks like success until somebody notices whose mail arrived. So the account that signs in is also compared with that address, or, when you press **Reconnect**, with the saved account. If it is another one, nothing is saved, and the page says which one signed in and which one was named. If Microsoft does not say which account signed in, the page asks you before it saves anything. Was the account saved with a typing mistake, or under another address of the same account? Press **Reconnect**, fill in the right address under **Username**, and then press the button. That is possible while nothing has been copied. After that, only when Microsoft says that both are the same account; if it does not, nothing changes, and the page says what you can do instead.

You can still use your own registration instead: open **Use your own app registration** and enter the Application (client) ID and client secret **as a pair**. Half a pair is refused rather than completed with this service's other half, because a client id that is not this service's paired with a secret that is would be refused by Entra at its token endpoint — hours later, from a sync pass. [With your own app](#own-app) has the steps.

#### What Test shows {#what-test-shows}

Test reads the consent back from Microsoft before it reaches anything, so the badges on the connection say which faces the account actually granted. A face you ticked lists its calendars, folders, address books or lists and shows a count; a face you did not tick shows the scope it would need and the tick that adds it — connect the account again with that face ticked. The Measured line carries what is cheap to know: the OneDrive space in use, the number of messages across the mailbox's folders, and the number of contacts per address book.

### Via the Graph API {#graph}

**Via IMAP** and **Via the Graph API** authenticate with your own registration under **application** permissions, granted by an administrator in your own tenant. That is what an administrator migrating other people's mailboxes needs, and the Microsoft 365 account card's delegated grant will never do it. To use one, tick **Email** under Microsoft 365 on **What moves?**, answer **Yes** to **Is this a company account with an administrator?**, and choose **Through your organisation's app, with Microsoft Graph** or **Through your organisation's app, with IMAP**. **Connect your accounts** then asks for the mailbox address, under **Username**, and for the **Tenant ID**, the **Client ID (application ID)** and the **Client secret** of that registration.

Both cards read one mailbox's mail. Calendars, contacts, OneDrive and To Do come through the **Microsoft 365 account** card.

This card reads the mailbox through Microsoft Graph, with one Microsoft Graph permission: [Via the Graph API: the Microsoft Graph permission](#application-graph).

### Via IMAP {#oauth2}

The same four fields as **Via the Graph API**; this card reads the mailbox over IMAP. Its permission is not a Microsoft Graph one. IMAP belongs to Exchange Online, so the permission and the mailbox are given there: [Via IMAP: the Exchange Online permission](#application-imap).

### The registration these two cards need {#application}

These two cards always take a registration of your own, whatever this service carries, so its steps sit here rather than under [With your own app](#own-app). An administrator of your Microsoft 365 organisation does them once. The screens are named as Microsoft's admin centres name them in English.

1. [Entra admin centre](https://entra.microsoft.com) → Identity → Applications → **App registrations** → New registration. Choose **Accounts in this organizational directory only**, leave the redirect address empty, and register.
2. On the Overview page, copy the **Application (client) ID** and the **Directory (tenant) ID**. They go in the form's **Client ID (application ID)** and **Tenant ID** fields.
3. **Certificates & secrets** → New client secret. Copy the **Value** at once, because Entra shows it only once. It goes in the form's **Client secret** field.
4. Add the permission of the card you use, and consent to it as an administrator: the two sections below have the steps. An application permission has no signed-in person to ask, so it works only once an administrator has consented.

No refresh token is involved: these cards sign in as the application itself, and the form asks for none.

#### Via the Graph API: the Microsoft Graph permission {#application-graph}

**API permissions** → **Add a permission** → **Microsoft Graph** → **Application permissions**. Add:

- `Mail.Read` — "Read mail in all mailboxes": the mailbox's folders and its messages, each message as Microsoft stores it.

Nothing else: the card reads mail, and this one permission covers it. Then **Grant admin consent for** your organisation, and confirm.

**Read the width before you grant it.** As an application permission, `Mail.Read` can read every mailbox in the organisation, not only the one you type in the form. This service reads only the mailbox the account names, and never writes to it. Exchange Online can instead give an application `Mail.Read` over named mailboxes only; Microsoft documents this as Role Based Access Control for Applications in Exchange Online. That replaces this step rather than narrowing it: a `Mail.Read` consented here reaches every mailbox whatever Exchange says, so an administrator who wants the narrower route does not grant `Mail.Read` here, and assigns Exchange's application role with a scope instead.

#### Via IMAP: the Exchange Online permission {#application-imap}

This card signs in to Exchange Online's IMAP server as the application. Such a token carries only permissions given on **Office 365 Exchange Online**, so a Microsoft Graph permission, whatever its name, does nothing for it.

1. **API permissions** → **Add a permission** → **APIs my organization uses** → search for **Office 365 Exchange Online** → **Application permissions**. Add:

   - `IMAP.AccessAsApp` — IMAP access to mailboxes, as the application.

2. **Grant admin consent for** your organisation, and confirm.
3. Register the application in Exchange Online. An Exchange administrator does this in Exchange Online PowerShell, after `Install-Module -Name ExchangeOnlineManagement` once:

```
Connect-ExchangeOnline -UserPrincipalName <your administrator address>
New-ServicePrincipal -AppId <Application (client) ID> -ObjectId <Object ID of the enterprise application>
```

The Object ID is the one on the Overview page of the application under **Enterprise applications**, not the one under **App registrations**. With the wrong one, the card's sign-in fails.

4. Give the application the mailbox the card reads. `Get-ServicePrincipal | fl` shows the service principal you just registered and its identity:

```
Add-MailboxPermission -Identity <the mailbox address> -User <the service principal's identity> -AccessRights FullAccess
```

Repeat step 4 for each mailbox the card should read. FullAccess is the permission Microsoft documents for this, and it would let an application change the mailbox as well as read it. So for this card, read-only is a property of this service, not something Microsoft enforces. For **Via the Graph API** Microsoft does enforce it: `Mail.Read` can only read.

### Withdrawing an administrator's consent {#application-leaving}

When we delete your credentials, a permission at Microsoft stays until somebody removes it there. An erasure receipt says so in as many words, because the two are different things.

An **administrator's** consent — the one **Via IMAP** and **Via the Graph API** carry — lives somewhere else and only an administrator can remove it: Entra → Enterprise applications → Permissions.

For **Via IMAP**, an Exchange administrator also takes the mailbox back with `Remove-MailboxPermission`, and removes the application from Exchange Online with `Remove-ServicePrincipal`. Deleting the app registration stops the application from signing in at all.

## What moves {#what-moves}

The **Microsoft 365 account** card is one connection holding one delegated grant, serving **four faces** — mail, calendars, contacts and OneDrive — whichever you tick.

**Email** arrives in the folders you kept it in. Is a message in two folders, as an email to yourself is in the Inbox and in Sent Items? Then it is in both in the new account too. Is somebody still writing an email? A draft is copied once nothing in it has changed for a day. With **Sync now** it goes along at once, as it is then.

**An event that is in two calendars**, for example the team's and your own, is in both in the new account too.

**Tasks** are Microsoft To Do. Tick them and the consent asks for `Tasks.Read` as well; every To Do list becomes a task list in the new account, and each task keeps its title, notes, status, importance, due date, checklist and repeat rule.

**A search folder in Outlook** shows email that is in other folders. That email comes along in the folder it is in. The search folder itself does not come along.

**A OneNote notebook** in your OneDrive does not come along, because Microsoft hands it over as no file. Do you want to keep the notes? Export them from OneNote first, for example as a PDF, and put that in your OneDrive. **A shortcut** to a folder that somebody else shares with you does not come along either. After the first copy, both are on the page **Could not be copied**, one line each.

### Not yet: SharePoint and Teams files, and the online archive {#not-yet}

**Files** means the OneDrive of the account that signs in, and nothing else. The libraries of a SharePoint site, the files of a Teams channel (which are kept in such a library) and files others shared with you are not read yet. Until they are, copy the files you need into your own OneDrive before you start, for example with **Copy to** in SharePoint, and they come across with the rest.

**Mail** means the mailbox itself. Exchange can also keep an **online archive** beside it, and under Microsoft's default policy mail older than two years moves there by itself. Neither card reads the online archive, so that mail is not copied and not counted. The **Archive** folder inside your mailbox is something else, and does come across. Before you start, move the online archive's folders into the mailbox in Outlook, if it has room, and ask an administrator to pause the policy that moves mail to the archive, or it moves back.

### A new address, when yours cannot come with you {#new-address}

An address ending in `@outlook.com`, `@hotmail.com`, `@live.com` or `@msn.com`, or in one of their local versions, such as `@hotmail.nl` or `@live.be`, belongs to Microsoft, so it cannot come with you. Neither can an address in your organisation's `.onmicrosoft.com` name. When the old account has one, **Start a migration** shows a step, **Your new address**, where you say which address replaces it. When your new account's address is on another domain than the old one, the step asks by itself as well; choose **No, keep it as it is** if that address is only temporary, until your own domain moves. For any other address it does not recognise, tick **I am also changing my email address** on **Where does it go?**, and the same step follows. Contacts that list the old address get the new one first and keep the old one, so old mail still finds the person. Events and tasks you organised list you at the new address, so you can still change them. The **Sharing checklist** suggests the new address for you. Your mail is never changed: every message stays exactly as it was sent. Nobody is sent anything. You can change the new address afterwards, on your page.

**Events that are already over keep the old address**, as a record of what happened, and so do tasks that were already completed or cancelled; the rest get the new one. An event is over when it, or for a repeating event its last occurrence, ended before the migration started, and a task when it was done by then. A task you finish later keeps the new address.

## When the test reports a problem {#when-test-says}

Two refusals are a **tenant policy**, not something to try again:

- **`AADSTS65001`** — the user or administrator has not consented. Where the tenant requires administrator approval for applications, an administrator must approve this one before the person can grant it.
- **`AADSTS90094`** — the tenant does not allow users to consent to applications at all. Only an administrator can grant it, and only after the registration is admitted to that tenant.

Both are rendered as sentences rather than codes, so the person reading them knows to ask somebody rather than to press the button again.

With your own registration, **`AADSTS700016`** — "Application with identifier '…' was not found in the directory '…'" — is the [supported account types](#own-app-account-types) setting, not a typo in the client id.

Was the **Tenant ID** of a saved account wrong? On the **Accounts** page, press **Replace credentials** on it and fill in the right one, with the **Client secret**. That is possible while nothing has been copied.

## With your own app {#own-app}

### The Microsoft 365 account card, with your own registration {#own-app-account}

[Entra admin centre](https://entra.microsoft.com) → Identity → Applications → **App registrations** → New registration.

#### The radio button that matters more than anything else here {#own-app-account-types}

**Supported account types.** Choose **Accounts in any organizational directory (Any Microsoft Entra ID tenant — Multitenant) and personal Microsoft accounts**, unless you are deliberately building something that serves exactly one organisation.

**This is the setting that fails silently.** A single-tenant registration works for you, works in your testing, works for everyone in your own organisation — and fails for the first account in a different one, with:

```
AADSTS700016: Application with identifier '…' was not found in the directory '…'
```

which reads like a typo in the client id and is not one.

If your registration is single-tenant on purpose, answer **Yes** to **Is this a company account with an administrator?** and type its Directory (tenant) ID in **Tenant ID**, so the consent runs against your directory. Leave it empty otherwise.

#### Redirect URI {#own-app-redirect}

**Web** platform, and the exact address this service answers on. It ends in:

```
/api/migrations/microsoft/callback
```

The screen shows the whole address on every attempt, so you never have to guess — press the button once and register what it prints. It must be registered **before** the first consent can work.

#### Permissions {#own-app-permissions}

API permissions → Add a permission → **Microsoft Graph** → **Delegated permissions**. Add exactly:

- `Mail.Read` — the signed-in user's mail
- `Calendars.Read` — their calendars
- `Contacts.Read` — their contacts
- `Files.Read` — their own OneDrive
- `Tasks.Read` — their Microsoft To Do lists, asked for only when Tasks is ticked
- `offline_access` — the refresh token, without which the grant dies in an hour

**Nothing else, and specifically not the `.All` variants.** `Files.Read.All` would read the whole tenant's OneDrive; `Files.Read` reads the signed-in user's own. This service migrates the account in front of it, and a token that cannot reach further is the cheapest guarantee of that.

**Do not grant admin consent here.** These are delegated permissions — the person being migrated approves them for themselves, on the consent screen, which is the point of the button.

#### The client secret {#own-app-secret}

Certificates & secrets → New client secret. Copy the **Value** immediately; Entra shows it once. The **Application (client) ID** on the Overview page is the other half. Enter both in **Use your own app registration**, and press **Connect with Microsoft**.
