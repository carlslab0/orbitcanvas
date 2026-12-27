[Orbit](../../../README.md) / [Entwicklungsnotizen](../README.md)

# Zwei Arbeitsweisen für Orbit

**Projektvorschlag auf `proposal/editor-modes`** · Ausgangspunkt ist [beta bei b4dfa33](https://github.com/carlslab0/orbitcanvas/commit/b4dfa33172ab3504e2b6dd18d004aa1932d1043f). Die laufende Anwendung bleibt unverändert.

[**Klickmodell als HTML-Datei**](entwurf.html) · Auf GitHub die Datei über „Download raw file“ herunterladen und lokal im Browser öffnen. Sie enthält zwei vorbereitete Beispiele und speichert nichts. **Zur Startwahl** setzt die Demo zurück. Die echte Neuanlage soll mit einer leeren Leinwand oder einer leeren Folie beginnen.

![Startwahl im Klickmodell](start.png)

## Entscheidung

**Empfehlung für die Beta** · Beim Erstellen einer Präsentation zwischen **Freie Leinwand** und **Folien** wählen. Im Editor ersetzt **Leinwand | Folien** den heutigen Schalter **Karte | Folien**. Beide Ansichten bearbeiten dasselbe Projekt und denselben Ablauf. Der Wechsel ist jederzeit umkehrbar. Das Storyboard bleibt ein Werkzeug für die Reihenfolge.

Der konkrete Gewinn zeigt sich bei einer Kamerafahrt. Heute muss man verstehen, dass „Freie Leinwand“ das Einfügeziel ändert, „Karte“ den Arbeitsbereich öffnet und „Ansicht“ eine Station erzeugen kann. Künftig liegt **Kamerastation hinzufügen** direkt über der Leinwand. Wer Folien wählt, startet sofort in einem bearbeitbaren Rahmen mit **Neue Folie** und **Layout**.

| Variante | Vorteil | Risiko | Bewertung |
| --- | --- | --- | --- |
| Bestehende Oberfläche nur umfärben | Geringer Aufwand | Die drei Entscheidungen bleiben bestehen. | Reicht für die Orientierung allein nicht aus |
| Getrennte Projektarten | Sehr klare Neuanlage | Mischprojekte, Import, Übergänge und Exporte bräuchten Konvertierungsregeln. | Zu hoher Preis für einen einfacheren Start |
| Zwei Arbeitsweisen für dasselbe Projekt | Passende Werkzeuge, ein Ablauf, bestehende Dateien bleiben nutzbar | Ausgeblendete Funktionen können schwerer zu finden sein. | Empfohlen mit sichtbarem Umschalter und gezielten Wechselangeboten |

## Einstieg und Wechsel

- **Neues Projekt** öffnet zwei gleichwertige Schaltflächen. „Freie Leinwand — Objekte frei platzieren und mit der Kamera verbinden“ und „Folien — Eine Folie nach der anderen mit Layouts gestalten“. Auf kleinen Bildschirmen stehen sie untereinander. „Abbrechen“ lässt das bisherige Projekt unberührt. Import und vorhandene Projekte bleiben direkt erreichbar.
- **Freie Leinwand** beginnt ohne sichtbaren Rahmen. Beim ersten freien Objekt entsteht wie heute eine Übersicht. Der Nutzer zieht einen Ausschnitt auf oder wählt **Aktuelle Ansicht übernehmen** und speichert eine Station. Die Bewegung wird an der Zielstation eingestellt. Freie Ausschnitte behalten ihre Position, Objektstationen folgen dem Objekt.
- **Folien** beginnt mit einer leeren 16:9-Folie und einer Station. **Neue Folie** erzeugt genau einen Rahmen mit einer Station. Neue Folien erhalten standardmäßig einen Schnitt. Bestehende Kamerafahrten behalten ihre Einstellungen.
- **Beim Öffnen** gilt die zuletzt verwendete Ansicht dieses Projekts auf diesem Gerät. Fehlt sie, starten reine Rahmenprojekte mit Rahmenstationen in Folien. Freie Inhalte, gemischte Projekte, leere Projekte oder Kameraziele starten auf der Leinwand. Ein neu importiertes PowerPoint beginnt in Folien, das Einfügen in ein bestehendes Projekt behält dessen Ansicht.
- **Wechsel** erhält Zoom je Ansicht, aktive Route, Station, Auswahl soweit darstellbar, Entwürfe und Rückgängig-Verlauf. Ein Moduswechsel allein erzeugt keine Folie, keine Kopie, keinen Eintrag in der Projekthistorie und keine veränderte Präsentation. Laufende Zeichen- oder Texteingaben müssen zuerst sicher abgeschlossen werden können.

## Was jeweils sichtbar ist

| Bereich | Freie Leinwand | Folien |
| --- | --- | --- |
| Kennzeichnung | Türkis `#00746B`, Pfadsymbol, Text „Leinwand“ | Violett `#543CDA`, Foliensymbol, Text „Folien“ |
| Primäraktion | Kamerastation hinzufügen | Neue Folie |
| Arbeitsfläche | Freie Positionierung, Hand, Zoom, Minikarte und Kamerapfad | Ein Rahmen im Fokus, Layout, Überschriften, Foliennavigation |
| Linke Leiste | Stationen mit Zieltyp und Reihenfolge | Folienminiaturen in derselben Reihenfolge, Kamerastationen mit eigenem Symbol |
| Rechte Leiste | Ausschnitt, Fahrt, Dauer, Krümmung und Vorschau | Layout, Hintergrund, Übergang und Notizen |
| Kontextabhängig | Rahmenwerkzeuge unter „Mehr“, Verbindungen und Gruppenansicht nur für passende Rahmen | Freie Kameraziele als Vorschau mit „Auf Leinwand bearbeiten“ |
| Gemeinsam | Text, Formen, Medien, KI, Ebenen, Rückgängig, Storyboard, Vorführen, Export | Dieselben Befehle mit dem aktiven Rahmen als Einfügeziel |

Die Akzentfarbe markiert die aktive Schaltfläche, die Hauptaktion und die Auswahl im Ablauf. Ein Symbol, ein sichtbarer Name und `aria-pressed` kennzeichnen den Modus zusätzlich. Text und Fokus müssen auch bei hoher Kontrasteinstellung erkennbar bleiben. Die Farben der Präsentation, ihrer Miniaturen und aller Exporte bleiben gleich.

![Freier Einstieg mit Kamerastationen](leinwand.png)

![Folienmodus mit Rahmen und Layout](folien.png)

## Der entscheidende Grenzfall

Eine Lehrerin zeichnet die Reise zum Mond auf die freie Leinwand. Sie speichert die Erde und den Mond als Stationen und möchte dazwischen eine Folie mit einer Frage zeigen.

1. Sie wählt die Station „Erde“ und wechselt zu **Folien**. Die Ansicht zeigt die Erde als **Kameravorschau**. „Auf Leinwand bearbeiten“ führt direkt zum Original zurück.
2. Erst **Erste Folie anlegen** fügt einen 16:9-Rahmen mit eigener Station nach „Erde“ ein. Die neue Folie wird außerhalb bestehender Inhalte platziert. Es entsteht kein Bildschirmfoto der Erde.
3. Die freie Station „Mond“ bleibt im Ablauf sichtbar. Beim Vorführen gilt in beiden Arbeitsweisen dieselbe Reihenfolge. Die [gemeinsame Übersicht im Klickmodell](mixed.png) zeigt die neue Folie neben der freien Szene.
4. Eine automatische Gesamtübersicht zeigt wie bisher die gesamte Arbeitsfläche, einschließlich hinzugefügter Rahmen. Für unveränderliche Bildausschnitte eignet sich eine feste Kamerastation. Durch den Wechsel allein ändert sich kein Ausschnitt.

![Eine freie Station bleibt beim Wechsel im Ablauf erhalten](wechsel.png)

**Weitere Regeln** · Freie Objekte werden beim Wechsel weder verschoben noch an einen Rahmen gebunden. Auf der Leinwand ist der Standard außerhalb einer bewussten Rahmenauswahl das freie Einfügen. Bei ausgewähltem Rahmen wird das Einfügeziel angezeigt. Folien mit mehreren Besuchen behalten ihre Stations-IDs. „Station entfernen“ und „Folie löschen“ bleiben getrennte Aktionen. Eine leere Leinwand bietet in Folien ausdrücklich die erste Folie an. Bei einer defekten Station hat „Ziel reparieren“ Vorrang. Ein gesperrter Rahmen bleibt gesperrt.

## Umsetzungsplan

Die Abschnitte sind einzeln prüfbare Arbeitspakete für eine spätere Implementierung. Nur der Vorschlag und das Klickmodell gehören zum jetzigen Stand.

| Paket | Betroffener Code | Abnahme |
| --- | --- | --- |
| 1 · Einstieg und Ansicht | [Editor](../../../web/app.js), [Bibliothek](../../../web/files/library.js), [Ansichten](../../../web/story/views.js), [HTML](../../../web/index.html) | Willkommen, Datei → Neu und Bibliothek verwenden dieselbe Auswahl. Abbrechen legt nichts an. Beide Startzustände und Wiederöffnen funktionieren offline. |
| 2 · Befehle und Farbe | [Ansichtsstile](../../../web/story/views.css), [Editorstile](../../../web/ui/polish.css), [Suche](../../../web/ui/finder.js), [Übersetzungen](../../../web/i18n/de.js) | Eine gemeinsame Regel pro Befehl für Werkzeugleiste, Tastatur, Kontextmenü, Suche und Touch. Keine unsichtbar fokussierbaren Werkzeuge. Deutsche und englische Beschriftung bei 390 und 1280 Pixeln. |
| 3 · Kamera und Mischprojekte | [Stationen](../../../web/core/story.js), [Ansichten](../../../web/story/views.js), [Editor](../../../web/app.js) | Zwei freie Kamerastationen, eine dazwischen eingefügte Folie und mehrere Routen lassen sich in beiden Ansichten abspielen. Direkte Wechsel zwischen Ansichten erhalten sämtliche Ziele. |
| 4 · Integration und Freigabe | [KI](../../../web/ai/ai.js), [Hilfe](../../../web/help.html), [Orbit-Wissen](../../../web/ai/ai-features.js), [Offline-Cache](../../../web/offline.js), [Testleitfaden](../../testing.md) | KI, PowerPoint, lokale Bibliothek, Standalone-Datei und Export erhalten ihre bestehenden Funktionen. Editor und Hilfetexte stimmen überein. |

### Technische Leitplanken

- `setupEditorViews` steuert die Ansicht und setzt `body.dataset.editorView` auf `map` oder `slides`. Bestehende IDs `view-map` und `view-slides` erhalten. `free-canvas` setzt heute das Einfügeziel. Die Funktion bleibt bei Bedarf als kontextuelle Aktion „Auf Leinwand einfügen“ erreichbar. Kein weiterer Modusschalter.
- Die freie Ebene mit `free: true` bleibt ein interner Träger. Für die Frage „Gibt es Folien?“ nur reguläre Rahmen zählen. Der bestehende [Projektleser](../../../web/core/model.js) und das Format v8 bleiben unverändert. Eine optionale Ansichtspräferenz gehört in lokale UI-Einstellungen mit dem Bibliotheksschlüssel, bei fehlendem Speicher in den Tab. Beim Löschen des Projekts auch die Präferenz entfernen. Versionen, geteilte Dateien und Präsentationsausgaben enthalten sie nicht.
- Den bestehenden Schutz vor einem Wechsel bei ungesicherten Eingaben und die getrennten Kamerapositionen in `views.js` erhalten. Befehle wie **F**, Zeichnen, die Suche oder „KI → Folien erstellen“ dürfen keinen unerklärten Moduswechsel auslösen. Bei Bedarf „Auf Leinwand bearbeiten“ oder „In Folien öffnen“ anbieten. Bestehende Bearbeitungsrechte haben Vorrang. Beim Einfügen einer KI-Folie in ein laufendes Projekt Ziel und Ergebnis vorab zeigen.
- Editorfarben auf die Bedienelemente begrenzen. Globale Farbvariablen können bis in die Präsentationsfläche vererbt werden. Vorführen, Videos, Vorschaubilder und PDF mit identischen Projektdaten in beiden Ansichten vergleichen.

## Entscheidung vor der Übernahme in beta

**Automatisierte Abnahme** · [Freie Leinwand](../../../tests/browser/free_canvas.py), [Ansichtswechsel](../../../tests/browser/views.py), [Kamerafahrt](../../../tests/browser/camera_flight.py), [Bibliothek](../../../tests/browser/library_e2e.py), [Storyboard](../../../tests/browser/storyboard.py) und [Tastatur](../../../tests/browser/editor_accessibility.py) erweitern. Ein Referenzprojekt mit freier Ebene, regulären Rahmen, Regionen, Objektzielen, mehreren Routen und Notizen zehnmal umschalten. Vor und nach reinen Wechseln müssen die serialisierten Projektdaten identisch sein. Danach im Browser und mit der eigenständigen HTML-Datei offline erneut öffnen. Auf macOS in Firefox, Chrome und Safari prüfen.

**Verständlichkeit prüfen** · Vorgeschlagener Pilot mit sechs Personen, jeweils zur Hälfte mit Erfahrung in Folienprogrammen und in freien Zeichenwerkzeugen. Die Hälfte beginnt mit der bisherigen Beta, die andere mit der neuen Oberfläche. Gleichwertige Aufgaben mit unterschiedlichen Inhalten verwenden. Ohne Erklärung eine Fahrt zwischen zwei freien Details anlegen, drei Folien erstellen und eine freie Station nach einem Wechsel wiederfinden. Zeit bis zur ersten Vorschau, Fehlklicks, Hilfebedarf und unerwartet erzeugte Rahmen erfassen. Das ist ein Testplan, es liegen keine Ergebnisse mit Nutzern vor.

**Freigabevorschlag** · Mindestens fünf von sechs Personen schaffen jede Kernaufgabe ohne Hilfe. Der Median bis zur ersten freien Fahrt soll gegenüber der heutigen Beta sinken. Die Folienaufgabe darf sich im Median um höchstens zehn Prozent verlängern. Jeder Verlust von Inhalten, Stationen oder Notizen blockiert die Übernahme. Bei Orientierungsproblemen zuerst Beschriftung und Werkzeugplatzierung nachbessern. Bis zur Abnahme bleibt die bisherige Ansicht der Rückweg.

## Umfang des Klickmodells

Der Entwurf demonstriert die Startwahl, Akzentfarben, angepasste Werkzeuge, freie Kameraausschnitte, Layoutwechsel, eine gemischte Reihenfolge und die Wiedergabe. Er enthält vorbereitete Beispielgrafiken. Speichern von Projekten, vollständige Objektbearbeitung, KI, Import und Export bleiben Aufgaben des echten Editors.

**Kurzer Probelauf** · Wähle **Freie Leinwand**, verschiebe die Rakete und klicke **Fahrt ansehen**. Wechsle bei „Erde“ zu **Folien**, wähle **Erste Folie anlegen** und ändere das Layout. Kehre zur **Leinwand** zurück und klicke **Alles zeigen**. Mit **Vorführen**, den Pfeiltasten und **Esc** kannst du den gemischten Ablauf testen.

**Geprüft im Klickmodell** · In Chrome bei 320, 390, 768 und 1260 Pixeln Breite ließen sich die Beispiele per Maus und Tastatur bedienen. Bei 1366 Pixeln blieben der manuelle Zoom und die Stationsfolge nach zehn Wechseln hin und zurück erhalten. Auch animierte Fahrt, Folienschnitt, Rückkehr zum gewählten Ausschnitt und Wiedergabe funktionierten nach dem Laden ohne weitere Netzwerkanfragen. Die Prüfung der vollständigen Anwendung und die vorgeschlagenen Nutzertests stehen aus.
