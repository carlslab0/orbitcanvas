[Orbit](../../../README.md) / [Entwicklungsnotizen](../README.md)

# Zwei Arbeitsweisen für Orbit

Der Branch `proposal/editor-modes` enthält den vollständigen Orbit-Editor mit zwei Arbeitsweisen. Er baut auf [beta bei b4dfa33](https://github.com/carlslab0/orbitcanvas/commit/b4dfa33172ab3504e2b6dd18d004aa1932d1043f) auf. Der frühere [Gestaltungsentwurf](https://github.com/carlslab0/orbitcanvas/tree/4e40e4f/docs/agents/editor-modes) ist im Git-Verlauf dokumentiert.

## Lokal ausprobieren

Starte im Projektordner `python3 serve.py --bind 127.0.0.1 --port 3012` und öffne [Orbit mit der Startauswahl](http://127.0.0.1:3012/?new=1). Du erreichst dieselbe Auswahl über **Datei → Neue Präsentation**, über die Bibliothek oder den Willkommensbereich. Bis zur Auswahl bleibt das bisherige Projekt geöffnet. Mit **Esc** kannst du abbrechen.

![Startauswahl im Orbit-Editor](start.png)

## Entscheidung

Eine Präsentation hat einen gemeinsamen Ablauf. Beide Ansichten verwenden dieselben Objekte, Notizen und Kamerastationen. Dadurch lässt sich mitten in einer freien Kamerafahrt eine einzelne Folie zeigen. Auch nach dem Wechsel bleiben alle Objekte bearbeitbar. Die Farbe und der beschriftete Schalter oberhalb der Arbeitsfläche zeigen die aktuelle Ansicht.

| | Freie Leinwand | Folien |
| --- | --- | --- |
| Start | Leere Arbeitsfläche ohne Rahmen | Eine leere 16∶9-Folie mit einer Station |
| Akzent | Türkis `#00746b` | Violett `#543cda` |
| Hauptaktion | Kamerastation hinzufügen | Neue Folie |
| Werkzeuge | Freie Platzierung, Kamerapfad, Minikarte und bei mehreren Rahmen auch Verbindungen und Gruppenansicht | Layout, Überschriften, Textformatierung und Navigation durch den Ablauf |
| Neue Station | Bereich aufziehen oder Ansicht verwenden | Neuer Rahmen mit direktem Schnitt nach der gewählten Station |

Eine Aufteilung in getrennte Dateitypen würde für Mischprojekte Konvertierungen erfordern. Hier bleibt der Wechsel eine lokale Einstellung. Ausgeblendete Werkzeuge können schwerer zu finden sein. Deshalb bleibt der Wechsel direkt über der Arbeitsfläche erreichbar und eine Kameravorschau bietet **Auf Leinwand bearbeiten** an.

## Kamerafahrt und Folie im selben Projekt

1. Öffne [die Mondphasen-Vorlage](http://127.0.0.1:3012/?template=lesson) und wähle **Vorlage verwenden**. Orbit legt eine bearbeitbare Kopie an. Diese Vorlage enthält freie Objekte und sechs Stationen.

![Freie Leinwand mit der Mondphasen-Vorlage](leinwand.png)

2. Wähle die zweite Station „Waxing crescent“ und dann **Folien**. In der Vorschau führt **Auf Leinwand bearbeiten** zum Ausschnitt zurück.

![Die ausgewählte Kamerastation in der Folienansicht](wechsel.png)

3. Wähle **Erste Folie anlegen**. Gib rechts einen Titel ein. Die neue Folie wird zur dritten Station. Die übrigen Kamerastationen behalten ihre Ausschnitte.

![Eine Frage auf der neu eingefügten Folie](folien.png)

4. Wechsle zur **Leinwand** und drücke **0** für die Übersicht. **Vorführen** spielt in beiden Ansichten dieselbe Reihenfolge ab. Die automatische Gesamtübersicht schließt den neuen Rahmen ein. Ein fest gespeicherter Bereich behält seine Grenzen.

![Die Folie liegt neben der freien Szene](mixed.png)

## Technische Umsetzung

- [Projektstart](../../../web/app.js) und [Bibliothek](../../../web/files/library.js) verwenden einen gemeinsamen Dialog. Ein Projekt im geöffneten Bibliotheksordner bleibt diesem Ordner zugeordnet.
- [Ansichten](../../../web/story/views.js) merken die zuletzt gewählte Ansicht pro Bibliotheksprojekt im Browser. Beim endgültigen Löschen wird diese Einstellung entfernt. Wenn der Browser die Speicherung der Einstellung blockiert, gilt sie für den laufenden Tab. Das Dateiformat und die Projektversionen bleiben unverändert.
- Beim Öffnen ohne gespeicherte Ansicht prüft Orbit den Ablauf einschließlich der weiteren Routen. Projekte mit reinen Rahmenstationen öffnen in Folien. Freie Inhalte, gemischte Abläufe, fehlende Ziele und leere Projekte öffnen auf der Leinwand. Die interne freie Ebene zählt dabei nie als Folie. Beim ersten Besuch bleibt die Beispielpräsentation mit der Willkommensleiste auf der Leinwand.
- [Editorstile](../../../web/story/views.css) begrenzen die Farbumschaltung auf den Editor. Farbwahl, Vorführen und Exporte verwenden weiterhin die Projektfarben.
- Der [Browser-Test](../../../tests/browser/editor_modes.py) überprüft die Neuanlage, zwei Kamerastationen, das Einfügen in einen Abschnitt, zehn Ansichtswechsel, identische Projektdaten, Rückgängig, Wiederholen und die Einstellung nach dem Neuladen. Die [Testsuite](../../../tests/browser/studio_suite.py) führt ihn mit der gepackten Website und der eigenständigen HTML-Datei aus.

## Entscheidung vor der Übernahme in beta

**Verständlichkeit prüfen** · Vorgeschlagener Pilot mit sechs Personen, jeweils zur Hälfte mit Erfahrung in Folienprogrammen und in freien Zeichenwerkzeugen. Die Hälfte beginnt mit der bisherigen Beta, die andere mit der neuen Oberfläche. Gleichwertige Aufgaben mit unterschiedlichen Inhalten verwenden. Ohne Erklärung eine Fahrt zwischen zwei freien Details anlegen, drei Folien erstellen und eine freie Station nach einem Wechsel wiederfinden. Zeit bis zur ersten Vorschau, Fehlklicks, Hilfebedarf und unerwartet erzeugte Rahmen erfassen. Das ist ein Testplan, es liegen keine Ergebnisse mit Nutzern vor.

**Freigabevorschlag** · Mindestens fünf von sechs Personen schaffen jede Kernaufgabe ohne Hilfe. Der Median bis zur ersten freien Fahrt soll gegenüber der heutigen Beta sinken. Die Folienaufgabe darf sich im Median um höchstens zehn Prozent verlängern. Jeder Verlust von Inhalten, Stationen oder Notizen blockiert die Übernahme. Bei Orientierungsproblemen zuerst Beschriftung und Werkzeugplatzierung nachbessern. Bis zur Abnahme bleibt die bisherige Ansicht der Rückweg.
