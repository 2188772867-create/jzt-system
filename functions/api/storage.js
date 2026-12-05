function json(o, status) {
  return new Response(JSON.stringify(o), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

function authed(request, env) {
  const want = String((env && env.JZT_TOKEN) || '');
  const got = String(request.headers.get('x-jzt-key') || '');
  if (!want) return false;
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  const host = new URL(request.url).host;
  let oh = '';
  try { oh = new URL(origin).host; } catch (e) { return false; }
  return oh === host;
}

export async function onRequestGet({ request, env }) {
  if (!env || !env.JZT_TOKEN) return json({ ok: false, error: 'not configured' }, 503);
  if (!authed(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  const files = [];
  let total = 0;

  if (env.PROOFS) {
    let cursor = undefined;
    let guard = 0;
    do {
      const r = await env.PROOFS.list({ prefix: 'proofs/', cursor, limit: 1000 });
      (r.objects || []).forEach(function (o) {
        const cm = o.customMetadata || {};
        let name = cm.name || '';
        try { name = decodeURIComponent(name); } catch (e) {}
        files.push({ key: o.key, size: o.size || 0, name: name, at: (o.uploaded || '').slice(0, 10) });
        total += o.size || 0;
      });
      cursor = r.truncated ? r.cursor : undefined;
      guard++;
    } while (cursor && guard < 20);
  } else if (env.PROOFS_KV) {
    let cursor = undefined;
    let guard = 0;
    do {
      const r = await env.PROOFS_KV.list({ prefix: 'proofs/', cursor, limit: 1000 });
      (r.keys || []).forEach(function (k) {
        const m = k.metadata || {};
        const size = typeof m.size === 'number' ? m.size : 0;
        files.push({ key: k.name, size: size, name: m.name || '', at: m.at || '', ct: m.ct || '' });
        total += size;
      });
      cursor = r.list_complete ? undefined : r.cursor;
      guard++;
    } while (cursor && guard < 20);
  } else {
    return json({ ok: false, error: 'no storage bound' }, 500);
  }

  files.sort(function (a, b) { return String(b.key).localeCompare(String(a.key)); });
  return json({
    ok: true,
    storage: env.PROOFS ? 'r2' : 'kv',
    count: files.length,
    total: total,
    files: files
  }, 200);
}

export async function onRequestPost({ request, env }) {
  if (!env || !env.JZT_TOKEN) return json({ ok: false, error: 'not configured' }, 503);
  if (!authed(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!sameOrigin(request)) return json({ ok: false, error: 'cross-origin delete not allowed' }, 403);
  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  const keys = Array.isArray(body && body.keys) ? body.keys.filter(function (k) { return typeof k === 'string' && k.indexOf('proofs/') === 0; }) : [];
  if (!keys.length) return json({ ok: false, error: 'no keys' }, 400);
  if (keys.length > 500) return json({ ok: false, error: 'too many keys (max 500 per call)' }, 400);

  let done = 0;
  if (env.PROOFS) {
    for (const k of keys) { await env.PROOFS.delete(k); done++; }
  } else if (env.PROOFS_KV) {
    for (const k of keys) { await env.PROOFS_KV.delete(k); done++; }
  } else {
    return json({ ok: false, error: 'no storage bound' }, 500);
  }
  return json({ ok: true, deleted: done }, 200);
}