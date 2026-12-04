import { errorResponse, json, methodNotAllowed } from '../_utils.js';

export async function onRequestGet({ env, data, request }) {
  const url = new URL(request.url);
  const dueOnly = url.searchParams.get('due') === 'true';
  const today = new Date().toISOString().slice(0, 10);

  try {
    const settings = await env.DB.prepare(
      'SELECT draw_mode FROM user_settings WHERE user_id = ?'
    ).bind(data.userId).first();
    const sortOrder = settings?.draw_mode === 'alphabetical' ? 'word' : 'random_key';
    if (dueOnly) {
      const columns = 'word, stage, last_reviewed AS lastReviewed, next_review_date AS nextReviewDate, random_key AS randomKey, deck';
      const [newWords, reviewWords] = await Promise.all([
        env.DB.prepare(
          `SELECT ${columns} FROM vocab WHERE user_id = ? AND stage = 0 ORDER BY ${sortOrder} LIMIT 5`
        ).bind(data.userId).all(),
        env.DB.prepare(
          `SELECT ${columns} FROM vocab WHERE user_id = ? AND stage BETWEEN 1 AND 4 AND (next_review_date IS NULL OR next_review_date <= ?) ORDER BY ${sortOrder}`
        ).bind(data.userId, today).all(),
      ]);
      return json({ vocab: [...(newWords.results || []), ...(reviewWords.results || [])] });
    }

    const result = await env.DB.prepare(
      'SELECT word, stage, last_reviewed AS lastReviewed, next_review_date AS nextReviewDate, random_key AS randomKey, deck FROM vocab WHERE user_id = ? ORDER BY deck, word'
    ).bind(data.userId).all();
    return json({ vocab: result.results || [] });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return methodNotAllowed('GET');
}
