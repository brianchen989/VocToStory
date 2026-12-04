import { errorResponse, json, methodNotAllowed } from './_utils.js';

export async function onRequestGet({ env, data }) {
  try {
    const settings = await env.DB.prepare(
      'SELECT gemini_api_key, draw_mode, selected_tags, style_prompt FROM user_settings WHERE user_id = ?'
    ).bind(data.userId).first();

    let selectedTags = [];
    try {
      selectedTags = JSON.parse(settings?.selected_tags || '[]');
      if (!Array.isArray(selectedTags)) selectedTags = [];
    } catch {
      selectedTags = [];
    }

    return json({
      user: { id: data.userId, email: data.userId },
      settings: {
        hasApiKey: Boolean(settings?.gemini_api_key),
        drawMode: settings?.draw_mode || 'random',
        selectedTags,
        stylePrompt: settings?.style_prompt || '',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return methodNotAllowed('GET');
}
