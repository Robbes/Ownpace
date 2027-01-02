// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The people migrated for, their pages and their links.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'personLink.empty': 'No link yet for this person.',
  // One link for the whole journey (workplan 0176 T4, §12; the owner,
  // 2026-11-26): a person's page makes one link, where it made two.
  'personLink.one.title': 'A link for {name}',
  'personLink.one.blurb':
    'It asks {name} to connect each account once. After that it is their own page, with how far the copying is.',
  'personLink.one.why':
    'They need no Ownpace account. You send the link yourself. The page shows numbers and progress. It shows no folder names, no file names and no subjects.',
  'personLink.one.asksFor': 'How long can {name} connect?',
  'personLink.one.issue': 'Create link',
  'personLink.one.urlLabel': 'The link',
  'personLink.one.asksUntil': '{name} can connect until {date}.',
  'personLink.one.asksEnded': 'Connecting through it has ended.',
  'personLink.one.pageUntil': 'The page works until {date}.',
  // Asking again on the same link, and extending its page (0176 §8.4, §8.2,
  // §15): the two sentences after *Ask again* are the plan's own.
  'personLink.one.askAgain': 'Ask again',
  'personLink.one.askAgain.said': '{name}’s own link asks again, for 30 days. Tell {name} to open it.',
  'personLink.one.askAgain.each':
    'Every account of {name} was connected, so the link asks for each again, for 30 days. Tell {name} to open it.',
  'personLink.one.askAgain.nothing': 'There is nothing to ask {name} for now.',
  'personLink.one.asksNothing':
    'Every account of {name} is connected, so the link asks nothing now. If a connection stops, the link asks again by itself.',
  'personLink.one.extend': 'Extend the page',
  'personLink.one.extended': 'The page now works until {date}.',
  'personLink.one.asksAfterAStop':
    '{name} stopped the copying for an account. This link asks for it again. Send it only if {name} agrees to continue.',
  'personLink.one.expiredNudge': 'Their link has stopped working. Create another if they still need it.',
  'personLink.kind.grant': 'A grant link, sent before.',
  'personLink.kind.view': 'A progress link, sent before.',
  // Where a person's link is made (workplan 0176 D13 (a), the owner,
  // 2026-11-26): the person's first screen asks whether they were told.
  'personLink.tellFirst': 'Tell {name} first, by phone or in person. The page asks whether you did.',
  // Making a person's link (workplan 0176 §12, T8): a tick before the button,
  // how the page speaks to them (T7), your name once, the Alpha's Google
  // lines, and a message to send with the link, in their language and voice.
  // Nothing asks who you are to them (D7, reversed by the owner, 2026-11-26).
  'personLink.told': 'I have told {name} that a link is coming: by phone, or in person.',
  // Why *Create grant link* is pale, under it (workplan 0189 T7, small finding g).
  'personLink.issueNeeds': 'Tick the box above first.',
  'personLink.voice.label': 'How does the page speak to {name}?',
  'personLink.voice.dutchU': 'Dutch, with u',
  'personLink.voice.dutchJe': 'Dutch, with je',
  'personLink.voice.english': 'English',
  'personLink.voice.child': 'Is {name} under 16? Then a parent completes the link together with {name}.',
  'personLink.name.label': 'Your name, as {name} knows you',
  'personLink.name.hint': 'Shown on {name}’s page, so {name} can check it is you.',
  // THE NUMBER, ASKED WHERE THE LINK IS MADE (workplan 0189 T15, finding F26).
  // The person's page offers a number to check, and the form asked for the
  // name alone: the number was asked on Team, where few go before their first
  // link. The label says which number, the one the person already has, since
  // that is what makes it worth checking. The line says what it is for.
  'personLink.phone.label': 'Your phone number, as {name} has it',
  'personLink.phone.hint': 'Shown on {name}’s page, so {name} can call you to check.',
  'personLink.alpha.testUsers':
    "During the Alpha, Google only lets in addresses on its list of test users. Mail us {name}'s Google address first, and wait for our answer.",
  'personLink.alpha.guide': 'How this goes, in the tester guide',
  'personLink.together': 'Do the Google step together if you can. Google shows a warning during the Alpha.',
  'personLink.message.label': 'A message to send with it',
  'personLink.message.hint': 'You may change it before you send it.',
  'personLink.message.copy': 'Copy message',
  'personLink.message.copied': 'Message copied',
  'personLink.print': 'Print a sheet for {name}',
  // The message itself is in the person's language and voice, not the
  // member's (§12): its words are `message.*` below, chosen by that.
  'message.toPerson':
    'This is the link I told you about. It opens a page from Ownpace, where you give permission to copy your {what} to {destination}. There is no hurry. The link works until {date}. Shall we do it together? Call me when you want to start.',
  'personLink.asksAgain':
    'Every Google account of theirs is connected, so this link asks them to connect each one again. Send it when a connection has stopped working.',
  'personLink.view.title': 'One progress link for everything',
  'personLink.view.blurb':
    'One page where this person can follow all of their migrations and take back the access they gave.',
  'personLink.view.empty': 'No progress link yet for this person.',
  // The link's OTHER lifetime (workplan 0122). Same panel, same revoke, and
  // its own words — the credential list's ("this link is spent") would be
  // wrong about a link that grants nothing and is never spent.
  'viewLink.title': 'Progress links',
  'viewLink.blurb': 'A page where they can watch their own migration; no account needed.',
  'viewLink.why':
    'The page shows numbers and progress. It shows no folder names, no file names and no subjects. That is why this link may last longer. You send it yourself, and you can take it back whenever you like. An account that is not Google’s can have one too. Its page shows progress and asks for no password.',
  'viewLink.issue': 'Create progress link',
  'viewLink.issued.urlLabel': 'The progress link',
  'viewLink.empty': 'No progress links yet for this migration.',
  'viewLink.expiredNudge': 'Their page has stopped working. Create another if they still need it.',
  // A migration's page, now that a link is the person's (ADR-0035, amended
  // 2026-09-29; the owner, 2026-10-03: "yes, replace the per-migration links").
  'migrationLinks.title': 'Links',
  'migrationLinks.perPerson': 'Grant and progress links are made per person: one for all of {name}’s migrations.',
  'migrationLinks.openPerson': 'Open {name}’s page',
  'migrationLinks.whoFor': 'Who is this for?',
  'migrationLinks.whoFor.why': 'Links are made per person, so first say who this migration is for.',
  'migrationLinks.whoFor.save': 'Save',
  // The list's first line, shown until a person is chosen (UX sweep,
  // 2026-10-17): nobody is preset, so one press cannot give a shared mailbox
  // to whoever comes first in the list.
  'migrationLinks.whoFor.choose': 'Choose a person…',
  'migrationLinks.peopleFailed': 'Could not read who this migration is for.',
  'migrationLinks.sent.grant': 'Grant links sent before',
  'migrationLinks.sent.view': 'Progress links sent before',
  'migrationLinks.sent.blurb': 'They work until they expire. Revoke one here if it should stop sooner.',
  'migrationLinks.sent.why':
    'Links are made per person.',
  // The people being moved (ADR-0050, 0153 T3). A person on screen is their
  // name; the grouping has no noun (D6). "Needs you" is the approved family
  // (0153 T6 (b)).
  'people.count.one': '1 person',
  'people.count.many': '{n} people',
  'people.needYou.one': '1 needs you',
  'people.needYou.many': '{n} need you',
  'people.fromTo': 'From {from} to {to}',
  'people.needsYou': 'Needs you: {n}',
  // Beside that number, quieter: deletions and moves stop nothing (0189 T18).
  'people.canWait.one': '1 deleted or moved item can wait',
  'people.canWait.many': '{n} deleted or moved items can wait',
  'people.needsUnknown': 'Could not count what needs you.',
  'people.implicit': 'Your migrations',
  'people.addMigration': 'Add a migration',
  'people.noneYet': 'Nothing for this person yet.',
  'people.lastPass': 'Last pass {when}',
  'people.noPassYet': 'No pass yet',
  // THE SENTENCE UNDER A DATA TYPE'S STAGE (0154 T1 (b)), after its count:
  // *18,234 of ~19,000 · last pass 2 minutes ago*. *Pass* is the
  // glossary's word for a round of copying; *the check* is the verification,
  // as the menu's *Check* names it, and the two are kept apart.
  // An export's line before it starts (0153 open question 5, item 2).
  // The row does not say whose export it is, and Apple's is no Takeout
  // (workplan 0189, small finding s). So the line names none.
  'people.line.waitsForExport': 'Waiting for the export',
  'people.line.howToExport': 'how to make one',
  'people.line.lastPass': 'last pass {when}',
  // A sign of life while a first copy runs (workplan 0189, F16).
  'people.line.lastActive': 'last active {when}',
  // What the count leaves out, short: its meaning is on the migration's page.
  'people.line.leftAsIs': '{count} left as they are',
  'people.line.checkPassed': 'The check passed {when}',
  // A migration that is due while as many passes run as may (0143 T1): why it
  // does not move, and that nobody has to press anything. Never how many
  // others wait.
  'people.line.waitsForItsTurn': 'Waiting its turn: the next pass starts by itself as soon as there is room.',
  // Another migration takes its copies out of the same new account (workplan
  // 0190). Nobody has to press anything here either.
  'people.line.waitsForAnother':
    'Waiting for another migration into the same new account, which is starting over. After that this one goes on by itself.',
  // Under a paused migration that copied before (workplan 0189 T3, F18): what
  // paused means. Its chip says the word already.
  'people.line.paused': 'Nothing is copied until you start again. What was copied stays.',
  // Between the two providers' tiles, for a screen reader: the arrow is
  // drawn, and the tiles' letters are hidden, so without it the line was
  // heard as *Gmail Soverin*, with no way to tell which is the source.
  'people.line.to': 'to',
  // THE LAST 90 DAYS FIRST (workplan 0170 §7.2, §7.3): one line for a
  // migration's window, under its name. The milestone and what follows it,
  // while the older items are copied; a migration of only the last 90 days
  // kept in step for them, as its stage says.
  'people.line.keptForRecent': 'Kept in step for the last 90 days.',
  'people.line.recentFirst': 'Copying your last 90 days first.',
  'people.line.recentIn': 'Your last 90 days are in.',
  'people.line.olderComing': 'Older items are still coming.',
  // A SIGN-IN THAT ENDED (workplan 0189 T2, F15): once under a migration, in
  // amber, where its chip says *Needs you*. What happened, that nothing is
  // lost, and where it is mended: three sentences, read one after another
  // (`SignInEnded.tsx`). Google is named only where the accounts list says
  // the account it ended at is Google's (`ended-account-sign-in.ts`).
  'people.signIn.endedByGoogle': 'Google ended the sign-in, so copying has stopped for now.',
  'people.signIn.ended':
    'The sign-in to an account of this migration no longer works, so copying has stopped for now.',
  'people.signIn.nothingLost': 'Nothing is lost.',
  // The member's own press, on a Google account's row: its button is *Reconnect*
  // (`connections.reconnect`), and the link beside this sentence says that word.
  'people.signIn.reconnect': 'Reconnect and it carries on where it was.',
  // Another provider, or an account the pass could not name: the row on Accounts
  // says which button it has, so this sentence names none.
  'people.signIn.onAccounts': 'Accounts shows which account it is and how to connect it again.',
  // An account its person signed in to through their link: its row on Accounts
  // has no button, and a new link asks them again (`person-link-routes.ts`).
  'people.signIn.newLink':
    '{name} signed in to this account themselves, through their link. Tell {name} to open that link and sign in again there. If that does not work, make {name} a new link. After they sign in, it carries on where it was.',
  'people.signIn.toTheirLink': 'The link for {name}',
  'people.loadFailed': 'Could not load who each migration is for.',
  'people.unassigned.title': 'Not with a person yet',
  'people.unassigned.hint': 'Add each to the person it is for; it joins their card.',
  'people.addTo': 'Add to',
  'people.addTo.submit': 'Add',
  'people.addTo.failed': 'The migration was not added.',
  'people.notAdded': 'The migration was made, but not added to the person.',
  'people.notAdded.where': 'Migrations lists it under Not with a person yet, press to add.',
  'people.new.title': 'Add a person',
  'people.new.name': 'Name',
  'people.new.email': 'Email address, for their link (optional)',
  'people.new.submit': 'Add person',
  // Why the button is pale, under it (workplan 0189 T7, small finding g).
  'people.new.needs': 'Type a name first.',
  'people.new.failed': 'The person was not added.',
  // THE PERSON YOU ARE (ADR-0050, amended 2026-11-19): *Myself* when adding a
  // person, *This is me* on a person's page. *Who is it for?* then chooses
  // that person first, so the hint says it, under both.
  'people.new.who': 'Who is this?',
  'people.new.myself': 'Myself',
  'people.new.someoneElse': 'Someone else',
  'people.myself.hint': 'When you start a migration, this person is then chosen first.',
  'person.me.is': 'This is you.',
  'person.me.mark': 'This is me',
  'person.me.unmark': 'This is not me',
  'person.me.failed': 'Could not save whether this is you.',
  // A person's page (0153 T5): their migrations, and the steps before they
  // switch as one list (0154 T4). The steps keep the hub's names (hub.*).
  'person.back': '← Migrations',
  // ---- Deleting a person, asked first (workplan 0189 T18, F31). The privacy
  // policy says the name, the address and how the page speaks to them are kept
  // until the person is deleted (§4.6), and no screen could. What goes and what
  // stays is said before the yes. *Not with a person yet* is the Migrations
  // page's own heading (`people.unassigned.title`), letter for letter.
  'person.delete.title': 'Delete this person',
  'person.delete.hint': 'This deletes what you entered for {name}, not the migrations.',
  'person.delete.open': 'Delete {name}…',
  'person.delete.question': 'Delete {name}?',
  'person.delete.goes': 'The name, the email address for their link and how the page speaks to {name} are deleted.',
  'person.delete.links':
    'Every link you made for {name} stops working. {name} can then no longer follow the migrations, or take back access.',
  'person.delete.migrationsStay.one': 'The migration stays as it is. You find it under Not with a person yet.',
  'person.delete.migrationsStay.many': 'The migrations stay as they are. You find them under Not with a person yet.',
  'person.delete.final': 'You cannot undo this.',
  'person.delete.no': 'No, do not delete',
  'person.delete.yes': 'Yes, delete {name}',
  'person.delete.working': 'Deleting {name}…',
  'person.delete.failed': 'The person was not deleted.',
  'person.delete.done': '{name} is deleted.',
  'person.delete.done.migrations.one': 'The migration is under Not with a person yet.',
  'person.delete.done.migrations.many': 'The migrations are under Not with a person yet.',
  'person.notFound': 'There is no such person here.',
  'person.loadFailed': 'Could not load this person.',
  'person.details': 'Details',
  // An appliance migration whose file gives it no name (0153 T8), called by where it goes.
  'person.rowName': '{from} to {to}',
  // A migration that waits for their grant, and what the grant does to it
  // when it lands (start when granted, per person; the owner, 2026-10-03).
  'person.awaiting.startsByItself':
    'Waits for {name} to connect, then starts by itself: another migration of theirs has been started.',
  'person.awaiting.reviewAndStart': 'Waits for {name} to connect. Once they have, open Details to review and start it.',
  'person.awaiting.ranBefore': 'Waits for {name} to connect again.',
  // What each migration waits for, by account (workplan 0174 §4.6): the
  // destination a person connects with their own password, the wrong
  // passwords on their live link, and a card locked after five. Counts only:
  // never the server's own words for a refusal.
  'person.awaiting.destination': 'Waits for {name} to connect the new account {account}.',
  'person.awaiting.tries': 'Wrong passwords for {account} on this link: {n}. Tries left: {left}.',
  'person.awaiting.locked': '{account} is locked on this link after five tries. Make {name} a new link.',
  'person.awaiting.unread': 'Which of these wait for {name} to connect could not be read.',
  'person.links.title': 'For {name}',
  // In place of the grant link, for a person none of whose migrations reads
  // Google: the server would only refuse one (`nothing_to_grant`).
  'person.links.noGoogle':
    "None of {name}'s migrations reads an account a link can connect. Their accounts are connected on the Accounts page.",
  'person.steps.title': 'Before you switch',
  'person.steps.hint': 'Each step, summed across this person’s migrations.',
  'person.state.done': 'Done',
  'person.state.needsYou': 'Needs you',
  'person.state.canWait': 'Can wait',
  'person.state.notYet': 'Not yet',
  // Confirmed's alone, until a read-back has finished (workplan 0189 T1, F22; the owner, 2026-12-29).
  'person.state.optional': 'Optional',
  'person.step.none': 'None',
  'person.step.unread': 'Could not be read',
  // Deletions, Moves and Failures of a finished migration (2026-12-23):
  // nobody counts them any more, so no count and no *Done*.
  'person.step.closed': 'No longer reported: this migration is finished',
  'person.step.closed.many': 'No longer reported: these migrations are finished',
  // A migration's own link under a queue's step, when its count could not be read.
  'person.step.linkUnread': '{name} (could not be read)',
  'person.step.deletions': '{n} to look at',
  'person.step.moves': '{n} reported',
  'person.step.failures.one': '1 could not be copied',
  'person.step.failures.many': '{n} could not be copied',
  'person.step.sharing': '{n} to go through',
  // The list has no share on it. It is read only when somebody asks, so this is never *None*.
  'person.step.sharing.noList': 'No list yet',
  // There is a list, and the shares on it are made right after the switch (ADR-0032).
  'person.step.sharing.waits': '{n} for after the switch',
  'person.step.check.passed': 'Passed',
  'person.step.check.partly': 'Passed for {n} of {total}',
  'person.step.check.notYet': 'Not passed yet',
  'person.step.check.notRun': 'Not run yet',
  'person.step.check.running': 'Running now',
  'person.step.check.couldNotRun': 'Could not run {when}',
  'person.step.check.notPassedWhen': 'Did not pass {when}',
  'person.step.check.passedWhen': 'Passed {when}',
  'person.step.confirmed.optional': 'Not needed to switch. Takes hours.',
  'person.step.confirmed.done': 'Ready to read',
  'person.step.finish.notYet': 'Switch mail delivery, then end',
  // Finish of migrations that move no mail: there is no mail delivery to switch.
  'person.step.finish.notYet.noMail': 'Switch to the new account, then end',
  'person.step.finish.done': 'Finished',
  // Every migration switched, and one is kept in step after it (the continuous lane).
  'person.step.finish.continuous': 'Switched, and kept in step',
  // A migration of only the last 90 days is not switched over before it is
  // broadened (workplan 0170, the owner's D8): Finish waits for *Copy everything*.
  'person.step.finish.recentOnly': 'After Copy everything',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'personLink.empty': 'Nog geen link voor deze persoon.',
  'personLink.one.title': 'Een link voor {name}',
  'personLink.one.blurb':
    'De link vraagt {name} om elk account één keer te verbinden. Daarna is het de eigen pagina van {name}, met hoe ver het kopiëren is.',
  'personLink.one.why':
    'Een Ownpace-account is niet nodig. U stuurt de link zelf. De pagina toont aantallen en voortgang. Namen van mappen, namen van bestanden en onderwerpen staan er niet op.',
  'personLink.one.asksFor': 'Hoe lang kan {name} verbinden?',
  'personLink.one.issue': 'Link maken',
  'personLink.one.urlLabel': 'De link',
  'personLink.one.asksUntil': '{name} kan verbinden tot {date}.',
  'personLink.one.asksEnded': 'Verbinden via deze link kan niet meer.',
  'personLink.one.pageUntil': 'De pagina werkt tot {date}.',
  'personLink.one.askAgain': 'Opnieuw vragen',
  'personLink.one.askAgain.said':
    'De eigen link van {name} vraagt het opnieuw, 30 dagen lang. Vertel {name} dat de link weer open moet.',
  'personLink.one.askAgain.each':
    'Elk account van {name} was verbonden. De link vraagt daarom om elk account opnieuw, 30 dagen lang. Vertel {name} dat de link weer open moet.',
  'personLink.one.askAgain.nothing': 'Er is nu niets om {name} om te vragen.',
  'personLink.one.asksNothing':
    'Elk account van {name} is verbonden. De link vraagt nu dus niets. Stopt een verbinding, dan vraagt de link er vanzelf opnieuw om.',
  'personLink.one.extend': 'Pagina verlengen',
  'personLink.one.extended': 'De pagina werkt nu tot {date}.',
  'personLink.one.asksAfterAStop':
    '{name} heeft het kopiëren voor een account gestopt. Deze link vraagt er opnieuw om. Stuur de link alleen als {name} verder wil.',
  'personLink.one.expiredNudge': 'De link werkt niet meer. Maak een nieuwe als dat nog nodig is.',
  'personLink.kind.grant': 'Een toegangslink, eerder verstuurd.',
  'personLink.kind.view': 'Een voortgangslink, eerder verstuurd.',
  'personLink.tellFirst': 'Vertel het {name} eerst, aan de telefoon of persoonlijk. De pagina vraagt of u dat hebt gedaan.',
  'personLink.told': 'Ik heb {name} verteld dat er een link komt: aan de telefoon, of persoonlijk.',
  'personLink.issueNeeds': 'Zet eerst het vinkje hierboven.',
  'personLink.voice.label': 'Hoe spreekt de pagina {name} aan?',
  'personLink.voice.dutchU': 'Nederlands, met u',
  'personLink.voice.dutchJe': 'Nederlands, met je',
  'personLink.voice.english': 'Engels',
  'personLink.voice.child': 'Is {name} jonger dan 16? Dan rondt een ouder de link samen met {name} af.',
  'personLink.name.label': 'Uw naam, zoals {name} u kent',
  'personLink.name.hint': 'Staat op de pagina van {name}, zodat {name} u herkent.',
  'personLink.phone.label': 'Uw telefoonnummer, zoals {name} het heeft',
  'personLink.phone.hint': 'Staat op de pagina van {name}, zodat {name} u kan bellen.',
  'personLink.alpha.testUsers':
    'Tijdens de Alpha laat Google alleen adressen toe die op de lijst van testgebruikers staan. Mail ons eerst het Google-adres van {name}, en wacht op ons antwoord.',
  'personLink.alpha.guide': 'Hoe dat gaat, in de handleiding',
  'personLink.together': 'Doe de stap bij Google het liefst samen. Google toont tijdens de Alpha een waarschuwing.',
  'personLink.message.label': 'Een bericht om mee te sturen',
  'personLink.message.hint': 'U mag het aanpassen voordat u het verstuurt.',
  'personLink.message.copy': 'Bericht kopiëren',
  'personLink.message.copied': 'Bericht gekopieerd',
  'personLink.print': 'Een vel voor {name} afdrukken',
  'message.toPerson':
    'Dit is de link waarover ik u vertelde. U komt op een pagina van Ownpace. Daar geeft u toestemming om uw {what} te kopiëren naar {destination}. Er is geen haast: de link werkt tot {date}. Zullen we het samen doen? Bel mij als u wilt beginnen.',
  'personLink.asksAgain':
    'Elk Google-account van deze persoon is verbonden; deze link vraagt om elk account opnieuw te verbinden. Stuur hem als een verbinding niet meer werkt.',
  'personLink.view.title': 'Eén voortgangslink voor alles',
  'personLink.view.blurb':
    'Eén pagina waarop deze persoon alle eigen migraties kan volgen en toegang kan intrekken.',
  'personLink.view.empty': 'Nog geen voortgangslink voor deze persoon.',
  'viewLink.title': 'Voortgangslinks',
  'viewLink.blurb':
    'Een pagina waarop deze persoon de eigen migratie kan volgen, zonder in te loggen.',
  'viewLink.why':
    'De pagina toont aantallen en voortgang. Namen van mappen, namen van bestanden en onderwerpen van mails staan er niet op. Daarom mag deze link langer geldig zijn. U stuurt hem zelf, en u kunt hem altijd weer intrekken. Zo’n link kan er ook zijn voor een account dat niet van Google is. De pagina toont dan de voortgang en vraagt geen wachtwoord.',
  'viewLink.issue': 'Voortgangslink maken',
  'viewLink.issued.urlLabel': 'De voortgangslink',
  'viewLink.empty': 'Nog geen voortgangslinks voor deze migratie.',
  'viewLink.expiredNudge':
    'De pagina van deze persoon werkt niet meer. Maak een nieuwe als die nog nodig is.',
  // De pagina van een migratie, nu een link van de persoon is (ADR-0035,
  // gewijzigd 2026-09-29; de eigenaar, 2026-10-03).
  'migrationLinks.title': 'Links',
  'migrationLinks.perPerson': 'Toegangs- en voortgangslinks worden per persoon gemaakt: één voor alle migraties van {name}.',
  'migrationLinks.openPerson': 'Pagina van {name} openen',
  'migrationLinks.whoFor': 'Voor wie is dit?',
  'migrationLinks.whoFor.why': 'Links worden per persoon gemaakt, dus kies eerst voor wie deze migratie is.',
  'migrationLinks.whoFor.save': 'Opslaan',
  'migrationLinks.whoFor.choose': 'Kies een persoon…',
  'migrationLinks.peopleFailed': 'Het is niet gelukt te lezen voor wie deze migratie is.',
  'migrationLinks.sent.grant': 'Eerder verstuurde toegangslinks',
  'migrationLinks.sent.view': 'Eerder verstuurde voortgangslinks',
  'migrationLinks.sent.blurb': 'Werken tot deze verlopen. Trek een link in als die eerder moet stoppen.',
  'migrationLinks.sent.why':
    'Links worden per persoon gemaakt.',
  'people.count.one': '1 persoon',
  'people.count.many': '{n} personen',
  'people.needYou.one': '1 wacht op u',
  'people.needYou.many': '{n} wachten op u',
  'people.fromTo': 'Van {from} naar {to}',
  'people.needsYou': 'Wacht op u: {n}',
  'people.canWait.one': '1 verwijderd of verplaatst item kan wachten',
  'people.canWait.many': '{n} verwijderde of verplaatste items kunnen wachten',
  'people.needsUnknown': 'Het is niet gelukt te bepalen wat op u wacht.',
  'people.implicit': 'Uw migraties',
  'people.addMigration': 'Migratie toevoegen',
  'people.noneYet': 'Nog niets voor deze persoon.',
  'people.lastPass': 'Laatste ronde {when}',
  'people.noPassYet': 'Nog geen ronde',
  'people.line.waitsForExport': 'Wacht op de export',
  'people.line.howToExport': 'zo maakt u er een',
  'people.line.lastPass': 'laatste ronde {when}',
  'people.line.lastActive': 'laatst actief {when}',
  'people.line.leftAsIs': '{count} ongemoeid gelaten',
  'people.line.checkPassed': 'De verificatie is {when} geslaagd',
  'people.line.waitsForItsTurn':
    'Is nog niet aan de beurt: de volgende ronde begint vanzelf zodra er plaats is.',
  'people.line.waitsForAnother':
    'Wacht op een andere migratie naar hetzelfde nieuwe account, die opnieuw begint. Daarna gaat deze vanzelf verder.',
  'people.line.paused': 'Er wordt niets gekopieerd tot u weer start. Wat al gekopieerd is, blijft staan.',
  'people.line.to': 'naar',
  'people.line.keptForRecent': 'Wordt bijgehouden voor de afgelopen 90 dagen.',
  'people.line.recentFirst': 'Eerst de afgelopen 90 dagen.',
  'people.line.recentIn': 'De afgelopen 90 dagen staan erin.',
  'people.line.olderComing': 'Oudere items komen nog.',
  'people.signIn.endedByGoogle': 'Google heeft de aanmelding beëindigd, dus het kopiëren staat nu stil.',
  'people.signIn.ended':
    'De aanmelding bij een account van deze migratie werkt niet meer, dus het kopiëren staat nu stil.',
  'people.signIn.nothingLost': 'Er is niets verloren.',
  'people.signIn.reconnect': 'Verbind opnieuw, dan gaat het verder waar het was.',
  'people.signIn.onAccounts':
    'Op de pagina Accounts staat welk account het is en hoe u het opnieuw verbindt.',
  'people.signIn.newLink':
    '{name} heeft zich bij dit account zelf aangemeld, via de eigen link. Vertel {name} dat de link weer open moet. Daar meldt {name} zich opnieuw aan. Lukt dat niet, maak dan een nieuwe link voor {name}. Na het aanmelden gaat het verder waar het was.',
  'people.signIn.toTheirLink': 'De link voor {name}',
  'people.loadFailed': 'Het is niet gelukt te laden bij wie elke migratie hoort.',
  'people.unassigned.title': 'Nog niet bij een persoon',
  'people.unassigned.hint': 'Voeg elke migratie toe aan de persoon voor wie ze is.',
  'people.addTo': 'Toevoegen aan',
  'people.addTo.submit': 'Toevoegen',
  'people.addTo.failed': 'De migratie is niet toegevoegd.',
  'people.notAdded': 'De migratie is gemaakt, maar niet aan een persoon toegevoegd.',
  'people.notAdded.where':
    'Migraties toont deze onder Nog niet bij een persoon; voeg toe aan een persoon.',
  'people.new.title': 'Persoon toevoegen',
  'people.new.name': 'Naam',
  'people.new.email': 'E-mailadres, voor de link (optioneel)',
  'people.new.submit': 'Persoon toevoegen',
  'people.new.needs': 'Typ eerst een naam.',
  'people.new.failed': 'De persoon is niet toegevoegd.',
  'people.new.who': 'Wie is dit?',
  'people.new.myself': 'Ikzelf',
  'people.new.someoneElse': 'Iemand anders',
  'people.myself.hint': 'Als u een migratie start, is deze persoon dan al gekozen.',
  'person.me.is': 'Dit bent u.',
  'person.me.mark': 'Dit ben ik',
  'person.me.unmark': 'Dit ben ik niet',
  'person.me.failed': 'Het is niet gelukt op te slaan of u dit bent.',
  'person.back': '← Migraties',
  'person.delete.title': 'Deze persoon verwijderen',
  'person.delete.hint': 'Dit verwijdert wat u voor {name} hebt ingevuld, niet de migraties.',
  'person.delete.open': '{name} verwijderen…',
  'person.delete.question': '{name} verwijderen?',
  'person.delete.goes': 'De naam, het e-mailadres voor de link en hoe de pagina {name} aanspreekt, worden verwijderd.',
  'person.delete.links':
    'Elke link die u voor {name} maakte, werkt niet meer. {name} kan de migraties dan niet meer volgen, en toegang niet meer intrekken.',
  'person.delete.migrationsStay.one': 'De migratie blijft zoals die is. U vindt die onder Nog niet bij een persoon.',
  'person.delete.migrationsStay.many': 'De migraties blijven zoals ze zijn. U vindt ze onder Nog niet bij een persoon.',
  'person.delete.final': 'Dit kunt u niet terugdraaien.',
  'person.delete.no': 'Nee, niet verwijderen',
  'person.delete.yes': 'Ja, {name} verwijderen',
  'person.delete.working': '{name} wordt verwijderd…',
  'person.delete.failed': 'De persoon is niet verwijderd.',
  'person.delete.done': '{name} is verwijderd.',
  'person.delete.done.migrations.one': 'De migratie staat onder Nog niet bij een persoon.',
  'person.delete.done.migrations.many': 'De migraties staan onder Nog niet bij een persoon.',
  'person.notFound': 'Deze persoon bestaat hier niet.',
  'person.loadFailed': 'Het is niet gelukt om deze persoon te laden.',
  'person.details': 'Details',
  'person.rowName': '{from} naar {to}',
  'person.awaiting.startsByItself':
    'Wacht tot {name} verbindt en start dan vanzelf: een andere migratie van {name} is al gestart.',
  'person.awaiting.reviewAndStart': 'Wacht tot {name} verbindt. Open daarna Details om deze te controleren en te starten.',
  'person.awaiting.ranBefore': 'Wacht tot {name} opnieuw verbindt.',
  'person.awaiting.destination': 'Wacht tot {name} het nieuwe account {account} verbindt.',
  'person.awaiting.tries': 'Onjuiste wachtwoorden voor {account} met deze link: {n}. Pogingen over: {left}.',
  'person.awaiting.locked': '{account} is geblokkeerd voor deze link na vijf pogingen. Maak een nieuwe link voor {name}.',
  'person.awaiting.unread': 'Welke hiervan wachten tot {name} verbindt, kon niet worden gelezen.',
  'person.links.title': 'Voor {name}',
  'person.links.noGoogle':
    'Geen van de migraties van {name} leest een account dat een link kan verbinden. De accounts van {name} verbindt u op de pagina Accounts.',
  'person.steps.title': 'Voordat u overstapt',
  'person.steps.hint': 'Elke stap, opgeteld over de migraties van deze persoon.',
  'person.state.done': 'Klaar',
  'person.state.needsYou': 'Wacht op u',
  'person.state.canWait': 'Kan wachten',
  'person.state.notYet': 'Nog niet',
  'person.state.optional': 'Kan, hoeft niet',
  'person.step.none': 'Geen',
  'person.step.unread': 'Niet gelezen',
  'person.step.closed': 'Wordt niet meer gemeld: deze migratie is afgerond',
  'person.step.closed.many': 'Wordt niet meer gemeld: deze migraties zijn afgerond',
  'person.step.linkUnread': '{name} (kon niet worden gelezen)',
  'person.step.deletions': '{n} om te bekijken',
  'person.step.moves': '{n} gemeld',
  'person.step.failures.one': '1 kon niet worden gekopieerd',
  'person.step.failures.many': '{n} konden niet worden gekopieerd',
  'person.step.sharing': '{n} om door te lopen',
  'person.step.sharing.noList': 'Nog geen lijst',
  'person.step.sharing.waits': '{n} voor na de overstap',
  'person.step.check.passed': 'Geslaagd',
  'person.step.check.partly': 'Geslaagd voor {n} van {total}',
  'person.step.check.notYet': 'Nog niet geslaagd',
  'person.step.check.notRun': 'Nog niet uitgevoerd',
  'person.step.check.running': 'Nu bezig',
  'person.step.check.couldNotRun': 'Uitvoeren mislukt {when}',
  'person.step.check.notPassedWhen': 'Niet geslaagd {when}',
  'person.step.check.passedWhen': 'Geslaagd {when}',
  'person.step.confirmed.optional': 'Niet nodig om over te stappen. Duurt uren.',
  'person.step.confirmed.done': 'Klaar om te lezen',
  'person.step.finish.notYet': 'Zet de e-mailbezorging om, en rond dan af',
  'person.step.finish.notYet.noMail': 'Stap over op het nieuwe account, en rond dan af',
  'person.step.finish.done': 'Afgerond',
  'person.step.finish.continuous': 'Overgestapt, en wordt bijgehouden',
  'person.step.finish.recentOnly': 'Na Alles kopiëren',
};
