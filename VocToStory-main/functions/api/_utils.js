export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function methodNotAllowed(allowed) {
  return json({ error: `Method not allowed. Use ${allowed}.`, code: 'METHOD_NOT_ALLOWED' }, 405);
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function errorResponse(error) {
  return json({ error: error?.message || '伺服器發生錯誤。', code: 'INTERNAL_ERROR' }, 500);
}
