# Dropbox — bestanden en Paper-documenten

Verbindt u één Dropbox-account? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest.

## Wat u nodig hebt {#before}

- Het adres van het Dropbox-account, en het wachtwoord ervan.
- Gaat er maar één map mee? Dan de naam van die map.

Is het account van iemand anders? [Stuur een link](#somebody-else). Die persoon meldt zich dan zelf aan, en u hebt het wachtwoord niet nodig.

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies de kaart **Dropbox**.
3. Vul onder **Gebruikersnaam** het adres van het account in.
4. Druk op **Verbinden met Dropbox**.

Start u een migratie? Daar staan dezelfde kaart en dezelfde knop.

## Wat u bij Dropbox ziet {#at-the-provider}

Dropbox opent in een eigen venster, en vraagt of Ownpace bij het account mag. Ownpace leest alleen. Het kan niets in uw Dropbox wijzigen of verwijderen.

Dropbox biedt het account aan waarmee deze browser daar is aangemeld. Kijk of dat het account is dat u hebt ingevuld.

Daarna sluit het venster vanzelf. De pagina zegt dat het account is verbonden, en test het.

## Als het niet lukt {#if-it-fails}

- Er opent geen venster. Uw browser hield het tegen. De pagina toont dan een link naar Dropbox. Druk daarop.
- Dropbox meldde een ander account aan. Er is dan niets opgeslagen, en de pagina zegt welk account het was. Meld u in deze browser af bij Dropbox, en druk opnieuw op de knop.
- Er staat geen knop **Verbinden met Dropbox**. Dan heeft deze dienst geen eigen Dropbox-app. [Met een eigen oauth-app](#own-app) zegt wat u dan doet.
- Dropbox zegt dat de app niet geldig is. Dan hebt u aangevinkt dat Ownpace mag lezen [met wie u deelt](#sharing), en heeft de Dropbox-app daar geen toestemming voor. Haal het vinkje weg, en druk opnieuw op de knop.
- De test geeft geen antwoord. Hij wacht twintig seconden en zegt het dan. Test het account opnieuw.
- De test meldt iets anders. [Als de test iets meldt](#when-test-says) zegt meer.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

De toegang haalt u altijd zelf weer weg. Dat doet u bij Dropbox, in de instellingen van het account, onder **Connected apps**. Ownpace kan het account dan niet meer lezen.

Verwijder het account ook op de pagina **Accounts**. Dan bewaart Ownpace de aanmelding niet langer.

Met [uw eigen oauth-app](#own-app) trekt het verwijderen van de app in de App Console elke toestemming in die eraan is gegeven.

## Verbinden {#connect}

Een Dropbox-migratie meldt zich aan met een Dropbox-app, die van deze dienst als die er een heeft, of uw eigen, en een refresh-token waarvoor het account dat u migreert toestemming geeft. Het leest alleen, en dat zit in de opbouw zelf: de app vraagt alleen de leesscopes, dus deze dienst kan niet in de Dropbox schrijven, ook niet als hij dat zou willen. Dat is een afgedwongen garantie, geen belofte op papier.

### Dropbox {#dropbox}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u aanklikt](#press).

Wat u klaarzet, in meer woorden:

- Het Dropbox-account waarvan u de bestanden migreert, en de aanmelding ervan.
- Moet er maar één map mee: het pad ervan, zoals `/Team Docs`.

Bij **Uw accounts verbinden** vraagt het formulier van Dropbox het adres van het account, onder **Gebruikersnaam**, en een **Refresh-token**, dat de knop invult.

**De korte weg: druk op Verbinden met Dropbox.** Heeft deze dienst een eigen Dropbox-app, dan tonen **Migratie starten** en de pagina **Accounts** een knop **Verbinden met Dropbox** onder het adres. De knop opent het toestemmingsscherm van Dropbox voor het account dat u migreert. Keurt dat account het goed, dan komt het refresh-token vanzelf in het veld, en wordt het account in één keer bewaard en getest. U typt niets, en het geheim van de app verlaat de server niet. U kunt ook uw eigen oauth-app gebruiken: open **Uw eigen Dropbox-app gebruiken** en vul de **App-sleutel** en het **Clientsecret** in, als paar. [Met een eigen oauth-app](#own-app) heeft de stappen.

Dropbox biedt het account aan waarmee deze browser daar is aangemeld, en dat hoeft niet het account te zijn dat u bedoelt. Daarom wordt het account dat zich aanmeldt vergeleken met het adres onder **Gebruikersnaam**, of, als u op de pagina **Accounts** op **Opnieuw verbinden** drukt, met het bewaarde account. Is het een ander, dan wordt er niets bewaard, en zegt de pagina welk account zich aanmeldde. Meld u in deze browser af bij Dropbox, en druk opnieuw op de knop. Is het account bewaard met een tikfout, of onder een ander adres van hetzelfde account? Druk op **Opnieuw verbinden**, vul onder **Gebruikersnaam** het juiste adres in, en druk dan op de knop. Dat kan zolang er nog niets is gekopieerd. Daarna kan het alleen als Dropbox aangeeft dat beide hetzelfde account zijn; doet Dropbox dat niet, dan verandert er niets, en zegt de pagina wat u wel kunt doen.

Wilt u één map migreren in plaats van de hele Dropbox, kies dan **Alleen één map**, onder **Bestanden** bij **Wat wilt u migreren?**. Is het account verbonden, typ dan het pad van de map, plak het adres van de map van de website van Dropbox, of druk op **Gedeelde mappen tonen** en kies een map die aan het account is toegevoegd. De pagina van de migratie zegt daarna uit welke map de bestanden worden gelezen. De boom komt in beide gevallen op dezelfde manier aan.

Een **gekoppelde gedeelde map** staat in de boom van het account en gaat mee zoals elke andere map: het pad ervan is een geldig pad voor een map. **Gedeelde mappen tonen** toont wat het account kan zien, met de paden erbij; een gedeelde map die niet is gekoppeld, staat erbij als niet aan deze Dropbox toegevoegd, want ze heeft geen pad tot het account haar toevoegt.

Op de pagina **Accounts** heeft het formulier van Dropbox ook een veld **Pad van de hoofdmap**. Is het leeg, dan lezen de migraties van het account de hele Dropbox; een pad beperkt ze tot die map.

De test vraagt Dropbox alleen naar het bovenste niveau van de hoofdmap, en antwoordt dus binnen seconden, hoe groot de Dropbox ook is; de migratie zelf loopt elke map langs. Naast het aantal mappen staat hoeveel de Dropbox bevat, uit het eigen ruimtegebruik dat Dropbox opgeeft.

## Als het account van iemand anders is {#somebody-else}

Is het Dropbox-account van een collega, een familielid of een klant, vraag dan niet om het wachtwoord. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam), en stuur de link van het laatste scherm. Die persoon drukt op **Doorgaan met Dropbox als** *het eigen account* en meldt zich aan op de pagina van Dropbox zelf; het token gaat versleuteld rechtstreeks naar de migratie, en niemand ziet het, u ook niet. Dropbox wordt gevraagd welk account zich aanmeldde, en alleen het genoemde account, met een bevestigd adres, wordt aanvaard. Daarvoor is de Dropbox-app van de dienst nodig, of [uw eigen app](#own-app) op de verbinding.

## Wat er meegaat {#what-moves}

De inhoud van de bestanden en de mappenboom. Bestandsverzoeken en de versiegeschiedenis blijven achter. Ook met wie u deelt, gaat niet mee, maar Ownpace kan dat [voor u lezen](#sharing).

Een Paper-document komt aan als export: Dropbox geeft het alleen zo af. **Wat wilt u migreren?** vraagt welk formaat onder **Bestanden**, als **Dropbox Paper-documenten**: Markdown, als voorstel, dat de Text-app van Nextcloud opent, of HTML. Elk document komt aan onder zijn eigen naam met de extensie van het formaat erachter, dus `Notities.paper` wordt `Notities.paper.md`; Paper-sjablonen volgen dezelfde keuze. Het laatste scherm, **Controleren, dan starten**, zegt het formaat nog een keer, en met **Formaat wijzigen** kiest u daar opnieuw. U kunt het formaat later wijzigen onder **Exportformaat voor Paper-documenten** op de pagina van de migratie: de volgende ronde kopieert elk document opnieuw onder de nieuwe naam, en de kopie in het oude formaat blijft staan, vermeld op de pagina Verwijderingen als eerdere export. Laat u ze liever staan, dan staat elk ervan met zijn naam op de pagina Mislukkingen. Een ander document dat Dropbox in een eigen formaat bewaart, wordt niet gekopieerd: het wacht op de pagina Mislukkingen tot u het zelf vanuit Dropbox exporteert, of het achterlaat. Alle andere bestanden gaan gewoon door. Paper-documenten die buiten uw Dropbox-bestanden staan, bij een ouder Paper-account, worden helemaal niet gezien.

Verwijderingen worden gelezen uit wat Dropbox zelf over verwijderde bestanden bijhoudt, en verder herkend door te tellen wat ontbreekt (twee schone rondes); het "terugzetten" van Dropbox wordt niet gelezen.

## Met wie u deelt {#sharing}

Ownpace kan lezen met wie u mappen en bestanden deelt in Dropbox. Dropbox heeft daar een eigen toestemming voor, dus Ownpace vraagt die alleen als u dat zegt.

1. Vink **Ownpace mag ook lezen met wie ik mappen en bestanden deel** aan, boven **Verbinden met Dropbox**.
2. Is het account al verbonden? Druk op de pagina **Accounts** op **Opnieuw verbinden**, vink het daar aan, en verbind nog één keer. Een aanmelding houdt wat u haar toen gaf.
3. Open **Delen** op de pagina van de migratie, en druk op **Opnieuw inlezen uit het oude account**.

Daarna staat elke map en elk bestand dat u deelt op de lijst, met wie erbij kan. Een grote Dropbox duurt een paar minuten. Zijn uw bestanden overgestapt, dan deelt u ze vanaf die lijst opnieuw in het nieuwe account. Eerder is er geen knop voor, en zegt de pagina wanneer het wel kan. Ownpace deelt alleen wat het heeft gekopieerd. Deelt u daar een map, dan deelt u alles wat daar in die map staat. Hebt u een map na het overstappen een andere naam gegeven? Deel die dan zelf. In het nieuwe account heeft die map nog de oude naam.

Een link die iedereen kan openen staat er ook op, zonder het adres ervan. Een nieuwe link maakt u zelf. Mappen die iemand anders met u deelt staan er niet op, en wie daar nog meer bij kan, gaat niet mee naar het nieuwe account. Links die zijn verlopen staan er ook niet op.

Hebt u in Dropbox iemands toegang ingetrokken voordat uw bestanden overstapten? Druk dan nog eens op **Opnieuw inlezen uit het oude account**. Wie er niet meer bij kan, gaat van de lijst af. Na het overstappen gaat niemand er vanzelf af, dus u kunt uw Dropbox leegmaken zonder de lijst kwijt te raken. Sla de regels over die u niet meer wilt.

Heeft iemand anders het account verbonden, met een link die u stuurde? Dan kan Ownpace dit niet lezen.

## Als de test iets meldt {#when-test-says}

- Een test die niet binnen 20 seconden antwoordt, zegt dat en houdt de verbinding, zodat u haar opnieuw kunt testen.
- **Gedeelde mappen tonen** wordt geweigerd met de eigen woorden van Dropbox, die de scope `sharing.read` noemen. Dan hebt u niet aangevinkt dat Ownpace mag lezen [met wie u deelt](#sharing), en dat is dezelfde toestemming. Migraties werken gewoon.

## Met een eigen oauth-app {#own-app}

De schermen van Dropbox staan hieronder met hun Engelse namen.

### 1. Maak de app {#own-app-create}

[Dropbox App Console](https://www.dropbox.com/developers/apps) → Create app → **Scoped access** → **Full Dropbox** (of **App folder** als de migratie altijd maar één map mag zien). Zet op het tabblad **Permissions** precies deze aan:

- `files.metadata.read`
- `files.content.read`
- `sharing.read` — niet verplicht, en ook alleen-lezen: daarmee werken **Gedeelde mappen tonen**, bij **Uw accounts verbinden**, en de lijst [met wie u deelt](#sharing). Zonder deze scope werken migraties gewoon.

**Verbinden met Dropbox** vraagt de twee scopes hierboven en `account_info.read`, die Dropbox op elke app laat staan. Om `sharing.read` vraagt de knop alleen als u dat aanvinkt. Dropbox weigert de hele aanmelding als u het aanvinkt en de app die scope niet heeft.

Verder niets. De App key en het App secret op het tabblad Settings horen in het deel **Uw eigen Dropbox-app gebruiken**, als paar: de App key onder **App-sleutel**, het App secret onder **Clientsecret**.

### 2. Het omleidingsadres {#own-app-redirect}

Wil de knop werken met uw eigen oauth-app, dan moet de app weten waarheen de browser terug moet: **Settings → OAuth 2 → Redirect URIs**. Druk één keer op **Verbinden met Dropbox** met uw App key en App secret ingevuld, en het formulier toont onder de knop het precieze adres om te registreren. Het eindigt op `/api/migrations/dropbox/callback`.

### 3. Toestemming, één keer, als het account dat u migreert {#own-app-consent}

Druk op **Verbinden met Dropbox**. Het account dat u migreert, keurt het goed op het eigen scherm van Dropbox, en het refresh-token komt vanzelf in het veld. Toegangstokens worden daar per ronde uit gemaakt; verder wordt niets langdurigs bewaard dan de App key, het App secret en dat token.
