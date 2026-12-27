# Kundenumfragen zu Orbit Studio

Ein Rechercheagent entwirft nach jedem erreichten [Meilenstein](plan.md) einen Fragebogen und simuliert eine mögliche Antwort aus Kundensicht. Sämtliche Rollen sind fiktiv. Es wurden keine Menschen befragt und keine Nutzungsdaten erfasst. Die Antworten helfen, Fragen für spätere Nutzertests zu finden. Aus ihnen lassen sich weder Zufriedenheitswerte noch Aussagen über die Häufigkeit von Problemen ableiten.

## Kundenprofile

| Rolle | Arbeitssituation | Worauf die Person achtet |
| --- | --- | --- |
| Lehrkraft | Bereitet Unterricht auf einem Schulgerät vor und präsentiert bei unzuverlässiger Internetverbindung. | Einstieg ohne Konto, verständliche Bedienelemente und lokale Verfügbarkeit |
| Beraterin | Bereitet einen kurzen Kundentermin vor und gibt Unterlagen an Dritte weiter. | Zeitbudget, Änderungen kurz vor dem Termin und Vertraulichkeit |
| Redakteur | Bearbeitet ähnliche Kapitel in mehreren Sprachfassungen und koordiniert Korrekturen. | Zuordnung von Inhalten, Tastaturbedienung und nachvollziehbare Änderungen |
| IT-Verantwortliche | Prüft eine neue Version für den Einsatz im Team. | Wiederholbare Prüfungen, erkennbare Grenzen und Aufwand für die Einführung |

## Ablauf

1. Eine passende Rolle erhält eine konkrete Arbeitsaufgabe ohne Lösungshinweis.
2. Offene Fragen erfassen Ergebnis, Unsicherheiten und mögliche Alternativen. Auch Abbruch, fehlender Bedarf oder ein unverändertes Urteil sind zulässig.
3. Der **Prüfbefund** verweist auf den technischen Nachweis des Teams. Die **simulierte Antwort** beschreibt eine mögliche Wahrnehmung aus der gewählten Rolle.
4. Die **offene Frage** benennt eine verbleibende Unsicherheit. Eine **Empfehlung** schlägt vor, wie sie sich überprüfen oder ein belegtes Problem beheben lässt.

Die folgenden Bögen erscheinen in der Reihenfolge der abgeschlossenen Prüfungen. Die Meilensteinnummer verweist auf den Entwicklungsplan.

## M1 · Gleiche Titel in verschiedenen Kapiteln

**Aufgabe für den Redakteur.** Bereite einen Städtebericht mit je einer Folie „Fazit“ für Berlin und Hamburg vor. Hinterlege pro Stadt eigene Sprechernotizen. Ändere die Reihenfolge der beiden Kapitel und überprüfe den Bericht vor der Übergabe.

1. Woran erkennen Sie, welche Notizen zu welcher Stadt gehören?
2. Was haben Sie nach dem Umstellen zusätzlich kontrolliert?
3. Wann würden Sie die Folientitel zur Sicherheit umbenennen?

**Prüfbefund.** Im deutschsprachigen Offline-Entwurf unter Chromium blieben die Notizen nach dem Kapiteltausch bei der richtigen Stadt. Das Team meldete 34 erfolgreiche JavaScript-Prüfungen, darunter [Tests zur Folienzuordnung](../../../tests/js/ai_identity.mjs).

**Simulierte Antwort.** „Die Ortsnamen in meinen Notizen stimmen wieder mit dem jeweiligen Kapitel überein. Ich würde trotzdem beide Folien öffnen. Bei zwei gleich lautenden Titeln allein sehe ich nicht, ob die Zuordnung passt.“

**Offene Frage.** Wie leicht fällt die Kontrolle, wenn in den Notizen nur Zahlen stehen?

**Empfehlung.** Im nächsten Nutzertest die Ortsnamen aus den Notizen entfernen und beobachten, ob die Kapitelzugehörigkeit in der Vorschau für die Kontrolle ausreicht.

## M3 · Eine Gliederung ohne Internet gestalten

