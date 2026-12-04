/** API client for Pages Functions. This module intentionally has no DOM access. */

export class ApiError extends Error {
  constructor(message, status, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body, fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new ApiError('此環境不支援 fetch。', 0, 'FETCH_UNAVAILABLE');
  let response;
  try {
    response = await fetchImpl(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('無法連線至雲端 API，請確認網路或本機 Pages 開發伺服器。', 0, 'NETWORK_ERROR');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error || (response.status === 401 ? '登入狀態失效，請重新登入 Cloudflare Access。' : `API 請求失敗（HTTP ${response.status}）。`);
    throw new ApiError(message, response.status, data?.code || 'API_ERROR');
  }
  return data;
}

export const apiService = Object.freeze({
  getMe: () => request('/api/me'),
  saveSettings: (settings) => request('/api/settings', { method: 'PUT', body: settings }),
  getVocab: (due = false) => request(`/api/vocab${due ? '?due=true' : ''}`),
  importVocab: (words, deck) => request('/api/vocab/import', { method: 'POST', body: { words, deck } }),
  reviewVocab: (reviews) => request('/api/vocab/review', { method: 'POST', body: { reviews } }),
  getStories: () => request('/api/stories'),
  saveStory: (studySet) => request('/api/stories', { method: 'POST', body: { studySet } }),
  generateGemini: (payload, fetchImpl) => request('/api/stories/generate', { method: 'POST', body: payload, fetchImpl }),
});
