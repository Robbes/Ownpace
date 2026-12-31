<!-- Copyright 2026 The Ownpace authors (Apache-2.0) -->
<!-- The tester guide (workplan 0144 T1), in its SHORT form, before the first
     invitation; the full text is written later against the first tester's
     screens (0144 T0). Dutch first; alpha-guide.md is the English
     translation. Keep the six section headings and their ids ({#...}) the
     same in both: a link to a section (0144 T6 (c)'s issue chooser links
     #hulp) leans on the id, not on the heading's words. The three ### headings
     under "Zo begint u" carry ids too: an invitation can link the Google
     steps, and a family member's link has its own part (0176 T15).

     Two sentences of "Als u Google verbindt" are the link page's too, word for
     word (0176 D12 (a)): "Ga daar verder naar Ownpace." and "Zorg dat alles
     wat Ownpace vraagt een vinkje heeft." Change them in both places. The
     page says "kopiëren" for what happens to mail and files, as every
     screen does (0176 D1, 0189 T8), and "verbinden" for an account. The part
     for a family member names acquaintances once, in its last sentence,
     with the glossary's phrase "familie en kennissen" (0176 D19): family
     comes first, and "familielid" stays its word.

     Rendered only when the site is built for the alpha (OWNPACE_STAGE=alpha;
     site/build.mjs, ALPHA_ONLY), outside the nav. [[REQUEST_ACCESS]] is
     filled in by the build with that environment's request page, so this
     file never names an app's address.

     Not a contract: the Alpha conditions (site/legal/alpha.nl.md) bind, and
     this page promises nothing they or the code do not. The owner chose to
     ship one sentence in alpha.21 before the lawyer's read (0176 D19): "Zo
     werkt het voor familie en kennissen die u helpt." Since 2026-12-19 the
     conditions' §1 says the same, under 1.0, before the lawyer too (the
     owner, 2026-12-19: "D: yes and now"): "Alleen particulieren. U doet mee
     als particulier, met uw eigen accounts, of die van familie en kennissen
     die u helpt." Since 2026-12-21 this page's bullet under "Wat de Alpha
     is" says it in the conditions' own words (the owner, 2026-12-21: "align
     the guide with §1."), where it said "Alleen voor huishoudens" and "uw
     gezin". Since 2026-12-23 the bullet on back-ups names both moments a copy
     is made: before an update, and before the key of the stored access is
     replaced (deploy/compose/rotate-secret-key.sh begin). The conditions' §6
     names the update only; whether it follows is the owner's. Where the two
     differ, the conditions apply, as this page's first lines say.

     The target folder is promised for mail, and for files only on a WebDAV
     or Nextcloud destination: only the WebDAV writer applies the folder to
     the files themselves (`ownsTargetFolderPrefix`). The JMAP files writer
     makes the folders under it and writes every file at the account root
     (core/dav-sync.ts, "a named gap"). Widen the sentence when that is fixed.

     FOR THE OWNER (0144 T0), before publishing:
     - Read the Dutch against the real screens of ownpace-live.
     - Spelling: "Alpha", a proper name with a capital, as the conditions
       write it, in this page, the app and the mails alike (the owner,
       2026-10-04, on #1439). The page names the conditions by their title.
     - Left out until proven: Google's own Dutch words on its "app not
       verified" screen (0140 T2 (a)). The page only says that a warning comes,
       why Google warns, and to go on to Ownpace; add the screen's own words
       and buttons when they are seen (0176 T0). "Toegang geblokkeerd" is
       quoted since 2026-12-23: Google's refusal page begins with it, seen on
       2026-09-01 (`google-consent.ts`) for a wrong return address and not for
       the list, which is why the sentence under it says "waarschijnlijk".
       Also the sign-in service's
       screens (registration, the confirmation mail); the number of testers
       (D1 says 10 to 20, the
       conditions "een kleine groep"); the paragraph on phones and screen
       readers (0145 T9 (a), written after 0145 T10's walk on two phones).
     - Linked since 2026-12-24, under "Wat experimenteel is": the page that
       names what is experimental (0144 T2, site/limitations.mjs). It never
       links back: a visitor reaches it, and this page is for testers. -->

# Handleiding voor de Alpha

Deze pagina is voor wie is uitgenodigd voor de Alpha van Ownpace. Lees haar voordat u begint.

Deze handleiding is geen contract. Wat geldt, staat in de
[Voorwaarden voor de Alpha](./alpha.html). Zegt deze pagina iets anders, dan gelden de
voorwaarden.

## Wat de Alpha is {#wat-de-alpha-is}

Ownpace kopieert uw e-mail, agenda, contacten en bestanden van uw oude naar uw nieuwe
aanbieder. In de app heet dat een migratie. Wij draaien de dienst voor u.

De Alpha is een proef met die dienst. Een kleine groep doet mee, en iedereen is persoonlijk
uitgenodigd. De Alpha duurt enkele weken.

- **Gratis.** Er wordt niets in rekening gebracht.
- **Alleen particulieren.** U doet mee als particulier, met uw eigen accounts, of die van familie
  en kennissen die u helpt.
- **Geen verplichtingen, aan beide kanten.** U mag op elk moment stoppen. Wij mogen de Alpha
  stoppen of opnieuw laten beginnen. Dat melden wij minstens 7 dagen van tevoren per e-mail. De
  dienst kan haperen.
- **Geen back-ups.** Alleen vlak voor een update maken wij één kopie, of vlak voordat wij de sleutel
  vervangen waarmee wij uw toegangsgegevens versleutelen. Wij bewaren deze tot de update succesvol is
  doorgevoerd, en nooit langer dan 7 dagen. Gaan de gegevens van de dienst verloren? Dan verbindt u uw
  accounts opnieuw en zet u uw migraties opnieuw op. Wat al bij uw nieuwe aanbieder staat, blijft
  daar.
- **Na de Alpha** gaat de dienst door, onder nieuwe voorwaarden.

## Voordat u begint {#voordat-u-begint}

- **Google-adressen eerst.** Wilt u een Google-account verbinden? Mail dan eerst elk Google-adres
  naar [support@ownpace.eu](mailto:support@ownpace.eu), ook dat van een familielid. Wacht op ons
  antwoord. Wij zetten het adres bij Google op de lijst van testgebruikers. Zonder die stap laat
  Google de verbinding niet toe. Kwam u binnen met een code, en zei u daar dat uw e-mailadres een
  Google-account is waar u weg wilt? Dan hoeft u dat adres niet te mailen. Wij zetten het op de
  lijst, en schrijven u als dat is gebeurd.
- **Houd uw oude account tot u hebt gecontroleerd wat er is aangekomen.** Ownpace leest alleen
  uit uw oude account. Het wijzigt en verwijdert daar niets.
- **Begin met een leeg account.** Dat is het makkelijkst: een nieuwe, lege mailbox, agenda,
  adresboek en map bij uw nieuwe aanbieder. Waarom? Staat er bij uw nieuwe aanbieder al iets dat
  ook in uw oude account staat? Dan laat Ownpace dat met rust. Verandert het later in uw oude
  account, dan neemt Ownpace dat niet mee. Staat een e-mail bij uw nieuwe aanbieder al in een
  andere map, dan kan hij dubbel binnenkomen.
- **Is uw nieuwe account niet leeg?** Kies dan een eigen map voor de kopieën. Uw e-mail komt dan
  onder die map. Dat doet u in stap 5 hieronder, bij *Waar gaat het naartoe?*: open onder *Waar de
  kopieën komen* de keuze *In een eigen map zetten*, en vul daar *Map* in. Bestanden komen alleen in
  zo'n map als ze naar *WebDAV* of *Nextcloud* gaan. Twijfelt u? Vraag het ons eerst.
- **Prullenbak en spam blijven achter.** Ownpace kopieert de e-mail in die twee mappen niet. Zit er
  een bericht tussen dat u wilt houden? Verplaats het dan eerst in uw oude account naar een andere
  map.
- **Open links in een browser** zoals Firefox, Safari of Chrome, niet in een chat- of mailapp. Opent een
  link toch in zo'n app? Kies daar dan *Openen in browser*.
- **U kiest zelf wat er wordt verwijderd.** Verwijdert u iets in uw oude account? Dan blijft de
  kopie bij uw nieuwe aanbieder staan. Wilt u dat die kopie ook verdwijnt? Open dan bij de
  migratie de pagina *Verwijderingen*, en kies per verwijdering: *Verwijder het hier ook*, en
  bevestig, of *Behoud de kopie*. U hoeft daarvoor eerst niets aan te zetten. Ownpace verwijdert
  alleen een kopie die het zelf schreef. Is een bestand, agenda-item of contact bij uw nieuwe
  aanbieder gewijzigd? Dan verwijdert het dat niet. Bij e-mail controleert het dat niet. Op
  dezelfde pagina staat een knop die standaard uit staat: *Automatisch verwijderen
  inschakelen*. Die ruimt de oude kopie op van een bestand dat u in uw oude account verplaatste.
  U kiest dan niet per bestand. Na de overstap verwijdert Ownpace op geen van beide manieren nog
  iets: uw oude account bepaalt dan niet meer wat er bestaat.

## Zo begint u {#zo-begint-u}

1. Vraag toegang aan op de pagina [Toegang aanvragen]([[REQUEST_ACCESS]]), met het e-mailadres
   waarmee u zich wilt aanmelden.
2. Wij zetten uw toegang klaar, en u krijgt de e-mail *Ownpace — uw toegang staat klaar*.
3. Ga naar het adres achter *Meld u hier aan* in die e-mail. Meld u daar aan met hetzelfde
   e-mailadres. Hebt u nog geen account? Maak er dan een aan, en vul de code in die u per e-mail
   krijgt.
4. Aanvaard de Voorwaarden voor de Alpha, de [privacyverklaring](./privacy.html) en de
   [servicevoorwaarden](./voorwaarden.html), met *Allemaal aanvaarden*.
5. Kies bij *Migraties* voor *Migratie starten*. De app vraagt stap voor stap wat er mee moet en
   waarheen, en verbindt uw accounts. Verbindt u een Google-account? Doe dat pas als wij hebben
   gemeld dat uw adres op de lijst staat. Meld u aan met het account dat u hebt ingevuld. Meldt een
   ander account zich aan? Dan wordt er niets opgeslagen, en zegt de app welk account het was.
6. Lees het laatste scherm, *Controleren, dan starten*. Daar staat wat er achterblijft, hoe groot
   een bestand mag zijn, en hoeveel migraties u tegelijk kunt hebben. Er wordt niets gekopieerd
   voordat u op *Starten* drukt.
7. Is alles één keer gekopieerd? Kies dan bij de migratie *Verificatie*, en dan *Voer de
   verificatie uit*. Die vergelijkt oud met nieuw, en verandert aan geen van beide iets.

### Als u Google verbindt {#google-koppelen}

Google toont eerst een waarschuwing. Google heeft Ownpace nog niet gecontroleerd. Daarom
waarschuwt Google, en dat is terecht. Ga daar verder naar Ownpace. Zorg dat alles wat Ownpace
vraagt een vinkje heeft. Voor e-mail, agenda's en contacten beschrijft Google een ruimere
toestemming dan Ownpace gebruikt. Ownpace leest alleen; het wijzigt en verwijdert niets in uw
account.

Meldt Google *Toegang geblokkeerd*? Dan staat uw adres waarschijnlijk nog niet op de lijst van
testgebruikers bij Google: mail het naar [support@ownpace.eu](mailto:support@ownpace.eu), en
probeer het opnieuw na ons antwoord.

### Als een familielid een link krijgt {#familielid-link}

Is het account van een familielid? Vraag dan niet om het wachtwoord. U maakt een link, en uw
familielid geeft zelf toestemming.

1. **Vertel het eerst zelf.** Bel, of zeg het als u elkaar ziet: er komt een link van u, en
   waarvoor die is. De pagina vraagt uw familielid of u dat hebt gedaan. Is het antwoord nee, dan
   wacht de pagina.
2. **Maak de link.** Open de persoon bij *Migraties* en kies *Link maken*. Kies hoe de
   pagina uw familielid aanspreekt: Nederlands met *u*, Nederlands met *je*, of Engels. Vink aan
   dat u het hebt verteld. Bij de link hoort een bericht, dat u mag aanpassen. Stuur ze zelf,
   zoals u die persoon altijd bereikt. Wij sturen ze nooit.
3. **Doe de stap bij Google het liefst samen:** aan de telefoon, of aan tafel. Uw familielid typt
   het eigen wachtwoord zelf. U hoeft het niet te weten, en u vraagt er niet om. Aan tafel helpt
   papier: *Een vel voor … afdrukken* opent alles wat de link zegt op één pagina.
4. **Laat Google de verbinding niet toe?** Dan staat het adres nog niet op de lijst van Google.
   Mail het ons, en wacht op ons antwoord. Daarna opent uw familielid de link opnieuw.

De pagina toont uw familielid uw naam en uw nummer, zodat uw familielid kan nagaan dat de link
van u is. Vul uw naam en nummer in bij *Team*. Hebt u geen eigen
nummer ingevuld, dan toont de pagina dat van uw organisatie, als die er een heeft, en zegt van wie
het is.

Daarna is dezelfde link de eigen pagina van uw familielid. Daar staat hoe ver het kopiëren is.
Daar kan uw familielid het ook stoppen.

Zo werkt het voor familie en kennissen die u helpt.

### Als Google opnieuw vraagt {#google-opnieuw}

Zolang de app van Ownpace bij Google in de testfase staat, stopt een verbinding met Google na
ongeveer zeven dagen. Stopt daardoor een migratie? Dan krijgt u een e-mail. Ga naar *Accounts*.
Kies bij dat account *Opnieuw verbinden*, en dan *Verbinden met Google*. Meld u aan met datzelfde
account. De migratie gaat verder waar ze stopte. Er gaat niets verloren.

Is het het account van een familielid? Dan vraagt de eigen link van die persoon opnieuw om dat
account. Vertel die persoon dat de link weer open moet, en dat aanmelden daar kan. Vraagt de link
er niet om? Maak dan een nieuwe link voor die persoon, en vertel het weer eerst.

## Wat experimenteel is {#wat-experimenteel-is}

Sommige accounts en gegevenssoorten hebben in de app het label *Experimenteel*. Dat betekent:
gebouwd, maar nog niet gebruikt met een echt account van die soort. Houd dan uw oude account
zeker aan, en controleer wat er aankomt. Twijfelt u? Vraag het ons voordat u het account
verbindt.

Welke dat zijn, wat (nog) niet mee kan, en wat verder goed is om te weten, staat op de pagina
[Bekende beperkingen](./bekende-beperkingen.html).

## Hulp {#hulp}

Wij helpen u persoonlijk.

- **In de app.** Staat *Een probleem melden* in het menu? Gebruik dat dan. Wij antwoorden per
  e-mail.
- **Per e-mail.** Mail naar [support@ownpace.eu](mailto:support@ownpace.eu), ook als u nog niet
  bent aangemeld.
- **Wat u ons vertelt.** Noem de pagina, wat u deed, en het versienummer onderaan het menu of de
  pagina.
- **Stuur nooit** een wachtwoord of een andere inlogcode, of de inhoud van uw e-mail of
  bestanden.
- **Niet via GitHub.** Meld daar geen probleem. GitHub is voor ontwikkelaars, en iedereen kan het
  lezen.
- **Handleidingen** per aanbieder staan in de app onder *Hulp*.

## Stoppen {#stoppen}

U mag op elk moment stoppen.

- **Sluit uw account zelf.** Dat kan in de app, onderaan de pagina *Team*, onder *Organisatie
  sluiten*. De eigenaar van de organisatie kan dat doen. Kies wanneer uw gegevens worden gewist:
  meteen, of na 7, 30 of 90 dagen. De pagina noemt daarna de datum. Tot die datum kunt u de
  organisatie op dezelfde pagina heropenen, tenzij u meteen koos.
- **Of vraag het ons,** per e-mail of met *Een probleem melden*, en noem wanneer uw gegevens
  moeten worden gewist. Wij sluiten uw account binnen 7 dagen, en noemen u de datum.
- **Wat blijft.** De kopieën bij uw nieuwe aanbieder, en uw oude account.
- **Wat u zelf intrekt.** Toegang die u zelf bij een aanbieder maakte, zoals een app-wachtwoord
  of de toestemming bij Microsoft of Dropbox. Wij zeggen u welke.
- **Wat wij wissen.** Uw Ownpace-inlogaccount en uw aanvraag voor toegang. Uw Google-adres, en
  dat van een familielid, halen wij van de lijst van testgebruikers.
