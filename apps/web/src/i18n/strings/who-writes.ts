// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Who writes to a mailbox (ADR-0056; workplan 0188 §6): the yes
 * with its notice, the list, one sender opened, and the entry to the page on
 * a person's own page and on Finish's step 4.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 *
 * THE YES IS A NOTICE (0188 §5, §6.1). The seven sentences under
 * `whoWrites.yes.*` are what a person says yes to, and the server records
 * which notice that was (`CORRESPONDENT_NOTICE`). A change of what they say
 * is a new notice, and its date moves with it.
 *
 * THE OWNER'S WORDS SINCE 2026-12-26 (0188 §10 D11; §11 A2, A5): the page's
 * English name, *Subscriptions/services*, and the Dutch throughout, which is
 * in the dictionary's register (*u*, `GLOSSARY.md`: *aanbieder*, *mailbox*,
 * *mail*, no form of the retired word for a move). And the seven added that
 * day with the menu's page and the scan that goes on by itself, in both
 * languages (the owner: *"sentences ok"*): the five `whoWrites.overview.*`,
 * `whoWrites.stopped.held` and `.interrupted`. A sentence added after this is
 * a draft again until the owner has read it.
 *
 * DRAFTS SINCE THE OWNER'S FIRST READING ON THE OTA STACK (2026-12-26),
 * waiting for the owner: `whoWrites.address.notConfirmed`, which replaces a
 * sentence that told a mailbox leaving its provider that its address stays;
 * `whoWrites.scan.termOver`, which is the doors' own refusal (`termOver`),
 * said before anything is pressed; `whoWrites.entry.when`, which says when a
 * list can be made (the owner: *"That should be made more clear"*); and the
 * state beside a mailbox whose 90 days are over, `whoWrites.overview.termOver`.
 *
 * A LIST MADE FROM AN ACCOUNT (0188 §12), drafts that wait for the owner: the
 * link on the Accounts page (`whoWrites.account.entry`), the sentence that
 * says when where accounts are offered (`whoWrites.entry.when.accounts`), and
 * what an account's list says of a new address (`whoWrites.address.notConfirmed.account`:
 * there is no page with Addresses for a mailbox in no migration), and
 * the three of an account's yes. Those three are a notice of their own
 * (`CORRESPONDENT_ACCOUNT_NOTICE`): `whoWrites.yes.yours`, which is where the
 * member says the mailbox is theirs, `whoWrites.yes.howLong.account` and
 * `whoWrites.yes.button.account`, with the five lines of a migration's yes
 * between them. A change of what they say is a new value of that notice.
 *
 * The page never says *plan*: that word is the billing pages' (D11).
 */

