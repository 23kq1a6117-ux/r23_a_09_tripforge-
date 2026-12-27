// One place for the AI provider: Groq (free plan, no card). Change MODEL here if Groq retires it.
import { Http } from './net';

export const MODEL = 'openai/gpt-oss-20b';

export async function askLlm(http: Http, key: string, system: string, turns: { role: string; content: string }[], json = false): Promise<string> {
  const j = await http.json('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', retries: 0, timeoutMs: 60000,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: MODEL, max_completion_tokens: 2000, reasoning_effort: 'low',
      messages: [{ role: 'system', content: system }, ...turns.map(({ role, content }) => ({ role, content }))],
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  return String(j.choices?.[0]?.message?.content || '').trim();
}
