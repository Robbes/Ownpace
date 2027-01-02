# Google — Drive, Gmail, Agenda, Contacten en Taken

Verbindt u één Google-account? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest, kaart voor kaart.

## Wat u nodig hebt {#before}

- Het adres van het Google-account, en het wachtwoord ervan.
- De telefoon die bij dat account hoort. Google vraagt soms om een code.

Is het account van iemand anders? [Stuur een link](#grant-link). Die persoon meldt zich dan zelf aan, en u hebt het wachtwoord niet nodig.

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies de kaart **Google-account**.
3. Vul onder **Gebruikersnaam** het adres van het account in.
4. Kijk onder **Wat dit account gaat leveren** wat er is aangevinkt. Google vraagt alleen daarvoor toestemming.
5. Druk op **Verbinden met Google**.

Start u een migratie? Daar staan dezelfde kaart en dezelfde knop.

## Wat u bij Google ziet {#at-the-provider}

Google opent in een eigen venster, en vraagt drie dingen.

- Welk account. Kies het account dat u hebt ingevuld.
- Uw wachtwoord, en soms een code op uw telefoon.
- Of Ownpace bij het account mag. Staan er vakjes bij? Laat ze allemaal aangevinkt, en ga door.

Google beschrijft de toegang soms ruimer dan Ownpace haar gebruikt. Ownpace leest alleen. Het wijzigt en verwijdert niets in dit account.

Daarna sluit het venster vanzelf. De pagina zegt dat u bent aangemeld, en test het account.

## Als het niet lukt {#if-it-fails}

- Er opent geen venster. Uw browser hield het tegen. De pagina toont dan een link naar Google. Druk daarop.
- U koos bij Google een ander account. Er is dan niets opgeslagen. Druk opnieuw op **Verbinden met Google** en kies het juiste.
- U haalde bij Google een vinkje weg. Ook dan is er niets opgeslagen. Druk opnieuw op de knop en laat alles aangevinkt.
- De pagina is geopend in een andere app, zoals een chat- of mailapp. Open haar in uw gewone browser.
- De test noemt een code die u niet kent. [Als de test iets meldt](#when-test-says) zegt wat elke melding betekent.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

De toegang haalt u altijd zelf weer weg. Dat doet u bij Google, in de beveiligingsinstellingen van het Google-account, in de lijst met apps van derden die toegang hebben. Ownpace kan het account dan niet meer lezen.

Verwijder het account ook op de pagina **Accounts**. Dan bewaart Ownpace de aanmelding niet langer.

## Verbinden {#connect}

Vanaf hier staat alles per kaart, en wat een beheerder nodig heeft. De Microsoft-tegenhanger van deze handleiding is [de Microsoft-handleiding](microsoft.md).

Deze handleiding gaat over de Google-kaarten: de kaart **Google-account**, en de kaarten die elk één Google-product lezen. Google Agenda en Google Contacten zijn niet meer voor nieuwe migraties, omdat het account ze allebei omvat. Heeft deze dienst een eigen Google-app, dan drukt u op **Verbinden met Google** en geeft u bij Google toestemming, en hoeft u op deze pagina niets aan te maken. De stappen om een eigen oauth-app te maken staan aan het eind, onder [Met een eigen oauth-app](#own-app), voor als u liever uw eigen oauth-app gebruikt.

Migreert u een hele Workspace met veel accounts? Lees dan eerst [domeinbrede delegatie](#domain-wide-delegation). Die vervangt een toestemming per persoon per product door één handeling van een beheerder, en er is een Workspace-beheerder voor nodig. Hoe u een app-wachtwoord, een service-account of een eigen oauth-app intrekt, staat bij die delen zelf.

Elke kaart vraagt het adres van het account, onder **Gebruikersnaam**, en een **Refresh-token**, dat **Verbinden met Google** invult: druk op de knop, kies het account bij Google en geef toestemming. Het token komt vanzelf in het veld, en het account wordt in één keer bewaard en getest: de test leest het één keer, via precies wat een ronde zou opbouwen, voordat er iets wordt gekopieerd.

Het account dat zich aanmeldt, moet het account onder **Gebruikersnaam** zijn. Google biedt dat als eerste aan, en vraagt ook het e-mailadres van het account te delen, zodat de twee kunnen worden vergeleken. Meldt een ander account zich aan, dan wordt er niets bewaard, en zegt de pagina welk account zich aanmeldde en welk account u hebt ingevuld. Zegt Google niet welk account zich heeft aangemeld, dan vraagt de pagina het u voordat er iets wordt bewaard. **Opnieuw verbinden**, op de pagina **Accounts**, vergelijkt op dezelfde manier met het bewaarde account: tot dat account zich heeft aangemeld, houdt het de aanmelding die het had. Is het account bewaard met een tikfout, of onder een ander adres van hetzelfde account? Druk op **Opnieuw verbinden**, vul onder **Gebruikersnaam** het juiste adres in, en druk dan op de knop. Dat kan zolang er nog niets is gekopieerd. Daarna kan het alleen als Google aangeeft dat beide hetzelfde account zijn; doet Google dat niet, dan verandert er niets, en zegt de pagina wat u wel kunt doen.

### Google-account {#google}


Verbindt u dit account voor het eerst? Begin dan bij [Wat u aanklikt](#press).
Eén Google-account, één aanmelding. De regel onder de naam van de kaart zegt wat ze bij deze dienst meeneemt: agenda's, contacten en taken, of ook mail en bestanden. Staan er alleen de eerste drie, dan lopen mail en bestanden via de kaarten **Gmail** en **Google Drive** hieronder. Op de pagina **Accounts** staan die onder **Meer manieren om te verbinden**.

### Google Drive {#google-drive}

Verbindt u voor het eerst een Google-account? Lees dan eerst [Wat u nodig hebt](#before).

Het token vraagt `https://www.googleapis.com/auth/drive.readonly`, en verder niets. Een migratie leest. Het token dat deze dienst krijgt, kan in de Drive van het oude account niets maken, wijzigen of verwijderen. Dat is sterker dan een belofte op papier: Google dwingt het af.

Het token is **gedelegeerd**: het leest de Drive van de persoon die toestemming geeft, met de gedeelde Drives die die persoon kan zien. Voor een hele Workspace is er een tweede weg, die u zelf kiest: **[domeinbrede delegatie](#domain-wide-delegation)**, aan het eind van deze handleiding. Tokens per gebruiker blijven de standaard: de kleinste toegang, per persoon in te trekken, en zonder beheerder.

Een migratie kan ergens anders beginnen dan in Mijn Drive: een **gedeelde Drive** heeft een eigen ID, en een **map die iemand met dit account deelde** ook. "Gedeeld met mij" is een weergave en geen map, dus wat erin staat verschijnt nooit onder de boom van Mijn Drive; een aparte migratie die bij de gedeelde map begint, is hoe zo'n map meegaat. Losse gedeelde bestanden, die met u gedeeld zijn maar niet in een map staan, vallen erbuiten.

De keuze heet **Alleen één map**, onder **Bestanden** bij **Wat wilt u migreren?**, voor het Google-account zoals voor deze kaart. Is het account verbonden, plak dan het adres van de map uit Google Drive; de ID wordt eruit gelezen. Of druk op **Gedeelde drives en gedeelde mappen tonen** en kies er een: een lijst, alleen lezend, via dezelfde verbinding die een migratie gebruikt. De pagina van de migratie zegt daarna uit welke map de bestanden worden gelezen. De map kan veranderen tot het eerste bestand is gekopieerd; daarna is een andere map een andere migratie.

Op de pagina **Accounts** heeft het formulier van deze kaart ook een veld **Hoofdmap-ID**, dat elke migratie van dat account laat beginnen bij de map met die ID.

#### Google Documenten en andere Google-bestanden {#google-docs}

**Google Documenten, Spreadsheets, Presentaties en Tekeningen** hebben geen bestand om te kopiëren, alleen een weergave die Google maakt, en **Wat wilt u migreren?** vraagt onder **Bestanden** in welk formaat elke soort moet aankomen. Bij elke keuze zet Drive het document om; hier wordt niets geconverteerd.

- Documenten komen aan als `.odt` (OpenDocument), `.docx` (Microsoft Office) of `.pdf`.
- Spreadsheets komen aan als `.ods`, `.xlsx` of `.pdf`.
- Presentaties komen aan als `.odp`, `.pptx` of `.pdf`.
- Tekeningen komen bij beide documentformaten aan als `.svg`, of als `.pdf`.

**Een Tekening is de uitzondering.** Drive biedt een Tekening alleen aan als PNG, JPEG, SVG en PDF; er is geen ODG en geen Office-variant, dus beide documentkeuzes gebruiken SVG. Dat is de enige vectorvorm die er is, hij opent in LibreOffice Draw en in Word, en een PNG zou een diagram zijn dat niemand meer kan bewerken.

**Formulieren, My Maps, Sites, Jamboards en Apps Scripts zijn in geen enkel formaat te exporteren.** Geen keuze verandert dat. Ze worden één voor één gemeld, met een reden die dat zegt, en niet met een verwijzing naar een instelling die niet zou helpen.

Het geëxporteerde bestand krijgt de naam van het document **plus de extensie van wat er is gemaakt**: een Document "Voorbeeldtekst" komt aan als `Voorbeeldtekst.odt`. **Elke soort begint op een formaat dat u kunt bewerken.** Dat is Microsoft Office voor Documenten, Spreadsheets en Presentaties, en SVG voor Tekeningen. U kunt voor elke soort een ander formaat kiezen, of een soort laten staan. Een soort die u laat staan wordt niet gekopieerd, en elk bestand ervan wordt met naam gemeld. Het laatste scherm, **Controleren, dan starten**, zegt in welk formaat elke soort aankomt. Met **Formaat wijzigen** kiest u daar opnieuw. Waar dat scherm een soort noemt die u liet staan, staat de keuze al open. De afweging tussen de formaten gaat over bewerken: OpenDocument en Office houden een bestand bewerkbaar, en een PDF is een afbeelding van het document, geen document dat nog iemand kan bewerken.

### Gmail {#gmail}

Verbindt u voor het eerst een Google-account? Lees dan eerst [Wat u nodig hebt](#before).

**Een grote mailbox kost dagen.** Google laat een Gmail-mailbox lezen tot 2,3 GB per dag. Deze dienst blijft kopiëren tot alles binnen is, en uw oude account werkt intussen gewoon.

**De scope is `https://mail.google.com/`, en een smallere is er niet.** Ownpace leest Gmail via IMAP (XOAUTH2 op `imap.gmail.com:993`), en dat is de enige scope die de IMAP-server van Google accepteert. De fijnere `gmail.readonly`-scopes horen bij de REST-API en worden aan de IMAP-deur geweigerd. De scope komt neer op volledige toegang tot de mail. Deze dienst schrijft er nooit mee (de verbinding met het oude account kan niet schrijven, en een migratie gaat nooit naar Gmail), maar anders dan bij `drive.readonly` van Drive is dat een eigenschap van deze dienst en niet iets wat Google afdwingt. Het staat hier omdat doen alsof het anders is een onwaarheid is die een audit binnen een minuut vindt.

**Een token met toestemming voor Drive werkt niet.** Een refresh-token omvat de scopes waarvoor toestemming is gegeven, en een token voor `drive.readonly` antwoordt `invalid_scope` zodra er een token voor mail wordt gevraagd. **Verbinden met Google** op de kaart Gmail vraagt de mailscope.

Alleen voor een **persoonlijk** account kan het veld **App-wachtwoord**, onder **Liever een app-wachtwoord gebruiken**, de toestemming vervangen. Lees [het deel daarover](#app-password) voordat u het kiest: Google raadt het af, het vraagt tweestapsverificatie, het bestaat niet op een Workspace-account, en het geeft ruimere toegang, niet smallere. **Beide invullen verandert niets**: de toestemming wint zodra die compleet is, dus een app-wachtwoord dat van een eerdere poging is blijven staan, kan niet ongemerkt de plaats innemen.

#### Een persoonlijk Gmail-account kan een app-wachtwoord gebruiken, en Google ziet dat liever niet {#app-password}

Voor **alleen mail**, en alleen op een **persoonlijk** Google-account, is er een kortere weg: een **app-wachtwoord**. Open **Liever een app-wachtwoord gebruiken**, plak het in **App-wachtwoord**, en druk op **Aanmelding controleren** in plaats van op **Verbinden met Google**. De rest van de migratie is precies hetzelfde: dezelfde mappen, dezelfde berichten, dezelfde herkenning van dubbelen.

**Google raadt app-wachtwoorden af, en wij ook.** Dat is geen formaliteit:

- een app-wachtwoord **opent het hele postvak**, waar een token met toestemming alleen opent waarvoor toestemming is gegeven. Het geeft dus ruimere toegang, niet smallere;
- het vraagt **tweestapsverificatie** op het account voordat Google er een wil maken. Zonder tweestapsverificatie is er geen scherm voor app-wachtwoorden;
- **het bestaat niet op een Workspace-account**: beheerders kunnen het uitzetten, en Google haalt het weg. Hoort het account bij een Workspace, gebruik dan **Verbinden met Google**.

Het ene echte voordeel, en de reden dat deze weg er is: **intrekken kan de eigenaar alleen.** Eén regel in de eigen lijst met app-wachtwoorden van het account verwijderen, en de toegang is weg, zonder Ownpace aan te raken, zonder beheerder, en zonder een OAuth-client te verwijderen die andere migraties misschien gebruiken. Voor iemand die zijn persoonlijke postvak twee weken aan een migratie uitleent, is dat echt iets waard.

Het dagelijkse downloadplafond is **precies hetzelfde**: Google legt het op aan de IMAP-server, niet aan de inloggegevens, dus aan de doorvoer verandert niets.

### Google Agenda {#google-calendar}

Verbindt u voor het eerst een Google-account? Lees dan eerst [Wat u nodig hebt](#before).

**Niet meer voor nieuwe migraties.** De kaart **Google-account** omvat agenda's, en **Migratie starten** vraagt Google alleen om wat u aanvinkt. Deze kaart blijft op de pagina **Accounts** staan, onder **Meer manieren om te verbinden**, voor accounts die ermee zijn toegevoegd, en die blijven werken. **Migratie starten** biedt zo'n account aan waar Agenda het enige is wat u bij Google aanvinkt.

Google spreekt nog steeds de protocollen die deze dienst al kent, dus dit is de gewone CalDAV-verbinding, gericht op de agendaserver van Google, met één verschil: **de DAV-servers van Google accepteren alleen OAuth**, dus de verzoeken dragen een token dat uit uw refresh-token wordt gemaakt, geen wachtwoord.

Het token moet toestemming hebben voor de agendascope, `https://www.googleapis.com/auth/calendar`. Een token met toestemming voor Drive, mail of contacten antwoordt hier `invalid_scope`. Google Tasks staan niet op de CalDAV van Google: de kaart **Google-account** leest ze, met `https://www.googleapis.com/auth/tasks.readonly`.

### Google Contacten {#google-contacts}

Verbindt u voor het eerst een Google-account? Lees dan eerst [Wat u nodig hebt](#before).

**Niet meer voor nieuwe migraties**, net als Google Agenda: de kaart **Google-account** omvat contacten, en een bewaard Google Contacten-account wordt aangeboden waar Contacten het enige is wat u bij Google aanvinkt.

Hetzelfde, voor contacten: de gewone CardDAV-verbinding, gericht op de contactenserver van Google, die ook alleen OAuth accepteert.

Het token moet toestemming hebben voor de contactenscope, `https://www.googleapis.com/auth/carddav`. Een token met toestemming voor Drive, mail of agenda's antwoordt hier `invalid_scope`. Eén toestemming kan meerdere scopes dragen, en dat vraagt de kaart **Google-account**.

### Het account van iemand anders: stuur een link {#grant-link}

Is het account van een collega, een familielid of een klant, dan is de eerlijke manier om dit token te krijgen **niet** om naar het wachtwoord te vragen, en ook niet om u zelf bij dat account aan te melden en het token uit de browser te halen. Erbij zijn terwijl die persoon zich zelf aanmeldt, mag wel: aan de telefoon, of aan tafel. Open de persoon op de pagina **Migraties**, druk op **Link maken**, en stuur de link zelf. Het is één link voor alle migraties van die persoon: die meldt zich één keer aan bij elk eigen Google-account.

De ander opent de link, ziet wie het vraagt en wat er precies gelezen wordt, meldt zich bij Google aan op de eigen pagina van Google, en drukt op één knop per account. Het token gaat rechtstreeks naar elke migratie die dat account leest. **U ziet het niet, en niemand anders ook niet**: het wordt versleuteld bewaard bij die migraties, en niet bij de verbinding, dus het zegt niets over enig ander account.

U kiest hoe lang die persoon via de link kan verbinden. Dat is een dag, een week of een maand. Dezelfde link is ook de eigen pagina van die persoon, met hoe ver het kopiëren is, negentig dagen lang vanaf de dag dat u hem maakt. Beëindigt Google de aanmelding, dan vraagt de link opnieuw om dat account. U kunt de link op elk moment intrekken. Raakt hij kwijt, trek hem dan in en maak een nieuwe.

**Wij sturen de link nooit.** Dat doet u, zoals u die persoon gewoonlijk bereikt. Ownpace leert het adres van die persoon nooit kennen, en kan het dus ook niet lekken.

### Domeinbrede delegatie: één handeling van een beheerder in plaats van een toestemming per persoon {#domain-wide-delegation}

Een Workspace-beheerder kan een **service-account** één keer toestemming geven om zich als gebruikers voor te doen, voor een opgesomde lijst scopes. Gebruik dit als toestemming per gebruiker niet meer te doen is; sla het over voor een handvol accounts. **Weet hoe ver het reikt voordat u het kiest: de sleutel kan voor de toegestane scopes elke gebruiker in het domein lezen.** Elke migratie noemt nog steeds precies één account (het account dat de migratie leest, onder **Gebruikersnaam**); wat ruimer wordt, is de sleutel, niet een migratie.

De schermen van Google staan hieronder met hun Engelse namen; Google toont ze in de taal van uw account.

1. **Maak een apart service-account** (IAM → service accounts) in een willekeurig Google Cloud-project, zonder rollen en zonder iets anders. Het heeft maar één taak: deze migratie.
2. **Maak een JSON-sleutel** (keys → add key → JSON). Dit bestand is nu het gevoeligste geheim van de migratie; behandel het zo.
3. **Geef toestemming in de Admin-console**: Admin → Security → Access and data control → API controls → **Domain-wide delegation** → voeg de client-ID van het service-account toe, met ALLEEN de scopes die de gekozen producten nodig hebben, nooit een ruimere set "voor de zekerheid":

   - Drive: `https://www.googleapis.com/auth/drive.readonly`
   - Gmail: `https://mail.google.com/`
   - Agenda: `https://www.googleapis.com/auth/calendar`
   - Contacten: `https://www.googleapis.com/auth/carddav`
   - Taken: `https://www.googleapis.com/auth/tasks.readonly`

4. **Vul het in**: beantwoord **Is dit een bedrijfsaccount met een beheerder?** met **Ja**, plak het hele sleutelbestand in **Serviceaccount-sleutel**, en geef bij elke migratie het account op onder **Gebruikersnaam**. Op de pagina **Accounts** staat het veld open in beeld. De refresh-tokenvelden zijn dan niet meer verplicht; de weigeringen zeggen het als er iets ontbreekt.
5. **Trek het in bij de overstap.** Verwijder de delegatie in de Admin-console (en de sleutel) als de migratie klaar is. De sleutel leeft zo lang als de migratie, en deze stap hoort evengoed bij de migratie als stap 3.

## Wat er meegaat {#what-moves}

**Wat er met labels gebeurt.** Via IMAP toont Gmail elk label als een map, en die gaan mee als mappen. Gmail toont ook drie weergaven die berichten uit andere mappen nog eens bevatten: All Mail, Starred en Important. Ownpace slaat Starred en Important over, en leest **All Mail als laatste**, na INBOX, uw labels, Sent en Drafts. Elke weergave wordt herkend aan de eigen kenmerken `\All`/`\Flagged`/`\Important` van Google, die in elke taal gelijk blijven. Mail wordt herkend aan de Message-ID en **één keer gekopieerd**, naar de map waar een ronde het eerst ziet. All Mail voegt dus alleen toe wat geen andere map had: mail die u **zonder label hebt gearchiveerd**, wat de knop Archiveren van Gmail zelf doet, en mail onder een label dat u voor IMAP hebt verborgen. Die mail komt in een map **Archive** in het nieuwe account, de eigen archiefmap van de server als die er een heeft. Tot en met alpha.19 werd die mail helemaal niet gekopieerd; een migratie die eerder begon, neemt haar mee in de eerstvolgende ronde. Die ronde leest All Mail één keer helemaal en duurt daardoor langer. Een bericht met meerdere labels wordt één keer gekopieerd en niet als verplaatsing gemeld. Prullenbak en Spam worden standaard niet gekopieerd, zoals bij elk IMAP-account, terwijl de prullenbak wel wordt gelezen als bewijs van verwijderingen. Geeft u een bericht een label nadat het is gekopieerd, dan kan het nog in de wachtrij **Verplaatsingen** verschijnen als melding van een plaatsing in het oude account. Dat is informatie, geen opdracht.

**Mail die u archiveert nadat deze was gekopieerd**, blijft in het nieuwe account staan, meestal in de inbox. Archiveren is geen verwijderen, dus het wordt nooit als verwijdering aangeboden, en het is geen verplaatsing waarover u moet beslissen, dus het komt niet in de wachtrij **Verplaatsingen**. Wilt u het bericht in het nieuwe account in Archive hebben, sleep het er dan zelf heen.

**Een e-mail waar u nog aan schrijft.** Een concept wordt gekopieerd als er een dag niets aan is veranderd. Met **Synchroniseer nu** gaat het meteen mee, zoals het dan is.

**Geteld door Gmail zelf.** **Controleer en start** toont naast wat er gekopieerd wordt hoeveel berichten Gmail zelf telt in All Mail, zonder Spam en Prullenbak. **Verifieer de migratie** vergelijkt met wat Gmail zelf telt, en niet alleen met wat Ownpace heeft vastgelegd. Een bericht dat Gmail heeft en dat geen ronde heeft gekopieerd, laat de verificatie dus mislukken. Ze telt alleen mail die binnenkwam voordat de laatste voltooide ronde begon, zodat mail die daarna binnenkwam haar nooit laat mislukken, en ze telt één bericht per Message-ID, zoals ook gekopieerd wordt. Een concept dat nog wacht, telt ze niet mee. Een migratie van alleen de afgelopen 90 dagen telt alleen de mail binnen die 90 dagen, want alleen die wordt gekopieerd. Mail die u hebt gekozen achter te laten, telt als verantwoord, zodat ook die de verificatie nooit laat mislukken. Hebt u All Mail in de instellingen van Gmail voor IMAP verborgen, zet het dan weer aan (Instellingen, Labels, Alle berichten, Weergeven in IMAP): zonder All Mail kan gearchiveerde mail niet worden gelezen en kan de verificatie niet tellen. Na de overstap, als u het Google-account hebt verwijderd of de toegang van Ownpace hebt ingetrokken, kan Gmail niet meer worden gevraagd: de verificatie telt dan met wat Ownpace zelf heeft vastgelegd als gekopieerd, en zegt dat op het scherm.

**Een afspraak die in twee agenda's staat**, bijvoorbeeld in die van het team en in die van uzelf, staat in het nieuwe account ook in allebei.

### Een nieuw adres, als het uwe niet mee kan {#new-address}

Een adres dat eindigt op `@gmail.com` of `@googlemail.com` hoort bij Google en kan dus niet mee. Heeft het oude account zo'n adres, dan toont **Migratie starten** een stap **Uw nieuwe adres**, waarin u zegt welk adres het vervangt. Contacten met het oude adres krijgen het nieuwe als eerste adres en houden het oude, zodat oude mail de persoon nog vindt. Afspraken en taken die u zelf hebt gemaakt, noemen u met het nieuwe adres, zodat u ze kunt blijven wijzigen. De **Deel-checklist** stelt het nieuwe adres voor u voor. Uw mail wordt nooit gewijzigd: elk bericht blijft precies zoals het is verstuurd. Niemand krijgt iets toegestuurd. Het nieuwe adres wijzigt u achteraf op uw pagina.

**Afspraken die al voorbij zijn, houden het oude adres**, als vastlegging van wat er is gebeurd, en taken die al waren afgerond of geannuleerd ook; de rest krijgt het nieuwe. Een afspraak is voorbij als hij, en bij een terugkerende afspraak de laatste keer, was afgelopen voordat de migratie begon, en een taak als die toen al klaar was. Een taak die u later afrondt, houdt het nieuwe adres.

**Namen die in Drive mogen en in een map elders niet.** Twee bestanden in één map van Drive mogen dezelfde naam hebben. Ze gaan allebei mee. Het oudste houdt de naam, en het volgende krijgt een nummer (`scan.pdf`, `scan (2).pdf`). Twee mappen met dezelfde naam op één plek worden één map, met de bestanden van allebei. Een bestand met de naam van een map ernaast krijgt ook een nummer, zoals `Notities (1)`. En een schuine streep in de naam van een map wordt een streepje. *Belasting 2024/2025* komt dan aan als *Belasting 2024-2025*.

### Wat een Drive-migratie nog niet doet {#drive-not-yet}

Hier gezegd, zodat u het niet zelf hoeft te ontdekken:

- **Geen lijst van alleen de wijzigingen.** Elke ronde loopt elke map langs. De tweede ronde kopieert niets wat er al staat: het kost een lijst, geen nieuwe kopie.
- **Verwijderingen worden nooit uit het verwijdersignaal van Drive gehaald.** Google zet dat ook bij verloren toegang en bij gewijzigd delen, en dat zijn geen verwijderingen. Wat een ronde WEL leest, is de **prullenbak** van de eigenaar: een bestand in de prullenbak is een verwijdering door de eigenaar, meteen gemeld met echt bewijs, en de wachtrij **Verwijderingen** kan dan aanbieden om de kopie in het nieuwe account weg te halen. Is de prullenbak geleegd, dan valt het terug op tellen wat ontbreekt.
- **Een verplaatst of hernoemd bestand laat de oude kopie in het nieuwe account staan.** Het wordt herkend en gemeld; het nieuwe account laten volgen is iets wat u goedkeurt in de wachtrij **Verplaatsingen**, per bestand of voor allemaal in één keer. Alle oude kopieën laten staan kan daar ook in één keer. Elk bestand wordt herkend aan de Drive-ID, dus hernoemen wordt als verplaatsing gemeld en nooit als verwijdering, ook als het intussen is gewijzigd.

### Google Foto's, en de back-ups van apparaten {#photos}

**Foto's worden niet gekopieerd, en de reden ligt bij Google, niet bij ons.** Sinds 31 maart 2025 laat de Photos Library API een app van derden de bibliotheek van iemand niet meer lezen: een app ziet alleen wat hij zelf uploadde, of wat de persoon met de hand kiest in de eigen kiezer van Google, één selectie per keer. Een volledige, onbewaakte kopie van een fotobibliotheek via de API is dus voor geen enkel product mogelijk, en een verbinding die dat aanbood, zou iets beloven wat Google weigert. De volledige weg die Google openlaat is **Google Takeout**: de persoon exporteert zijn bibliotheek als archief. Dat is een momentopname om te downloaden en geen account om te lezen, en dus een ander soort migratie dan de accountkaarten op deze pagina. De kaart **Exportarchief** leest een Takeout van Google Foto's: [de handleiding voor het exportarchief](archive.md) zegt hoe u er een bij Google aanvraagt, en waar het moet staan zodat de kaart het kan lezen. Bij **Migratie starten** is dat het vakje **Foto's: uit een Takeout-export** onder Google: zie [Vanuit Migratie starten](archive.md#from-the-flow).

**En de voor de hand liggende hoop redt het niet.** Google publiceert een Data Portability API voor mensen in de Europese Economische Ruimte, het Verenigd Koninkrijk en Zwitserland, gemaakt om aan de Digital Markets Act te voldoen, en dat klinkt als precies het antwoord. De volledige lijst scopes is gelezen op 4 september 2026, en opnieuw op 28 september 2026, toen er 73 op stonden: **Google Foto's staat er niet bij**, en Drive, Gmail, Contacten en Agenda ook niet. Wat hij omvat, is zoek- en activiteitengeschiedenis, Chrome, bijdragen aan Maps, Play en YouTube, en sinds december 2025 ook gegevens van Pixel en Nest. De twee scopes die op foto's lijken, zijn het niet: de ene is wat u op Maps plaatste, de andere zijn uploads voor Street View. Een fotobibliotheek heeft nu dus twee aparte redenen om buiten bereik te zijn, en Takeout is geen noodoplossing tot er iets beters komt: het is de enige volledige weg die er is.

**Back-ups van apparaten** (de regel "Back-up van apparaat" in het opslagoverzicht van Google) zijn de eigen back-ups van apps en instellingen van Android, alleen leesbaar voor een Android-apparaat dat zich aanmeldt. Dat zijn geen gegevens die deze dienst kan of zou moeten lezen, en ze blijven waar ze zijn.

Daarom komt het gemeten Drive-getal van een verbinding overeen met de regel Google Drive van Google zelf, en niet met het totaal van de opslag: foto's, back-ups en Gmail telt Google onder hun eigen kopjes, en Ownpace meet elk onderdeel dat het kan bereiken onder het zijne.

## Als de test iets meldt {#when-test-says}

- **`accessNotConfigured`**, met de naam van een API: in het Google Cloud-project achter de app staat die API uit. De zin van Google noemt de API en linkt naar de juiste pagina, en de test toont die zin, niet de XML waarin hij binnenkomt. Wordt de app van deze dienst gebruikt, dan is dat een instelling van deze dienst: meld het aan wie deze dienst beheert. Met [uw eigen oauth-app](#own-app) zet u hem aan in uw project.
- **`invalid_scope`**: het refresh-token kreeg toestemming voor een ander Google-product. Verbind opnieuw vanaf de kaart waarop u bent.
- **`unauthorized_client`** met een sleutel van een service-account betekent dat stap 3 van [domeinbrede delegatie](#domain-wide-delegation) ontbreekt of de verkeerde scope noemt; de foutmelding noemt de client-ID en de scope die erbij moeten. Een `invalid_grant` daar betekent meestal dat het account onder **Gebruikersnaam** geen gebruiker in het domein is.
- **`invalid_grant`**: het refresh-token is dood. **Behandel het refresh-token als een wachtwoord.** Het geeft leestoegang tot het wordt ingetrokken, en het verloopt niet vanzelf. Het sterft wel als:

  1. het wachtwoord van het account verandert;
  2. de beheerder van het account de toegang van de app weghaalt;
  3. het zes maanden niet wordt gebruikt.

  Elk van deze geeft dezelfde `invalid_grant` van Google, en de melding van de test noemt ze, samen met de twee oorzaken die bij de app horen, hieronder. Verbind opnieuw om een nieuw token te maken. Wordt de app van deze dienst gebruikt en sterft een nieuw token steeds binnen een paar dagen, dan ligt het aan de app, niet aan het account: meld het aan wie deze dienst beheert. Met [uw eigen oauth-app](#own-app) moet u nog twee oorzaken nakijken, en de eerste keert elke week terug: de app is External en staat nog in Testing (zie [van wie is het Google-account?](#own-app-whose-account)), of de OAuth-client ervan is verwijderd.

## Met een eigen oauth-app {#own-app}

Dit doet u één keer, in **uw eigen** Google Cloud-project, zodat Ownpace een Google-account kan lezen met een client van uzelf. Het levert twee waarden op, client-ID en clientsecret, die in het deel **Uw eigen Google-client gebruiken** horen, onder **Verbinden met Google**.

**Hetzelfde model als bij Microsoft, om dezelfde redenen.** De appregistratie staat in **uw** project en is door u geregistreerd; de inloggegevens blijven bij u; en intrekken doet u zelf: verwijder de OAuth-client en elk token is dood. **Verbinden met Google** regelt de toestemming voor u met uw eigen client: hij opent het toestemmingsscherm van Google met uw client-ID en geheim, en vult het refresh-token voor u in.

De schermen van Google Cloud staan hieronder met hun Engelse namen; Google toont ze in de taal van uw account.

### Begin hier: van wie is het Google-account? {#own-app-whose-account}

Dit ene antwoord bepaalt of u überhaupt beveiligingswaarschuwingen ziet. **Kiest u verkeerd, dan werkt alles nog, maar met banners, een lijst testgebruikers en een token dat elke zeven dagen stil verloopt.**

**Een Workspace-account, dat u binnen de eigen organisatie migreert.** Kies **Internal** bij de stap van het toestemmingsscherm hieronder. Google slaat de verificatie dan helemaal over: geen waarschuwing "Google hasn't verified this app", geen lijst testgebruikers, geen verlopen token. Dat geldt voor de meeste lezers, en het kost niets.

**Een persoonlijk Google-account** (`@gmail.com`), of een Workspace-account dat vanuit een andere organisatie wordt gelezen. Kies **External**, want een andere keuze hebt u niet, en **zet de publicatiestatus op Production**. U ziet één keer een waarschuwing over een niet-geverifieerde app, en klikt die weg. Laat de app **niet** in Testing staan: Google laat refresh-tokens in die toestand na **zeven dagen** verlopen, en een migratie die maanden loopt, faalt dan elke week met `invalid_grant`, lang nadat iemand zich nog herinnert hoe het is ingesteld.

### 1. Het project en de API {#own-app-project}

1. [Google Cloud Console](https://console.cloud.google.com/) → maak een project (of kies er een).
2. **APIs & Services → Library →** zet de API aan achter elk onderdeel dat deze client bedient. Elk is een aparte schakelaar, en een schakelaar die uit staat, weigert het eerste verzoek met `accessNotConfigured`.

   - Bestanden: **Google Drive API**, voor elk Drive-verzoek.
   - Agenda: **CalDAV API**. De CalDAV-server van Google is een Cloud-API zoals elke andere. Zet ook **Google Calendar API** aan: deze dienst weet dan welke agenda's iemand anders met u deelt, en [laat die aan hun eigenaar over](start.md#shared-calendars); en kan lezen [met wie uw eigen agenda's gedeeld zijn](start.md#calendars-you-share). Zonder die API wordt elke agenda gekopieerd, en zegt de Deel-checklist dat het delen ervan niet gelezen is.
   - Contacten: **Google Contacts CardDAV API**, hetzelfde, voor CardDAV.
   - Mail: **Gmail API**. IMAP zelf heeft geen API nodig; staat deze aan, dan staat de scope `https://mail.google.com/` in de scopekiezer van het toestemmingsscherm en hoeft u hem niet met de hand te plakken.
   - Taken: **Google Tasks API**. De taken van Google staan niet op de CalDAV; het onderdeel Taken leest deze API.

Een Google-accountverbinding waarvan de toestemming goed was verlopen, is bij de test geweigerd met "CalDAV API has not been used in project … before or it is disabled": niets had tot dan toe gezegd dat die API bestond.

### 2. Het toestemmingsscherm {#own-app-consent-screen}

**APIs & Services → OAuth consent screen.**

Deze keuze maakte u [hierboven](#own-app-whose-account). In de woorden van de console zelf:

- **Internal** als het account in dezelfde Workspace-organisatie zit: het juiste antwoord voor een migratie, en het slaat de verificatie van Google helemaal over.
- **External** alleen als het oude account een persoonlijk Google-account is. **Zet de publicatiestatus dan op Production** en accepteer de waarschuwing over een niet-geverifieerde app. In Testing blijven beperkt u tot 100 testgebruikers, vraagt dat u het account als testgebruiker toevoegt, en, wat echt pijn doet, **laat elk refresh-token na zeven dagen verlopen**.
- Voeg de scopes toe van de producten die u leest, uit de lijsten hierboven. Voeg niets anders toe: een scope die niet nodig is, is een recht dat iemand later moet verantwoorden.

### 3. De OAuth-client {#own-app-client}

**APIs & Services → Credentials → Create credentials → OAuth client ID.**

Kies **Web application** en voeg een adres toe onder Geautoriseerde omleidings-URI’s (Authorised redirect URIs): het formulier toont de precieze waarde als u met uw eigen client op **Verbinden met Google** drukt, zodat een verschil zichtbaar is voordat Google weigert. Het eindigt op `/api/migrations/google/callback`. De omleiding is er alleen om het refresh-token één keer te krijgen; daarna gebruiken migraties het refresh-token rechtstreeks.

Kopieer de **client ID** en het **client secret**, open **Uw eigen Google-client gebruiken** onder **Verbinden met Google**, vul beide in en druk op **Verbinden met Google**.

### 4. Het refresh-token, met de hand {#own-app-token}

**Verbinden met Google doet deze stap voor u**, voor een account waarop u zelf kunt aanmelden. Met de hand gaat het met de eigen [OAuth Playground](https://developers.google.com/oauthplayground/) van Google, nadat u `https://developers.google.com/oauthplayground` als tweede omleidingsadres aan de client hebt toegevoegd:

1. Tandwiel → **Use your own OAuth credentials** → plak de client-ID en het geheim.
2. Vul links in het scopevak de scope in van het product dat u leest → **Authorize APIs**, en meld u aan als het account dat u migreert.
3. **Exchange authorization code for tokens.** Kopieer het **refresh token** naar het veld **Refresh-token** van het formulier.

De playground is een gemak, geen vereiste. Elke OAuth2-authorization-code-flow met uw eigen client werkt, zolang die om `access_type=offline` vraagt: zonder dat geeft Google alleen een toegangstoken, dat na een uur verloopt en niet te vernieuwen is.
