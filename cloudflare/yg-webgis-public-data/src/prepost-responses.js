const tokenUrl = 'https://oauth2.googleapis.com/token';
const scope = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const encodeJson = value => encode(new TextEncoder().encode(JSON.stringify(value)));
const text = value => String(value ?? '').trim();
let cachedToken;

async function accessToken(env) {
  const account = JSON.parse(env.PREPOST_SHEETS_SERVICE_ACCOUNT);
  if (cachedToken?.email === account.client_email && cachedToken.expiresAt > Date.now()) return cachedToken.value;
  const now = Math.floor(Date.now() / 1000);
  const body = encodeJson({ alg: 'RS256', typ: 'JWT' }) + '.' + encodeJson({
    iss: account.client_email, scope, aud: tokenUrl, iat: now, exp: now + 3600
  });
  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), char => char.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body));
  const response = await fetch(tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: body + '.' + encode(new Uint8Array(signature)) }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('token_unavailable');
  const token = await response.json();
  if (!token.access_token) throw new Error('token_unavailable');
  cachedToken = { email: account.client_email, value: token.access_token, expiresAt: Date.now() + (Number(token.expires_in) - 60) * 1000 };
  return token.access_token;
}

export function buildResponseList(sessionRows, questionRows, responseRows, sessionId, phase) {
  const session = sessionRows.find(row => text(row[0]) === sessionId);
  if (!session) return null;
  const questions = questionRows.filter(row => text(row[0]) && text(row[1]) === sessionId &&
    text(row[2]).toLowerCase() === phase && text(row[8]).toLowerCase() !== 'false');
  const responses = responseRows.filter(row => text(row[0]) && text(row[1]) === sessionId && text(row[2]).toLowerCase() === phase).map(row => {
    const legacy = text(row[12]) === '' && /^[\[{]/.test(text(row[6])) && text(row[9]) !== '';
    const totalScore = Number(row[legacy ? 7 : 10]) || 0;
    return {
      responseId: text(row[0]), participantCode: text(row[3]), participantName: text(row[4]), participantEmail: text(row[5]),
      participantGender: legacy ? '' : text(row[6]), participantAgeCategory: legacy ? '' : text(row[7]),
      participantDelegate: legacy ? '' : text(row[8]), totalScore,
      scorePercent: questions.length ? Number((100 * totalScore / questions.length).toFixed(2)) : 0,
      submittedAt: text(row[legacy ? 9 : 12])
    };
  });
  responses.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return { ok: true, authorized: true, session: { sessionId, title: text(session[1]) }, phase, responses };
}

export async function prepostResponses(request, env, validateStaff, readSnapshot) {
  const headers = {
    'access-control-max-age': '600', 'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': 'authorization', 'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff', vary: 'Origin'
  };
  const origin = request.headers.get('origin');
  if (['https://webgisyg.id', 'https://lanskap.yayasangambut.org'].includes(origin)) {
    headers['access-control-allow-origin'] = origin;
  }
  const reply = (value, status = 200) => Response.json(value, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'GET') return reply({ ok: false }, 405);
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return reply({ ok: false, error: 'login_required' }, 401);
  const params = new URL(request.url).searchParams;
  const sessionId = params.get('sessionId') || '';
  const phase = params.get('phase') || '';
  if (!/^SESS-[\w-]{1,90}$/.test(sessionId) || !['pre', 'post'].includes(phase)) return reply({ ok: false }, 400);
  if (!await validateStaff(token, env)) return reply({ ok: false, error: 'login_required' }, 401);
  try {
    const snapshot = await readSnapshot?.(sessionId, phase, env);
    if (snapshot) return reply(snapshot);
  } catch {}
  if (!env.PREPOST_SHEETS_SERVICE_ACCOUNT || !env.PREPOST_SHEETS_ID) return reply({ ok: false, error: 'snapshot_unavailable' }, 503);
  try {
    const sheets = new URL('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(env.PREPOST_SHEETS_ID) + '/values:batchGet');
    for (const range of ['TEST_SESSIONS!A2:B', 'TEST_QUESTIONS!A2:I', 'TEST_RESPONSES!A2:M']) sheets.searchParams.append('ranges', range);
    const response = await fetch(sheets, { headers: { Authorization: 'Bearer ' + await accessToken(env) }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return reply({ ok: false, error: 'sheets_unavailable' }, 502);
    const { valueRanges } = await response.json();
    const [sessions, questions, responses] = valueRanges.map(range => range.values || []);
    const data = buildResponseList(sessions, questions, responses, sessionId, phase);
    return data ? reply(data) : reply({ ok: false, error: 'session_not_found' }, 404);
  } catch {
    return reply({ ok: false, error: 'sheets_unavailable' }, 502);
  }
}
