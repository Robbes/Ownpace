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
  'finish.intro': 'Work through the steps from top to bottom. The last one ends the copying.',
  // What switching over means, said before the first step (workplan 0189 T1, F19).
  // The card says Ready to switch for weeks, and no button on this page said the word.
  'finish.switch.title': 'What switching over means',
  'finish.switch.body':
    'You start using the new account. From then on the apps on the phone and the computer point at the new provider. Nothing is deleted in the old account, and it keeps working until you close it yourself. Take as long as you like between the steps.',
  'finish.unknown.pre': 'No migration with id',
  'finish.unknown.post': 'answered. Check the address. There is nothing to finish here.',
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
    'Copying on a schedule. What still arrives in the old account is copied to the new one.',
  'finish.note.cutover': 'Switching over. If it was running, it keeps copying until the grace period ends.',
  'finish.note.done':
    'Finished. Nothing is copied any more, and nothing more is reported for this migration. The old account is as it was. Ownpace deleted nothing there.',
  // After the last press, what is still the reader's own to do (workplan 0189 T1, F21):
  // the page said one grey word, Ended, at the moment of greatest doubt.
  'finish.done.mail':
    'Three things are still yours to do for mail. Tell people the new address. Set up the mail app on the phone and the computer. Leave forwarding on for a while.',
  'finish.done.oldAccount':
    'Do not close the old account yet. Wait until you are sure that nothing is missing. Ownpace can still read it until you take that access back. The report says how.',
  'finish.note.continuous':
    'Continuous. It keeps copying after the switch. Ending the copying of each data type stops that. What was copied stays.',
  // Each step's state in words, beside its icon (0145 T2's words), so a
  // screen reader hears what the tick, the triangle and the circle show.
  'finish.state.done': 'done',
  'finish.state.attention': 'needs attention',
  'finish.state.notYet': 'not yet',
  'finish.step1.title': 'Check the copy is complete',
  'finish.step1.pre': 'Compare the two accounts and sample the contents.',
  'finish.step1.link': 'Run the check',
  'finish.step1.post': '. It reads the whole new account, so on a large one this takes minutes.',
  'finish.step2.title': 'Decide what is waiting on you',
  'finish.step1.passed': 'The check passed.',
  'finish.step1.failed': 'The check did not pass.',
  'finish.step1.notPassed': "The check's result is not enough to finish yet:",
  'finish.step1.noRun': 'No check has run yet.',
  'finish.step1.running': 'A check is running now.',
  'finish.step1.readFailed': 'Could not read the check status:',
  'finish.step2.readFailed': 'Could not read one of these lists:',
  'finish.step2.notSameAsClear': 'That is not the same as nothing waiting.',
  'finish.step3.failedFramed':
    'The request failed. A pass may still be running, so check step 2 again shortly.',
  'finish.aftermath.title': 'What remains available',
  'finish.aftermath.verify': 'Verification report',
  'finish.aftermath.runs': 'Run history (on the migration page)',
  'finish.step2.reading': 'Reading…',
  'finish.step2.clear': 'Nothing is waiting on you.',
  'finish.step2.failures.one': 'could not be copied',
  'finish.step2.failures.many': 'could not be copied',
  'finish.step2.deletions': 'deleted in the old account',
  'finish.step2.moves': 'moved',
  // What really holds up finishing: the ending door refuses over open
  // failures only, so each sentence is said only where it applies.
  'finish.step2.blocks': 'Items that could not be copied hold up finishing. Decide about each one first.',
  'finish.step2.doNotBlock':
    'Deletions and moves do not hold up finishing. Their copies in the new account stay as they are.',
  'finish.step3.title': 'Run one final pass',
  'finish.step3.body': 'So that the new account has what the old one has right now.',
  'finish.step3.run': 'Run a pass now',
  'finish.step3.runAgain': 'Run another',
  'finish.step3.finished': 'The pass has run and finished.',
  'finish.step3.queued':
    'The pass has been requested. It shows in the run history on the migration’s page. Check step 2 again in a few minutes.',
  // A stopped data type is the one this step's promise leaves out (0125 T7):
  // nobody may finish believing its copies are current.
  'finish.step3.stopped.one': '{kind} is stopped and not in this pass. Its one copy stays as it was.',
  'finish.step3.stopped.many':
    '{kind} is stopped and not in this pass. Its {count} copies stay as they were.',
  'finish.step3.stopped.why':
    'It was switched off after copying. Its copies stay in the new account, but what changed in the old one since then has not reached them. If they must be current, switch it back on and let a pass run before you finish.',
  'finish.step3.stoppedByYou.why':
    "You stopped it. Its copies stay in the new account, but what changed in the old one since then has not reached them. If they must be current, resume it on the migration's page and let a pass run before you finish.",
  'finish.step3.stoppedUnread': 'Could not read whether a data type is stopped:',
  'finish.step4.title': 'Move mail delivery to the new provider',
  // How delivery moves, for each kind of address (the owner, 2026-10-18): an
  // own domain's MX records, or forwarding from an address like @gmail.com,
  // which has no MX record of its own to change.
  'finish.step4.body':
    'Make new email arrive at the new provider. With your own domain, change its mail settings (MX records) at your domain provider. With an address like @gmail.com, turn on forwarding to your new address. Then set up the mail app on your phone and computer for the new account.',
  // Split by the kind of address (workplan 0171 §7.3): MX only for a domain
  // the person controls, forwarding only for an address the provider keeps.
  // The body above stays for a migration whose address is not known.
  'finish.step4.body.own':
    "Make new email arrive at the new provider. Change your domain's mail settings (MX records) at your domain provider. Then set up the mail app on your phone and computer for the new account.",
  'finish.step4.body.kept':
    'Make new email arrive at the new provider. Turn on forwarding at the old provider to your new address. Then set up the mail app on your phone and computer for the new account.',
  'finish.step4.more': 'Changes can take up to a day to reach everyone. Check again before you tick.',
  // The addresses that receive mail (workplan 0171 §7.2, T10).
  'finish.aliases.title': 'Addresses that receive mail',
  'finish.aliases.hint': 'Make each one at the new provider before you move MX.',
  'finish.aliases.why':
    'Once MX points at the new provider, mail to an address that does not exist there bounces. Group and list addresses are not shown here. Check those at the old provider.',
  'finish.aliases.made': 'Made at the new provider',
  'finish.aliases.notRead': 'Not read from {provider}. Reconnect to list them.',
  'finish.aliases.apiOff': 'Not read from Google, because the Gmail API is off for this service.',
  'finish.aliases.notReadable': 'This account does not list its addresses. Check them at the old provider.',
  'finish.aliases.failed': 'Could not read the addresses:',
  'finish.aliases.none': 'No other addresses found on your domain.',
  'finish.aliases.reading': 'Reading the addresses…',
  // The MX check (workplan 0171 §7.3; the owner's D8 (a)): one line, and the tick stays.
  'finish.mx.check': 'Check MX now',
  'finish.mx.ok': 'MX for {domain} points at {destination}.',
  'finish.mx.other': 'MX for {domain} points at {hosts}. Is that your new provider?',
  'finish.mx.old': 'MX for {domain} still points at {hosts}.',
  'finish.mx.disagree': 'The DNS servers do not agree yet. Try again in a few minutes.',
  'finish.mx.none': 'No MX record found for {domain}.',
  'finish.mx.unreadable': 'The DNS servers could not be asked:',
  'finish.mx.paced': 'Checked a moment ago. Try again in a few seconds.',
  'finish.mx.failed': 'The check did not go through:',
  // An address that cannot come along (workplan 0168 §2.1): guidance only,
  // because a migration sends nothing to anyone (ADR-0043).
  'finish.step4.autoreply':
    'With an address like @gmail.com, also turn on an automatic reply at the old provider that says your address has changed. A migration sends nothing to anyone, so you turn this on yourself, in the old provider\'s settings.',
  'finish.step4.warn.pre': 'Do this before you end the copying of email.',
  'finish.step4.warn.post':
    ' What arrives in the old account after that is no longer copied to the new one. Nobody is told either, because Ownpace no longer looks.',
  'finish.step4.checkbox': 'New mail now arrives at the new provider.',
  'finish.step5.title': 'End or keep copying each data type',
  'finish.step5.nothingChanges.pre': 'Nothing is added to or removed from either account.',
  'finish.step5.nothingChanges.post':
    ' What is in the new account stays as it is. Ownpace only stops looking at the old one.',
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
    'Tick step 4 first. Without it new mail still arrives at the old address. After the copying has ended, that mail stays there and is no longer copied.',
  // Each data type ended or kept copying on its own (workplan 0128 T3, T5
  // slice 7b; the owner's D3 and D8). The phase is the data type's own, as
  // the ending door believes it.
  'finish.each.title': 'Each data type',
  'finish.ending.phase.active': 'Copying, not switched over yet',
  'finish.ending.phase.cutover': 'Switching',
  'finish.ending.phase.done': 'Ended',
  'finish.ending.phase.continuous': 'Keeps copying after the switch',
  // What ends is the copying, and the button says so (workplan 0189 T1, F19):
  // 'End email' read as ending the mail. {kindWord} is the data type
  // lower-cased, as a word mid-sentence is; the Dutch Keep starts with the
  // data type and keeps {kind}.
  'finish.ending.end': 'End copying {kindWord}',
  // End's second press (2026-12-23). What it ends, that nothing is deleted,
  // that nothing takes it back, and the one thing left: Keep copying, by its
  // button's own words, with what that no longer brings.
  'finish.ending.end.ask':
    'This ends the copying of {kindWord} from the old account. Nothing is deleted, in the old account or in the new one. What still arrives in the old account stays there. You cannot undo this. What you can do later is choose Keep copying {kindWord}. Then new items come across again, and changes to items already copied do not.',
  'finish.ending.end.confirm': 'Yes, end copying {kindWord}',
  // Ended while the check did not pass, runs, or never ran (workplan 0189 T1, F20; the owner,
  // 2026-12-27: say it, and do not block). The question says which, and the yes is this one.
  'finish.ending.end.anyway': 'End copying {kindWord} anyway',
  'finish.ending.check.noRun':
    'No check has run yet, so nobody has compared the two accounts. Run the check first (step 1).',
  'finish.ending.check.running':
    'A check is running now, so nobody has compared the two accounts yet. Wait for its result (step 1).',
  'finish.ending.check.failed':
    'The last check did not pass. Look at what it found first (step 1). If you end the copying now, whatever did not arrive stays only in the old account.',
  'finish.ending.check.notEnough':
    'The result of the last check is not enough to finish yet. Look at what it found first (step 1). If you end the copying now, whatever did not arrive stays only in the old account.',
  'finish.ending.keep': 'Keep copying {kindWord}',
  'finish.ending.forceButton': 'End copying {kindWord} anyway, and leave these items behind',
  'finish.ending.stopped':
    "You stopped {kind}. End its copying here, or resume it on the migration's page to keep copying it.",
  // Under a data type whose copying has ended (workplan 0189 T1, F21).
  'finish.ending.ended':
    'Copying {kindWord} has ended. What was copied stays, and nothing was deleted in the old account.',
  'finish.ending.failed': 'That did not go through:',
  // The grace period's end, when nobody chose (0128 D7, slice 7c).
  'finish.ending.graceEnded':
    'The grace period of {kind} ended on {date}, and nobody chose, so it is no longer copied. End its copying, or keep copying.',
  // KEEP IT, OR FINISH IT? (terms §8; workplan 0189 T21.) The question on a
  // migration in which nothing is left to do, on its own page, on its person's
  // and under *Needs you*. The mail asks it in the same words
  // (`keep_or_finish` in @openmig/shared); a test holds the two to each other.
  'keepOrFinish.title': 'Keep it, or finish it?',
  // Which one, for a screen reader: several can stand on one page.
  'keepOrFinish.of': '{name}: keep it, or finish it?',
  'keepOrFinish.why.copied': 'Everything has been copied since {since}.',
  'keepOrFinish.why.recent_copied':
    'The last 90 days have been copied since {since}. What is older waits until you choose Copy everything.',
  'keepOrFinish.why.kept_copying': 'You chose Keep copying on {since}.',
  'keepOrFinish.why.paused': 'Paused since {since}. Nothing is copied, and the migration keeps its place.',
  // Something may still be left to do, but nobody confirmed it for a year.
  'keepOrFinish.why.a_year': 'You last confirmed this migration on {since}.',
  'keepOrFinish.counts': 'Until you finish it, it counts for your plan, {plan} this month.',
  'keepOrFinish.free': 'This costs you nothing. We ask because the last step is yours.',
  // The day it stops without an answer (terms §8, the second commitment), and
  // the same in the one line on Migrations.
  'keepOrFinish.stops':
    'We do not bill longer than twelve months unless you confirm it. Without an answer nothing is copied from {date}, and the migration no longer counts.',
  'keepOrFinish.stops.short': 'Stops on {date}, unless you choose.',
  'keepOrFinish.keep': 'Keep',
  'keepOrFinish.keep.does': 'Nothing changes. We ask again in three months.',
  // Where the month costs something the answer is also the confirmation terms
  // §8 speak of, so it says so before the press.
  'keepOrFinish.keep.confirms':
    'Nothing changes, and you confirm that the migration counts for your plan. We ask again in three months.',
  'keepOrFinish.keep.confirmsOnly': 'Nothing changes, and you confirm that the migration counts for your plan.',
  'keepOrFinish.finish': 'Finish',
  'keepOrFinish.finish.does':
    'The copying stops. What was copied stays. The app takes you through it step by step.',
  // Where the Finish page still refuses it: what comes first, by its button.
  'keepOrFinish.finish.does.paused':
    'Choose Review and start first. After that the app takes you through it step by step.',
  'keepOrFinish.finish.does.recent_copied':
    'Choose Copy everything first. After that the app takes you through it step by step.',
  // For any state it may be in, where the card cannot say what comes first.
  'keepOrFinish.finish.does.a_year': 'What was copied stays. The app takes you through it step by step.',
  'keepOrFinish.kept': 'You keep this migration. We ask again on {date}.',
  'keepOrFinish.kept.noDay': 'You keep this migration.',
  // Answered already, by somebody else or in another window, and no day known.
  'keepOrFinish.kept.already': 'This question was answered already.',
  // WHY IT STANDS STILL, when nobody pressed pause (terms §8; 0189 T21): under
  // its lines, on its own page and on the Finish page. Then a link, and a stop.
  'stoppedUnconfirmed.said':
    'Stopped on {date}. You did not confirm this migration for twelve months, so it no longer counts for your plan. What was copied stays.',
  'stoppedUnconfirmed.start.pre': 'To go on where it stopped, choose',
  'stoppedUnconfirmed.keepCopying.pre': 'To go on copying, choose Keep copying on the',
  'stoppedUnconfirmed.keepCopying.link': 'Finish page',
  'stoppedUnconfirmed.keepCopying.here': 'To go on copying, choose Keep copying below.',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'finish.title': 'Rond een migratie af',
  'finish.intro': 'Werk de stappen van boven naar beneden af. De laatste beëindigt het kopiëren.',
  'finish.switch.title': 'Wat overstappen betekent',
  'finish.switch.body':
    'U gaat het nieuwe account gebruiken. Vanaf dan wijzen de apps op de telefoon en de computer naar de nieuwe aanbieder. In het oude account wordt niets verwijderd, en het blijft werken tot u het zelf opzegt. Neem tussen de stappen zo veel tijd als u wilt.',
  'finish.unknown.pre': 'Geen migratie met id',
  'finish.unknown.post': 'gaf antwoord. Controleer het adres. Hier valt niets af te ronden.',
  'finish.readError.one': 'De migratie kon niet worden gelezen.',
  'finish.readError.many': 'De migraties konden niet worden gelezen.',
  'finish.note.paused':
    'Gepauzeerd, dus er wordt nu niets gekopieerd. Kies Controleer en start op de pagina van de migratie om door te gaan, en rond de migratie daarna hier af.',
  'finish.note.neverStarted':
    'Nooit gestart, dus niets af te ronden. Verwijder de migratie om op te ruimen.',
  'finish.note.active':
    'Kopieert volgens schema. Wat nog in het oude account binnenkomt, wordt naar het nieuwe gekopieerd.',
  'finish.note.cutover':
    'Bezig met overstappen. Liep de migratie, dan kopieert die door tot de overgangsperiode afloopt.',
  'finish.note.done':
    'Afgerond. Er wordt niets meer gekopieerd, en over deze migratie wordt niets meer gemeld. Het oude account is zoals het was. Ownpace heeft daar niets verwijderd.',
  'finish.done.mail':
    'Voor e-mail doet u zelf nog drie dingen. Geef het nieuwe adres door. Stel de mail-app op de telefoon en de computer in. Laat het doorsturen nog een tijd aanstaan.',
  'finish.done.oldAccount':
    'Zeg het oude account nog niet op. Wacht tot u zeker weet dat er niets ontbreekt. Ownpace kan het nog lezen tot u die toegang intrekt. In het rapport staat hoe.',
  'finish.note.continuous':
    'Doorlopend. Blijft kopiëren na de overstap. Dat stopt als u het kopiëren van elk gegevenstype beëindigt. Wat gekopieerd is, blijft staan.',
  'finish.state.done': 'klaar',
  'finish.state.attention': 'vraagt aandacht',
  'finish.state.notYet': 'nog niet',
  'finish.step1.title': 'Controleer of de kopie volledig is',
  'finish.step1.pre': 'Vergelijk de twee accounts en controleer steekproefsgewijs de inhoud.',
  'finish.step1.link': 'Voer de verificatie uit',
  'finish.step1.post': '. Die leest het hele nieuwe account. Bij een groot account duurt dat minuten.',
  'finish.step2.title': 'Beslis wat op u wacht',
  'finish.step1.passed': 'De verificatie is geslaagd.',
  'finish.step1.failed': 'De verificatie is niet geslaagd.',
  'finish.step1.notPassed': 'De uitkomst van de verificatie is nog niet genoeg om af te ronden:',
  'finish.step1.noRun': 'Er is nog geen verificatie uitgevoerd.',
  'finish.step1.running': 'Er loopt nu een verificatie.',
  'finish.step1.readFailed': 'De verificatiestatus kon niet worden gelezen:',
  'finish.step2.readFailed': 'Een van deze lijsten kon niet worden gelezen:',
  'finish.step2.notSameAsClear': 'Dat is niet hetzelfde als leeg.',
  'finish.step3.failedFramed':
    'Het verzoek is mislukt. Mogelijk loopt er nog een ronde. Kijk straks opnieuw bij stap 2.',
  'finish.aftermath.title': 'Wat beschikbaar blijft',
  'finish.aftermath.verify': 'Verificatierapport',
  'finish.aftermath.runs': 'Uitvoeringsgeschiedenis (op de migratiepagina)',
  'finish.step2.reading': 'Lezen…',
  'finish.step2.clear': 'Er wacht niets op u.',
  'finish.step2.failures.one': 'kon niet worden gekopieerd',
  'finish.step2.failures.many': 'konden niet worden gekopieerd',
  'finish.step2.deletions': 'verwijderd in het oude account',
  'finish.step2.moves': 'verplaatst',
  'finish.step2.blocks':
    'Items die niet konden worden gekopieerd, houden het afronden tegen. Beslis eerst over elk ervan.',
  'finish.step2.doNotBlock':
    'Verwijderingen en verplaatsingen houden het afronden niet tegen. Hun kopieën in het nieuwe account blijven zoals ze zijn.',
  'finish.step3.title': 'Voer één laatste ronde uit',
  'finish.step3.body': 'Zodat in het nieuwe account staat wat er nu in het oude staat.',
  'finish.step3.run': 'Voer nu een ronde uit',
  'finish.step3.runAgain': 'Voer er nog een uit',
  'finish.step3.finished': 'De ronde is uitgevoerd en voltooid.',
  'finish.step3.queued':
    'De ronde is aangevraagd. Hij verschijnt in de uitvoeringsgeschiedenis op de pagina van de migratie. Kijk over een paar minuten opnieuw bij stap 2.',
  'finish.step3.stopped.one':
    '{kind} is gestopt en is geen onderdeel van deze ronde. De ene kopie blijft zoals die was.',
  'finish.step3.stopped.many':
    '{kind} is gestopt en is geen onderdeel van deze ronde. De {count} kopieën blijven zoals ze waren.',
  'finish.step3.stopped.why':
    'Het is uitgeschakeld nadat er gekopieerd was. De kopieën blijven in het nieuwe account, maar wat sindsdien in het oude veranderde, is nog niet gekopieerd. Moeten ze actueel zijn, schakel het dan weer in en laat een ronde lopen voordat u afrondt.',
  'finish.step3.stoppedByYou.why':
    'U hebt dit gestopt. Wat al gekopieerd was, blijft in het nieuwe account, maar wat sindsdien in het oude veranderde, is nog niet gekopieerd. Moet het actueel zijn, hervat het dan op de pagina van de migratie en laat een ronde lopen voordat u afrondt.',
  'finish.step3.stoppedUnread': 'Het is niet gelukt om te lezen of een gegevenstype gestopt is:',
  'finish.step4.title': 'Zet de e-mailbezorging om naar de nieuwe aanbieder',
  'finish.step4.body':
    'Zorg dat nieuwe e-mail bij de nieuwe aanbieder aankomt. Hebt u een eigen domein, wijzig dan de mailinstellingen (MX-records) bij uw domeinaanbieder. Hebt u een adres als @gmail.com, zet dan doorsturen aan naar uw nieuwe adres. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
  'finish.step4.body.own':
    'Zorg dat nieuwe e-mail bij de nieuwe aanbieder aankomt. Wijzig de mailinstellingen (MX-records) van uw domein bij uw domeinaanbieder. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
  'finish.step4.body.kept':
    'Zorg dat nieuwe e-mail bij de nieuwe aanbieder aankomt. Zet bij de oude aanbieder doorsturen aan naar uw nieuwe adres. Stel daarna de mail-app op uw telefoon en computer in voor het nieuwe account.',
  'finish.step4.more':
    'Een wijziging kan tot een dag duren voordat iedereen deze ziet. Controleer opnieuw voordat u aanvinkt.',
  'finish.aliases.title': 'Adressen die mail ontvangen',
  'finish.aliases.hint': 'Maak elk ervan aan bij de nieuwe aanbieder voordat u MX omzet.',
  'finish.aliases.why':
    'Zodra het MX-record naar de nieuwe aanbieder wijst, komt mail aan een adres dat daar nog niet bestaat terug. Adressen van groepen en lijsten staan hier niet. Kijk die na bij de oude aanbieder.',
  'finish.aliases.made': 'Aangemaakt bij de nieuwe aanbieder',
  'finish.aliases.notRead': 'Niet gelezen bij {provider}. Verbind opnieuw om ze te zien.',
  'finish.aliases.apiOff': 'Niet gelezen bij Google, omdat de Gmail API uitstaat voor deze dienst.',
  'finish.aliases.notReadable': 'Dit account geeft zijn adressen niet. Kijk ze na bij de oude aanbieder.',
  'finish.aliases.failed': 'De adressen konden niet worden gelezen:',
  'finish.aliases.none': 'Geen andere adressen op uw domein gevonden.',
  'finish.aliases.reading': 'De adressen worden gelezen…',
  'finish.mx.check': 'Controleer MX nu',
  'finish.mx.ok': 'MX van {domain} wijst naar {destination}.',
  'finish.mx.other': 'MX van {domain} wijst naar {hosts}. Is dat uw nieuwe aanbieder?',
  'finish.mx.old': 'MX van {domain} wijst nog naar {hosts}.',
  'finish.mx.disagree': 'De DNS-servers zijn het nog niet eens. Probeer het over een paar minuten opnieuw.',
  'finish.mx.none': 'Geen MX-record gevonden voor {domain}.',
  'finish.mx.unreadable': 'De DNS-servers konden niet worden bereikt:',
  'finish.mx.paced': 'Net gecontroleerd. Probeer het over een paar seconden opnieuw.',
  'finish.mx.failed': 'De controle is niet gelukt:',
  'finish.step4.autoreply':
    'Hebt u een adres als @gmail.com, zet dan bij de oude aanbieder ook een automatisch antwoord aan dat zegt dat uw adres is veranderd. Een migratie stuurt niemand iets, dus dit zet u zelf aan, in de instellingen van de oude aanbieder.',
  'finish.step4.warn.pre': 'Doe dit voordat u het kopiëren van e-mail beëindigt.',
  'finish.step4.warn.post':
    ' Wat daarna nog in het oude account binnenkomt, kopieert Ownpace niet meer naar het nieuwe. U krijgt daar ook geen melding van, want Ownpace kijkt dan niet meer mee.',
  'finish.step4.checkbox': 'Nieuwe e-mail komt nu aan bij de nieuwe aanbieder.',
  'finish.step5.title': 'Kopiëren beëindigen of doorgaan, per gegevenstype',
  'finish.step5.nothingChanges.pre': 'Er wordt aan geen van beide accounts iets toegevoegd of verwijderd.',
  'finish.step5.nothingChanges.post':
    ' Wat in het nieuwe account staat, blijft zoals het is. Ownpace kijkt daarna alleen niet meer mee met het oude.',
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
    'Vink eerst stap 4 aan. Zonder die stap komt nieuwe mail nog op het oude adres aan. Na het beëindigen blijft die mail daar staan en wordt niet meer gekopieerd.',
  'finish.each.title': 'Per gegevenstype',
  'finish.ending.phase.active': 'Wordt gekopieerd, nog niet overgestapt',
  'finish.ending.phase.cutover': 'Bezig met overstappen',
  'finish.ending.phase.done': 'Beëindigd',
  'finish.ending.phase.continuous': 'Blijft kopiëren na de overstap',
  'finish.ending.end': 'Kopiëren van {kindWord} beëindigen',
  'finish.ending.end.ask':
    'Hiermee eindigt het kopiëren van {kindWord} uit het oude account. Er wordt niets verwijderd, niet in het oude account en niet in het nieuwe. Wat nog in het oude account binnenkomt, blijft daar staan. U kunt dit niet ongedaan maken. Wel kunt u later kiezen voor {kind} blijven kopiëren. Dan komen nieuwe items weer mee, en wijzigingen in wat al gekopieerd is niet.',
  'finish.ending.end.confirm': 'Ja, kopiëren van {kindWord} beëindigen',
  'finish.ending.end.anyway': 'Kopiëren van {kindWord} toch beëindigen',
  'finish.ending.check.noRun':
    'Er is nog geen verificatie uitgevoerd. Niemand heeft de twee accounts dus vergeleken. Voer eerst de verificatie uit (stap 1).',
  'finish.ending.check.running':
    'Er loopt nu een verificatie. De twee accounts zijn dus nog niet vergeleken. Wacht op de uitkomst (stap 1).',
  'finish.ending.check.failed':
    'De laatste verificatie is niet geslaagd. Bekijk eerst wat er is gevonden (stap 1). Beëindigt u het kopiëren nu, dan staat wat niet is aangekomen alleen nog in het oude account.',
  'finish.ending.check.notEnough':
    'De uitkomst van de laatste verificatie is nog niet genoeg om af te ronden. Bekijk eerst wat er is gevonden (stap 1). Beëindigt u het kopiëren nu, dan staat wat niet is aangekomen alleen nog in het oude account.',
  'finish.ending.keep': '{kind} blijven kopiëren',
  'finish.ending.forceButton': 'Kopiëren van {kindWord} toch beëindigen, en deze items achterlaten',
  'finish.ending.stopped':
    'U hebt {kind} gestopt. Beëindig het kopiëren hier, of hervat het op de pagina van de migratie om te blijven kopiëren.',
  'finish.ending.ended':
    'Het kopiëren van {kindWord} is beëindigd. Wat gekopieerd is, blijft staan, en in het oude account is niets verwijderd.',
  'finish.ending.failed': 'Niet gelukt:',
  'finish.ending.graceEnded':
    'De overgangsperiode van {kind} liep af op {date} en er is niets gekozen, dus er wordt niet langer gekopieerd. Beëindig het kopiëren, of blijf kopiëren.',
  'keepOrFinish.title': 'Houden of afronden?',
  'keepOrFinish.of': '{name}: houden of afronden?',
  'keepOrFinish.why.copied': 'Alles is gekopieerd sinds {since}.',
  'keepOrFinish.why.recent_copied':
    'De laatste 90 dagen zijn gekopieerd sinds {since}. Wat ouder is, wacht tot u Alles kopiëren kiest.',
  'keepOrFinish.why.kept_copying': 'U hebt op {since} gekozen voor Blijven kopiëren.',
  'keepOrFinish.why.paused': 'Gepauzeerd sinds {since}. Er wordt niets gekopieerd, en de migratie houdt haar plek.',
  'keepOrFinish.why.a_year': 'U hebt deze migratie voor het laatst bevestigd op {since}.',
  'keepOrFinish.counts': 'Tot u de migratie afrondt, telt ze mee voor uw pakket, deze maand {plan}.',
  'keepOrFinish.free': 'Dit kost u niets. We vragen het omdat de laatste stap van u is.',
  'keepOrFinish.stops':
    'We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt. Zonder antwoord wordt er vanaf {date} niets meer gekopieerd, en telt de migratie niet meer mee.',
  'keepOrFinish.stops.short': 'Stopt op {date}, tenzij u kiest.',
  'keepOrFinish.keep': 'Houden',
  'keepOrFinish.keep.does': 'Er verandert niets. We vragen het over drie maanden opnieuw.',
  'keepOrFinish.keep.confirms':
    'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket. We vragen het over drie maanden opnieuw.',
  'keepOrFinish.keep.confirmsOnly': 'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket.',
  'keepOrFinish.finish': 'Afronden',
  'keepOrFinish.finish.does':
    'Het kopiëren stopt. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
  'keepOrFinish.finish.does.paused':
    'Kies daarvoor eerst Controleer en start. Daarna helpt de app u er stap voor stap bij.',
  'keepOrFinish.finish.does.recent_copied':
    'Kies daarvoor eerst Alles kopiëren. Daarna helpt de app u er stap voor stap bij.',
  'keepOrFinish.finish.does.a_year': 'Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
  'keepOrFinish.kept': 'U houdt deze migratie. Op {date} vragen we het opnieuw.',
  'keepOrFinish.kept.noDay': 'U houdt deze migratie.',
  'keepOrFinish.kept.already': 'Deze vraag is al beantwoord.',
  'stoppedUnconfirmed.said':
    'Gestopt op {date}. U hebt deze migratie twaalf maanden niet bevestigd, dus ze telt niet meer mee voor uw pakket. Wat gekopieerd is, blijft staan.',
  'stoppedUnconfirmed.start.pre': 'Om verder te gaan waar ze gebleven was, kiest u',
  'stoppedUnconfirmed.keepCopying.pre': 'Wilt u verder kopiëren, kies dan Blijven kopiëren op de',
  'stoppedUnconfirmed.keepCopying.link': 'pagina Afronden',
  'stoppedUnconfirmed.keepCopying.here': 'Wilt u verder kopiëren, kies dan hieronder Blijven kopiëren.',
};