export const en = {
  // The page's name: the entry on a person's page and on Finish, and the heading.
  'whoWrites.name': 'Subscriptions/services',
  'whoWrites.heading': 'Who still writes to {address}?',
  'whoWrites.entry.text': 'See who still writes to your old address, and stop it or give them your new one.',
  // When: from the moment a mailbox is in a migration, before or while its mail is copied, and
  // afterwards too. Nothing is kept for it while a migration runs: the old mailbox is read
  // once more, so it must still be there to read.
  'whoWrites.entry.when':
    'You can do this as soon as a mailbox is in a migration here: before or while its mail is copied, and afterwards too, up to 90 days after its mail migration has finished. The old mailbox must still be there to read.',
  // Where the server also offers accounts that are in no migration yet (0188 §12).
  'whoWrites.entry.when.accounts':
    'You can do this as soon as a mailbox is added under Accounts, before it is in any migration, and afterwards too, up to 90 days after its mail migration has finished. The old mailbox must still be there to read.',
  // The link on an account's row of the Accounts page.
  'whoWrites.account.entry': 'Who still writes to this mailbox?',
  'whoWrites.loadFailed': 'The list could not be read.',

  // The menu's page: each mailbox a list can be made for (0188 §6.5).
  'whoWrites.overview.off': 'This list is not turned on here.',
  'whoWrites.overview.none': 'There is no mailbox of yours here whose mail Ownpace copies.',
  // What the server says of a mailbox is whether a yes was given, so that is what is said: a
  // yes is not yet a list (a reading may not have started, or not have finished).
  'whoWrites.overview.yes': 'You said yes',
  'whoWrites.overview.noYes': 'No list yet',
  // Why no reading of a mailbox can start now, beside it.
  'whoWrites.overview.termOver': 'Finished more than 90 days ago',
  'whoWrites.overview.all': 'All your mailboxes',

  // The yes, with its notice (0188 §6.1). Nothing is read before it.
  'whoWrites.yes.read':
    'To make this list, Ownpace reads {address} once more: who sent each message, when, and its unsubscribe lines. Not the subject, and not the message itself.',
  'whoWrites.yes.kept':
    'It keeps one line per sender: newsletters, shops, services and accounts. Not people who simply wrote to you.',
  'whoWrites.yes.sees': 'Only you see the list.',
  // Nobody signs in on the appliance (0188 §7).
  'whoWrites.yes.sees.appliance': 'Whoever can open the pages of this appliance sees the list.',
  'whoWrites.yes.delete': 'You can delete the list at any time. That also takes back this yes.',
  'whoWrites.yes.sends': 'Ownpace sends nothing. You unsubscribe or change your address yourself; the list shows how.',
  'whoWrites.yes.howLong':
    "The list is deleted at the latest 90 days after this mailbox's mail migration has finished.",
  'whoWrites.yes.button': 'Yes, make the list',
  // An account's yes (0188 §12). An account is with no person, so the yes says whose mailbox
  // it is, first; and its list is kept from the yes, since it has no migration to count from.
  'whoWrites.yes.yours': 'Say yes only for your own mailbox. With your yes you say that {address} is yours.',
  'whoWrites.yes.howLong.account':
    'The list is deleted at the latest 90 days after your yes. If this mailbox is in a migration by then, at the latest 90 days after its mail migration has finished.',
  'whoWrites.yes.button.account': 'Yes, this is my mailbox: make the list',
  'whoWrites.yes.notNow': 'Not now',
  'whoWrites.yes.failed': 'Not saved:',

  // Which of the two it is (0188 §1.2). Without a confirmed new address the page says that
  // none is confirmed, never that the address stays: that is not known from a row's absence.
  'whoWrites.address.changes': 'Your address changes to {new}: tell each sender, or stop it.',
  'whoWrites.address.notConfirmed':
    'No new address is confirmed for this mailbox, so the list shows only how to stop a sender. Does your address change? Confirm the new address first, under Addresses on your own page. The list then also shows how to give it to each sender.',
  // An account in no migration has no page of a person's with Addresses on it: a new address
  // is confirmed in a migration, and the list moves into it (0188 §12.2).
  'whoWrites.address.notConfirmed.account':
    'This mailbox is in no migration yet, so no new address is known for it and the list shows only how to stop a sender. Once the mailbox is in a migration and its new address is confirmed there, the list goes along and also shows how to give it to each sender.',

  // How far the reading came.
  // The doors' own refusal once a list's 90 days are over (`termOver`), said before anything is pressed.
  'whoWrites.scan.termOver':
    "This mailbox's mail migration finished more than 90 days ago, so a list can no longer be made for it.",
  'whoWrites.scan.never': 'Nothing has been read yet.',
  'whoWrites.scan.queued': 'Waiting to start…',
  'whoWrites.scan.reading': 'Reading: {read} of {total} folders, {messages} messages so far.',
  'whoWrites.scan.readingNoTotal': 'Reading…',
  'whoWrites.scan.finished': 'Read on {day}: {messages} messages since {from}.',
  'whoWrites.scan.stopped': 'Stopped at {read} of {total} folders:',
  'whoWrites.scan.start': 'Start reading',
  'whoWrites.scan.goOn': 'Go on',
  'whoWrites.scan.again': 'Look again',
  'whoWrites.scan.refused': 'Not started:',
  // Why a reading stopped: the server's category, in the page's words.
  'whoWrites.stopped.time': 'it took longer than one reading may. Nothing is lost: go on where it stopped.',
  'whoWrites.stopped.source_refused': 'your old provider refused. Try again later.',
  'whoWrites.stopped.access_ended': 'Ownpace no longer has access to this mailbox.',
  'whoWrites.stopped.source_cannot': 'this kind of mailbox cannot be read this way.',
  'whoWrites.stopped.switched_off': 'the list was turned off here.',
  // Seen only where the next part could not be put back by itself.
  'whoWrites.stopped.held': 'Ownpace is paused at the moment. Go on later.',
  'whoWrites.stopped.interrupted': 'the reading was interrupted. Nothing is lost: go on where it stopped.',
  'whoWrites.stopped.failed': 'something went wrong. Try again later.',
  'whoWrites.empty':
    'Nothing found: no newsletter, shop, service or account wrote to this mailbox in the last 12 months.',

  // The three groups, and a row.
  'whoWrites.group.list': 'Newsletters and marketing',
  'whoWrites.group.automated': 'Accounts and services',
  'whoWrites.group.unsure': 'Not sure',
  'whoWrites.row.last': 'last on {day}',
  'whoWrites.row.count.one': '1 message',
  'whoWrites.row.count.many': '{count} messages',
  'whoWrites.often.daily': 'about daily',
  'whoWrites.often.weekly': 'about weekly',
  'whoWrites.often.monthly': 'about monthly',
  'whoWrites.often.less': 'less than monthly',
  'whoWrites.mark.stopped': 'Stopped',
  'whoWrites.mark.moved': 'New address given',
  'whoWrites.mark.kept': 'Kept as it is',
  'whoWrites.row.open': 'What can I do?',
  'whoWrites.row.openFor': 'What can I do about {name}?',
  'whoWrites.row.close': 'Close',

  // One sender, opened (0188 §6.3). Nothing is sent.
  'whoWrites.sender.reading': 'Reading their last mail again…',
  'whoWrites.sender.failed': 'Not read:',
  'whoWrites.sender.nothingSent': 'Ownpace sends nothing. You do this yourself:',
  'whoWrites.way.link': 'Open their unsubscribe page at {host}',
  'whoWrites.way.mail': 'Write to {address} from your own mail program',
  'whoWrites.way.providerPage': 'Open the subscriptions page of {provider}',
  'whoWrites.way.inMail':
    'Or open their mail of {day} in your old mailbox: a mail like this has its own link at the bottom.',
  'whoWrites.way.none': 'Their mail offers no unsubscribe link that Ownpace can read.',
  'whoWrites.way.keep':
    'Want to keep this? First give them your new address, {new}, at their site or by answering them. When their mail arrives at the new address, stop the old one.',
  'whoWrites.withheld.not_confirmed':
    'No link is shown: your old provider did not confirm that this mail really came from {domain}. Do not use a link in such a mail; go to their site yourself.',
  'whoWrites.withheld.message_gone':
    'Their last mail is no longer where it was, so its links cannot be read. Open a newer mail of theirs: it has its own link at the bottom.',
  'whoWrites.do.label': 'What did you do?',
  'whoWrites.do.stopped': 'I stopped this',
  'whoWrites.do.moved': 'I gave them my new address',
  'whoWrites.do.kept': 'I keep this as it is',
  'whoWrites.do.cleared': 'Clear my mark',
  'whoWrites.do.failed': 'Not saved:',

  // Deleting the list takes the yes back.
  'whoWrites.delete': 'Delete this list',
  'whoWrites.delete.confirm': 'Delete the list and take back your yes?',
  'whoWrites.delete.yes': 'Yes, delete',
  'whoWrites.delete.no': 'No, keep it',
  'whoWrites.delete.failed': 'Not deleted:',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'whoWrites.name': 'Abonnementen/diensten',
  'whoWrites.heading': 'Wie schrijft er nog naar {address}?',
  'whoWrites.entry.text': 'Bekijk wie er nog naar uw oude adres schrijft, en stop het of geef uw nieuwe adres door.',
  'whoWrites.entry.when':
    'Dat kan zodra een mailbox hier in een migratie staat: voordat of terwijl de mail wordt gekopieerd, en ook daarna nog, tot 90 dagen nadat de mailmigratie van die mailbox is afgerond. De oude mailbox moet dan nog wel te lezen zijn.',
  'whoWrites.entry.when.accounts':
    'Dat kan zodra een mailbox bij Accounts is toegevoegd, ook voordat die in een migratie staat, en ook daarna nog, tot 90 dagen nadat de mailmigratie van die mailbox is afgerond. De oude mailbox moet dan nog wel te lezen zijn.',
  'whoWrites.account.entry': 'Wie schrijft er nog naar deze mailbox?',
  'whoWrites.loadFailed': 'De lijst kon niet worden gelezen.',

  'whoWrites.overview.off': 'Deze lijst staat hier niet aan.',
  'whoWrites.overview.none': 'Er is hier geen mailbox van u waarvan Ownpace de mail migreert.',
  'whoWrites.overview.yes': 'U zei ja',
  'whoWrites.overview.noYes': 'Nog geen lijst',
  'whoWrites.overview.termOver': 'Meer dan 90 dagen geleden afgerond',
  'whoWrites.overview.all': 'Al uw mailboxen',

  'whoWrites.yes.read':
    'Om deze lijst te maken leest Ownpace {address} nog een keer: wie elk bericht stuurde, wanneer, en de afmeldregels. Niet het onderwerp, en niet het bericht zelf.',
  'whoWrites.yes.kept':
    'Het bewaart één regel per afzender: nieuwsbrieven, winkels, diensten en accounts. Geen mensen die u gewoon schreven.',
  'whoWrites.yes.sees': 'Alleen u ziet de lijst.',
  'whoWrites.yes.sees.appliance': 'Wie de pagina’s van deze appliance kan openen, ziet de lijst.',
  'whoWrites.yes.delete': 'U kunt de lijst altijd verwijderen. Daarmee trekt u ook dit ja in.',
  'whoWrites.yes.sends': 'Ownpace verstuurt niets. Afmelden of uw adres wijzigen doet u zelf; de lijst laat zien hoe.',
  'whoWrites.yes.howLong':
    'De lijst wordt uiterlijk 90 dagen na het afronden van de mailmigratie van deze mailbox verwijderd.',
  'whoWrites.yes.button': 'Ja, maak de lijst',
  'whoWrites.yes.yours': 'Zeg alleen ja voor uw eigen mailbox. Met uw ja zegt u dat {address} van u is.',
  'whoWrites.yes.howLong.account':
    'De lijst wordt uiterlijk 90 dagen na uw ja verwijderd. Staat deze mailbox dan in een migratie, dan uiterlijk 90 dagen na het afronden van de mailmigratie.',
  'whoWrites.yes.button.account': 'Ja, dit is mijn mailbox: maak de lijst',
  'whoWrites.yes.notNow': 'Nu niet',
  'whoWrites.yes.failed': 'Niet opgeslagen:',

  'whoWrites.address.changes': 'Uw adres wordt {new}: geef het door aan elke afzender, of stop de mail.',
  'whoWrites.address.notConfirmed':
    'Voor deze mailbox is geen nieuw adres bevestigd. De lijst laat daarom alleen zien hoe u een afzender stopt. Verandert uw adres? Bevestig dan eerst het nieuwe adres, onder Adressen op uw eigen pagina. Daarna laat de lijst ook zien hoe u het aan elke afzender doorgeeft.',
  'whoWrites.address.notConfirmed.account':
    'Deze mailbox staat nog in geen migratie. Er is daarom geen nieuw adres bekend, en de lijst laat alleen zien hoe u een afzender stopt. Staat de mailbox later in een migratie en is daar het nieuwe adres bevestigd, dan gaat de lijst mee en laat die ook zien hoe u het aan elke afzender doorgeeft.',

  'whoWrites.scan.termOver':
    'De mailmigratie van deze mailbox is meer dan 90 dagen geleden afgerond. Daarom kan er geen lijst meer voor worden gemaakt.',
  'whoWrites.scan.never': 'Er is nog niets gelezen.',
  'whoWrites.scan.queued': 'Wacht op de start…',
  'whoWrites.scan.reading': 'Bezig met lezen: {read} van {total} mappen, tot nu toe {messages} berichten.',
  'whoWrites.scan.readingNoTotal': 'Bezig met lezen…',
  'whoWrites.scan.finished': 'Gelezen op {day}: {messages} berichten sinds {from}.',
  'whoWrites.scan.stopped': 'Gestopt bij {read} van {total} mappen:',
  'whoWrites.scan.start': 'Begin met lezen',
  'whoWrites.scan.goOn': 'Ga verder',
  'whoWrites.scan.again': 'Kijk opnieuw',
  'whoWrites.scan.refused': 'Niet gestart:',
  'whoWrites.stopped.time': 'het duurde langer dan één keer lezen mag. Er is niets verloren: ga verder waar het stopte.',
  'whoWrites.stopped.source_refused': 'uw oude aanbieder weigerde. Probeer het later opnieuw.',
  'whoWrites.stopped.access_ended': 'Ownpace heeft geen toegang meer tot deze mailbox.',
  'whoWrites.stopped.source_cannot': 'dit soort mailbox kan niet op deze manier worden gelezen.',
  'whoWrites.stopped.switched_off': 'de lijst is hier uitgezet.',
  'whoWrites.stopped.held': 'Ownpace is op dit moment gepauzeerd. Ga later verder.',
  'whoWrites.stopped.interrupted': 'het lezen werd onderbroken. Er is niets verloren: ga verder waar het stopte.',
  'whoWrites.stopped.failed': 'er ging iets mis. Probeer het later opnieuw.',
  'whoWrites.empty':
    'Niets gevonden: geen nieuwsbrief, winkel, dienst of account schreef de afgelopen 12 maanden naar deze mailbox.',

  'whoWrites.group.list': 'Nieuwsbrieven en marketing',
  'whoWrites.group.automated': 'Accounts en diensten',
  'whoWrites.group.unsure': 'Niet zeker',
  'whoWrites.row.last': 'laatst op {day}',
  'whoWrites.row.count.one': '1 bericht',
  'whoWrites.row.count.many': '{count} berichten',
  'whoWrites.often.daily': 'ongeveer dagelijks',
  'whoWrites.often.weekly': 'ongeveer wekelijks',
  'whoWrites.often.monthly': 'ongeveer maandelijks',
  'whoWrites.often.less': 'minder dan maandelijks',
  'whoWrites.mark.stopped': 'Gestopt',
  'whoWrites.mark.moved': 'Nieuw adres doorgegeven',
  'whoWrites.mark.kept': 'Blijft zoals het is',
  'whoWrites.row.open': 'Wat kan ik doen?',
  'whoWrites.row.openFor': 'Wat kan ik doen met {name}?',
  'whoWrites.row.close': 'Sluiten',

  'whoWrites.sender.reading': 'Hun laatste mail wordt opnieuw gelezen…',
  'whoWrites.sender.failed': 'Niet gelezen:',
  'whoWrites.sender.nothingSent': 'Ownpace verstuurt niets. Dit doet u zelf:',
  'whoWrites.way.link': 'Open hun afmeldpagina op {host}',
  'whoWrites.way.mail': 'Schrijf naar {address} vanuit uw eigen mailprogramma',
  'whoWrites.way.providerPage': 'Open de abonnementenpagina van {provider}',
  'whoWrites.way.inMail':
    'Of open hun mail van {day} in uw oude mailbox: zo’n mail heeft onderaan een eigen link.',
  'whoWrites.way.none': 'Hun mail biedt geen afmeldlink die Ownpace kan lezen.',
  'whoWrites.way.keep':
    'Wilt u dit houden? Geef hun dan eerst uw nieuwe adres, {new}, op hun site of door hen te antwoorden. Komt hun mail op het nieuwe adres aan, stop dan de oude.',
  'whoWrites.withheld.not_confirmed':
    'Er wordt geen link getoond: uw oude aanbieder heeft niet bevestigd dat deze mail echt van {domain} kwam. Gebruik geen link uit zo’n mail; ga zelf naar hun site.',
  'whoWrites.withheld.message_gone':
    'Hun laatste mail staat niet meer waar hij stond, dus de links zijn niet te lezen. Open een nieuwere mail van hen: die heeft onderaan een eigen link.',
  'whoWrites.do.label': 'Wat hebt u gedaan?',
  'whoWrites.do.stopped': 'Ik heb dit gestopt',
  'whoWrites.do.moved': 'Ik heb mijn nieuwe adres doorgegeven',
  'whoWrites.do.kept': 'Ik laat dit zoals het is',
  'whoWrites.do.cleared': 'Wis mijn markering',
  'whoWrites.do.failed': 'Niet opgeslagen:',

  'whoWrites.delete': 'Verwijder deze lijst',
  'whoWrites.delete.confirm': 'De lijst verwijderen en uw ja intrekken?',
  'whoWrites.delete.yes': 'Ja, verwijder',
  'whoWrites.delete.no': 'Nee, bewaar de lijst',
  'whoWrites.delete.failed': 'Niet verwijderd:',
};
