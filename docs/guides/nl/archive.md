# Exportarchief — een Google Takeout of een Apple-export

Wilt u de foto's van Google meenemen? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest, ook over de export van Apple.

## Wat u nodig hebt {#before}

Google Foto's verbindt u niet. Google laat andere apps alleen de foto's lezen die ze zelf uploadden. Wel maakt Google een kopie voor uzelf, een Takeout. Die leest Ownpace.

- Het Google-account met de foto's.
- Een nieuw account met bestanden: een Nextcloud, of een account via WebDAV.
- Daar ruimte voor de export zelf, naast de foto's.
- Een paar dagen geduld.

Een wachtwoord geeft u ons hiervoor niet.

## Wat u aanklikt {#press}

1. Druk op **Migratie starten**, en vink **Google** aan.
2. Vink bij **Wat wilt u migreren?** **Foto's: uit een Takeout-export** aan.
3. Kies bij **Waar gaat het naartoe?** het account voor de foto's.
4. Rond de stappen af. De migratie wacht nu op de export.
5. Is de export binnen? Zet de zip-bestanden in de map Takeout, bovenaan in de bestanden van dat account.
6. Open de migratie en druk op **Controleer en start**.

Die telt eerst wat er in de export zit, voordat er iets wordt gekopieerd.

## Wat u bij Google ziet {#at-the-provider}

U vraagt de export aan op takeout.google.com. De knoppen staan hier in het Engels.

1. Druk op **Deselect all**, en vink alleen **Google Photos** aan.
2. Druk op **All photo albums included**, en vink **Trash** uit.
3. Kies **Export once**, en de grootste bestandsgrootte.
4. Druk op **Create export**.

