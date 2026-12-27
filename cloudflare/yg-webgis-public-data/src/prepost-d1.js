export async function readD1PrepostResponses(db, sessionId, phase) {
  if (!db) return null;
  const session = await db.prepare('SELECT id AS sessionId, title FROM prepost_sessions WHERE id = ?')
    .bind(sessionId).first();
  if (!session) return null;

  const result = await db.prepare(`
    SELECT id AS responseId, participant_code AS participantCode, participant_name AS participantName,
      participant_email AS participantEmail, participant_gender AS participantGender,
      participant_age_category AS participantAgeCategory, participant_delegate AS participantDelegate,
      total_score AS totalScore, score_percent AS scorePercent, submitted_at AS submittedAt
    FROM prepost_responses WHERE session_id = ? AND phase = ? ORDER BY submitted_at DESC, id
  `).bind(sessionId, phase).all();
  return { ok: true, authorized: true, session, phase, responses: result.results, source: 'cloudflare-d1' };
}

export async function handleD1Prepost(request, db, validateStaff, verifyResponseAdmin) {
  const origin = 'https://webgisyg.id';
  const headers = {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    vary: 'Origin'
  };
  const reply = (value, status = 200) => Response.json(value, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (!db) return reply({ ok: false, error: 'database_unavailable' }, 503);

  const route = new URL(request.url);
  const action = route.pathname.split('/').pop();
  const sessionId = route.searchParams.get('sessionId') || '';
  const phase = route.searchParams.get('phase');
  let input;
  if (request.method === 'POST') {
    try { input = await request.json(); } catch { return reply({ ok: false, error: 'invalid_json' }, 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return reply({ ok: false, error: 'invalid_json' }, 400);
  }

  if (action === 'remove-response') {
    if (request.method !== 'POST') return reply({ ok: false }, 405);
    const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') || '')?.[1];
    if (!token || !await verifyResponseAdmin(token)) return reply({ ok: false, error: 'forbidden' }, 403);
    const { responseId } = input;
    if (!/^(SESS|D1)-[\w-]{1,90}$/.test(sessionId) || !['pre', 'post'].includes(phase) ||
        typeof responseId !== 'string' || !/^[\w-]{1,100}$/.test(responseId)) {
      return reply({ ok: false, error: 'invalid_response' }, 400);
    }
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS prepost_archived_responses (
        id TEXT PRIMARY KEY, session_id TEXT NOT NULL, phase TEXT NOT NULL,
        response_json TEXT NOT NULL, archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `).run();
    const match = 'id = ? AND session_id = ? AND phase = ?';
    const args = [responseId, sessionId, phase];
    const [, removed, archived] = await db.batch([
      db.prepare(`
        INSERT INTO prepost_archived_responses (id, session_id, phase, response_json)
        SELECT id, session_id, phase, json_object(
          'participant_key', participant_key, 'participant_code', participant_code,
          'participant_name', participant_name, 'participant_email', participant_email,
          'participant_gender', participant_gender, 'participant_age_category', participant_age_category,
          'participant_delegate', participant_delegate, 'total_score', total_score,
          'score_percent', score_percent, 'submitted_at', submitted_at
        ) FROM prepost_responses WHERE ${match} ON CONFLICT(id) DO NOTHING
      `).bind(...args),
      db.prepare(`DELETE FROM prepost_responses WHERE ${match} AND EXISTS (
        SELECT 1 FROM prepost_archived_responses WHERE ${match}
      )`).bind(...args, ...args),
      db.prepare(`SELECT id FROM prepost_archived_responses WHERE ${match}`).bind(...args)
    ]);
    return removed.meta.changes || archived.results.length
      ? reply({ ok: true, responseId })
      : reply({ ok: false, error: 'response_not_found' }, 404);
  }

  if (action === 'create' && request.method === 'POST') {
    const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') || '')?.[1];
    if (!token || !await validateStaff(token)) return reply({ ok: false, error: 'login_required' }, 401);
    const title = String(input.title || '').trim();
    const target = Number(input.target || 0);
    const questions = input.questions;
    if (!title || title.length > 200 || !Number.isSafeInteger(target) || target < 0 ||
        !Array.isArray(questions) || !questions.length || questions.length > 100 || !questions.every(q =>
          q && ['pre', 'post'].includes(q.phase) && typeof q.prompt === 'string' && q.prompt.trim() && q.prompt.length <= 2000 &&
          Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.length <= 10 &&
          q.choices.every(c => typeof c === 'string' && c.trim() && c.length <= 500) &&
          Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex < q.choices.length)) {
      return reply({ ok: false, error: 'invalid_session' }, 400);
    }
    const id = 'D1-' + crypto.randomUUID();
    await db.batch([
      db.prepare("INSERT INTO prepost_sessions(id,title,activity_date,target,status) VALUES(?,?,?,?,'open')")
        .bind(id, title, String(input.activityDate || '').slice(0, 10), target),
      ...questions.map((q, i) => db.prepare('INSERT INTO prepost_questions VALUES(?,?,?,?,?,?,?)')
        .bind(crypto.randomUUID(), id, q.phase, i, q.prompt.trim(), JSON.stringify(q.choices), q.answerIndex))
    ]);
    return reply({ ok: true, sessionId: id }, 201);
  }

  if (!/^D1-[a-f0-9-]{36}$/.test(sessionId) || !['pre', 'post'].includes(phase)) {
    return reply({ ok: false, error: 'invalid_session_or_phase' }, 400);
  }
  const session = await db.prepare("SELECT id, title, status FROM prepost_sessions WHERE id = ?").bind(sessionId).first();
  if (!session || session.status !== 'open') return reply({ ok: false, error: 'session_not_open' }, 404);
  const { results: questions } = await db.prepare(
    'SELECT id, prompt, choices_json, answer_index FROM prepost_questions WHERE session_id = ? AND phase = ? ORDER BY position'
  ).bind(sessionId, phase).all();

  if (action === 'questionnaire' && request.method === 'GET') {
    return reply({ ok: true, session: { sessionId, title: session.title }, phase, questions: questions.map(q => ({
      id: q.id, prompt: q.prompt, choices: JSON.parse(q.choices_json)
    })) });
  }
  if (action !== 'submit' || request.method !== 'POST') return reply({ ok: false }, 405);
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const code = String(input.code || '').trim().toUpperCase();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
  const validCode = /^[A-Z0-9-]{6,40}$/.test(code);
  if (!name || name.length > 160 || (email ? !validEmail : !validCode) || !questions.length ||
      !Array.isArray(input.answers) || input.answers.length !== questions.length ||
      !questions.every((q, i) => Number.isInteger(input.answers[i]) && input.answers[i] >= 0 && input.answers[i] < JSON.parse(q.choices_json).length)) {
    return reply({ ok: false, error: 'invalid_submission' }, 400);
  }
  const key = email ? 'email:' + email : 'code:' + code;
  const score = questions.reduce((n, q, i) => n + Number(q.answer_index === input.answers[i]), 0);
  const percent = Math.round(score * 10000 / questions.length) / 100;
  const result = await db.prepare(`
    INSERT INTO prepost_responses(id,session_id,phase,participant_key,participant_code,participant_name,participant_email,total_score,score_percent,submitted_at)
    SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM prepost_sessions WHERE id = ? AND status = 'open')
    ON CONFLICT(session_id,phase,participant_key) DO NOTHING
  `).bind(crypto.randomUUID(), sessionId, phase, key, code, name, email, score, percent, new Date().toISOString(), sessionId).run();
  if (result.meta.changes === 0) {
    const existing = await db.prepare('SELECT 1 FROM prepost_responses WHERE session_id = ? AND phase = ? AND participant_key = ?')
      .bind(sessionId, phase, key).first();
    return existing ? reply({ ok: true, alreadySubmitted: true }) : reply({ ok: false, error: 'session_not_open' }, 409);
  }
  return reply({ ok: true }, 201);
}

export async function readDayunArchiveSummary(request, db, sessionId) {
  const origin = request.headers.get('Origin');
  const headers = { 'cache-control': 'no-store', 'vary': 'Origin' };
  if (['https://webgisyg.id', 'https://lanskap.yayasangambut.org'].includes(origin)) {
    headers['access-control-allow-origin'] = origin;
  }
  if (request.method !== 'GET') return Response.json({ ok: false }, { status: 405, headers });
  if (!db || sessionId !== 'SESS-20261129-151604-954') return Response.json({ ok: false }, { status: 404, headers });
  const { results } = await db.prepare(`
    SELECT phase, COUNT(*) AS count, AVG(score_percent) AS average
    FROM prepost_responses WHERE session_id = ? GROUP BY phase
  `).bind(sessionId).all();
  const summary = { preRespondents: 0, postRespondents: 0, preAvgPercent: null, postAvgPercent: null };
  for (const { phase, count, average } of results) {
    summary[phase + 'Respondents'] = count;
    summary[phase + 'AvgPercent'] = average;
  }
  return Response.json({ ok: true, summary }, { headers });
}
