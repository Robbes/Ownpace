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
  'verify.durationHint': 'Reads the whole destination — on large content this takes minutes.',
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
  'verify.th.source': 'On the old system',
  'verify.th.target': 'On the new system',
  'verify.th.missing': 'Missing',
  'verify.th.sample': 'Content sample',
  'verify.th.bytes': 'Size on the new system',
  'verify.matched': 'matched',
  'verify.differed': 'differed',
  'verify.notComparable': 'not comparable',
  'verify.notMeasured': 'not measured',
  'verify.notMeasured.help': 'The new system gives no size, so the size was not compared.',
  'verify.issues': 'Issues',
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
    'The {type} folder is gone from the new system, so the copies in it are missing. Restore it (on Nextcloud: Deleted files), then check again.',
  'verify.issue.targetUnread':
    'The new system did not answer for {type}, so it could not be checked. Look at the account on the Accounts page, then check again.',
  'verify.issue.missing':
    '{n} {type} items are on the old system but not on the new one. Let another pass run, then check again.',
  'verify.issue.checksum': '{n} sampled {type} items differ from the original. Confirmed shows which.',
  // Counted by the old account itself (Gmail's All Mail, the owner,
  // 2026-11-24): what it held before the last completed pass started, and no
  // pass copied. And past the switch, when it can no longer be asked, the
  // count is our own record, said beside the verdict.
  'verify.issue.neverCopied':
    '{n} {type} items in your old account were never copied, although they arrived before the last completed pass. Let another pass run, then check again.',
  'verify.issue.ownRecord':
    'Your old account could not be asked how many {type} items it holds: it may be deleted, or our access withdrawn. So this check counts against our own record of what was copied.',
  // A new address (workplan 0168, S2 and S11 of the reviews): copies a change
  // of the address table waits for, which never count as a match. Past a data
  // type's switch the change waits for a person's press, never for a pass.
  'verify.issue.addressOlder':
    '{n} {type} items wait for an address change, which the next pass makes. None of them counts as a match.',
  'verify.issue.addressOlderPress':
    '{n} {type} items wait for an address change. Past the switch it is made only when somebody presses Apply the new addresses here too, on the migration’s page. None of them counts as a match.',
  // Ended: no pass runs for it, so a press alone changes nothing (2026-12-23).
  'verify.issue.addressOlderEnded':
    '{n} {type} items keep the old address: this data type has ended, so no pass changes them. To change them, choose Keep migrating {type} on the Finish page first. None of them counts as a match.',
  // Its grace period is over and nobody chose: no pass runs for it either (2026-12-24).
  'verify.issue.addressOlderChoice':
    '{n} {type} items keep the old address: this data type migrates again only once somebody chooses Keep migrating {type} on the Finish page, so until then no pass changes them. None of them counts as a match.',
  'verify.issue.addressNotCompared':
    'Every sampled {type} item waits for an address change, so nothing was compared, and that blocks the switch. Check again after the next pass.',
  'verify.issue.addressNotComparedPress':
    'Every sampled {type} item waits for an address change, so nothing was compared, and that blocks the switch. Press Apply the new addresses here too on the migration’s page, then check again after the next pass.',
  'verify.issue.addressNotComparedEnded':
    'Every sampled {type} item keeps an old address, so nothing was compared. This data type has ended, so no pass changes them. Choose Keep migrating {type} on the Finish page first, then Apply the new addresses here too on the migration’s page, and check again after the next pass.',
  'verify.issue.addressNotComparedChoice':
    'Every sampled {type} item keeps an old address, so nothing was compared. This data type migrates again only once somebody chooses Keep migrating {type} on the Finish page. Choose that first, then Apply the new addresses here too on the migration’s page, and check again after the next pass.',
  // No version to guard the write: no pass and no press changes these
  // (workplan 0168 S1). Checked as copied, and never holding the switch (the
  // owner, 2026-11-23; ADR-0055 decision 5).
  'verify.issue.addressUnguarded':
    '{n} {type} items keep the old address: the new system offers no safe way to update them. They were checked as copied, and do not block the switch.',
  // Changed at the old account after the switch: no press rewrites these
  // (the owner, 2026-11-23; ADR-0055 decision 6).
  'verify.issue.addressLeft':
    '{n} {type} items were changed in your old account after the switch, and are not updated. They were checked as copied, and do not block anything.',
  'verify.verdict.PASS': 'Passed',
  'verify.verdict.WARN': 'Passed, with warnings',
  'verify.verdict.FAIL': 'Did not pass',
  'verify.verdict.SKIPPED': 'Not checked',
  'verify.verdict.NOT_VERIFIABLE': 'Could not be checked',
  'verify.help.PASS': 'Counts matched and the sampled content compared clean.',
  'verify.help.WARN': 'Discrepancies within tolerance. Read the issues before proceeding.',
  'verify.help.FAIL': 'Items are missing on the target, or sampled content did not match.',
  // Three causes answer SKIPPED (`verifyDomain` in core): the data type is
  // switched off, you stopped it, or nothing of it was recorded. The server's
  // own reason stands beside this; the help covers all three.
  'verify.help.SKIPPED':
    'Switched off or stopped, or there was nothing to check. It does not block switching over.',
  'verify.help.NOT_VERIFIABLE':
    'Enabled, but the target cannot be read for it; unchecked, so it blocks cutover.',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'verify.checkedAt': 'Geverifieerd',
  'verify.title': 'Verifieer de migratie',
  'verify.intro':
    'Vergelijkt oud met nieuw en controleert via steekproeven; alleen-lezen, er wordt aan geen kant geschreven.',
  'verify.run': 'Voer de verificatie uit',
  'verify.runAgain': 'Verifieer opnieuw',
  'verify.durationHint':
    'Leest de volledige bestemming — bij grote hoeveelheden duurt dit minuten.',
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
  'verify.th.source': 'Op het oude systeem',
  'verify.th.target': 'Op het nieuwe systeem',
  'verify.th.missing': 'Ontbrekend',
  'verify.th.sample': 'Inhoudssteekproef',
  'verify.th.bytes': 'Grootte op het nieuwe systeem',
  'verify.matched': 'overeenkomend',
  'verify.differed': 'afwijkend',
  'verify.notComparable': 'niet vergelijkbaar',
  'verify.notMeasured': 'niet gemeten',
  'verify.notMeasured.help': 'Het nieuwe systeem geeft geen grootte, dus die is niet vergeleken.',
  'verify.issues': 'Problemen',
  'verify.whatToDo': 'Wat te doen',
  'verify.technical': 'Technische details',
  'verify.meanings': 'Wat de resultaten betekenen',
  'verify.severity.ERROR': 'Probleem',
  'verify.severity.WARNING': 'Waarschuwing',
  'verify.issue.folderMissing':
    'De map voor {type} staat niet meer op het nieuwe systeem, dus de kopieën daarin ontbreken. Zet de map terug (in Nextcloud: Verwijderde bestanden) en verifieer opnieuw.',
  'verify.issue.targetUnread':
    'Het nieuwe systeem gaf geen antwoord voor {type}, dus dit kon niet worden geverifieerd. Bekijk het account op de pagina Accounts en verifieer daarna opnieuw.',
  'verify.issue.missing':
    '{n} items ({type}) staan op het oude systeem maar niet op het nieuwe. Laat nog een ronde lopen en verifieer daarna opnieuw.',
  'verify.issue.checksum':
    '{n} items ({type}) uit de steekproef wijken af van het origineel. Bevestigd laat zien welke.',
  'verify.issue.neverCopied':
    '{n} items ({type}) in uw oude account zijn nooit gekopieerd, hoewel ze binnenkwamen vóór de laatste voltooide ronde. Laat nog een ronde lopen en verifieer daarna opnieuw.',
  'verify.issue.ownRecord':
    'Uw oude account kon niet worden gevraagd hoeveel items ({type}) het bevat: het is misschien verwijderd, of onze toegang is ingetrokken. Deze verificatie telt daarom met wat wij zelf hebben vastgelegd als gekopieerd.',
  'verify.issue.addressOlder':
    '{n} items ({type}) wachten op een adreswijziging, die de volgende ronde doorvoert. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlderPress':
    '{n} items ({type}) wachten op een adreswijziging. Na de overstap gebeurt dat pas als iemand op de pagina van de migratie op De nieuwe adressen hier ook toepassen drukt. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlderEnded':
    '{n} items ({type}) houden het oude adres: dit gegevenstype is beëindigd, dus geen ronde wijzigt ze nog. Wilt u ze wijzigen, kies dan eerst {type} blijven migreren op de pagina Afronden. Geen ervan telt als overeenkomend.',
  'verify.issue.addressOlderChoice':
    '{n} items ({type}) houden het oude adres: dit gegevenstype wordt pas weer gemigreerd als iemand {type} blijven migreren kiest op de pagina Afronden, dus tot dan wijzigt geen ronde ze. Geen ervan telt als overeenkomend.',
  'verify.issue.addressNotCompared':
    'Elk item ({type}) uit de steekproef wacht op een adreswijziging, dus is er niets vergeleken, en dat houdt de overstap tegen. Verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressNotComparedPress':
    'Elk item ({type}) uit de steekproef wacht op een adreswijziging, dus is er niets vergeleken, en dat houdt de overstap tegen. Druk op de pagina van de migratie op De nieuwe adressen hier ook toepassen en verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressNotComparedEnded':
    'Elk item ({type}) uit de steekproef houdt een oud adres, dus is er niets vergeleken. Dit gegevenstype is beëindigd, dus geen ronde wijzigt ze nog. Kies eerst {type} blijven migreren op de pagina Afronden, dan De nieuwe adressen hier ook toepassen op de pagina van de migratie, en verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressNotComparedChoice':
    'Elk item ({type}) uit de steekproef houdt een oud adres, dus is er niets vergeleken. Dit gegevenstype wordt pas weer gemigreerd als iemand {type} blijven migreren kiest op de pagina Afronden. Kies dat eerst, dan De nieuwe adressen hier ook toepassen op de pagina van de migratie, en verifieer opnieuw na de volgende ronde.',
  'verify.issue.addressUnguarded':
    '{n} items ({type}) houden het oude adres: het nieuwe systeem biedt geen veilige manier om ze bij te werken. Ze zijn gecontroleerd zoals ze zijn gekopieerd en houden de overstap niet tegen.',
  'verify.issue.addressLeft':
    '{n} items ({type}) zijn na de overstap in uw oude account gewijzigd en worden niet bijgewerkt. Ze zijn gecontroleerd zoals ze zijn gekopieerd en houden niets tegen.',
  'verify.verdict.PASS': 'Geslaagd',
  'verify.verdict.WARN': 'Geslaagd, met waarschuwingen',
  'verify.verdict.FAIL': 'Niet geslaagd',
  'verify.verdict.SKIPPED': 'Niet geverifieerd',
  'verify.verdict.NOT_VERIFIABLE': 'Kon niet worden geverifieerd',
  'verify.help.PASS': 'De aantallen kwamen overeen en de gecontroleerde inhoud was gelijk.',
  'verify.help.WARN':
    'Afwijkingen binnen de tolerantie. Beoordeel de problemen voordat u verdergaat.',
  'verify.help.FAIL':
    'Er ontbreken items op het doelsysteem, of gecontroleerde inhoud kwam niet overeen.',
  'verify.help.SKIPPED':
    'Uitgeschakeld of gestopt, of er was niets te controleren. Het blokkeert de overstap niet.',
  'verify.help.NOT_VERIFIABLE':
    'Ingeschakeld, maar de controle kon niet worden uitgevoerd (kon niet lezen); blokkeert de overstap.',
};