Google mailt u als de export klaar is. Dat duurt minuten tot dagen. Download hem meteen, want de link verloopt. [Aanvragen](#takeout-request) zegt meer.

## Als het niet lukt {#if-it-fails}

- De link in de mail is verlopen. Vraag de export opnieuw aan.
- De download is een tgz-bestand. Ownpace leest zip. Vraag Google om zip.
- Er ontbreekt een deel. Ownpace zegt welk, en kopieert dan niets. Ontbreekt het laatste deel, dan ziet Ownpace dat niet. Tel de bestanden dus na tegen de downloadpagina van Google.
- Er staan twee exports in de map. Dat wordt geweigerd.
- Het aantal is hoger dan in Google Foto's. [Wat er meegaat](#what-moves) zegt waarom.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

Er is niets in te trekken. Ownpace meldde zich nergens voor u aan. Het leest de export alleen, en bewaart er geen kopie van.

De zip-bestanden blijven staan waar u ze neerzette. Ze zijn een volledige, onversleutelde kopie van uw foto's. Verwijder ze zelf, als u zeker weet dat alles is aangekomen.

## Verbinden {#connect}

Sommige van uw gegevens kunt u niet migreren door een account te verbinden, omdat het bedrijf dat ze bewaart geen enkele manier biedt waarop een ander programma ze kan lezen. **Google Foto's** en **iCloud Drive** zijn de twee die het meest uitmaken: er is geen sleutel die u ons kunt geven om ze te openen.

Wat beide bedrijven wel bieden, is een kopie voor **uzelf**. U vraagt erom, zij maken een download klaar, en een paar dagen later hebt u uw foto's en bestanden als gewone bestanden. Deze handleiding gaat over het krijgen van die download, over hoe u ons ernaar wijst, en over wat er gebeurt als u hem migreert.

Een export is een **momentopname**. Hij bevat alles tot de dag waarop hij werd klaargemaakt en niets daarna, en dat is goed om te weten voordat u begint: maak de export als u klaar bent om te migreren, niet maanden van tevoren.

Wij hebben twee dingen van u nodig, en geen van beide is een wachtwoord:

- **Welke export**: Google Takeout, of Apple Data & Privacy. Daaraan zien wij hoe we hem moeten lezen: de twee zijn vanbinnen heel anders ingedeeld, en aan de bestanden zelf is het niet te zien.
- **Waar het archief staat**: de `.zip` die u downloadde, de map waarin u de delen zette, of de map waarin u hem uitpakte. Een download in meerdere delen: een van de delen, of de map waarin ze staan, en wij lezen ze allemaal. Die map mag in de Nextcloud- of WebDAV-bestanden staan waar u naartoe migreert: zie [Uw export in uw eigen Nextcloud](#own-nextcloud).

Meer is het niet. Wij melden ons hiervoor nergens namens u aan, dus er is geen account om te verbinden en achteraf niets om in te trekken.

De sites van Google en Apple tonen hun knoppen in de taal van uw account; hieronder staan ze met hun Engelse namen.

### Google Takeout {#google-takeout}

#### Aanvragen {#takeout-request}

1. Ga naar **takeout.google.com** en meld u aan.
2. Druk op **Deselect all**, en vink dan alleen **Google Photos** aan. Alles aanvinken geeft een veel grotere download, die veel langer duurt om klaar te maken, en de rest lezen wij niet.
3. Druk, nog binnen Google Photos, op **All photo albums included** en **vink Trash uit**. Daar staan de foto's die u verwijderde, en Google zet ze in de export zoals elk ander album. Deze lijst staat in het Engels, ook als de rest van Takeout in uw taal is.
4. Druk op **Next step**.
5. Kies hoe de export bij u komt. **Laat hem rechtstreeks naar Google Drive, Dropbox, OneDrive of Box sturen als u er een gebruikt**: het bestand is groot, en een levering in de cloud scheelt tientallen gigabytes downloaden en weer uploaden. Anders mailt Google u een link.
6. Kies **Export once**, tenzij u nog foto's toevoegt en een reeks wilt: Google kan de export **elke twee maanden, een jaar lang** herhalen, wat past bij iemand die geleidelijk overstapt.
7. Kies een bestandsgrootte. **Kies de grootste die uw verbinding aankan.** Google laat u per deel op een downloadknop drukken, dus een export van 45 GB in delen van 1 GB is zesenveertig keer drukken. Voor ons maakt de grootte niets uit: we houden nooit een heel deel in het geheugen, en delen boven 4 GB lezen we net zo als kleinere. Kleinere delen helpen alleen als uw verbinding halverwege een download wegvalt.
8. Druk op **Create export**.

Google doet er daarna tussen een paar minuten en een paar dagen over, afhankelijk van hoeveel u hebt. U krijgt een mail als het klaar is.

#### De link blijft niet eeuwig geldig {#takeout-link}

De link in de mail van Google is beperkt geldig, en de pagina zegt hoe lang wanneer u de export aanvraagt. Verloopt hij, dan moet u van voren af aan opnieuw aanvragen. Download hem dus als de mail binnenkomt, en niet pas als u er tijd voor hebt.

#### Klaarmaken voor ons {#takeout-ready}

Meestal niets: wijs ons de `.zip` aan zoals hij is gedownload, en we lezen hem waar hij staat. Kwam hij als meerdere `.zip`-bestanden, **houd ze dan samen in één map en wijs ons een van de delen aan**: we lezen ze allemaal, en ontbreekt er een deel midden in de reeks, dan zeggen we welk. Een deel dat aan het eind van de reeks ontbreekt, laat geen gat achter dat wij kunnen zien. Vergelijk dus het aantal bestanden dat u hebt met het aantal op de downloadpagina van Google voordat u begint.

Pakt u hem liever uit, pak dan elk deel in dezelfde map uit. U houdt een map over met daarin een map `Takeout`, en daarin één map per Google-dienst die u exporteerde. **Die binnenste map heeft een naam in uw eigen taal**: bij een Nederlands account heet hij `Google Foto_s` en niet `Google Photos`. Kijk er dus niet van op als het niet is wat u verwachtte. We vinden de foto's aan wat er in de mappen staat, niet aan hoe ze heten. Wijs ons de buitenste map aan; beide manieren geven precies hetzelfde resultaat.

### Apple Data & Privacy {#apple-privacy}

**Experimenteel.** iCloud Drive en iCloud-foto's lezen we uit de export van Apple. Dat is gebouwd op de ene export die we hebben geopend, dus wat die export ons niet kon laten zien, staat hieronder, en dat weigeren we liever dan dat we het raden.

#### Voordat u aanvraagt: geavanceerde gegevensbescherming {#apple-adp}

Staat **geavanceerde gegevensbescherming** aan voor uw Apple-account, dan laat Apple iCloud Drive en iCloud-foto's weg uit de export. Apple kan niet exporteren wat het zelf niet kan lezen. Zet geavanceerde gegevensbescherming uit vóór u de export aanvraagt, en weer aan zodra die is gedownload.

Apple zegt dit op twee plaatsen (allebei gelezen op 6 december 2026). De pagina over [een kopie van uw gegevens opvragen](https://support.apple.com/nl-nl/102208) laat gegevens weg die "worden bewaard in een structuur die van begin tot eind is versleuteld en die Apple niet kan ontsleutelen". Het [overzicht van de beveiliging van iCloud-gegevens](https://support.apple.com/en-us/102651) (in het Engels gelezen) noemt iCloud Drive en Foto's end-to-end versleuteld zodra geavanceerde gegevensbescherming aanstaat.

#### Aanvragen {#apple-request}

1. Ga naar **privacy.apple.com** en meld u aan met uw Apple-account.
2. Kies **Request a copy of your data**.
3. Vink aan wat u wilt. Voor het migreren van bestanden en foto's is dat **iCloud Drive files and documents** en **iCloud Photos**.
4. Kies een maximale bestandsgrootte: Apple biedt delen van **1, 2, 5, 10 of 25 GB**. Kies grotere delen, tenzij uw verbinding onbetrouwbaar is.
5. Bevestig. Apple toont een pagina die u bedankt en zegt dat uw gegevens worden klaargemaakt.

Apple zegt dat dit **tot zeven dagen** duurt. In de praktijk hangt het af van hoeveel u hebt: één echte aanvraag, voor een kleine iCloud Drive, duurde **vijf dagen en zes uur** van de vraag tot de mail dat de gegevens klaarstonden.

#### Gebruik de datum die Apple u toont, niet een aantal dagen {#apple-deadline}

Uw aanvraagpagina toont een datum achter **"Available until"**. Die datum is de uiterste datum, het is het enige getal dat voor uw eigen aanvraag zeker klopt, en als hij voorbij is, wordt de kopie verwijderd: dan vraagt u van voren af aan opnieuw aan en wacht u weer een week.

Er wordt vaak een termijn van veertien dagen genoemd, en **die klopte niet bij de ene aanvraag die we echt hebben gevolgd**: daar liep de periode achttien dagen vanaf de vraag. Lees dus uw eigen pagina, schrijf de datum op, en zet een herinnering een paar dagen ervoor.

#### De andere knop van Apple, en waarom die het niet is {#apple-transfer}

Apple biedt ook **"Transfer a copy of your data"**, die uw foto's rechtstreeks naar Google Foto's stuurt. Dat is iets anders: het verplaatst uw gegevens van het ene grote bedrijf naar het andere, en het helpt u niet om te vertrekken. De download is de weg die de bestanden in uw handen legt.

#### Klaarmaken {#apple-ready}

Zet alle delen ongeopend in dezelfde map: de `.zip`-bestanden precies zoals Apple ze leverde. De downloadpagina van Apple toont hoeveel delen u kreeg, en het formulier vraagt **Hoeveel delen gaf Apple u?** Aan de bestanden zelf zien we niet of er een ontbreekt, dus tellen we ze tegen uw antwoord. Vinden we er minder, dan zeggen we hoeveel we vonden en lezen we niets tot de rest er is.

Een export die u al uitpakte, lezen we ook, vanuit zijn map. De delen zijn dan niet te tellen, dus controleer ze eerst zelf.

#### Wat we nog niet hebben gezien {#apple-limits}

- **De datums.** Apples lijst van uw bestanden geeft datums zonder tijdzone, en in de ene export die we openden, lezen ze als Amerikaanse Pacific-tijd. Daarom nemen we de datum van elk bestand uit de `.zip` zelf: een bestand kan een paar uur verschoven zijn, nooit dagen. Apples eigen datums bewaren we ernaast, zoals Apple ze schreef.
- **Meerdere delen.** Hoe Apple een grote export opsplitst, hebben we niet gezien. We lezen elke `.zip` in de map als één export, tellen ze tegen uw antwoord, en weigeren twee verschillende exports in één map.
- **Foto's.** Een export van iCloud-foto's is hier nog niet geopend. We lezen hem zoals Apple hem beschrijft, en weigeren wat niet klopt in plaats van er een deel van te importeren.

#### Eén ding dat Apple weghaalt {#apple-masked}

In de contact- en agendagegevens die Apple exporteert, zijn **e-mailadressen gedeeltelijk verborgen**. Dat raakt uw bestanden en foto's niet, en die zijn het waarvoor een Apple-export gelezen zou worden.

### Vanuit Migratie starten {#from-the-flow}

**Migratie starten** biedt de foto's van Google aan onder de tegel van Google, bij **Wat wilt u migreren?**, als **Foto's: uit een Takeout-export**. Dat vakje staat eerst uit, omdat het iets van u vraagt: u vraagt de export zelf aan.

1. Vink het aan, en vraag de export meteen aan bij Google, zoals [Aanvragen](#takeout-request) beschrijft: het klaarzetten kan een paar dagen duren.
2. Kies bij **Waar gaat het naartoe?** waar de foto's heen gaan: een Nextcloud, of een ander account waarvan de bestanden via WebDAV bereikbaar zijn. De export wordt gelezen uit een map `Takeout` bovenaan in diezelfde bestanden.
3. Rond de stappen af. De migratie van de foto's wordt klaargezet en wacht op de export; de rest start zoals altijd. Tot u de migratie start, staat er **Wacht op de export** bij.
4. Is de export binnen, upload dan de `.zip`-bestanden, precies zoals Google ze leverde, naar die map `Takeout`. Zet er alle delen in, en niets anders.
5. Open de migratie en druk op **Controleer en start**. Die telt eerst wat er in de export zit, zodat u de gevonden foto's ziet voordat er iets wordt gekopieerd.

De map mag de `.zip`-delen bevatten of wat ze uitgepakt opleveren: allebei werkt. Staan er twee verschillende exports in, dan wordt dat geweigerd en worden ze allebei genoemd, zodat we nooit de ene lezen en de andere weglaten.

**De export van Apple** gaat op dezelfde manier. Het vakje staat onder de tegel van Apple, en de naam begint met **iCloud Drive en foto's**. Vink het aan, en vraag de export aan zoals [Aanvragen](#apple-request) beschrijft. Zet de delen in een map `Apple-export`, bovenaan in dezelfde bestanden. Zo heeft elke export een eigen map.

### Op een eigen appliance: de pagina Accounts {#archive}

Vraagt u de foto's van Google aan voor een migratie? Begin dan bij [Wat u aanklikt](#press).

Op een eigen appliance biedt de pagina **Accounts** het aan: druk op **Account toevoegen**, open **Meer manieren om te verbinden** en kies **Exportarchief**. Die vraagt drie dingen, en een vierde voor de export van Apple:

- **Welke export**: Google Takeout, of Apple Data & Privacy (Experimenteel).
- **Waar de export staat**: **In een map in het nieuwe account (Nextcloud of WebDAV)**, of **Op de schijf van deze appliance**.
- De map, in een vak waarvan de naam die keuze volgt. **Map in de bestanden van het nieuwe account**: de map zoals uw bestanden die tonen, vanaf de hoofdmap, zoals `Exports/takeout-20260904`, of één `.zip` daarin (zie [Uw export in uw eigen Nextcloud](#own-nextcloud)). **Waar het archief staat**, voor een schijf: de map waarin u de download uitpakte, of de `.zip` zelf.
- Voor de export van Apple: **Hoeveel delen gaf Apple u?**, zoals [Klaarmaken](#apple-ready) zegt. Wie Apple kiest, ziet ook de regel over [geavanceerde gegevensbescherming](#apple-adp).

Druk dan op **Toevoegen en testen**. Testen verplaatst niets. Voor een export op een schijf opent het het archief en vertelt het u wat erin zit. Voor een export in de bestanden van uw nieuwe account zegt het dat de export wordt geteld wanneer u de migratie controleert, omdat het nieuwe account bij een migratie hoort en er tot dan nergens te kijken valt. Hoe dan ook weet u, voordat er iets wordt gekopieerd:

- hoeveel items,
- hoeveel bytes,
- hoeveel mappen of albums,
- en **welke datums de export beslaat**, zodat u in één oogopslag ziet of het de export is die u denkt.

Elders biedt de pagina **Accounts** het niet aan: **Migratie starten** leest de foto's van Google uit de map `Takeout` in de bestanden van het nieuwe account, en de export van Apple uit de map `Apple-export`. [Vanuit Migratie starten](#from-the-flow) beschrijft dat. Een archief dat u hier toevoegt, vertelt u wat een export bevat.

### Uw export in uw eigen Nextcloud {#own-nextcloud}

De export hoeft niet op een schijf te staan. Staan de bestanden waar u naartoe migreert in een Nextcloud, of op een andere server die uw bestanden via WebDAV aanbiedt, dan kunt u de export daar neerzetten, en lezen wij hem uit die map. Zonder eigen appliance is dit de manier om ons een export te geven.

**Uitpakken is niet nodig.** Upload de `.zip`-bestanden precies zoals Google ze leverde, alle delen in dezelfde map. Wij lezen ze waar ze staan, een paar megabyte tegelijk, en veranderen ze nooit. Hebt u de export al in die map uitgepakt, dan werkt dat ook.

1. Vink bij **Wat wilt u migreren?** onder Google **Foto's: uit een Takeout-export** aan, en kies bij **Waar gaat het naartoe?** het Nextcloud- of WebDAV-account waar de foto's heen gaan. [Vanuit Migratie starten](#from-the-flow) beschrijft de hele weg.
2. Upload de `.zip`-delen naar de map `Takeout`, bovenaan in de bestanden van datzelfde account. Doe dat zoals u altijd bestanden toevoegt, bijvoorbeeld via de website van Nextcloud of de desktopapp.
3. Open de migratie en druk op **Controleer en start**. Die telt wat er in de export zit, voordat er iets wordt gekopieerd.

**Uw foto's komen aan als gewone bestanden en mappen.** Wat wij in uw bestanden schrijven, is nooit een `.zip`: elk album wordt een map, een foto in geen enkel album komt in een map voor zijn jaar, zoals `Photos from 2019`, en één bestand bovenaan somt alles op wat de export over elke foto wist. Zie [Waar alles terechtkomt](#where-things-land).

Dit werkt alleen als het nieuwe account een Nextcloud- of WebDAV-account is. Een account zonder bestanden, of een JMAP-account, kan ons de export niet geven: via JMAP kunnen we een bestand niet in stukken lezen, dus **Waar gaat het naartoe?** biedt voor de foto's alleen die twee aan.

**De `.zip`-bestanden blijven staan waar u ze neerzette.** Wij lezen ze alleen, dus na de migratie staan ze nog in die map, en ze nemen in uw account net zoveel ruimte in als de export zelf. Hebt u gecontroleerd dat alles is aangekomen, verwijder ze dan zelf.

## Wat er meegaat {#what-moves}

Takeout schrijft elke foto één keer voor **elk album waarin hij staat**, en nog een keer in een map voor zijn jaar: een foto in drie albums staat er dus vier keer in. Wij herkennen dat en nemen hem **één keer** mee, en onthouden elk album waarin hij stond.

Naast elke foto staat een klein bestand met wat Google wist en de foto zelf niet: een datum die u met de hand verbeterde, een plaats die u toevoegde, een beschrijving die u typte. Die lezen wij, en we nemen ze met de foto mee.

**Bewerkte foto's en bewegende foto's gaan met opzet als aparte bestanden mee.** Bewerkt u een foto, dan houdt Google uw origineel en schrijft het de bewerkte versie ernaast, en Google Foto's toont u de bewerkte. Namen we er maar één mee, dan hielden we de versie waar u nooit naar kijkt en verloren we die welke u als uw foto beschouwt. Dus gaan ze allebei mee, aan elkaar gekoppeld. Hetzelfde geldt voor het korte filmpje in een bewegende foto: het is een video, en het in de foto opvouwen zou het weggooien.

**Daarom is het aantal dat wij u tonen groter dan het aantal dat Google Foto's toont.** Drieduizend foto's kunnen als vierduizend bestanden aankomen. Er is niets dubbel gemaakt: het scherm splitst het getal uit, zodat u precies ziet wat de extra bestanden zijn.

**Uw albums gaan mee; met wie u ze deelde niet.** We nemen elk album mee als map, onder de naam die u het gaf, ook waar Google die moest aanpassen om hem op schijf te zetten, want de gegevens van het album bewaren uw spelling nog. Wat Google **niet** in de export zet, is de lijst met mensen met wie een album gedeeld was. Dus **hebt u albums gedeeld in Google Foto's, noteer dan welke voordat u iets verwijdert, en deel ze opnieuw in uw nieuwe account.** Wij kunnen dat niet voor u doen, en we zeggen dat liever nu dan dat u het later ontdekt. Waar de export laat zien dat iemand in een album zat, bijvoorbeeld door een reactie, markeren we dat, maar zie dat als een geheugensteun en niet als een volledige lijst.

**Foto's die u verwijderde, gaan niet mee.** Google exporteert de prullenbak zoals elk ander album als u hem aangevinkt laat. Wij herkennen hem en laten hem achter, en het overzicht zegt hoeveel erin zaten, zodat een aantal dat te laag lijkt een reden heeft die u kunt lezen.

### Waar alles terechtkomt {#where-things-land}

- **Elk album wordt een map**, met de naam die u het gaf, met de foto's die erin stonden. Een foto die u in drie albums zette, wordt in alle drie geschreven: dat verwacht u te vinden als u ze opent, en het kost alleen ruimte.
- **Een foto in geen enkel album komt in een map voor zijn jaar**, zoals `Photos from 2019`, want dat is de enige plek waar de export hem opborg.
- **Een foto die in een album staat, wordt niet ook onder zijn jaar geschreven.** De jaarmappen zijn het register dat Google van uw bibliotheek bijhoudt, niet iets wat u ordende, en alles twee keer schrijven zou uw opslag voor niets verdubbelen.
- **Bewerkte versies en bewegende filmpjes staan naast hun origineel**, als aparte bestanden.
- **Eén bestand bovenaan somt alles op wat de export wist** over elke foto: de datum die u verbeterde, de plaats die u toevoegde, de beschrijving die u typte, de albums waarin hij stond. Een fotobestand heeft voor het meeste daarvan geen plek, en de downloadlink van de export verloopt. De naam begint met `export-archive-manifest-`; het is platte tekst en u kunt het openen.

In de foto's zelf wordt nog niets geschreven: een datum of plaats die alleen Google kende, staat voorlopig in dat bestand.

### Twee keer {#doing-it-twice}

De migratie opnieuw draaien met hetzelfde archief **verandert niets**: elk bestand dat ze zou schrijven, staat er al, en dat zegt ze ook. Een latere export naar dezelfde plek laten gaan **voegt toe wat nieuw is en raakt verder niets aan**, en daar is de optie van elke twee maanden precies voor.

**Er wordt nooit iets verwijderd omdat een export het niet meer noemt.** Een foto die u tussen twee exports in Google Foto's verwijderde, blijft staan waar wij hem neerzetten; net als een foto die door een ontbrekend downloaddeel niet in de nieuwere export zat. Een export kan ons niet vertellen welke van de twee er gebeurde, en met uw foto's gokken we niet. Wilt u iets weg hebben, verwijder het dan waar het terechtkwam.

## Als de test iets meldt {#when-test-says}

Kunnen we het archief niet openen, dan zeggen we dat en waarom: meestal omdat de download onvolledig is, of een deel nooit afkwam, of een deel in de reeks ontbreekt, of het bestand een `.tgz` is en geen `.zip`. Wij lezen `.zip`: vraag Google om dat formaat, of pak de `.tgz` uit en wijs ons de map aan.

**We zeggen nooit dat een archief leeg is als we het in werkelijkheid niet konden lezen.** Dat zijn twee verschillende antwoorden, en u hebt recht op het ware.

## Vragen die mensen stellen {#questions}

**Kunt u niet gewoon met Google Foto's verbinden?** Nee, en niemand anders ook. Google sloot de weg waarlangs programma's de fotobibliotheek van iemand konden lezen, dus een export is de enige volledige weg. iCloud Drive heeft er nooit een gehad.

**Moet ik hem uitpakken?** Nee. Wijs ons de `.zip` zelf aan, en we lezen hem waar hij staat; er wordt niets uitgepakt en niets naast gezet. Hebt u hem al uitgepakt, wijs ons dan de map aan: beide geven precies hetzelfde resultaat.

**Mijn export kwam in twaalf delen. Is dat een probleem?** Nee. Houd de twaalf bestanden samen in één map en wijs ons een ervan aan; we lezen ze allemaal. Is er een nooit helemaal gedownload en zit er een gat in de reeks, dan zeggen we welk deel ontbreekt, in plaats van elf twaalfde van uw foto's te importeren. Een deel dat aan het eind ontbreekt, laat geen gat achter dat wij kunnen zien; tel de bestanden dus na tegen de downloadpagina van Google voordat u begint.

**Worden mijn foto's dubbel?** Nee. Een foto die Takeout vier keer schreef, gaat één keer mee. Het grotere getal op het scherm zijn bewerkte versies en bewegende filmpjes, elk een echt ander bestand, en het scherm zegt dat.

**Kan ik het later nog eens doen met een nieuwere export?** Daar is de optie van elke twee maanden precies voor. Een latere export overlapt de eerdere grotendeels; we voegen toe wat nieuw is en halen niets weg. Zie [Twee keer](#doing-it-twice).

**Waar komen de foto's precies terecht?** In een map per album, met de foto's die erin stonden; foto's in geen enkel album in een map voor hun jaar; en één bestand bovenaan met alles wat de export over elke foto wist. Zie [Waar alles terechtkomt](#where-things-land).
