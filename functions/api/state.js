// 数据同步网关：对外只暴露本域名的 /api/state，后端地址与口令都不出现在页面源码里。
// 需要在 Pages 项目里配置环境变量 JZT_TOKEN（Secret）。前端首次使用时输入同一个口令。

const UPSTREAM = 'https://lcn9fwxqp36i.doubaoapps.com/app/app_17k6fg4xscc/api';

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

async function relay(r) {
  const body = await r.text();
  return new Response(body, {
    status: r.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}

export async function onRequestGet({ request, env }) {
  if (!env || !env.JZT_TOKEN) return json({ ok: false, error: 'not configured' }, 503);
  if (!authed(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  const u = new URL(request.url);
  const key = u.searchParams.get('key');
  const prefix = u.searchParams.get('prefix');
  const limit = u.searchParams.get('limit') || '2000';
  let target = '';
  if (key) target = UPSTREAM + '/state?key=' + encodeURIComponent(key);
  else if (prefix) target = UPSTREAM + '/states?prefix=' + encodeURIComponent(prefix) + '&limit=' + encodeURIComponent(limit);
  else return json({ ok: false, error: 'key or prefix required' }, 400);
  try {
    return await relay(await fetch(target, { headers: { accept: 'application/json' } }));
  } catch (e) {
    return json({ ok: false, error: 'upstream failed' }, 502);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env || !env.JZT_TOKEN) return json({ ok: false, error: 'not configured' }, 503);
  if (!authed(request, env)) return json({ ok: false, error: 'unauthorized' }, 401);
  const body = await request.text();
  let payload;
  try { payload = JSON.parse(body); } catch (e) { return json({ ok: false, error: 'bad json' }, 400); }
  if (!payload || !payload.key) return json({ ok: false, error: 'key required' }, 400);
  try {
    return await relay(await fetch(UPSTREAM + '/state', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: String(payload.key), data: payload.data === undefined ? null : payload.data })
    }));
  } catch (e) {
    return json({ ok: false, error: 'upstream failed' }, 502);
  }
}