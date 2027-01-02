# Hoe een migratie kopieert

Elke migratie kopieert in dezelfde volgorde, waar ze ook uit leest: eerst de afgelopen 90 dagen, daarna alles wat ouder is. U kunt ook een migratie maken van alleen de afgelopen 90 dagen, om een nieuwe aanbieder met uw actuele gegevens uit te proberen, en later alles kopiëren.

## Eerst de afgelopen 90 dagen {#last-90-days-first}

De eerste kopie van mail, bestanden en agenda's komt in twee delen:

1. **De afgelopen 90 dagen.** Mail die in de afgelopen 90 dagen is ontvangen, eerst de inbox, dan de verzonden mail, dan de andere mappen. Bestanden die in de afgelopen 90 dagen zijn gewijzigd. Afspraken die in de afgelopen 90 dagen of later eindigen, dus ook alle komende; een terugkerende afspraak komt helemaal mee, met al haar wijzigingen, als een van haar datums in die tijd valt.
2. **Alles wat ouder is.** Daarna de rest, in dezelfde mappen. Wat het eerste deel kopieerde, wordt herkend en niet nog eens gekopieerd.

**Contacten** en **taken** worden in één keer helemaal gekopieerd: ze zijn klein, en u hebt ze helemaal nodig.

Zo kopieert elke migratie. Het is geen instelling, en u hoeft er niets voor te kiezen.

Op de pagina van de migratie zegt de regel onder de naam hoe ver ze is:

- **Eerst de afgelopen 90 dagen.** Het eerste deel loopt nog.
- **De afgelopen 90 dagen staan erin. Oudere items komen nog.** Het eerste deel is klaar, voor mail, bestanden en agenda's, en de oudere items komen eraan. Een map die er in het nieuwe account half leeg uitziet, is een map waarvan de oudere items er nog niet zijn.

Mail komt in de nieuwe mailbox met de nieuwste eerst binnen. Elk bericht houdt zijn eigen datum, dus uw mailprogramma sorteert het zoals het was.

## Alleen de afgelopen 90 dagen {#last-90-days-only}

Kies bij **Wat wilt u migreren?**, onder **Hoeveel?**, voor **Alleen de afgelopen 90 dagen**. De migratie kopieert dan:

- mail, bestanden en agenda's van de afgelopen 90 dagen, zoals in het eerste deel hierboven;
- alle contacten en alle taken.

Dit is bedoeld om nieuwe aanbieders met uw actuele gegevens uit te proberen voordat u besluit. Maak zo'n migratie voor elke aanbieder die u wilt proberen: elke migratie kopieert dezelfde 90 dagen naar haar eigen nieuwe account.

- **Niets wat ouder is, wordt verwijderd of gewijzigd**, in het oude account noch in het nieuwe. Een item dat ouder is dan 90 dagen blijft waar het is, en telt nooit als verwijderd.
- **De 90 dagen tellen vanaf de dag waarop u de migratie maakte.** Vanaf daar groeit de periode mee met nieuwe mail en wijzigingen; ze schuift nooit op. Wat gekopieerd is, blijft gekopieerd.
- **De pagina van de migratie toont een label, Afgelopen 90 dagen**, naast de fase. Zodra de 90 dagen erin staan, is de fase **Wordt bijgehouden**, en de regel eronder **Wordt bijgehouden voor de afgelopen 90 dagen.**
- **Een verwijdering in een agenda.** Zolang een migratie alleen de afgelopen 90 dagen kopieert, komt een afspraak die op een agendaserver is verwijderd alleen bij **Verwijderingen** als ze in de prullenbak van het oude account staat. Na **Alles kopiëren** worden verwijderingen gemeld zoals bij elke migratie.
- **Geen overstap.** Een migratie van alleen de afgelopen 90 dagen stapt niet over: op haar pagina staat bij **Afronden** **Na Alles kopiëren**. Overstappen is voor een migratie die alles heeft gekopieerd.
- **Geen mail dat de eerste kopie klaar is.** Die mail sturen we als een migratie van alles haar eerste kopie af heeft: hier dus na **Alles kopiëren**, als de oudere items erin staan. Haar rapport zegt dat ze alleen de afgelopen 90 dagen bevat.

## Alles kopiëren {#copy-everything}

Hebt u een aanbieder gekozen, open dan de pagina van die migratie en druk op **Alles kopiëren**. Er wordt één keer gevraagd: **Ook alles wat ouder is kopiëren? Wat er staat, blijft.** Druk nog eens op **Alles kopiëren** om door te gaan.

