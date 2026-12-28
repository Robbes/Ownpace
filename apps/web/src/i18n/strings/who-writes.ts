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
 * THE YES IS A NOTICE (0188 §5, §6.1). The lines under `whoWrites.yes.*`
 * are what a person says yes to, and the server records which notice that
 * was (`CORRESPONDENT_NOTICE`; for an account's list
 * `CORRESPONDENT_ACCOUNT_NOTICE`). A change of what they say is a new value
 * of that notice, and `a-yes-given-to-other-words.unit.test.ts` holds the
 * words to the value: it fails on words that changed under the same one.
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
 * DRAFTS OF THE REVIEW OF 2026-12-26, waiting for the owner (the owner, on
 * using the list: *"revisit the explaining texts: can the be more to the
 * point?"*). Each says what the sentence it replaces said, in fewer words:
 *
 *  - THE YES, as five labelled lines in the order of the privacy policy's
 *    §4.7 (what is read, what is kept, who sees it, what is sent, how long),
 *    where it was six sentences in a list, and the lead to that policy
 *    beside the yes (`whoWrites.yes.policy`). An account's yes keeps its
 *    first line, where the member says the mailbox is theirs
 *    (`whoWrites.yes.yours`), and has a term of its own
 *    (`whoWrites.yes.howLong.account`). New words, so new values of both
 *    notices.
 *  - WHEN A LIST CAN BE MADE (`whoWrites.entry.when`, `.when.accounts`; the
 *    owner: *"That should be made more clear"*).
 *  - WHAT A LIST SAYS WHERE NO NEW ADDRESS IS CONFIRMED
 *    (`whoWrites.address.notConfirmed`, `.notConfirmed.account`): never that
 *    the address stays, which a row's absence does not say.
 *  - NEW WITH THE LIST'S NEW SHAPE: how many senders are settled
 *    (`whoWrites.progress`, the Sharing checklist's word), the one line that
 *    says what opening a sender is for (`whoWrites.list.how`), and the way
 *    back from an account's list (`whoWrites.back`).
 *
 * STILL DRAFTS FROM EARLIER THAT DAY, waiting for the owner:
 * `whoWrites.scan.termOver`, which is the doors' own refusal (`termOver`),
 * said before anything is pressed; the state beside a mailbox whose 90 days
 * are over, `whoWrites.overview.termOver`; the link on the Accounts page
 * (`whoWrites.account.entry`); and the two an account's yes has of its own
 * (`whoWrites.yes.yours`, `whoWrites.yes.button.account`).
 *
 * The page never says *plan*: that word is the billing pages' (D11).
 */

export const en = {
  // The page's name: the entry on a person's page and on Finish, and the heading.
  'whoWrites.name': 'Subscriptions/services',
  'whoWrites.heading': 'Who still writes to {address}?',
  // The way back from an account's list to the menu's page: no migration's bar stands above it.
  'whoWrites.back': '← Subscriptions/services',
  'whoWrites.entry.text': 'See who still writes to your old address, and stop it or give them your new one.',
  // When: from the moment a mailbox is in a migration, also before its mail is copied, and
  // afterwards too. Nothing is kept for it while a migration runs: the old mailbox is read
  // for it after the yes, so it must still be there to read.
  'whoWrites.entry.when':
    'You can do this as soon as a mailbox is in a migration, also before its mail is copied, and until 90 days after its mail migration has finished. The old mailbox must still be there to read.',
  // Where the server also offers accounts that are in no migration yet (0188 §12).
  'whoWrites.entry.when.accounts':
    'You can do this as soon as a mailbox is added under Accounts, also before it is in a migration, and until 90 days after its mail migration has finished. The old mailbox must still be there to read.',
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

  // The yes, with its notice (0188 §6.1). Nothing is read before it. Five lines, each a label
  // and what it says, in the order of the privacy policy's §4.7: a label and its line are read
  // as one sentence, so a line begins in lower case.
  'whoWrites.yes.read.label': 'What Ownpace reads:',
  'whoWrites.yes.read':
    'who sent each message in {address}, when, and how to unsubscribe. Not the subject, and not the message itself.',
  'whoWrites.yes.kept.label': 'What it keeps:',
  'whoWrites.yes.kept':
    'one line per sender (newsletters, shops, services and accounts). Not people who simply wrote to you.',
  'whoWrites.yes.sees.label': 'Who sees the list:',
  'whoWrites.yes.sees': 'only you.',
  // Nobody signs in on the appliance (0188 §7).
  'whoWrites.yes.sees.appliance': 'whoever can open the pages of this appliance.',
  'whoWrites.yes.sends.label': 'What it sends:',
  'whoWrites.yes.sends': 'nothing. You unsubscribe or change your address yourself; the list shows how.',
  // Deleting the list takes the yes back, and the list has a last day: one line, as the policy says it.
  'whoWrites.yes.howLong.label': 'How long:',
  'whoWrites.yes.howLong':
    "until you delete the list, which also takes back this yes; at the latest 90 days after this mailbox's mail migration has finished.",
  // Before the link to the privacy policy, on managed, for a migration's list (its §4.7).
  'whoWrites.yes.policy': 'The full text:',
  'whoWrites.yes.button': 'Yes, make the list',
  // An account's yes (0188 §12). An account is with no person, so the yes says whose mailbox
  // it is, first; and its list is kept from the yes, since it has no migration to count from.
  'whoWrites.yes.yours': 'Say yes only for your own mailbox. With your yes you say that {address} is yours.',
  'whoWrites.yes.howLong.account':
    'until you delete the list, which also takes back this yes; at the latest 90 days after your yes. If this mailbox is in a migration by then, at the latest 90 days after its mail migration has finished.',
  'whoWrites.yes.button.account': 'Yes, this is my mailbox: make the list',
  'whoWrites.yes.notNow': 'Not now',
  'whoWrites.yes.failed': 'Not saved:',

  // Which of the two it is (0188 §1.2). Without a confirmed new address the page says that
  // none is confirmed, never that the address stays: that is not known from a row's absence.
  'whoWrites.address.changes': 'Your address changes to {new}: tell each sender, or stop it.',
  'whoWrites.address.notConfirmed':
    'No new address is confirmed for this mailbox, so the list shows only how to stop a sender. Does your address change? Confirm the new one under Addresses on your own page.',
  // An account in no migration has no page of a person's with Addresses on it: a new address
  // is confirmed in a migration, and the list moves into it (0188 §12.2).
  'whoWrites.address.notConfirmed.account':
    'This mailbox is in no migration yet, so the list shows only how to stop a sender. The list goes along into its migration; once a new address is confirmed there, it also shows how to give that to each sender.',
  // How many senders have a mark, of all on the list: the Sharing checklist's word for it.
  'whoWrites.progress': '{done} / {total} settled',
  // Above the senders, once: what opening one is for.
  'whoWrites.list.how': 'Open a sender to see what you can do, and to mark what you did.',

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
  'whoWrites.back': '← Abonnementen/diensten',
  'whoWrites.entry.text': 'Bekijk wie er nog naar uw oude adres schrijft, en stop het of geef uw nieuwe adres door.',
  'whoWrites.entry.when':
    'Dat kan zodra een mailbox in een migratie staat, ook voordat de mail is gekopieerd, en tot 90 dagen nadat de mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn.',
  'whoWrites.entry.when.accounts':
    'Dat kan zodra een mailbox bij Accounts is toegevoegd, ook voordat die in een migratie staat, en tot 90 dagen nadat de mailmigratie is afgerond. De oude mailbox moet dan nog te lezen zijn.',
  'whoWrites.account.entry': 'Wie schrijft er nog naar deze mailbox?',
  'whoWrites.loadFailed': 'De lijst kon niet worden gelezen.',

  'whoWrites.overview.off': 'Deze lijst staat hier niet aan.',
  'whoWrites.overview.none': 'Er is hier geen mailbox van u waarvan Ownpace de mail kopieert.',
  'whoWrites.overview.yes': 'U zei ja',
  'whoWrites.overview.noYes': 'Nog geen lijst',
  'whoWrites.overview.termOver': 'Meer dan 90 dagen geleden afgerond',
  'whoWrites.overview.all': 'Al uw mailboxen',

  'whoWrites.yes.read.label': 'Wat Ownpace leest:',
  'whoWrites.yes.read':
    'wie elk bericht in {address} stuurde, wanneer, en hoe u zich afmeldt. Niet het onderwerp, en niet het bericht zelf.',
  'whoWrites.yes.kept.label': 'Wat het bewaart:',
  'whoWrites.yes.kept':
    'één regel per afzender (nieuwsbrieven, winkels, diensten en accounts). Geen mensen die u gewoon schreven.',
  'whoWrites.yes.sees.label': 'Wie de lijst ziet:',
  'whoWrites.yes.sees': 'alleen u.',
  'whoWrites.yes.sees.appliance': 'wie de pagina’s van deze appliance kan openen.',
  'whoWrites.yes.sends.label': 'Wat het verstuurt:',
  'whoWrites.yes.sends': 'niets. Afmelden of uw adres wijzigen doet u zelf; de lijst laat zien hoe.',
  'whoWrites.yes.howLong.label': 'Hoe lang:',
  'whoWrites.yes.howLong':
    'tot u de lijst verwijdert, waarmee u ook dit ja intrekt; uiterlijk 90 dagen nadat de mailmigratie van deze mailbox is afgerond.',
  'whoWrites.yes.policy': 'De volledige tekst:',
  'whoWrites.yes.button': 'Ja, maak de lijst',
  'whoWrites.yes.yours': 'Zeg alleen ja voor uw eigen mailbox. Met uw ja zegt u dat {address} van u is.',
  'whoWrites.yes.howLong.account':
    'tot u de lijst verwijdert, waarmee u ook dit ja intrekt; uiterlijk 90 dagen na uw ja. Staat deze mailbox dan in een migratie, dan uiterlijk 90 dagen nadat de mailmigratie is afgerond.',
  'whoWrites.yes.button.account': 'Ja, dit is mijn mailbox: maak de lijst',
  'whoWrites.yes.notNow': 'Nu niet',
  'whoWrites.yes.failed': 'Niet opgeslagen:',

  'whoWrites.address.changes': 'Uw adres wordt {new}: geef het door aan elke afzender, of stop de mail.',
  'whoWrites.address.notConfirmed':
    'Voor deze mailbox is geen nieuw adres bevestigd, dus de lijst laat alleen zien hoe u een afzender stopt. Verandert uw adres? Bevestig het nieuwe adres dan onder Adressen op uw eigen pagina.',
  'whoWrites.address.notConfirmed.account':
    'Deze mailbox staat nog in geen migratie, dus de lijst laat alleen zien hoe u een afzender stopt. De lijst gaat mee naar de migratie; is daar een nieuw adres bevestigd, dan laat de lijst ook zien hoe u dat aan elke afzender doorgeeft.',
  'whoWrites.progress': '{done} / {total} afgewerkt',
  'whoWrites.list.how': 'Open een afzender om te zien wat u kunt doen, en om aan te geven wat u hebt gedaan.',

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

  'whoWrites.sender.reading': 'De laatste mail van deze afzender wordt opnieuw gelezen…',
  'whoWrites.sender.failed': 'Niet gelezen:',
  'whoWrites.sender.nothingSent': 'Ownpace verstuurt niets. Dit doet u zelf:',
  'whoWrites.way.link': 'Open de afmeldpagina op {host}',
  'whoWrites.way.mail': 'Schrijf naar {address} vanuit uw eigen mailprogramma',
  'whoWrites.way.providerPage': 'Open de abonnementenpagina van {provider}',
  'whoWrites.way.inMail':
    'Of open de mail van {day} in uw oude mailbox: zo’n mail heeft onderaan een eigen link.',
  'whoWrites.way.none': 'Deze mail biedt geen afmeldlink die Ownpace kan lezen.',
  'whoWrites.way.keep':
    'Wilt u dit houden? Geef de afzender dan eerst uw nieuwe adres, {new}, op de site of in een antwoord. Komt de mail op het nieuwe adres aan, stop dan de oude.',
  'whoWrites.withheld.not_confirmed':
    'Er wordt geen link getoond: uw oude aanbieder heeft niet bevestigd dat deze mail echt van {domain} kwam. Gebruik geen link uit zo’n mail; ga zelf naar de site van de afzender.',
  'whoWrites.withheld.message_gone':
    'De laatste mail van deze afzender staat niet meer waar hij stond, dus de links zijn niet te lezen. Open een nieuwere mail van deze afzender: die heeft onderaan een eigen link.',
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
