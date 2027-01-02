// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Start a migration: who, from, what, where to, and the check before it starts.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'scope.migrates': 'Copied',
  'scope.partial': 'Partial',
  'scope.doesNotMigrate': 'Not copied',
  'scope.title': 'What is copied, and what is not',
  'domain.email': 'Email',
  'domain.calendar': 'Calendar',
  'domain.contact': 'Contacts',
  'domain.file': 'Files',
  'domain.task': 'Tasks',
  // Start a migration (0153 T4): who it is for, which accounts are left,
  // what moves, connecting, where it goes, and one screen that checks and starts.
  'start.step': 'Step {n} of {total}',
  'start.who.heading': 'Who is it for?',
  'start.who.someoneNew': 'Someone new',
  'start.who.whose': 'Who signs in to the accounts?',
  'start.who.myself': 'I do',
  'start.who.someoneElse': 'They do, with a link',
  // With the person's name, once there is one (workplan 0189 T8; the owner on
  // question 9, 2026-12-27: "Use the name"). Dutch has no *they* for one person,
  // so *Zij zelf* read as *she herself* or as several people. English has one,
  // and both its forms keep the owner's words.
  'start.who.someoneElse.named': 'They do, with a link',
  'start.who.someoneElse.line':
    'They connect their own accounts, so their passwords never reach you. Where a link cannot be used, you sign in together.',
  'start.who.someoneElse.line.named':
    'They connect their own accounts, so their passwords never reach you. Where a link cannot be used, you sign in together.',
  'start.who.needName': 'Type a name first.',
  'start.who.peopleFailed': 'The people you migrate for could not be read. A new name still works.',
  'start.from.heading': 'Which account are you leaving or moving?',
  'start.from.hint': 'Tick each one you are leaving.',
  'start.from.otherMail': 'Another mail provider',
  'start.from.otherMail.inSentence': 'another mail provider',
  'start.from.needOne': 'Tick at least one account.',
  // OTHER WAYS TO CONNECT, without the wizard (0153 open question 5): the
  // source protocols, IMAP and, since workplan 0169, CalDAV, CardDAV and
  // WebDAV. JMAP is where things go only, so the fold does not name it.
  'start.from.other': 'Other ways to connect (IMAP, CalDAV, CardDAV, WebDAV)',
  'start.from.other.line':
    'Any other mail provider works: choose Another mail provider. Calendars and tasks, contacts and files can be read from any server that speaks CalDAV, CardDAV or WebDAV, a Nextcloud among them: choose its tile above.',
  'start.from.other.choose': 'Choose Another mail provider',
  'start.what.heading': 'What moves?',
  'start.what.hint': 'Each sign-in asks only for what you tick here.',
  'start.what.from': 'From {provider}',
  'start.what.notFrom': 'Not from {provider}: {types}.',
  'start.what.notFrom.apple.why': 'Apple offers no way into iCloud Drive for anyone outside Apple.',
  'start.what.notFrom.imap.why':
    "Over IMAP only mail is read: this does not work (yet) for a mail provider's calendar, tasks and contacts.",
  'start.what.needOne': 'Tick at least one thing to move.',
  // WHERE A MIGRATION'S FILES START (0153 open question 5, item 4): under
  // Files, all of the account or one folder, chosen once the account is
  // connected, when its folders can be listed.
  'start.what.files.legend': 'Which files',
  'start.what.files.all': 'All of {place}',
  'start.what.files.one': 'Only one folder',
  'start.what.files.one.line': 'You choose it once the account is connected.',
  // HOW MUCH (workplan 0170 §7.1, the owner's D2 to D4): every migration
  // copies its last 90 days first and the rest after, with no switch; a
  // migration can instead stop at those 90 days, to try a destination with
  // current data. Never the word *trial*: the person tries the destination.
  'start.what.amount.label': 'How much?',
  'start.what.amount.all': 'Everything',
  'start.what.amount.all.hint': 'The last 90 days come first, then everything older.',
  'start.what.amount.recent': 'Only the last 90 days',
  'start.what.amount.recent.hint': 'To try a new provider with your current data.',
  'start.what.amount.recent.why':
    "Mail, files and calendars from the last 90 days, and all contacts and tasks. Try as many providers as you like this way. You can copy everything later, from the migration's page, without starting over. Nothing older is deleted or changed.",
  'start.place.myDrive': 'My Drive',
  'start.what.photos': 'Photos',
  // A PROVIDER'S EXPORT UNDER ITS TILE (0153 open question 5, item 2): a tick
  // box where this build reads it, a line where it does not (0148 D7).
  'start.what.export.google-takeout': 'Photos: from a Takeout export',
  'start.what.export.apple-privacy': "iCloud Drive and photos: from Apple's export",
  'start.what.export.google-takeout.line':
    'You ask Google for the export yourself, and put it in your new files when it arrives.',
  'start.what.export.google-takeout.why':
    'Google lets other apps read only the photos they uploaded themselves, so its export is the one way to a whole library.',
  'start.what.export.askNow': 'It can take a few days to prepare, so ask for it now:',
  'start.connect.heading': 'Connect your accounts',
  // Above the Google cards, where there is more than one to sign in to
  // (workplan 0189 T11, F6). It said *Google asks for mail and files apart on
  // this service, so this takes {n} sign-ins.*, which counted and gave no
  // reason a person could use. {times} is one of the two below, and {what}
  // lists what each sign-in is for, from the kinds that were ticked.
  'start.connect.googleSignIns': 'You sign in at Google {times}: {what}. It is the same account each time.',
  'start.connect.googleSignIns.2': 'twice',
  'start.connect.googleSignIns.3': 'three times',
  'start.connect.googleSignIns.for': 'for {types}',
  // On each Google card after the first, in place of its own address box
  // (0189 T11, F6): the same address was typed three times.
  'start.connect.sameAddress': 'Same address as above',
  'start.connect.asks': 'One sign-in: {types}',
  'start.connect.check': 'Check the sign-in',
  'start.connect.as': 'Connected as {account}',
  'start.connect.which': 'Which account: {provider}',
  'start.connect.another': 'Another account',
  'start.connect.errored': 'Its last check did not pass.',
  'start.connect.tryAgain': 'Try again',
  'start.connect.needAll': 'Connect each account first.',
  'start.connect.together': 'A link cannot be used for {provider}. Sign in there together with {person}.',
  'start.connect.byLink': '{person} connects it themselves, with a link you make on the last screen.',
  'start.connect.byLinkFor': 'By link: {account}',
  'start.connect.theirAddress': 'Their email address at {provider}',
  'start.connect.saveAddress': 'Save the email address',
  'start.connect.addressNeeded': 'Type their email address first.',
  // A password account saved for the person (workplan 0174 §8.1, §8.2): its
  // server and account, and no password, which they type on the link's page.
  'start.forPerson.line': '{person} types the password themselves, on the page your link opens. It never reaches you.',
  'start.forPerson.save': 'Save for {person}',
  'start.forPerson.needed': 'Fill in the server and the account first.',
  'start.connect.exportNoSignIn': 'Photos need no sign-in: they come from the Takeout export.',
  // Apple's export, in Apple's words (workplan 0189, small finding s): every
  // sentence about an export is picked by whose export it is.
  'start.connect.exportNoSignIn.apple-privacy':
    "iCloud Drive and photos need no sign-in. They come from Apple's export.",
  'start.connect.folder.id': 'Which folder: its link or ID',
  'start.connect.folder.path': 'Which folder: its path',
  'start.connect.folder.google.hint': 'Open the folder in Google Drive and copy its address.',
  'start.connect.folder.box.hint': 'Open the folder in Box and copy its address.',
  'start.connect.folder.dropbox.hint': 'As Dropbox shows it, from the top folder: /Holiday/2019.',
  'start.connect.folder.browse.google': 'Show shared drives and shared folders',
  'start.connect.folder.browse.dropbox': 'Show shared folders',
  'start.connect.folder.found': 'Shared with this account',
  'start.connect.folder.drive': 'shared drive',
  'start.connect.folder.from': 'from {owner}',
  'start.connect.folder.notAdded': 'not added to this Dropbox, so it cannot be chosen',
  'start.connect.folder.none': 'Nothing is shared with this account: type the folder above.',
  'start.connect.folder.refused': 'The list could not be read:',
  'start.connect.needFolder': 'Say which folder, where only one folder moves.',
  'start.accountsFailed': 'Your saved accounts could not be read. A new account still works.',
  'start.to.row': 'Where {type} goes',
  'start.to.yours': 'Your accounts',
  'start.to.new': 'A new account',
  'start.to.add': 'Add {provider}',
  // Under a later row that asks for the same new account (the owner, 2026-12-24).
  'start.to.sameNew': 'Goes to the account you add above: {provider}.',
  'start.to.doesNotTake': '{provider} does not take {type}.',
  // A saved account whose last test found it does not take a ticked type
  // (the owner, 2026-10-04, on 0153's *not carried over*: "4. C, without D").
  'start.to.cannotTake.option': '{account} (does not take {type})',
  'start.to.cannotTake': 'Its last test found that {account} does not take {type}.',
  'start.to.cannotTake.why': 'What the test found',
  'start.to.cannotTake.retest': 'If the account has changed since, test it again on the Accounts page.',
  'start.to.leaveOut': 'Leave {type} out',
  'start.to.cannotTakeChosen': 'Choose an account that takes {type}.',
  'start.to.needAll': 'Add each new account first.',
  // Whose a password destination is, with *They do, with a link* (0174 §8.1).
  'start.to.whose': 'Whose account is {provider}?',
  'start.to.whose.mine': 'Mine, or the organisation’s: I connect it',
  'start.to.whose.theirs': '{person}’s own: they connect it with the link',
  'start.to.settingUp': 'Setting up…',
  // Leaving *Where does it go?* makes the person and the migrations (the UX sweep, 2026-10-17).
  'start.to.setUp': 'Set up',
  'start.to.setUp.line': 'This sets the migrations up, paused. Nothing is copied until you press Start.',
  // Said with it (workplan 0189 T13, F13): once the migrations are made, the
  // screens before this one are closed, and the browser's Back leaves the flow.
  // The plan's own second sentence said that the kinds of data can be changed
  // later on the migration's page. They cannot: that page changes how Google's
  // own documents are saved, how often it runs and its name. So this says what
  // a person can do, which the question before a delete then explains.
  'start.to.setUp.noBack':
    'After this you cannot come back to these screens. If something is not right, delete the migration on the Migrations page and set it up again.',
  'start.to.failed': 'Not set up: {migration}.',
  'start.to.exportFolder': 'Read from the folder {folder} in these files, once the export is put there.',
  // Two exports on one row: each is named, with the folder of its own.
  'start.to.exportFolder.named':
    'The {export} export is read from the folder {folder} in these files, once it is put there.',
  // What the export's row is called, and what its choice is called for a
  // screen reader, where Apple's export is on it. Google's alone is *Photos*.
  'start.to.export.apple-privacy': 'iCloud Drive and photos',
  'start.to.export.both': 'Photos and iCloud Drive',
  'start.to.exportRow.apple-privacy': 'Where iCloud Drive and photos go',
  'start.to.exportRow.both': 'Where photos and iCloud Drive go',
  // WHERE THE COPIES LAND, per migration (0153 open question 5, item 4).
  'start.to.lands': 'Where the copies land',
  'start.to.ownFolder': 'Put it in a folder of its own',
  'start.to.ownFolder.label': 'Folder',
  'start.to.ownFolder.hint': "Left empty, the copies go into the account's own folders.",
  'start.to.ownFolder.shared': 'Another migration sends the same kind of data here, so each gets a folder of its own.',
  'start.migrationName': '{person} — {provider} to {destination}',
  'start.check.intro': 'Everything is set up. Nothing is copied until you press Start.',
  'start.check.route': '{types}: {from} → {to}',
  'start.check.start': 'Start',
  // Free space at the destination, one line per pool (workplan 0171 T9, §6.3).
  // Unknown: said, Start allowed (D3 (a)). Known and short: Start held behind
  // *Start anyway* (D4 (a)).
  'start.check.space.fits': '{need} to copy; {free} free at {destination}.',
  // The count has no size for some of it (T14): at least so much, and below it
  // what has none. Nothing has a size: no need is said, and never *0 B*.
  'start.check.space.fits.atLeast': 'At least {need} to copy. {free} free at {destination}.',
  'start.check.space.free': '{free} free at {destination}.',
  'start.check.space.noSize': 'Your old account gives no size for this: {types}.',
  'start.check.space.short': '{need} to copy, but only {free} free at {destination}.',
  'start.check.space.short.why':
    'What does not fit is refused by the new provider, item by item, and listed for you. Make room or raise the quota first, then start.',
  'start.check.space.unknown': '{destination} does not tell us its free space.',
  'start.check.space.unknown.why': 'Check it at {destination} before you start: there is {need} to copy.',
  'start.check.space.unknown.why.atLeast': 'Check it at {destination} before you start. There is at least {need} to copy.',
  'start.check.space.unknown.look': 'Check it at {destination} before you start.',
  'start.check.space.startAnyway': 'Start anyway',
  // The question itself could not be asked: the reason follows, verbatim.
  'start.check.space.notRead': 'The free space in the new account could not be read:',
  // CALENDARS SOMEBODY ELSE SHARES WITH THE ACCOUNT (workplan 0171 T6, D1 (a)):
  // left to their owner's migration, listed with the count, each with its own
  // *Copy anyway*. The reader may be migrating somebody else, so the words say
  // "this account" and never "you".
  'start.check.notOwned.title': 'Calendars shared with this account',
  'start.check.notOwned.hint': "Left to their owner's migration, unless you tick them.",
  'start.check.notOwned.why':
    "A copy is a separate calendar: nobody else sees it, and after the switch its owner's changes no longer reach it. If the owner moves too, the calendar goes along with their own migration, and they can share it again there. Copy one anyway when its owner is not moving. A calendar of public holidays can be added again in the new account.",
  // On a migration's own page: the list is its last count's.
  'start.check.notOwned.later':
    'A calendar shared with this account later is not copied either. To see it in this list, pause the migration and open Review and start.',
  'start.check.notOwned.owner': 'Owner: {owner}',
  'start.check.notOwned.events.one': '{count} event',
  'start.check.notOwned.events.many': '{count} events',
  'start.check.notOwned.copy': 'Copy anyway, as a separate copy',
  // An account a person connected themselves: how many, and one tick for all of
  // them (ADR-0035 decision 5).
  'start.check.notOwned.calendars.one': '{count} calendar',
  'start.check.notOwned.calendars.many': '{count} calendars',
  'start.check.notOwned.unnamed': 'Names are not shown: the person connected this account themselves.',
  'start.check.notOwned.copyAll': 'Copy all of them anyway, as separate copies',
  'start.check.notOwned.untick': 'Without its tick a calendar is no longer copied. What is already there stays.',
  'start.check.notOwned.saving': 'Saving…',
  'start.check.notOwned.saved': 'Saved.',
  'start.check.notOwned.failed': 'Not changed:',
  // The appliance's list, whose choice stands in the migration's mapping file.
  'start.check.notOwned.file':
    "Left to their owner's migration. To copy one anyway, add its path to calendars.copyNotOwned in the mapping file and restart.",
  'start.check.notOwned.file.copied': 'Copied anyway, as a separate copy.',
  'start.check.waits': 'You can start once every count is in and each tick it asks for is ticked.',
  'start.check.waitsFor':
    'Waiting for {person} to connect. Make a link below and send it yourself: it is shown once. The status and counts appear here once they have connected.',
  'start.check.waitsForLink':
    'Its status and counts appear here once {person} has connected through the link above.',
  'start.check.startsWhenGranted': 'Once you have started, it starts by itself when {person} connects.',
  'start.check.waitsForACount': 'You can start once {person} has connected and a count is in.',
  // What the person's link asks for, both roles (0174 §8.1).
  'start.check.linkAsks.one': 'The link asks {person} for one account: {accounts}.',
  'start.check.linkAsks.many': 'The link asks {person} for {n} accounts: {accounts}.',
  // AN EXPORT'S MIGRATION, SET UP AND WAITING (0153 open question 5, item 2).
  'start.check.export.waits': 'Set up, and waiting for the Takeout export:',
  'start.check.export.ask': 'Ask Google for it, with only Google Photos ticked:',
  'start.check.export.put':
    'When it arrives, put its .zip files, as Google sends them, in the folder {folder} of {destination}.',
  'start.check.export.start': 'Then start it on its page, with Review and start: it counts the export first.',
  'start.check.export.guide': 'Asking for a Takeout, step by step',
  'start.check.export.waits.apple-privacy': "Set up, and waiting for Apple's export:",
  'start.check.export.ask.apple-privacy': 'Ask Apple for it, with iCloud Drive and iCloud Photos ticked:',
  'start.check.export.put.apple-privacy':
    'When it arrives, put its .zip files, as Apple sends them, in the folder {folder} of {destination}.',
  'start.check.export.guide.apple-privacy': 'Asking Apple for its export, step by step',
  'start.check.done': 'Done',
  'start.check.later':
    "You can close this page. {person}'s page keeps these migrations: once they have connected, start each one from its Details.",
  // A way out of the last screen without starting (the UX sweep, 2026-10-17).
  'start.check.notNow': 'Not now',
  'start.check.notNow.line': "They stay set up and paused on {person}'s page.",
  // WHAT HAPPENS WHEN YOU START (workplan 0189 T3, F12): above the Start button on
  // the last screen of this flow and on Review and start. Each sentence is a
  // promise and holds for every source. The one about mail stands only where
  // mail is copied. The old account is said as the Finish page says it.
  'start.happens.title': 'What happens when you start',
  'start.happens.body':
    'Ownpace copies what is listed above to the new account. You can close this page. The copying carries on. Nothing is deleted in the old account, and it keeps working until you close it yourself.',
  'start.happens.mail':
    'New mail keeps arriving there. Whoever writes to that address notices nothing until you switch over yourself.',
  'start.happens.pause': 'You can pause whenever you like.',
  // On the page a start lands on, once (`JustStarted.tsx`). Start runs the first
  // pass itself, and a pass can wait its turn, so *usually*.
  'start.started':
    'Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date.',
  'start.company.question': 'Is this a company account with an administrator?',
  'start.company.no': 'No',
  'start.company.yes': 'Yes',
  'start.what.orgApp.lead':
    "Your administrator can let Ownpace read the mail through your organisation's own OAuth app, with application permissions. That is also how a shared mailbox is read.",
  'start.what.orgApp.signIn': 'With the Microsoft sign-in',
  'start.what.orgApp.graph': "Through your organisation's app, with Microsoft Graph",
  'start.what.orgApp.imap': "Through your organisation's app, with IMAP",
  'start.moreOptions': 'More options',
  'start.appPassword': 'Use an app password instead',
  'start.serverSettings': 'Server settings',
  'start.serverSettings.filled': 'Server settings (filled in for {provider})',
  'start.to.nextcloudAddress': "Your Nextcloud's address",
  'start.to.nextcloudAddress.placeholder': 'cloud.example.eu',
  'start.to.nextcloudAddress.hint': 'The address you open Nextcloud at in your browser.',
  'start.to.heading': 'Where does it go?',
  'start.check.heading': 'Check, then start',
  // The question at Start (workplan 0109 T6, the path axis; the owner,
  // 2026-10-04: "side by side"): a start past the agreed tier's paths waits
  // for a yes, so both ways on are offered beside each other, with the price.
  'paths.atStart':
    'Starting now makes {after} migrations run at the same time (each kind of data counts as one), and your plan, {tier}, runs {paths}.',
  'paths.atStart.moveUp': 'Move up to {tier}',
  'paths.atStart.moveUp.what': '{paths} at the same time, for {monthly} a month. Everything here starts.',
  'paths.atStart.moveUp.button': 'Move up to {tier} and start',
  'paths.atStart.talkToUs': 'No plan runs that many at the same time. Contact us.',
  'paths.atStart.fits': 'Start what fits now',
  'paths.atStart.fits.what': '{count} of {total} start now, on {tier}. The rest stay set up, to start when fewer run.',
  'paths.atStart.fits.button': 'Start {count} of {total}',
  'paths.atStart.fits.none':
    'None of these fits beside what runs now. A migration gives its place back when it is finished; a paused one keeps it.',
  'paths.atStart.alpha': 'During the Alpha nothing waits for a yes and nothing is charged, so everything starts.',
  // The data's plan comes back with the first migration of a month in which
  // nothing ran (workplan 0189 T21): said before the press, with no yes asked.
  'paths.atStart.bringsBack':
    'Starting this makes this month bill {tier} again, {monthly} a month. The {moved} copied before counts while a migration runs.',
  'paths.atStart.bringsBackPicked':
    'Starting this makes this month bill {tier}, {monthly} a month. You picked that plan, and it counts while a migration runs.',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'scope.migrates': 'Wordt gekopieerd',
  'scope.partial': 'Gedeeltelijk',
  'scope.doesNotMigrate': 'Wordt niet gekopieerd',
  'scope.title': 'Wat wordt gekopieerd, en wat niet',
  'domain.email': 'E-mail',
  'domain.calendar': 'Agenda',
  'domain.contact': 'Contacten',
  'domain.file': 'Bestanden',
  'domain.task': 'Taken',
  // Migratie starten (0153 T4).
  'start.step': 'Stap {n} van {total}',
  'start.who.heading': 'Voor wie?',
  'start.who.someoneNew': 'Iemand nieuw',
  'start.who.whose': 'Wie meldt zich aan bij de accounts?',
  'start.who.myself': 'Ik',
  'start.who.someoneElse': 'Die persoon zelf, met een link',
  'start.who.someoneElse.named': '{person} zelf, met een link',
  'start.who.someoneElse.line':
    'Die persoon verbindt de eigen accounts zelf, zodat u de wachtwoorden nooit in handen krijgt. Waar geen link werkt, meldt u zich samen aan.',
  'start.who.someoneElse.line.named':
    '{person} verbindt de eigen accounts zelf, zodat u de wachtwoorden nooit in handen krijgt. Waar geen link werkt, meldt u zich samen aan.',
  'start.who.needName': 'Typ eerst een naam.',
  'start.who.peopleFailed': 'De lijst van mensen die u wenst te migreren kon niet worden gelezen. Een nieuwe naam werkt wel.',
  'start.from.heading': 'Welk account verlaat of migreert u?',
  'start.from.hint': 'Vink elk account aan dat u verlaat.',
  'start.from.otherMail': 'Een andere mailaanbieder',
  'start.from.otherMail.inSentence': 'een andere mailaanbieder',
  'start.from.needOne': 'Vink minstens één account aan.',
  'start.from.other': 'Andere manieren om te verbinden (IMAP, CalDAV, CardDAV, WebDAV)',
  'start.from.other.line':
    'Elke andere mailaanbieder werkt: kies Een andere mailaanbieder. Agenda’s en taken, contacten en bestanden kunnen worden gelezen van elke server die CalDAV, CardDAV of WebDAV spreekt, ook een Nextcloud: kies de tegel hierboven.',
  'start.from.other.choose': 'Een andere mailaanbieder kiezen',
  'start.what.heading': 'Wat wilt u migreren?',
  'start.what.hint': 'Elke aanmelding vraagt alleen om wat u hier aanvinkt.',
  'start.what.from': 'Van {provider}',
  'start.what.notFrom': 'Niet van {provider}: {types}.',
  'start.what.notFrom.apple.why': 'Apple biedt applicaties (buiten Apple) geen toegang tot iCloud Drive.',
  'start.what.notFrom.imap.why':
    'Via IMAP wordt alleen e-mail gelezen: dit werkt (nog) niet voor agenda, taken en contacten van een mailaanbieder.',
  'start.what.needOne': 'Vink minstens één ding aan om te migreren.',
  'start.what.files.legend': 'Welke bestanden',
  'start.what.files.all': 'Alles in {place}',
  'start.what.files.one': 'Alleen één map',
  'start.what.files.one.line': 'Die kiest u zodra het account verbonden is.',
  'start.what.amount.label': 'Hoeveel?',
  'start.what.amount.all': 'Alles',
  'start.what.amount.all.hint': 'Eerst de afgelopen 90 dagen, daarna alles wat ouder is.',
  'start.what.amount.recent': 'Alleen de afgelopen 90 dagen',
  'start.what.amount.recent.hint': 'Om een nieuwe aanbieder te proberen met uw actuele gegevens.',
  'start.what.amount.recent.why':
    "Mail, bestanden en agenda's van de afgelopen 90 dagen, en alle contacten en taken. Zo kunt u zoveel aanbieders proberen als u wilt. Later kunt u alles kopiëren, vanaf de pagina van de migratie, zonder opnieuw te beginnen. Niets wat ouder is, wordt verwijderd of gewijzigd.",
  'start.place.myDrive': 'Mijn Drive',
  'start.what.photos': "Foto's",
  'start.what.export.google-takeout': "Foto's: uit een Takeout-export",
  'start.what.export.apple-privacy': "iCloud Drive en foto's: uit de export van Apple",
  'start.what.export.google-takeout.line':
    'U vraagt de export zelf aan bij Google en zet hem in uw nieuwe bestanden zodra hij binnen is.',
  'start.what.export.google-takeout.why':
    "Google laat andere apps alleen de foto's lezen die via die app waren geüpload, dus de Takeout-export is de enige manier om alles te kopiëren.",
  'start.what.export.askNow': 'Het klaarzetten kan een paar dagen duren, dus vraag het alvast aan:',
  'start.connect.heading': 'Uw accounts verbinden',
  'start.connect.googleSignIns': 'U meldt zich {times} aan bij Google: {what}. Het is steeds hetzelfde account.',
  'start.connect.googleSignIns.2': 'twee keer',
  'start.connect.googleSignIns.3': 'drie keer',
  'start.connect.googleSignIns.for': 'voor {types}',
  'start.connect.sameAddress': 'Hetzelfde adres als hierboven',
  'start.connect.asks': 'Eén aanmelding: {types}',
  'start.connect.check': 'Aanmelding controleren',
  'start.connect.as': 'Verbonden als {account}',
  'start.connect.which': 'Welk account: {provider}',
  'start.connect.another': 'Een ander account',
  'start.connect.errored': 'De laatste controle is niet gelukt.',
  'start.connect.tryAgain': 'Opnieuw proberen',
  'start.connect.needAll': 'Verbind eerst elk account.',
  'start.connect.together': 'Bij {provider} werkt een link niet. Meld u daar samen met {person} aan.',
  'start.connect.byLink': '{person} verbindt zelf, met een link die u op het laatste scherm maakt.',
  'start.connect.byLinkFor': 'Met een link: {account}',
  'start.connect.theirAddress': 'Het adres van {person} bij {provider}',
  'start.connect.saveAddress': 'Adres bewaren',
  'start.connect.addressNeeded': 'Typ eerst het adres van {person}.',
  'start.forPerson.line': '{person} typt het wachtwoord zelf, op de pagina die uw link opent. Het komt nooit bij u terecht.',
  'start.forPerson.save': 'Bewaren voor {person}',
  'start.forPerson.needed': 'Vul eerst de server en het account in.',
  'start.connect.exportNoSignIn': "Foto's hebben geen aanmelding nodig: deze komen via de Takeout-export.",
  'start.connect.exportNoSignIn.apple-privacy':
    "iCloud Drive en foto's hebben geen aanmelding nodig. Ze komen uit de export van Apple.",
  'start.connect.folder.id': 'Welke map: de link of het ID',
  'start.connect.folder.path': 'Welke map: het pad',
  'start.connect.folder.google.hint': 'Open de map in Google Drive en kopieer het adres.',
  'start.connect.folder.box.hint': 'Open de map in Box en kopieer het adres.',
  'start.connect.folder.dropbox.hint': 'Zoals Dropbox het toont, vanaf de bovenste map, zoals: /Vakantie/2019.',
  'start.connect.folder.browse.google': 'Gedeelde drives en gedeelde mappen tonen',
  'start.connect.folder.browse.dropbox': 'Gedeelde mappen tonen',
  'start.connect.folder.found': 'Gedeeld met dit account',
  'start.connect.folder.drive': 'gedeelde drive',
  'start.connect.folder.from': 'van {owner}',
  'start.connect.folder.notAdded': 'niet aan deze Dropbox toegevoegd, dus niet te kiezen',
  'start.connect.folder.none': 'Er is niets met dit account gedeeld: vul de map hierboven in.',
  'start.connect.folder.refused': 'De lijst kon niet worden gelezen:',
  'start.connect.needFolder': 'Geef de map op, waar maar één map meegaat.',
  'start.accountsFailed': 'Uw bewaarde accounts konden niet worden gelezen. Een nieuw account werkt wel.',
  'start.to.row': 'Waar {type} naartoe gaat',
  'start.to.yours': 'Uw accounts',
  'start.to.new': 'Een nieuw account',
  'start.to.add': '{provider} toevoegen',
  'start.to.sameNew': 'Gaat naar het account dat u hierboven toevoegt: {provider}.',
  'start.to.doesNotTake': '{provider} neemt geen {type} aan.',
  'start.to.cannotTake.option': '{account} (neemt geen {type} aan)',
  'start.to.cannotTake': 'Bij de laatste test bleek dat {account} geen {type} aanneemt.',
  'start.to.cannotTake.why': 'Wat de test vond',
  'start.to.cannotTake.retest': 'Is het account sindsdien veranderd, test het dan opnieuw op de pagina Accounts.',
  'start.to.leaveOut': 'Laat {type} weg',
  'start.to.cannotTakeChosen': 'Kies een account dat {type} aanneemt.',
  'start.to.needAll': 'Voeg eerst elk nieuw account toe.',
  'start.to.whose': 'Van wie is het account bij {provider}?',
  'start.to.whose.mine': 'Van mij of van de organisatie: ik verbind het',
  'start.to.whose.theirs': 'Van {person} zelf: die verbindt het met de link',
  'start.to.settingUp': 'Bezig met klaarzetten…',
  'start.to.setUp': 'Klaarzetten',
  'start.to.setUp.line':
    'Dit zet de migraties klaar, gepauzeerd. Er wordt niets gekopieerd tot u op Starten drukt.',
  'start.to.setUp.noBack':
    'Hierna kunt u niet meer terug naar deze schermen. Klopt er iets niet? Verwijder dan de migratie op de pagina Migraties en zet die opnieuw klaar.',
  'start.to.failed': 'Niet klaargezet: {migration}.',
  'start.to.exportFolder': 'Gelezen uit de map {folder} in deze bestanden, zodra de export daar staat.',
  'start.to.exportFolder.named':
    'De export van {export} wordt gelezen uit de map {folder} in deze bestanden, zodra hij daar staat.',
  'start.to.export.apple-privacy': "iCloud Drive en foto's",
  'start.to.export.both': "Foto's en iCloud Drive",
  'start.to.exportRow.apple-privacy': "Waar iCloud Drive en foto's naartoe gaan",
  'start.to.exportRow.both': "Waar foto's en iCloud Drive naartoe gaan",
  'start.to.lands': 'Waar de kopieën komen',
  'start.to.ownFolder': 'In een eigen map zetten',
  'start.to.ownFolder.label': 'Map',
  'start.to.ownFolder.hint': 'Leeg gelaten komen de kopieën in de eigen mappen van het account.',
  'start.to.ownFolder.shared': 'Een andere migratie stuurt hetzelfde soort gegevens hierheen, dus elk krijgt een eigen map.',
  'start.migrationName': '{person} — {provider} naar {destination}',
  'start.check.intro': 'Klaargezet en gepauzeerd: er wordt niets gekopieerd vóór Starten.',
  'start.check.route': '{types}: {from} → {to}',
  'start.check.start': 'Starten',
  'start.check.space.fits': '{need} te kopiëren; {free} vrij bij {destination}.',
  'start.check.space.fits.atLeast': 'Minstens {need} te kopiëren. {free} vrij bij {destination}.',
  'start.check.space.free': '{free} vrij bij {destination}.',
  'start.check.space.noSize': 'Uw oude account geeft hiervan geen grootte: {types}.',
  'start.check.space.short': '{need} te kopiëren, maar slechts {free} vrij bij {destination}.',
  'start.check.space.short.why':
    'Wat niet past, weigert de nieuwe aanbieder item voor item, en u ziet welke. Maak eerst ruimte of verhoog het quotum, en start dan.',
  'start.check.space.unknown': '{destination} vertelt ons niet hoeveel ruimte vrij is.',
  'start.check.space.unknown.why': 'Kijk het na bij {destination} voordat u start: er is {need} te kopiëren.',
  'start.check.space.unknown.why.atLeast': 'Kijk het na bij {destination} voordat u start. Er is minstens {need} te kopiëren.',
  'start.check.space.unknown.look': 'Kijk het na bij {destination} voordat u start.',
  'start.check.space.startAnyway': 'Toch starten',
  'start.check.space.notRead': 'De vrije ruimte in het nieuwe account kon niet worden gelezen:',
  'start.check.notOwned.title': "Agenda's die met dit account gedeeld zijn",
  'start.check.notOwned.hint': 'Overgelaten aan de migratie van de eigenaar, tenzij u ze aanvinkt.',
  'start.check.notOwned.why':
    'Een kopie is een losse agenda: niemand anders ziet die, en na de overstap komen wijzigingen van de eigenaar er niet meer in. Stapt de eigenaar ook over, dan gaat de agenda mee met diens eigen migratie, en kan de eigenaar die daar opnieuw delen. Kopieer een agenda toch als de eigenaar niet overstapt. Een agenda met feestdagen kunt u in het nieuwe account opnieuw toevoegen.',
  'start.check.notOwned.later':
    'Een agenda die later met dit account wordt gedeeld, gaat ook niet mee. Pauzeer de migratie en open Controleer en start om die in deze lijst te zien.',
  'start.check.notOwned.owner': 'Eigenaar: {owner}',
  'start.check.notOwned.events.one': '{count} afspraak',
  'start.check.notOwned.events.many': '{count} afspraken',
  'start.check.notOwned.copy': 'Toch kopiëren, als eigen kopie',
  'start.check.notOwned.calendars.one': '{count} agenda',
  'start.check.notOwned.calendars.many': "{count} agenda's",
  'start.check.notOwned.unnamed': 'Namen worden niet getoond: de persoon heeft dit account zelf verbonden.',
  'start.check.notOwned.copyAll': 'Allemaal toch kopiëren, als eigen kopie',
  'start.check.notOwned.untick': 'Zonder vinkje wordt een agenda niet meer gekopieerd. Wat er al staat, blijft.',
  'start.check.notOwned.saving': 'Opslaan…',
  'start.check.notOwned.saved': 'Opgeslagen.',
  'start.check.notOwned.failed': 'Niet gewijzigd:',
  'start.check.notOwned.file':
    'Overgelaten aan de migratie van de eigenaar. Wilt u er een toch kopiëren, zet dan het pad onder calendars.copyNotOwned in het mappingbestand en herstart.',
  'start.check.notOwned.file.copied': 'Wordt toch gekopieerd, als eigen kopie.',
  'start.check.waits': 'U kunt starten zodra elke telling binnen is en elk gevraagd vinkje staat.',
  'start.check.waitsFor':
    'Wacht tot {person} verbindt. Maak hieronder een link en stuur die zelf; deze wordt één keer getoond. De status en tellingen verschijnen hier zodra de verbinding er is.',
  'start.check.waitsForLink': 'De status en tellingen verschijnen hier zodra {person} via de link hierboven verbonden is.',
  'start.check.startsWhenGranted':
    'Zodra u hebt gestart, start deze vanzelf wanneer {person} verbindt.',
  'start.check.waitsForACount': 'U kunt starten zodra {person} verbonden is en er een telling binnen is.',
  'start.check.linkAsks.one': 'De link vraagt {person} om één account: {accounts}.',
  'start.check.linkAsks.many': 'De link vraagt {person} om {n} accounts: {accounts}.',
  'start.check.export.waits': 'Klaargezet, en wacht op de Takeout-export:',
  'start.check.export.ask': "Vraag aan bij Google, met alleen Google Foto's aangevinkt:",
  'start.check.export.put':
    'Zet de .zip-bestanden zoals bij Google gedownload in de map {folder} van {destination}.',
  'start.check.export.start':
    'Start daarna de migratie, met Controleer en start: eerst wordt de export geteld.',
  'start.check.export.guide': 'Een Takeout aanvragen, stap voor stap',
  'start.check.export.waits.apple-privacy': 'Klaargezet, en wacht op de export van Apple:',
  'start.check.export.ask.apple-privacy': "Vraag aan bij Apple, met iCloud Drive en iCloud-foto's aangevinkt:",
  'start.check.export.put.apple-privacy':
    'Zet de .zip-bestanden zoals bij Apple gedownload in de map {folder} van {destination}.',
  'start.check.export.guide.apple-privacy': 'De export bij Apple aanvragen, stap voor stap',
  'start.check.done': 'Klaar',
  'start.check.later':
    'U kunt deze pagina sluiten. De pagina van {person} bewaart deze migraties: start elke migratie via Details zodra de verbinding er is.',
  'start.check.notNow': 'Nu niet',
  'start.check.notNow.line': 'Ze blijven gepauzeerd klaarstaan op de pagina van {person}.',
  'start.happens.title': 'Wat er gebeurt als u start',
  'start.happens.body':
    'Ownpace kopieert wat hierboven staat naar het nieuwe account. U kunt deze pagina sluiten. Het kopiëren gaat gewoon door. In het oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt.',
  'start.happens.mail':
    'Nieuwe mail blijft daar binnenkomen. Wie naar dat adres schrijft, merkt niets tot u zelf overstapt.',
  'start.happens.pause': 'U kunt altijd pauzeren.',
  'start.started':
    'Gestart. Het kopiëren begint vanzelf, meestal binnen een paar minuten. Deze pagina werkt zichzelf bij.',
  'start.company.question': 'Is dit een bedrijfsaccount met een beheerder?',
  'start.company.no': 'Nee',
  'start.company.yes': 'Ja',
  'start.what.orgApp.lead':
    'Uw beheerder kan Ownpace de e-mail laten lezen via de eigen oauth-app van uw organisatie, met toepassingsmachtigingen. Zo wordt ook een gedeelde mailbox gelezen.',
  'start.what.orgApp.signIn': 'Met de aanmelding bij Microsoft',
  'start.what.orgApp.graph': 'Via de app van uw organisatie, met Microsoft Graph',
  'start.what.orgApp.imap': 'Via de app van uw organisatie, met IMAP',
  'start.moreOptions': 'Meer opties',
  'start.appPassword': 'Liever een app-wachtwoord gebruiken',
  'start.serverSettings': 'Serverinstellingen',
  'start.serverSettings.filled': 'Serverinstellingen (ingevuld voor {provider})',
  'start.to.nextcloudAddress': 'Het adres van uw Nextcloud',
  'start.to.nextcloudAddress.placeholder': 'cloud.example.eu',
  'start.to.nextcloudAddress.hint': 'Het adres waarop u Nextcloud in uw browser opent.',
  'start.to.heading': 'Waar gaat het naartoe?',
  'start.check.heading': 'Controleren, dan starten',
  'paths.atStart':
    'Nu starten laat {after} migraties gelijktijdig lopen (elke soort gegevens telt als één), en uw pakket, {tier}, laat er {paths} lopen.',
  'paths.atStart.moveUp': 'Ga naar {tier}',
  'paths.atStart.moveUp.what': '{paths} tegelijk, voor {monthly} per maand. Alles hier start.',
  'paths.atStart.moveUp.button': 'Ga naar {tier} en start',
  'paths.atStart.talkToUs': 'Geen pakket laat er zoveel gelijktijdig lopen. Neem contact op met ons.',
  'paths.atStart.fits': 'Start wat nu past',
  'paths.atStart.fits.what': '{count} van {total} starten nu, op {tier}. De rest blijft klaarstaan, om te starten als er minder lopen.',
  'paths.atStart.fits.button': 'Start {count} van {total}',
  'paths.atStart.fits.none':
    'Geen hiervan past naast wat al actief is. Een migratie afronden geeft een plek vrij; een gepauzeerde houdt die vast.',
  'paths.atStart.alpha':
    'Tijdens de Alpha hoeft u hier niets voor te kiezen en kost het niets. Alles start gewoon.',
  'paths.atStart.bringsBack':
    'Als u dit start, kost deze maand weer {tier}, {monthly} per maand. De {moved} die eerder is gekopieerd, telt mee zolang er een migratie loopt.',
  'paths.atStart.bringsBackPicked':
    'Als u dit start, kost deze maand {tier}, {monthly} per maand. U hebt dat pakket gekozen, en het telt zolang er een migratie loopt.',
};
