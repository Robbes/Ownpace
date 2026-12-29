# JMAP — een postvak op een JMAP-server

Verbindt u een postvak op een JMAP-server? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest.

## Wat u nodig hebt {#before}

- De naam van de JMAP-server van uw mailaanbieder, en de poort. Meestal is dat 443.
- De gebruikersnaam van het postvak.
- Een wachtwoord. Biedt uw aanbieder een app-wachtwoord, gebruik dan dat.

Het postvak moet al bestaan, met genoeg ruimte voor wat eraan komt.

Is het account van iemand anders? Lees dan [Als het account van iemand anders is](#somebody-else).

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies **Bestemmingen**. Open **Meer manieren om te verbinden**, en kies de kaart **JMAP**.
3. Vul onder **Host** de naam van de server in. Laat **Poort** staan als uw aanbieder geen andere noemt.
4. Vul **Gebruikersnaam** en **Wachtwoord** in.
5. Druk op **Toevoegen en testen**.

De test schrijft niets, en zegt wat het account omvat. Start u een migratie? Kies dan **JMAP toevoegen** bij **Waar gaat het naartoe?**. Daar staat hetzelfde formulier.

## Wat u bij uw mailaanbieder ziet {#at-the-provider}

Er is geen knop om toestemming te geven. Het wachtwoord is de toegang. U zoekt de gegevens daarom zelf op bij uw aanbieder.

- De naam van de server en de poort staan op de hulppagina's van de aanbieder. Zoek daar op JMAP.
- Een app-wachtwoord maakt u in de instellingen van uw account, als de aanbieder dat biedt.

## Als het niet lukt {#if-it-fails}

- De test zegt dat de server de inloggegevens niet accepteerde. Controleer de gebruikersnaam en het wachtwoord, of maak een nieuw app-wachtwoord.
- De test zegt dat de server antwoordde met een ander getal. Dan antwoordt op dat adres geen JMAP-server. Controleer **Host** en **Poort**.
- Er komt geen antwoord. De test wacht twintig seconden en zegt het dan. Probeer het opnieuw.
- De test meldt iets anders. [Als de test iets meldt](#when-test-says) zegt meer.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

Verwijder het account op de pagina **Accounts**. Dan is de kopie van het wachtwoord bij Ownpace weg.

Bij uw aanbieder blijft het wachtwoord geldig. Trek daar het app-wachtwoord in, of wijzig het wachtwoord. Dat kan alleen de houder van het account.

Een migratie verwijdert u onder **Migraties**. Wat al gekopieerd is, blijft in het nieuwe account staan.

## Verbinden {#connect}

JMAP is een nieuwer protocol voor mail en contacten, dat een mailserver via het web aanbiedt. Deze dienst schrijft naar een JMAP-account mail, contacten en bestanden, en meldt zich aan met een gebruikersnaam en een wachtwoord; er is geen knop om toestemming te geven.

### JMAP {#jmap}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u nodig hebt](#before).

Wat u klaarzet, in meer woorden:

- Een postvak op de JMAP-server dat al bestaat, met genoeg ruimte voor wat eraan komt. Deze dienst maakt zelf geen accounts aan.
- De naam van de server en de poort.
- De gebruikersnaam van dat postvak en een wachtwoord. Maak in de instellingen van de server zelf een app-wachtwoord voor dat account, als die dat aanbiedt; deze dienst meldt zich aan met de gebruikersnaam en dat wachtwoord.

1. Kies bij **Waar gaat het naartoe?** **JMAP toevoegen** onder **Een nieuw account**, in elke rij waarvan de gegevens daarheen gaan: e-mail, contacten of bestanden. Eén formulier voegt het account voor allemaal toe.
2. Vul bij **Host** de naam van de server in, zoals `jmap.example.com`: alleen de naam, zonder `https://` ervoor.
3. **Poort** is ingevuld met `443`, dat de meeste servers gebruiken. Verander die alleen als de server een andere poort gebruikt. Er is geen vakje voor SSL/TLS: deze dienst spreekt de server altijd aan via `https://`.
4. Vul bij **Gebruikersnaam** en **Wachtwoord** de gegevens van het postvak in.
5. Druk op **Aanmelding controleren**.

De test vraagt het sessiedocument op dat elke JMAP-server aanbiedt, op `/.well-known/jmap` achter het adres uit Host en Poort. Hij schrijft niets. Antwoordt de server, dan staat er **Verbonden. Het JMAP-sessiedocument antwoordde.**, met daaronder wat het account omvat (**Omvat:**): e-mail en contacten wanneer de server die aankondigt.

**Waar de kopieën komen**, onder de rijen, zegt waar de mail in dat account terechtkomt. Laat u het zoals het is, dan voegt het samen in het account. Open **In een eigen map zetten** en typ een naam bij **Map**, en alles komt onder die map terecht.

U kunt een JMAP-account ook vooraf toevoegen, onder **Accounts** → **Account toevoegen**: kies **Bestemmingen**, dan de kaart **JMAP** onder **Meer manieren om te verbinden**, en druk op **Toevoegen en testen**. In de **Instelchecklist** staat de voorbereiding voor een JMAP-account als lijst die onthoudt wat u al gedaan hebt.

## Als het account van iemand anders is {#somebody-else}

Is het account van een collega, een familielid of een klant, dan hebt u diens wachtwoord niet nodig. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam). Vul de server en het account in, laat het wachtwoord leeg, en druk op **Bewaren voor** *die persoon*. De stap voor het nieuwe account vraagt **Van wie is het account bij …?**: kies *van die persoon zelf*, en die verbindt het met de link. Die persoon typt het wachtwoord zelf, op de pagina die uw toegangslink opent: die noemt de server waarbij het wachtwoord wordt gecontroleerd, test het voordat er iets wordt bewaard, en geen scherm toont het daarna nog, ook niet aan u. Na vijf verkeerde wachtwoorden is dat account voor die link geblokkeerd; een nieuwe link begint opnieuw. Vraag die persoon een app-wachtwoord te gebruiken als de eigen aanbieder dat biedt.

## Wat er meegaat {#what-moves}

- **E-mail**: de mappen en de berichten daarin. Mappen die in het nieuwe account nog niet bestaan, worden aangemaakt.
- **Contacten**.
- **Bestanden**, met één grens: het grootste bestand dat de JMAP-server in één upload aanneemt. De server geeft die grens zelf op. Een groter bestand meldt de migratie als mislukt, onder **Mislukkingen**, met de grens van de server, en de migratie gaat verder met de rest. Wilt u zo'n bestand meenemen, verhoog dan de uploadgrens van de server, of kies voor de bestanden een WebDAV-account ([de DAV-handleiding](dav.md)) of een Nextcloud ([de Nextcloud-handleiding](nextcloud.md)).
- **Agenda** en **Taken** gaan niet naar een JMAP-account. Terugkerende afspraken komen via JMAP nog niet heel over: een reeks zou als losse afspraken aankomen. Deze dienst schrijft agenda's en takenlijsten daarom via CalDAV: bij **Waar gaat het naartoe?** bieden hun rijen geen JMAP aan, en gaan ze in hun eigen rijen naar een CalDAV-account, waarvoor **Migratie starten** een eigen migratie maakt.
- Een migratie mag vaker lopen: wat al in het nieuwe account staat, wordt herkend en niet nog eens gekopieerd.

## Als de test iets meldt {#when-test-says}

- **De server accepteerde deze inloggegevens niet. Controleer ze en test opnieuw. De server op … antwoordde 401.** De gebruikersnaam of het wachtwoord klopt niet. Controleer beide, of maak een nieuw app-wachtwoord.
- **De server op … antwoordde** met een ander getal, gevolgd door **Controleer de host en de poort.** Op dat adres antwoordt geen JMAP-server. Controleer **Host** en **Poort**.
- **Geen antwoord binnen 20 seconden.** De test zegt dat.
- **Een mislukte test begint opnieuw.** **Opnieuw proberen** haalt het account weg dat de mislukte test bewaarde en opent het formulier weer met wat u typte, zodat een verbeterde **Host** of **Poort** getest wordt zoals getypt. Verwijder op de pagina **Accounts** het account dat mislukte, en voeg het opnieuw toe. Klopte alleen de gebruikersnaam niet? Druk daar dan op **Inloggegevens vervangen**, en vul de juiste in met het wachtwoord erbij. Dat kan zolang er nog niets is gekopieerd.

Wat de server zelf antwoordt, toont deze dienst woordelijk, in de taal van de server; meestal is dat Engels.
