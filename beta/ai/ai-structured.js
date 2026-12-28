import { directedTone, languageInstruction } from './ai-drafts.js';
import { visuals, localContext } from './ai-storyboard.js';
import { helpTopics } from './ai-features.js';
import { stylePrompt } from './ai-presentation-style.js';

// Fixed slots keep even small local models within the selected slide count.
// For a short talk, take one stop from each consecutive group of frames.
// Number ranges never overlap, so the model cannot pick the same frame twice.
const record = properties => ({type:'object', properties, required:Object.keys(properties), additionalProperties:false});
const string = {type:'string', minLength:1};
const bad = 'The local draft was incomplete. Try a shorter brief.';
export function localPlan(request, prompt) {
  const { task, language, text, count, frames, minutes, style } = request;
  // The excerpt prompt accepts fewer slides. Fixed slots would force filler.
  if (task === 'rewrite' || (task === 'draft' && request.sourceOnly)) return {prompt, decode:reply => reply};
  if (task === 'ask') {
    const topics = helpTopics(text);
    const titles = topics.map(t => t.title);
    return {
      prompt: 'Pick the most relevant Orbit Help topic for this question. Return the exact topic title in JSON.\n' +
        JSON.stringify(text) + '\nTopics: ' + JSON.stringify(titles),
      schema:record({topic:{type:'string',enum:titles}}),
      decode(reply) {
        let title;
        try { title = JSON.parse(reply)?.topic; } catch { throw Error(bad); }
        const selected = topics.find(row => row.title === title);
        if (!selected) throw Error(bad);
        const matches = topics.length <= 8 && selected !== topics[0] ? [topics[0],selected] : [selected];
        return matches.map(row => row.title + '\n' + row.detail).join('\n\n');
      }
    };
  }
  const talk = task === 'route';
  const n = talk ? Math.min(minutes, frames.length) : count;
  const slots = Array.from({length:n}, (_,i) => (talk ? 'stop' : 'slide') + (i + 1));
  const fields = {};
  slots.forEach((key,i) => {
    if (talk) {
      const first = Math.floor(i * frames.length / n);
      const last = Math.floor((i + 1) * frames.length / n);
      const refs = Array.from({length:last - first}, (_,j) => String(first + j + 1));
      fields[key] = record({frame:{type:'string', enum:refs}, cue:string});
    } else {
      fields[key] = record({title:{...string,maxLength:120}, detail:{...string,maxLength:360},
        visual:{type:'string',enum:visuals}});
    }
  });
  const tone = !talk && directedTone(request);
  const fieldsGuide = request.density === 'minimal' ? 'Give each a title and one specific sentence as its detail.'
    : 'Give each a title under 7 words and one specific, useful sentence under 20 words as its detail.';
  const instruction = talk ? [
    'Write a ' + minutes + '-minute speech in JSON with ' + n + ' stops. For each frame, write a speaker cue with a concrete next step in one sentence under 15 words.',
    'Audience and objective: ' + JSON.stringify(text),
    ...frames.map((frame,i) => 'Frame ' + (i+1) + ': ' + JSON.stringify(frame.title))
  ] : [
    (tone ? 'Topic: ' : 'Create a ' + style.toLowerCase() + ' presentation on this topic: ') + JSON.stringify(text),
    'Write ' + n + ' distinct slides in JSON. ' + fieldsGuide + ' Stay within the supplied facts. ' + (tone || 'End with a takeaway.'),
    localContext(request),
    stylePrompt(request.presentationStyle),
    'Pick a relevant visual for each slide from ' + visuals.join(', ') + '.'
  ];
  return {
    prompt: [...instruction, 'Use only plain text in each field. Never invent statistics or quotes.',languageInstruction(language)].join('\n'),
    schema: record(fields),
    decode(reply) {
      let result;
      try { result = JSON.parse(reply); } catch { throw Error(bad); }
      const rows = slots.map(key => result?.[key]);
      if (rows.some(row => !row || typeof row !== 'object')) throw Error(bad);
      if (!talk) return JSON.stringify({slides:rows.map(({title,detail,visual}) => {
        if (typeof title !== 'string' || typeof detail !== 'string') throw Error(bad);
        return {title:title.replace(/\s+/gu, ' '), detail:detail.replace(/\s+/gu, ' '), visual};
      })});
      return rows.map(({frame,cue},i) => {
        if (!fields[slots[i]].properties.frame.enum.includes(frame) || typeof cue !== 'string' || /[\r\n|]/.test(cue)) throw Error(bad);
        return frame + ' | ' + cue;
      }).join('\n');
    }
  };
}
