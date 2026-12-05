function json(o, status) {
  return new Response(JSON.stringify(o), {
    status: status || 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

const MAX_BYTES = 10 * 1024 * 1024;
function authed(request, env) {
  const want = String((env && env.JZT_TOKEN) || '');
  const got = String(request.headers.get('x-jzt-key') || '');
  if (!want) return false;
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}


export async function onRequestPost({ request, env }) {
  if (!env || !env.JZT_TOKEN) return json({ ok: false, error: 'not configured' }, 503);
  if (!authed(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  const host = new URL(request.url).host;
  const origin = request.headers.get('Origin');
  if (origin) {
    let oh = '';
    try { oh = new URL(origin).host; } catch (e) { return json({ ok: false, error: 'bad origin' }, 403); }
    if (oh !== host) return json({ ok: false, error: 'cross-origin upload not allowed' }, 403);
  }

  const useR2 = !!env.PROOFS;
  const useKV = !!env.PROOFS_KV;
  if (!useR2 && !useKV) return json({ ok: false, error: 'no storage bound: bind R2 as PROOFS or KV as PROOFS_KV' }, 500);

  const ct = request.headers.get('content-type') || '';
  if (ct.indexOf('multipart/form-data') < 0) return json({ ok: false, error: 'multipart required' }, 400);
  let form;
  try { form = await request.formData(); } catch (e) { return json({ ok: false, error: 'bad form data' }, 400); }
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ ok: false, error: 'no file' }, 400);
  if (file.size > MAX_BYTES) return json({ ok: false, error: 'file too large (max 10MB)' }, 413);

  const id = crypto.randomUUID().replace(/-/g, '');
  const m = /\.([a-z0-9]{1,8})$/i.exec(file.name || '');
  const day = new Date().toISOString().slice(0, 10);
  const key = 'proofs/' + day + '/' + id + (m ? '.' + m[1].toLowerCase() : '');
  const buf = await file.arrayBuffer();
  const type = file.type || 'application/octet-stream';

  if (useR2) {
    await env.PROOFS.put(key, buf, {
      httpMetadata: { contentType: type },
      customMetadata: { name: encodeURIComponent(file.name || ''), size: String(file.size || 0), at: day }
    });
  } else {
    await env.PROOFS_KV.put(key, buf, {
      metadata: { ct: type, name: file.name || '', size: file.size || 0, at: day }
    });
  }
  return json({ ok: true, url: '/api/file/' + key, key: key, name: file.name, size: file.size, storage: useR2 ? 'r2' : 'kv' }, 200);
}