- De migratie begint niet opnieuw. Haar volgende ronde kopieert de oudere items; wat al in het nieuwe account staat, blijft zoals het is, en niets wordt twee keer gekopieerd. Tot ze erin staan, is de fase weer **Wordt gekopieerd**.
- Een verificatie van daarvoor vergeleek alleen de afgelopen 90 dagen, en telt niet meer: verifieer de migratie opnieuw als de oudere items erin staan.
- Daarna gaat ze verder zoals elke migratie van alles: ze wordt bijgehouden, geverifieerd, en stapt over bij **Afronden** zodra u zover bent.
- Terug kan niet. Een migratie van alles wordt geen migratie van alleen de afgelopen 90 dagen; begin daarvoor een nieuwe migratie.

## Agenda's die iemand met u deelt {#shared-calendars}

Een agenda die iemand anders met het account deelt, wordt niet vanzelf gekopieerd. Migreert de eigenaar ook, dan gaat de agenda mee met diens eigen migratie, en kan de eigenaar die in het nieuwe account opnieuw delen. Een kopie zou een losse agenda zijn: niemand anders ziet die, en latere wijzigingen van de eigenaar komen er niet in.

- **Controleer en start** toont deze agenda's onder **Agenda's die met dit account gedeeld zijn**, met hun eigenaar als de aanbieder die noemt, en met hoeveel afspraken erin staan. Vink **Toch kopiëren, als eigen kopie** aan bij elke agenda die u wilt. Dezelfde lijst staat op de pagina van de migratie tot u afrondt.
- **U kunt van gedachten veranderen.** Een agenda die u aanvinkt, wordt vanaf de volgende ronde gekopieerd. Een agenda zonder vinkje wordt niet meer gekopieerd: wat al in het nieuwe account staat, blijft daar, en er wordt niets verwijderd.
- **Een agenda die niet in de lijst staat, wordt gekopieerd.** Niet elke aanbieder vertelt ons van wie een agenda is. Zegt die er niets over, dan gaat de agenda mee met de eigen agenda's van het account.
- **Een agenda die u bij Google volgt**, zoals feestdagen, is ook van iemand anders, dus daarvoor geldt hetzelfde. Die kunt u in het nieuwe account opnieuw toevoegen.
- **Een agenda die later met het account wordt gedeeld**, wordt ook niet gekopieerd. Wilt u die in de lijst zien, pauzeer de migratie dan en open **Controleer en start**: daar wordt opnieuw geteld.
- **Heeft iemand het eigen account via een link verbonden?** Dan staat er hoeveel van zulke agenda's er zijn, zonder hun namen.
- **Een migratie van voordat deze lijst bestond**, gaat door zoals ze deed: ze kopieert elke agenda die het account toont.

Dit gaat over agenda's. Takenlijsten worden allemaal gekopieerd, ook gedeelde.

## Agenda's die u met anderen deelt {#calendars-you-share}

Met wie u uw eigen agenda's deelt, gaat niet vanzelf mee. De **Deel-checklist** van de migratie noemt het: druk daar op **Opnieuw inlezen uit het oude account**. Dan is elke persoon bij elke agenda die de migratie kopieert, een regel. Haal de lijst op voordat u overstapt, want die wordt uit het oude account gelezen. Deel meteen na de overstap opnieuw.

- **Waar het gelezen kan worden.** Bij Google, en bij een agendaserver die bijhoudt met wie een agenda gedeeld is, zoals Nextcloud. Is het niet gelezen, dan staat dat in de checklist, met de reden. Dat betekent niet dat u niets deelt: noteer het dan zelf voordat u overstapt. Bij een Microsoft-account dat met uw eigen aanmelding is verbonden, wordt het niet gelezen.
- **Is uw nieuwe account een Nextcloud?** Druk dan bij de regel op **Delen in het nieuwe account**, zodra uw agenda's zijn overgestapt. Eerder is die knop er niet. Ownpace deelt de agenda daar, leest terug of dat gelukt is, en laat een deelrecht dat er al is zoals het is.
- **De ander heeft daar een account nodig.** Vul de naam van dat account in, of het adres dat erbij hoort. Een agenda delen per mail kan niet.
- **Diegene ziet daar de hele agenda**, ook wat er al in stond; alleen afspraken die als privé gemarkeerd zijn, blijven bij een Nextcloud verborgen. Iemand die alleen kon zien wanneer u bezet bent, krijgt de agenda daarom niet via Ownpace: die regel zegt dat, en u beslist.
- **Doet u zelf**: een groep, een hele organisatie, een openbare agenda, een uitnodiging waar nog niemand op antwoordde, en elke agenda in een nieuw account dat geen Nextcloud is. Deel hem daar, en druk dan op **Afvinken**.

## Opnieuw beginnen {#start-over}

Bevalt het nieuwe account niet, of hebt u een verkeerde map gekozen? Onderaan de pagina van de migratie staat **Begin opnieuw**. Ownpace haalt dan weg wat deze migratie naar het nieuwe account heeft gekopieerd. In uw oude account verandert er niets. Daarna staat de migratie weer aan het begin. Alleen een eigenaar van de organisatie kan dit doen.

