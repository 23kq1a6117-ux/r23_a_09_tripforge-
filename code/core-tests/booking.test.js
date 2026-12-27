const test = require('node:test'), assert = require('node:assert');
const { parseSimple, parseWithLlm, bookingLink } = require('./.out/booking');
test('simple parser reads bus request', () => {
  const q = parseSimple('bus from Guntur to Hyderabad tomorrow', '2026-12-24');
  assert.deepStrictEqual([q.mode, q.from, q.to, q.date], ['bus', 'Guntur', 'Hyderabad', '2026-12-25']);
  assert.match(bookingLink(q).url, /guntur-to-hyderabad/);
});
test('AI reply is parsed', async () => {
  const http = { json: async () => ({ choices: [{ message: { content: '```json\n{"mode":"train","from":"Guntur","to":"Chennai","date":"2026-12-30"}\n```' } }] }) };
  assert.strictEqual((await parseWithLlm('x', 'k', http)).mode, 'train');
});
