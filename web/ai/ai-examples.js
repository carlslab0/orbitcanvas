const briefs = {
  pitch: {
    en: 'Pitch a closing-time bread box for a bakery. Start with the loaves left on the shelf at dusk. Show how customers would reserve a box, then ask for a trial that tracks waste and full-price sales.',
    de: 'Schlag einer Bäckerei eine Feierabendbox vor. Beginne mit den Broten, die abends im Regal liegen. Zeig, wie man eine Box reserviert, und wirb für einen Test, der Reste und Verkäufe zum regulären Preis erfasst.',
  },
  explain: {
    en: 'Why does the Moon change shape? Use a lamp and a ball to explain what we see from Earth. Ask where to hold the ball to see a crescent, then show what changes during a lunar eclipse.',
    de: 'Warum ändert der Mond seine Form? Erkläre mit Lampe und Ball, was wir von der Erde aus sehen. Frag, wo man den Ball halten muss, um eine Sichel zu sehen. Zeig dann, was bei einer Mondfinsternis anders ist.',
  },
  journey: {
    en: 'Tell the story of a fictional jazz club through a handprinted concert poster. Follow it from the print shop to the club door. When the club closes, a drummer saves it. Years later, where does it turn up?',
    de: 'Erzähl die Geschichte eines erfundenen Jazzclubs anhand eines handgedruckten Konzertplakats. Folge ihm von der Druckerei bis zur Clubtür. Als der Club schließt, rettet es eine Schlagzeugerin. Wo taucht es Jahre später wieder auf?',
  },
  investigate: {
    en: 'Two pots of basil share a balcony. Why is only one wilting? Investigate sunlight, soil moisture and drainage. Show which clues would support each explanation and what to check before watering again.',
    de: 'Auf dem Balkon stehen zwei Töpfe Basilikum. Warum lässt nur eine Pflanze die Blätter hängen? Untersuche Licht, Bodenfeuchte und Wasserabfluss. Welche Hinweise sprechen für welche Ursache? Was sollte man vor dem nächsten Gießen prüfen?',
  },
  workshop: {
    en: 'Run a sketching workshop with paper and a pen. Draw the route from the train station to a café using landmarks. Swap maps with a partner, mark the first confusing turn and redraw it together.',
    de: 'Leite einen Zeichenworkshop mit Papier und Stift an. Skizziert den Weg vom Bahnhof zu einem Café mit markanten Orientierungspunkten. Tauscht zu zweit die Karten, markiert die erste unklare Abzweigung und zeichnet sie gemeinsam neu.',
  },
  debate: {
    en: 'A library can afford extra hours on weekday evenings or on Sundays. Compare the same staffing budget on two weekly calendars. Who could visit under each plan? Which local evidence would tip the decision?',
    de: 'Eine Bibliothek kann werktags abends länger oder sonntags zusätzlich öffnen. Vergleiche beide Wochenpläne bei gleichem Personalbudget. Wer hätte jeweils Zeit für einen Besuch? Welche Daten vor Ort könnten den Ausschlag geben?',
  },
};

export function exampleBrief(narrative, language) {
  const pair = Object.hasOwn(briefs, narrative) ? briefs[narrative] : briefs.explain;
  return language === 'de' ? pair.de : pair.en;
}

const outlines = {
  en: `# City lights
The last tram
  A fox slips in as the doors slide shut.
Window seat
  The skyline streaks by in ribbons of gold.
# The night shift
End of the line
  The driver hangs her cap beside the route map.
A perfect fit
  The fox tilts the cap over one eye.
All aboard!
  The tram bell rings. The badgers pile in.`,
  de: `# Stadtlichter
Die letzte Tram
  Ein Fuchs huscht hinein. Die Türen gehen zu.
Am Fenster
  Die Stadtlichter ziehen in goldenen Streifen vorbei.
# Die Nachtschicht
Endstation
  Die Fahrerin hängt ihre Mütze neben den Linienplan.
Passt genau
  Der Fuchs zieht die Mütze über ein Auge.
Einsteigen, bitte!
  Die Tram klingelt. Die Dachse drängeln sich rein.`,
};

export function sampleOutline(language) {
  return language === 'de' ? outlines.de : outlines.en;
}
