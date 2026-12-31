# IMAP — mail met een gebruikersnaam en een wachtwoord

Verbindt u een postvak bij een andere mailaanbieder? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest.

## Wat u nodig hebt {#before}

- De naam van de IMAP-server van uw mailaanbieder, en de poort. Meestal is dat 993.
- De gebruikersnaam van het postvak.
- Een wachtwoord. Veel aanbieders willen hier een app-wachtwoord, en niet het gewone.

[Wat u bij uw mailaanbieder ziet](#at-the-provider) zegt waar u ze vindt.

Is het account van iemand anders? Lees dan [Als het account van iemand anders is](#somebody-else).

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies voor het oude account **Bronnen**, en dan de kaart **Een andere mailaanbieder**. Kies voor het nieuwe **Bestemmingen**, en dan de kaart **IMAP**.
3. Vul onder **Host** de naam van de server in. Laat **Poort** staan als uw aanbieder geen andere noemt.
4. Vul **Gebruikersnaam** en **Wachtwoord** in.
5. Druk op **Toevoegen en testen**.

De test schrijft niets. Start u een migratie? Ook daar kiest u **Een andere mailaanbieder** voor het oude account. Voor het nieuwe kiest u **IMAP toevoegen**.

## Wat u bij uw mailaanbieder ziet {#at-the-provider}

Er is geen knop om toestemming te geven. Het wachtwoord is de toegang. U zoekt de gegevens daarom zelf op bij uw aanbieder.

- De naam van de server en de poort staan op de hulppagina's van de aanbieder. Zoek daar op IMAP.
- Staat tweestapsverificatie aan? Dan maakt u bij de aanbieder een app-wachtwoord, voor dit ene postvak.

## Als het niet lukt {#if-it-fails}

- De test zegt dat de server de inloggegevens niet accepteerde. Controleer de gebruikersnaam en het wachtwoord. Met tweestapsverificatie willen de meeste aanbieders een app-wachtwoord.
- De test zegt dat de server niet bereikbaar is. Controleer **Host** en **Poort**.
- Er komt geen antwoord. De test wacht twintig seconden en zegt het dan. Probeer het opnieuw.
- De test meldt iets anders. [Als de test iets meldt](#when-test-says) zegt meer.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

Verwijder het account op de pagina **Accounts**. Dan is de kopie van het wachtwoord bij Ownpace weg.

Bij uw aanbieder blijft het wachtwoord geldig. Trek daar het app-wachtwoord in, of wijzig het wachtwoord van het postvak. Dat kan alleen de houder van het account.

Een migratie verwijdert u onder **Migraties**. Wat al gekopieerd is, blijft in het nieuwe account staan.

## Verbinden {#connect}

IMAP is de standaardmanier waarop een mailprogramma een postvak leest. Deze dienst gebruikt het aan twee kanten: voor het oude account, om mail te lezen uit een postvak bij een aanbieder die IMAP aanbiedt, en voor het nieuwe account, om mail te schrijven in een postvak bij de aanbieder van uw keuze. Aan beide kanten meldt deze dienst zich aan met een gebruikersnaam en een wachtwoord. Er is geen knop om toestemming te geven: het wachtwoord is de toegang.

De kaart vraagt aan beide kanten dezelfde velden. Waar een postvak verlaten wordt, heet ze **Een andere mailaanbieder**, op de pagina **Accounts** en in **Migratie starten**. Waar de mail naartoe gaat, heet ze **IMAP** op de pagina **Accounts**, en **IMAP toevoegen** in **Migratie starten**.

Wat u klaarzet, in meer woorden:

- De naam van de IMAP-server en de poort voor IMAP met SSL, die uw mailaanbieder publiceert; meestal is dat poort 993.
- De gebruikersnaam van het postvak, zoals uw aanbieder die opgeeft.
- Een wachtwoord. De meeste aanbieders weigeren een gewoon accountwachtwoord voor IMAP zodra tweestapsverificatie aanstaat, en willen een app-specifiek wachtwoord. Maak er één aan bij de aanbieder, voor dit ene postvak.
- Voor het nieuwe account: het postvak bestaat al, met genoeg ruimte voor wat eraan komt. Deze dienst maakt zelf geen accounts aan.

### IMAP voor het oude account {#imap-source}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

1. Vink bij **Welk account verlaat of migreert u?** **Een andere mailaanbieder** aan. Ook **Andere manieren om te verbinden (IMAP)** leidt ernaartoe.
2. Vul bij **Uw accounts verbinden** de naam van de IMAP-server in bij **Host**, zoals `imap.example.com`: alleen de naam, zonder `https://` of een pad erachter.
3. **Poort** is ingevuld met `993`, de gebruikelijke poort voor IMAP met SSL. Verander die alleen als uw aanbieder een andere opgeeft. Er is geen vakje voor SSL/TLS: deze dienst verbindt altijd daarmee.
4. Vul bij **Gebruikersnaam** de gebruikersnaam van het postvak in.
5. Vul bij **Wachtwoord** het app-wachtwoord in, of het wachtwoord van het postvak als de aanbieder dat voor IMAP toelaat.
6. Druk op **Aanmelding controleren**.

De test meldt zich alleen-lezen aan en schrijft niets. Werkt het, dan staat er **Verbonden.**, met daaronder wat hij vond, en is het account bewaard. Bij een volgende migratie biedt **Uw accounts verbinden** het aan, zodat u niets opnieuw hoeft in te vullen. De link **Instelstappen** onder het formulier zet de voorbereiding op een lijst die onthoudt wat u al gedaan hebt.

### IMAP voor het nieuwe account {#imap-target}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

1. Kies bij **Waar gaat het naartoe?**, in de rij voor e-mail, **IMAP toevoegen** onder **Een nieuw account**.
2. Vul bij **Host** de naam van de IMAP-server in waar de mail naartoe gaat, zoals `imap.example.com`.
3. **Poort** is ingevuld met `993`. Verander die alleen als uw aanbieder een andere IMAP-poort opgeeft.
4. Vul bij **Gebruikersnaam** en **Wachtwoord** de gegevens van het nieuwe postvak in.
5. Druk op **Aanmelding controleren**.

Ook hier schrijft de test niets: hij meldt zich aan en telt de mappen van het nieuwe postvak.

**Waar de kopieën komen**, onder de rijen, zegt waar de mail in dat account terechtkomt. Laat u het zoals het is, dan voegt de mail samen in het account: de mappen van het oude account komen naast de mappen die er al zijn. Open **In een eigen map zetten** en typ een naam bij **Map**, zoals `Gmail`, en alles komt onder die map terecht. Sturen twee migraties mail naar hetzelfde account, dan opent het vanzelf, ingevuld met het account waar elk vandaan komt.

U kunt een IMAP-account ook vooraf toevoegen, onder **Accounts** → **Account toevoegen**. Kies daar **Bestemmingen**, dan de kaart **IMAP**, en druk op **Toevoegen en testen**.

## Als het account van iemand anders is {#somebody-else}

Is het account van een collega, een familielid of een klant, dan hebt u diens wachtwoord niet nodig. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam). Vul de server en het account in, laat het wachtwoord leeg, en druk op **Bewaren voor** *die persoon*. Gaat het om het nieuwe account, dan vraagt de stap **Van wie is het account bij …?**: kies *van die persoon zelf*, en die verbindt het met de link. Die persoon typt het wachtwoord zelf, op de pagina die uw link opent: die noemt de server waarbij het wachtwoord wordt gecontroleerd, test het voordat er iets wordt bewaard, en geen scherm toont het daarna nog, ook niet aan u. Na vijf verkeerde wachtwoorden is dat account voor die link geblokkeerd; een nieuwe link begint opnieuw. Vraag die persoon een app-wachtwoord te gebruiken als de eigen aanbieder dat biedt.

## Wat er meegaat {#what-moves}

- **Voor het oude account** leest deze kaart mail: de mappen van het postvak en de berichten daarin. Bij **Wat wilt u migreren?** biedt een mailaanbieder alleen **E-mail** aan, en zegt waarom: via IMAP wordt alleen mail gelezen. Agenda's en contacten meet deze dienst op een IMAP-account ook niet. Bewaart dezelfde aanbieder uw agenda's en contacten, vink dan bij **Welk account verlaat of migreert u?** ook **Agendaserver (CalDAV)** en **Contactenserver (CardDAV)** aan: [de DAV-handleiding](dav.md#caldav-source) zegt hoe.
- **Voor het nieuwe account** ontvangt deze kaart alleen mail: bij **Waar gaat het naartoe?** biedt alleen de rij voor e-mail haar aan. Agenda's, contacten, bestanden en taken gaan naar een CalDAV-, CardDAV- of WebDAV-account ([de DAV-handleiding](dav.md)) of naar een Nextcloud ([de Nextcloud-handleiding](nextcloud.md)), gekozen in hun eigen rijen, en **Migratie starten** maakt voor elk een migratie.
- Mappen die in het nieuwe account nog niet bestaan, worden aangemaakt. Verzonden en Concepten worden de Verzonden en Concepten van het nieuwe account zelf. In een eigen map komen ze als gewone mappen daarbinnen terecht, want een mailprogramma kan er maar één van elk hebben.
- Staat een bericht in twee mappen, zoals een e-mail aan uzelf in Postvak IN en in Verzonden? Dan staat het in het nieuwe account ook in allebei.
- Schrijft iemand nog aan een e-mail? Een concept wordt gekopieerd als er een dag niets aan is veranderd. Met **Synchroniseer nu** gaat het meteen mee, zoals het dan is.
- Een migratie mag vaker lopen: een bericht dat al in het nieuwe account staat, wordt herkend en niet nog eens gekopieerd.

## Als de test iets meldt {#when-test-says}

Wat een mailserver zelf antwoordt, toont deze dienst woordelijk, in de taal van de server; meestal is dat Engels.

- **De server accepteerde deze inloggegevens niet**, bijvoorbeeld met `AUTHENTICATIONFAILED` of een regel met `LOGIN failed`. Controleer de gebruikersnaam en het wachtwoord. Staat tweestapsverificatie aan, dan willen de meeste aanbieders een app-specifiek wachtwoord in plaats van het accountwachtwoord.
- **De server is niet bereikbaar** of weigert de verbinding. Controleer **Host** en **Poort** tegen wat uw aanbieder voor IMAP met SSL opgeeft.
- **Geen antwoord binnen 20 seconden.** De test zegt dat.
- **Een mislukte test begint opnieuw.** **Opnieuw proberen** haalt het account weg dat de mislukte test bewaarde en opent het formulier weer met wat u typte, zodat een verbeterde **Host**, **Poort** of **Gebruikersnaam** getest wordt zoals getypt. Verwijder op de pagina **Accounts** het account dat mislukte, en voeg het opnieuw toe. Klopte alleen de gebruikersnaam niet? Druk daar dan op **Inloggegevens vervangen**, en vul de juiste in met het wachtwoord erbij. Dat kan zolang er nog niets is gekopieerd.
