import { errorResponse, isObject, json, methodNotAllowed, readJson } from '../_utils.js';

export async function onRequestPost({ request, env, data }) {
  const body = await readJson(request);
  if (!isObject(body) || !Array.isArray(body.words)) {
    return json({ error: '請提供 words 陣列與 deck。', code: 'INVALID_BODY' }, 400);
  }

  const deck = typeof body.deck === 'string' && body.deck.trim() ? body.deck.trim().slice(0, 100) : 'default';
  const words = [...new Set(body.words
    .filter((word) => typeof word === 'string')
    .map((word) => word.trim().replace(/\s+/g, ' '))
    .filter(Boolean))];

  if (words.length > 500) return json({ error: '單次最多匯入 500 個單字。', code: 'TOO_MANY_WORDS' }, 400);
  if (!words.length) return json({ addedCount: 0, skippedCount: 0 });

  try {
    const statements = words.map((word) => env.DB.prepare(
      'INSERT OR IGNORE INTO vocab (user_id, word, stage, random_key, deck) VALUES (?, ?, 0, ?, ?)'
    ).bind(data.userId, word, Math.random(), deck));
    const results = await env.DB.batch(statements);
    const addedCount = results.reduce((sum, result) => sum + (result.meta?.changes || 0), 0);
    return json({ addedCount, skippedCount: words.length - addedCount });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return methodNotAllowed('POST');
}
