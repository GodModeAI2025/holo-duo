# HoloDuo · Gestaltungsprüfung 1.0.0

## Vergleich

Grundlage war der [vollständig parametrisierte Testaufruf](https://media.visales.de/holo-duo-test-3/test.html?glb=modell%2Fball.glb&name=Ball&v=Farbe%3AOrange%3AOrange&hologroesse=0.45&holo=1&holosim=duo&knick=110) mit Ball, Orange, 45 % und 110°. Ziel war eine funktionierende, eigenständige Bedienung derselben räumlichen Ansicht. Die Bildbelege der Vorlage liegen ausschließlich in der lokalen Prüfsammlung `Nachweise.zip`. Die folgenden Pfade sind relativ zu deren Wurzel. Die verlinkten eigenen Bilder liegen zusätzlich im Quellordner.

| Ansicht und Zustand | Vorlage | HoloDuo | CSS-Größe und PNG-Maße beider Aufnahmen |
| --- | --- | --- | --- |
| Telefon, erste Ansicht | `ref/src390-start.png` | `release/chromium390-duo.png` | 390 × 844 |
| Telefon, freier Blick nach Schließen der Diagnose | `ref/src390-clean.png` | `release/webkit390-duo.png` und `release/chromium390-preview.png` | 390 × 844 |
| Desktop, erster Aufruf mit demselben Link | `ref/src1360-start.png` | `release/chromium1360-duo.png` | 1360 × 900 |
| Telefon, Modell- und Materialwahl | `ref/part390-metal.png` | `release/chromium390-options.png` | 390 × 844 |
| Telefon, Einstellungen | `ref/src390-panel.png` | `release/chromium390-config.png` | 390 × 844 |

Für die Gegenüberstellung galt durchgängig ein Gerätefaktor von 1. Ein Pixel im Bild entspricht einem CSS-Pixel. Die Browserbilder wurden in identischen Fenstermaßen ohne nachträgliche Skalierung aufgenommen und gemeinsam betrachtet. Mobile Eingaben wurden im Desktop-Browser simuliert.

<p>
  <img src="docs/Duo.png" width="30%" alt="HoloDuo mit dem vorgegebenen Link">
  <img src="docs/Projektion.png" width="30%" alt="Geöffnete Projektion bei 110 Grad">
  <img src="docs/Modell.png" width="30%" alt="Sockel, Griff und Material im Auswahlfenster">
</p>

![Gesamtansicht auf einem flachen Display](docs/Vorschau.png)

**Gesamtansicht.** Im Ausgangsbild lag auf dem Telefon die Diagnose über dem Ball. Nach dem Schließen überdeckte der Kamerahinweis einen Teil seiner Unterkante. Auf dem Desktop beanspruchte die Diagnose mehr als die obere Hälfte. HoloDuo übernimmt die Gitterfläche, den orangefarbenen Ball, den Falzverlauf und die helle Anmutung. Der Browsertest öffnet sich über das Pulssymbol. Beim Start sind die Kugel und die wichtigsten Bedienelemente gleichzeitig sichtbar.

**Detailvergleich.** Auf 390 × 844 Pixeln reicht die Kugel in Duo von y = 326 bis 517. Die Falz trifft ihre Bildmitte bei y = 422. Die beiden angrenzenden Zeilen haben jeweils 160 belegte Pixel. Bei der Auswahl bleiben Sockel und Griff über der scrollbaren Liste sichtbar. Die aktuelle Oberfläche ist mit Namen, Umrandung und Häkchen gekennzeichnet. Die Winkelansicht zeigt direkt neben der Skizze, um wie viele Grad die obere Fläche von der Senkrechten abweicht. Die [Diagnose](docs/Diagnose.png) und der [Blick in den Kasten](docs/Fenster.png) sind eigenständige Zustände.

**Bewusste Änderungen.** Die App besitzt eine eigene Wortmarke, selbst erzeugte Modelle und eine kompakte Leiste für Vorschau, Duo und Fenster. Das Messfenster ist am Anfang geschlossen. Die Projektion setzt das Zentrum der Kugel auf die Falz. Ein Flachbildschirm startet ohne ausdrückliche Vorgabe in der Vorschau. Die Attribute des Bauteils sind in einem Dialog zusammengefasst, damit sich Kombinationen direkt gegeneinander prüfen lassen.

## Befunde und Nachtests

| Priorität und betroffene Stelle | Vorher | Änderung und Beleg nach der Korrektur |
| --- | --- | --- |
| P1 · Sichtbarkeit im Modell- und Winkeldialog | `view/chromium390-config.png` und `view/chromium390-options.png` zeigen die frühe Überdeckung. | Die App zeichnet beim Einstellen eine kleinere Ansicht und stellt anschließend die volle Szene wieder her. `release/chromium390-config.png`, `release/chromium390-options.png` und Bildhash in `qa32/results.json` unter `start`. |
| P2 · Standfläche im Fenster | In `view2/chromium669-room.png` ragt der Sockel in den Bedienbereich. | Die Bodenhöhe berücksichtigt die gemessene Unterkante des freien Bereichs. `release/chromium669-room.png`. |
| P1 · Vollbild | `qa1/chromium-offline-failure.png` zeigt verbliebene Elemente. | Die Vollbildregel gilt unabhängig von der Fensterbreite. `qa32/chromium-offline-full.png` und `qa32/chromium-offline-restored.png`. |
| P1 · Kamerastart und Abschalten | Lokaler WebKit-Start und Firefox nach Trennung in `qa5/webkit-camera-failure.png` und `qa5/firefox-camera-failure.png`. | Die eingebetteten Daten gehen direkt an den Worker. Die App prüft zusätzlich den Zustand der Videospur. `qa32/webkit-camera-following.png` und `qa32/results.json` unter `camera`. |
| P1 · Gerätefalz | `qa7/chromium-folded-failure.png` zeigt eine Modustaste auf dem simulierten 15-Pixel-Scharnier. | Die Gruppen nutzen getrennte Flächen. `qa32/chromium-folded-book.png`, `qa32/chromium-folded-bookDialog.png` und `qa32/chromium-folded-stackedDialog.png`. |
| P2 · Vergrößerte Schrift | In `qa9/firefox-layout-390-135.png` und `qa9/chromium-layout-550-135.png` drängen sich die Modustasten. | Die Aufteilung und Abstände passen sich an. `zoom/firefox-layout-390-135.png`, `zoom/chromium-layout-550-135.png` und `zoom/webkit-layout-870-135.png`. |
| P1 · Dialogfokus | Bei geschlossenen Details erreichte Rückwärts-Tab nicht zuverlässig das letzte sichtbare Ziel. Siehe `qa10/results.json` und `qa11/webkit-access-failure.png`. | Verborgene Inhalte werden ausgelassen. `qa32/webkit-access-focus.png` und `qa32/chromium-access-focus.png` zeigen den sichtbaren Fokus. Escape kehrt zum Auslöser zurück. |
| P1 · Frei verschobene Trennlinie | `qa17/chromium-range-conflict-390-quer-80.png` zeigt die Kamerakarte über dem Modell und dem Griff. | Bei asymmetrischer Aufteilung wechselt die Bedienung auf die freie Seite. `qa32/chromium-range-split-390-80.png` und 84 erfolgreiche Trefferprüfungen. |
| P2 · Hinweis bei verlorenem AR-Ziel | `qa26/results.json` dokumentiert die Aufforderung zum Versetzen trotz fehlender Fläche. | Bei fehlendem Treffer fordert die App zum Suchen auf. Die letzte Position bleibt erhalten. `qa32/results.json` unter `placement` dokumentiert beide Ausstiege und die gemessenen Bildpunkte. |
| P1 · Ruhige Kamera bei langsamer Erkennung | In `prev/chromiumtimeline.json` springt die Ansicht bei sichtbarem Gesicht fünfmal in die Suche zurück. Der verzögerte Test in `qa30/results.json` zeigt denselben Effekt. | Während der Auswertung behält das Bild die Kopfposition bei. `now/chromiumtimeline.json` zeigt die Rückkehr zur Mitte nach dem Ausblenden und die erneute Erkennung. `qa32/results.json` enthält den Nachtest `pendingFrame`. |

Die frühen Läufe enthielten auch korrigierte Testannahmen. Betroffen waren die Lage des Griffzentrums, das asynchrone Kopierergebnis, eine einzelne Glanzstelle bei der Texturprobe und die Auswertung einer Bildgrenze. Die früheren Messungen bleiben unter ihren eigenen Prüfsummen erhalten.

## Abschluss

- Browseraktionen umfassten Kamera ein und aus, Ziehen, Zoom, Einstellungen, Trennlinie, Modellwechsel, Tastatur, Vollbild, Speichern und Rückkehr. Die [Funktionsprüfung](docs/PRUEFUNG.md) beschreibt Messverfahren und Grenzen.
- Die Konsole wurde bei Seitenstart, Interaktionen und Grafikverlust geprüft. Die 42 WebGL-Warnungen beim Wiederherstellen in `qa22/results.json` sind seit `qa23/results.json` behoben. Die verbleibenden Firefox-Hinweise und ergänzenden Kontrastmessungen sind im Prüfbericht vermerkt.
- Im geprüften Umfang ist kein behebbarer P0-, P1- oder P2-Befund offen. Das reale Zusammenspiel von Kamera, Gehäuse, Falz, Anzeige und System-AR bleibt eine Geräteprüfung.

final result: passed
