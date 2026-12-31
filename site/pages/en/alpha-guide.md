<!-- Copyright 2026 The Ownpace authors (Apache-2.0) -->
<!-- English translation of the tester guide (workplan 0144 T1); the Dutch,
     alpha-handleiding.md, is written first and is the one the owner reads
     (0144 T0). Keep the six section headings and their ids ({#...}) in step
     with it, and the three ### headings' ids too, and translate the Dutch,
     never the other way round. Its notes for the owner, what was left out
     and why, why the target folder is promised for files only on WebDAV
     or Nextcloud, and the two sentences the link page says word for word
     ("Go on to Ownpace there." and "Make sure everything Ownpace asks for is
     ticked.", 0176 D12 (a)), are in the Dutch file's comment and apply here
     too. -->

# Guide to the Alpha

This page is for the people invited to the Alpha of Ownpace. Read it before you start.

This guide is not a contract. What applies is in the [Alpha conditions](./alpha.html). Where this
page says something different, the conditions apply.

## What the Alpha is {#what-the-alpha-is}

Ownpace copies your mail, calendar, contacts and files from your old provider to your new one.
In the app this is called a migration. We run the service for you.

The Alpha is a trial of that service. A small group takes part, and everyone was invited
personally. The Alpha lasts a few weeks.

- **Free.** Nothing is charged.
- **Private individuals only.** You take part as a private individual, with your own accounts, or
  those of family and acquaintances you help.
- **No obligations, on either side.** You may stop at any time. We may stop the Alpha or start it
  over. We tell you at least 7 days in advance by email. The service may falter.
- **No backups.** Only right before an update do we make one copy, or right before we replace the key
  that encrypts the access you gave us. We keep it until the update has been applied successfully,
  and never longer than 7 days. If the service's records are lost, you connect your accounts again
  and set up your migrations again. What is already at your new provider stays there.
- **After the Alpha** the service carries on, under new conditions.

## Before you start {#before-you-start}

- **Google addresses first.** Do you want to connect a Google account? Then first mail every
  Google address to [support@ownpace.eu](mailto:support@ownpace.eu), a family member's too. Wait
  for our answer. We add the address to the list of test users at Google. Without that step,
  Google does not allow the connection. Did you come in with a code, and say there that your
  address is a Google account you want to move? Then you need not mail that address. We add it,
  and write to you when that is done.
- **Keep your old account until you have checked what arrived.** Ownpace only reads from your old
  account. It changes and deletes nothing there.
- **Start with an empty account.** That is the easiest: a new, empty mailbox, calendar,
  address book and folder at your new provider. Why? Is something already at your new provider
  that is also in your old account? Then Ownpace leaves it alone. If it later changes in your old
  account, Ownpace does not carry that change over. If a message is already in another folder at
  your new provider, it may arrive twice.
- **Is your new account not empty?** Then choose a folder of its own for the copies. Your mail then
  goes under that folder. You do this in step 5 below, on *Where does it go?*: under *Where the
  copies land*, open *Put it in a folder of its own*, and fill in *Folder* there. Files only go in
  such a folder when they go to *WebDAV* or *Nextcloud*. Unsure? Ask us first.
- **Trash and spam stay behind.** Ownpace does not copy the mail in those two folders. Is there a
  message among it that you want to keep? Then first move it to another folder in your old account.
- **Open links in a browser** such as Firefox, Safari or Chrome, not in a chat or mail app. If a link opens
  in such an app anyway, choose *Open in browser* there.
- **You choose what is deleted.** Do you delete something in your old account? Then the copy at
  your new provider stays. Do you want that copy to go too? Then open the migration's *Deletions*
  page, and choose per deletion: *Delete it here too*, and confirm, or *Keep our copy*. Nothing
  has to be turned on first. Ownpace only deletes a copy it wrote itself. Was a file, calendar
  entry or contact changed at your new provider? Then it does not delete it. With mail it does
  not check that. On the same page is a button that is off by default:
  *Turn on automatic removal*. It clears up the old copy of a file you moved in your old account.
  You then do not choose per file. After you switch over, Ownpace no longer deletes anything
  either way: your old account then no longer decides what exists.

## How to start {#how-to-start}

1. Ask for access on the [Request access]([[REQUEST_ACCESS]]) page, with the email address you
   want to sign in with.
2. We get your access ready, and you receive the email *Ownpace — your access is ready*.
3. Go to the address after *Sign in here* in that email. Sign in there with the same email
   address. No account yet? Create one, and fill in the code that you receive by email.
4. Accept the Alpha conditions, the [privacy policy](./privacy.html) and the
   [terms of service](./terms.html), with *Accept all three to proceed*.
5. Under *Migrations*, choose *Start a migration*. The app asks step by step what goes and where,
   and connects your accounts. Connecting a Google account? Only do that once we have told you
   your address is on the list. Sign in as the account you filled in. If another account signs in,
   nothing is saved, and the app says which one it was.
6. Read the last screen, *Check, then start*. It says what stays behind, how large a file may be,
   and how many migrations you can have at once. Nothing is copied before you press *Start*.
7. Has everything been copied once? Then choose *Check* on the migration, then *Run the check*.
   It compares old with new, and changes nothing on either side.

### When you connect Google {#google-connect}

Google first shows a warning. Google has not checked Ownpace yet. That is why Google warns, and
Google is right to. Go on to Ownpace there. Make sure everything Ownpace asks for is ticked. For
mail, calendars and contacts, Google describes a broader permission than Ownpace uses. Ownpace
only reads; it changes and deletes nothing in your account.

Does Google say *Access blocked*? Then your address is most likely not on the list of test users
at Google yet: mail it to [support@ownpace.eu](mailto:support@ownpace.eu), and try again after our
answer.

### When a family member gets a link {#family-link}

Is the account a family member's? Then do not ask for the password. You make a link, and your
family member gives permission themselves.

1. **Tell them first yourself.** Call, or say it when you see each other: a link is coming from
   you, and what it is for. The page asks your family member whether you did. If the answer is
   no, the page waits.
2. **Make the link.** Open the person under *Migrations* and choose *Create link*. Choose
   how the page speaks to them: Dutch with *u*, Dutch with *je*, or English. Tick that you told
   them. The link comes with a message, which you may change. Send both yourself, the way you
   always reach that person. We never send them.
3. **Do the Google step together if you can:** on the phone, or at the table. Your family member
   types their own password. You do not need to know it, and you do not ask for it. At the table,
   paper helps: *Print a sheet for …* opens everything the link says on one page.
4. **Does Google not allow the connection?** Then the address is not on Google's list yet. Mail
   it to us, and wait for our answer. Then your family member opens the link again.

The page shows your family member your name and your number, so they can check that the link
is yours. Give your name and number under *Team*. Without a number of yours,
the page shows your organisation's, where it has one, and says whose it is.

After that, the same link is your family member's own page. It shows how far the copying is.
They can also stop it there.

This is how it works for family and acquaintances you help.

### When Google asks again {#google-again}

While Ownpace's app at Google is in Google's test phase, a Google connection stops after about
seven days. Does a migration stop because of it? Then you receive an email. Go to *Accounts*. On
that account, choose *Reconnect*, and then *Connect with Google*. Sign in as that same account. The
migration carries on where it stopped. Nothing is lost.

Is it a family member's account? Then their own link asks for that account again. Tell them to
open the link once more and to sign in there. Does the link not ask? Then make them a new link,
and tell them first again.

## What is experimental {#what-is-experimental}

Some accounts and data types carry the label *Experimental* in the app. It means: built, but not
yet run against a real account of that kind. Then be sure to keep your old account, and check what
arrives. Unsure? Ask us before you connect the account.

Which ones those are, what cannot come along (yet), and what else is good to know, is on the page
[Known limitations](./known-limitations.html).

## Help {#help}

We help you personally.

- **In the app.** Is *Report a problem* in the menu? Then use it. We answer by email.
- **By email.** Write to [support@ownpace.eu](mailto:support@ownpace.eu), also when you have not
  signed in yet.
- **What to tell us.** Name the page, what you did, and the version number at the bottom of the
  menu or the page.
- **Never send** a password or any other sign-in code, or the contents of your mail or files.
- **Not through GitHub.** Do not report a problem there. GitHub is for developers, and anyone can
  read it.
- **Setup guides** for each provider are in the app under *Help*.

## Stopping {#stopping}

You may stop at any time.

- **Close your account yourself.** In the app, at the bottom of the *Team* page, under *Close this
  organisation*. The owner of the organisation can do that. Choose when your data is erased: at
  once, or after 7, 30 or 90 days. The page then tells you the date. Until that date you can
  reopen it on the same page, unless you chose at once.
- **Or ask us,** by email or with *Report a problem*, and name when your data should be erased. We
  close your account within 7 days, and tell you the date.
- **What stays.** The copies at your new provider, and your old account.
- **What you withdraw yourself.** Access you created yourself at a provider, such as an app
  password or the permission at Microsoft or Dropbox. We tell you which.
- **What we erase.** Your Ownpace sign-in account and your request for access. We take your Google
  address, and any family member's, off the list of test users.