**Aufgabe für die Lehrkraft.** Orbit ist geladen, das WLAN fällt aus. Erstelle aus einer Gliederung eine gestaltete Vorschau. Schließe sie, blende die Begrüßung aus und finde den Einstieg erneut.

1. Welchen Befehl würden Sie als Erstes wählen und was erwarten Sie davon?
2. Wie unterscheiden sich die beiden Wege, eine Gliederung zu verwenden?
3. Wo würden Sie den Befehl beim zweiten Versuch suchen?

**Prüfbefund.** Der [Chromium-Test zum Einstieg](../../../tests/browser/ai_entry.py) prüfte die deutsche Ansicht mit 320 und die englische mit 1280 Pixeln Breite. Nach dem Laden funktionierten Vorschau und Rückkehr per Tastatur ohne Netz. Der direkte Einstieg über „Datei“ und der separate Weg für eine einfache Gliederung waren erreichbar.

**Simulierte Antwort.** „Mit einem fertigen Text würde ich zuerst ‚Gliederung einfügen‘ wählen. Erst beim zweiten Versuch würde ich ‚Offline gestalten‘ ausprobieren. Unter ‚Datei‘ würde ich den Weg wiederfinden, sobald die Begrüßung weg ist.“

**Offene Frage.** Verstehen Erstnutzer, dass sie auch bei aktiver Internetverbindung eine Gliederung lokal gestalten können?

**Empfehlung.** Zwei Aufgaben mit demselben Text stellen, einmal mit und einmal ohne Gestaltung. Die erste Auswahl und den Grund dafür erfragen, bevor die Wege erklärt werden.

## M5 · Hinweise vor der Freigabe

**Aufgabe für den Redakteur.** Prüfe einen Bericht mit zwei gleich betitelten Folien im Berliner Kapitel, einer weiteren gleich betitelten Folie im Hamburger Kapitel und einem langen Erklärungstext. Entscheide, was du für die Freigabe ändern würdest.

1. Welche Textstellen fallen Ihnen selbst auf?
2. Welche Hinweise würden Sie aufgreifen, welche stehen lassen und warum?
3. Wie beurteilen Sie den Bericht nach der Korrektur?

**Prüfbefund.** Die [Logiktests](../../../tests/js/ai_draft_checks.mjs) prüfen Schreibvarianten, Kapitelgrenzen und die Längenregeln. Erst über 70 Zeichen im Titel oder 300 Zeichen im Detailtext erscheint ein Längenhinweis. Im deutschen Browserlauf führte das Berliner Duplikat zu einem Hinweis. Nach der Korrektur verschwand er. Der gleichlautende Hamburger Titel blieb ohne Hinweis.

**Simulierte Antwort.** „Dem zweiten Berliner Fazit würde ich einen präziseren Titel geben. Einen langen Fachbegriff müsste ich eventuell behalten. Auch wenn keine Hinweise mehr erscheinen, würde ich die Zahlen vor der Freigabe selbst prüfen.“

**Offene Frage.** Könnten Nutzer eine leere Hinweisliste als Bestätigung der fachlichen Richtigkeit verstehen?

**Empfehlung.** Testpersonen anhand eines kurzen Textes mit einem sachlichen Fehler erklären lassen, welche Aspekte die lokale Prüfung abdeckt.

## M2 · Reihenfolge im Kapitel ändern

**Aufgabe für die Beraterin.** Ändere kurz vor einem Termin die Reihenfolge zweier Folien innerhalb eines Kapitels. Eine Folie hat ein Kundenfoto und eine persönliche Gesprächsnotiz. Übernimm den Entwurf und stelle anschließend den Ausgangszustand wieder her.

1. Welche Bedienmöglichkeit haben Sie gewählt und warum?
2. Wo würden Sie die verschobene Folie und ihre Inhalte jetzt erwarten?
3. Was würden Sie tun, wenn beide Folien denselben Text hätten?

**Prüfbefund.** Zehn JavaScript-Prüfungen und der [Browserlauf zur Reihenfolge](../../../tests/browser/ai_order.py) waren erfolgreich. In der deutschen Ansicht mit 375 Pixeln Breite wechselte der Tastaturfokus am Kapitelende zur möglichen Gegenrichtung. Foto und Notiz blieben beim Verschieben erhalten und waren nach Übernahme im gespeicherten Projekt enthalten. Rückgängig stellte das ursprüngliche Projekt wieder her.

