const origin = 'https://mounirdark.github.io';
const fields = {
  day: {
    prayers: 'boolean', quran: 'boolean', sleep: 24, water: 30, steps: 1000000,
    morning: 'text', noon: 'text', evening: 'text', snack: 'text'
  },
  week: { faith: 'boolean', charity: 'boolean', exercise: 100, care: 'boolean' }
};

const clock = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', hourCycle: 'h23'
});

function mealsOpen(date, now = new Date()) {
  const parts = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = [parts.year, parts.month, parts.day].join('-');
  return date === today && Number(parts.hour) < 22;
}

function validValue(rule, value) {
  if (value === null) return true;
  if (rule === 'boolean') return typeof value === 'boolean';
  if (rule === 'text') return typeof value === 'string' && value.length <= 1500;
  return typeof value === 'number' && value >= 0 && value <= rule;
}

export default {
  async fetch(request, env) {
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Cache-Control': 'no-store'
    };
    const respond = (status, data) => Response.json(data, { status, headers });
    const path = new URL(request.url).pathname;
    if (path === '/health' && request.method === 'GET') return respond(200, { ok: true });
    const match = /^\/records\/(day|week)\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (!match) return respond(404, { error: 'Introuvable' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
    if (!token) return respond(401, { error: 'Code invalide' });
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const profile = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    const [, scope, date] = match;
    if (request.method === 'GET') {
      const row = await env.DB.prepare(
        'SELECT entry FROM records WHERE profile = ? AND scope = ? AND date = ?'
      ).bind(profile, scope, date).first();
      return respond(200, row ? JSON.parse(row.entry) : {});
    }
    if (request.method !== 'PATCH') return respond(405, { error: 'Méthode interdite' });
    const body = await request.text();
    if (body.length > 12000) return respond(413, { error: 'Saisie trop longue' });
    let changes;
    try {
      changes = JSON.parse(body);
    } catch {
      return respond(400, { error: 'Saisie invalide' });
    }
    const rules = fields[scope];
    if (!changes || typeof changes !== 'object' || Array.isArray(changes) ||
        Object.entries(changes).some(([field, value]) => !Object.hasOwn(rules, field) || !validValue(rules[field], value))) {
      return respond(400, { error: 'Saisie invalide' });
    }
    if (scope === 'day' && Object.keys(changes).some(field => rules[field] === 'text') && !mealsOpen(date)) {
      return respond(409, { error: 'Le journal alimentaire ferme à 22 h, heure de Paris.' });
    }
    await env.DB.prepare(
      "INSERT INTO records (profile, scope, date, entry) VALUES (?, ?, ?, json_patch('{}', ?)) " +
      'ON CONFLICT(profile, scope, date) DO UPDATE SET entry = json_patch(entry, ?)'
    ).bind(profile, scope, date, body, body).run();
    return respond(200, { ok: true });
  }
};
