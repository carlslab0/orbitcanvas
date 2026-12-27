# Abnahme der Regiephase

Grundlage sind die 20 Runden auf `experiment/ai-creative-direction` seit `dbac91a`. Die Prüfung bezieht sich auf den lokalen Stand der zweiten Entwicklungsphase. Neun getrennte Agenten haben aus ihrer jeweiligen Perspektive bewertet, ob sich das Produkt verbessert hat. Die Kundenrollen sind Simulationen. Es gab keine Befragung realer Kunden und keine Noten für die empirische Qualität eines externen Modells.

| Rolle | Endurteil | Beobachtung |
| --- | --- | --- |
| Softwareentwicklung · Integrität | Ja | Zwei Grafikänderungen nach Umsortieren zurückgenommen. Neuere Notizen und manuelle Motive blieben erhalten. Kapitelziele und Kamera überstanden den JSON-Rundlauf. |
| Softwareentwicklung · Datenschutz und Kosten | Ja nach Korrektur | Der erste Durchlauf ergab ein Nein. Die unterschiedlichen Bildanweisungen für Einstieg und Abschluss verdoppelten bei identischem Titel die vorbereiteten Aufträge. Nach Korrektur lieferte die Automatik im Vierfolienfall nur noch Folie 1. Kein Dienst wurde kontaktiert. |
| Softwareentwicklung · Wartbarkeit | Ja | Gemeinsame Kamerageometrie, Kapitelplanung und Promptlogik geprüft. Die Grenzfälle ohne Layout und mit 120 Zeichen im Titel sind durch Tests abgesichert. |
| Bedienung · Tastatur | Ja | Bei 375 und 1280 px Farbwahl, Grafikwechsel, Rücknahme und Kameravorschau per Tastatur geprüft. Wegen der langen Tab-Reihenfolge ist die Rücknahme jetzt direkt auf einer Vergleichskarte per Strg+Z oder Befehl+Z möglich. |
| Bedienung · Mobil | Ja | Bei 375 × 730 px passten alle drei Perspektiven ohne horizontales Scrollen. Der Grafikvergleich benötigt vertikales Scrollen. |
| Bedienung · Verständlichkeit | Ja | Bei vier Zusatzstopps wechselte die Fahrzeit von 2,6 auf 4,4 Sekunden. Die geschätzte Sprechzeit blieb bei 1 Minute 20 Sekunden. |
| Unterricht | Ja | Auf der ersten Fassung der Verdunstungsaufnahme störten abgeschnittene Wörter. Nach der Korrektur stand die Grafik bei 960 × 540 und 1280 × 720 mittig und vollständig. Die Kapitelkarte springt direkt zu Station 4. |
| Beratung | Ja | Die fünf Folien zu den Bibliotheksöffnungszeiten erlaubten einen Vergleich. Für drei Details und zwei Rückfahrten änderte sich die Zeit zwischen 3,2 und 6,6 Sekunden. Die Sprechzeit blieb bei 28 Sekunden. |
| Redaktion | Ja | Im eigenen Entwurf zur Spätschicht blieben Text und Auswahl beim Lesen eines Beispiels erhalten. Titelkorrekturen lösten die Hinweise auf. Grafikwechsel und Rücknahme erhielten die Notizen. |

## Nachvollziehen

- `node --test tests/js/*.mjs` und `python3 -m unittest discover -s tests` prüfen Logik, Lokalisierung, Dokumentformate, Server und Paketierung.
- `python3 tests/browser/studio_suite.py --chromium /usr/bin/chromium` prüft frische Builds über lokale HTTP-Server, den Offline-Neustart, die KI-Abläufe und die Vorführung. Anbieterszenarien verwenden simulierte Antworten.
- `python3 serve.py` startet den Editor. `/?demo=water-cycle` öffnet die Vorführung und `/?template=water-cycle` die bearbeitbare Vorlage. Mit der rechten Pfeiltaste folgt ein Aufbau oder der nächste Stopp.
- `node examples/water-cycle.mjs de > Wasserkreislauf.orbit` erzeugt ein deutsches Beispiel. Für die englische Fassung das Argument `de` weglassen.
- `git log --reverse --oneline dbac91a..HEAD` zeigt die einzelnen Lieferungen. Die jeweiligen Erkenntnisse stehen im [Projektgedächtnis](gedaechtnis.md), die 20 Fragebögen in den [Kurzbefragungen](umfragen.md).

## Grenzen

Die Auswertung deckt Chromium und die beiden Oberflächensprachen ab. Live-Modelle, reale Abrechnungen, Safari, Firefox und Druckqualität wurden in dieser Phase nicht neu abgenommen. Die statische Detailvorschau orientiert sich an 16∶9. Andere Seitenverhältnisse und verfügbare Schriften können den Ausschnitt oder Zeilenfall verändern. Die Dauer einer Präsentation hängt auch vom tatsächlichen Vortrag ab.