**Simulierte Antwort.** „Mit ‚Folie nach unten‘ würde ich das Foto samt Notiz verschieben. Dass die Schaltfläche am Kapitelende gesperrt ist, wäre für mich nachvollziehbar. Bei identischen Texten würde ich die Fotos zur Kontrolle vergleichen.“

**Offene Frage.** Wie erkennen Nutzer, dass beim Tausch zweier völlig identischer Textblöcke im selben Kapitel die gewünschte neue Zuordnung aus dem eingefügten Text allein nicht hervorgeht?

**Empfehlung.** Zwei textgleiche Folien mit unterschiedlichen Fotos vorlegen und beobachten, ob die Testpersonen die Verschiebeschaltflächen entdecken. Falls sie stattdessen den Text austauschen, an dieser Stelle auf die Schaltflächen hinweisen.

## M6 · Vom Hinweis zur Korrektur

**Aufgabe für den Redakteur.** Korrigiere einen versehentlich wiederholten Folientitel allein mit der Tastatur. Prüfe danach, ob die Sprechernotiz zu dieser Folie noch stimmt.

1. Welche Stelle erwarten Sie nach dem Öffnen des Hinweises?
2. Woran merken Sie, dass Sie jetzt den gewünschten Text ändern können?
3. Was würden Sie nach der Eingabe kontrollieren, bevor Sie weiterarbeiten?

**Prüfbefund.** Beim [Offline-Test des Entwurfs](../../../tests/browser/ai_studio.py) mit deutscher Oberfläche auf 375 und englischer auf 1366 Pixeln markierte die Eingabetaste am Hinweis den wiederholten Titel in der Gliederung. Die Vorschau wechselte zur zugehörigen Folie. Nach dem Überschreiben verschwand der Hinweis, und die Notiz war auch nach dem Wechsel auf eine andere Folie und zurück erhalten.

**Simulierte Antwort.** „Ich würde am markierten Titel sofort weiterschreiben. Danach würde ich die Vorschau ansehen. Auf dem kleinen Bildschirm wäre mir wichtig, auch ohne Scrollen zu erkennen, ob ich gerade die erste oder die zweite Fundstelle bearbeite.“

**Offene Frage.** Bleiben Markierung und Folienposition mit eingeblendeter Bildschirmtastatur gleichzeitig erkennbar?

**Empfehlung.** Die Korrektur auf einem echten Telefon mit geöffneter Tastatur wiederholen und prüfen, was beim Sprung zum Titel sichtbar bleibt.

## M4 · Modell und Kosten vor einer Anfrage prüfen

**Aufgabe für die IT-Verantwortliche.** Stelle fest, welches Textmodell für einen Entwurf vorgesehen ist und welche Kosten entstehen könnten. Prüfe, wie du das Modell wechseln oder Text manuell eingeben kannst. Sende keine Anfrage.

1. Welche Informationen finden Sie sofort und wonach mussten Sie suchen?
2. Wie würden Sie vor dem Absenden Modellwahl und Kosten einschätzen?
3. Was würden Sie einem Teammitglied ohne Zugangsschlüssel empfehlen?

**Prüfbefund.** Laut Teamprüfung ließ sich die kompakte Textmodellansicht per Tastatur öffnen. Modell-ID und Suche waren darin erreichbar, Kosteninformationen und Schlüsselzugang blieben sichtbar. Die Tests für Anbieter, Verlauf, Cloud-Editor, Gliederung und Einstieg bestanden mit simuliertem Anbieterwechsel und manueller Eingabe. Echte Gebühren wurden dabei nicht geprüft.

**Simulierte Antwort.** „Die kurze Modellanzeige reicht mir für den ersten Überblick. Vor einer Anfrage würde ich die genaue Modell-ID nachlesen. Für eine verbindliche Kostenschätzung würde ich die angezeigten Grenzen und den aktuellen Anbietertarif getrennt prüfen.“

