// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Finishing a migration.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'finish.title': 'Finish a migration',
  'finish.intro': 'Finishing stops the migration and the reporting; work the steps in order.',
  'finish.unknown.pre': 'No migration with id',
  'finish.unknown.post':
    'answered. Check the address; this is not a migration, nothing to finish.',
  'finish.readError.one': 'Could not read the migration.',
  'finish.readError.many': 'Could not read the migrations.',
  // *Paused* is a draft's word too. A draft's line is `neverStarted`; this one
  // is for a migration paused half way (2026-12-23), and names the button its
  // own page has (`mappings.action.reviewAndStart`).
  'finish.note.paused':
    'Paused, so nothing is copied now. Choose Review and start on its page to go on, and finish it here after that.',
  'finish.note.neverStarted':
    'Never started, so there is nothing to finish. Remove the migration to retire it.',
  'finish.note.active':
    'Syncing on a schedule. Items still arriving on the old system are being migrated across.',
  'finish.note.cutover': 'In cutover. If it was running, it migrates until the grace period ends.',
  'finish.note.done':
    'Finished. This migration no longer syncs and nothing is being reported for it.',
  'finish.note.continuous':
    'Continuous. It keeps syncing after cutover. Ending each data type stops it; copies already made stay.',
  // Each step's state in words, beside its icon (0145 T2's words), so a
  // screen reader hears what the tick, the triangle and the circle show.
  'finish.state.done': 'done',
  'finish.state.attention': 'needs attention',
  'finish.state.notYet': 'not yet',
  'finish.step1.title': 'Check the copy is complete',
  'finish.step1.pre': 'Compare the two systems and sample the contents.',
  'finish.step1.link': 'Run the check',
  'finish.step1.post': '. Reads the whole destination, so on a large account it takes minutes.',
  'finish.step2.title': 'Decide what is waiting on you',
  'finish.step1.passed': 'The check passed.',
  'finish.step1.failed': 'The check did not pass.',
  'finish.step1.notPassed': "The check's result is not enough to finish yet:",
  'finish.step1.noRun': 'No check has run yet.',
  'finish.step1.running': 'A check is running now.',
  'finish.step1.readFailed': 'Could not read the check status:',
  'finish.step2.readFailed': 'Could not read one of these lists:',
  'finish.step2.notSameAsClear': '— not the same as clear.',
  'finish.step3.failedFramed':
    'The request failed; a pass may still be running, so check step 2 again shortly.',
  'finish.aftermath.title': 'What remains available',
  'finish.aftermath.verify': 'Verification report',
  'finish.aftermath.runs': 'Run history (on the migration page)',
  'finish.step2.reading': 'Reading…',
  'finish.step2.clear': 'Nothing is waiting on you.',
  'finish.step2.failures.one': 'could not be copied',
  'finish.step2.failures.many': 'could not be copied',
  'finish.step2.deletions': 'deleted on the old system',
  'finish.step2.moves': 'moved',
  // What really holds up finishing: the ending door refuses over open
  // failures only, so each sentence is said only where it applies.
  'finish.step2.blocks': 'Items that could not be copied hold up finishing: decide about each one first.',
  'finish.step2.doNotBlock':
    'Deletions and moves do not hold up finishing: their copies on the new system stay as they are.',
  'finish.step3.title': 'Run one final pass',
  'finish.step3.body': 'So the new system reflects the old one as of right now.',
  'finish.step3.run': 'Run a pass now',
  'finish.step3.runAgain': 'Run another',
  'finish.step3.finished': 'The pass has run and finished.',
  'finish.step3.queued':
    'The pass has been requested. It shows in the run history on the migration’s page; check step 2 again in a few minutes.',
  // A stopped data type is the one this step's promise leaves out (0125 T7):
  // nobody may finish believing its copies are current.
  'finish.step3.stopped.one': '{kind} is stopped and not in this pass: its one copy stays as it was.',
  'finish.step3.stopped.many': '{kind} is stopped and not in this pass: its {count} copies stay as they were.',
  'finish.step3.stopped.why':
    'It was switched off after copying. Its copies stay on the new system, but what changed on the old one since then has not reached them. If they must be current, switch it back on and let a pass run before you finish.',
  'finish.step3.stoppedByYou.why':
    'You stopped it. Its copies stay on the new system, but what changed on the old one since then has not reached them. If they must be current, resume it on the migration\'s page and let a pass run before you finish.',
  'finish.step3.stoppedUnread': 'Could not read whether a data type is stopped:',
  'finish.step4.title': 'Move delivery to the new system',
  // How delivery moves, for each kind of address (the owner, 2026-10-18): an
  // own domain's MX records, or forwarding from an address like @gmail.com,
  // which has no MX record of its own to change.
  'finish.step4.body':
    'Make new email arrive at the new system: with your own domain, change its mail settings (MX records) at your domain provider; with an address like @gmail.com, turn on forwarding to your new address. Then set up the mail app on your phone and computer for the new account.',
  // Split by the kind of address (workplan 0171 §7.3): MX only for a domain
  // the person controls, forwarding only for an address the provider keeps.
  // The body above stays for a migration whose address is not known.
  'finish.step4.body.own':
    'Make new email arrive at the new system: change your domain\'s mail settings (MX records) at your domain provider. Then set up the mail app on your phone and computer for the new account.',
  'finish.step4.body.kept':
    'Make new email arrive at the new system: turn on forwarding at the old provider to your new address. Then set up the mail app on your phone and computer for the new account.',
  'finish.step4.more': 'Changes can take up to a day to reach everyone. Check again before you tick.',
  // The addresses that receive mail (workplan 0171 §7.2, T10).
  'finish.aliases.title': 'Addresses that receive mail',
  'finish.aliases.hint': 'Make each one at the new provider before you move MX.',
  'finish.aliases.why':
    'Once MX points at the new provider, mail to an address that does not exist there bounces. Group and list addresses are not shown here; check those at the old provider.',
  'finish.aliases.made': 'Made at the new provider',
  'finish.aliases.notRead': 'Not read from {provider}; reconnect to list them.',
  'finish.aliases.apiOff': 'Not read from Google: the Gmail API is off for this service.',
  'finish.aliases.notReadable': 'This source does not list its addresses; check them at the old provider.',
  'finish.aliases.failed': 'Could not read the addresses:',
  'finish.aliases.none': 'No other addresses found on your domain.',
  'finish.aliases.reading': 'Reading the addresses…',
  // The MX check (workplan 0171 §7.3; the owner's D8 (a)): one line, and the tick stays.
  'finish.mx.check': 'Check MX now',
  'finish.mx.ok': 'MX for {domain} points at {destination}.',
  'finish.mx.other': 'MX for {domain} points at {hosts}; is that your new provider?',
  'finish.mx.old': 'MX for {domain} still points at {hosts}.',
  'finish.mx.disagree': 'DNS servers disagree yet; try again in a few minutes.',
  'finish.mx.none': 'No MX record found for {domain}.',
  'finish.mx.unreadable': 'The DNS servers could not be asked:',
  'finish.mx.paced': 'Checked a moment ago; try again in a few seconds.',
  'finish.mx.failed': 'The check did not go through:',
  // An address that cannot come along (workplan 0168 §2.1): guidance only,
  // because a migration sends nothing to anyone (ADR-0043).
  'finish.step4.autoreply':
    'With an address like @gmail.com, also turn on an automatic reply at the old provider that says your address has changed. A migration sends nothing to anyone, so you turn this on yourself, in the old provider\'s settings.',
  'finish.step4.warn.pre': 'If you finish before this is done',
  'finish.step4.warn.post':
    ', anything that arrives on the old system afterwards will not be migrated, and nothing will report it — Ownpace stopped watching.',
  'finish.step4.checkbox': 'Delivery now goes to the new system.',
  'finish.step5.title': 'End or keep copying each data type',
  'finish.step5.nothingChanges.pre': 'Nothing is added to or removed from either system.',
  'finish.step5.nothingChanges.post':
    ' What is on the new system stays exactly as it is — this only stops Ownpace watching the old one.',
  // Only the last 90 days (workplan 0170, D8): no switch-over before Copy
  // everything, which is chosen on the migration's page, or on the appliance
  // in its mapping file.
  'finish.recentOnly.title': 'Copy everything first',
  'finish.recentOnly.body':
    'This migration copies only the last 90 days. Switching over comes after Copy everything.',
  'finish.recentOnly.link': "Copy everything is on the migration's page.",
  // The same past its cutover, where each data type has no press either: kept
  // copying in the lane, or finished.
  'finish.recentOnly.lane':
    'This migration copies only the last 90 days. Ending it comes after Copy everything.',
  'finish.recentOnly.done':
    'This migration finished with only the last 90 days. To copy everything, start a new migration.',
  'finish.recentOnly.link.selfHost': 'How to copy everything on a self-hosted appliance',
  'finish.button.disabledTitle':
    'Confirm step 4 first — finishing before delivery has moved loses anything that arrives afterwards.',
  // Each data type ended or kept copying on its own (workplan 0128 T3, T5
  // slice 7b; the owner's D3 and D8). The phase is the data type's own, as
  // the ending door believes it.
  'finish.each.title': 'Each data type',
  'finish.ending.phase.active': 'Migrating; not cut over yet',
  'finish.ending.phase.cutover': 'In its cutover',
  'finish.ending.phase.done': 'Ended',
  'finish.ending.phase.continuous': 'Keeps migrating after its cutover',
  // {kindWord} is the data type lower-cased, as a word mid-sentence is
  // ('End email'); the Dutch starts with the data type and keeps {kind}.
  'finish.ending.end': 'End {kindWord}',
  // End's second press (2026-12-23). What it ends, that nothing takes it back,
  // and the one thing left: Keep migrating, by its button's own words.
  'finish.ending.end.ask':
    'After this, what is new or changed in your old account is no longer copied; what is copied stays. You cannot undo this. You can still choose Keep migrating {kindWord} later; then only new items come across.',
  'finish.ending.end.confirm': 'Yes, end {kindWord}',
  'finish.ending.keep': 'Keep migrating {kindWord}',
  'finish.ending.forceButton': 'End {kindWord} anyway, leaving them behind',
  'finish.ending.stopped':
    'You stopped {kind}. End it, or resume it on the migration\'s page to keep migrating it.',
  'finish.ending.failed': 'That did not go through:',
  // The grace period's end, when nobody chose (0128 D7, slice 7c).
  'finish.ending.graceEnded':
    'The grace period of {kind} ended on {date}, and nobody chose, so it no longer migrates. End it, or keep migrating.',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'finish.title': 'Rond een migratie af',
  'finish.intro':
    'Afronden stopt het migreren en het rapporteren; doorloop de stappen in volgorde.',
  'finish.unknown.pre': 'Geen migratie met id',
  'finish.unknown.post':
    'gaf antwoord. Controleer het adres; dit is geen migratie, er valt niets af te ronden.',
  'finish.readError.one': 'De migratie kon niet worden gelezen.',
  'finish.readError.many': 'De migraties konden niet worden gelezen.',
  'finish.note.paused':
    'Gepauzeerd: er wordt nu niets gemigreerd. Kies Controleer en start op de pagina van de migratie om door te gaan, en rond de migratie daarna hier af.',
  'finish.note.neverStarted':
    'Nooit gestart, dus niets af te ronden. Verwijder de migratie om op te ruimen.',
  'finish.note.active':
    'Synchroniseert volgens schema. Items die nog op het oude systeem binnenkomen, worden gemigreerd naar het nieuwe.',
  'finish.note.cutover':
    'In overstap. Liep de migratie, dan migreert die door tot de overgangsperiode afloopt.',
  'finish.note.done':
    'Afgerond. Deze migratie synchroniseert niet meer en er wordt niets meer over gerapporteerd.',
  'finish.note.continuous':
    'Doorlopend. Blijft migreren na de overstap. Elke beëindiging van een gegevenstype stopt dat; kopieën blijven staan.',
  'finish.state.done': 'klaar',
  'finish.state.attention': 'vraagt aandacht',
  'finish.state.notYet': 'nog niet',
  'finish.step1.title': 'Controleer of de kopie volledig is',
  'finish.step1.pre': 'Vergelijk de twee systemen en controleer steekproefsgewijs de inhoud.',
  'finish.step1.link': 'Voer de verificatie uit',
  'finish.step1.post':
    '. Leest de volledige bestemming; bij grote hoeveelheden duurt dit minuten.',
  'finish.step2.title': 'Beslis wat op u wacht',
  'finish.step1.passed': 'De verificatie is geslaagd.',
  'finish.step1.failed': 'De verificatie is niet geslaagd.',
  'finish.step1.notPassed': 'De uitkomst van de verificatie is nog niet genoeg om af te ronden:',
  'finish.step1.noRun': 'Er is nog geen verificatie uitgevoerd.',
  'finish.step1.running': 'Er loopt nu een verificatie.',
  'finish.step1.readFailed': 'De verificatiestatus kon niet worden gelezen:',
  'finish.step2.readFailed': 'Een van deze lijsten kon niet worden gelezen:',
  'finish.step2.notSameAsClear': '— niet hetzelfde als leeg.',
  'finish.step3.failedFramed':
    'Het verzoek is mislukt; mogelijk loopt er nog een migratieronde, controleer stap 2 straks opnieuw.',
  'finish.aftermath.title': 'Wat beschikbaar blijft',
  'finish.aftermath.verify': 'Verificatierapport',
  'finish.aftermath.runs': 'Uitvoeringsgeschiedenis (op de migratiepagina)',
  'finish.step2.reading': 'Lezen…',
  'finish.step2.clear': 'Er wacht niets op u.',
  'finish.step2.failures.one': 'kon niet worden gemigreerd',
  'finish.step2.failures.many': 'konden niet worden gemigreerd',
  'finish.step2.deletions': 'verwijderd op het oude systeem',
  'finish.step2.moves': 'verplaatst',
  'finish.step2.blocks':
    'Items die niet konden worden gemigreerd, houden het afronden tegen: beslis eerst over elk ervan.',
  'finish.step2.doNotBlock':
    'Verwijderingen en verplaatsingen houden het afronden niet tegen: hun kopieën op het nieuwe systeem blijven zoals ze zijn.',
  'finish.step3.title': 'Voer één laatste ronde uit',
  'finish.step3.body': 'Zodat het nieuwe systeem het oude weerspiegelt zoals het nu is.',
  'finish.step3.run': 'Voer nu een ronde uit',
  'finish.step3.runAgain': 'Voer er nog een uit',
  'finish.step3.finished': 'De ronde is uitgevoerd en voltooid.',
  'finish.step3.queued':
    'De ronde is aangevraagd. Hij verschijnt in de uitvoeringsgeschiedenis op de pagina van de migratie; kijk over een paar minuten opnieuw bij stap 2.',
  'finish.step3.stopped.one': '{kind} is gestopt, en is geen onderdeel van deze ronde: de ene kopie blijft zoals die was.',
  'finish.step3.stopped.many': '{kind} is gestopt en is geen onderdeel van deze ronde: de {count} kopieën blijven zoals ze waren.',
  'finish.step3.stopped.why':
    'Het is uitgeschakeld nadat er gemigreerd was. De gemigreerde bestanden blijven op het nieuwe systeem, maar wat sindsdien op het oude veranderde, is nog niet gemigreerd naar het nieuwe. Moeten ze actueel blijven, schakel dan de migratie weer in en laat een ronde lopen voordat u afrondt.',
  'finish.step3.stoppedByYou.why':
    'U hebt deze migratie gestopt. Wat al gemigreerd was blijft in het nieuwe systeem, maar wat sindsdien op het oude veranderde, is nog niet gemigreerd. Moeten ze actueel blijven, hervat dan de migratie en laat een ronde lopen voordat u afrondt.',
  'finish.step3.stoppedUnread': 'Kon niet lezen of een gegevenstype gestopt is:',
  'finish.step4.title': 'Zet de e-mailbezorging om naar het nieuwe systeem',
  'finish.step4.body':
    'Zorg dat nieuwe e-mail op het nieuwe systeem aankomt: hebt u een eigen domein, wijzig dan de mailinstellingen (MX-records) bij uw domeinaanbieder; hebt u een adres als @gmail.com, zet dan doorsturen aan naar uw nieuwe adres. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
  'finish.step4.body.own':
    'Zorg dat nieuwe e-mail op het nieuwe systeem aankomt: wijzig de mailinstellingen (MX-records) van uw domein bij uw domeinaanbieder. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
  'finish.step4.body.kept':
    'Zorg dat nieuwe e-mail op het nieuwe systeem aankomt: zet bij de oude aanbieder doorsturen aan naar uw nieuwe adres. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
  'finish.step4.more':
    'Een wijziging kan tot een dag duren voordat iedereen deze ziet. Controleer opnieuw voordat u aanvinkt.',
  'finish.aliases.title': 'Adressen die mail ontvangen',
  'finish.aliases.hint': 'Maak elk ervan aan bij de nieuwe aanbieder voordat u MX omzet.',
  'finish.aliases.why':
    'Zodra het MX-record naar de nieuwe aanbieder wijst, komt mail aan een (nog) niet bestaand adres terug (bounce). Adressen van groepen en lijsten staan hier niet; kijk die na bij de oude aanbieder.',
  'finish.aliases.made': 'Aangemaakt bij de nieuwe aanbieder',
  'finish.aliases.notRead': 'Niet gelezen bij {provider}; koppel opnieuw om ze te zien.',
  'finish.aliases.apiOff': 'Niet gelezen bij Google: de Gmail API staat uit voor deze dienst.',
  'finish.aliases.notReadable': 'Deze bron geeft haar adressen niet; kijk ze na bij de oude aanbieder.',
  'finish.aliases.failed': 'De adressen konden niet worden gelezen:',
  'finish.aliases.none': 'Geen andere adressen op uw domein gevonden.',
  'finish.aliases.reading': 'De adressen worden gelezen…',
  'finish.mx.check': 'Controleer MX nu',
  'finish.mx.ok': 'MX van {domain} wijst naar {destination}.',
  'finish.mx.other': 'MX van {domain} wijst naar {hosts}; is dat uw nieuwe aanbieder?',
  'finish.mx.old': 'MX van {domain} wijst nog naar {hosts}.',
  'finish.mx.disagree': 'DNS-servers zijn het nog niet eens; probeer het over een paar minuten.',
  'finish.mx.none': 'Geen MX-record gevonden voor {domain}.',
  'finish.mx.unreadable': 'De DNS-servers konden niet worden bereikt:',
  'finish.mx.paced': 'Net gecontroleerd; probeer het over een paar seconden opnieuw.',
  'finish.mx.failed': 'De controle is niet gelukt:',
  'finish.step4.autoreply':
    'Hebt u een adres als @gmail.com, zet dan bij de oude aanbieder ook een automatisch antwoord aan dat zegt dat uw adres is veranderd. Een migratie stuurt niemand iets, dus dit zet u zelf aan, in de instellingen van de oude aanbieder.',
  'finish.step4.warn.pre': 'Als u afrondt voordat dit is gedaan',
  'finish.step4.warn.post':
    ', stopt de migratie: wat daarna nog op het oude systeem binnenkomt, zet Ownpace niet meer over naar het nieuwe, en niets meldt het — Ownpace kijkt niet meer mee.',
  'finish.step4.checkbox': 'Nieuwe e-mail komt nu aan op het nieuwe systeem.',
  'finish.step5.title': 'Beëindig of blijf migreren per gegevenstype',
  'finish.step5.nothingChanges.pre':
    'Er wordt aan geen van beide systemen iets toegevoegd of verwijderd.',
  'finish.step5.nothingChanges.post':
    ' Wat op het nieuwe systeem staat, blijft precies zoals het is — dit stopt alleen het meekijken met het oude.',
  'finish.recentOnly.title': 'Eerst alles kopiëren',
  'finish.recentOnly.body':
    'Deze migratie kopieert alleen de afgelopen 90 dagen. Overstappen komt na Alles kopiëren.',
  'finish.recentOnly.link': 'Alles kopiëren staat op de pagina van de migratie.',
  'finish.recentOnly.lane':
    'Deze migratie kopieert alleen de afgelopen 90 dagen. Beëindigen komt na Alles kopiëren.',
  'finish.recentOnly.done':
    'Deze migratie is afgerond met alleen de afgelopen 90 dagen. Begin een nieuwe migratie om alles te kopiëren.',
  'finish.recentOnly.link.selfHost': 'Zo kopieert u alles op een zelf gehoste appliance',
  'finish.button.disabledTitle':
    'Bevestig eerst stap 4; wie afrondt voordat de bezorging is omgezet, verliest alles wat daarna nog op het oude systeem binnenkomt.',
  'finish.each.title': 'Per gegevenstype',
  'finish.ending.phase.active': 'Migreert; nog niet overgestapt',
  'finish.ending.phase.cutover': 'Bezig met overstappen',
  'finish.ending.phase.done': 'Beëindigd',
  'finish.ending.phase.continuous': 'Blijft migreren na de overstap',
  'finish.ending.end': '{kind} beëindigen',
  'finish.ending.end.ask':
    'Hierna wordt wat nieuw of gewijzigd is in uw oude account niet meer gekopieerd; wat gekopieerd is, blijft staan. U kunt dit niet ongedaan maken. Later kunt u nog wel kiezen voor {kind} blijven migreren; dan komen alleen nieuwe items mee.',
  'finish.ending.end.confirm': 'Ja, {kindWord} beëindigen',
  'finish.ending.keep': '{kind} blijven migreren',
  'finish.ending.forceButton': '{kind} toch beëindigen en achterlaten',
  'finish.ending.stopped':
    'U hebt {kind} gestopt. Beëindig deze, of hervat het op de pagina van de migratie om het te blijven migreren.',
  'finish.ending.failed': 'Niet gelukt:',
  'finish.ending.graceEnded':
    'De overgangsperiode van {kind} liep af op {date} en er is niets gekozen, dus er wordt niet langer gemigreerd. Beëindig, of hervat de migratie.',
};
