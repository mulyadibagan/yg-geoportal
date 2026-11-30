import { buildResponseList } from './prepost-responses.js';

const path = '/api/prepost/sync';
const audience = 'https://webgis-api.yayasangambut.org' + path;
const producer = '108624874077429007722';
const email = 'webgis-prepost-reader@yg-staff-dashboard.iam.gserviceaccount.com';
const maxAge = 10 * 60 * 1000;
const keyFor = id => 'private/prepost-sessions/' + id + '.json';
const validId = value => typeof value === 'string' && /^SESS-[\w-]{1,90}$/.test(value);
const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let jwks;

async function verifyProducer(jwt) {
  const parts = jwt.split('.');
  if (parts.length !== 3) return false;
  const [header, claims] = parts.slice(0, 2).map(part => JSON.parse(new TextDecoder().decode(decode(part))));
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== 'RS256' || !header.kid || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
      claims.aud !== audience || claims.sub !== producer || claims.email !== email || claims.email_verified !== true ||
      !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.iat) || claims.iat > now + 60) return false;
  if (!jwks || jwks.expires < now || !jwks.keys.some(key => key.kid === header.kid)) {
    const result = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(5000) });
    if (!result.ok) return false;
    jwks = { keys: (await result.json()).keys, expires: now + 300 };
  }
  const publicKey = jwks.keys.find(key => key.kid === header.kid);
  if (!publicKey) return false;
  const key = await crypto.subtle.importKey('jwk', publicKey, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(parts[2]), new TextEncoder().encode(parts.slice(0, 2).join('.')));
}

export async function uploadPrepostSnapshot(request, env) {
  const headers = { 'cache-control': 'no-store' };
  const reply = (status, value) => Response.json(value, { status, headers });
  if (request.method !== 'POST') return reply(405, { ok: false });
  const token = /^Bearer ([\w.-]+)$/.exec(request.headers.get('authorization') || '')?.[1];
  if (!token || !await verifyProducer(token).catch(() => false)) return reply(401, { ok: false });
  let payload;
  try { payload = await request.json(); } catch { return reply(400, { ok: false }); }
  const { sessionId, sessions, questions, responses } = payload || {};
  if (!validId(sessionId) || ![sessions, questions, responses].every(rows => Array.isArray(rows) && rows.every(Array.isArray))) {
    return reply(400, { ok: false });
  }
  const data = Object.fromEntries(['pre', 'post'].map(phase => [phase, buildResponseList(sessions, questions, responses, sessionId, phase)]));
  if (!data.pre || !data.post) return reply(404, { ok: false });
  await env.PUBLIC_SNAPSHOTS.put(keyFor(sessionId), JSON.stringify({
    generatedAt: new Date().toISOString(), ...data
  }));
  return reply(200, { ok: true, pre: data.pre.responses.length, post: data.post.responses.length });
}

export async function readPrepostSnapshot(sessionId, phase, env) {
  if (!validId(sessionId)) return null;
  const object = await env.PUBLIC_SNAPSHOTS.get(keyFor(sessionId));
  if (!object) return null;
  const stored = await object.json();
  const date = Date.parse(stored.generatedAt);
  if (!Number.isFinite(date) || Date.now() - date > maxAge || !stored[phase]) return null;
  return { ...stored[phase], generatedAt: stored.generatedAt, source: 'cloudflare-private-snapshot' };
}
