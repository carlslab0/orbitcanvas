// English and German copy for both the editor and the illustrated overview.
// Button IDs only open existing tools. Selecting a topic never edits the deck.
export const topics = [
  {
    id: 'start', title: ['Get started', 'Einstieg'],
    tools: [
      {
        label: ['Templates', 'Vorlagen'], button: 'templates',
        tip: ['Open Templates → Originals and preview a story with the arrows. Choose Use this template to edit your own copy.',
          'Öffne Vorlagen → Originale und erkunde eine Geschichte mit den Pfeiltasten. Mit „Vorlage verwenden“ erhältst du eine eigene Kopie.'],
      },
      {
        label: ['Paste outline', 'Gliederung einfügen'], button: 'paste-outline',
        tip: ['In File → Paste outline, put each slide title on a new line. Indent details and start chapter headings with #.',
          'Wähle Datei → Gliederung einfügen. Schreibe jeden Folientitel in eine eigene Zeile, rücke Details ein und beginne Kapitel mit #.'],
      },
      {
        label: ['Import PowerPoint', 'PowerPoint einfügen'], button: 'import-pptx',
        tip: ['Choose File → Insert PowerPoint slides. Open a .pptx file, select slides and check the preview before inserting them.',
          'Wähle Datei → PowerPoint-Folien einfügen. Öffne eine .pptx-Datei, wähle die Folien aus und prüfe die Vorschau.'],
      },
      {
        label: ['Open an .orbit file', '.orbit importieren'], button: 'import-deck',
        tip: ['Choose File → Import .orbit to open an editable backup with its routes, media and notes.',
          'Öffne über Datei → .orbit importieren eine bearbeitbare Kopie mit allen Routen, Medien und Notizen.'],
      },
      {
        label: ['Find tools and text', 'Werkzeuge und Text'], button: 'find-tools',
        tip: ['Press / outside a text field to find a tool. Choose This deck to locate a frame, stop or object by name.',
          'Drücke / außerhalb eines Textfelds, um ein Werkzeug zu finden. Unter „Diese Präsentation“ suchst du Rahmen, Stationen und Objekte.'],
      },
    ],
  },
  {
    id: 'canvas', title: ['Canvas', 'Leinwand'],
    tools: [
      {
        label: ['Map and slides', 'Karte und Folien'], button: 'view-map',
        tip: ['Use Map to arrange frames and connections. Switch to Slides to edit one frame at a time.',
          'Ordne in der Karte Rahmen und Verbindungen an. Wechsle zu „Folien“, um einen einzelnen Rahmen zu bearbeiten.'],
      },
      {
        label: ['Free canvas', 'Freie Leinwand'], button: 'free-canvas',
        tip: ['In Map, choose Free canvas. Double-click empty space to write, or click once and pick a shape or image.',
          'Wähle in der Karte „Freie Leinwand“. Schreibe mit einem Doppelklick ins Leere oder klicke einmal und wähle eine Form oder ein Bild.'],
      },
      {
        label: ['Frame layouts', 'Rahmenlayouts'], button: 'layout-gallery',
        tip: ['Open the arrow next to Frame. Preview a comparison, a process or a chart before adding a new frame.',
          'Öffne den Pfeil neben „Rahmen“. Sieh dir einen Vergleich, einen Ablauf oder ein Diagramm an, bevor du den Rahmen einfügst.'],
      },
      {
        label: ['Topic maps', 'Themenkarten'], button: 'topics-tool',
        tip: ['Choose Topic, enter a central idea and add up to six subtopics. Choose whether to zoom out between them.',
          'Wähle „Thema“, gib die zentrale Idee ein und ergänze bis zu sechs Unterthemen. Lege fest, ob die Kamera dazwischen herauszoomt.'],
      },
      {
        label: ['Layers', 'Ebenen'], button: 'open-layers',
        tip: ['Press L to find a covered object. Drag its row to reorder it or use the padlock to keep it in place.',
          'Drücke L, um ein verdecktes Objekt zu finden. Ziehe seine Zeile an eine andere Stelle oder sperre es über das Schloss.'],
      },
    ],
  },
  {
    id: 'visuals', title: ['Visuals', 'Grafiken'],
    tools: [
      {
        label: ['Illustration library', 'Motivbibliothek'], button: 'illustrations',
        tip: ['Search 179 items under Illustrations. Insert a vector motif and choose Edit illustration to recolor or move individual parts.',
          'Unter „Motive“ findest du 179 Einträge. Füge ein Vektormotiv ein und verschiebe oder färbe einzelne Teile über „Illustration bearbeiten“.'],
      },
      {
        label: ['Editable diagrams', 'Schaubilder'], button: 'illustrations',
        tip: ['Pick one of 16 diagrams in Illustrations → Diagrams. Select the group and choose Edit diagram to change labels and colors.',
          'Wähle unter Motive → Schaubilder eines von 16 Schaubildern. Markiere die Gruppe und ändere Texte und Farben über „Schaubild bearbeiten“.'],
      },
      {
        label: ['Drawing', 'Zeichnen'], button: 'draw-tool',
        tip: ['Press D and choose a pen or highlighter. Draw on the canvas, then use the lasso to select strokes.',
          'Drücke D und wähle einen Stift oder Textmarker. Zeichne auf der Leinwand und wähle Striche mit dem Lasso aus.'],
      },
      {
        label: ['Charts and tables', 'Diagramme und Tabellen'], button: 'chart-tool',
        tip: ['Open Chart and paste rows from a spreadsheet. Try a bar chart, a line chart or a table with the same data.',
          'Öffne „Diagramm“ und füge Zeilen aus einer Tabelle ein. Probiere mit denselben Daten Balken, Linien oder eine Tabelle aus.'],
      },
      {
        label: ['Video, audio and PDF', 'Video, Audio und PDF'], button: 'media-tool',
        tip: ['Choose Media to add a video or audio clip, or select pages from a PDF to place in your presentation.',
          'Füge über „Medien“ einen Video- oder Audioclip ein oder wähle Seiten aus einer PDF-Datei für deine Präsentation aus.'],
      },
    ],
  },
  {
    id: 'ai', title: ['Orbit AI', 'Orbit KI'],
    tools: [
      {
        label: ['Local models', 'Lokale Modelle'], button: 'menu-ai',
        tip: ['Under AI → Change provider, choose On this device. Download a local model to process prompts in your browser.',
          'Wähle unter KI → Anbieter wechseln „Auf diesem Gerät“. Lade ein lokales Modell, um deine Eingaben im Browser zu verarbeiten.'],
      },
      {
        label: ['Design offline', 'Offline gestalten'], button: 'menu-design',
        tip: ['Choose File → Design offline. Paste up to 12 slide titles and preview the layout without an account or a model download.',
          'Wähle Datei → Offline gestalten. Füge bis zu zwölf Folientitel ein und prüfe das Layout ohne Konto oder Modelldownload.'],
      },
      {
        label: ['Draft slides', 'Folien entwerfen'], button: 'menu-ai',
        tip: ['In AI → Create slides, describe your audience and main point. Choose a style and review the draft before creating slides.',
          'Beschreibe unter KI → Folien erstellen dein Publikum und deine Kernaussage. Wähle einen Stil und prüfe den Entwurf.'],
      },
      {
        label: ['Revise or translate', 'Texte überarbeiten'], button: 'menu-ai',
        tip: ['Choose AI → Revise deck to shorten or translate selected frames. Compare the suggested wording with the original.',
          'Kürze oder übersetze Texte ausgewählter Rahmen unter KI → Überarbeiten. Vergleiche die Vorschläge mit dem Original.'],
      },
      {
        label: ['Shorter talk', 'Vortrag kürzen'], button: 'menu-ai',
        tip: ['In AI → Shorter talk, choose a time limit and audience. Review the suggested stops before saving a separate route.',
          'Wähle unter KI → Vortrag kürzen die Dauer und das Publikum. Prüfe die vorgeschlagenen Stationen und speichere eine eigene Route.'],
      },
    ],
  },
  {
    id: 'zoom', title: ['Infinite Zoom', 'Infinite Zoom'],
    tools: [
      {
        label: ['Nine zoom stories', 'Neun Zoomreisen'], button: 'infinite-zoom',
        tip: ['Open Infinite Zoom and pick one of nine German stories. Follow the arrows through eight stops from a detail to the bigger picture.',
          'Wähle unter Infinite Zoom eine der neun Geschichten. Folge den Pfeilen durch acht Stationen vom Detail bis zum Gesamtbild.'],
      },
      {
        label: ['Zoom builder', 'Eigene Zoomreise'], button: 'infinite-zoom',
        tip: ['In Infinite Zoom → Create a zoom story, start with a close-up. Add another illustration to reveal more at each stop.',
          'Starte unter Infinite Zoom → Eigene Zoomreise mit einem Detail. Ergänze für jede weitere Station ein Motiv und zeige mehr vom Ganzen.'],
      },
      {
        label: ['Camera stops', 'Kamerastopps'], button: 'add-stop',
        tip: ['In Map, choose Add stop and target a frame, an object or the whole canvas. Revisit an earlier detail by adding another stop.',
          'Wähle in der Karte „Station“ und dann einen Rahmen, ein Objekt oder die gesamte Leinwand. Zeige ein Detail über eine weitere Station erneut.'],
      },
      {
        label: ['Frame a detail', 'Ausschnitt wählen'], button: 'draw-view',
        tip: ['Choose Draw view in Map. Drag a box around a detail and choose Save region. The view stays fixed even if the objects move.',
          'Wähle „Ansicht“ in der Karte. Ziehe einen Rahmen um ein Detail und wähle „Bereich speichern“. Der Ausschnitt bleibt beim Verschieben fest.'],
      },
      {
        label: ['Edit zoom scenes', 'Zoomszenen bearbeiten'], button: 'story-scenes',
        tip: ['In a zoom story, choose Edit zoom scenes. Select a picture and adjust Only at this stop to move it for one visit.',
          'Öffne „Zoomszenen bearbeiten“ in einer Zoomreise. Wähle ein Motiv und verschiebe es unter „Nur an diesem Stopp“ für diese Station.'],
      },
    ],
  },
  {
    id: 'story', title: ['Story', 'Ablauf'],
    tools: [
      {
        label: ['Camera path', 'Kamerapfad'], button: 'view-storyboard',
        tip: ['Press B to reorder stops in the storyboard. In Map, choose Path and drag the diamond to bend a camera move.',
          'Drücke B, um Stationen im Storyboard zu ordnen. Wähle in der Karte „Pfad“ und ziehe die Raute, um die Kamerafahrt zu krümmen.'],
      },
      {
        label: ['Sections', 'Abschnitte'], button: 'manage-sections',
        tip: ['Create a section with Add stop → Section. Open Sections, pick the stops to group and move them into that section.',
          'Lege über Station → Abschnitt ein Kapitel an. Wähle unter „Abschnitte“ die passenden Stationen und verschiebe sie in das Kapitel.'],
      },
      {
        label: ['Alternate routes', 'Weitere Routen'], button: 'manage-routes',
        tip: ['Open Routes above the story path. Copy a route for a shorter version with its own order, timing and notes.',
          'Öffne „Routen“ über dem Ablauf. Kopiere eine Route für eine Kurzfassung mit eigener Reihenfolge, Dauer und eigenen Notizen.'],
      },
      {
        label: ['Animation', 'Animation'],
        tip: ['Select a stop and open Animate. Pick an object, choose an effect and click Add effect. Use Timing to coordinate several reveals.',
          'Wähle eine Station und öffne „Animation“. Wähle ein Objekt und einen Effekt, klicke auf „Effekt hinzufügen“ und stimme Einblendungen ab.'],
      },
      {
        label: ['Links and jumps', 'Links und Sprünge'],
        tip: ['Select an object. Under On click in the inspector, choose a stop for an internal jump or enter a website address.',
          'Markiere ein Objekt. Wähle unter „Beim Klicken“ eine Station für einen internen Sprung oder gib eine Internetadresse ein.'],
      },
    ],
  },
  {
    id: 'present', title: ['Present', 'Vorführen'],
    tools: [
      {
        label: ['Audience preview', 'Publikumsvorschau'], button: 'open-checks',
        tip: ['Run Check to find broken links and skipped stops. Step through Audience preview to see each reveal in 16∶9.',
          'Suche mit „Prüfen“ nach defekten Sprüngen und fehlenden Stationen. Gehe in der Publikumsvorschau alle Einblendungen im Format 16∶9 durch.'],
      },
      {
        label: ['Live navigation', 'Live navigieren'], button: 'present',
        tip: ['Press P to present. Navigate with the arrows, press G to find a stop or O to show the overview. Esc returns from the overview.',
          'Starte mit P. Blättere mit den Pfeiltasten, suche mit G nach einer Station oder zeige mit O die Übersicht. Esc führt zurück.'],
      },
      {
        label: ['Speaker notes', 'Vortragsnotizen'],
        tip: ['Select a visit and add notes under Stop. During playback, open Presenter to see your notes and the next cue.',
          'Wähle eine Station und schreibe dort deine Vortragsnotizen. Unter Vorführen → Moderation siehst du die Notizen und die nächste Station.'],
      },
      {
        label: ['Rehearsal timer', 'Vortrag proben'], button: 'present',
        tip: ['Open Present → Presenter and set a time limit. Check Timing by stop to see which parts of your talk take the longest.',
          'Öffne Vorführen → Moderation und lege eine Zeit fest. Unter „Dauer je Station“ siehst du, welche Teile am längsten dauern.'],
      },
      {
        label: ['Audience window', 'Publikumsfenster'], button: 'present',
        tip: ['In Present → Presenter, choose Open audience window. Move it to the second screen and share only that window.',
          'Wähle unter Vorführen → Moderation „Publikumsfenster öffnen“. Verschiebe es auf den zweiten Bildschirm und teile nur dieses Fenster.'],
      },
    ],
  },
  {
    id: 'files', title: ['Files', 'Dateien'],
    tools: [
      {
        label: ['Save a copy', 'Kopie speichern'], button: 'open-export',
        tip: ['Choose Export → Orbit project to back up your editable .orbit file. It includes all routes, original media and private notes.',
          'Sichere über Export → Orbit-Projekt eine bearbeitbare .orbit-Datei. Sie enthält alle Routen, Originalmedien und privaten Notizen.'],
      },
      {
        label: ['Version history', 'Versionsverlauf'], button: 'history-open',
        tip: ['In the browser library, choose File → Version history. Select an earlier version and choose Open as copy to compare drafts.',
          'Bei Projekten in der Browserbibliothek findest du unter Datei → Versionsverlauf ältere Stände. Wähle „Als Kopie öffnen“ zum Vergleichen.'],
      },
      {
        label: ['PDF and PowerPoint', 'PDF und PowerPoint'], button: 'open-export',
        tip: ['Under Export, choose PDF document for a handout or Editable PowerPoint to keep supported text and shapes editable.',
          'Wähle im Export „PDF-Dokument“ als Handzettel oder „Bearbeitbare PowerPoint“, um unterstützte Texte und Formen weiterzubearbeiten.'],
      },
      {
        label: ['Offline HTML', 'Offline-HTML'], button: 'open-export',
        tip: ['Choose Export → Offline presentation for interactive playback in a browser. The HTML includes the entire canvas and original media.',
          'Wähle Export → Offline-Präsentation zur interaktiven Wiedergabe im Browser. Die HTML-Datei enthält die ganze Leinwand und Originalmedien.'],
      },
      {
        label: ['Video export', 'Videoexport'], button: 'open-export',
        tip: ['Choose Export → Video, set hold times and add an optional soundtrack. Download the result as a WebM file.',
          'Wähle Export → Video, lege die Standzeiten fest und füge bei Bedarf eine Tonspur hinzu. Lade das Ergebnis als WebM-Datei herunter.'],
      },
    ],
  },
];
