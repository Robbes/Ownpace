# Nextcloud — agenda's, contacten, bestanden en taken in één account

Verbindt u één Nextcloud-account? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest.

## Wat u nodig hebt {#before}

- Het adres waarop u Nextcloud in de browser opent.
- Uw gebruikersnaam bij die Nextcloud.
- Een app-wachtwoord. Dat maakt u zelf in Nextcloud, en [Wat u bij Nextcloud ziet](#at-the-provider) zegt hoe.

Mail hoort niet bij een Nextcloud. Die gaat naar een ander account, in een eigen migratie.

Is het account van iemand anders? Lees dan [Als het account van iemand anders is](#somebody-else).

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies **Bestemmingen**, en dan de kaart **Nextcloud**.
3. Vul onder **DAV-basis-URL** het adres van uw Nextcloud in, met /remote.php/dav erachter.
4. Vul **Gebruikersnaam** in, en plak onder **Wachtwoord** het app-wachtwoord.
5. Druk op **Toevoegen en testen**.

De test schrijft niets, en zegt wat het account omvat.

Start u een migratie? Kies dan **Nextcloud toevoegen** bij **Waar gaat het naartoe?**. Daar vult u alleen het adres in waarop u Nextcloud opent.

## Wat u bij Nextcloud ziet {#at-the-provider}

Nextcloud heeft geen knop om toestemming te geven. U maakt daarom zelf een wachtwoord dat alleen voor Ownpace is.

1. Open uw Nextcloud in de browser.
2. Ga naar **Instellingen**, dan **Beveiliging**, dan **Apparaten & sessies**.
3. Typ bij **App naam** een naam die u later herkent, zoals Ownpace.
4. Druk op **Creëer een nieuw app wachtwoord**, en kopieer het wachtwoord dat Nextcloud toont.

## Als het niet lukt {#if-it-fails}

- De test zegt dat de server de inloggegevens niet accepteerde. Controleer de gebruikersnaam en het wachtwoord. Is het app-wachtwoord ingetrokken? Maak dan een nieuw.
- De test zegt dat de server antwoordde met een getal, zoals 404. Dan klopt het adres niet. Het moet eindigen op /remote.php/dav.
- Er komt geen antwoord. De test wacht twintig seconden en zegt het dan. Probeer het opnieuw.
- De test meldt iets anders. [Als de test iets meldt](#when-test-says) zegt meer.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

Trek het app-wachtwoord in bij Nextcloud, waar u het maakte. Dat is onder **Instellingen**, **Beveiliging**, **Apparaten & sessies**. Uw eigen wachtwoord blijft zoals het is.

Verwijder het account ook op de pagina **Accounts**. Dan is de kopie bij Ownpace weg.

Een migratie verwijdert u onder **Migraties**. Wat al gekopieerd is, blijft in uw Nextcloud staan.

## Verbinden {#connect}

De kaart **Nextcloud** is één account voor wat een Nextcloud bewaart: agenda's, contacten, bestanden en takenlijsten. Mail hoort daar niet bij. Een Nextcloud is geen mailserver, dus uw mail staat ergens anders; mail gaat naar een IMAP- of JMAP-account, in een eigen migratie ([de IMAP-handleiding](imap.md), [de JMAP-handleiding](jmap.md)). Deze dienst meldt zich aan met uw gebruikersnaam en een app-wachtwoord; er is geen knop om toestemming te geven.

### Een app-wachtwoord maken {#app-password}

Gebruik een app-wachtwoord in plaats van het accountwachtwoord zelf: dat kan ingetrokken worden zonder uw eigen wachtwoord te wijzigen.

1. Open uw Nextcloud in de browser.
2. Ga naar **Instellingen** → **Beveiliging** → **Apparaten & sessies**.
3. Typ bij **App naam** een naam die u later herkent, zoals `Migratie`: de knop blijft grijs tot het vak een naam heeft.
4. Druk op **Creëer een nieuw app wachtwoord** en kopieer het wachtwoord dat Nextcloud toont.

### Nextcloud {#nextcloud}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Wat u klaarzet, in meer woorden:

- Een account op de Nextcloud dat al bestaat, met genoeg ruimte voor wat eraan komt. Deze dienst maakt zelf geen accounts aan.
- Het adres waarop u Nextcloud opent in de browser, zoals `https://cloud.example.com`.
- Een [app-wachtwoord](#app-password) voor dat account.

1. Kies bij **Waar gaat het naartoe?** **Nextcloud toevoegen** onder **Een nieuw account**, in elke rij waarvan de gegevens daarheen gaan: agenda's, contacten, bestanden of taken. Eén formulier voegt het account voor allemaal toe.
2. Vul bij **Het adres van uw Nextcloud** het adres in waarop u Nextcloud opent, zoals `cloud.example.com`. De **DAV-basis-URL** wordt daaruit gemaakt, met `/remote.php/dav` erachter, en staat onder **Serverinstellingen**, waar u hem kunt wijzigen.
3. Vul bij **Gebruikersnaam** uw Nextcloud-gebruikersnaam in (zie hieronder).
4. Vul bij **Wachtwoord** het app-wachtwoord in.
5. Druk op **Aanmelding controleren**.

Er is geen vak voor een host of een poort. Nextcloud biedt agenda's, contacten en bestanden aan onder `/remote.php/dav` en niet op de root van de site, dus een host en poort kunnen niet zeggen waar het staat.

De bestanden komen in uw eigen bestanden, onder de gebruikersnaam die u invult: deze dienst schrijft ze naar `/remote.php/dav/files/` met die naam erachter. Gebruik dus de gebruikersnaam die Nextcloud in dat adres zet. Nextcloud toont het WebDAV-adres onderaan de pagina met bestandsinstellingen.

De test schrijft niets. Hij meldt zich aan en toont wat het account omvat (**Omvat:**) en wat hij vond (**Gevonden:**).

U kunt het account ook vooraf toevoegen, onder **Accounts** → **Account toevoegen**: kies bij **Bron of bestemming?** **Bestemmingen**, dan de kaart **Nextcloud**, vul zelf de **DAV-basis-URL** in, zoals `https://cloud.example.com/remote.php/dav`, en druk op **Toevoegen en testen**.

## Als het account van iemand anders is {#somebody-else}

Is het account van een collega, een familielid of een klant, dan hebt u diens wachtwoord niet nodig. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam). Vul de server en het account in, laat het wachtwoord leeg, en druk op **Bewaren voor** *die persoon*. De stap voor het nieuwe account vraagt **Van wie is het account bij …?**: kies *van die persoon zelf*, en die verbindt het met de link. Die persoon typt het wachtwoord zelf, op de pagina die uw toegangslink opent: die noemt de server waarbij het wachtwoord wordt gecontroleerd, test het voordat er iets wordt bewaard, en geen scherm toont het daarna nog, ook niet aan u. Na vijf verkeerde wachtwoorden is dat account voor die link geblokkeerd; een nieuwe link begint opnieuw. Die persoon heeft een app-wachtwoord nodig, gemaakt zoals [hierboven](#app-password) staat; de pagina toont dezelfde stappen.

## Wat er meegaat {#what-moves}

- **Agenda**, **Contacten**, **Bestanden** en **Taken**, voor zover u ze bij **Wat wilt u migreren?** aanvinkt.
- Een takenlijst is in een Nextcloud een agenda die taken bevat. Takenlijsten gaan mee wanneer **Taken** aangevinkt is.
- **Bestanden** komen in uw eigen bestanden, met de mappen waarin ze staan.
- Elke afspraak wordt geschreven met een markering, `SCHEDULE-AGENT=CLIENT`, die de server vraagt er geen uitnodigingen voor te versturen. Deelnemers en organisator blijven in uw kopie van elke afspraak staan. Een server die de markering negeert, kan toch uitnodigingen versturen.
- **E-mail** gaat niet naar een Nextcloud: bij **Waar gaat het naartoe?** biedt de rij voor e-mail haar niet aan.
- Een migratie mag vaker lopen: wat al in het nieuwe account staat, wordt herkend en niet nog eens gekopieerd.

## Als de test iets meldt {#when-test-says}

Wat Nextcloud zelf antwoordt, toont deze dienst woordelijk, in de taal van de server; meestal is dat Engels.

- **De server accepteerde deze inloggegevens niet.** Nextcloud weigert de gebruikersnaam of het wachtwoord. Controleer beide. Is het app-wachtwoord ingetrokken, maak dan een nieuw.
- **De server antwoordde** met een getal, zoals 404: het adres leidt niet naar de DAV-root van uw Nextcloud. Controleer of **DAV-basis-URL** eindigt op `/remote.php/dav`.
- **Geen antwoord binnen 20 seconden.** De test zegt dat.
- **Een mislukte test begint opnieuw.** **Opnieuw proberen** haalt het account weg dat de mislukte test bewaarde en opent het formulier weer met wat u typte, zodat een verbeterd adres getest wordt zoals getypt. Verwijder op de pagina **Accounts** het account dat mislukte, en voeg het opnieuw toe. Klopte alleen de gebruikersnaam niet? Druk daar dan op **Inloggegevens vervangen**, en vul de juiste in met het wachtwoord erbij. Dat kan zolang er nog niets is gekopieerd.
