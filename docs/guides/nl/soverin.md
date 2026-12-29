# Soverin — mail, agenda's en contacten in één account

Verbindt u één Soverin-mailbox? Dan staat wat u nodig hebt in de eerste vijf delen. Daarna volgt de rest.

## Wat u nodig hebt {#before}

- Het e-mailadres van uw Soverin-mailbox.
- Het wachtwoord ervan. Biedt Soverin u een app-wachtwoord, gebruik dan dat.

Hebt u Soverin Suite, of wilt u dat? Lees dan eerst [Persoonlijk of Suite](#kind).

Is het account van iemand anders? Lees dan [Als het account van iemand anders is](#somebody-else).

## Wat u aanklikt {#press}

1. Ga naar **Accounts** en druk op **Account toevoegen**.
2. Kies **Bestemmingen**, en dan de kaart **Soverin**.
3. Vul onder **Gebruikersnaam** het adres van uw mailbox in.
4. Vul onder **Wachtwoord** het wachtwoord in.
5. Druk op **Toevoegen en testen**.

De servers zijn al ingevuld. Laat ze staan. De test schrijft niets, en zegt wat uw mailbox omvat.

Start u een migratie? Kies dan **Soverin toevoegen** bij **Waar gaat het naartoe?**. Daar staat hetzelfde formulier.

## Wat u bij Soverin ziet {#at-the-provider}

Niets. Soverin heeft geen knop om toestemming te geven, dus u gaat er niet heen. U typt het adres en het wachtwoord hier, en Ownpace meldt zich daarmee aan.

Typt u liever niet het wachtwoord van uw mailbox? Kijk dan bij Soverin of u een app-wachtwoord kunt maken. Dat is een wachtwoord voor Ownpace alleen, en u trekt het later weer in.

## Als het niet lukt {#if-it-fails}

- De test zegt dat de server de inloggegevens niet accepteerde. Controleer het adres en het wachtwoord.
- Agenda's lukken en mail niet, of andersom. Dan dekt dit wachtwoord niet het hele account. De test zegt per deel wat hij vond.
- Er komt geen antwoord. De test wacht twintig seconden en zegt het dan. Probeer het opnieuw.
- De test meldt iets anders. [Als de test iets meldt](#when-test-says) zegt meer.

Komt u er niet uit? Druk in het menu op **Een probleem melden**.

## Stoppen {#leaving}

Verwijder het account op de pagina **Accounts**. Dan is de kopie van het wachtwoord bij Ownpace weg.

Bij Soverin blijft het wachtwoord geldig. Trek daar het app-wachtwoord in, of wijzig het wachtwoord van de mailbox. Dat kan alleen de houder van het account.

Een migratie verwijdert u onder **Migraties**. Wat al gekopieerd is, blijft bij Soverin staan.

## Verbinden {#connect}

De kaart **Soverin** is één account voor een Soverin-mailbox van beide soorten: een persoonlijke mailbox, of een mailbox met een Soverin Suite-licentie. U kiest niet welke: de test zoekt het uit, en zegt wat de mailbox omvat. Een persoonlijke mailbox omvat mail, agenda's, contacten en takenlijsten. Bestanden horen er niet bij: alleen een Suite-licentie voegt bestandsopslag toe, en deze dienst schrijft nog geen bestanden naar Suite. Deze dienst meldt zich aan met het adres en het wachtwoord van de mailbox; er is geen knop om toestemming te geven.

### Soverin {#soverin}

Verbindt u dit account voor het eerst? Begin dan bij [Wat u aanklikt](#press).

Wat u klaarzet, in meer woorden:

- Uw Soverin-account: het e-mailadres en het wachtwoord. Biedt Soverin u een app-wachtwoord, dan kan dat in hetzelfde vak.
- De keuze of er ook mail meegaat. Alleen dan is de mailserver nodig; agenda's en contacten hebben er geen nodig.

Kies bij **Waar gaat het naartoe?** **Soverin toevoegen** onder **Een nieuw account**, in elke rij waarvan de gegevens daarheen gaan: e-mail, agenda's, contacten of taken. Eén formulier voegt het account voor allemaal toe. De servers zijn al ingevuld, ingeklapt onder **Serverinstellingen (ingevuld voor Soverin)**, met de regel **Vooraf ingevuld met de gepubliceerde instellingen van Soverin, gelezen op …. Testen controleert ze.** Het zijn de waarden die Soverin publiceert, niet gemeten waarden: de test meet ze.

- **Host**: `caldav.soverin.net`, de server voor agenda's en contacten.
- **Poort**: `443`.
- **Mailserver**: `imap.soverin.net`. Alleen nodig als dit account ook e-mail gaat ontvangen.
- **Mailpoort**: `993`.

Laat ze staan, tenzij Soverin u andere waarden opgeeft. Gaat er mail mee, laat de **Mailserver** dan ingevuld: de test bewaart het account met wat er in de vakken staat. Vul daarna zelf in:

1. **Gebruikersnaam**: uw Soverin-e-mailadres.
2. **Wachtwoord**: het wachtwoord van dat account, of een app-wachtwoord als Soverin u dat biedt.
3. Druk op **Aanmelding controleren**.

Er is geen vakje voor SSL/TLS: deze dienst gebruikt het altijd, voor agenda's en contacten en voor mail. Laat **DAV-basis-URL** leeg: Soverin biedt agenda's en contacten aan op de hoofdmap van die host. Mislukt de test op een server, dan opent **Serverinstellingen** vanzelf.

De test schrijft niets. Hij meldt zich aan bij de agenda's en meet daarnaast elk deel van het account apart: wat het account omvat staat achter **Omvat:**, en wat hij vond achter **Gevonden:**. Of één app-wachtwoord voor mail én voor agenda's en contacten werkt, staat niet vast: de test zegt het per deel. Wordt het ene deel geweigerd en het andere niet, dan dekt dat wachtwoord niet het hele account.

De test zoekt ook uit wat voor mailbox dit is, en zegt dat vóór **Omvat:**:

- **Soverin (persoonlijk). Omvat: E-mail · Agenda · Contacten · Taken** — de eigen server van Soverin antwoordde voor deze mailbox en noemde de agenda's en adresboeken. Daaronder: **Bestanden: Een persoonlijke Soverin-mailbox heeft geen bestandsopslag; een Soverin Suite-licentie voegt die toe.**
- **Wij konden niet vaststellen wat voor Soverin-mailbox dit is.** — gevolgd door wat er misging, woordelijk. Mail wordt nog steeds apart gemeten. Er wordt niets geraden: de agenda's en contacten van een mailbox die de test niet kon plaatsen, gaan naar waar het formulier naar wijst, `caldav.soverin.net` zoals ingevuld.

Een Suite-mailbox herkennen is nog niet af: dat wordt eerst gemeten op een echte Suite-mailbox. Tot die tijd heet een mailbox met een Suite-licentie niet Suite, en worden de agenda's en contacten niet naar Suite geschreven.

Bij een account dat al bestond vóór deze test, zoekt de eerstvolgende ronde van de migratie één keer uit wat voor mailbox het is, voordat er agenda's, contacten of taken worden geschreven.

U kunt het account ook vooraf toevoegen, onder **Accounts** → **Account toevoegen**: kies bij **Bron of bestemming?** **Bestemmingen**, dan de kaart **Soverin**, en druk op **Toevoegen en testen**. De vakken zijn daar op dezelfde manier vooraf ingevuld, open in beeld.

## Persoonlijk of Suite {#kind}

Soverin verkoopt twee soorten mailbox. Een persoonlijke mailbox bewaart zijn agenda's en contacten op de eigen server van Soverin, `caldav.soverin.net`. Een Soverin Suite-licentie, aangezet op een mailbox in het dashboard van Soverin, houdt dezelfde mailserver en verplaatst de agenda's en contacten van die mailbox naar Soverin Suite.

**Zet Suite aan vóórdat u agenda's en contacten naar Soverin migreert.** Zet u het daarna aan, dan verplaatst Soverin ze naar een nieuwe server, en terugschakelen kost bij Soverin gegevens. Deze dienst volgt die verplaatsing niet: test het account opnieuw en maak een nieuwe migratie voor agenda's en contacten.

## Als het account van iemand anders is {#somebody-else}

Is het account van een collega, een familielid of een klant, dan hebt u diens wachtwoord niet nodig. Kies in **Migratie starten**, bij **Wie meldt zich aan bij de accounts?**, voor **Die persoon zelf, met een link** (met een naam ingevuld staat daar die naam). Vul de server en het account in, laat het wachtwoord leeg, en druk op **Bewaren voor** *die persoon*. De stap voor het nieuwe account vraagt **Van wie is het account bij …?**: kies *van die persoon zelf*, en die verbindt het met de link. Die persoon typt het wachtwoord zelf, op de pagina die uw toegangslink opent: die noemt de server waarbij het wachtwoord wordt gecontroleerd, test het voordat er iets wordt bewaard, en geen scherm toont het daarna nog, ook niet aan u. Na vijf verkeerde wachtwoorden is dat account voor die link geblokkeerd; een nieuwe link begint opnieuw. Biedt Soverin een app-wachtwoord aan, dan gebruikt die persoon dat.

## Wat er meegaat {#what-moves}

- **E-mail**, wanneer het account is bewaard met de **Mailserver** ingevuld: de mappen en de berichten daarin.
- **Agenda**, **Contacten** en **Taken**. Takenlijsten zijn agenda's die taken bevatten, op dezelfde server als uw agenda's.
- Elke afspraak wordt geschreven met een markering, `SCHEDULE-AGENT=CLIENT`, die de server vraagt er geen uitnodigingen voor te versturen. Deelnemers en organisator blijven in uw kopie van elke afspraak staan. Een server die de markering negeert, kan toch uitnodigingen versturen.
- **Bestanden** gaan niet naar Soverin: bij **Waar gaat het naartoe?** biedt de rij voor bestanden het niet aan. Een persoonlijke mailbox heeft geen bestandsopslag; die van Suite wordt aangeboden zodra die is gemeten.
- Een migratie mag vaker lopen: wat al in het nieuwe account staat, wordt herkend en niet nog eens gekopieerd.

## Als de test iets meldt {#when-test-says}

Wat Soverin zelf antwoordt, toont deze dienst woordelijk, in de taal van de server; meestal is dat Engels.

- **De server accepteerde deze inloggegevens niet**, bij agenda's of contacten: Soverin weigert het e-mailadres of het wachtwoord voor dat deel. Controleer beide.
- Hetzelfde na **E-mail**, bijvoorbeeld met `AUTHENTICATIONFAILED`: het wachtwoord werkt niet voor mail. Werkt het wel voor agenda's en contacten, dan dekt dat wachtwoord de mail niet.
- **E-mail** met daarachter **Bij dit account staat geen adres van een mailserver, dus is de e-mail niet gemeten**: het account is bewaard zonder **Mailserver**. Gaat er mail mee, zie dan het volgende punt.
- Een account dat zonder **Mailserver** is bewaard, omvat geen mail. Een migratie met **E-mail** aangevinkt wordt er toch op gemaakt; zodra die loopt, mislukt de mail met **This soverin connection stores no mail server, so its mail face cannot be built**. Verwijder die migratie onder **Migraties**, daarna het account onder **Accounts**, en begin opnieuw met de **Mailserver** ingevuld. Agenda's en contacten hebben geen mailserver nodig, dus een migratie zonder **E-mail** kan op dat account blijven.
- **Geen antwoord binnen 20 seconden.** De test zegt dat.
- **Een mislukte test begint opnieuw.** **Opnieuw proberen** haalt het account weg dat de mislukte test bewaarde en opent het formulier weer met wat u typte, zodat verbeterde servers en poorten getest worden zoals getypt. Verwijder op de pagina **Accounts** het account dat mislukte, en voeg het opnieuw toe. Klopte alleen de gebruikersnaam niet? Druk daar dan op **Inloggegevens vervangen**, en vul de juiste in met het wachtwoord erbij. Dat kan zolang er nog niets is gekopieerd.
