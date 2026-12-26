import { languageInstruction } from './ai-drafts.js';

// Fixed slots keep even small local models within the selected slide count.
// For a short talk, take one stop from each consecutive group of frames.
// Number ranges never overlap, so the model cannot pick the same frame twice.
const record = properties => ({type:'object', properties, required:Object.keys(properties), additionalProperties:false});
const string = {type:'string', minLength:1};
const bad = 'The local draft was incomplete. Try a shorter brief.';
export function localPlan(request, prompt) {
  const { task, language, text, count, frames, minutes, style } = request;
  if (task === 'rewrite') return {prompt, decode:reply => reply};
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
      fields[key] = record({title:{...string,maxLength:120}, detail:{...string,maxLength:360}});
    }
  });
  const instruction = talk ? [
    'Write a ' + minutes + '-minute speech in JSON with ' + n + ' stops. For each frame, write a speaker cue with a concrete next step in one sentence under 15 words.',
    'Audience and objective: ' + JSON.stringify(text),
    ...frames.map((frame,i) => 'Frame ' + (i+1) + ': ' + JSON.stringify(frame.title))
  ] : [
    'Create a ' + style.toLowerCase() + ' presentation on this topic: ' + JSON.stringify(text),
    'Write ' + n + ' distinct slides in JSON. Give each a title under 7 words and one specific, useful sentence under 20 words as its detail. End with a takeaway.'
  ];
  return {
    prompt: [...instruction, 'Use only plain text in each field. Never invent statistics or quotes.',languageInstruction(language)].join('\n'),
    schema: record(fields),
    decode(reply) {
      let result;
      try { result = JSON.parse(reply); } catch { throw Error(bad); }
      const rows = slots.map(key => result?.[key]);
      if (rows.some(row => !row || typeof row !== 'object')) throw Error(bad);
      if (!talk) return JSON.stringify({slides:rows.map(({title,detail}) => {
        if (typeof title !== 'string' || typeof detail !== 'string') throw Error(bad);
        return {title:title.replace(/\s+/gu, ' '), detail:detail.replace(/\s+/gu, ' ')};
      })});
      return rows.map(({frame,cue},i) => {
        if (!fields[slots[i]].properties.frame.enum.includes(frame) || typeof cue !== 'string' || /[\r\n|]/.test(cue)) throw Error(bad);
        return frame + ' | ' + cue;
      }).join('\n');
    }
  };
}
