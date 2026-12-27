import { readRevision } from './ai-revision-plan.js';

// Qwen 0.5B can split one sentence over several keys in a structured
// response. Give it one field at a time and keep all IDs in the editor.
export function localRevision({fields}, {action, target, text = ''}) {
  if (fields.length !== 1) throw Error('The local model revises one field at a time.');
  const field = fields[0];
  const tasks = {
    translate: 'Translate the following text into ' + target + '. Keep all facts and numbers.',
    improve: 'Polish this text. Keep all facts. Keep the same length.',
    shorten: 'Shorten the following text. Keep all facts and numbers.',
    custom: 'Revise the following text as requested. Keep all facts.'
  };
  return {
    prompt: [tasks[action], text.trim(), 'Return only the revised text.'].filter(Boolean).join(' ') + '\n' + field.text,
    decode(raw) {
      if (typeof raw !== 'string' || raw.length > 24000 || /^(\s*\x60\x60\x60|\s*<think>)/i.test(raw))
        throw Error('The local model did not return plain text. Try another model.');
      return readRevision(JSON.stringify([[field.id,raw.trim()]]),fields);
    }
  };
}
