# Toegankelijkheidsverklaring

Ownpace moet werken voor iedereen die het gebruikt, ook met een schermlezer, alleen met een
toetsenbord, met sterke vergroting of op een telefoon. Op deze pagina leest u hoe ver we zijn,
wat nog niet goed werkt, en hoe u ons laat weten dat iets u in de weg zit.

**Laatst nagekeken:** 2026-12-29

## Waar deze verklaring over gaat {#reikwijdte}

- Deze website, www.ownpace.eu, in het Nederlands en het Engels.
- De Ownpace-app op app.ownpace.eu. Daar horen ook de twee pagina's bij die u met een link opent,
  zonder in te loggen. Op de eerste geeft u toestemming. Op de tweede ziet u hoe ver het kopiëren
  is.
- De zelf gehoste Ownpace-appliance toont dezelfde schermen van de app op uw eigen computer. Wat
  deze pagina over de app zegt, geldt ook voor die schermen.

Een paar pagina's waar u langs komt, zijn niet van ons: de inlogpagina van onze inlogdienst, en
de toestemmingsschermen van Google, Microsoft en Dropbox. Die kunnen wij niet aanpassen. Houdt
een daarvan u tegen, laat het ons dan toch weten; dan zoeken we samen met u een andere weg.

## De norm waar we naar streven {#norm}

We streven naar de Web Content Accessibility Guidelines, **WCAG 2.2, niveau AA**. We zeggen met
opzet *streven naar*: de site en de app voldoen er nog niet volledig aan (zie *Bekende
tekortkomingen*), en er is geen onafhankelijke toetsing gedaan. Alles hieronder hebben we zelf
nagekeken.

## Wat we hebben gedaan {#gedaan}

Tussen september en december 2026 hebben we de app nagelopen met telefoons en schermlezers in
gedachten. Zo werkt het nu:

- Het menu op een telefoon neemt de focus van het toetsenbord over, en geeft hem terug.
- Elke stap van *Migratie starten* opent bovenaan, met de focus op de kop. Dat doet ook elke stap
  van de pagina waarop u toestemming geeft.
- Foutmeldingen en wachtmeldingen worden voorgelezen.
- Een grijze knop zegt in woorden waarom u er niet op kunt drukken.
- Een link *Naar de inhoud* staat op elke pagina vooraan.
- Een link naar een ander scherm zet de focus van het toetsenbord op de kop van dat scherm. Zo
  zegt een schermlezer welk scherm er is geopend.
- Uitleg die alleen verscheen als u er met een muis boven hing, staat nu op het scherm, of in een
  blok dat u met een vinger openklapt. Op het scherm *Verificatie* staat *Wat de resultaten
  betekenen* onder de tabel.

De twee pagina's van een link zijn groter en duidelijker dan de rest van de app:

- Zinnen zijn 18 pixels groot. Geen tekst is kleiner dan 16 pixels.
- Een hoofdknop is minstens 60 pixels hoog, en zo breed als de kolom. Elke andere knop of link die
  los staat, is minstens 44 bij 44 pixels.
- Zinnen hebben een contrast van minstens 7 op 1.
- De focus van het toetsenbord is te zien, ook op een gekleurde knop.

Dat is meer dan WCAG 2.2 op niveau AA vraagt.

Onze automatische tests openen de app op de breedte van een telefoon. Ze openen de inlogpagina's,
de lijst met migraties, elke stap van *Migratie starten* en de links die u ontvangt. Ze slaan
alarm als een daarvan zijwaarts schuift. De twee pagina's van een link openen ze ook op 320 pixels
breed. Zo smal is een scherm van 1280 pixels bij 400% zoom.

De tests laten op al deze pagina's ook een automatische toegankelijkheidscontrole (axe) lopen, in
het Nederlands, op de breedte van een telefoon en van een computer. Ze slaan alarm als die een
ernstig of kritiek probleem vindt.

In oktober 2026 hebben we elk scherm van de app en elke pagina van deze site bekeken, in het
Nederlands en het Engels, op een telefoon en op een computer, en een automatische
toegankelijkheidscontrole (axe) laten lopen over de app in het Engels en over elke pagina van de
site. Die vond tekst met te weinig contrast, links die alleen aan hun kleur te herkennen waren,
en namen van links die niet overeenkwamen met hun tekst. Dat hebben we verholpen, en bij de
controle daarna vond hij geen ernstige of kritieke problemen meer op de pagina's die hij las.

## Bekende tekortkomingen {#tekortkomingen}

Dit zijn de problemen die we kennen en nog niet hebben verholpen.

- **Het menu van deze website op een telefoon sluit niet met de Escape-toets.** Druk nog een
  keer op *Menu* om het te sluiten.
- **Een link voor één migratie opent een pagina met kleinere tekst.** De meeste links worden
  voor een persoon gemaakt, en openen de grotere pagina's die hierboven staan. Een link voor
  een enkele migratie opent een oudere pagina. De zinnen zijn daar 14 pixels groot, één regel
  is 12, en de knop is 40 pixels hoog.
- **Een rapport in het Nederlands heeft één regel in het Engels.** Een rapport noemt het scherm
  bij Google waar u onze toegang verwijdert. Het gebruikt de naam die Google dat scherm in het
  Engels geeft, *Third-party apps with account access*. Een schermlezer leest die met een
  Nederlandse stem voor.
- **Op een smalle telefoon is één tabel in het rapport van een persoon breder dan het scherm.**
  Op 320 pixels breed is de tabel van de verificatie 24 pixels te breed, en schuift hij
  zijwaarts in zijn vak. Vanaf 344 pixels past hij.
- **Met de tekst twee keer zo groot op een telefoon schuiven sommige schermen van de app
  zijwaarts.** De pagina's die onze tests openen, passen op 320 pixels breed. Dat is wat WCAG
  vraagt. Een telefoon met de tekst op 200% heeft ruimte voor een pagina van ongeveer 195 pixels
  breed. Daar past de app niet op.

Loopt u tegen iets anders aan? [Laat het ons weten](#melden).

## Wat we nog niet hebben nagekeken {#niet-nagekeken}

- We hebben de app nog niet van begin tot eind gebruikt met VoiceOver op een iPhone. Ook niet met
  TalkBack op een Android-telefoon, of met 200% zoom.
- We hebben nog niet elke app geprobeerd die links in een eigen browser opent, zoals een mail- of
  chatapp. Sommige daarvan blokkeren misschien het venster waarin u bij Google inlogt.
- Onze automatische tests laten de toegankelijkheidscontrole lopen op de pagina's die hierboven
  staan en op een van onze handleidingen, niet op elke pagina. In WebKit, waarop Safari is gebouwd,
  openen ze maar twee pagina's: de inlogpagina en de pagina waarop u toestemming geeft. Dat is niet
  Safari op een iPhone. Op andere pagina's kan een probleem dat we hebben verholpen, terugkomen
  zonder dat een test het merkt.

## Meld een drempel {#melden}

Houdt iets op deze site of in de app u tegen, of hebt u het in een andere vorm nodig, schrijf dan
naar **support@ownpace.eu**. Vermeld op welke pagina u was en wat u probeerde te doen; stuur
nooit een wachtwoord mee. We streven naar antwoord binnen vijf werkdagen.
