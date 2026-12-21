# HoloDuo 1.0.0 · Funktionsprüfung

Geprüft am 21. Dezember 2026 auf macOS. Ausgangspunkt war der [Testlink mit dem orangefarbenen Ball](https://media.visales.de/holo-duo-test-3/test.html?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110). Die App soll das Objekt sofort zeigen, ohne Kamera nutzbar bleiben und für beide Hälften eines Faltgeräts eine zusammenhängende Perspektive liefern.

| Prüfobjekt | Ergebnis |
| --- | --- |
| App- und Testcode | `90bc03675b1e3239bf1081b3ea2dbba697a01b68` |
| Eigenständige Datei | `index.html`, 2.007.865 Byte, bytegleich mit `HoloDuo.html` und dem unabhängigen Neubau |
| SHA-256 | `cddf8949c836d26b8bf35e00ff00eb61910a5c7aca375836eabedff2ab131ffe` |
| JavaScript, Geometrie, Paketierung | 15 von 15 Tests bestanden, davon vier für den statischen Server und die Auslieferungsstruktur |
| Browser mit Testbild und virtueller Kamera | 46 von 46 Läufen bestanden, aufgeteilt in 20 für Chrome 159.0.8154.113, 14 für WebKit 27.2 und 12 für Firefox 162.0.1 |
| Frischer Git-Klon ohne Bild- und Video-Testdaten | 44 von 44 Läufen bestanden. Die beiden Chrome-Proben mit Testbild und virtueller Kamera bzw. verzögerter Bildverarbeitung entfallen. Die übrigen Kameratests verwenden hier eine leere Bildfläche. |
| Eigenständige Auslieferung ohne Netzwerk | In allen drei Browsern lokal geöffnet, Originalparameter eingefügt, neu geladen, Bauteilbeispiel und Bildsteuerung geprüft. Kein HTTP- oder HTTPS-Aufruf. |

Die Versionsangaben bezeichnen die verwendeten Desktop-Browser bzw. Playwright-Engines. Mobile Größe, Berührungseingaben, Segmente und Sensormeldungen wurden im Test erzeugt. Die Prüfung deckt weder echte Falthardware noch eine bestimmte Safari- oder Android-Version ab.

## Die entscheidenden Ergebnisse

**Stimmt die Projektion?** Bei 390 × 844 Pixeln zeichnet Duo die Kugel von x = 115 bis 274 und y = 326 bis 517. Direkt oberhalb und unterhalb der Falz sind je 160 Pixel belegt. Ein flaches Bild dieser zwei Perspektiven hat eine ovale Kontur. In der Vorschau ist derselbe Ball auf dem flachen Display rund.

Die unabhängige Messung in `tests/flows.mjs` liest den Alphakanal des gezeichneten WebGL-Bilds aus. Für jeden Randpixel berechnet sie einen Strahl vom virtuellen Auge durch die physisch geneigte Bildhälfte. Der Abstand dieses Strahls vom Kugelmittelpunkt muss annähernd dem Kugelradius entsprechen. Die Rechnung verwendet keine Projektionsmatrix der Anwendung. Die größte Abweichung lag bei **0,9547 Pixeleinheiten** bei einem angenommenen Maßstab von 0,166 mm pro CSS-Pixel. Die Testgrenze lag bei 1,6. Das ist eine rechnerische Abweichung unter den Testannahmen, keine Toleranzzusage für ein Gerät.

- 90 Bilder bei 662 × 950 Pixeln. Drei Browser, zwei Falzrichtungen, fünf Winkel (60°, 90°, 110°, 135° und 180°), drei Blickpunkte.
- Bei 110° und mittigem Blick aus 42 cm betrug das zurückgerechnete Verhältnis von Breite zu Höhe 1,0011 für die waagerechte und 1,0003 für die senkrechte Falz.
- 2.240 Kombinationen aus Fenstermaßen, Winkel, Falz, Teilung und Blickpunkt prüfen die gemeinsame Kante. Weitere 336 Fälle prüfen die gerundeten Pixelgrenzen bei Auflösungsfaktoren von 1 bis 3.

**Reagiert die Kamera wirklich?** Das im Worker ausgeführte Erkennungsmodell erhielt in allen drei Browsern einen lokalen Videostrom aus einem bewegten Testbild. Der horizontale Mittelpunkt des gezeichneten Objekts wanderte von 194,50 auf 250,41 Pixel in Chrome, 251,51 in WebKit und 252,13 in Firefox. Beim Ausblenden des Testbilds und nach dem Zentrieren lag er wieder bei 194,50 Pixeln. Die Diagnose zeigte in diesem Durchlauf 22 bis 23 ausgewertete Bilder pro Sekunde. Eine zusätzliche Chrome-Probe mit deaktivierter JIT-Kompilierung und JavaScript-Auswertung erreichte hier ein Bild pro Sekunde.

Chrome öffnete außerdem über den Browseraufruf `getUserMedia` eine virtuelle Kamera mit 640 × 480 Pixeln, einer Video- und null Tonspuren. Ablehnung, späte Freigabe nach Abbruch, getrennte Kamera, Tab im Hintergrund, manuelles Ziehen und erneuter Start wurden geprüft. Die Kopfsteuerung vor einer physischen Gerätekamera bleibt ungeprüft.

**Langsame Bildverarbeitung.** Im direkten Vergleich ohne WebAssembly beanspruchte die Auswertung etwa 1,55 Sekunden pro Bild. Während das Gesicht durchgehend zu sehen war, wechselte die erste Fassung fünfmal zurück in die Suche. Die App hält jetzt die zuletzt erkannte Position, solange das nächste Bild berechnet wird. Die Zeitreihe der korrigierten Fassung enthält vor dem Ausblenden des Testbilds keinen dieser Wechsel. Nach dem Ausblenden geht die App in die Suche und erkennt das erneut eingeblendete Gesicht. Der zusätzliche Test mit gezielt verzögerter Antwort erkannte vor der Korrektur zwei Lücken. Im Abschlusslauf gab es bei drei aufeinanderfolgenden Erkennungen keine Lücke.

**Tabwechsel.** Bei der ersten Probe meldeten beide Tabs im Testwerkzeug weiter einen sichtbaren Zustand. Dieser Versuch erlaubte keine Aussage über den Hintergrundbetrieb. Daraufhin wurde Chrome dreimal in einem leeren Testprofil mit virtueller Kamera und zwei Tabs gestartet. Bei allen drei echten Sichtbarkeitswechseln wechselte die Videospur von `live` auf `ended`. Beim Zurückkehren blieb die Kamera aus und die Videoquelle war entfernt. Diese Zusatzbeobachtungen sind getrennt von den 46 Läufen dokumentiert.

**Bleiben die Daten lokal?** Jedes unerwartete HTTP- oder HTTPS-Ziel war im Test gesperrt und hätte einen Fehler ausgelöst. Der Testserver lief ausschließlich auf der Loopback-Adresse. Für die QR-Probe beantwortete der Test die Beispieladresse `demo.example.org` lokal. Alle drei Browser erzeugten einen QR-Code, den ein unabhängiger Decoder als vollständigen Einstellungslink lesen konnte. Die Testzwischenablage war isoliert. Die Dateiauswahl gab weder GLB-Dateiname noch Datei über den Teilen-Link weiter. Das Verlassen des Tabs beendet die Kamera. Weder der Diagnoseexport noch der geteilte Link bei aktiver Kamera enthielt gemessene Augenpositionen.

## Bereiche und Belege

Die Bezeichnungen in der ersten Spalte entsprechen den Fällen im maschinenlesbaren Bericht `results.json` des Browserlaufs. Jede Zeile dort enthält Browser, Fenstergröße, Beobachtungen, aufgerufene Pfade, Warnungen und Ergebnis. Die Summen oben zählen die Läufe. Die nachfolgenden Teilmessungen werden darin nicht nochmals als Läufe gezählt.

| Fälle | Bedienung und beobachtete Wirkung |
| --- | --- |
| `start`, `settings`, `offline` | `test.html` mit der vorgegebenen Abfrage, alle drei Ansichten, Ziehen, Pfeile, Zoom, Modellwahl, Rückkehr, Vollbild, Trennlinie, fünf Winkelvorgaben, Kalibrierung, Einstellungen per Code, Reload und heruntergeladener Diagnosebericht |
| `materials`, `texture`, `exchange` | Alle fünf Farben und alle 18 Bauteilkombinationen erzeugen unterscheidbare Bilder. GLB mit Materialwechsel und eingebetteter grüner Textur über Dateiauswahl bzw. Drop. PNG-, GLB- und USDZ-Downloads inhaltlich ausgelesen. Beschädigte und externe Quellen abgewiesen. |
| `camera`, `capture`, `pendingFrame`, `restricted` | Freigaben, Erkennung, Bildbewegung, Rückkehr zur Mitte, Abbruch, fehlende Schnittstellen und Kopierhilfe. Die Proben mit virtueller Videoquelle und künstlich verzögerter Bildauswertung liefen in Chrome. |
| `folded`, `optics`, `range` | Getrennte Flächen mit 18 bzw. 15 Pixeln Zwischenraum und Wechsel der Ausrichtung. Simulierte Neigung 70° und bestätigte Übernahme von 110°. 84 Prüfungen der Erreichbarkeit von Griff und Bedienelementen in Chrome bei sechs Formaten, zwei Achsen und sieben Teilungen. |
| `layout`, `touch`, `access` | 102 Fenster-/Schriftkombinationen aus 17 Größen, 100 % bzw. 135 % Grundschrift und drei Engines. Zusätzlich echte Browserereignisse für Doppeltipp, Zwei-Finger-Zoom und Mausrad in Chrome. Tastaturnavigation und 24 axe-Prüfungen in Chrome und WebKit, hell und dunkel. |
| `simple`, `lifecycle` | Vereinfachtes Bild ohne WebGL 2, Zeichnen nur bei Änderung, definierte Blickpunkte, Ausfall und Rückkehr des Grafiksystems. Bei einer importierten Textur stimmte der Bildhash nach zwei Ausfällen jeweils mit dem Ausgangszustand überein. |
| `xr`, `placement`, `quickLook` | Abgewiesener AR-Start, simulierte Flächenerkennung mit echtem WebGL-Bildpuffer, Platzieren, Verlust der Fläche, erneutes Platzieren, Ende über App oder Laufzeit. WebKit hat in der simulierten Systemübergabe beide tatsächlich erzeugten USDZ-Dateien vor dem Öffnen ausgewertet. |

Die GLB-Prüfung mit dem Khronos-Validator ergab bei den geprüften Dateien jeweils null Fehler. Für Ball und Bauteil aus allen drei Browsern meldete Apples `usdchecker --arkit` sechsmal „Success!“. Die Modellposition in AR, der Start der nativen Quick-Look-Anzeige und die optische Wirkung am physischen Knick bleiben Gerätetests.

**Zugänglichkeit und Konsole.** axe meldete in der Auswahl der WCAG-Regeln bis 2.2 AA keine Verstöße. Für sieben Beschriftungen über dem Canvas konnte axe den Hintergrund in den vier Startansichten nicht bestimmen. Eine ergänzende Messung blendete ausschließlich die Schriftfüllung aus und verglich die resultierenden Hintergrundpixel unter jedem Text mit der Textfarbe. Das kleinste Verhältnis der 28 Proben lag bei 6,14 zu 1. Das ersetzt keine vollständige Prüfung mit Hilfstechnologien. Im Abschlusslauf gab es keine unbehandelten Seitenfehler, keine Konsolenfehler und keine ungültigen WebGL-Operationen. Firefox gab Hinweise zur verzögerten Texturinitialisierung, zur Begrenzung weiterer Meldungen und zum Lagesensor aus.

## Reproduzieren

Benötigt werden Node.js ab 22.16 und npm. Der dokumentierte Lauf verwendete Node.js 24.19.0. Die Prüfungen liegen im Quellordner. Die App selbst braucht keine Entwicklungswerkzeuge.

```sh
npm ci
npm run build
npm test
npm run format:check
npx playwright install chromium webkit firefox
npm run qa
```

Der Browserlauf schreibt lokale Dateien nach `artifacts/`. Mit `CHROME` lässt sich ein eigener Chrome-Pfad wählen. `HOLO_RESULTS` bestimmt den Ausgabeordner, `HOLO_FILTER` filtert die Fallnamen als regulären Ausdruck und `HOLO_BROWSERS` akzeptiert etwa `chromium,webkit`. Die Tests öffnen weder das persönliche Browserprofil noch die physische Kamera.

Für den vollständigen Lauf wurde das [öffentliche MediaPipe-Testbild](https://storage.googleapis.com/mediapipe-assets/portrait.jpg) separat als lokale Prüfeingabe genutzt. Es gehört weder zum Repository noch zum Lieferpaket. Sein SHA-256-Wert ist `a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e`. Das folgende Beispiel setzt die lokale Datei `portrait.jpg` sowie FFmpeg voraus.

```sh
ffmpeg -v error -loop 1 -framerate 24 -i portrait.jpg -t 2 \
  -vf "scale=400:480:flags=lanczos,pad=640:480:120:0:color=gray,format=yuv420p" \
  -f yuv4mpegpipe kamera.y4m
HOLO_TEST_PORTRAIT=portrait.jpg HOLO_TEST_VIDEO=kamera.y4m npm run qa
```

## Offene Hardwareprüfung

1. Seite direkt auf dem Zielgerät öffnen. Die Diagnose muss den aktiven Grafikmodus nennen. Bei zwei Segmenten Maße und Lücke mit dem sichtbaren Display vergleichen.
2. In Duo den Innenwinkel und die gemessene Breite einstellen. Bei 110° aus etwa 42 cm auf die Falz schauen. Den Kopf langsam bewegen. Die Kugel soll sich an der Falz ohne Sprung fortsetzen.
3. Kamera nach Zustimmung aktivieren, zentrieren, seitlich bewegen und den Tab wechseln. Prüfen, dass der Browser die Aufnahme beendet. Die Kamera nur bei Bedarf wieder einschalten.
4. GLB und USDZ speichern und bei unterstützter Hardware das Objekt über der erkannten Fläche platzieren. Aus der AR-Ansicht zurückkehren und ein weiteres Modell auswählen.

[Zur Anleitung](../README.md) · [Gestaltungsprüfung](../design-qa.md) · [Technik](TECHNIK.md)
