import test from 'node:test';
import assert from 'node:assert/strict';
import { creativeDirection } from '../../web/ai/ai-direction.js';

test('English and German story requests keep their intent across rerolls', () => {
  for (const [narrative, text] of [
    ['workshop', 'Zeige Schritt für Schritt, wie man Diagramme erstellt.'],
    ['workshop', 'Explain how to build a launch plan.'],
    ['debate', 'Vor- und Nachteile von Hausaufgaben für Grundschulkinder'],
    ['pitch', 'Überzeuge den Vorstand, in erneuerbare Energien zu investieren.'],
    ['pitch', 'Bitte überzeuge das Team von der Idee.'],
    ['investigate', 'Quartalsbericht zu Umsatz und Gewinn'],
    ['investigate', 'Was sagen Studien über die Wirkung von Schlaf auf das Gedächtnis?'],
    ['journey', 'Ein Zeitstrahl mit den Meilensteinen unserer Firmengründung'],
    ['journey', 'Wie hat sich die Malerei von der Renaissance bis heute verändert?'],
    ['journey', 'Tell the story of a drop of water from cloud to ocean.'],
    ['explain', 'Explain how rocket launches work for middle schoolers.'],
    ['explain', 'Erkläre die Evolution der Pflanzen.']
  ]) {
    for (const variation of [0, 1]) {
      assert.equal(creativeDirection({text, variation}).narrative, narrative, text);
    }
  }
});

test('ambiguous words retain the visual family of the subject', () => {
  for (const [text, direction, theme] of [
    ['Pitch our seed funding round to healthcare investors.', 'editorial', 'Studio'],
    ['How seedlings grow from seeds', 'gallery', 'Botanical'],
    ['How radioactivity is measured in a laboratory', 'blueprint', 'Studio'],
    ['A radio concert', 'kinetic', 'Midnight'],
    ['Design a slide deck about building a data pipeline.', 'blueprint', 'Midnight'],
    ['Public buildings in London', 'blueprint', 'Editorial'],
    ['Bauhaus und seine Architektur', 'blueprint', 'Editorial'],
    ['Malerei und Fotografie im Impressionismus', 'editorial', 'Editorial']
  ]) {
    const plan = creativeDirection({text});
    assert.deepEqual([plan.direction, plan.theme], [direction, theme], text);
  }
});
