# Microsoft 365 — mail, agenda's, contacten, OneDrive en taken

Verbindt u één Microsoft-account? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest, kaart voor kaart.

## Wat u nodig hebt {#before}

- Het adres van het Microsoft-account, en het wachtwoord ervan. Dat kan een persoonlijk account zijn, of een account van werk of school.
- De telefoon die bij dat account hoort. Microsoft vraagt soms om een code.

Is het een account van werk of school? Dan moet soms een beheerder Ownpace eerst goedkeuren. Voor een persoonlijk account is dat niet nodig.

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies de kaart **Microsoft 365-account**.
3. Vul onder **Gebruikersnaam** het adres van het account in.
4. Kijk onder **Wat dit account gaat leveren** wat er is aangevinkt. Microsoft vraagt alleen daarvoor toestemming.
5. Druk op **Verbinden met Microsoft**.

Start u een migratie? Daar staan dezelfde kaart en dezelfde knop.

## Wat u bij Microsoft ziet {#at-the-provider}

Microsoft opent in een eigen venster, en vraagt drie dingen.

- Welk account. Kies het account dat u hebt ingevuld.
- Uw wachtwoord, en soms een code op uw telefoon.
- Of Ownpace bij het account mag. Microsoft toont wat Ownpace wil lezen. Ga akkoord.

Ownpace vraagt alleen om te lezen. Het kan in dit account niets wijzigen of verwijderen.

Daarna sluit het venster vanzelf. De pagina zegt dat u bent aangemeld, en test het account.

## Als het niet lukt {#if-it-fails}

