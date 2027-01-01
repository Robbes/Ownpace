// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * What a migration did, confirmed item by item.
 *
 * One area of the dictionary (`../strings.ts`), English and Dutch in one
 * file, the Dutch in the English order. `nl` is typed against `en`, so a
 * key missing from either is a typecheck failure here.
 */

export const en = {
  'confirmed.toReport': 'What happened: the report',
  'receipt.queued': 'Removal requested. We check again that it is safe before anything is removed.',
  'receipt.applied.binned':
    'Removed. It is in the new account’s bin, and you may still be able to get it back there.',
  'receipt.applied.deleted': 'Removed for good. Ownpace cannot bring it back.',
  'receipt.applied.unknown': 'Removed. How final the removal was is not recorded on the receipt.',
  'receipt.failedPrefix': 'The removal failed:',
  // The confirmed list (workplan 0117 T2, D10) — the page somebody deletes
  // their originals on the strength of. The state words are deliberately not
  // a scale: see `confirmed-list.ts`, which argues they are different
  // questions, and a list that renders any two of them alike is a list
  // somebody empties the wrong folder on.
  'confirmed.title': 'What can the new provider confirm?',
  // READ BACK, never "the check": that is Verify's (GLOSSARY.md). This
  // page's pass reads each item back from the destination.
  'confirmed.intro': 'Reads each item back from the new account and says what was actually compared.',
  'confirmed.check': 'Read everything back',
  'confirmed.export': 'Download the full list',
  // For an account that the person being migrated connected themselves: counted
  // and never named to the organisation (ADR-0035 decision 5; the owner,
  // 2026-12-24).
  'confirmed.withheld':
    'Item names are not shown: the person connected this account themselves, and the names say what messages and files they have. Below, for each type, is how many items have which result.',
  'confirmed.export.counts': 'Download the counts',
  'confirmed.durationHint':
    'Reads the new account item by item. On a large account this takes hours; you can close this page meanwhile.',
  'confirmed.applianceScope': 'On this appliance, reading back covers every configured migration.',
  'confirmed.joined': 'A read-back was already running; this joined it.',
  'confirmed.loading': 'Reading the list…',
  'confirmed.couldNotRead': 'The list could not be read.',
  'confirmed.neverRun': 'Nothing has been read back yet, so nothing is confirmed.',
  'confirmed.running': 'Reading back since',
  'confirmed.checkedAt': 'Read back',
  'confirmed.passFailed': 'Reading back stopped at',
  'confirmed.passStopped.closed': 'This organisation was closed, so reading back stopped at',
  'confirmed.passStopped.withdrawn':
    'The person being migrated withdrew their permission, so reading back stopped at',
  // Its process was killed (an update of ours, no memory left), so nobody saw
  // it end: the moment after this is when it began (2026-12-23).
  'confirmed.passStopped.cutOff':
    'Reading back was cut off before it was done. What was read back is kept. Press Read everything back to start again. It began at',
  'confirmed.paused': 'Only part of the account was read back:',
  'confirmed.nothingYet': 'This migration has no items yet.',
  'confirmed.allVerified': 'Every item was re-read and matched. Nothing needs your attention.',
  'confirmed.headline.of': 'of',
  // WHAT THE NUMBER COUNTS, not where the items are (owner, 2026-09-17). It
  // read "items are in your new home, verified by hash" — two claims in one
  // sentence, and the first was wrong whenever the second was: six thousand of
  // the owner's items WERE in his new home, as copies he already had, and the
  // page led with a nought. The headline is the claim now, and
  // `confirmed.breakdown` below says where everything else stands. It says
  // READ BACK AND MATCH, not "by hash" (the owner, 2026-10-18): the count
  // holds calendar and contact rows, which match by fingerprint; how each row
  // was compared is the Compared column's, row by row.
  'confirmed.headline.rest': 'items in your new account were read back and match.',
  'confirmed.breakdown': 'The rest of the account:',
  // READ BACK, not verified: the pass has walked this many items, of which
  // the headline above claims only the ones the target confirmed. Two numbers
  // that differ on purpose, and a reader who is told which is which.
  'confirmed.checked.of': 'of',
  'confirmed.checked.rest': 'read back so far',
  'confirmed.truncated.a': 'Showing the first',
  'confirmed.truncated.b': 'rows. The download has every one of them.',
  'confirmed.noKey': 'name not recorded',
  'confirmed.noKey.help': 'Not yet; a later pass fills it in.',
  'confirmed.col.domain': 'Type',
  'confirmed.col.collection': 'Where',
  'confirmed.col.item': 'Item',
  'confirmed.col.state': 'Result',
  'confirmed.col.claim': 'Compared',
  'confirmed.col.when': 'Read back',
  'confirmed.col.items': 'Items',
  'confirmed.state.verified': 'Verified',
  'confirmed.state.differs': 'Differs',
  'confirmed.state.present': 'Present',
  'confirmed.state.yours': 'Yours already',
  'confirmed.state.missing': 'Missing',
  'confirmed.state.neverPlaced': 'Never placed',
  'confirmed.state.nameTaken': 'Name taken',
  'confirmed.state.removed': 'Removed',
  'confirmed.state.unchecked': 'Not checked',
  'confirmed.help.verified': 'Re-read from the new account and it matched what we wrote.',
  'confirmed.help.differs': 'Re-read from the new account and it did not match. Worth looking at.',
  'confirmed.help.present':
    'It is there, but nothing comparable could be computed. Not a failure.',
  'confirmed.help.yours': 'Your own copy was already there, so we never wrote these bytes.',
  'confirmed.help.missing':
    'We placed it and the re-read cannot find it. Keep your original.',
  'confirmed.help.neverPlaced':
    'It was never copied. It was skipped, it failed, or it was left behind by choice.',
  // It read *Yours already*, and somebody who then emptied the old account had lost the file (the owner, 2027-01-01).
  'confirmed.help.nameTaken':
    'Not copied. The new account has another file with this name, or another version of it, and we left that alone. While this migration runs you can give that one another name. Then this one is copied in the next pass.',
  'confirmed.help.removed':
    'We removed our own copy, on a decision recorded at the time.',
  // Two reasons, and the first is the ordinary one: a document that changed is
  // copied again, and an answer about the copy before says nothing about it
  // (2026-12-24).
  'confirmed.help.unchecked':
    'Not read back since it was last copied, or the new provider could not be asked. Nothing is known either way.',
  'confirmed.claim.byteHash': 'by hash',
  'confirmed.claim.fingerprint': 'by fingerprint',
  'confirmed.claim.containerParts': "by the document's parts",
  'confirmed.claim.none': 'not compared',
  // The fold under the list that says what each result word means, for a
  // reader with no mouse to hover them.
  'confirmed.legend': 'What the results mean',
} as const;

