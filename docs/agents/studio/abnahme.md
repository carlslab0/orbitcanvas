# Orbit 0.41.0-alpha.2 · Abnahmebericht

Der Vergleich bezieht sich auf `bb4c04c` und die Änderungen auf `experiment/ai-creative-direction`. Schwerpunkt ist die Arbeit mit KI-Entwürfen und lokal eingefügten Gliederungen. Das Dateiformat bleibt bei Version 8.

[Plan und Rollen](plan.md) · [Zehn Kundenumfragen](umfragen.md) · [Testanleitung](../../testing.md#studio-regression-suite)

## Ergebnis je Meilenstein

| Ziel | Nachweis |
| --- | --- |
| M1 · Gleiche Titel | [Identität](../../../tests/js/ai_identity.mjs) und [Browser](../../../tests/browser/ai_order.py) prüfen den Tausch zweier Kapitel mit „Fazit“. |
| M2 · Verschieben | [Reihenfolge](../../../tests/js/ai_order.mjs) und Browser prüfen Bewegung innerhalb eines Kapitels, Bilder, Notizen, Übernahme und Rückgängig. |
| M3 · Offline-Einstieg | [Einstieg](../../../tests/browser/ai_entry.py) prüft Begrüßung, Dateimenü, Suche und den weiterhin verfügbaren einfachen Import. |
| M4 · Anbieter | [Anbietertests](../../../tests/browser/ai_providers.py) prüfen die aufklappbare Modellauswahl, Kosteninformation und den Anbieterwechsel mit simulierten Antworten. |
| M5 · Textprüfung | [Logiktests](../../../tests/js/ai_draft_checks.mjs) prüfen Kapitelgrenzen, Unicode und die Schwellen von 70 und 300 Zeichen. |
| M6 · Korrekturen | [Studio-Ablauf](../../../tests/browser/ai_studio.py) prüft die Auswahl des zweiten Titels, direktes Überschreiben und Löschen mit anschließender Pause. |
| M7 · Redezeit | Derselbe Ablauf prüft den Grenzwert, Zeitüberschreitung, Zeitreserve, ungültige Eingabe und Rücksprung zum Budget. |
| M8 · Übergabe | Derselbe Ablauf vergleicht den UTF-8-Download mit dem sichtbaren Text, auch während einer ungültigen Zwischenfassung. |
| M9 · Automatisierung | [Workflow](../../../.github/workflows/studio.yml) und [lokale Suite](../../../tests/browser/studio_suite.py) prüfen die Kernlogik, das entpackte Webpaket und die isolierte HTML-Datei. |
| M10 · Durchlauf | In beiden Paketen wurden der deutsche und englische Entwurf als editierbare Inhalte übernommen und mit einem Schritt rückgängig gemacht. Die eingebettete Hilfe liegt in beiden Sprachen vor. |

## Gremium

Neun getrennte Agenten prüften aus drei Perspektiven, jeweils ohne Entwicklungsauftrag. Die folgenden Einzelurteile sind zusammengefasst. Das Gremium war sich einig, dass sich der geprüfte Ablauf verbessert hat. Das Ergebnis ist eine simulierte qualitative Bewertung. Es belegt keine Kundenzufriedenheit im Markt.

| Perspektive | Urteil | Begründung und Einschränkung |
| --- | --- | --- |
| Software · Datenintegrität | Ja | 1.800 zusätzliche Verschiebevarianten sowie Tests mit Bildern und Notizen. Der anfängliche Notizverlust nach verzögertem Überschreiben wurde behoben und nachgeprüft. |
| Software · Datenschutz | Ja | Offline-Neustart aus dem Cache, keine Provideranfragen im lokalen Ablauf und exakte Trennung des Downloads von separaten Notizen. Der verlorene erste Klick bei unfertigen Gliederungen wurde behoben und mit langem Tastendruck der Maus nachgeprüft. |
| Software · Wartbarkeit | Ja | Frische Pakete und Regressionstests bestanden. Die Zeilenerkennung der Gliederung sollte langfristig eine gemeinsame Quelle haben. Die Navigation nutzt nun dieselben Textbereiche wie die Verschiebeschaltflächen. |
| Bedienung · Tastatur | Ja | Eingabetaste, Leertaste, Fokuswechsel an Kapitelgrenzen und Korrekturauswahl funktionieren. Escape führt nach dem Einstieg über die Suche wieder zur Suchschaltfläche. Die Reihenfolge über Tab bleibt lang. |
| Bedienung · Mobil | Ja | Bei 320 × 660 Pixeln ist der Check nach der Anpassung direkt sichtbar. Lange Zeitangaben bleiben lesbar. Für die Verschiebepfeile muss man etwas scrollen. |
| Bedienung · Orientierung | Ja | Offline-Einstieg und Modellwahl sind leichter auffindbar. Die zwei Gliederungswege können beim Erstkontakt ähnlich wirken. Die Rückkehr zur KI-Konfiguration nennt jetzt das Ziel „Orbit KI“. |
| Simulierte Kundin · Unterricht | Ja | Die Unterrichtspräsentation zum Wasserkreislauf ließ sich an sechs Stationen vorführen. Zu frühes Trennen verhinderte einen Neustart. Ein langes Wort und die Schriftverfügbarkeit blieben prüfenswert. |
| Simulierter Kunde · Beratung | Ja | Der Vier-Folien-Vortrag ließ sich von 15 Sekunden Überschreitung auf das Budget kürzen. Die Anzeige unter den Notizen erspart nach der Nachbesserung das Scrollen. |
| Simulierte Kundin · Redaktion | Ja | Beim Umordnen blieben Foto und Notizen erhalten. Die Zeitwarnung ist nach der Korrektur im eingeklappten Check unabhängig von den Texthinweisen sichtbar. |

## Testumfang und Grenzen

- Lokal bestanden 362 JavaScript- und 41 Python-Tests. Der allgemeine Chromium-Smoke-Test und die Studio-Suite liefen erfolgreich. Die Suite prüft auch einen neuen Tab ohne Netz nach bestätigter Cache-Bereitschaft.
- Die Umgebung blockiert direkte Datei-URLs. Chromium öffnete die Einzeldatei über einen lokalen HTTP-Server ohne weitere Projektdateien. Die Mobilprüfung nutzte simulierte Ansichten. Ein physisches Telefon mit Bildschirmtastatur wurde nicht geprüft.
- Anbieter wurden simuliert. Bezahlte Modellaufrufe und die Ausführung des Workflows auf GitHub wurden nicht geprüft.
- Bei vollständig identischen Texten im selben Kapitel lässt sich die gewünschte Zuordnung aus eingefügtem Text allein nicht ableiten. Dafür die Verschiebeschaltflächen verwenden.
- Die Zeitplanung setzt 120 Wörter pro Minute und mindestens fünf Sekunden pro Folie an. Bei knappen Terminen die tatsächliche Dauer proben. Das Zeitbudget gilt im aktuellen Dialog.
- Die Textdatei enthält auch Vertrauliches, das direkt in der Gliederung steht. Für eine vollständige bearbeitbare Kopie das übernommene Projekt als `.orbit` speichern.
