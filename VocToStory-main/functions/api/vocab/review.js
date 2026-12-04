import { errorResponse, isObject, json, methodNotAllowed, readJson } from '../_utils.js';

export async function onRequestPost({ request, env, data }) {
  const body = await readJson(request);
  if (!isObject(body) || !Array.isArray(body.reviews)) {
    return json({ error: '請提供 reviews 陣列。', code: 'INVALID_BODY' }, 400);
  }
  if (body.reviews.length > 500) return json({ error: '單次最多更新 500 筆複習紀錄。', code: 'TOO_MANY_REVIEWS' }, 400);

  const statements = [];
  for (const item of body.reviews) {
    if (!isObject(item) || typeof item.word !== 'string' || !item.word.trim()
      || !Number.isInteger(item.stage) || item.stage < 0 || item.stage > 5) {
      return json({ error: '每筆複習資料都需包含 word 與 0–5 的整數 stage。', code: 'INVALID_REVIEW' }, 400);
    }
    const lastReviewed = item.lastReviewed === undefined ? null : item.lastReviewed;
    const nextReviewDate = item.nextReviewDate === undefined ? null : item.nextReviewDate;
    const validDate = (value) => value === null || (
      typeof value === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(value)
      && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
      && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
    );
    if ((lastReviewed !== null && (typeof lastReviewed !== 'string' || Number.isNaN(Date.parse(lastReviewed))))
      || !validDate(nextReviewDate)
      || (item.stage === 5 && nextReviewDate !== null)) {
      return json({ error: '複習日期須有效；stage 5 的 nextReviewDate 必須為 null。', code: 'INVALID_REVIEW_DATE' }, 400);
    }
    statements.push(env.DB.prepare(
      'UPDATE vocab SET stage = ?, last_reviewed = ?, next_review_date = ? WHERE user_id = ? AND word = ?'
    ).bind(stage, lastReviewed, nextReviewDate, data.userId, item.word.trim()));
  }

  if (!statements.length) return json({ updatedCount: 0 });
  try {
    const results = await env.DB.batch(statements);
    const updatedCount = results.reduce((sum, result) => sum + (result.meta?.changes || 0), 0);
    return json({ updatedCount });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return methodNotAllowed('POST');
}