**Offene Frage.** Können Nutzer zwischen einer Ausgabengrenze für die Verbindung und dem Preis einer einzelnen Anfrage unterscheiden?

**Empfehlung.** Die Kosteninformation vor einer simulierten Anfrage in eigenen Worten erklären lassen und nachfragen, welche Angaben für eine Preisberechnung fehlen.

## M7 · Redezeit planen

**Aufgabe für die Beraterin.** Plane für eine Kundenvorstellung fünf Minuten ein. Ergänze ausführliche Notizen auf einer Folie. Der Termin wird auf drei Minuten verkürzt. Entscheide, wie du den Vortrag anpasst.

1. Welche Änderungen erwarten Sie an der Zeitanzeige, wenn Sie die Notizen ergänzen?
2. Wie würden Sie die angezeigte Zeitreserve oder Überschreitung für Ihre Vorbereitung nutzen?
3. Was könnte die tatsächliche Dauer für diesen Termin verändern?

**Prüfbefund.** Die Schätzung rechnet mit 120 Wörtern pro Minute und mindestens fünf Sekunden pro Folie. Vorhandene Sprechernotizen bilden die Grundlage, sonst zählen Titel, Detailtext und Stichpunkte. JavaScript-Tests und der [zweisprachige Offline-Browserlauf](../../../tests/browser/ai_studio.py) deckten passende, überschrittene, ungültige und noch freie Budgets sowie Änderungen der Notizen ab. Eine reale Vortragsdauer wurde nicht gemessen.

**Simulierte Antwort.** „Bei drei Minuten würde ich die ausführlichste Erklärung kürzen. Einige Notizen sind nur Erinnerungen an mich. Für Rückfragen und die Vorführung müsste ich zusätzlich Zeit einplanen, selbst wenn die Anzeige noch Spielraum lässt.“

**Offene Frage.** Verstehen Vortragende, welche Textquelle die Schätzung bei einer kurzen persönlichen Notiz auf einer textreichen Folie verwendet?

**Empfehlung.** Zwei Fassungen derselben Folie mit und ohne kurze Notiz vergleichen lassen. Vor dem Umschalten die erwartete Dauer erfragen und danach die Abweichung zur eigenen Probe besprechen.

## M8 · Die Gliederung weitergeben

**Aufgabe für die Beraterin.** Eine Kollegin soll die Reihenfolge und den Wortlaut eines Entwurfs prüfen. Ändere einen Titel mit Umlaut und Emoji. Bereite die Übergabe ohne persönliche Sprechernotizen vor und prüfe die Datei vor dem Versand.

1. Welches Format würden Sie für diese Aufgabe wählen und weshalb?
2. Welche Inhalte erwarten Sie in der Datei und wie kontrollieren Sie das?
3. Was bräuchte die Kollegin zusätzlich, wenn sie ein Bild austauschen und das Layout bearbeiten sollte?

**Prüfbefund.** Im [Browserlauf auf Deutsch und Englisch](../../../tests/browser/ai_studio.py) ließ sich die aktuelle Gliederung per Tastatur herunterladen. Der UTF-8-Text stimmte einschließlich Emoji genau mit der bearbeiteten Gliederung überein. Separate Sprechernotizen, Bilder und Zugangsdaten waren nicht Teil des Textexports.

**Simulierte Antwort.** „Für die Textkorrektur reicht mir die Gliederung. Ich würde sie noch einmal öffnen und nach internen Bemerkungen im eigentlichen Folientext suchen. Für Änderungen an den Bildern würde ich eine bearbeitbare Projektkopie vorab auf private Inhalte prüfen.“

**Offene Frage.** Ist verständlich, dass vertrauliche Angaben, die direkt in der Gliederung stehen, wörtlich mitgegeben werden?

**Empfehlung.** Zwei fiktive interne Vermerke verwenden, einen im Folientext und einen im Notizfeld. Vor dem Download erfragen, welcher Vermerk in der Textdatei stehen wird, und die Erwartung mit der Datei vergleichen.

## M9 · Eine neue Version für das Team beurteilen

**Aufgabe für die IT-Verantwortliche.** Prüfe, welche Nachweise du vor der Freigabe einer neuen Orbit-Version für dein Team vorlegen kannst. Entscheide, welche Prüfungen in deiner eigenen Umgebung noch ausstehen.

