# CalDAV, CardDAV en WebDAV — agenda's, contacten en bestanden op een server

Verbindt u een account op een server voor agenda's, contacten of bestanden? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest.

## Wat u nodig hebt {#before}

- De naam van de server en de poort. Meestal is dat 443.
- De gebruikersnaam van het account.
- Een wachtwoord. Biedt de server een app-wachtwoord, gebruik dan dat.

Er zijn drie kaarten. **CalDAV** is voor agenda's en taken, **CardDAV** voor contacten en **WebDAV** voor bestanden. Staat uw nieuwe account op een Nextcloud? Dan is de kaart **Nextcloud** eenvoudiger.

Is het account van iemand anders? Lees dan [Als het account van iemand anders is](#somebody-else).

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies **Bronnen** voor het oude account, of **Bestemmingen** voor het nieuwe. Kies dan de kaart onder **Meer manieren om te verbinden**.
3. Vul onder **Host** de naam van de server in. Laat **Poort** staan als uw server geen andere gebruikt.
4. Vul **Gebruikersnaam** en **Wachtwoord** in.
5. Druk op **Toevoegen en testen**.

De test schrijft niets, en zegt wat hij vond. Start u een migratie? Daar staat hetzelfde formulier.

## Wat u bij uw aanbieder ziet {#at-the-provider}

Er is geen knop om toestemming te geven. Het wachtwoord is de toegang. U zoekt de gegevens daarom zelf op.

- De naam van de server en de poort staan op de hulppagina's van uw aanbieder. Zoek daar op CalDAV, CardDAV of WebDAV.
- Een app-wachtwoord maakt u in de instellingen van uw account, als de server dat biedt.
- Staan de agenda's achter een pad, zoals bij een Nextcloud? Dan hebt u het volledige adres nodig, voor het vak **DAV-basis-URL**.

## Als het niet lukt {#if-it-fails}

- De test zegt dat de server de inloggegevens niet accepteerde. Controleer de gebruikersnaam en het wachtwoord. Gebruik een app-wachtwoord als de server dat vraagt.
- De test zegt dat de server antwoordde met een getal, zoals 404. Dan leidt het adres niet naar uw agenda's, contacten of bestanden. Controleer **Host** en **Poort**, of vul het volledige adres in bij **DAV-basis-URL**.
- Er komt geen antwoord. De test wacht twintig seconden en zegt het dan. Probeer het opnieuw.
- De test meldt iets anders. [Als de test iets meldt](#when-test-says) zegt meer.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

Verwijder het account op de pagina **Accounts**. Dan is de kopie van het wachtwoord bij Ownpace weg.

Bij de server blijft het wachtwoord geldig. Trek daar het app-wachtwoord in, of wijzig het wachtwoord. Dat kan alleen de houder van het account.

Een migratie verwijdert u onder **Migraties**. Wat al gekopieerd is, blijft in het nieuwe account staan.

## Verbinden {#connect}

Drie kaarten voor drie soorten gegevens, met dezelfde velden: **CalDAV** voor agenda's en takenlijsten, **CardDAV** voor contacten en **WebDAV** voor bestanden. Ze werken in beide richtingen: naar een server waar u naartoe gaat, en vanaf een server die u verlaat ([CalDAV voor het oude account](#caldav-source) en de twee delen daarna). Veel servers bieden alle drie aan onder één account. Elke kaart omvat alleen haar eigen soort, dus elke soort gaat naar haar eigen kaart, en **Migratie starten** maakt voor elk een migratie. Is uw server een Nextcloud, dan combineert de kaart **Nextcloud** de drie in één account: zie [de Nextcloud-handleiding](nextcloud.md). Deze dienst meldt zich aan met een gebruikersnaam en een wachtwoord; er is geen knop om toestemming te geven.

Bij **Waar gaat het naartoe?** heeft elke soort gegevens een eigen rij. Kies in de lijst van de rij, onder **Een nieuw account**, **CalDAV toevoegen** voor agenda's en taken, **CardDAV toevoegen** voor contacten of **WebDAV toevoegen** voor bestanden; het formulier van de kaart opent onder de rijen. De drie kaarten vragen dezelfde velden; [De velden](#fields) hieronder zegt wat in elk vak hoort. Druk daarna op **Aanmelding controleren**; daarmee wordt het account getest. De test schrijft niets: hij meldt zich aan en toont wat het account omvat (**Omvat:**) en wat hij vond (**Gevonden:**).

Wat u klaarzet, in meer woorden:

- Een account op de nieuwe server dat al bestaat, met genoeg ruimte voor wat eraan komt. Deze dienst maakt zelf geen accounts aan.
- De naam van de server en de poort, of het volledige adres als de DAV-root van de server niet op de hostroot staat.
- De gebruikersnaam van het account en een wachtwoord. Gebruik waar de server dat aanbiedt een app-specifiek wachtwoord in plaats van de gewone login: dat kan ingetrokken worden zonder het wachtwoord van de persoon te wijzigen.

### CalDAV {#caldav}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Voor agenda's en takenlijsten. Vul **Host**, **Poort**, **Gebruikersnaam** en **Wachtwoord** in zoals onder [De velden](#fields) staat. De test zoekt de agenda's van het account op vanaf de server. De migratie schrijft nieuwe agenda's onder het adres van de server, of onder **DAV-basis-URL** als die is ingevuld, in `calendars/` met de gebruikersnaam erachter: de indeling die Nextcloud gebruikt. Op een server die zijn agenda's elders bewaart, kan de test slagen en het schrijven van de migratie toch mislukken.

### CardDAV {#carddav}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Voor contacten. Vul **Host**, **Poort**, **Gebruikersnaam** en **Wachtwoord** in zoals onder [De velden](#fields) staat. De test zoekt de adresboeken van het account op vanaf de server. De migratie schrijft nieuwe adresboeken onder het adres van de server, of onder **DAV-basis-URL** als die is ingevuld, in `addressbooks/users/` met de gebruikersnaam erachter: de indeling die Nextcloud gebruikt. Op een server die zijn adresboeken elders bewaart, kan de test slagen en het schrijven van de migratie toch mislukken.

### WebDAV {#webdav}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Voor bestanden. Vul **Host**, **Poort**, **Gebruikersnaam** en **Wachtwoord** in zoals onder [De velden](#fields) staat. WebDAV kent geen vaste indeling: de bestanden komen in de map waar het adres naartoe leidt. Met alleen een host en een poort is dat de hoofdmap van de server. Horen ze in de bestanden van uw eigen account, vul dan het volledige WebDAV-adres van die map in bij **DAV-basis-URL**. Een Nextcloud toont dat adres onderaan de pagina met bestandsinstellingen; voor een Nextcloud is [de kaart Nextcloud](nextcloud.md) eenvoudiger.

### De velden {#fields}

- **Host**: de naam van de server, zoals `dav.example.com`: alleen de naam, zonder `https://` ervoor.
- **Poort**: ingevuld met `443`, dat de meeste servers gebruiken. Verander die alleen als uw server een andere poort gebruikt. Er is geen vakje voor SSL/TLS: deze dienst spreekt de server altijd aan via `https://`.
- **DAV-basis-URL**, onder **Serverinstellingen** bij **Waar gaat het naartoe?**: alleen wanneer de DAV-root van de server niet op de hostroot staat. Indien ingevuld wordt deze volledige URL gebruikt en worden host en poort genegeerd.
- **Gebruikersnaam** en **Wachtwoord**: die van het account op de server, met een app-wachtwoord waar de server dat aanbiedt.

U kunt het account ook vooraf toevoegen, onder **Accounts** → **Account toevoegen**: kies **Bestemmingen**, dan de kaart onder **Meer manieren om te verbinden**, en druk op **Toevoegen en testen**. **Waar gaat het naartoe?** biedt het dan aan onder **Uw accounts**. In de **Instelchecklist** staat de voorbereiding voor elk van de drie als lijst die onthoudt wat u al gedaan hebt.

### CalDAV voor het oude account {#caldav-source}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Dezelfde drie kaarten lezen ook vanaf een server die u verlaat, ook een Nextcloud: er is geen Nextcloud-kaart om er een te verlaten, dus een Nextcloud verlaat u via deze drie. Vink bij **Welk account verlaat of migreert u?** **Agendaserver (CalDAV)** aan voor agenda's en takenlijsten, **Contactenserver (CardDAV)** voor contacten of **Bestandsserver (WebDAV)** voor bestanden. De pagina **Accounts** heeft dezelfde drie kaarten onder **Bronnen**, met dezelfde namen. Vul bij **Uw accounts verbinden** de velden in die [De velden](#fields) beschrijft, voor het account dat u verlaat. Dat account wordt alleen gelezen: er wordt niets naar geschreven of uit verwijderd. De drie dragen het label **Experimenteel** tot een echte migratie ze bewijst.

Voor agenda's en takenlijsten. Vul **Host**, **Poort**, **Gebruikersnaam** en **Wachtwoord** in zoals onder [De velden](#fields) staat. De test toont de agenda's van het account, opgezocht vanaf het adres van de server. Staat de DAV-root van de server achter een pad, zoals `/remote.php/dav` bij een Nextcloud, vul dan dat volledige adres in bij **DAV-basis-URL**.

### CardDAV voor het oude account {#carddav-source}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Voor contacten. Vul **Host**, **Poort**, **Gebruikersnaam** en **Wachtwoord** in zoals onder [De velden](#fields) staat, of **DAV-basis-URL** voor een root achter een pad. De test toont de adresboeken van het account, op dezelfde manier opgezocht als de agenda's hierboven.

### WebDAV voor het oude account {#webdav-source}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Voor bestanden. Vul **Host**, **Poort**, **Gebruikersnaam** en **Wachtwoord** in zoals onder [De velden](#fields) staat. Ze worden gelezen uit de map waar het adres naartoe leidt, en uit elke map daaronder. Met alleen een host en een poort is dat de hoofdmap van de server. Voor de bestanden van één account vult u het volledige WebDAV-adres van zijn map in bij **DAV-basis-URL**: bij een Nextcloud is dat het adres onderaan de pagina met bestandsinstellingen, eindigend op `/remote.php/dav/files/` met de gebruikersnaam.

## Als het account van iemand anders is {#somebody-else}

Is het account van een collega, een familielid of een klant, dan hebt u diens wachtwoord niet nodig. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam). Vul de server en het account in, laat het wachtwoord leeg, en druk op **Bewaren voor** *die persoon*. Gaat het om het nieuwe account, dan vraagt de stap **Van wie is het account bij …?**: kies *van die persoon zelf*, en die verbindt het met de link. Die persoon typt het wachtwoord zelf, op de pagina die uw link opent: die noemt de server waarbij het wachtwoord wordt gecontroleerd, test het voordat er iets wordt bewaard, en geen scherm toont het daarna nog, ook niet aan u. Na vijf verkeerde wachtwoorden is dat account voor die link geblokkeerd; een nieuwe link begint opnieuw. Vraag die persoon een app-wachtwoord te gebruiken als de eigen aanbieder dat biedt.

## Wat er meegaat {#what-moves}

- **CalDAV**: agenda's met hun afspraken, en takenlijsten wanneer u bij **Wat wilt u migreren?** **Taken** aanvinkt. Een afspraak die in twee agenda's staat, staat in het nieuwe account ook in allebei. Voor een taak in twee lijsten geldt hetzelfde. De test telt de takenlijsten die het account al heeft, achter **Gevonden:**.
- **CardDAV**: adresboeken en de contacten daarin. Een contact dat in twee adresboeken staat, staat in het nieuwe account ook in allebei.
- **WebDAV**: bestanden en de mappen waarin ze staan.
- Elke afspraak wordt geschreven met een markering, `SCHEDULE-AGENT=CLIENT`, die de server vraagt er geen uitnodigingen voor te versturen. Deelnemers en organisator blijven in uw kopie van elke afspraak staan. Een server die de markering negeert, kan toch uitnodigingen versturen.
- Elke rij bij **Waar gaat het naartoe?** biedt alleen de kaarten aan die haar gegevens aannemen, en waar een kaart die in de ene rij gekozen is de gegevens van een andere rij niet aanneemt, zegt die rij dat: *CalDAV neemt geen contacten aan.* E-mail gaat nooit naar een DAV-account: daarvoor is er een IMAP- of JMAP-account ([de IMAP-handleiding](imap.md), [de JMAP-handleiding](jmap.md)).
- Een migratie mag vaker lopen: wat al in het nieuwe account staat, wordt herkend en niet nog eens gekopieerd.

## Als de test iets meldt {#when-test-says}

Wat de server zelf antwoordt, toont deze dienst woordelijk, in de taal van de server; meestal is dat Engels.

- **De server accepteerde deze inloggegevens niet.** De gebruikersnaam of het wachtwoord klopt niet. Controleer beide, en gebruik een app-wachtwoord als de server dat vraagt.
- **De server antwoordde** met een getal, zoals 404, of **`Failed to discover calendar home set`** of **`Failed to discover address book home set`**: het adres leidt niet naar de agenda's, contacten of bestanden van dit account. Controleer **Host** en **Poort**, of vul bij **DAV-basis-URL** het volledige adres in.
- **Geen antwoord binnen 20 seconden.** De test zegt dat.
- **Een mislukte test begint opnieuw.** **Opnieuw proberen** haalt het account weg dat de mislukte test bewaarde en opent het formulier weer met wat u typte, zodat een verbeterde **Host**, **Poort** of **DAV-basis-URL** getest wordt zoals getypt. Verwijder op de pagina **Accounts** het account dat mislukte, en voeg het opnieuw toe. Klopte alleen de gebruikersnaam niet? Druk daar dan op **Inloggegevens vervangen**, en vul de juiste in met het wachtwoord erbij. Dat kan zolang er nog niets is gekopieerd.
