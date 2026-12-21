# HoloDuo im eigenen Projekt

## Einstieg

Die ausführbare Datei ist `index.html`. Die optionale Nachbardatei `test.html` leitet mit den vorhandenen Parametern an `index.html` weiter. Bei einer einzeln heruntergeladenen `HoloDuo.html` hängst du die Parameter direkt an diesen Dateinamen an. Den ganzen Link kannst du auch im Dialog **Modell auswählen** einfügen.

Beispiel mit dem orangefarbenen Ball

```text
test.html?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110
```

Beispiel mit Bauteil, runder Grundplatte und kurzem Griff

```text
index.html?glb=modell%2Fteil-rund-kurz.glb&name=Teil&v=Oberfl%C3%A4che%3AEdelstahl+matt%3AEdelstahl+matt&holosim=vorschau&drehung=25&hologroesse=0.6
```

### Eingaben

| Parameter | Bedeutung |
| --- | --- |
| `glb`, `name` | Modell und Anzeigetitel. Die Kennungen `modell/ball.glb`, `modell/teil-[Sockel]-[Griff].glb` und die konkreten Teilkombinationen erzeugen Geometrie in der App. Dafür sind keine GLB-Dateien auf dem Server nötig. |
| `v` | Wiederholbar, z. B. `v=Farbe:Orange\|Kobalt:Kobalt`. Das Format besteht aus Kategorie, Auswahlmöglichkeiten und aktivem Wert. Für die Beispiele gelten die eingebauten Farben, Sockel, Griffe und Oberflächen. |
| `variante`, `vlabel` | Ein Materialname aus dem geladenen GLB. Alternativ gibt `vlabel` an, aus welcher `v`-Kategorie die Materialwahl stammt. |
| `holosim` | `auto`, `vorschau`, `duo` oder `fenster`. Bei fehlender Vorgabe und `holo=0` startet Fenster. `holo=1` ist mit Links der Vorlage kompatibel. |
| `knick`, `hologroesse` | Innenwinkel 60–180°, Standard 110°. Größenfaktor 0.15–1, Standard 0.45 für den Ball und 0.6 für das Teil. |
| `achse`, `holoteilung` | `quer`, `hoch` oder `auto`. Ohne gemeldete Segmente gilt bei automatischer Achse eine waagerechte Falz. Anteil von oben bzw. von links 0.20–0.80 in Schritten von 0.005. |
| `linie=0`, `raster=0` | Trennlinie bzw. Gitternetz ausblenden. |
| `holopx` | Millimeter je CSS-Pixel. Das entspricht der sichtbaren Breite in mm geteilt durch die Breite in CSS-Pixeln. Ohne Messung ist der Wert geschätzt. |
| `bildwinkel`, `augenabstand` | Horizontaler Kamerabildwinkel in Grad (36–105, Standard 62) und angenommener Augenabstand in mm (48–80, Standard 63). |
| `drehung` | Drehung des Objekts um die Hochachse in Grad, von −180 bis +180. |
| `holoauge` | Drei durch Kommas getrennte Meterwerte. Die x-Achse zeigt nach rechts, y nach oben und z zur betrachtenden Person. Beispiel `holoauge=0.03,0,0.42`. Die App begrenzt extreme Standpunkte, um beide Projektionsebenen vor dem Auge zu halten. |
| `holorender=1` | Startet ohne Menüs und stellt die unten beschriebene Steuerung für Bildfolgen bereit. Ein Tipp zeigt die Ausstiegstaste. |

Benutze `URLSearchParams` für Leerzeichen, Umlaute und Sonderzeichen. Bei selbst gehosteten Modellen ist ein relativer Pfad möglich, etwa `glb=objekte%2Fprobe.glb`. Die Seite muss dazu über HTTP oder HTTPS laufen. Ein Pfad darf nur auf eine GLB-Datei im eigenen Projektverzeichnis oder dessen Unterordnern verweisen. Die App folgt keinen Weiterleitungen und sendet beim Modellabruf keine Anmeldedaten. Im Dateimodus verwende **Eigene GLB öffnen**. Fremde Modelladressen oder heruntergeladene Vorlagen sind keine Abhängigkeiten dieser App.

