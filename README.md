# HoloDuo

Betrachte einen Ball, ein Bauteil oder dein eigenes 3D-Modell aus verschiedenen Blickwinkeln. Ziehe die Szene mit der Maus oder einem Finger. Wenn du die Kamera einschaltest, folgt die Perspektive deiner Kopfbewegung.

**[Eigenständige HTML-Datei](index.html)** · [Tests und Grenzen](docs/PRUEFUNG.md) · [Gestaltungsprüfung](design-qa.md) · [Quellen und Lizenzen](THIRD_PARTY_NOTICES.md)

Speichere die vollständige HTML-Datei und öffne sie im Browser. Sie enthält die App, beide Beispielmodelle und die lokale Erkennung. Es gibt keinen Installationsschritt. Im Quellordner ist `index.html` dieselbe Datei.

![Vorschau mit einem orangefarbenen Ball in einer räumlichen Ecke](docs/Vorschau.png)

## In einer Minute ausprobieren

1. **Flacher Bildschirm** — Wähle **Vorschau**. Ziehe langsam nach links und rechts. Die Gitternetzlinien und die Schatten machen die Tiefe sichtbar. **Fenster** zeigt den Blick in einen Kasten.
2. **Gefaltetes Display** — Öffne **Duo**. Bei einer waagerechten Falz liegt die untere Hälfte auf dem Tisch. Für 110° neigst du die obere Hälfte 20° über die Senkrechte nach hinten. Bei einer senkrechten Falz wählst du unter **110° → Falz** die Einstellung **Hochkant**. Richte die gestrichelte Linie an der Falz aus. Meldet der Browser zwei Bildflächen, verwendet die App deren Grenzen.
3. **Kopfbewegung** — Halte den Kopf anfangs mittig, etwa 42 cm vom Bildschirm entfernt. Wähle **Kamera ein** und warte auf „Augen erkannt“. Bewege den Kopf langsam seitlich. Die erste Position wird zur Mitte. Mit **Blick zentrieren** legst du sie neu fest.
4. **Kalibrierung** — Öffne die Winkelangabe und miss die gesamte sichtbare Breite mit einem Lineal. Trage unter **Kalibrierung** die Breite in Millimetern ein. Kontrolliere sie nach einem Wechsel des Browserzooms. Die Winkelmessung schätzt den Knick aus der Neigung der oberen Hälfte. Sie funktioniert nur, wenn dort der Sensor sitzt und die untere Hälfte flach liegt. Übernimm den Messwert erst nach einem Vergleich mit der tatsächlichen Stellung.

In **Duo** ist das flache Bildschirmfoto des Balls gestreckt. Erst beim Blick auf beide richtig geneigten Flächen ergibt sich die runde Silhouette. Die Illusion ist auf **einen Blickpunkt** ausgelegt. Es entstehen weder Stereobilder noch ein frei im Raum leuchtendes Objekt.

<p>
  <img src="docs/Duo.png" width="30%" alt="Duo mit Trennlinie bei 110 Grad">
  <img src="docs/Projektion.png" width="30%" alt="Knickschema und Regler unter der Vorschau">
  <img src="docs/Modell.png" width="30%" alt="Bauteil mit Sockel, Griff und Material">
</p>

## Steuerung

| Ziel | Maus oder Finger | Tastatur bei fokussierter Szene |
| --- | --- | --- |
| Blickpunkt ändern | Ziehen. Dabei endet die Kamerasteuerung. | Pfeiltasten |
| Größe ändern | Mausrad oder zwei Finger | + und − |
| Blick zentrieren | Doppeltippen oder Fadenkreuz | Pos1 oder 0 |
| Eigenes Modell oder Teil drehen | Umschalttaste und Ziehen oder Regler in **Projektion** | Regler mit den Pfeiltasten |
| Trennlinie verschieben | Am gepunkteten Griff ziehen | Regler **Trennlinie** in **Projektion** |
| Vollbild verlassen | Einmal tippen und das Ausstiegssymbol verwenden | Escape |

Ein Klick auf **HoloDuo** öffnet die Hilfe. Die Pulslinie führt zur **Diagnose** mit Grafikmodus, Bildrate, Bildflächen und Kamera. Die Anzeige misst die Bildrate beim geöffneten Test. Du kannst einen Textbericht ohne Kamerabilder, Augenkoordinaten oder lokale Dateinamen sichern. Im Ruhezustand zeichnet die App die unveränderte Szene nicht ständig neu.

