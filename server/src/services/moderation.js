import { callAI } from './ai.js';

const BLOCKED_WORDS = [
  'abuse',
  'idiot',
  'stupid',
  'hate',
  'kill',
  'scam',
  'spam',
  'cheater',
  'fixers',
  'trash',
];

export function wordListModerate(text) {
  const lower = String(text).toLowerCase();
  for (const word of BLOCKED_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(lower)) {
      return { allowed: false, reason: 'Inappropriate language detected' };
    }
  }
  return { allowed: true };
}

export async function moderateMessage(text) {
  const prompt = `Is this cricket fan chat message abusive, hateful, or spam? Reply ONLY "ALLOW" or "BLOCK". Message: "${text}"`;
  const aiResp = await callAI(prompt, { maxTokens: 10, timeoutMs: 2500 });
  if (aiResp) {
    const upper = aiResp.toUpperCase();
    if (upper.includes('BLOCK')) {
      return { allowed: false, reason: 'Message blocked by AI moderation' };
    }
    if (upper.includes('ALLOW')) {
      return { allowed: true };
    }
  }
  return wordListModerate(text);
}