### Standbilder und Bildfolgen

Nur bei einem Start mit `holorender=1` ist `window.holoDuo` vorhanden. Die Befehle arbeiten mit der geöffneten Szene. Für externe Dateien sollte die Modellanzeige bereits geladen sein.

```js
const before = window.holoDuo.frame()
window.holoDuo.setEye(0.05, 0.025, 0.42)
while (window.holoDuo.frame() === before) {
  await new Promise(resolve => requestAnimationFrame(resolve))
}
// Jetzt ein Bildschirmfoto erstellen.
window.holoDuo.setEye(null)
```

`frame()` zählt gezeichnete Bilder. `window.__holoSetEye` ist ein zweiter Name für dieselbe Funktion. Die Schnittstelle dient dem Setzen eines Blickpunkts. Sie gibt keine Erkennungsdaten aus und fordert keine Kamerafreigabe an.

## Geometrie

In der Duo-Ansicht bilden die beiden Bildschirmhälften selbst die Projektionsflächen. Die Breite und Höhe jeder Fläche werden in Meter umgerechnet. In der nominalen Position blickt eine Person aus 42 cm Entfernung auf die Mitte der Falz, ungefähr entlang der Winkelhalbierenden. Der Ballmittelpunkt liegt im Abstand `Radius / sin(Knickwinkel / 2)` von der Falz auf der Winkelhalbierenden. Dadurch berührt der Ball beide Ebenen.

Jede Hälfte erhält eine eigene Perspektivmatrix. Für die linke und untere Kante werden die Vektoren vom gemeinsamen Auge zur Ecke auf die beiden lokalen Achsen projiziert. Der Quotient aus Nahgrenze und Abstand des Auges zur jeweiligen Ebene skaliert das Ergebnis. So schneiden die Strahlen der beiden Teilbilder eine gemeinsame Kante am gleichen Ort. Ein gemeldeter physischer Spalt bleibt frei. Die App rundet gemeinsam genutzte Pixelgrenzen nur einmal.

Die erste erkannte Augenposition ist die Referenz. Bewegungen und Abstandsänderungen verschieben den Blickpunkt relativ zu dieser Position. Kamerawinkel, angenommener Augenabstand, Beleuchtung und Gerätestellung beeinflussen die Schätzung. Das Programm steuert die Perspektive für eine Person und führt keine Identifikation durch.

## Quellcode

| Bereich | Dateien unter `src/` |
| --- | --- |
| Einstieg, Dialoge, Tastatur, Gesten | `app.js`, `ui.js`, `interaction.js`, `page.html`, `styles.css` |
| Parameter, Segmente und Blickpunkt | `config.js`, `projection.js` |
| WebGL 2, Raster, Schatten und vereinfachter Renderer | `stage.js`, `room.js`, `software.js` |
| Modelle, Varianten, Export, Teilen und AR | `models.js`, `share.js`, `ar.js` |
| Kamera, Neigung und lokale Auswertung | `tracking.js`, `tracker-worker.js`, `eyes.js` |

`tools/build.mjs` prüft die beiden Modelldateien gegen feste SHA-256-Werte und verpackt Gewichte, Auswertungslogik, WebAssembly, Symbole, Stile und Lizenzen in die HTML-Datei. Der Kopferkennungs-Worker startet erst bei Bedarf. Drei Komponenten sind für den Offline-Betrieb besonders wichtig. Die Modelle werden lokal erzeugt, der Worker liest die eingebetteten Daten und der QR-Code wird im eigenen Canvas berechnet. Es gibt keine laufende Verbindung zu einem CDN oder einem Erkennungsdienst.

Siehe [Quellen und Lizenzen](../THIRD_PARTY_NOTICES.md) für die Bibliotheken, das [BlazeFace-Modell](https://www.kaggle.com/models/tensorflow/blazeface/tfJs/default/1) und die Funktionsreferenz.
