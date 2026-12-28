# Dropbox — bestanden en Paper-documenten

Een Dropbox-migratie meldt zich aan met een Dropbox-app, die van deze dienst als die er een heeft, of uw eigen, en een refresh-token waarvoor het account dat u migreert toestemming geeft. Het leest alleen, en dat zit in de opbouw zelf: de app vraagt alleen de leesscopes, dus deze dienst kan niet in de Dropbox schrijven, ook niet als hij dat zou willen. Dat is een afgedwongen garantie, geen belofte op papier.

## Wat u nodig hebt {#before}

- Het Dropbox-account waarvan u de bestanden migreert, en de aanmelding ervan.
- Moet er maar één map mee: het pad ervan, zoals `/Team Docs`.

## Verbinden {#connect}

### Dropbox {#dropbox}

Bij **Uw accounts verbinden** vraagt het formulier van Dropbox het adres van het account, onder **Gebruikersnaam**, en een **Refresh-token**, dat de knop invult.

**De korte weg: druk op Verbinden met Dropbox.** Heeft deze dienst een eigen Dropbox-app, dan tonen **Migratie starten** en de pagina **Accounts** een knop **Verbinden met Dropbox** onder het adres. De knop opent het toestemmingsscherm van Dropbox voor het account dat u migreert. Keurt dat account het goed, dan komt het refresh-token vanzelf in het veld, en wordt het account in één keer bewaard en getest. U typt niets, en het geheim van de app verlaat de server niet. U kunt ook uw eigen oauth-app gebruiken: open **Uw eigen Dropbox-app gebruiken** en vul de **App-sleutel** en het **Clientsecret** in, als paar. [Met een eigen oauth-app](#own-app) heeft de stappen.

Dropbox biedt het account aan waarmee deze browser daar is aangemeld, en dat hoeft niet het account te zijn dat u bedoelt. Daarom wordt het account dat zich aanmeldt vergeleken met het adres onder **Gebruikersnaam**, of, als u op de pagina **Accounts** op **Opnieuw verbinden** drukt, met het bewaarde account. Is het een ander, dan wordt er niets bewaard, en zegt de pagina welk account zich aanmeldde. Meld u in deze browser af bij Dropbox, en druk opnieuw op de knop. Is het account bewaard met een tikfout, of onder een ander adres van hetzelfde account? Druk op **Opnieuw verbinden**, vul onder **Gebruikersnaam** het juiste adres in, en druk dan op de knop. Dat kan zolang er nog niets is gekopieerd. Daarna kan het alleen als Dropbox aangeeft dat beide hetzelfde account zijn; doet Dropbox dat niet, dan verandert er niets, en zegt de pagina wat u wel kunt doen.

Wilt u één map migreren in plaats van de hele Dropbox, kies dan **Alleen één map**, onder **Bestanden** bij **Wat wilt u migreren?**. Is het account verbonden, typ dan het pad van de map, plak het adres van de map van de website van Dropbox, of druk op **Gedeelde mappen tonen** en kies een map die aan het account is toegevoegd. De pagina van de migratie zegt daarna uit welke map de bestanden worden gelezen. De boom komt in beide gevallen op dezelfde manier aan.

Een **gekoppelde gedeelde map** staat in de boom van het account en gaat mee zoals elke andere map: het pad ervan is een geldig pad voor een map. **Gedeelde mappen tonen** toont wat het account kan zien, met de paden erbij; een gedeelde map die niet is gekoppeld, staat erbij als niet aan deze Dropbox toegevoegd, want ze heeft geen pad tot het account haar toevoegt.

Op de pagina **Accounts** heeft het formulier van Dropbox ook een veld **Pad van de hoofdmap**. Is het leeg, dan lezen de migraties van het account de hele Dropbox; een pad beperkt ze tot die map.

De test vraagt Dropbox alleen naar het bovenste niveau van de hoofdmap, en antwoordt dus binnen seconden, hoe groot de Dropbox ook is; de migratie zelf loopt elke map langs. Naast het aantal mappen staat hoeveel de Dropbox bevat, uit het eigen ruimtegebruik dat Dropbox opgeeft.

## Als het account van iemand anders is {#somebody-else}

Is het Dropbox-account van een collega, een familielid of een klant, vraag dan niet om het wachtwoord. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam), en stuur de toegangslink van het laatste scherm. Die persoon drukt op **Doorgaan met Dropbox als** *het eigen account* en meldt zich aan op de pagina van Dropbox zelf; het token gaat versleuteld rechtstreeks naar de migratie, en niemand ziet het, u ook niet. Dropbox wordt gevraagd welk account zich aanmeldde, en alleen het genoemde account, met een bevestigd adres, wordt aanvaard. Daarvoor is de Dropbox-app van de dienst nodig, of [uw eigen app](#own-app) op de verbinding.

## Wat er meegaat {#what-moves}

De inhoud van de bestanden en de mappenboom. De deelinstellingen (met wie iets gedeeld is), bestandsverzoeken en de versiegeschiedenis blijven achter.

Een Paper-document komt aan als export: Dropbox geeft het alleen zo af. **Wat wilt u migreren?** vraagt welk formaat onder **Bestanden**, als **Dropbox Paper-documenten**: Markdown, als voorstel, dat de Text-app van Nextcloud opent, of HTML. Elk document komt aan onder zijn eigen naam met de extensie van het formaat erachter, dus `Notities.paper` wordt `Notities.paper.md`; Paper-sjablonen volgen dezelfde keuze. Het laatste scherm, **Controleren, dan starten**, zegt het formaat nog een keer, en met **Formaat wijzigen** kiest u daar opnieuw. U kunt het formaat later wijzigen onder **Exportformaat voor Paper-documenten** op de pagina van de migratie: de volgende ronde kopieert elk document opnieuw onder de nieuwe naam, en de kopie in het oude formaat blijft staan, vermeld op de pagina Verwijderingen als eerdere export. Laat u ze liever staan, dan staat elk ervan met zijn naam op de pagina Mislukkingen. Een ander document dat Dropbox in een eigen formaat bewaart, wordt niet gekopieerd: het wacht op de pagina Mislukkingen tot u het zelf vanuit Dropbox exporteert, of het achterlaat. Alle andere bestanden gaan gewoon door. Paper-documenten die buiten uw Dropbox-bestanden staan, bij een ouder Paper-account, worden helemaal niet gezien.

Verwijderingen worden gelezen uit wat Dropbox zelf over verwijderde bestanden bijhoudt, en verder herkend door te tellen wat ontbreekt (twee schone rondes); het "terugzetten" van Dropbox wordt niet gelezen.

## Als de test iets meldt {#when-test-says}

- Een test die niet binnen 20 seconden antwoordt, zegt dat en houdt de verbinding, zodat u haar opnieuw kunt testen.
- Het bekijken van gedeelde mappen wordt geweigerd met de eigen woorden van Dropbox, die de scope `sharing.read` noemen, als de app zonder die scope is gemaakt, of als het token van **Verbinden met Dropbox** komt, dat er niet om vraagt. Migraties werken gewoon; alleen het bekijken heeft hem nodig.

## Stoppen {#leaving}

Een toestemming trekt u in bij Dropbox, in de instellingen van het account onder **Connected apps**. Met [uw eigen oauth-app](#own-app) trekt het verwijderen van de app in de App Console elke toestemming in die eraan is gegeven.

## Met een eigen oauth-app {#own-app}

De schermen van Dropbox staan hieronder met hun Engelse namen.

### 1. Maak de app {#own-app-create}

[Dropbox App Console](https://www.dropbox.com/developers/apps) → Create app → **Scoped access** → **Full Dropbox** (of **App folder** als de migratie altijd maar één map mag zien). Zet op het tabblad **Permissions** precies deze aan:

- `files.metadata.read`
- `files.content.read`
- `sharing.read` — niet verplicht, en ook alleen-lezen: daarmee werkt **Gedeelde mappen tonen**, bij **Uw accounts verbinden**. Zonder deze scope werken migraties gewoon; het bekijken krijgt dan de eigen weigering van Dropbox, die de scope noemt. **Verbinden met Dropbox** vraagt alleen de twee scopes hierboven en `account_info.read`, die Dropbox op elke app laat staan, dus met een token van die knop werkt het bekijken niet, ook niet als de app `sharing.read` heeft.

Verder niets. De App key en het App secret op het tabblad Settings horen in het deel **Uw eigen Dropbox-app gebruiken**, als paar: de App key onder **App-sleutel**, het App secret onder **Clientsecret**.

### 2. Het omleidingsadres {#own-app-redirect}

Wil de knop werken met uw eigen oauth-app, dan moet de app weten waarheen de browser terug moet: **Settings → OAuth 2 → Redirect URIs**. Druk één keer op **Verbinden met Dropbox** met uw App key en App secret ingevuld, en het formulier toont onder de knop het precieze adres om te registreren. Het eindigt op `/api/migrations/dropbox/callback`.

### 3. Toestemming, één keer, als het account dat u migreert {#own-app-consent}

Druk op **Verbinden met Dropbox**. Het account dat u migreert, keurt het goed op het eigen scherm van Dropbox, en het refresh-token komt vanzelf in het veld. Toegangstokens worden daar per ronde uit gemaakt; verder wordt niets langdurigs bewaard dan de App key, het App secret en dat token.
