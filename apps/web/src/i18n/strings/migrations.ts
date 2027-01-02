// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The migrations list and a migration's own page: its steps, state, runs, pace and what needs attention.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  // ADR-0035 decision 5, the owner's option C (2026-10-03): for an account the
  // person connected through their own grant, the provider's words and the
  // items' names stay off the owner's pages.
  'failure.withheld':
    "The provider's own message is not shown: the person connected this account themselves, and it can name their files. Support can read it by the reference.",
  // The pace, said where a migration is read (workplan 0157 T5): on Free,
  // outside the alpha, one pass a day of at most 50 minutes, the next pass's
  // time on the migration's own page, and the way to more.
  'pace.free.label': 'Free:',
  'pace.free.oneMigration': 'one pass a day, up to 50 minutes.',
  'pace.free.eachMigration': 'one pass a day for each migration, up to 50 minutes.',
  'pace.free.next': 'Next pass: {time}.',
  'pace.free.higher': 'A higher plan copies pass after pass.',
  // A slower step a visit ended (workplan 0157 T7): the morning mail said
  // *"Everything is in step, so we now look for changes less often"*, and
  // opening the migration brought back the hour. Said once, on that visit.
  'cadence.broughtBack.sixHourly':
    'Everything was in step, so we switched to sync every 6 hours. Opening this migration brought back every hour, for the next 14 days.',
  'cadence.broughtBack.daily':
    'Everything was in step, so we switched to sync once a day. Opening this migration brought back every hour, for 14 days.',
  'cadence.broughtBack.keep': 'To keep it hourly, choose Hourly under How often to look for changes.',
  'mappings.title': 'Migrations',
  'mappings.new': 'Start a migration',
  'mappings.empty.title': 'No migrations yet',
  'mappings.empty.hint': 'Start one: who it is for, where from, what, and where to.',
  'mappings.empty.cta': 'Start a migration',
  'mappings.action.triggerSync': 'Sync now',
  // Free's pace held a press (workplan 0157 T2, `free_pace`): one pass a day,
  // and when the next one starts. The server's `message` is the English.
  'mappings.sync.freePace':
    'On Free a migration runs one pass a day. Its next pass starts at {time}. A higher plan looks for changes as often as every 15 minutes.',
  'mappings.action.pause': 'Pause',
  'hub.connections': 'From {source} to {target}',
  // Where the copies land (0153 open question 5, item 4).
  'hub.lands.folder': 'The copies land in the folder {folder} of the new account.',
  'hub.lands.merged': "The copies land in the new account's own folders.",
  // WHERE ITS FILES START (0153 open question 5, item 4), said beside where
  // the copies land.
  'hub.filesFrom.all': 'Its files are read from {place}.',
  'hub.filesFrom.path': 'Its files are read from {folder} only.',
  'hub.filesFrom.id': 'Its files are read from one folder only: {folder}.',
  // A MIGRATION OF ONLY THE LAST 90 DAYS (workplan 0170 §7.2): its chip
  // beside the stage, and the one way to everything, with its confirmation.
  // Nothing goes the other way, from everything back to 90 days.
  'hub.window.chip': 'Last 90 days',
  'hub.window.copyEverything': 'Copy everything',
  'hub.window.copyEverything.confirm': 'Copy everything older too? What is there stays.',
  'hub.window.copyEverything.saving': 'Saving…',
  'hub.window.copyEverything.failed': 'Not changed:',
  'hub.details': 'Details',
  'hub.migrationId': 'Migration ID:',
  'timeLeft.label': 'How long:',
  'timeLeft.gmailDays': 'About {low} to {high} days, because Google lets a mailbox download {ceiling} GB a day.',
  'timeLeft.gmailWithinADay':
    'Within a day, because this mailbox holds less than the {ceiling} GB Google lets one download a day.',
  'timeLeft.notKnownYet': 'Depends on the provider; we will know after the first hour.',
  'timeLeft.filesLater': 'The files: we will know after the first hour.',
  'timeLeft.copying.days': 'About {low} to {high} days more, from the last {n} passes.',
  'timeLeft.copying.hours': 'About {low} to {high} hours more, from the last {n} passes.',
  'timeLeft.copying.upToDays': 'Up to {high} days more, from the last {n} passes.',
  'timeLeft.copying.upToHours': 'Up to {high} hours more, from the last {n} passes.',
  'timeLeft.slowedBy': 'Slowed by {provider}.',
  'timeLeft.afterThreePasses': 'We will know after three passes; {n} so far.',
  // What Pause does, under the migration page's bar while it is offered
  // (0145 T7 (b)): one sentence, and the rest folded.
  'mappings.action.pause.hint': 'Pausing loses nothing, and Review and start carries on where it stopped.',
  'mappings.action.pause.why':
    'No new passes are started. A pass already running stops copying new items within about fifteen seconds, and finishes the ones it has begun. A very large file can take longer.',
  'mappings.action.startSync': 'Sync now',
  // 0037 T2: a paused mapping's row leads to the confirm screen — the Play
  // button it used to render could only earn a 409.
  'mappings.action.reviewAndStart': 'Review and start',
  'mappings.action.delete': 'Delete',
  // 0037 T5: mapping deletion destroys config and ledger linkage, so the
  // button arms with the mapping's own name (hard rule 2's posture).
  // WHAT GOES, AND WHAT IS NOT TOUCHED (owner, 2026-09-03). The old sentence
  // asked for the migration's name to be typed, which is the gate you build
  // for something unrecoverable. This removes rows in our own database; the
  // mail, calendars and files at either provider are not reached at all.
  // Saying which is which is the part that makes one press enough.
  // WHAT SETTING IT UP AGAIN DOES (owner, 2026-09-23). The fold ended "copies
  // nothing twice", the half that sounds safe. A new migration does recognise
  // what is already there (ADR-0020: the writers match by Message-ID, UID or
  // path), but a match is ADOPTED, and an adopted item never follows its
  // source again (`classifyKnownItem` answers 'leave-adopted'). A copy that
  // was deleted or moved on the new side matches nothing, so it is copied
  // back. Pausing keeps the record, and with it the updates.
  'mappings.delete.explain':
    'This removes only the migration’s settings and record from Ownpace. Nothing in the old account or the new account is touched.',
  'mappings.delete.more':
    'No mail, calendars, tasks, contacts or files are deleted anywhere. Set the same migration up again later and it recognises what is already there and copies only what is new. What it finds already there is no longer updated when it changes in the old account, and anything you deleted or moved in the new account comes back. To keep changes flowing, pause the migration instead.',
  'mappings.delete.confirm': 'Delete migration',
  'mappings.delete.cancel': 'Cancel',
  'mappings.delete.failed': 'The migration was not deleted.',
  'evidence.reported.title': 'The old provider itself reported the object gone.',
  'evidence.trashed.title': 'Found in the owner’s Deleted Items.',
  'evidence.inferred.title': 'Missing from complete scans: a suspicion, never applied.',
  // The chip's word for each evidence token (the owner, 2026-10-18): the
  // token itself closes the chip's title, and the API keeps it.
  'evidence.reported': 'Reported by the old provider',
  'evidence.trashed': "In the old account's bin",
  'evidence.inferred': 'Assumed: missing from full scans',
  'guidance.summary': 'What this means and what you can do',
  'lifecycle.paused': 'This migration has not started (paused).',
  // *Rename* beside a migration's title (0153 open question 5, item 4).
  'hub.rename': 'Rename',
  'hub.rename.label': 'Name of this migration',
  'hub.rename.save': 'Save',
  'hub.rename.saving': 'Saving…',
  'hub.rename.failed': 'Not renamed:',
  'hub.fallbackTitle': 'Migration',
  'hub.orderIntro': 'Work them from the top, in this order.',
  'hub.noId': 'No mapping id in the address.',
  'hub.detailError': "Could not read this migration's details.",
  'hub.detailError.retry': 'Try again',
  // A MIGRATION THAT IS NOT HERE (workplan 0189 T16, finding F33). The page
  // said *Could not read this migration's details. Try again* for it, and
  // went on offering its report and its seven steps. There is nothing to try
  // again, so it says what is so, that nothing was changed, and the way back.
  'hub.notHere':
    'This migration is not here. It may have been deleted, or it belongs to another organisation. Nothing was changed.',
  'hub.notHere.back': 'Back to Migrations',
  // One sentence for a source and a destination alike (the owner, 2026-11-25:
  // "Ok"): a destination is written to, never read, so "nothing reads" was
  // the wrong verb for one.
  'hub.grantWithdrawn': 'The person being migrated withdrew their permission on {date}, so this migration copies nothing.',
  'hub.grantWithdrawn.next': 'If they agree to continue, press Ask again on their link, or make them a new link. Links are per person: see Links below.',
  'hub.deletions.name': 'Deletions',
  'hub.deletions.blurb': 'Deleted in the old account and still in the new one. You decide whether they stay.',
  'hub.moves.name': 'Moves',
  'hub.moves.blurb':
    'Items that were moved in the old account after they were copied. An old copy is removed only when you remove it, or by automatic removal if you turned that on.',
  'hub.failures.name': 'Failures',
  'hub.failures.blurb':
    'Items that could not be copied and now wait for you to decide. These block finishing.',
  'hub.sharing.name': 'Sharing',
  'hub.sharing.blurb':
    'Who could reach what you shared. Note it before you switch. Share it again at the new provider afterwards.',
  'hub.check.name': 'Check',
  'hub.check.blurb': 'Compare the two accounts and sample the content.',
  'hub.confirmed.name': 'Confirmed',
  'hub.confirmed.blurb': 'What is in the new account, item by item, and what was compared.',
  'hub.finish.name': 'Finish',
  // Under each step page of a migration, the way on to the next (NextStepLink).
  'hub.nextStep': 'Next step: {step} →',
  // Where a step page is in the list of seven, beside the way on (workplan 0189 T1, F22).
  'hub.stepOf': 'Step {n} of {total}.',
  'hub.allSteps': 'All seven steps',
  'hub.finish.blurb':
    'The checklist for switching over, to end the migration.',
  'runs.title': 'Run history',
  'runs.blurb':
    'Every pass this migration has made, newest first, with what each one said.',
  'runs.empty': 'No passes have run yet. They appear here after the first pass.',
  'runs.truncated': 'Showing the newest passes only. Older ones exist but are not listed.',
  'runs.eventsTruncated': 'Newest log entries only. Earlier ones are not shown.',
  'runs.error': "Could not read this migration's run history.",
  'runs.items.one': '1 item this pass',
  'runs.items.many': '{n} items this pass',
  // A run whose process was killed (a deploy, no memory left): it could not
  // say what it did, so its row says this in place of a count (2026-12-23).
  'runs.cutOff.pass':
    'This pass was cut off before it was done. What it copied is kept, and the next pass carries on.',
  'runs.cutOff.readBack': 'This read-back was cut off before it was done. What was read back is kept.',
  'runs.errors.one': '1 error',
  'runs.errors.many': '{n} errors',
  // The worker's own lines, verbatim and English (the prose boundary): the
  // frame says so, and the list is marked lang="en" (UX sweep, 2026-10-17).
  'runs.events': 'Technical log',
  // An answer the page's schema refused, on a signed-in page (reported
  // 2026-09-29): `serverMessage` says this where it used to show zod's JSON,
  // most likely after the API and the web app were updated apart. {reference}
  // is the one the server keeps the report under, with where the answer did
  // not fit (`unreadable-answer.ts`). The owner's wording, both languages
  // (2026-09-29), and the owner's "Log it" for the reference.
  'answer.unreadable':
    'The server answered in a form this page does not know. Reload the page; if it stays like this, report it to support, and mention: reference {reference}.',
  // A fault on our side (a 500 whose sentence carries `Reference 0a1b2c3d`,
  // `serverFault`): the server's sentence is English only, so `serverMessage`
  // says this in the reader's language and keeps the reference, in the same
  // capitalised form, so it can be quoted to us.
  'answer.fault':
    'Something went wrong on our side, not something your input caused. Try again in a moment. Reference {reference}: mention it when you contact us.',
  // A request that got no answer, or a gateway's (502, 503, 504) with no
  // sentence of ours in it (the owner, 2026-10-14): axios's English
  // ("Network Error", "Request failed with status code 502") reached the
  // screen in either language. `serverMessage` says this instead, in the
  // words `acceptance.unreachable` already used, and keeps axios's own words
  // in the browser console.
  'answer.unreachable': 'The service could not be reached. Check your connection and try again.',
  // The progress page (workplan 0122). The SAME reader as the grant page above
  // — no account, no jargon, second person — asking a different question:
  // has my mail arrived yet. So the states are sentences rather than the
  // operator's chips, and every count says what it counts.
  'view.title': 'Your migration',
  // A progress page that no longer opens (workplan 0189 T5, F25): the stop is on
  // that page only, so it says that the access can be ended without it.
  'view.unusable.stop':
    'You do not need this page to end the access. At your own provider, remove Ownpace from the apps that have access, or change the password you gave.',
  'view.loading': 'One moment…',
  'view.who': '{organisation} is migrating your email, calendar and files to a new provider.',
  // One sentence per state, in a person's words (workplan 0176 D1, §15): the
  // old link's page takes them too, since it shares them.
  'view.state.active': 'Copying is in progress.',
  'view.state.paused': 'Copying is on hold at the moment.',
  'view.state.cutover': 'Your new account is now the one in use.',
  'view.state.done': 'The copy is complete.',
  'view.state.continuous': 'Anything new on your old account is still copied.',
  'view.notStarted': 'Nothing has been copied yet.',
  'view.notStarted.why':
    'Migration has not started, so there is nothing to count here yet. That is normal for the first day or two: a migration begins once everything it needs is connected, and this page fills in on its own. Nothing is missing and nothing has gone wrong.',
  'view.copied.one': '{count} copied',
  'view.copied.many': '{count} copied',
  'view.upToDate': 'Up to date as of {date}.',
  'view.lastWorked': 'Still copying; last worked on {date}.',
  'view.notYet': 'Not started yet.',
  'view.attention.one': '{count} item needs someone to look at it.',
  'view.attention.many': '{count} items need someone to look at them.',
  'view.retrying.one': '{count} item is being tried again.',
  'view.retrying.many': '{count} items are being tried again.',
  'view.moved': '{bytes} moved so far.',
  // Every failure category, re-voiced for a reader who cannot act on them
  // — see i18n/view-failure-key.ts. Never the provider's own prose: that
  // names files, and it does not cross (workplan 0122 §3).
  'view.failure.authExpired': 'The connection to your account needs renewing. {who} can do it.',
  'view.failure.rateLimited': 'Your provider automatically asked us to slow down. This carries on by itself.',
  'view.failure.quotaExceeded': 'A daily limit was reached. Copying goes on by itself tomorrow.',
  'view.failure.policyRefused': 'Some items were left out by the settings of this copy, not by either account.',
  'view.failure.tooLarge':
    'Some files were left out: they are too large to copy in one go.',
  'view.failure.internalAddress':
    'This service does not connect to the address given for one of your accounts. {who} can change it.',
  // A fault of ours (workplan 0182 T10), in the owner's words of 2026-12-02:
  // *"Approved"*. Nothing for this reader to do, nor for whoever sent the link.
  'view.failure.faultOnOurSide':
    'Something went wrong on our side, not at any of your accounts. It carries on once it is put right.',
  'view.failure.sourceRefused':
    'Your old account would not release some items. Nothing was sent to your new account.',
  // The one this reader can often act on alone: the account is theirs.
  'view.failure.targetFull':
    'Your new account is full: some items no longer fit. Make room there, or ask {who} for help.',
  'view.failure.targetRefused': 'Your new account would not accept some items.',
  'view.failure.formatRefused':
    'Your new account refuses some file types. {who} can change that.',
  'view.failure.network': 'A server could not be reached. This is usually brief and retries itself.',
  'view.failure.unknown':
    'Something went wrong that the system does not know yet. {who} may be able to see more.',
  'view.failure.side.source': 'It was your old account.',
  'view.failure.side.target': 'It was your new account.',
  'view.until': 'This page works until {date}.',
  'view.readOnly': 'This page only shows numbers; it holds nothing from your account.',
  // Stopping, without the blame (workplan 0176 D2, §9.1): what stopped, and when.
  'view.state.withdrawn': 'Copying stopped on {date}.',
  // A destination's password removed on the progress page (0174 §4.3) holds
  // the migrations into it; it is not the source's access taken back (the
  // owner's decisions of 2026-11-26, change 1, in the owner's words).
  'view.state.destinationRemoved':
    'The password for {destination} was removed on {date}, so copying into it waits. Your {source} account was not touched, and nothing was deleted. {who} can send you a new link.',
  'view.grant.title': 'The access you gave',
  'view.grant.body': '{organisation} reads your Google account for this migration because you allowed it.',
  'view.grant.whatHappens': 'Stopping ends the copying from this account. What was already copied stays where it was copied to.',
  // THE STOP, A SCREEN OF ITS OWN (workplan 0176 T5, first half; D2; §9.1,
  // §15): the button says what it stops, the question its own screen, two
  // answers of one size. In step A a stop is final at once, and says so.
  'view.grant.wholeApp': 'Google ends everything you allowed Ownpace. All copying from this account then stops.',
  'view.grant.withdraw': 'Stop copying',
  'view.grant.withdrawing': 'Stopping…',
  'view.stop.title': 'Stop copying from {account}?',
  'view.stop.body':
    'Ownpace then stops reading this account. What is already copied stays at {destination}. Nothing is deleted at {provider}.',
  'view.stop.body.anywhere':
    'Ownpace then stops reading this account. What is already copied stays where it was copied to. Nothing is deleted at {provider}.',
  'view.stop.final': 'Continuing later needs a new link from {who}.',
  'view.stop.no': 'No, do not stop',
  'view.stop.yes': 'Yes, stop',
  'view.stopped.title': 'Copying has stopped',
  'view.stopped.confirmed': '{provider} confirmed it. Ownpace can no longer reach this account.',
  'view.stopped.notConfirmed':
    'The permission is deleted here, so Ownpace cannot use it. {provider} did not confirm. To be sure, remove Ownpace yourself from the list of apps at {provider}:',
  // Not that all that was copied is still there: the migration can have started over before (workplan 0190 T10).
  'view.stopped.nothingDeleted': 'Nothing was deleted at {provider}. What is at {destination} already stays there.',
  'view.stopped.nothingDeleted.anywhere': 'Nothing was deleted at {provider}. What was copied already stays where it is now.',
  'view.stopped.nothingToDo': 'You do not have to do anything.',
  'view.stopped.allowed': 'Stopping is allowed.',
  'view.stopped.later': 'Want to continue later? Ask {who}.',
  'view.stopped.readsNothing': 'Ownpace reads nothing from {account} any more.',
  'view.withdrawn.check': '{provider} lists the apps that still have access:',
  // A PERSON'S progress page (ADR-0035, amended 2026-09-29; 0153 T5 (b), slice
  // 3), in a person's words (workplan 0176 D1, D14, §10, §15).
  'view.person.title': 'How far is the copying?',
  'view.person.who': '{who} copies your email, calendar and files to a new provider. This page shows how far that is.',
  // With what was asked, once the page knows it (workplan 0189 T7, small finding
  // f): the line above named email, calendar and files whatever was copied.
  // `{what}` is the kinds of the person's migrations, as the link page's first
  // screen lists them. The line above stays for a page with nothing started.
  'view.person.whoWhat': '{who} copies your {what} to a new provider. This page shows how far that is.',
  // Under the one link (workplan 0176 T4, §8): accounts that are not
  // connected yet, said on the page that shows, with the way to the steps.
  'view.person.waiting.one': '1 account is not connected yet.',
  'view.person.waiting': '{n} accounts are not connected yet.',
  'view.person.connect.one': 'Connect it now',
  'view.person.connect': 'Connect them now',
  'view.person.first.nothingToDo': 'You do not have to do anything now. You may close this page.',
  'view.person.first.renew': 'The connection to your {provider} account has stopped. {who} can send you a new link.',
  // Under the one link, which asks for it again by itself (0176 T4, §8.4).
  'view.person.first.renewHere':
    'The connection to your {provider} account has stopped. You can connect it again on this page.',
  'view.person.again.one': '1 account must be connected again.',
  'view.person.again': '{n} accounts must be connected again.',
  'view.person.connectAgain.one': 'Connect it again',
  'view.person.connectAgain': 'Connect them again',
  'view.person.first.stopped': 'Copying has stopped.',
  'view.refresh.at': 'Last updated at {time}. This page refreshes by itself.',
  'view.refresh.failed': 'Last updated at {time}. Refreshing did not work just now.',
  'view.person.none': 'Nothing is being copied here yet.',
  'view.person.account.only': 'Your {provider} account',
  'view.person.account.only.inSentence': 'your {provider} account',
  'view.person.account': '{provider} account {n}',
  'view.person.others': 'Your other accounts',
  'view.person.route': '{from} to {to}',
  'view.person.routeWhat': '{route}: {what}',
  'view.person.grant.body':
    'Ownpace reads this {provider} account for the copying above. You allowed that when {who} asked.',
  // What the permission the provider recorded allows (workplan 0189 T15, F24),
  // under *The access you gave* for as long as the grant stands. The
  // sign-in's own ending said it once, and no page said it afterwards.
  'view.grant.recorded.readOnly': 'The access is read-only. Nothing is ever deleted or changed at your end.',
  'view.grant.recorded.allowsChanges':
    'Ownpace only reads. Nothing is ever deleted or changed at your end. The permission {provider} recorded also allows changes. Ownpace makes none.',
  'view.grant.recorded.widened':
    'Ownpace only reads. Nothing is ever deleted or changed at your end. {provider} also added permissions this account had already given the same app. One of them allows changes. Ownpace makes none.',
  // The thanks on the page a sign-in through a link lands on (0189 T15, F24):
  // the person's own page, whose address can be asked again.
  'view.thanks.title': 'Thank you, that is done',
  'view.thanks.connected': 'Your account is connected.',
  'view.thanks.yourPage': 'This is your own page. Keep its address.',
  'view.thanks.keepIt':
    'Bookmark this page, or copy the link to a safe place. If the page opened inside another app, that app may not keep it for you.',
  'view.thanks.copy': 'Copy link',
  'view.thanks.copied': 'Copied.',
  'view.thanks.copyRefused': 'This browser did not allow copying. The link is selected. Copy it from there.',
  // The parts a person's page shares with the member's screens, in a
  // person's words (D14 (a)): the stage, the line under it, how long, why it
  // waits. The member's screens keep theirs.
  'view.person.stage.not_started': 'Not started yet',
  'view.person.stage.paused': 'On hold',
  'view.person.stage.copying': 'Being copied',
  'view.person.stage.kept_in_step': 'Copied, and kept up to date',
  'view.person.stage.ready_to_switch': 'Copied, ready for the switch',
  'view.person.stage.switching': 'Switching over',
  'view.person.stage.done': 'Done',
  'view.person.line.totalNotKnown': '{done} copied · total not known',
  'view.person.line.noneFound': 'none found to copy',
  'view.person.line.lastPass': 'last copied {when}',
  'view.person.time.days': 'About {low} to {high} days more.',
  'view.person.time.hours': 'About {low} to {high} hours more.',
  'view.person.time.upToDays': 'Up to {high} days more.',
  'view.person.time.upToHours': 'Up to {high} hours more.',
  'view.person.time.notYet': 'How long is not known yet. We will know after a few rounds of copying.',
  'view.person.pause.ceiling': '{provider} reached its daily download limit. Copying continues after {resets}.',
  'view.person.pause.ceiling.unknown': '{provider} reached its daily download limit. Copying continues when that resets.',
  'view.person.pause.ceiling.why':
    'The limit belongs to your old provider, not ours. Going past it can lock you out of your own mailbox for about a day, so copying stops before that happens. The next round carries on where this one stopped.',
  // No price, no package, no Billing page: the reader can open none (T6.3).
  'view.person.pause.dataCeiling': 'Copying waits for a choice by {who}. Nothing is lost.',
  'view.person.pause.dataCeiling.why':
    'New items wait until {who} chooses more room for them. What is already copied stays, and changes to it are still copied.',
  'view.person.pause.hold.default': 'Copying is on hold while we update the service.',
  'view.person.pause.hold.why':
    'Copying carries on by itself when the update is done. What was copied is still there.',
  // A destination the person connected with their own password (workplan 0174 §4.3).
  'view.destination.title': 'Your account at {provider}',
  'view.destination.body': 'You connected this account with your own password, so your data can be copied into it.',
  'view.destination.whatHappens':
    'Removing it deletes your password here, and nothing more is copied into this account until you connect it again. What was already copied stays there.',
  'view.destination.drive': 'The Cirrux Drive connection you gave is removed with it.',
  'view.destination.remove': 'Remove my password',
  'view.destination.confirm': 'Remove it now? Connecting it again needs a new link from {who}.',
  'view.destination.confirmYes': 'Yes, remove it',
  'view.destination.keep': 'Keep it',
  'view.destination.removing': 'Removing…',
  'view.destination.since': 'Nothing more is copied into this account. To continue later, ask for a new link.',
  'view.destination.driveRemoved':
    'Your Cirrux Drive connection is deleted here too. Cirrux Mail lists the apps you allowed under Settings → Security, where you can end it as well.',
  'state.lifecycle.active': 'Active',
  'state.lifecycle.paused': 'Paused',
  'state.lifecycle.cutover': 'In cutover',
  'state.lifecycle.done': 'Done',
  'state.lifecycle.continuous': 'Continuous',
  // Workplan 0154 T1 (a): where a migration is, in a person's words
  // (`stageOf`, shared). The glossary's Stage row is the decision.
  'state.stage.not_started': 'Not started',
  'state.stage.paused': 'Paused',
  'state.stage.copying': 'Copying',
  'state.stage.kept_in_step': 'Kept in step',
  'state.stage.ready_to_switch': 'Ready to switch',
  'state.stage.switching': 'Switching',
  'state.stage.done': 'Done',
  // A sign-in that ended (workplan 0189 T2; the owner's Q2, 2026-12-27): the
  // chip where *Failed* stood, in amber. Nothing failed, and the line under the
  // migration says what happened (`people.signIn.*`).
  'state.stage.needs_you': 'Needs you',
  'state.stage.starting_over': 'Starting over',
  'state.invoice.draft': 'Being prepared',
  'state.invoice.sent': 'Sent',
  'state.invoice.paid': 'Paid',
  'state.invoice.overdue': 'Overdue',
  'state.invoice.void': 'Void',
  'state.link.live': 'Live',
  'state.link.used': 'Granted',
  'state.link.revoked': 'Revoked',
  'state.link.expired': 'Expired unused',
  'runs.status.pending': 'Pending',
  'runs.status.running': 'Running',
  'runs.status.success': 'Succeeded',
  'runs.status.failed': 'Failed',
  'runs.status.cancelled': 'Cancelled',
  'runs.status.cutOff': 'Cut off',
  'mappings.filtered.lead': 'Showing only:',
  'mappings.filtered.clear': 'Show all migrations',
  'mappings.loadFailed': 'Could not load the migrations list.',
  'mappings.syncFailed': 'The sync request did not complete.',
  // What *Sync now* did, under the migration (workplan 0189 T17, F35). It
  // said nothing at all. The second sentence is the one a migration that
  // waits its turn already has (`people.line.waitsForItsTurn`).
  'mappings.sync.asked': 'Asked for. The next pass starts by itself as soon as there is room.',
  // Every failure category (workplan 0110 T3). Each is a SENTENCE with a
  // remedy, not a label: the owner's reframing made the customer the primary
  // reader, and nobody can act on the words "auth expired". The raw provider
  // message still renders verbatim beside these — this is the actionable
  // half, not a replacement for the precise one.
  // Names the Connections page's own buttons, verbatim (workplan 0140 T2 (b)):
  // Reconnect on a row whose kind has a consent button, Replace credentials on
  // every other, since this category covers a refused password too. It said
  // "Reconnect" before any button did. Which button a row shows follows its
  // KIND, not what it stores (a Gmail row with an app password says
  // Reconnect), so the sentence leaves the choice to the row and says nothing
  // about passwords.
  'failure.authExpired':
    'The connection to this account has expired. On the Accounts page, press Reconnect or Replace credentials, whichever its row shows. The migration then carries on from where it stopped, and nothing is lost.',
  // A Cirrux account's FILES (workplan 0160, T2b): they fail on its Drive
  // sign-in, and its row's button for that is Connect Cirrux Drive, by the
  // words on it (`account.cirrux.connect`), not either of the two above.
  'failure.authExpired.cirruxDrive':
    'Cirrux Drive is not connected to this account. On the Accounts page, press Connect Cirrux Drive on its row, and the files carry on from where they stopped.',
  // The link after that sentence, to the Accounts page it names.
  'failure.openAccounts': 'Open Accounts',
  'failure.rateLimited':
    'The provider asked us to slow down. Nothing is wrong. Copying pauses and starts again on its own.',
  'failure.quotaExceeded':
    'This account has reached what its provider allows in one day. Copying carries on tomorrow. You do not need to do anything.',
  // The ninth category (0125 T4). The ONLY remedy on this screen that names
  // something the reader owns: their own migration's settings. It says which
  // setting, because "change the policy" without naming the field is the
  // remedy the owner already could not carry out.
  //
  // REWORDED BY THE OWNER, 2026-09-22 — "the text is way too long". It names
  // the setting by the words on its own screen (`settings.exportPolicy`) and
  // the button by its own label (`failures.retry`), so a reader can find both.
  'failure.policyRefused':
    'Not copied yet: Google files in a format the new account cannot receive. Choose one both sides can handle under Export format for Google files, then press Try again. Or leave these items behind.',
  // The same category on a DROPBOX migration (workplan 0150 D9, the owner's
  // choice of 2026-09-26): a Paper doc, which Dropbox hands over only as an
  // export. Since 0150 T3 (d) it names the setting that exports one, by the
  // words on its screen (`settings.exportPolicy.paper`), and the button by its
  // label, as Drive's sentence above does; Drive's stays as the owner worded
  // it. The other kinds of Dropbox's own are exported by no setting, so the
  // second sentence keeps their remedy. `remedyKey` chooses by source.
  'failure.policyRefused.dropbox':
    'Not copied yet: Dropbox Paper docs, which Dropbox hands over only as an export. Choose a format under Export format for Paper docs, then press Try again. Or leave these items behind. Other documents Dropbox keeps in a format of its own are not exported here: export them from Dropbox yourself, or leave them behind.',
  // The tenth category (0143 T4), the owner's choice of 2026-09-27: a file
  // larger than this service copies, refused before a byte was read. No
  // setting changes the answer, so the remedy names none. Since 2026-12-23 a
  // file under that limit is filed here too, once three passes ended while it
  // was still being copied (`fileTooSlow`). One reason holds for both, a file
  // too large for one pass; only the second is worth another try, over a
  // faster connection, and each file's own line says which of the two it is.
  'failure.tooLarge':
    'Not copied: too large for one pass. Copy these files by hand, or leave them behind. If the connection was slow, press Try again once it is faster.',
  // The eleventh category (2026-11-24): our own refusal of an address inside
  // this service's network (`HostInsideOurNetwork`, workplan 0136). It read
  // `unknown` until then, which called our sentence the provider's and
  // offered "Send it to us". The way out is the account's address, so it
  // names the page and the button that change it, as `failure.authExpired`
  // does, and the line links to the page with `failure.openAccounts`. It says
  // nothing of what is inside this service: the owner, on the first wording,
  // "this tell too much about our internals", and the Dutch is theirs.
  'failure.internalAddress':
    'Not connected, change the server address. On the Accounts page, press Replace credentials and enter an internet address of the server; then it carries on from where it stopped.',
  // The twelfth category (workplan 0182 T10): a fault of ours, our own
  // database or a run's fault we keep as a sentence of ours. Our database
  // refusing our own role read `auth_expired` until then, and its remedy sent
  // the reader to reconnect an account that was fine. The owner, 2026-12-02:
  // *"'een van beide accounts' suggests two accounts. Maybe one has more, so
  // change into 'een van uw accounts' (take care of the je and u). Further:
  // approved"*; the English follows, since *either* says two as well. Its last
  // clause is the line's *Send it to us*, as `failure.unknown`'s is.
  'failure.faultOnOurSide':
    'Something went wrong on our side, not at any of your accounts, so there is nothing for you to change. It carries on once we have put it right; if it stays, send it to us with the reference.',
  // Also shortened on 2026-09-22 from the owner's draft, but kept GENERAL: this
  // category is not Drive's alone — a mail or calendar source that refuses an
  // item lands here too — so the owner's "like maps" belongs in the per-item
  // reason Drive writes, not in a sentence every domain shares.
  //
  // "Nothing to check there" SURVIVES the cut, and is not decoration. It is
  // why this category exists apart from `target_refused` (migration 0048):
  // the two read alike, and the wrong one sent people to audit a destination
  // that was never sent the file. The first shortening dropped it and the
  // Failures page test caught it.
  'failure.sourceRefused':
    'Not copied. The old provider would not hand this over. So nothing reached the new account, and there is nothing to check there. Try again if that has changed, or leave these items behind.',
  // The thirteenth category (2026-12-23): a destination with no room left. It
  // read `quota_exceeded` when the server said so in the words of a quota, and
  // promised to resume tomorrow on its own. It names no kind's storage, as the
  // sentence below, and no button: it is drawn under one item and under a whole
  // data type, and only an item has *Try again*.
  'failure.targetFull':
    'The new account is full: this no longer fits there. Make room there, or ask that provider for more. Then try again.',
  // The last clause was added on 2026-09-17, when two contacts were refused
  // with a bare `TypeError` five times over and the only readable account of
  // WHY was in the customer's own Nextcloud log. Nothing on this screen pointed
  // there, so the reader had a remedy naming three things that were all fine.
  //
  // "No space left" was "a full mailbox" until 2026-09-23, when the owner read
  // it under a file: "the text talking about 'full mailbox' is weird to read at
  // the Files-kind." Every remedy is shown under every kind, so none may name
  // one kind's storage.
  //
  // "A limit on the size of one upload" was added on 2026-10-03 (workplan
  // 0156). The owner's four largest files were refused with 413 by a
  // Nextcloud whose web server takes one request of at most 1 GiB, and the
  // three causes this named were all fine. The item's own reason names the
  // file's size and the setting; this is the line a whole group shares.
  'failure.targetRefused':
    'The new provider refused to accept this. Common causes are no space left, a limit on the size of one upload, a read-only folder or missing permission on the new account. If it answered with an internal error, the reason is in that provider’s own log rather than in what it sent back.',
  // "Rename it in the old account" was added on 2026-09-23. The export format
  // is a remedy only for a Google file, and a name the destination will never
  // store (Nextcloud refuses `.htaccess`) can come from any source.
  'failure.formatRefused':
    'The new provider does not accept this kind of file. Nothing is wrong with the account itself. The format or the name of this file is not allowed there. Rename the file in the old account, change the export format on the migration’s page, or leave these items behind.',
  // The same category on a CIRRUX account (workplan 0160, T2b), where it is
  // only ever a name: Cirrux takes any kind of file, counts no capitals or
  // accents, and refuses a few names. The owner read `target_refused`'s
  // sentence over a capitals clash, naming causes that were none of them.
  'failure.formatRefused.cirrux':
    'Not copied: Cirrux Drive will not store it under this name. A file there may have the same name in other capitals or accents, or Cirrux refuses the name itself. Rename one of them, then press Try again, or leave it behind.',
  'failure.network':
    'We could not reach the server. This is usually brief, and it retries by itself.',
  // The one whose text must carry the way OUT of self-service.
  'failure.unknown':
    'We do not know what went wrong here. The provider’s own message is below. If it does not help, send it to us and we will look.',
  // The link that sentence's last clause promises (0130 T3): the report form,
  // with the failure's category and reference filled in.
  'failure.sendItToUs': 'Send it to us',
  // Which SIDE it happened on, when the pass could tell (0094 T5): said after
  // the remedy, so "reconnect it" points at the right account.
  // The reference the failure was recorded under (0129 T1), what a person
  // quotes when they report it.
  'failure.reference': 'Reference: {reference}',
  'failure.side.source': 'It happened at your old account.',
  'failure.side.target': 'It happened at your new account.',
  // One state, three reasons (see pause-reason.ts); the sentence says which.
  'pause.ceiling': '{provider} reached its daily download limit. Copying continues after {resets}.',
  // Same fact, no window to name: the meter reported no running window, and
  // inventing a time would be worse than saying "when it resets".
  'pause.ceiling.unknown':
    '{provider} reached its daily download limit. Copying continues when the limit is free again.',
  'pause.ceiling.why':
    'The limit belongs to your old provider, not ours. Moving past it can lock you out of your own live mailbox for about a day, so copying stops before that happens. Nothing has failed and nothing is lost. The next pass carries on where this one stopped.',
  'pause.dataCeiling':
    'New items wait at your data ceiling of {ceiling}: {held} not copied yet. Changes to what is already copied carry on.',
  'pause.dataCeiling.moveUp': 'Move up to {tier}: €{monthly} a month.',
  'pause.dataCeiling.topUp': 'Or buy another {band} once, for €{price}.',
  'pause.dataCeiling.why':
    'Every step up is your choice. Nothing moves your plan or adds data room without your yes. Choose on the Billing page, and copying carries on from where it stopped.',
  'pause.hold.heading': 'Copying is paused',
  // The DEFAULT sentence: always present, so a hold is never wordless when
  // nobody typed one. An operator's own words replace it, verbatim.
  'pause.hold.default': 'We have paused copying while we update the platform.',
  'pause.hold.since': 'Paused since',
  // "By itself" is said of the SCHEDULED passes only (0132 T6 (b)): a button
  // pressed during the hold is refused with the operator's sentence and not
  // remembered, so nothing restarts it.
  'pause.hold.why':
    'Your migration is fine, and nothing is lost. Migrations that were running finish as usual. Scheduled copying starts again on its own once the update is done. A migration you tried to start during the pause did not start, so start it again after the update.',
  // THE SAME FOR ONE ORGANISATION (0143 T2d), and not the same sentences: a
  // pass that was copying stops, there is no update to wait for, and whether
  // something is wrong is for the operator's own words to say.
  'pause.organisation.heading': 'Copying is paused for your organisation',
  'pause.organisation.default': 'We have paused copying for your organisation while we check something.',
  'pause.organisation.why':
    'This pause is for your organisation only, and changes nothing that was copied. A migration that was running stopped, and copying goes on from there by itself once we lift the pause. Anything you tried to start during the pause did not start: start it again after that.',
  // THE DOOR INTO THE CONTINUOUS LANE (workplan 0117 T1 slice 3), and the
  // sentence that had to exist before it (T5, owner's words 2026-09-10).
  //
  // `holdsASlot` returns true for `continuous` (D6): a path that keeps copying
  // keeps its capacity slot, so the tier does NOT fall the way finishing makes
  // it fall. The pricing page says the same thing in the same breath as
  // "finishing lowers your bill", because somebody who believes the price ends
  // when the migration ends and finds a tier still charging has a fair
  // complaint. `.why` is unbudgeted (0118) and carries the whole of it.
  'lane.intro': 'The old account keeps feeding the new one, and nothing is deleted.',
  'lane.why':
    'Your plan does not go down while this runs. It counts like a migration that has not finished, until you end it. What you delete in the old account stays in the new account. What you change in the old account no longer overwrites the copy in the new account. We will not bill past twelve months without asking you again. If you do not answer then, the copying stops.',
  'lane.confirm': 'Keep copying, on the same plan',
  'lane.cancel': 'Not now',
  // The lane on the appliance (0128 D4): the same choice, and no tier to keep.
  'lane.selfhost.why':
    'Deletions in the old account stop being mirrored. Anything you remove there stays in the new account. People often clean out or close an old account, and mirroring that would risk deleting from the new account. Syncing runs on this appliance until you end it.',
  'lane.selfhost.confirm': 'Keep copying',
  // The lane during the Alpha (workplan 0189 T6, F29): the same two facts, and
  // no tier or bill, because nothing is charged. Only the safe choice came with
  // money words, which pushed towards the final one.
  'lane.alpha.why':
    'What you delete in the old account stays in the new account. What you change in the old account no longer overwrites the copy in the new account. This keeps running until you end it. During the Alpha this costs nothing.',
  'lane.alpha.confirm': 'Keep copying',
  'attention.title': 'Per migration',
  'attention.intro': 'One line per migration, and a link to each thing waiting.',
  'attention.empty': 'Nothing is waiting. Every migration is running by itself.',
  'attention.emptyNoneRunning': 'Nothing is waiting, and no migration is running.',
  'attention.organisation': 'Your organisation',
  'attention.quiet': '{count} running by themselves, with nothing waiting.',
  'attention.quiet.one': '1 running by itself, with nothing waiting.',
  'attention.decisions': 'changes needing a decision',
  'attention.decisions.one': 'change needing a decision',
  // *To look at*, in every place that counts them (workplan 0189 T14, F17).
  // *To confirm* asked for the one answer that deletes, and a person's page
  // said *to decide*. Keeping is usually the right answer.
  'attention.deletions': 'deletions to look at',
  'attention.deletions.one': 'deletion to look at',
  'attention.moves': 'moves to acknowledge',
  'attention.moves.one': 'move to acknowledge',
  // After a line of deletions or moves, which stop nothing (0189 T18).
  'attention.canWait': 'can wait',
  'attention.failures': 'items that could not be copied',
  'attention.failures.one': 'item that could not be copied',
  'attention.readyForCutover': 'checked and ready to finish',
  // A grace period that ended while nobody chose (0128 D7, T5 slice 7c).
  'attention.graceEnded': 'grace period over and nobody chose, so no longer copying: {kinds}',
  // A migration that stopped until somebody acts, as the digest says it, and
  // with the word on the data type's own card (`confirm.state.failed`).
  'attention.failing': 'failed, and does not go on without you: {kinds}',
  // Its count waits for an owner's yes, or for somebody's Stop (0190). Said without *you*: an admin reads it too.
  'attention.startOverWaits': 'starting over: the count is in, and waits for an answer',
  'attention.sharingOpen': 'rows open on the sharing checklist',
  'attention.sharingOpen.one': 'row open on the sharing checklist',
  'attention.couldNotRead': 'One queue could not be read, so these numbers may be low.',
  'attention.couldNotRead.why':
    'The count shown is what we were able to read, not what is there. A queue we could not read is reported as unreadable rather than as empty. The reason one gave is listed beneath it, in the words the server used.',
  'attention.failed': 'This list could not be loaded... try refreshing the page.',
  // A TEST MIGRATION (workplan 0162 T1; ADR-0053): the banner on every page of
  // one, with its own marker, which `{marker}` is drawn as; and the badge
  // beside its name on the lists. Its End and Keep are not offered, and the
  // banner is why.
  'testMigration.banner':
    'Test: only items whose title contains {marker} are copied. This migration cannot be finished.',
  'testMigration.badge': 'Test',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'failure.withheld':
    'De eigen melding van de aanbieder wordt niet getoond: de persoon heeft dit account zelf verbonden, en die melding kan bestanden van die persoon vermelden. Support kan de melding lezen via de referentie.',
  'pace.free.label': 'Gratis:',
  'pace.free.oneMigration': 'één ronde per dag, van maximaal 50 minuten.',
  'pace.free.eachMigration': 'één ronde per dag voor elke migratie, van maximaal 50 minuten.',
  'pace.free.next': 'Volgende ronde: {time}.',
  'pace.free.higher': 'Een hoger pakket kopieert ronde na ronde.',
  'cadence.broughtBack.sixHourly':
    'Alles was bijgewerkt, dus we gingen het iets rustiger aan doen en keken nog slechts iedere 6 uur naar nieuwe items en wijzigingen. Nu u deze migratie hebt geopend, kijken we 14 dagen lang weer elk uur.',
  'cadence.broughtBack.daily':
    'Alles was bijgewerkt, dus we gingen het iets rustiger aan doen en keken nog eenmaal per dag naar nieuwe items en wijzigingen. Nu u deze migratie hebt geopend, kijken we 14 dagen lang weer elk uur.',
  'cadence.broughtBack.keep': 'Wilt u dat het elk uur blijft, kies dan Elk uur onder Frequentie om naar wijzigingen te kijken.',
  'mappings.title': 'Migraties',
  'mappings.new': 'Migratie starten',
  'mappings.empty.title': 'Nog geen migraties',
  'mappings.empty.hint': 'Start er een: voor wie gaan we wat migreren?',
  'mappings.empty.cta': 'Migratie starten',
  'mappings.action.triggerSync': 'Synchroniseer nu',
  'mappings.sync.freePace':
    'Gratis omvat één migratieronde per dag. De volgende ronde begint op {time}. Een hoger pakket kijkt zo vaak als tot elke 15 minuten naar wijzigingen en kopieert die.',
  'mappings.action.pause': 'Pauzeren',
  'hub.connections': 'Van {source} naar {target}',
  'hub.lands.folder': 'De kopieën komen in de map {folder} van het nieuwe account.',
  'hub.lands.merged': 'De kopieën komen in de eigen mappen van het nieuwe account.',
  'hub.filesFrom.all': 'De bestanden worden uit {place} gelezen.',
  'hub.filesFrom.path': 'De bestanden worden alleen uit {folder} gelezen.',
  'hub.filesFrom.id': 'De bestanden worden alleen uit één map gelezen: {folder}.',
  'hub.window.chip': 'Afgelopen 90 dagen',
  'hub.window.copyEverything': 'Alles kopiëren',
  'hub.window.copyEverything.confirm': 'Ook alles wat ouder is kopiëren? Wat er staat, blijft.',
  'hub.window.copyEverything.saving': 'Opslaan…',
  'hub.window.copyEverything.failed': 'Niet gewijzigd:',
  'hub.details': 'Details',
  'hub.migrationId': 'Migratie-ID:',
  'timeLeft.label': 'Hoe lang:',
  'timeLeft.gmailDays': 'Ongeveer {low} tot {high} dagen, omdat Google een limiet hanteert per mailbox van {ceiling} GB per dag.',
  'timeLeft.gmailWithinADay':
    'Binnen een dag, omdat deze mailbox minder bevat dan de limiet van {ceiling} GB per dag die Google hanteert.',
  'timeLeft.notKnownYet': 'Hangt af van de aanbieder; na het eerste uur weten we het.',
  'timeLeft.filesLater': 'Bestanden: na het eerste uur weten we het.',
  'timeLeft.copying.days': 'Ongeveer nog {low} tot {high} dagen, volgens de laatste {n} rondes.',
  'timeLeft.copying.hours': 'Ongeveer nog {low} tot {high} uur, volgens de laatste {n} rondes.',
  'timeLeft.copying.upToDays': 'Hoogstens nog {high} dagen, volgens de laatste {n} rondes.',
  'timeLeft.copying.upToHours': 'Hoogstens nog {high} uur, volgens de laatste {n} rondes.',
  'timeLeft.slowedBy': 'Vertraagd door {provider}.',
  'timeLeft.afterThreePasses': 'Na drie rondes weten we meer; {n} tot nu toe.',
  'mappings.action.pause.hint': 'Alles blijft staan, en met Controleer en start gaat u later verder.',
  'mappings.action.pause.why':
    'Er starten geen nieuwe rondes. Een ronde die nog loopt, begint aan niets nieuws en maakt af waar die mee bezig was. Een heel groot bestand kan daardoor nog even duren.',
  'mappings.action.startSync': 'Synchroniseer nu',
  'mappings.action.reviewAndStart': 'Controleer en start',
  'mappings.action.delete': 'Verwijderen',
  'mappings.delete.explain':
    'Dit verwijdert alleen de instellingen en de registratie van de migratie uit Ownpace. In het oude en het nieuwe account verandert niets.',
  'mappings.delete.more':
    'Er worden nergens e-mail, agenda, taken, contacten of bestanden verwijderd. Stelt u later dezelfde migratie opnieuw in, dan wordt herkend wat u al in het nieuwe account had staan, en kopieert alleen wat nieuw is. Let op: wat er al stond, wordt niet meer bijgewerkt als het in het oude account wijzigt, en wat u in het nieuwe account hebt verwijderd of verplaatst, komt terug. Wilt u wijzigingen blijven meenemen, pauzeer dan de migratie in plaats van die te verwijderen.',
  'mappings.delete.confirm': 'Migratie verwijderen',
  'mappings.delete.cancel': 'Annuleren',
  'mappings.delete.failed': 'De migratie is niet verwijderd.',
  'evidence.reported.title': 'De oude aanbieder meldde het object als verwijderd.',
  'evidence.trashed.title': 'Gevonden in Verwijderde items van het oude account.',
  'evidence.inferred.title': 'Ontbreekt in volledige scans: een vermoeden, nooit toegepast.',
  'evidence.reported': 'Gemeld door de oude aanbieder',
  'evidence.trashed': 'In de prullenbak van het oude account',
  'evidence.inferred': 'Vermoeden: ontbreekt in volledige scans',
  'guidance.summary': 'Wat dit betekent en wat u kunt doen',
  'lifecycle.paused':
    'Deze migratie is niet gestart (pauze).',
  'hub.rename': 'Naam wijzigen',
  'hub.rename.label': 'Naam van deze migratie',
  'hub.rename.save': 'Opslaan',
  'hub.rename.saving': 'Opslaan…',
  'hub.rename.failed': 'Niet hernoemd:',
  'hub.fallbackTitle': 'Migratie',
  'hub.orderIntro': 'Werk ze van boven naar beneden af.',
  'hub.noId': 'Geen mapping-id in het adres.',
  'hub.detailError':
    'De details van deze migratie konden niet worden gelezen.',
  'hub.detailError.retry': 'Opnieuw proberen',
  'hub.notHere':
    'Deze migratie staat hier niet. Misschien is die verwijderd, of hoort die bij een andere organisatie. Er is niets veranderd.',
  'hub.notHere.back': 'Terug naar Migraties',
  'hub.grantWithdrawn':
    'De persoon van wie het account is, heeft op {date} de toegang ingetrokken, dus deze migratie kopieert niets meer.',
  'hub.grantWithdrawn.next':
    'Is die persoon akkoord om verder te gaan? Kies dan Opnieuw vragen bij de link van die persoon, of maak een nieuwe link. Links zijn per persoon: zie Links hieronder.',
  'hub.deletions.name': 'Verwijderingen',
  'hub.deletions.blurb':
    'Wat in het oude account is verwijderd en nog in het nieuwe staat. U beslist of het blijft.',
  'hub.moves.name': 'Verplaatsingen',
  'hub.moves.blurb':
    'Wat in het oude account is verplaatst nadat het was gekopieerd. De oude kopie in het nieuwe account verwijdert u zelf, of dat gaat automatisch als u dat hebt aangezet.',
  'hub.failures.name': 'Mislukkingen',
  'hub.failures.blurb': 'Items die niet gekopieerd konden worden. U beslist erover voordat u kunt afronden.',
  'hub.sharing.name': 'Delen',
  'hub.sharing.blurb':
    "Wie bij uw gedeelde mappen en agenda's kon. Noteer het voordat u overstapt. Deel het daarna opnieuw bij de nieuwe aanbieder.",
  'hub.check.name': 'Verificatie',
  'hub.check.blurb': 'Vergelijk de twee accounts en controleer steekproeven van de inhoud.',
  'hub.confirmed.name': 'Bevestigd',
  'hub.confirmed.blurb': 'Wat er in het nieuwe account staat, item voor item, en wat is vergeleken.',
  'hub.finish.name': 'Afronden',
  'hub.nextStep': 'Volgende stap: {step} →',
  'hub.stepOf': 'Stap {n} van {total}.',
  'hub.allSteps': 'Alle zeven stappen',
  'hub.finish.blurb': 'De checklist voor de overstap. Daarmee beëindigt u de migratie.',
  'runs.title': 'Uitvoeringsgeschiedenis',
  'runs.blurb':
    'Iedere ronde van deze migratie, nieuwste eerst, met wat elke ronde meldde.',
  'runs.empty': 'Er zijn nog geen rondes uitgevoerd. Ze verschijnen hier na de eerste ronde.',
  'runs.truncated': 'Alleen de nieuwste rondes worden getoond. Oudere bestaan, maar staan niet in de lijst.',
  'runs.eventsTruncated': 'Alleen de nieuwste logregels. Eerdere worden niet getoond.',
  'runs.error': 'Het is niet gelukt de uitvoeringsgeschiedenis van deze migratie te lezen.',
  'runs.items.one': '1 item in deze ronde',
  'runs.items.many': '{n} items in deze ronde',
  'runs.cutOff.pass':
    'Deze ronde is afgebroken voordat alles klaar was. Wat gekopieerd is, blijft staan. De volgende ronde gaat verder.',
  'runs.cutOff.readBack':
    'Deze terugleesronde is afgebroken voordat alles was teruggelezen. Wat al is teruggelezen, blijft staan.',
  'runs.errors.one': '1 fout',
  'runs.errors.many': '{n} fouten',
  'runs.events': 'Technisch logboek (Engels)',
  'answer.unreadable':
    'De server antwoordde in een vorm die deze pagina niet kent. Laad de pagina opnieuw; blijft het zo, meld dit en geef daarbij het volgende door: referentie {reference}.',
  'answer.fault':
    'Er ging bij ons iets mis, niet door iets wat u invoerde. Probeer het zo opnieuw. Referentie {reference}: noem die als u contact met ons opneemt.',
  'answer.unreachable': 'De dienst was niet bereikbaar. Controleer uw verbinding en probeer het opnieuw.',
  'view.title': 'Uw migratie',
  'view.unusable.stop':
    'Om de toegang te stoppen hebt u deze pagina niet nodig. Verwijder Ownpace bij uw eigen aanbieder uit de lijst met apps die toegang hebben, of wijzig het wachtwoord dat u hebt gegeven.',
  'view.loading': 'Een moment…',
  'view.who': '{organisation} migreert uw e-mail, agenda en bestanden naar een nieuwe aanbieder.',
  'view.state.active': 'Het kopiëren is bezig.',
  'view.state.paused': 'Het kopiëren ligt op dit moment stil.',
  'view.state.cutover': 'U gebruikt nu uw nieuwe account.',
  'view.state.done': 'De kopie is klaar.',
  'view.state.continuous': 'Wat nieuw binnenkomt op uw oude account, wordt ook nog gekopieerd.',
  'view.notStarted': 'Er is nog niets gekopieerd.',
  'view.notStarted.why':
    'Het migreren is nog niet aangevangen, dus er valt nog niets te tellen. Dat is normaal in de eerste dag of twee: een migratie start zodra alles wat daarvoor nodig is, binnen is. Deze pagina vult zich verder vanzelf. Er ontbreekt niets en er is niets misgegaan.',
  'view.copied.one': '{count} gekopieerd',
  'view.copied.many': '{count} gekopieerd',
  'view.upToDate': 'Bijgewerkt tot {date}.',
  'view.lastWorked': 'Nog bezig; laatst gewerkt op {date}.',
  'view.notYet': 'Nog niet begonnen.',
  'view.attention.one': 'Bij {count} item moet iemand even kijken.',
  'view.attention.many': 'Bij {count} items moet iemand even kijken.',
  'view.retrying.one': '{count} item wordt opnieuw geprobeerd.',
  'view.retrying.many': '{count} items worden opnieuw geprobeerd.',
  'view.moved': 'Tot nu toe {bytes} overgezet.',
  'view.failure.authExpired': 'De verbinding met uw account moet worden vernieuwd. {who} kan dat.',
  'view.failure.rateLimited': 'Uw aanbieder vroeg ons (automatisch) rustiger aan te doen. Dit gaat vanzelf verder.',
  'view.failure.quotaExceeded': 'Een daglimiet is bereikt. Morgen gaat het kopiëren vanzelf verder.',
  'view.failure.policyRefused': 'Sommige items zijn niet gekopieerd door de instellingen van deze kopie, niet door uw accounts.',
  'view.failure.tooLarge':
    'Sommige bestanden zijn niet gekopieerd: ze zijn te groot om in één keer te kopiëren.',
  'view.failure.internalAddress':
    'Deze dienst maakt geen verbinding met het adres dat voor een van uw accounts is opgegeven. {who} kan het aanpassen.',
  'view.failure.faultOnOurSide': 'Er ging bij ons iets mis, niet bij uw accounts. Het gaat verder zodra het is hersteld.',
  'view.failure.sourceRefused':
    'Sommige items mochten wij niet lezen uit uw oude account. Die zijn dus niet gekopieerd.',
  'view.failure.targetFull':
    'Uw nieuwe account is vol: sommige items passen er niet meer bij. Maak daar ruimte, of vraag {who} om hulp.',
  'view.failure.targetRefused': 'Uw nieuwe account heeft sommige items niet aangenomen.',
  'view.failure.formatRefused':
    'Uw nieuwe account accepteert bepaalde bestandstypen niet. {who} kan dat aanpassen.',
  'view.failure.network': 'Een server was niet bereikbaar. Dat is meestal van korte duur, er wordt opnieuw geprobeerd.',
  'view.failure.unknown': 'Iets ging mis wat het systeem nog niet kent. {who} kan er mogelijk meer over zien.',
  'view.failure.side.source': 'Het ging om uw oude account.',
  'view.failure.side.target': 'Het ging om uw nieuwe account.',
  'view.until': 'Deze pagina werkt tot {date}.',
  'view.readOnly': 'Deze pagina toont alleen aantallen. Er staat niets uit uw account op.',
  'view.state.withdrawn': 'Het kopiëren is op {date} gestopt.',
  'view.state.destinationRemoved':
    'Het wachtwoord voor {destination} is op {date} verwijderd, dus het kopiëren wacht. Aan uw {source}-account is niets veranderd, en er is niets gewist. {who} kan u een nieuwe link sturen.',
  'view.grant.title': 'De toegang die u gaf',
  'view.grant.body': '{organisation} leest voor deze migratie uw Google-account, omdat u dat toestond.',
  'view.grant.whatHappens': 'Stoppen beëindigt het kopiëren uit dit account. Wat al gekopieerd is, blijft staan waar het nu staat.',
  'view.grant.wholeApp': 'Google beëindigt alles wat u Ownpace toestond. Al het kopiëren uit dit account stopt dan.',
  'view.grant.withdraw': 'Kopiëren stoppen',
  'view.grant.withdrawing': 'Bezig met stoppen…',
  'view.stop.title': 'Kopiëren uit {account} stoppen?',
  'view.stop.body':
    'Ownpace leest dit account dan niet meer. Wat al gekopieerd is, blijft bij {destination} staan. Bij {provider} wordt niets verwijderd.',
  'view.stop.body.anywhere':
    'Ownpace leest dit account dan niet meer. Wat al gekopieerd is, blijft staan waar het nu staat. Bij {provider} wordt niets verwijderd.',
  'view.stop.final': 'Later verder kan alleen met een nieuwe link van {who}.',
  'view.stop.no': 'Nee, niet stoppen',
  'view.stop.yes': 'Ja, stoppen',
  'view.stopped.title': 'Het kopiëren is gestopt',
  'view.stopped.confirmed': '{provider} heeft het bevestigd. Ownpace kan niet meer bij dit account.',
  'view.stopped.notConfirmed':
    'De toestemming is hier verwijderd, dus Ownpace kan die niet gebruiken. {provider} heeft het niet bevestigd. Verwijder Ownpace voor de zekerheid zelf uit de lijst van apps bij {provider}:',
  'view.stopped.nothingDeleted': 'Bij {provider} is niets verwijderd. Wat al bij {destination} staat, blijft daar staan.',
  'view.stopped.nothingDeleted.anywhere': 'Bij {provider} is niets verwijderd. Wat al gekopieerd is, blijft staan waar het nu staat.',
  'view.stopped.nothingToDo': 'U hoeft niets te doen.',
  'view.stopped.allowed': 'Stoppen mag.',
  'view.stopped.later': 'Later toch verder? Vraag het {who}.',
  'view.stopped.readsNothing': 'Ownpace leest niets meer uit {account}.',
  'view.withdrawn.check': '{provider} toont welke apps nog toegang hebben:',
  'view.person.title': 'Hoe ver is het kopiëren?',
  'view.person.who': '{who} kopieert uw e-mail, agenda en bestanden naar een nieuwe aanbieder. Op deze pagina ziet u hoe ver dat is.',
  'view.person.whoWhat':
    '{who} kopieert uw {what} naar een nieuwe aanbieder. Op deze pagina ziet u hoe ver dat is.',
  'view.person.waiting.one': '1 account is nog niet verbonden.',
  'view.person.waiting': '{n} accounts zijn nog niet verbonden.',
  'view.person.connect.one': 'Nu verbinden',
  'view.person.connect': 'Nu verbinden',
  'view.person.first.nothingToDo': 'U hoeft nu niets te doen. U mag deze pagina sluiten.',
  'view.person.first.renew': 'De verbinding met uw {provider}-account is gestopt. {who} kan u een nieuwe link sturen.',
  'view.person.first.renewHere':
    'De verbinding met uw {provider}-account is gestopt. U kunt het op deze pagina opnieuw verbinden.',
  'view.person.again.one': '1 account moet opnieuw worden verbonden.',
  'view.person.again': '{n} accounts moeten opnieuw worden verbonden.',
  'view.person.connectAgain.one': 'Opnieuw verbinden',
  'view.person.connectAgain': 'Opnieuw verbinden',
  'view.person.first.stopped': 'Het kopiëren is gestopt.',
  'view.refresh.at': 'Bijgewerkt om {time}. Deze pagina ververst vanzelf.',
  'view.refresh.failed': 'Bijgewerkt om {time}. Verversen lukte zojuist niet.',
  'view.person.none': 'Hier wordt nog niets gekopieerd.',
  'view.person.account.only': 'Uw {provider}-account',
  'view.person.account.only.inSentence': 'uw {provider}-account',
  'view.person.account': '{provider}-account {n}',
  'view.person.others': 'Uw andere accounts',
  'view.person.route': '{from} naar {to}',
  'view.person.routeWhat': '{route}: {what}',
  'view.person.grant.body':
    'Ownpace leest dit {provider}-account voor het kopiëren hierboven. Dat stond u toe toen {who} het vroeg.',
  'view.grant.recorded.readOnly': 'De toegang is alleen-lezen. Aan uw kant wordt nooit iets verwijderd of gewijzigd.',
  'view.grant.recorded.allowsChanges':
    'Ownpace leest alleen. Aan uw kant wordt nooit iets verwijderd of gewijzigd. De toestemming die {provider} heeft vastgelegd, staat ook wijzigingen toe. Ownpace brengt er geen aan.',
  'view.grant.recorded.widened':
    'Ownpace leest alleen. Aan uw kant wordt nooit iets verwijderd of gewijzigd. {provider} heeft ook toestemmingen toegevoegd die dit account al aan dezelfde app had gegeven. Een daarvan staat wijzigingen toe. Ownpace brengt er geen aan.',
  'view.thanks.title': 'Dank u, het is gelukt',
  'view.thanks.connected': 'Uw account is verbonden.',
  'view.thanks.yourPage': 'Dit is uw eigen pagina. Bewaar het adres.',
  'view.thanks.keepIt':
    'Zet deze pagina bij uw favorieten, of kopieer de link naar een veilige plek. Is de pagina in een andere app geopend, dan bewaart die app hem misschien niet.',
  'view.thanks.copy': 'Link kopiëren',
  'view.thanks.copied': 'Gekopieerd.',
  'view.thanks.copyRefused': 'Deze browser stond kopiëren niet toe. De link is geselecteerd. Kopieer hem vanaf daar.',
  'view.person.stage.not_started': 'Nog niet begonnen',
  'view.person.stage.paused': 'Ligt stil',
  'view.person.stage.copying': 'Wordt gekopieerd',
  'view.person.stage.kept_in_step': 'Gekopieerd, en wordt bijgehouden',
  'view.person.stage.ready_to_switch': 'Gekopieerd, klaar voor de overstap',
  'view.person.stage.switching': 'Bezig met overstappen',
  'view.person.stage.done': 'Klaar',
  'view.person.line.totalNotKnown': '{done} gekopieerd · totaal niet bekend',
  'view.person.line.noneFound': 'niets gevonden om te kopiëren',
  'view.person.line.lastPass': 'laatst gekopieerd {when}',
  'view.person.time.days': 'Ongeveer nog {low} tot {high} dagen.',
  'view.person.time.hours': 'Ongeveer nog {low} tot {high} uur.',
  'view.person.time.upToDays': 'Hoogstens nog {high} dagen.',
  'view.person.time.upToHours': 'Hoogstens nog {high} uur.',
  'view.person.time.notYet': 'Hoe lang nog, is nog niet bekend. Na een paar keer kopiëren weten we meer.',
  'view.person.pause.ceiling': '{provider} heeft de daglimiet voor downloaden bereikt. Het kopiëren gaat verder na {resets}.',
  'view.person.pause.ceiling.unknown': '{provider} heeft de daglimiet voor downloaden bereikt. Het kopiëren gaat verder zodra de limiet weer vrij is.',
  'view.person.pause.ceiling.why':
    'Deze limiet is van uw oude aanbieder, niet van ons. Gaan wij eroverheen, dan kunt u ongeveer een dag niet in uw eigen mailbox. Daarom stopt het kopiëren al eerder. De volgende keer gaat het verder waar het was gebleven.',
  'view.person.pause.dataCeiling': 'Het kopiëren wacht op een keuze van {who}. Er gaat niets verloren.',
  'view.person.pause.dataCeiling.why':
    'Nieuwe items wachten tot {who} er meer ruimte voor kiest. Wat al gekopieerd is, blijft staan, en wijzigingen daarin worden nog wel gekopieerd.',
  'view.person.pause.hold.default': 'Het kopiëren ligt stil terwijl we de dienst bijwerken.',
  'view.person.pause.hold.why':
    'Het kopiëren gaat vanzelf verder als de update klaar is. Wat al gekopieerd is, staat er nog.',
  'view.destination.title': 'Uw account bij {provider}',
  'view.destination.body': 'U hebt dit account met uw eigen wachtwoord verbonden, zodat uw gegevens erin gekopieerd kunnen worden.',
  'view.destination.whatHappens':
    'Verwijderen wist uw wachtwoord hier, en er wordt niets meer naar dit account gekopieerd tot u het opnieuw verbindt. Wat al gekopieerd is, blijft daar staan.',
  'view.destination.drive': 'De verbinding met Cirrux Drive die u gaf, wordt mee verwijderd.',
  'view.destination.remove': 'Mijn wachtwoord verwijderen',
  'view.destination.confirm': 'Nu verwijderen? Opnieuw verbinden kan alleen met een nieuwe link van {who}.',
  'view.destination.confirmYes': 'Ja, verwijderen',
  'view.destination.keep': 'Niet verwijderen',
  'view.destination.removing': 'Bezig met verwijderen…',
  'view.destination.since': 'Er wordt niets meer naar dit account gekopieerd. Later verder? Vraag om een nieuwe link.',
  'view.destination.driveRemoved':
    'Uw verbinding met Cirrux Drive is hier ook verwijderd. Cirrux Mail toont de apps die u toestond onder Settings → Security; daar kunt u die ook beëindigen.',
  'state.lifecycle.active': 'Actief',
  'state.lifecycle.paused': 'Gepauzeerd',
  'state.lifecycle.cutover': 'Bezig met overstappen',
  'state.lifecycle.done': 'Afgerond',
  'state.lifecycle.continuous': 'Doorlopend',
  'state.stage.not_started': 'Nog niet gestart',
  'state.stage.paused': 'Gepauzeerd',
  'state.stage.copying': 'Wordt gekopieerd',
  'state.stage.kept_in_step': 'Wordt bijgehouden',
  'state.stage.ready_to_switch': 'Klaar om over te stappen',
  'state.stage.switching': 'Bezig met overstappen',
  'state.stage.done': 'Afgerond',
  'state.stage.needs_you': 'Wacht op u',
  'state.stage.starting_over': 'Begint opnieuw',
  'state.invoice.draft': 'Wordt opgemaakt',
  'state.invoice.sent': 'Verzonden',
  'state.invoice.paid': 'Betaald',
  'state.invoice.overdue': 'Achterstallig',
  'state.invoice.void': 'Vervallen',
  'state.link.live': 'Actief',
  'state.link.used': 'Toegang gegeven',
  'state.link.revoked': 'Ingetrokken',
  'state.link.expired': 'Ongebruikt verlopen',
  'runs.status.pending': 'In afwachting',
  'runs.status.running': 'Wordt uitgevoerd',
  'runs.status.success': 'Geslaagd',
  'runs.status.failed': 'Mislukt',
  'runs.status.cancelled': 'Geannuleerd',
  'runs.status.cutOff': 'Afgebroken',
  'mappings.filtered.lead': 'Alleen zichtbaar:',
  'mappings.filtered.clear': 'Toon alle migraties',
  'mappings.loadFailed': 'De migratielijst kon niet worden geladen.',
  'mappings.syncFailed': 'Het synchronisatieverzoek is niet voltooid.',
  'mappings.sync.asked': 'Aangevraagd. De volgende ronde begint vanzelf zodra er plaats is.',
  'failure.authExpired':
    'De verbinding met dit account is verlopen. Ga naar de pagina Accounts en druk daar op Opnieuw verbinden of Inloggegevens vervangen, welke van de twee er bij dit account staat. Daarna gaat de migratie verder waar die was gebleven. Er gaat niets verloren.',
  'failure.authExpired.cirruxDrive':
    'Cirrux Drive is niet verbonden met dit account. Druk op de pagina Accounts bij dit account op Cirrux Drive verbinden; daarna gaan de bestanden verder waar ze gestopt waren.',
  'failure.openAccounts': 'Naar Accounts',
  'failure.rateLimited':
    'De aanbieder vroeg ons (automatisch) om rustiger aan te doen. Er is niets mis: dit pauzeert en hervat vanzelf.',
  'failure.quotaExceeded':
    'Dit account heeft bereikt wat de aanbieder op één dag toestaat. Morgen gaat het kopiëren verder. U hoeft niets te doen.',
  'failure.policyRefused':
    'Nog niet gekopieerd: Google-bestanden in een formaat dat het nieuwe account niet kan ontvangen. Kies een formaat dat beide kanten aankan onder Exportformaat voor Google-bestanden, en klik op Probeer opnieuw. Of laat deze items achter.',
  'failure.policyRefused.dropbox':
    'Nog niet gekopieerd: Dropbox Paper-documenten, die Dropbox alleen als export kan laten ophalen. Kies een bestandsformaat onder Exportformaat voor Paper-documenten, en klik op Probeer opnieuw. Of laat deze items achter. Andere documenten die Dropbox in een eigen (intern)formaat bewaart, worden niet geëxporteerd: exporteer ze zelf vanuit Dropbox, of laat ze achter.',
  'failure.tooLarge':
    'Niet gekopieerd: te groot voor één ronde. Kopieer deze bestanden met de hand, of laat ze achter. Was de verbinding traag, klik dan op Probeer opnieuw zodra deze sneller is.',
  'failure.internalAddress':
    'Geen verbinding gemaakt, pas het serveradres aan. Druk op de pagina Accounts op Inloggegevens vervangen en vul een internetadres van de server in; daarna wordt verdergegaan waar gestopt was.',
  'failure.faultOnOurSide':
    'Er ging bij ons iets mis, niet bij een van uw accounts, dus u hoeft niets te veranderen. Het gaat verder zodra wij het hebben hersteld; blijft het zo, stuur het dan naar ons met de referentie.',
  'failure.sourceRefused':
    'Niet gekopieerd. De oude aanbieder liet dit niet lezen. Er is daarom niets naar het nieuwe account gegaan, en daar hoeft u niets te controleren. Probeer het opnieuw als dat is veranderd, of laat deze items achter.',
  'failure.targetFull':
    'Het nieuwe account is vol: dit past er niet meer bij. Maak daar ruimte, of vraag die aanbieder om meer ruimte. Probeer het daarna opnieuw.',
  'failure.targetRefused':
    'De nieuwe aanbieder weigerde dit te accepteren. Veelvoorkomende oorzaken: geen vrije ruimte meer, een grens aan de grootte van één geüpload bestand, een alleen-lezen map, of ontbrekende rechten op het nieuwe account. Als de aanbieder antwoord gaf met een interne fout, dan kan die terug worden gelezen in het logboek van de aanbieder zelf, niet in het antwoord dat wij terugkregen.',
  'failure.formatRefused':
    'De nieuwe aanbieder accepteert dit soort bestand niet. Met het account zelf is niets mis. Het ligt aan het formaat of de naam van dit bestand. Geef het in het oude account een andere naam, wijzig het exportformaat op de pagina van de migratie, of laat deze items achter.',
  'failure.formatRefused.cirrux':
    'Niet gekopieerd: Cirrux Drive slaat het onder deze naam niet op. Er staat daar misschien een bestand met dezelfde naam in andere hoofdletters of accenten, of Cirrux weigert de naam zelf. Geef een van beide een andere naam en klik daarna op Probeer opnieuw, of laat het achter.',
  'failure.network':
    'We konden de server niet bereiken. Dit is meestal tijdelijk, en er wordt vanzelf opnieuw geprobeerd.',
  'failure.unknown':
    'Wij weten niet wat hier misging. De melding van de aanbieder staat hieronder. Wordt u daar niet wijzer van? Stuur die dan naar ons, dan kijken wij mee.',
  'failure.sendItToUs': 'Stuur naar ons',
  'failure.reference': 'Referentie: {reference}',
  'failure.side.source': 'Dit gebeurde bij uw oude account.',
  'failure.side.target': 'Dit gebeurde bij uw nieuwe account.',
  'pause.ceiling':
    '{provider} heeft de daglimiet voor downloaden bereikt. Het kopiëren gaat verder na {resets}.',
  'pause.ceiling.unknown':
    '{provider} heeft de daglimiet voor downloaden bereikt. Het kopiëren gaat verder zodra de limiet weer vrij is.',
  'pause.ceiling.why':
    'Deze limiet is van uw oude aanbieder, niet van ons. Als wij daar overheen gaan, kan dat u ongeveer een dag buitensluiten uit uw eigen live mailbox, dus is de migratie voordien al gestopt. Er is niets misgegaan en er gaat niets verloren. De volgende ronde gaat verder waar deze stopte.',
  'pause.dataCeiling':
    'Nieuwe items wachten bij uw datalimiet van {ceiling}: {held} nog niet gekopieerd. Wijzigingen in wat al gekopieerd is, gaan wel door.',
  'pause.dataCeiling.moveUp': 'Ga naar {tier}: €{monthly} per maand.',
  'pause.dataCeiling.topUp': 'Of koop eenmalig nog {band} erbij, voor €{price}.',
  'pause.dataCeiling.why':
    'U kiest zelf of u een stap omhoog doet. Uw pakket en uw datalimiet gaan nooit omhoog zonder dat u ja zegt. Kiest u op de pagina Facturering voor een stap omhoog, dan gaat het kopiëren verder waar het was gebleven.',
  'pause.hold.heading': 'Het kopiëren is gepauzeerd',
  'pause.hold.default': 'We hebben het kopiëren gepauzeerd terwijl we het platform bijwerken.',
  'pause.hold.since': 'Gepauzeerd sinds',
  'pause.hold.why':
    'Met uw migratie is niets mis. Wat al gekopieerd is, blijft staan. Een ronde die al liep, wordt gewoon afgemaakt. Het geplande kopiëren start vanzelf weer zodra de update klaar is. Een migratie die u tijdens de pauze wilde starten, is niet gestart. Start die opnieuw na de update.',
  'pause.organisation.heading': 'Het kopiëren is gepauzeerd voor uw organisatie',
  'pause.organisation.default':
    'We hebben het kopiëren voor uw organisatie gepauzeerd terwijl we iets nakijken.',
  'pause.organisation.why':
    'Deze pauze geldt alleen voor uw organisatie en verandert niets aan wat al gekopieerd is. Een migratie die bezig was, is gestopt. Het kopiëren gaat vanaf daar vanzelf verder zodra we de pauze opheffen. Wat u tijdens de pauze probeerde te starten, is niet gestart: probeer het daarna opnieuw.',
  'lane.intro': 'Nieuwe items in het oude account komen ook in het nieuwe, en niets wordt verwijderd.',
  'lane.why':
    'Uw pakket daalt niet zolang dit loopt: het pad houdt zijn plek tot u het beëindigt, net als een migratie die nog niet klaar is. Verwijderingen in het oude account worden niet meer gesynchroniseerd. Wat u daar weghaalt, blijft in het nieuwe account staan. Wat u daar wijzigt, overschrijft de kopieën in het nieuwe account niet meer. We factureren niet langer dan twaalf maanden zonder het u opnieuw te vragen. Antwoordt u dan niet, dan stopt het kopiëren.',
  'lane.confirm': 'Blijven kopiëren, uw pakket blijft gelijk',
  'lane.cancel': 'Nu niet',
  'lane.selfhost.why':
    'Verwijderingen in het oude account worden niet meer gesynchroniseerd. Wat u daar weghaalt, blijft in het nieuwe account staan. Mensen ruimen een oud account vaak op of zeggen het op. Het risico is te groot dat dit ook in het nieuwe account iets verwijdert. Synchronisatie loopt op dit apparaat door tot u het beëindigt.',
  'lane.selfhost.confirm': 'Blijven kopiëren',
  'lane.alpha.why':
    'Wat u in het oude account verwijdert, blijft in het nieuwe account staan. Wat u in het oude account wijzigt, overschrijft de kopie in het nieuwe account niet meer. Dit loopt door tot u het beëindigt. Tijdens de Alpha kost dit niets.',
  'lane.alpha.confirm': 'Blijven kopiëren',
  'attention.title': 'Per migratie',
  'attention.intro': 'Eén regel per migratie, met een link naar alles wat wacht.',
  'attention.empty': 'Er wacht niets. Elke migratie loopt rustig door.',
  'attention.emptyNoneRunning': 'Er wacht niets op u en er loopt geen migratie.',
  'attention.organisation': 'Uw organisatie',
  'attention.quiet': '{count} lopen rustig door, er wacht niets op u.',
  'attention.quiet.one': '1 loopt rustig door, er wacht niets op u.',
  'attention.decisions': 'wijzigingen die een beslissing vragen',
  'attention.decisions.one': 'wijziging die een beslissing vraagt',
  'attention.deletions': 'verwijderingen om te bekijken',
  'attention.deletions.one': 'verwijdering om te bekijken',
  'attention.moves': 'verplaatsingen om te bevestigen',
  'attention.moves.one': 'verplaatsing om te bevestigen',
  'attention.canWait': 'kan wachten',
  'attention.failures': 'items die niet gekopieerd konden worden',
  'attention.failures.one': 'item dat niet gekopieerd kon worden',
  'attention.readyForCutover': 'gecontroleerd en klaar om af te ronden',
  'attention.graceEnded': 'overgangsperiode voorbij en niets gekozen, migraties die uit staan: {kinds}',
  'attention.failing': 'mislukt, en gaat niet verder zonder u: {kinds}',
  'attention.startOverWaits': 'begint opnieuw: de telling is klaar en wacht op antwoord',
  'attention.sharingOpen': 'regels open op de deel-checklist',
  'attention.sharingOpen.one': 'regel open op de deel-checklist',
  'attention.couldNotRead': 'Eén wachtrij kon niet gelezen worden; deze aantallen kunnen te laag zijn.',
  'attention.couldNotRead.why':
    'Het getoonde aantal is wat we konden lezen, en niet per se compleet. Wat niet te raadplegen was, wordt als onleesbaar geregistreerd, niet als afwezig. We weten nog niet of alles is gekopieerd. De redenen voor het niet kunnen lezen staan per item aangegeven, met daarbij wat de server aangaf.',
  'attention.failed': 'Deze lijst kon niet geladen worden.',
  // *Gemigreerd* for the migration's copying, and *afgerond* for finished, as
  // the glossary says them; *testmigratie* as T3's refusals say it.
  'testMigration.banner':
    'Test: alleen items waarvan de titel {marker} bevat, worden gekopieerd. Deze migratie kan niet worden afgerond.',
  'testMigration.badge': 'Test',
};
