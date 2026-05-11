const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-5-mini';

loadEnvFile(path.join(ROOT, '.env'));

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jsx': 'text/babel; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
};

function defaultState() {
  return {
    user: { name: 'David', faithMode: 'jewish' },
    score: 86,
    pillars: [
      { id: 'health', name: 'Health', icon: 'heart', value: 88, color: '#34D399' },
      { id: 'business', name: 'Business', icon: 'briefcase', value: 92, color: '#60A5FA' },
      { id: 'family', name: 'Family', icon: 'family', value: 70, color: '#F472B6' },
      { id: 'mindset', name: 'Mindset', icon: 'brain', value: 76, color: '#A78BFA' },
      { id: 'wealth', name: 'Wealth', icon: 'crown', value: 81, color: '#D4AF37' },
      { id: 'faith', name: 'Faith', icon: 'star-of-david', value: 84, color: '#3B82F6' },
    ],
    priorities: [
      { id: 'prio-1', label: 'Workout · Push day', time: '6:00 AM', done: true },
      { id: 'prio-2', label: 'Learn Gemara · 30 min', time: '9:00 AM', done: true },
      { id: 'prio-3', label: 'Help a Yid · Chesed', time: '7:00 PM', done: false },
    ],
    faithHabits: [
      { id: 'faith-1', label: 'Shacharit', done: true },
      { id: 'faith-2', label: 'Torah Study', time: '20 min', done: true },
      { id: 'faith-3', label: 'Tehillim / Psalms', done: true },
      { id: 'faith-4', label: 'Tzedakah', done: true },
      { id: 'faith-5', label: 'Gemara / Chumash', done: true },
      { id: 'faith-6', label: 'Evening Reflection', done: false },
    ],
    pillarHabits: {
      health: [
        { id: 'health-1', label: 'Workout · Push day', time: '6:00 AM', done: true },
        { id: 'health-2', label: '10K steps', time: 'all-day', done: true },
        { id: 'health-3', label: 'Drink 80oz water', done: true },
        { id: 'health-4', label: 'Eat clean (3 meals)', done: true },
        { id: 'health-5', label: 'Supplements', done: true },
        { id: 'health-6', label: 'Stretch / mobility', done: false }
      ],
      business: [
        { id: 'business-1', label: 'Sales calls (5)', done: true },
        { id: 'business-2', label: 'Follow ups (8)', done: true },
        { id: 'business-3', label: 'Proposals sent', done: true },
        { id: 'business-4', label: 'Social media post', done: true },
        { id: 'business-5', label: 'Learn / read · 30 min', done: true },
        { id: 'business-6', label: 'Plan tomorrow', done: false },
        { id: 'business-7', label: 'Track metrics', done: false }
      ],
      family: [
        { id: 'family-1', label: 'Family dinner · phones away', time: '7:00 PM', done: true },
        { id: 'family-2', label: 'No phone time (1h)', done: true },
        { id: 'family-3', label: 'Kids activity together', done: true },
        { id: 'family-4', label: 'Time with spouse', done: true },
        { id: 'family-5', label: 'Call parents', done: true },
        { id: 'family-6', label: 'Gratitude note to family', done: false }
      ],
      mindset: [
        { id: 'mindset-1', label: 'Meditation / breathwork', time: '6:30 AM', done: true },
        { id: 'mindset-2', label: 'Reading · 15 pages', done: true },
        { id: 'mindset-3', label: 'Journal entry', done: true },
        { id: 'mindset-4', label: 'Affirmations', done: true },
        { id: 'mindset-5', label: 'Learn something new', done: false },
        { id: 'mindset-6', label: 'No negativity / complaints', done: false }
      ],
      wealth: [
        { id: 'wealth-1', label: 'Track expenses', done: true },
        { id: 'wealth-2', label: 'Invest contribution', done: true },
        { id: 'wealth-3', label: 'Side income action', done: true },
        { id: 'wealth-4', label: 'Budget review', done: true },
        { id: 'wealth-5', label: 'Debt payoff action', done: true },
        { id: 'wealth-6', label: 'Net worth check', done: false }
      ]
    },
    coachPersonality: 'faith',
    coachMessages: [],
    community: null
  };
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !process.env[key]) process.env[key] = value;
  }
}

function ensureDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultState(), null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDb(data) {
  ensureDb();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error('Request body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function coachReply({ message, personality, faithMode, state }) {
  const text = String(message || '').toLowerCase();
  const name = state?.user?.name || 'David';
  if (text.includes('workout') || text.includes('train')) {
    return `${name}, put the workout on the calendar before the day negotiates with you. Shoes on, first set started, then decide how you feel.`;
  }
  if (text.includes('family') || text.includes('shabbat') || text.includes('dinner')) {
    return faithMode === 'none'
      ? 'Protect the people at the table. The calendar can move. Presence is the rep tonight.'
      : 'Protect the people at the table. Make the call shorter, move what can move, and lead at home first.';
  }
  if (text.includes('business') || text.includes('sales') || text.includes('q3')) {
    return 'Pick one revenue lever, one relationship lever, and one systems lever. Three targets, weekly scorecard, no vague ambition.';
  }
  if (personality === 'tough') return 'Stop negotiating. Pick the next hard thing, set a 20 minute timer, and move.';
  if (personality === 'wisdom') return 'Small faithful reps are how the future gets built. Choose the next right action and make it visible.';
  if (personality === 'elite') return 'Top performers remove options. Choose the highest leverage block today and defend it.';
  return faithMode === 'none'
    ? 'Build today with discipline. One clear action, done fully, beats ten intentions.'
    : 'Keep building with emunah and action. Do the next right thing, then let the score take care of itself.';
}

function recentCoachContext(messages = []) {
  return messages.slice(-8).map(m => ({
    role: m.from === 'coach' ? 'assistant' : 'user',
    content: String(m.text || '').slice(0, 1200),
  }));
}

function coachInstructions({ personality, faithMode, state }) {
  const mode = faithMode || state?.user?.faithMode || 'jewish';
  const pillars = (state?.pillars || [])
    .map(p => `${p.name}: ${p.value}/100`)
    .join(', ');
  const priorities = (state?.priorities || [])
    .map(h => `${h.done ? 'done' : 'open'} - ${h.label}${h.time ? ` (${h.time})` : ''}`)
    .join('; ');

  return [
    'You are the Built Daily AI Coach inside a personal discipline app.',
    'Be concise, direct, warm, and action-oriented. Reply in 1-3 short paragraphs unless asked for a plan.',
    'Do not claim you completed external actions like sending texts, moving calls, making calendar changes, or charging money.',
    'If faith mode is religious, be respectful and grounded; do not over-preach. If faith mode is none, keep it secular.',
    `User name: ${state?.user?.name || 'David'}.`,
    `Coach personality: ${personality || state?.coachPersonality || 'faith'}.`,
    `Faith mode: ${mode}.`,
    `Built Daily score: ${state?.score || 0}/100.`,
    `Pillars: ${pillars}.`,
    `Today priorities: ${priorities}.`,
  ].join('\n');
}

function extractResponseText(payload) {
  if (payload.output_text) return payload.output_text.trim();
  const parts = [];
  for (const item of payload.output || []) {
    for (const content of item.content || []) {
      if (content.type === 'output_text' && content.text) parts.push(content.text);
      if (content.type === 'text' && content.text) parts.push(content.text);
    }
  }
  return parts.join('\n').trim();
}

async function openAiCoachReply({ message, personality, faithMode, state }) {
  if (!process.env.OPENAI_API_KEY) return null;
  const input = [
    ...recentCoachContext(state.coachMessages),
    { role: 'user', content: String(message || '') },
  ];
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || OPENAI_MODEL,
      instructions: coachInstructions({ personality, faithMode, state }),
      input,
      max_output_tokens: 450,
      store: false,
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    const detail = payload?.error?.message || `OpenAI request failed with ${response.status}`;
    throw new Error(detail);
  }
  return extractResponseText(payload);
}

function serveFile(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const rawPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const filePath = path.normalize(path.join(ROOT, rawPath));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': mime[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true });
    if (url.pathname === '/api/ai-status') {
      return sendJson(res, 200, {
        connected: Boolean(process.env.OPENAI_API_KEY),
        model: process.env.OPENAI_MODEL || OPENAI_MODEL,
      });
    }
    if (url.pathname === '/api/state' && req.method === 'GET') return sendJson(res, 200, readDb());
    if (url.pathname === '/api/state' && req.method === 'PUT') {
      const next = await readBody(req);
      writeDb({ ...readDb(), ...next });
      return sendJson(res, 200, readDb());
    }
    if (url.pathname === '/api/reset' && req.method === 'POST') {
      writeDb(defaultState());
      return sendJson(res, 200, readDb());
    }
    if (url.pathname === '/api/coach' && req.method === 'POST') {
      const body = await readBody(req);
      const db = readDb();
      let reply;
      let provider = 'local';
      try {
        reply = await openAiCoachReply({ ...body, state: db });
        if (reply) provider = 'openai';
      } catch (err) {
        console.warn(`OpenAI coach fallback: ${err.message}`);
      }
      if (!reply) reply = coachReply({ ...body, state: db });
      const pair = [
        { id: `msg-${Date.now()}-u`, from: 'user', text: body.message, at: new Date().toISOString() },
        { id: `msg-${Date.now()}-c`, from: 'coach', text: reply, provider, at: new Date().toISOString() },
      ];
      db.coachMessages = [...(db.coachMessages || []), ...pair];
      writeDb(db);
      return sendJson(res, 200, { reply, provider, messages: db.coachMessages });
    }
    serveFile(req, res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`Built Daily running at http://localhost:${PORT}`);
});