export const nl: Record<keyof typeof en, string> = {
  'confirmed.toReport': 'Wat er is gebeurd: het rapport',
  'receipt.queued':
    'Verwijderen aangevraagd. We controleren nog een keer of het veilig is voordat er iets wordt verwijderd.',
  'receipt.applied.binned':
    'Verwijderd. Het staat in de prullenbak van het nieuwe account, en mogelijk kunt u het daar nog terughalen.',
  'receipt.applied.deleted': 'Definitief verwijderd. Ownpace kan het niet terughalen.',
  'receipt.applied.unknown':
    'Verwijderd. Hoe definitief de verwijdering was, is (hier) onbekend.',
  'receipt.failedPrefix': 'Het verwijderen is mislukt:',
  // Zie de Engelse blok-opmerking: de toestandswoorden zijn geen schaal.
  'confirmed.title': 'Wat kan de nieuwe aanbieder bevestigen?',
  'confirmed.intro': 'Leest elk item terug uit het nieuwe account en zegt wat er precies is vergeleken.',
  'confirmed.check': 'Alles teruglezen',
  'confirmed.export': 'Download de volledige lijst',
  'confirmed.withheld':
    'Namen van items worden niet getoond: de persoon heeft dit account zelf verbonden, en de namen zeggen welke berichten en bestanden die persoon heeft. Hieronder staat per type hoeveel items welk resultaat hebben.',
  'confirmed.export.counts': 'Download de aantallen',
  'confirmed.durationHint':
    'Leest het nieuwe account item voor item. Bij een groot account duurt dit uren; u kunt deze pagina intussen sluiten.',
  'confirmed.applianceScope':
    'Op deze appliance omvat het teruglezen elke geconfigureerde migratie.',
  'confirmed.joined': 'Er liep al een terugleesronde; deze is daarin opgenomen.',
  'confirmed.loading': 'Bezig met lezen…',
  'confirmed.couldNotRead': 'De lijst kon niet worden gelezen.',
  'confirmed.neverRun': 'Er is nog niets teruggelezen, dus niets is bevestigd.',
  'confirmed.running': 'Bezig met teruglezen sinds',
  'confirmed.checkedAt': 'Teruggelezen',
  'confirmed.passFailed': 'Het teruglezen stopte om',
  'confirmed.passStopped.closed': 'Deze organisatie is gesloten, dus het teruglezen stopte om',
  'confirmed.passStopped.withdrawn':
    'De persoon van wie het account is, heeft de toegang ingetrokken, dus het teruglezen stopte om',
  'confirmed.passStopped.cutOff':
    'Het teruglezen is afgebroken voordat alles was teruggelezen. Wat al is teruggelezen, blijft staan. Druk op Alles teruglezen om opnieuw te beginnen. Het begon om',
  'confirmed.paused': 'Slechts een deel van het account is teruggelezen:',
  'confirmed.nothingYet': 'Deze migratie heeft nog geen items.',
  'confirmed.allVerified': 'Elk item is teruggelezen en kwam overeen. Niets vraagt uw aandacht.',
  'confirmed.headline.of': 'van de',
  'confirmed.headline.rest': 'items in uw nieuwe account zijn teruggelezen en komen overeen.',
  'confirmed.breakdown': 'De rest van het account:',
  'confirmed.checked.of': 'van de',
  'confirmed.checked.rest': 'tot nu toe teruggelezen',
  'confirmed.truncated.a': 'De eerste',
  'confirmed.truncated.b': 'rijen worden getoond. De download bevat ze allemaal.',
  'confirmed.noKey': 'naam niet vastgelegd',
  'confirmed.noKey.help': 'Nog niet; een volgende ronde vult hem aan.',
  'confirmed.col.domain': 'Type',
  'confirmed.col.collection': 'Waar',
  'confirmed.col.item': 'Item',
  'confirmed.col.state': 'Resultaat',
  'confirmed.col.claim': 'Vergeleken',
  'confirmed.col.when': 'Teruggelezen',
  'confirmed.col.items': 'Items',
  'confirmed.state.verified': 'Geverifieerd',
  'confirmed.state.differs': 'Wijkt af',
  'confirmed.state.present': 'Aanwezig',
  'confirmed.state.yours': 'Al van u',
  'confirmed.state.missing': 'Ontbreekt',
  'confirmed.state.neverPlaced': 'Nooit geplaatst',
  'confirmed.state.nameTaken': 'Naam bezet',
  'confirmed.state.removed': 'Verwijderd',
  'confirmed.state.unchecked': 'Niet gecontroleerd',
  'confirmed.help.verified':
    'Teruggelezen uit het nieuwe account en kwam overeen met wat wij al opgeslagen hadden.',
  'confirmed.help.differs': 'Teruggelezen uit het nieuwe account en kwam niet overeen. Bekijk dit.',
  'confirmed.help.present':
    'Aangetroffen, maar er viel niets vergelijkbaars te berekenen. Geen fout.',
  'confirmed.help.yours': 'Uw eigen kopie was aangetroffen, niet door Ownpace via deze migratie geplaatst.',
  // Says only what reading back found, never that the item is gone: a file
  // moved or renamed at the destination reads as missing too (0006 §X and §AB,
  // RSK-01 F2; the owner's Dutch, 2026-12-01).
  'confirmed.help.missing':
    'Wij hebben het geplaatst, maar bij het teruglezen is het niet gevonden. Bewaar uw origineel.',
  'confirmed.help.neverPlaced':
    'Het is nooit gekopieerd. Het is overgeslagen, mislukt of bewust achtergelaten.',
  'confirmed.help.nameTaken':
    'Niet gekopieerd. In het nieuwe account staat een ander bestand met deze naam, of een andere versie ervan, en daar zijn wij van afgebleven. Zolang deze migratie loopt, kunt u dat een andere naam geven. Dan komt dit in de volgende ronde mee.',
  'confirmed.help.removed':
    'Wij verwijderden onze eigen kopie, op een destijds vastgelegd besluit.',
  'confirmed.help.unchecked':
    'Niet teruggelezen sinds het voor het laatst is gekopieerd, of de nieuwe aanbieder kon niet worden bevraagd. Er is niets over bekend.',
  'confirmed.claim.byteHash': 'via hash',
  'confirmed.claim.fingerprint': 'via digitale vingerafdruk',
  'confirmed.claim.containerParts': 'via stukjes van het document',
  'confirmed.claim.none': 'niet vergeleken',
  'confirmed.legend': 'Wat de resultaten betekenen',
};
