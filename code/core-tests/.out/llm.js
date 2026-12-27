"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MODEL = void 0;
exports.askLlm = askLlm;
exports.MODEL = 'openai/gpt-oss-20b';
async function askLlm(http, key, system, turns, json = false) {
    const j = await http.json('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', retries: 0, timeoutMs: 60000,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
            model: exports.MODEL, max_completion_tokens: 2000, reasoning_effort: 'low',
            messages: [{ role: 'system', content: system }, ...turns.map(({ role, content }) => ({ role, content }))],
            ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
    });
    return String(j.choices?.[0]?.message?.content || '').trim();
}
