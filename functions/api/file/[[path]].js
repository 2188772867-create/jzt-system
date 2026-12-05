export async function onRequestGet({ request, params, env }) {
  const p = params.path;
  const key = Array.isArray(p) ? p.join('/') : (p || '');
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
