import { config } from '../config.js';

const providerCooldownUntil = {
  groq: 0,
  gemini: 0,
};

const COOLDOWN_MS = 60_000;

async function callGroq(prompt, maxTokens, signal) {
  if (!config.groqApiKey || Date.now() < providerCooldownUntil.groq) return null;

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.groqApiKey}`,
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: maxTokens,
      temperature: 0.2,
    }),
    signal,
  });

  if (res.ok) {
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim() || null;
    if (text) console.log('[AI] Answered by groq (openai/gpt-oss-20b)');
    return text;
  }

  const errText = await res.text().catch(() => '');
  console.error(`Groq API error (${res.status}):`, errText.slice(0, 200));
  if (res.status === 429 || res.status === 503) {
    providerCooldownUntil.groq = Date.now() + COOLDOWN_MS;
  }
  return null;
}

async function callGemini(prompt, maxTokens, signal) {
  if (!config.geminiApiKey || Date.now() < providerCooldownUntil.gemini) return null;

  const model = 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.geminiApiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: maxTokens, temperature: 0.2 },
    }),
    signal,
  });

  if (res.ok) {
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    if (text) console.log(`[AI] Answered by gemini (${model})`);
    return text;
  }

  const errText = await res.text().catch(() => '');
  console.error(`Gemini API error (${model}, ${res.status}):`, errText.slice(0, 200));
  if (res.status === 429 || res.status === 503) {
    providerCooldownUntil.gemini = Date.now() + COOLDOWN_MS;
  }
  return null;
}

export async function callAI(prompt, { maxTokens = 120, timeoutMs = 5000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Main provider: Groq, Backup: Gemini (gemini-3.5-flash-lite)
    const groqResult = await callGroq(prompt, maxTokens, controller.signal);
    if (groqResult) return groqResult;

    const geminiResult = await callGemini(prompt, maxTokens, controller.signal);
    if (geminiResult) return geminiResult;

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