## Modelle, Teilen und Daten

- **Ball** bietet fünf Farben. **Teil** kombiniert zwei Sockel, drei Griffvarianten und drei Materialien. Das 3D-Modell reagiert sofort auf die Auswahl.
- Ziehe eine **GLB-Datei** auf die Szene oder wähle **Ball → Eigene GLB öffnen**. Verwende GLB 2.0 mit eingebetteten Daten und möglichst PNG- oder JPEG-Texturen, bis 32 MiB. Die App unterstützt Materialvarianten über `KHR_materials_variants` und stellt die aktive Szene statisch dar. Externe Modellressourcen, Draco-komprimierte und zu komplexe Modelle werden abgelehnt. Die bisherige Ansicht bleibt bei einem Lesefehler bestehen.
- **Teilen** sichert ein PNG der aktuellen Projektion ohne Menüs oder das 3D-Modell als GLB bzw. USDZ mit dem ausgewählten Material. Die Größe des Vorschaubilds verändert den Maßstab des exportierten Modells nicht. Ein Export ist eine neue Datei. Bewahre das Original mit Animationen und Spezialmaterialien auf.
- Für die Beispiele gibt es auf der lokalen Seite einen **Einstellungscode**. Unter **Modell auswählen → Einstellungscode übernehmen** lässt sich auch der vollständige Link der [Funktionsvorlage](https://media.visales.de/holo-duo-test-3/test.html?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110) einsetzen. Die App übernimmt die Parameter. Sobald die Seite unter einer für andere Geräte erreichbaren Webadresse läuft, bietet sie dazu einen Link und einen lokal erzeugten QR-Code an. Das andere Gerät muss diese Adresse selbst erreichen können.
- Die Einstellungen der Beispiele stehen in der Adresszeile, einschließlich der manuell eingestellten Perspektive und Kalibrierung. Behandle diese Werte beim Teilen wie andere Linkinhalte. Eine über die Dateiauswahl geöffnete GLB bleibt im Tab und muss nach dem Neuladen erneut gewählt werden. Sie wird weder hochgeladen noch in einen Link geschrieben.
- **Kamera** ist freiwillig und zunächst aus. Die Auswertung läuft lokal im Worker. Die App fordert keinen Ton an. Sie speichert oder verschickt keine Kamerabilder und schreibt gemessene Kopfpositionen nicht in die URL. Wenn du den Tab in den Hintergrund legst, beendet sie den Stream. Für die Kamera kann je nach Browser eine sichere Webadresse oder die Freigabe in den Systemeinstellungen nötig sein. Die Erkennung schätzt den Mittelpunkt zwischen den Augen und seine Entfernung. Sie ermittelt keine Blickrichtung.
- **Im Raum ansehen** erscheint unter **Teilen**. Auf unterstützten Geräten öffnet sich die Systemvorschau für USDZ oder eine WebXR-Sitzung zur Platzierung auf einer Fläche. Fehlt diese Möglichkeit, kannst du die 3D-Dateien herunterladen.
- WebGL 2 zeichnet die reguläre Ansicht. Die einfachere Softwaredarstellung unterstützt die Beispielmodelle und kleinere Flächenmodelle mit reduzierter Materialdarstellung. Bei fehlendem WebAssembly kann die Erkennung über JavaScript deutlich langsamer sein. Bei blockierten Kameras oder Workern bleibt die manuelle Bedienung möglich.

## Konfiguration und Weiterentwicklung

[Parameter und Projektionsgeometrie](docs/TECHNIK.md) · [Nachtest und Hardware-Checkliste](docs/PRUEFUNG.md)

Für die Entwicklung sind Node.js ab 22.16 und npm vorgesehen. Die fertige HTML-Datei läuft ohne Node.js. Die Quelldateien liegen unter `src/`. `npm run build` erzeugt die eigenständige HTML-Datei, die Weiterleitung `test.html`, die Quellenhinweise und die Ausgabe in `dist/`.

```sh
npm ci
npm run build
npm test
npm run format:check
npm run preview -- --host 127.0.0.1
```

Der Browserlauf mit Playwright ist unter [Prüfung](docs/PRUEFUNG.md) beschrieben. Fremdsoftware und die Gewichte für die Erkennung behalten ihre jeweiligen Lizenzen. Die Hinweise sind auch offline unter **HoloDuo → Quellen und Lizenzen** lesbar.
