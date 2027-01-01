// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The check of what arrived.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'verify.checkedAt': 'Checked',
  'verify.title': 'Check the migration',
  'verify.intro':
    'Compares old against new and samples contents; read-only, it never writes to either side.',
  'verify.run': 'Run the check',
  'verify.runAgain': 'Check again',
  'verify.durationHint': 'Reads the whole new account, so a large one takes minutes.',
  'verify.applianceScope':
    'On this appliance the check always covers every configured migration.',
  'verify.runningSince': 'Running since',
  'verify.didNotComplete': 'The check did not complete.',
  'verify.notAResult':
    'Nothing is known about the migration’s completeness either way; this is not a result.',
  'verify.restarted': 'The check was cut off before it was done. Run it again.',
  'verify.ready': 'This migration is ready to switch.',
  'verify.notReady': 'Not ready to switch yet. See below.',
  'verify.countsOnly': 'No content was compared. This rests on counts and sizes alone.',
  'verify.score': 'score',
  'verify.evidence.checked': 'content checked',
  'verify.evidence.partial': 'content partly checked',
  'verify.evidence.none': 'counts only',
  'verify.evidence.help.checked': 'Every sampled item was compared with the original.',
  'verify.evidence.help.partial': 'Some sampled items were compared; others could not be read.',
  'verify.evidence.help.none': 'No item’s content was compared. Counts and sizes only.',
  'verify.th.type': 'Type',
  'verify.th.result': 'Result',
  'verify.th.source': 'In the old account',
  'verify.th.target': 'In the new account',
  'verify.th.missing': 'Missing',
  'verify.th.sample': 'Content sample',
  'verify.th.bytes': 'Size in the new account',
  // How many of the sample matched, in words, as the report of a migration says it (F23).
  'verify.sample.same': '{matched} of {sampled} the same',
  'verify.differed': 'differed',
  'verify.notComparable': 'not comparable',
  'verify.notMeasured': 'not measured',
  'verify.notMeasured.help': 'The new provider gives no size, so the size was not compared.',
  'verify.issues': 'Issues',
  // The heading where nothing found is an error: warnings are no "issues" (F23).
  'verify.found': 'What the check found',
  'verify.whatToDo': 'What to do',
  // What the check found, in the reader's words (the owner, 2026-10-18). The
  // server's own text, and its recommendations, stay under this fold, closed:
  // a support thread can still quote them.
  'verify.technical': 'Technical details',
  // The fold under a report's table that says what each of its results means
  // (workplan 0145 T7 (b)): what was a hover text, which a finger, a keyboard
  // and a screen reader could not reliably open.
  'verify.meanings': 'What the results mean',
  // A finding's severity, and below each verdict, in words; the server's
  // token stays in the title (`verdict-words.ts`).
  'verify.severity.ERROR': 'Problem',
  'verify.severity.WARNING': 'Warning',
  // The four findings the client knows by their id. {type} is the data type's
  // word in lower case, {n} a count in the reader's digits. Any other id says
  // the server's text.
  'verify.issue.folderMissing':
    'The {type} folder is gone from the new account, so the copies in it are missing. Restore it (on Nextcloud: Deleted files), then check again.',
  'verify.issue.targetUnread':
    'The new provider did not answer for {type}, so it could not be checked. Look at the account on the Accounts page, then check again.',
  'verify.issue.missing':
    '{n} {type} items are in the old account but not in the new one. Let another pass run, then check again.',
  // A COUNT OF ONE IS SAID AS ONE (workplan 0189 T18, small finding r). It
  // read *1 email items are in the old account*. Each sentence that opens on
  // a count has a twin for one, picked in `verdict-words.ts`. A twin joins no
  // two sentences with a colon (`VOICE.md`), and its plural lost that colon
  // with it.
  'verify.issue.missing.one':
    '1 {type} item is in the old account but not in the new one. Let another pass run, then check again.',
  'verify.issue.checksum': '{n} sampled {type} items differ from the original. Confirmed shows which.',
  'verify.issue.checksum.one': '1 sampled {type} item differs from the original. Confirmed shows which.',
  // The four findings that had no sentence of the client's (workplan 0189 T1, F23).
  // The first is what any new account that was not empty gives.
  'verify.issue.extra':
    '{n} {type} items are in the new account and not in the old one. They were there already, were added there, or were deleted in the old account after they were copied. This does not mean the copy is wrong.',
  'verify.issue.extra.one':
    '1 {type} item is in the new account and not in the old one. It was there already, was added there, or was deleted in the old account after it was copied. This does not mean the copy is wrong.',
  // Brought by another old account of theirs (0092 T41).
  'verify.issue.cameAlong':
    '{n} sampled {type} items had already come along from another of your old accounts. An email that reached two of your addresses differs in the lines that mail servers add on the way. This does not mean the copy is wrong.',
  'verify.issue.cameAlong.one':
    '1 sampled {type} item had already come along from another of your old accounts. An email that reached two of your addresses differs in the lines that mail servers add on the way. This does not mean the copy is wrong.',
  // Another file has their name in the new account (0058 T23; the owner, 2027-01-01).
  'verify.issue.nameTaken':
    '{n} {type} items were not copied, because the new account has another file with the same name, or another version of it. We left that alone. The page “What can the new provider confirm?” names them. Look there before you empty the old account.',
  'verify.issue.nameTaken.one':
    '1 {type} item was not copied, because the new account has another file with the same name, or another version of it. We left that alone. The page “What can the new provider confirm?” names it. Look there before you empty the old account.',
  'verify.issue.contentUnavailable':
    'The content of {n} sampled {type} items could not be compared, because the new provider gives no fingerprint of it. The counts were still compared.',
  'verify.issue.contentUnavailable.one':
    'The content of 1 sampled {type} item could not be compared, because the new provider gives no fingerprint of it. The counts were still compared.',
  'verify.issue.notSampled':
    'No {type} item could be sampled, though {n} are recorded, so no content was compared. That is no proof that they match. The counts were still compared.',
  'verify.issue.notSampled.one':
    'No {type} item could be sampled, though 1 is recorded, so no content was compared. That is no proof that it matches. The counts were still compared.',
  'verify.issue.notSampledHeld':
    'No {type} item could be sampled, though {n} are recorded, so no content was compared. That is no proof that they match. It holds the switch back. Run the check again.',
  'verify.issue.notSampledHeld.one':
    'No {type} item could be sampled, though 1 is recorded, so no content was compared. That is no proof that it matches. It holds the switch back. Run the check again.',
  'verify.issue.notCompared':
    'The new provider gave no content for any of the {n} sampled {type} items, so no content was compared. That holds the switch back. Check the connection to the new account and run the check again.',
  'verify.issue.notCompared.one':
    'The new provider gave no content for the 1 sampled {type} item, so no content was compared. That holds the switch back. Check the connection to the new account and run the check again.',
  // Counted by the old account itself (Gmail's All Mail, the owner,
  // 2026-11-24): what it held before the last completed pass started, and no
  // pass copied. And past the switch, when it can no longer be asked, the
  // count is our own record, said beside the verdict.
  'verify.issue.neverCopied':
    '{n} {type} items in your old account were never copied, although they arrived before the last completed pass. Let another pass run, then check again.',
  'verify.issue.neverCopied.one':
    '1 {type} item in your old account was never copied, although it arrived before the last completed pass. Let another pass run, then check again.',
  'verify.issue.ownRecord':
    'Your old account could not be asked how many {type} items it holds: it may be deleted, or our access withdrawn. So this check counts against our own record of what was copied.',
  // A new address (workplan 0168, S2 and S11 of the reviews): copies a change
  // of the address table waits for, which never count as a match. Past a data
  // type's switch the change waits for a person's press, never for a pass.
  'verify.issue.addressOlder':
    '{n} {type} items wait for an address change, which the next pass makes. None of them counts as a match.',
  'verify.issue.addressOlder.one':
    '1 {type} item waits for an address change, which the next pass makes. It does not count as a match.',
  'verify.issue.addressOlderPress':
    '{n} {type} items wait for an address change. Past the switch it is made only when somebody presses Apply the new addresses here too, on the migration’s page. None of them counts as a match.',
  'verify.issue.addressOlderPress.one':
    '1 {type} item waits for an address change. Past the switch it is made only when somebody presses Apply the new addresses here too, on the migration’s page. It does not count as a match.',
  // Ended: no pass runs for it, so a press alone changes nothing (2026-12-23).
  'verify.issue.addressOlderEnded':
    '{n} {type} items keep the old address. This data type has ended, so no pass changes them. To change them, choose Keep copying {type} on the Finish page first. None of them counts as a match.',
  'verify.issue.addressOlderEnded.one':
    '1 {type} item keeps the old address. This data type has ended, so no pass changes it. To change it, choose Keep copying {type} on the Finish page first. It does not count as a match.',
  // Its grace period is over and nobody chose: no pass runs for it either (2026-12-24).
  'verify.issue.addressOlderChoice':
    '{n} {type} items keep the old address. This data type is copied again only once somebody chooses Keep copying {type} on the Finish page. Until then no pass changes them. None of them counts as a match.',
  'verify.issue.addressOlderChoice.one':
    '1 {type} item keeps the old address. This data type is copied again only once somebody chooses Keep copying {type} on the Finish page. Until then no pass changes it. It does not count as a match.',
  'verify.issue.addressNotCompared':
    'Every sampled {type} item waits for an address change, so nothing was compared, and that blocks the switch. Check again after the next pass.',
  'verify.issue.addressNotComparedPress':
    'Every sampled {type} item waits for an address change, so nothing was compared, and that blocks the switch. Press Apply the new addresses here too on the migration’s page, then check again after the next pass.',
  'verify.issue.addressNotComparedEnded':
    'Every sampled {type} item keeps an old address, so nothing was compared. This data type has ended, so no pass changes them. Choose Keep copying {type} on the Finish page first, then Apply the new addresses here too on the migration’s page, and check again after the next pass.',
  'verify.issue.addressNotComparedChoice':
    'Every sampled {type} item keeps an old address, so nothing was compared. This data type is copied again only once somebody chooses Keep copying {type} on the Finish page. Choose that first, then Apply the new addresses here too on the migration’s page, and check again after the next pass.',
  // No version to guard the write: no pass and no press changes these
  // (workplan 0168 S1). Checked as copied, and never holding the switch (the
  // owner, 2026-11-23; ADR-0055 decision 5).
  'verify.issue.addressUnguarded':
    '{n} {type} items keep the old address. The new provider offers no safe way to update them. They were checked as copied, and do not block the switch.',
  'verify.issue.addressUnguarded.one':
    '1 {type} item keeps the old address. The new provider offers no safe way to update it. It was checked as copied, and does not block the switch.',
  // Changed at the old account after the switch: no press rewrites these
  // (the owner, 2026-11-23; ADR-0055 decision 6).
  'verify.issue.addressLeft':
    '{n} {type} items were changed in your old account after the switch, and are not updated. They were checked as copied, and do not block anything.',
  'verify.issue.addressLeft.one':
    '1 {type} item was changed in your old account after the switch, and is not updated. It was checked as copied, and does not block anything.',
  'verify.verdict.PASS': 'Passed',
  'verify.verdict.WARN': 'Passed, with warnings',
  'verify.verdict.FAIL': 'Did not pass',
  'verify.verdict.SKIPPED': 'Not checked',
  'verify.verdict.NOT_VERIFIABLE': 'Could not be checked',
  'verify.help.PASS': 'Counts matched and the sampled content compared clean.',
  'verify.help.WARN': 'Discrepancies within tolerance. Read the issues before proceeding.',
  'verify.help.FAIL': 'Items are missing in the new account, or sampled content did not match.',
  // Three causes answer SKIPPED (`verifyDomain` in core): the data type is
  // switched off, you stopped it, or nothing of it was recorded. The server's
  // own reason stands beside this; the help covers all three.
  'verify.help.SKIPPED':
    'Switched off or stopped, or there was nothing to check. It does not block switching over.',
  'verify.help.NOT_VERIFIABLE':
    'Enabled, but the new account cannot be read for it; unchecked, so it blocks cutover.',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'verify.checkedAt': 'Geverifieerd',
  'verify.title': 'Verifieer de migratie',
  'verify.intro':
    'Vergelijkt oud met nieuw en controleert via steekproeven; alleen-lezen, er wordt aan geen kant geschreven.',
  'verify.run': 'Voer de verificatie uit',
  'verify.runAgain': 'Verifieer opnieuw',
  'verify.durationHint': 'Leest het hele nieuwe account, dus bij een groot account duurt dit minuten.',
  'verify.applianceScope':
    'Op deze appliance omvat de verificatie altijd elke geconfigureerde migratie.',
  'verify.runningSince': 'Bezig sinds',
  'verify.didNotComplete': 'De verificatie is niet voltooid.',
  'verify.notAResult':
    'De verificatie is niet afgerond: dit zegt niets over de volledigheid, en is geen resultaat.',
  'verify.restarted': 'De verificatie is afgebroken voordat alles klaar was. Voer de verificatie opnieuw uit.',
  'verify.ready': 'Deze migratie is klaar voor overstap.',
  'verify.notReady': 'Nog niet klaar voor overstap. Zie hieronder.',
  'verify.countsOnly': 'Er is geen inhoud vergeleken. Dit rust alleen op aantallen en groottes.',
  'verify.score': 'score',
  'verify.evidence.checked': 'inhoud gecontroleerd',
  'verify.evidence.partial': 'inhoud deels gecontroleerd',
  'verify.evidence.none': 'alleen aantallen',
  'verify.evidence.help.checked':
    'Van elk item in de steekproef is de inhoud met het origineel vergeleken.',
  'verify.evidence.help.partial':
    'Sommige items uit de steekproef zijn vergeleken; andere konden niet gelezen worden.',
  'verify.evidence.help.none': 'Van geen enkel item is de inhoud vergeleken. Alleen aantallen en omvang.',
  'verify.th.type': 'Type',
  'verify.th.result': 'Resultaat',
  'verify.th.source': 'In het oude account',
  'verify.th.target': 'In het nieuwe account',
  'verify.th.missing': 'Ontbrekend',
  'verify.th.sample': 'Inhoudssteekproef',
  'verify.th.bytes': 'Grootte in het nieuwe account',
  'verify.sample.same': '{matched} van {sampled} gelijk',
  'verify.differed': 'afwijkend',
  'verify.notComparable': 'niet vergelijkbaar',
  'verify.notMeasured': 'niet gemeten',
  'verify.notMeasured.help': 'De nieuwe aanbieder geeft geen grootte, dus die is niet vergeleken.',
  'verify.issues': 'Problemen',
  'verify.found': 'Wat de verificatie vond',
  'verify.whatToDo': 'Wat te doen',
  'verify.technical': 'Technische details',
  'verify.meanings': 'Wat de resultaten betekenen',
  'verify.severity.ERROR': 'Probleem',
  'verify.severity.WARNING': 'Waarschuwing',
  'verify.issue.folderMissing':
    'De map voor {type} staat niet meer in het nieuwe account, dus de kopieën daarin ontbreken. Zet de map terug (in Nextcloud: Verwijderde bestanden) en verifieer opnieuw.',
  'verify.issue.targetUnread':
    'De nieuwe aanbieder gaf geen antwoord voor {type}, dus dit kon niet worden geverifieerd. Bekijk het account op de pagina Accounts en verifieer daarna opnieuw.',
  'verify.issue.missing':
    '{n} items ({type}) staan in het oude account maar niet in het nieuwe. Laat nog een ronde lopen en verifieer daarna opnieuw.',
  'verify.issue.missing.one':
    '1 item ({type}) staat in het oude account maar niet in het nieuwe. Laat nog een ronde lopen en verifieer daarna opnieuw.',
  'verify.issue.checksum':
    '{n} items ({type}) uit de steekproef wijken af van het origineel. Bevestigd laat zien welke.',
  'verify.issue.checksum.one':
    '1 item ({type}) uit de steekproef wijkt af van het origineel. Bevestigd laat zien welk.',
  'verify.issue.extra':
    '{n} items ({type}) staan in het nieuwe account en niet in het oude. Ze stonden er al, zijn er daar bijgekomen, of zijn in het oude account verwijderd nadat ze waren gekopieerd. Met de kopie is daardoor niets mis.',
  'verify.issue.extra.one':
    '1 item ({type}) staat in het nieuwe account en niet in het oude. Het stond er al, is er daar bijgekomen, of is in het oude account verwijderd nadat het was gekopieerd. Met de kopie is daardoor niets mis.',
  'verify.issue.cameAlong':
    '{n} items ({type}) uit de steekproef waren al meegekomen uit een ander oud account van u. Een e-mail die op twee van uw adressen binnenkwam, verschilt in de regels die mailservers onderweg toevoegen. Met de kopie is daardoor niets mis.',
  'verify.issue.cameAlong.one':
    '1 item ({type}) uit de steekproef was al meegekomen uit een ander oud account van u. Een e-mail die op twee van uw adressen binnenkwam, verschilt in de regels die mailservers onderweg toevoegen. Met de kopie is daardoor niets mis.',
  'verify.issue.nameTaken':
    '{n} items ({type}) zijn niet gekopieerd, omdat in het nieuwe account een ander bestand met dezelfde naam staat, of een andere versie ervan. Daar zijn wij van afgebleven. Op de pagina “Wat kan de nieuwe aanbieder bevestigen?” staan ze met naam. Kijk daar voordat u het oude account leegmaakt.',
  'verify.issue.nameTaken.one':
    '1 item ({type}) is niet gekopieerd, omdat in het nieuwe account een ander bestand met dezelfde naam staat, of een andere versie ervan. Daar zijn wij van afgebleven. Op de pagina “Wat kan de nieuwe aanbieder bevestigen?” staat het met naam. Kijk daar voordat u het oude account leegmaakt.',
  'verify.issue.contentUnavailable':
    'De inhoud van {n} items ({type}) uit de steekproef kon niet worden vergeleken, omdat de nieuwe aanbieder er geen vingerafdruk van geeft. De aantallen zijn wel vergeleken.',
  'verify.issue.contentUnavailable.one':
    'De inhoud van 1 item ({type}) uit de steekproef kon niet worden vergeleken, omdat de nieuwe aanbieder er geen vingerafdruk van geeft. De aantallen zijn wel vergeleken.',
  'verify.issue.notSampled':
    'Van {type} kon geen enkel item in de steekproef worden genomen, terwijl er {n} zijn vastgelegd. Er is dus geen inhoud vergeleken, en dat is geen bewijs dat ze overeenkomen. De aantallen zijn wel vergeleken.',
  'verify.issue.notSampled.one':
    'Van {type} kon geen enkel item in de steekproef worden genomen, terwijl er 1 is vastgelegd. Er is dus geen inhoud vergeleken, en dat is geen bewijs dat het overeenkomt. De aantallen zijn wel vergeleken.',
  'verify.issue.notSampledHeld':
    'Van {type} kon geen enkel item in de steekproef worden genomen, terwijl er {n} zijn vastgelegd. Er is dus geen inhoud vergeleken, en dat is geen bewijs dat ze overeenkomen. Dit houdt de overstap tegen. Voer de verificatie opnieuw uit.',
  'verify.issue.notSampledHeld.one':
    'Van {type} kon geen enkel item in de steekproef worden genomen, terwijl er 1 is vastgelegd. Er is dus geen inhoud vergeleken, en dat is geen bewijs dat het overeenkomt. Dit houdt de overstap tegen. Voer de verificatie opnieuw uit.',
  'verify.issue.notCompared':
    'De nieuwe aanbieder gaf van geen van de {n} items ({type}) uit de steekproef de inhoud, dus is er geen inhoud vergeleken. Dat houdt de overstap tegen. Controleer de verbinding met het nieuwe account en voer de verificatie opnieuw uit.',
  'verify.issue.notCompared.one':
    'De nieuwe aanbieder gaf van het ene item ({type}) uit de steekproef geen inhoud, dus is er geen inhoud vergeleken. Dat houdt de overstap tegen. Controleer de verbinding met het nieuwe account en voer de verificatie opnieuw uit.',
  'verify.issue.neverCopied':
    '{n} items ({type}) in uw oude account zijn nooit gekopieerd, hoewel ze binnenkwamen vóór de laatste voltooide ronde. Laat nog een ronde lopen en verifieer daarna opnieuw.',
  'verify.issue.neverCopied.one':
    '1 item ({type}) in uw oude account is nooit gekopieerd, hoewel het binnenkwam vóór de laatste voltooide ronde. Laat nog een ronde lopen en verifieer daarna opnieuw.',
  'verify.issue.ownRecord':
    'Uw oude account kon niet worden gevraagd hoeveel items ({type}) het bevat: het is misschien verwijderd, of onze toegang is ingetrokken. Deze verificatie telt daarom met wat wij zelf hebben vastgelegd als gekopieerd.',
  'verify.issue.addressOlder':
    '{n} items ({type}) wachten op een adreswijziging, die de volgende ronde doorvoert. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlder.one':
    '1 item ({type}) wacht op een adreswijziging, die de volgende ronde doorvoert. Het telt niet als overeenkomend.',
  'verify.issue.addressOlderPress':
    '{n} items ({type}) wachten op een adreswijziging. Na de overstap gebeurt dat pas als iemand op de pagina van de migratie op De nieuwe adressen hier ook toepassen drukt. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlderPress.one':
    '1 item ({type}) wacht op een adreswijziging. Na de overstap gebeurt dat pas als iemand op de pagina van de migratie op De nieuwe adressen hier ook toepassen drukt. Het telt niet als overeenkomend.',
  'verify.issue.addressOlderEnded':
    '{n} items ({type}) houden het oude adres. Dit gegevenstype is beëindigd, dus geen ronde wijzigt ze nog. Wilt u ze wijzigen, kies dan eerst {type} blijven kopiëren op de pagina Afronden. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlderEnded.one':
    '1 item ({type}) houdt het oude adres. Dit gegevenstype is beëindigd, dus geen ronde wijzigt het nog. Wilt u het wijzigen, kies dan eerst {type} blijven kopiëren op de pagina Afronden. Het telt niet als overeenkomend.',
  'verify.issue.addressOlderChoice':
    '{n} items ({type}) houden het oude adres. Dit gegevenstype wordt pas weer gekopieerd als iemand {type} blijven kopiëren kiest op de pagina Afronden. Tot dan wijzigt geen ronde ze. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlderChoice.one':
    '1 item ({type}) houdt het oude adres. Dit gegevenstype wordt pas weer gekopieerd als iemand {type} blijven kopiëren kiest op de pagina Afronden. Tot dan wijzigt geen ronde het. Het telt niet als overeenkomend.',
  'verify.issue.addressNotCompared':
    'Elk item ({type}) uit de steekproef wacht op een adreswijziging, dus is er niets vergeleken, en dat houdt de overstap tegen. Verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressNotComparedPress':
    'Elk item ({type}) uit de steekproef wacht op een adreswijziging, dus is er niets vergeleken, en dat houdt de overstap tegen. Druk op de pagina van de migratie op De nieuwe adressen hier ook toepassen en verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressNotComparedEnded':
    'Elk item ({type}) uit de steekproef houdt een oud adres, dus is er niets vergeleken. Dit gegevenstype is beëindigd, dus geen ronde wijzigt ze nog. Kies eerst {type} blijven kopiëren op de pagina Afronden, dan De nieuwe adressen hier ook toepassen op de pagina van de migratie, en verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressNotComparedChoice':
    'Elk item ({type}) uit de steekproef houdt een oud adres, dus is er niets vergeleken. Dit gegevenstype wordt pas weer gekopieerd als iemand {type} blijven kopiëren kiest op de pagina Afronden. Kies dat eerst, dan De nieuwe adressen hier ook toepassen op de pagina van de migratie, en verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressUnguarded':
    '{n} items ({type}) houden het oude adres. De nieuwe aanbieder biedt geen veilige manier om ze bij te werken. Ze zijn gecontroleerd zoals ze zijn gekopieerd en houden de overstap niet tegen.',
  'verify.issue.addressUnguarded.one':
    '1 item ({type}) houdt het oude adres. De nieuwe aanbieder biedt geen veilige manier om het bij te werken. Het is gecontroleerd zoals het is gekopieerd en houdt de overstap niet tegen.',
  'verify.issue.addressLeft':
    '{n} items ({type}) zijn na de overstap in uw oude account gewijzigd en worden niet bijgewerkt. Ze zijn gecontroleerd zoals ze zijn gekopieerd en houden niets tegen.',
  'verify.issue.addressLeft.one':
    '1 item ({type}) is na de overstap in uw oude account gewijzigd en wordt niet bijgewerkt. Het is gecontroleerd zoals het is gekopieerd en houdt niets tegen.',
  'verify.verdict.PASS': 'Geslaagd',
  'verify.verdict.WARN': 'Geslaagd, met waarschuwingen',
  'verify.verdict.FAIL': 'Niet geslaagd',
  'verify.verdict.SKIPPED': 'Niet geverifieerd',
  'verify.verdict.NOT_VERIFIABLE': 'Niet te verifiëren',
  'verify.help.PASS': 'De aantallen kwamen overeen en de gecontroleerde inhoud was gelijk.',
  'verify.help.WARN':
    'Afwijkingen binnen de tolerantie. Beoordeel de problemen voordat u verdergaat.',
  'verify.help.FAIL':
    'Er ontbreken items in het nieuwe account, of gecontroleerde inhoud kwam niet overeen.',
  'verify.help.SKIPPED':
    'Uitgeschakeld of gestopt, of er was niets te controleren. Het blokkeert de overstap niet.',
  'verify.help.NOT_VERIFIABLE':
    'Ingeschakeld, maar de controle kon niet worden uitgevoerd (kon niet lezen); blokkeert de overstap.',
};
