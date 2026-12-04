import { errorResponse, isObject, json, methodNotAllowed, readJson } from '../_utils.js';

export async function onRequestPost({ request, env, data }) {
  const body = await readJson(request);
  if (!isObject(body) || typeof body.prompt !== 'string' || !body.prompt.trim() || !isObject(body.responseSchema)) {
    return json({ error: '請提供 prompt 與 responseSchema。', code: 'INVALID_BODY' }, 400);
  }
  const model = typeof body.model === 'string' && /^[a-zA-Z0-9._-]{1,100}$/.test(body.model)
    ? body.model
    : 'gemini-2.5-flash';

  try {
    const settings = await env.DB.prepare(
      'SELECT gemini_api_key FROM user_settings WHERE user_id = ?'
    ).bind(data.userId).first();
    if (!settings?.gemini_api_key) {
      return json({ error: '尚未設定雲端 Gemini API Key，請先儲存 API Key。', code: 'MISSING_API_KEY' }, 400);
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': settings.gemini_api_key,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: body.prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: body.responseSchema,
        },
      }),
    });
    const result = await upstream.json().catch(() => ({}));
    return json(result, upstream.status);
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return methodNotAllowed('POST');
}
