# HABO GWW Bouwplaats-simulator

Een bouwplaats-simulator voor kinderen in de huisstijl van HABO GWW (grond-, weg- en waterbouw). Je zit zelf in de cabine: graaf een sleuf met de graafmachine, rij grond weg met de kiepwagen, duw een wal op met de bulldozer of zet pallets in het vak met de heftruck en de torenkraan. Op de werf staat ook de bouwkeet van HABO GWW.

Dit spel is gebaseerd op [Earthwork](https://github.com/gregwhitaker/earthwork) van Greg Whitaker (Apache 2.0). Zie [NOTICE](NOTICE) voor wat er is aangepast.

## Je eerste vracht

1. Je begint in de graafmachine, in de stand **Graven**. Klik op een stukje grond binnen bereik en druk op **spatie** om te scheppen. Een volle bak is 0,5 m³.
2. Klik op de laadbak van de kiepwagen of kies **Richt op de laadbak**. Staat de bak boven de laadbak, druk dan op **spatie** om hem te legen. Met **Terug naar het graafvak** schep je de volgende. Vier volle bakken halen de 2,0 m³.
3. Druk op **V** om in de kiepwagen te stappen. Rij naar open grond en stop. Druk op **spatie** om de grond te kiepen, en nog een keer om de bak te laten zakken voordat je wegrijdt.

Machines laten sporen achter in het zand. Graaf je ze weg of stort je er grond over, dan verdwijnen ze.

## Grond duwen met de bulldozer

Kies **Bulldozer** in de balk bovenaan. Hij staat voor een zandhoop met het blad omlaag. Houd **W** ingedrukt en duw de grond op een wal. Met **spatie** gaat het blad omhoog, of rij achteruit met **S**.

## Het palletvak vullen

De heftruck begint met zijn vorken onder de watervaten. Druk op **spatie** om de pallet op te tillen, rij naar het gestreepte vak, stop en druk weer op **spatie** om hem neer te zetten. Met **Q / E** zet je de vorken net zo ver uit elkaar als de openingen.

Kies **Torenkraan** voor de hoge cabine. De haak hangt boven de zakken cement. Druk op **spatie** om vast te haken en **↑** om op te tillen. Draai en verplaats de loopkat tot de pallet boven het gestreepte vak hangt, laat hem zakken met **↓** en haak los met **spatie**.

## Bediening

Kies een machine in de balk bovenaan of druk op **V**. In de graafmachine kies je **Graven** of **Rijden**, of druk je op **T**. Alle knoppen werken ook met aanraken.

| Toets | Graafmachine · Graven | Graafmachine · Rijden | Kiepwagen | Heftruck | Torenkraan | Bulldozer |
| --- | --- | --- | --- | --- | --- | --- |
| **W / S** | Giek omhoog / omlaag | Vooruit / achteruit | Vooruit / achteruit | Vooruit / achteruit | Loopkat naar buiten / binnen | Vooruit / achteruit |
| **A / D** | Cabine draaien | Rupsen draaien | Sturen | Sturen | Giek links / rechts draaien | Rupsen draaien |
| **Q / E** | Bak inkantelen / openen | Cabine apart draaien | — | Vorken smaller / breder | — | — |
| **↑ / ↓** | Steel uitschuiven / intrekken | — | — | Vorken omhoog / omlaag | Haak omhoog / omlaag | — |
| **Spatie** | Grond scheppen / storten | Naar Graven en bak gebruiken | Kiepen / bak omlaag (stilstaand) | Oppakken / neerzetten (stilstaand) | Vasthaken / loshaken | Blad omhoog / omlaag |

Sleep om rond te kijken. **C** zet het beeld recht. **H** opent de machinistengids, **P** pauzeert en **M** zet het geluid aan of uit. **F** of de knop in de balk geeft volledig scherm, **Esc** gaat terug.

## Opslaan

Druk op **P** of tik op **Pauze** en kies **Bouwplaats opslaan**. Automatisch opslaan (elke minuut) staat standaard aan en kun je in het pauzemenu uitzetten. Open het spel later in dezelfde browser en kies **Verder** om door te gaan.

## Lokaal starten

Met Node.js geïnstalleerd, vanuit de map van de repository:

```sh
npm start
```

Open daarna [localhost:5173](http://localhost:5173).

## Licentie

De code valt onder de [Apache License 2.0](LICENSE); het origineel is Earthwork van Greg Whitaker. Zie [NOTICE](NOTICE) voor de aanpassingen en [de bronvermeldingen](earthwork/dist/assets/credits.txt) voor de meegeleverde bibliotheken, lettertypen en afbeeldingen.
