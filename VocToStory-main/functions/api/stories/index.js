import { errorResponse, isObject, json, methodNotAllowed, readJson } from '../_utils.js';

export async function onRequestGet({ env, data }) {
  try {
    const result = await env.DB.prepare(
      'SELECT id, study_set_json AS studySetJson, created_at AS createdAt FROM stories WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
    ).bind(data.userId).all();
    const stories = (result.results || []).map((row) => {
      let studySet = null;
      try { studySet = JSON.parse(row.studySetJson); } catch { studySet = null; }
      return { id: row.id, studySet, createdAt: row.createdAt };
    }).filter((row) => row.studySet);
    return json({ stories });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function onRequestPost({ request, env, data }) {
  const body = await readJson(request);
  if (!isObject(body) || !isObject(body.studySet)) {
    return json({ error: '請提供 studySet 物件。', code: 'INVALID_BODY' }, 400);
  }
  const serialized = JSON.stringify(body.studySet);
  if (serialized.length > 1_000_000) return json({ error: '故事紀錄超過 1 MB，無法儲存。', code: 'STORY_TOO_LARGE' }, 413);

  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      'INSERT INTO stories (id, user_id, study_set_json) VALUES (?, ?, ?)'
    ).bind(id, data.userId, serialized).run();
    return json({ id, createdAt: new Date().toISOString() }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  if (context.request.method === 'POST') return onRequestPost(context);
  return methodNotAllowed('GET, POST');
}
