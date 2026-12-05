function authed(request, env) {
  const want = String((env && env.JZT_TOKEN) || '');
  const got = String(request.headers.get('x-jzt-key') || '');
  if (!want) return false;
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

function keyOf(params) {
  const p = params.path;
  return Array.isArray(p) ? p.join('/') : (p || '');
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  const host = new URL(request.url).host;
  let oh = '';
  try { oh = new URL(origin).host; } catch (e) { return false; }
  return oh === host;
}

export async function onRequestGet({ request, params, env }) {
  const key = keyOf(params);
  if (!key) return new Response('not found', { status: 404 });

  let body = null;
  let ct = 'application/octet-stream';
  let etag = '';

  if (env.PROOFS) {
    const obj = await env.PROOFS.get(key);
    if (obj) {
      const h = new Headers();
      obj.writeHttpMetadata(h);
      ct = h.get('content-type') || ct;
      etag = obj.httpEtag || '';
      body = obj.body;
    }
  } else if (env.PROOFS_KV) {
    const r = await env.PROOFS_KV.getWithMetadata(key, { type: 'arrayBuffer' });
    if (r && r.value) {
      body = r.value;
      if (r.metadata && r.metadata.ct) ct = r.metadata.ct;
    }
  } else {
    return new Response('no storage bound', { status: 500 });
  }

  if (!body) return new Response('not found', { status: 404 });
  const h = new Headers();
  h.set('content-type', ct);
  h.set('cache-control', 'public, max-age=31536000, immutable');
  if (etag) h.set('etag', etag);
  const dl = new URL(request.url).searchParams.get('dl');
  if (dl) h.set('content-disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(dl));
  return new Response(body, { headers: h });
}

export async function onRequestDelete({ request, params, env }) {
  if (!env || !env.JZT_TOKEN) return json({ ok: false, error: 'not configured' }, 503);
  if (!authed(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!sameOrigin(request)) return json({ ok: false, error: 'cross-origin delete not allowed' }, 403);
  const key = keyOf(params);
  if (!key) return json({ ok: false, error: 'no key' }, 400);

  if (env.PROOFS) {
    await env.PROOFS.delete(key);
  } else if (env.PROOFS_KV) {
    await env.PROOFS_KV.delete(key);
  } else {
    return json({ ok: false, error: 'no storage bound' }, 500);
  }
  return json({ ok: true, key }, 200);
}

function json(o, status) {
  return new Response(JSON.stringify(o), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}