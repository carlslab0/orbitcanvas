// Optional live test. One short synthetic request, only when this specific
// test variable was supplied. No OAuth, real deck data, persistence or retries.
import { readFile } from 'node:fs/promises';
import { readDraft } from '../../web/ai/ai-drafts.js';

const key = process.argv[2] === '--live' && process.env.OPENROUTER_API_KEY_ORBITTESTING;
if (!key) {
  console.log('SKIP live model test. Requires --live and an Orbit testing credential.');
} else {
  // Export only inside this process. The source URL contains no credential.
  const source = await readFile(new URL('../../web/ai/ai-cloud.js', import.meta.url), 'utf8');
  const code = Buffer.from(source + '\nexport { chat };').toString('base64');
  const { chat, CLOUD_MODEL_ID } = await import('data:text/javascript;base64,' + code);
  const model = process.argv[3] || CLOUD_MODEL_ID;
  const prompt = 'Write two brief slides about growing mint. Reply only with JSON {"slides":[{"title":"...","detail":"..."},{"title":"...","detail":"..."}]}. Each detail should be a sentence under ten words.';
  try {
    const reply = await chat(prompt, model, key, AbortSignal.timeout(60000), 512);
    const outline = readDraft(reply, { task:'draft', text:'Growing mint' });
    if (outline.split('\n').filter(line => /^  \S/.test(line)).length !== 2) throw Error();
    console.log('PASS One OpenRouter generation produced two accepted slide details.');
  } catch {
    // Omit raw API errors, server replies and stack traces.
    console.error('FAIL The live request did not return two usable slides. Check the model, key, credits and privacy settings.');
    process.exitCode = 1;
  }
}