1. Welche Ergebnisse würden Sie für Ihre Freigabeentscheidung heranziehen?
2. Wie würden Sie die Funktion auf einem Gerät mit eingeschränktem Internetzugang überprüfen?
3. Welche Aussage über die Verbindung zum tatsächlich eingesetzten KI-Anbieter ist anhand dieser Ergebnisse möglich?

**Prüfbefund.** Das Team hat die Prüfungen aus dem [Workflow](../../../.github/workflows/studio.yml) lokal ausgeführt. 362 JavaScript- und 41 Python-Tests bestanden. Die [Browsersuite](../../../tests/browser/studio_suite.py) prüfte sechs Chromium-Szenarien auf einer frisch gebauten statischen Website und wiederholte den Studio-Ablauf mit einer isolierten HTML-Datei über HTTP. Die Anbieter waren simuliert. Ein Lauf auf GitHub stand noch aus.

**Simulierte Antwort.** „Für eine interne Erprobung kann ich die lokalen Ergebnisse verwenden. Vor einem breiten Einsatz möchte ich die Version auf einem verwalteten Gerät testen. Für den gewählten Cloud-Anbieter brauche ich einen eigenen Verbindungsnachweis.“

**Offene Frage.** Können Verantwortliche erkennen, welche Ergebnisse sich auf den lokalen Rechner, den automatisierten GitHub-Lauf und die Zielgeräte beziehen?

**Empfehlung.** Beim ersten GitHub-Lauf die geprüfte Version, die Browserumgebung und den Ausführungsort mit den lokalen Ergebnissen vergleichen. Freigabeverantwortliche anschließend die verbleibenden Prüflücken benennen lassen.

## M10 · Vom ersten Entwurf zur bearbeitbaren Präsentation

**Aufgabe für die Lehrkraft.** Bereite für einen kurzen Unterrichtsblock eine Präsentation vor. Verwende nach dem Laden von Orbit keine Internetverbindung. Korrigiere einen Titel, prüfe die verfügbare Zeit, sichere die Gliederung und übernimm den Entwurf. Stelle anschließend die vorherige Fassung wieder her.

1. An welchem Punkt waren die Folien für Sie bereit zur Übernahme?
2. Welche Änderungen erwarten Sie nach „Rückgängig“ im Projekt und bei den heruntergeladenen Dateien?
3. Wo hätten Sie während der Aufgabe Unterstützung gebraucht? Wie würden Sie vor der nächsten Unterrichtsstunde die Verfügbarkeit auf dem Schulgerät prüfen?

**Prüfbefund.** Der [vollständige Studio-Ablauf](../../../tests/browser/ai_studio.py) gelang nach dem Laden offline in deutscher Ansicht mit 375 und englischer mit 1366 Pixeln Breite. Nach Korrektur, Zeitplanung und Textdownload wurden bearbeitbare Rahmen mit ihren Notizen übernommen. Rückgängig stellte das ursprüngliche Projekt exakt wieder her. Getestet wurden die Website und die über HTTP geladene Einzeldatei. Das Team baute Version `0.41.0-alpha.2` und prüfte außerdem die deutsche und englische Hilfe der Einzeldatei.

**Simulierte Antwort.** „Ich würde den Entwurf übernehmen, sobald Reihenfolge und Zeit passen. Beim Rückgängigmachen erwarte ich, dass die zuvor gesicherte Gliederung im Downloadordner bleibt. Vor dem Unterricht würde ich prüfen, ob ich Orbit auf dem Schulgerät auch nach einem Neustart öffnen kann.“

**Offene Frage.** Wie unterscheiden Lehrkräfte den getesteten Betrieb nach dem Laden vom erstmaligen Öffnen einer lokalen HTML-Datei auf einem verwalteten Gerät?

**Empfehlung.** Auf dem vorgesehenen Schulgerät einen vollständigen Neustart ohne Netz durchführen und die geplante Startmethode prüfen. Die Hilfe zur Vorbereitung anschließend mit dem tatsächlichen Ablauf vergleichen.
