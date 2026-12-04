import { errorResponse, isObject, json, methodNotAllowed, readJson } from './_utils.js';

export async function onRequestPut({ request, env, data }) {
  try {
    const body = await readJson(request);
    if (!isObject(body)) return json({ error: '請提供有效的 JSON 設定。', code: 'INVALID_BODY' }, 400);

    const current = await env.DB.prepare(
      'SELECT gemini_api_key, draw_mode, selected_tags, style_prompt FROM user_settings WHERE user_id = ?'
    ).bind(data.userId).first();

    const apiKey = typeof body.geminiApiKey === 'string'
      ? (body.geminiApiKey.trim() || null)
      : (current?.gemini_api_key || null);
    const drawMode = body.drawMode === undefined ? (current?.draw_mode || 'random') : body.drawMode;
    if (!['random', 'alphabetical'].includes(drawMode)) {
      return json({ error: 'drawMode 僅接受 random 或 alphabetical。', code: 'INVALID_DRAW_MODE' }, 400);
    }

    let tags;
    if (body.selectedTags === undefined) {
      try { tags = JSON.parse(current?.selected_tags || '[]'); } catch { tags = []; }
    } else {
      tags = body.selectedTags;
    }
    if (!Array.isArray(tags) || tags.length > 3 || tags.some((tag) => typeof tag !== 'string' || !tag.trim())) {
      return json({ error: 'selectedTags 必須是最多 3 個非空字串的陣列。', code: 'INVALID_SELECTED_TAGS' }, 400);
    }
    const selectedTags = JSON.stringify([...new Set(tags.map((tag) => tag.trim()))]);
    const stylePrompt = typeof body.stylePrompt === 'string'
      ? body.stylePrompt.trim().slice(0, 5000) || null
      : (current?.style_prompt || null);

    await env.DB.prepare(`
      INSERT INTO user_settings (user_id, gemini_api_key, draw_mode, selected_tags, style_prompt, updated_at)
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        gemini_api_key = excluded.gemini_api_key,
        draw_mode = excluded.draw_mode,
        selected_tags = excluded.selected_tags,
        style_prompt = excluded.style_prompt,
        updated_at = CURRENT_TIMESTAMP
    `).bind(data.userId, apiKey, drawMode, selectedTags, stylePrompt).run();

    return json({ saved: true, hasApiKey: Boolean(apiKey) });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'PUT') return onRequestPut(context);
  return methodNotAllowed('PUT');
}
