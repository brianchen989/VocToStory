export async function onRequest(context) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(context.request.method)) {
    const origin = context.request.headers.get('Origin');
    if (origin && origin !== new URL(context.request.url).origin) {
      return Response.json(
        { error: '不接受跨來源的資料修改請求。', code: 'INVALID_ORIGIN' },
        { status: 403 }
      );
    }
  }

  const accessEmail = context.request.headers.get('Cf-Access-Authenticated-User-Email');
  const userId = (accessEmail || context.env.DEV_USER_EMAIL || '').trim().toLowerCase();

  if (!userId) {
    return Response.json(
      { error: '未登入：請透過 Cloudflare Access 開啟此網站。', code: 'UNAUTHENTICATED' },
      { status: 401 }
    );
  }

  context.data.userId = userId;
  return context.next();
}