- Er opent geen venster. Uw browser hield het tegen. De pagina toont dan een link naar Microsoft. Druk daarop.
- U koos bij Microsoft een ander account. Er is dan niets opgeslagen. Druk opnieuw op **Verbinden met Microsoft** en kies het juiste.
- Microsoft zegt dat een beheerder moet goedkeuren. Opnieuw proberen helpt dan niet. Vraag de beheerder van uw organisatie om Ownpace goed te keuren.
- De pagina is geopend in een andere app, zoals een chat- of mailapp. Open haar in uw gewone browser.
- De test noemt een code die u niet kent. [Als de test iets meldt](#when-test-says) zegt wat elke melding betekent.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

De toegang haalt u altijd zelf weer weg. Dat doet u bij Microsoft: [My Account](https://myaccount.microsoft.com), dan Privacy, dan **Apps and services you have given access to**.

Verwijder het account ook op de pagina **Accounts**. Dan bewaart Ownpace de aanmelding niet langer. De toestemming bij Microsoft blijft staan tot u haar daar weghaalt, want Microsoft biedt ons geen manier om dat voor u te doen.

## Verbinden {#connect}

Vanaf hier staat alles per kaart, en wat een beheerder nodig heeft.

De kaart **Microsoft 365-account** meldt zich aan met een **appregistratie in Microsoft Entra ID** en een refresh-token waarvoor het account dat u migreert toestemming geeft. Die kaart leest alleen, en dat zit in de opbouw zelf: de toestemming vraagt alleen de gedelegeerde `.Read`-rechten die onder [Met een eigen oauth-app](#own-app) staan, dus deze dienst kan niet in het postvak, de agenda's, de contacten of OneDrive schrijven, ook niet als hij dat zou willen. Dat is een afgedwongen garantie, geen belofte op papier. De kaarten **Via de Graph-API** en **Via IMAP** werken anders, met de registratie van een beheerder: zie [de registratie die deze twee kaarten nodig hebben](#application).

**De meeste mensen hebben alleen de eerste kaart nodig.** Heeft deze dienst een eigen registratie, dan tonen **Migratie starten** en de pagina **Accounts** een knop **Verbinden met Microsoft**, en hoeft u niets onder [Met een eigen oauth-app](#own-app) te doen. Lees dat deel alleen als u liever uw eigen registratie gebruikt.

Wat u daarbij nodig kunt hebben:

- Als uw organisatie wil dat een beheerder apps goedkeurt: die beheerder. De toestemming zegt het als dat nodig is; zie [Als de test iets meldt](#when-test-says).
- Voor de kaarten **Via IMAP** en **Via de Graph-API**, die op de pagina **Accounts** onder **Meer manieren om te verbinden** staan: een appregistratie in uw eigen tenant, met toestemming van een beheerder. Zie [de registratie die ze nodig hebben](#application).

### Microsoft 365-account {#microsoft}


Verbindt u dit account voor het eerst? Begin dan bij [Wat u aanklikt](#press).
Eén Microsoft 365-account, één aanmelding: e-mail, agenda's, contacten en OneDrive, wat u aanvinkt.

**De korte weg: druk op Verbinden met Microsoft.** De knop opent het toestemmingsscherm van Microsoft voor het account dat u migreert. Keurt dat account het goed, dan komt het refresh-token vanzelf in het veld **Refresh-token**, en wordt de verbinding in één keer bewaard en getest. U typt niets, en het clientsecret verlaat de server niet.

Het scherm vraagt eerst **welk account**, en dat is met opzet: kies het account onder **Gebruikersnaam**. Zonder die vraag geeft iemand die al met het verkeerde Microsoft-account is aangemeld stilzwijgend toestemming voor dát account, en leest de migratie het verkeerde postvak. Dat ziet eruit als succes, tot iemand merkt wiens mail er is aangekomen. Daarom wordt het account dat zich aanmeldt ook vergeleken met dat adres, of, als u op **Opnieuw verbinden** drukt, met het bewaarde account. Is het een ander, dan wordt er niets bewaard, en zegt de pagina welk account zich aanmeldde en welk account was genoemd. Zegt Microsoft niet welk account zich heeft aangemeld, dan vraagt de pagina het u voordat er iets wordt bewaard. Is het account bewaard met een tikfout, of onder een ander adres van hetzelfde account? Druk op **Opnieuw verbinden**, vul onder **Gebruikersnaam** het juiste adres in, en druk dan op de knop. Dat kan zolang er nog niets is gekopieerd. Daarna kan het alleen als Microsoft aangeeft dat beide hetzelfde account zijn; doet Microsoft dat niet, dan verandert er niets, en zegt de pagina wat u wel kunt doen.

U kunt ook uw eigen registratie gebruiken: open **Uw eigen appregistratie gebruiken** en vul de **Client-ID (applicatie-ID)** en het **Clientsecret** in, **als paar**. Een half paar wordt geweigerd en niet aangevuld met de andere helft van deze dienst: een client-ID die niet van deze dienst is, samen met een geheim dat dat wel is, zou Entra uren later weigeren, midden in een ronde. [Met een eigen oauth-app](#own-app) heeft de stappen.

#### Wat de test laat zien {#what-test-shows}

**Testen** leest eerst bij Microsoft terug waarvoor toestemming is gegeven, en de labels op de verbinding zeggen dus welke onderdelen het account echt heeft toegestaan. Een onderdeel dat u aanvinkte, toont zijn agenda's, mappen, adresboeken of lijsten met een aantal. Een onderdeel dat u niet aanvinkte, toont de scope die het nodig heeft en het vinkje dat die toevoegt: verbind het account dan opnieuw, met dat onderdeel aangevinkt. Achter **Gevonden:** staat wat snel te weten is: de ruimte die OneDrive gebruikt, het aantal berichten in de mappen van het postvak, en het aantal contacten per adresboek.

### Via de Graph-API {#graph}

**Via IMAP** en **Via de Graph-API** melden zich aan met uw eigen registratie, met **toepassingsrechten** die een beheerder in uw eigen tenant verleent. Dat is wat een beheerder nodig heeft die de postvakken van anderen migreert; de gedelegeerde toestemming van de kaart **Microsoft 365-account** kan dat nooit. Vink daarvoor bij **Wat wilt u migreren?** onder Microsoft 365 **E-mail** aan, beantwoord **Is dit een bedrijfsaccount met een beheerder?** met **Ja**, en kies **Via de app van uw organisatie, met Microsoft Graph** of **Via de app van uw organisatie, met IMAP**. **Uw accounts verbinden** vraagt dan het adres van het postvak, onder **Gebruikersnaam**, en de **Tenant-ID**, de **Client-ID (applicatie-ID)** en het **Clientsecret** van die registratie.

Beide kaarten lezen de mail van één postvak. Agenda's, contacten, OneDrive en To Do lopen via de kaart **Microsoft 365-account**.

Deze kaart leest het postvak via Microsoft Graph, met één Microsoft Graph-recht: [Via de Graph-API: het recht in Microsoft Graph](#application-graph).

### Via IMAP {#oauth2}

Dezelfde vier velden als bij **Via de Graph-API**; deze kaart leest het postvak via IMAP. Het recht dat ze nodig heeft, is geen Microsoft Graph-recht. IMAP hoort bij Exchange Online, dus het recht en het postvak worden daar gegeven: [Via IMAP: het recht in Exchange Online](#application-imap).

### De registratie die deze twee kaarten nodig hebben {#application}

Deze twee kaarten vragen altijd een eigen registratie, wat deze dienst ook heeft. Daarom staan de stappen hier en niet onder [Met een eigen oauth-app](#own-app). Een beheerder van uw Microsoft 365-organisatie doet ze één keer. Microsoft toont zijn beheercentra in de taal van uw browser; hieronder staan de schermen met hun Engelse namen, zoals Microsoft ze in zijn documentatie noemt.

1. [Entra-beheercentrum](https://entra.microsoft.com) → Identity → Applications → **App registrations** → New registration. Kies **Accounts in this organizational directory only**, laat het omleidingsadres leeg en registreer.
2. Kopieer op de pagina Overview de **Application (client) ID** en de **Directory (tenant) ID**. Die horen in de velden **Client-ID (applicatie-ID)** en **Tenant-ID** van het formulier.
3. **Certificates & secrets** → New client secret. Kopieer de **Value** meteen, want Entra toont die maar één keer. Die hoort in het veld **Clientsecret**.
4. Voeg het recht toe van de kaart die u gebruikt, en geef er als beheerder toestemming voor: de twee delen hieronder hebben de stappen. Een toepassingsrecht heeft geen aangemelde persoon om het aan te vragen, dus het werkt pas als een beheerder toestemming heeft gegeven.

Er komt geen refresh-token aan te pas: deze kaarten melden zich aan als de toepassing zelf, en het formulier vraagt er ook geen.

#### Via de Graph-API: het recht in Microsoft Graph {#application-graph}

**API permissions** → **Add a permission** → **Microsoft Graph** → **Application permissions**. Voeg toe:

- `Mail.Read` — "Read mail in all mailboxes": de mappen van het postvak en de berichten erin, elk bericht zoals Microsoft het bewaart.

Verder niets: de kaart leest mail, en dit ene recht dekt dat. Druk daarna op **Grant admin consent for** uw organisatie, en bevestig.

**Weet hoe ver dit recht reikt voordat u het verleent.** Als toepassingsrecht kan `Mail.Read` elk postvak in de organisatie lezen, niet alleen het postvak dat u in het formulier invult. Deze dienst leest alleen het postvak dat het account noemt, en schrijft er nooit in. Exchange Online kan een toepassing in plaats daarvan `Mail.Read` geven voor alleen de postvakken die u noemt; Microsoft beschrijft dat als Role Based Access Control for Applications in Exchange Online. Dat vervangt deze stap, het beperkt hem niet: een `Mail.Read` waarvoor hier toestemming is gegeven, reikt tot elk postvak, wat Exchange ook zegt. Een beheerder die de smallere weg wil, verleent `Mail.Read` hier dus niet, en kent in Exchange de toepassingsrol toe met een bereik.

#### Via IMAP: het recht in Exchange Online {#application-imap}

Deze kaart meldt zich als de toepassing aan bij de IMAP-server van Exchange Online. Zo'n token omvat alleen rechten die bij **Office 365 Exchange Online** zijn gegeven; een Microsoft Graph-recht helpt hier dus niet, hoe het ook heet.

1. **API permissions** → **Add a permission** → **APIs my organization uses** → zoek **Office 365 Exchange Online** → **Application permissions**. Voeg toe:

   - `IMAP.AccessAsApp` — IMAP-toegang tot postvakken, als de toepassing.

2. Druk op **Grant admin consent for** uw organisatie, en bevestig.
3. Registreer de toepassing in Exchange Online. Een Exchange-beheerder doet dat in Exchange Online PowerShell, na één keer `Install-Module -Name ExchangeOnlineManagement`:

```
Connect-ExchangeOnline -UserPrincipalName <uw beheerdersadres>
New-ServicePrincipal -AppId <Application (client) ID> -ObjectId <Object ID onder Enterprise applications>
```

De Object ID is die op de pagina Overview van de toepassing onder **Enterprise applications**, niet die onder **App registrations**. Met de verkeerde mislukt de aanmelding van de kaart.

4. Geef de toepassing het postvak dat de kaart leest. `Get-ServicePrincipal | fl` toont de service-principal die u net registreerde, met zijn identiteit:

```
Add-MailboxPermission -Identity <adres van het postvak> -User <identiteit van de service-principal> -AccessRights FullAccess
```

Herhaal stap 4 voor elk postvak dat de kaart moet lezen. FullAccess is het recht dat Microsoft hiervoor beschrijft, en daarmee zou een toepassing het postvak ook kunnen wijzigen, niet alleen lezen. Dat deze kaart alleen leest, is dus een eigenschap van deze dienst, niet iets wat Microsoft afdwingt. Bij **Via de Graph-API** dwingt Microsoft het wel af: `Mail.Read` kan alleen lezen.

### De toestemming van een beheerder intrekken {#application-leaving}

Verwijderen wij uw inloggegevens, dan blijft een toestemming bij Microsoft staan tot iemand haar daar weghaalt. Een verwijderingsbewijs zegt dat met zoveel woorden, want het zijn twee verschillende dingen.

De toestemming van een **beheerder** — die van **Via IMAP** en **Via de Graph-API** — staat ergens anders, en alleen een beheerder kan haar weghalen: Entra → Enterprise applications → Permissions.

Voor **Via IMAP** neemt een Exchange-beheerder daarnaast het postvak terug met `Remove-MailboxPermission`, en haalt hij de toepassing uit Exchange Online met `Remove-ServicePrincipal`. Wie de appregistratie verwijdert, zorgt dat de toepassing zich helemaal niet meer kan aanmelden.

## Wat er meegaat {#what-moves}

De kaart **Microsoft 365-account** is één verbinding met één gedelegeerde toestemming, voor **vier onderdelen**: e-mail, agenda's, contacten en OneDrive, wat u aanvinkt.

**E-mail** komt aan in de mappen waarin u hem bewaarde. Staat een bericht in twee mappen, zoals een e-mail aan uzelf in Postvak IN en in Verzonden items? Dan staat het in het nieuwe account ook in allebei. Schrijft iemand nog aan een e-mail? Een concept wordt gekopieerd als er een dag niets aan is veranderd. Met **Synchroniseer nu** gaat het meteen mee, zoals het dan is.

**Een afspraak die in twee agenda's staat**, bijvoorbeeld in die van het team en in die van uzelf, staat in het nieuwe account ook in allebei.

**Taken** zijn Microsoft To Do. Vinkt u ze aan, dan vraagt de toestemming ook `Tasks.Read`. Elke To Do-lijst wordt een takenlijst in het nieuwe account, en elke taak houdt haar titel, notities, status, belang, vervaldatum, checklist en herhaling.

**Een zoekmap in Outlook** toont e-mail die in andere mappen staat. Die e-mail komt mee in de map waar hij staat. De zoekmap zelf komt niet mee.

**Een OneNote-notitieblok** in uw OneDrive gaat niet mee, want Microsoft geeft het niet als bestand. Wilt u de notities houden? Exporteer ze dan eerst uit OneNote, bijvoorbeeld als pdf, en zet die in uw OneDrive. **Een snelkoppeling** naar een map die iemand anders met u deelt, gaat ook niet mee. Na de eerste kopie staan ze allebei op de pagina **Niet gekopieerd**, elk met één regel.

### Nog niet: bestanden in SharePoint en Teams, en het onlinearchief {#not-yet}

**Bestanden** is de OneDrive van het account dat zich aanmeldt, en verder niets. De bibliotheken van een SharePoint-site, de bestanden van een Teams-kanaal (die in zo'n bibliotheek staan) en bestanden die anderen met u deelden, worden nog niet gelezen. Tot dat wel gebeurt: kopieer de bestanden die u nodig hebt naar uw eigen OneDrive voordat u start, bijvoorbeeld met **Kopiëren naar** in SharePoint, dan komen ze mee met de rest.

**E-mail** is het postvak zelf. Exchange kan daarnaast een **onlinearchief** bewaren, en volgens het standaardbeleid van Microsoft gaat mail van meer dan twee jaar oud daar vanzelf naartoe. Geen van de kaarten leest het onlinearchief, dus die mail wordt niet gekopieerd en niet geteld. De map **Archief** in uw postvak is iets anders, en gaat wel mee. Zet voordat u start de mappen van het onlinearchief in Outlook terug in het postvak, als daar ruimte is, en vraag een beheerder het beleid dat mail naar het archief zet even stop te zetten, anders gaat de mail terug.

### Een nieuw adres, als het uwe niet mee kan {#new-address}

Een adres dat eindigt op `@outlook.com`, `@hotmail.com`, `@live.com` of `@msn.com`, of op een lokale versie daarvan, zoals `@hotmail.nl` of `@live.be`, hoort bij Microsoft en kan dus niet mee. Een adres op de `.onmicrosoft.com`-naam van uw organisatie kan ook niet mee. Heeft het oude account zo'n adres, dan toont **Migratie starten** een stap **Uw nieuwe adres**, waarin u zegt welk adres het vervangt. Staat het adres van uw nieuwe account op een ander domein dan het oude, dan vraagt de stap er ook vanzelf naar; kies **Nee, laat het zoals het is** als dat adres maar tijdelijk is, tot uw eigen domein meekomt. Vink voor elk ander adres dat de stap niet herkent bij **Waar gaat het naartoe?** het vakje **Ik krijg ook een ander e-mailadres** aan, dan volgt dezelfde stap. Contacten met het oude adres krijgen het nieuwe als eerste adres en houden het oude, zodat oude mail de persoon nog vindt. Afspraken en taken die u zelf hebt gemaakt, noemen u met het nieuwe adres, zodat u ze kunt blijven wijzigen. De **Deel-checklist** stelt het nieuwe adres voor u voor. Uw mail wordt nooit gewijzigd: elk bericht blijft precies zoals het is verstuurd. Niemand krijgt iets toegestuurd. Het nieuwe adres wijzigt u achteraf op uw pagina.

**Afspraken die al voorbij zijn, houden het oude adres**, als vastlegging van wat er is gebeurd, en taken die al waren afgerond of geannuleerd ook; de rest krijgt het nieuwe. Een afspraak is voorbij als hij, en bij een terugkerende afspraak de laatste keer, was afgelopen voordat de migratie begon, en een taak als die toen al klaar was. Een taak die u later afrondt, houdt het nieuwe adres.

## Als de test iets meldt {#when-test-says}

Twee weigeringen zijn **beleid van de tenant**, en opnieuw proberen helpt niet:

- **`AADSTS65001`** — de gebruiker of beheerder heeft geen toestemming gegeven. Moet in de tenant een beheerder apps goedkeuren, dan moet een beheerder deze app goedkeuren voordat de persoon toestemming kan geven.
- **`AADSTS90094`** — de tenant laat gebruikers helemaal geen toestemming geven aan apps. Alleen een beheerder kan dat, en pas nadat de registratie in die tenant is toegelaten.

Beide verschijnen als zinnen en niet als codes, zodat wie ze leest weet dat hij iemand moet vragen, en niet nog eens op de knop moet drukken.

Met een eigen registratie betekent **`AADSTS700016`** — "Application with identifier '…' was not found in the directory '…'" — dat de instelling [supported account types](#own-app-account-types) niet klopt, niet dat er een tikfout in de client-ID zit.

Klopte de **Tenant-ID** van een bewaard account niet? Druk op de pagina **Accounts** bij dat account op **Inloggegevens vervangen**, en vul de juiste in, met het **Clientsecret** erbij. Dat kan zolang er nog niets is gekopieerd.

## Met een eigen oauth-app {#own-app}

### De kaart Microsoft 365-account, met uw eigen registratie {#own-app-account}

[Entra-beheercentrum](https://entra.microsoft.com) → Identity → Applications → **App registrations** → New registration. De schermen staan hier met hun Engelse namen, zoals hierboven.

#### Het keuzerondje dat hier het meest uitmaakt {#own-app-account-types}

**Supported account types.** Kies **Accounts in any organizational directory (Any Microsoft Entra ID tenant — Multitenant) and personal Microsoft accounts**, tenzij u bewust iets bouwt voor precies één organisatie.

**Dit is de instelling die stil misgaat.** Een registratie voor één tenant werkt voor u, werkt in uw tests en werkt voor iedereen in uw eigen organisatie, en faalt bij het eerste account in een andere organisatie, met:

```
AADSTS700016: Application with identifier '…' was not found in the directory '…'
```

Dat lijkt op een tikfout in de client-ID, maar dat is het niet.

Is uw registratie met opzet voor één tenant, beantwoord dan **Is dit een bedrijfsaccount met een beheerder?** met **Ja** en typ de Directory (tenant) ID in **Tenant-ID**, zodat de toestemming in uw directory plaatsvindt. Laat het anders leeg.

#### Omleidingsadres {#own-app-redirect}

Platform **Web**, met het exacte adres waarop deze dienst antwoordt. Het eindigt op:

```
/api/migrations/microsoft/callback
```

Het scherm toont het hele adres bij elke poging, dus u hoeft niet te raden: druk één keer op de knop en registreer wat hij toont. Het moet geregistreerd zijn **voordat** de eerste toestemming kan werken.

#### Rechten {#own-app-permissions}

API permissions → Add a permission → **Microsoft Graph** → **Delegated permissions**. Voeg precies deze toe:

- `Mail.Read` — de mail van de aangemelde gebruiker
- `Calendars.Read` — diens agenda's
- `Contacts.Read` — diens contacten
- `Files.Read` — diens eigen OneDrive
- `Tasks.Read` — diens Microsoft To Do-lijsten, alleen gevraagd als Taken is aangevinkt
- `offline_access` — het refresh-token, waarzonder de toestemming na een uur vervalt

**Verder niets, en zeker niet de `.All`-varianten.** `Files.Read.All` zou de OneDrive van de hele tenant lezen; `Files.Read` leest de eigen OneDrive van de aangemelde gebruiker. Deze dienst migreert het account dat u verbindt, en een token dat niet verder reikt, is daar de goedkoopste garantie voor.

**Geef hier geen beheerderstoestemming.** Dit zijn gedelegeerde rechten: de persoon van wie het account is, keurt ze zelf goed op het toestemmingsscherm, en daar is de knop voor.

#### Het clientsecret {#own-app-secret}

Certificates & secrets → New client secret. Kopieer de **Value** meteen; Entra toont hem maar één keer. De **Application (client) ID** op de pagina Overview is de andere helft. Vul beide in onder **Uw eigen appregistratie gebruiken**, en druk op **Verbinden met Microsoft**.