1. **Kies welke soorten gegevens weg moeten.** Ze zijn allemaal aangevinkt. Ownpace pauzeert de migratie.
2. **Ownpace telt.** Het leest daarvoor het hele oude account, en dat kan lang duren. U kunt de pagina sluiten. Er gaat nog niets weg.
3. **Bekijk het aantal.** U ziet per soort hoeveel er weg kan, en of dat naar de prullenbak gaat of voorgoed weg is. U leest ook wat er blijft, en waarom.
4. **Bevestig het aantal.** Ownpace leest het oude account nog een keer, en verwijdert de kopieën dan een voor een.
5. **Ga verder.** U kunt de migratie starten, veranderen of verwijderen.

- **Dit gaat weg:** wat Ownpace heeft gekopieerd, als niemand het in het nieuwe account heeft veranderd. E-mails gaan ook weg als u ze daar hebt gelezen of beantwoord. Lege mappen, agenda's, adresboeken en takenlijsten die Ownpace daar heeft gemaakt, gaan mee.
- **Dit blijft staan:** wat er al stond, en wat u daar hebt veranderd. Wat niet meer in het oude account staat, blijft ook, want dat kan de enige kopie zijn. Een afspraak met andere mensen blijft staan als de nieuwe aanbieder die mensen een afzegging kan mailen. En wat Ownpace niet kon nagaan, blijft staan. Bij sommige aanbieders blijft ook een e-mail staan die u daar naar een andere map hebt verplaatst. Dat leest u als u de soorten kiest.
- **Wat blijft staan, haalt Ownpace later niet meer weg.** Als Ownpace iets niet kon nagaan en u wilt dat ook weg, kies dan **Stoppen**. Probeer het later nog een keer.
- **Naar de prullenbak of voorgoed weg** verschilt per aanbieder en per soort. Wat in de prullenbak van het nieuwe account ligt, kunt u daar terughalen tot die wordt geleegd.
- **Zeg het oude account nog niet op.** Wat Ownpace weghaalt, staat daarna alleen nog daar. Als u de migratie weer start, kopieert Ownpace het opnieuw.
- **Stoppen kan altijd**, en iedereen van de organisatie kan het. Wat dan al weg is, kopieert Ownpace opnieuw als u de migratie weer start.
- **Deelt u daar iets**, dan kunnen de anderen er niet meer bij als het weg is. Bij het aantal staat om hoeveel mensen het gaat. Ownpace telt alleen wat op de **Deel-checklist** is gedeeld of afgevinkt.
- **Gaat een andere migratie naar hetzelfde nieuwe account?** Die wacht terwijl Ownpace de kopieën weghaalt, en gaat daarna vanzelf verder. Wat ook bij die migratie hoort, blijft staan.
- **Lege mappen waarvan Ownpace niet weet wie ze heeft gemaakt**, staan aan het eind in een lijst. U vinkt aan welke weg mogen.
- **Na de overstap kan het niet meer.** Dan is het nieuwe account in gebruik.

## Op een zelf gehoste appliance {#self-hosted}

Op een zelf gehoste appliance stelt u een migratie van alleen de afgelopen 90 dagen in in haar mappingbestand:

```json
{ "recentOnly": { "days": 90 } }
```

De 90 dagen tellen vanaf het moment waarop de migratie voor het eerst wordt vastgelegd, en blijven staan na een herstart. Om alles te kopiëren, haalt u `recentOnly` uit het mappingbestand en herstart u: de volgende ronde kopieert de oudere items. `recentOnly` toevoegen aan een migratie die al loopt, wordt bij de volgende start geweigerd: begin dan een nieuwe migratie.

Een migratie laat de agenda's die iemand anders deelt aan hun eigenaar over als haar mappingbestand dat zegt:

```json
{ "calendars": { "copyNotOwned": [] } }
```

De pagina **Controleer en bevestig uw migratie** toont ze dan, elk met het pad. Wilt u er een toch kopiëren, zet het pad dan in de lijst en herstart: `{ "calendars": { "copyNotOwned": ["/pad/van/de/agenda/"] } }`. Met `"all"` in plaats van een lijst worden ze allemaal gekopieerd. Haalt u een pad weer uit de lijst en herstart u, dan stopt het kopiëren van die agenda en wordt er niets verwijderd. Een mappingbestand zonder `calendars` kopieert elke agenda die het account toont, en vraagt geen server van wie een agenda is.

Laat het mappingbestand van een migratie zoals het is zolang die migratie opnieuw begint. Zegt de pagina dat de migratie weer aan het begin staat, dan mag alles in dat bestand anders, ook het nieuwe account. Herstart de appliance daarna. Een soort gegevens die in het mappingbestand is uitgeschakeld, gaat niet weg. Schakel die eerst weer in, en herstart.
