const test = require('node:test'), assert = require('node:assert');
const { askAssistant } = require('./.out/assistant');
test('assistant sends Groq format and reads the reply', async () => {
  let sent;
  const http = { json: async (u, o) => { sent = JSON.parse(o.body); return { choices: [{ message: { content: 'Hi' } }] }; } };
  const r = await askAssistant([{ role: 'user', content: 'q' }, { role: 'assistant', content: 'a' }], null, 'k', http);
  assert.deepStrictEqual([r.content, sent.messages[2].role], ['Hi', 'assistant']);
});
