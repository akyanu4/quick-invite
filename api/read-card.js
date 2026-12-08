// POST /api/read-card — reads a photo of a printed invitation card (Vercel Function).
// Same approach as the Quick Invitations worker: Claude fills in a form (a tool) with what is printed,
// so the answer always comes back as data the studio can show for review.
// Body: { images: ["data:image/jpeg;base64,…", …up to 4], quality: "accurate" | "approximate" }

import { logProblem, q, readToken, sha256 } from './_lib/hd.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const EVENTS = ['wedding', 'nikah', 'walima', 'engagement', 'birthday', 'anniversary', 'babyshower', 'housewarming', 'corporate', 'custom'];

const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  return list.length > (+process.env.AI_BURST || 6);
}

const s = (d) => ({ type: 'string', description: d });
export const TOOL = {
  name: 'save_card',
  description: 'Save the details read from the invitation card.',
  input_schema: {
    type: 'object',
    properties: {
      event: { type: 'string', enum: EVENTS, description: 'The main occasion of the card.' },
      bismillah: { type: 'boolean', description: 'True if the card prints Bismillah (in Arabic or in English, e.g. "In the name of Allah").' },
      hosts: s('Who invites, as printed, e.g. "Mrs & Mr. Mohammed Saleem Khan". Empty if not printed.'),
      message: s('The invitation sentence that leads into the names, e.g. "request the pleasure of your company at the wedding of their son". Short.'),
      groom_name: s("Groom's full name as printed. Empty if not a wedding-type card or not printed."),
      groom_parents: s('Line about the groom\'s parents, e.g. "S/O Mr. Mohammed Saleem Khan". Empty if not printed.'),
      bride_name: s("Bride's full name as printed. Empty if not printed (often the bride's name is not printed)."),
      bride_parents: s('Line about the bride\'s parents, e.g. "D/O Syed Imran Hussain". Empty if not printed.'),
      person_name: s('For a non-wedding card: who or what is celebrated, e.g. "Inaaya\'s 5th Birthday", "The Qureshi Family". Empty for weddings.'),
      host_side: { type: 'string', enum: ['groom', 'bride', ''], description: "Whose family sends this card: 'bride' when the bride is named first or her parents invite (e.g. 'marriage of our daughter'), else 'groom'." },
      functions: {
        type: 'array',
        description: 'One entry per function / event, in date order.',
        items: {
          type: 'object',
          properties: {
            name: s('Function name as printed, e.g. "Nikah", "Walima", "Mehndi", "Reception". Empty if the card has a single unnamed event.'),
            date: s('Date with the day of the week if printed, e.g. "Friday, 12 February 2027".'),
            time: s('Time as printed, e.g. "After Isha · 8:00 PM", "7:30 PM onwards".'),
            venue: s('Venue name, e.g. "Royal Palace Function Hall".'),
            address: s('Address or area, e.g. "Road No. 10, Banjara Hills, Hyderabad".'),
          },
        },
      },
      note: s('RSVP, compliments or a closing line, e.g. "With best compliments from the Khan family". Empty if none.'),
    },
    required: ['event', 'functions'],
  },
};

export const PROMPT = `You are reading a photo of a printed invitation card (English, may include Urdu, Arabic or Hindi).
Fill in the save_card tool with what is printed on the card. Copy names, dates, times and places exactly as printed; do not invent anything.
Use an empty string for anything not on the card.
If a person's name isn't printed (often the bride's), leave that name empty: never put words such as "Daughter of" or "D/O" in a name field.
Do not translate or rewrite religious wording. Set bismillah to true if the card prints a Bismillah; do not copy its text.
Keep each line short (under about 60 characters); a long address may be shortened to its street, area and city.
If one function is held in two DIFFERENT places (for example the Nikah at a masjid and the dinner at a function hall), add two functions, one for each place, each with its own venue, address and time; the second named as the card says (e.g. "Nikah Dinner"), or the same name if it does not say. If the dinner or lunch is at the SAME place (e.g. "Nikah after Isha, dinner follows"), keep ONE function and put both in its time (e.g. "After Isha, dinner follows").
Answer only by calling the save_card tool.`;

const str = (v, n = 160) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '');

/** Keeps only the expected text values, whatever shape came back. */
export function cleanCard(got) {
  if (!got || typeof got !== 'object') return null;
  const out = { event: EVENTS.includes(got.event) ? got.event : 'custom', bismillah: got.bismillah === true || got.bismillah === 'true' };
  for (const k of ['hosts', 'message', 'groom_name', 'groom_parents', 'bride_name', 'bride_parents', 'person_name', 'note']) out[k] = str(got[k]);
  // a relation written into a name field ("D/O Imran") belongs on the parents line
  for (const k of ['groom', 'bride']) {
    if (/^(d\/o|s\/o|w\/o|daughter of|son of)\b/i.test(out[k + '_name'])) {
      if (!out[k + '_parents']) out[k + '_parents'] = out[k + '_name'];
      out[k + '_name'] = '';
    }
  }
  out.host_side = got.host_side === 'bride' ? 'bride' : 'groom';
  out.functions = (Array.isArray(got.functions) ? got.functions : []).filter((f) => f && typeof f === 'object').slice(0, 8)
    .map((f) => ({ name: str(f.name, 60), date: str(f.date, 80), time: str(f.time, 80), venue: str(f.venue, 100), address: str(f.address, 160) }))
    .filter((f) => Object.values(f).some(Boolean));
  const any = ['hosts', 'message', 'groom_name', 'bride_name', 'person_name', 'note'].some((k) => out[k]) || out.functions.length;
  return any ? out : null;
}

function jsonFromText(text) {
  const m = (text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  for (const c of [m[0], m[0].replace(/,\s*([}\]])/g, '$1')]) { try { return JSON.parse(c); } catch { /* next */ } }
  return null;
}

const noForce = new Set(); // models that refuse a forced tool_choice

// ── free AI readings: AI_FREE_PER_MONTH per phone (10) and AI_FREE_PER_IP per connection (30, a family's Wi-Fi), counted
// per calendar month (UTC). A promo code, a signed-in shop and the admin read without limit. Only readings that
// succeed count: a failed one is given back.
const FREE = () => ({ device: Math.max(0, +(process.env.AI_FREE_PER_MONTH ?? 10) || 0), ip: Math.max(0, +(process.env.AI_FREE_PER_IP ?? 30) || 0) });
const monthKey = () => new Date().toISOString().slice(0, 7);
const ipOf = (request) => (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
const deviceOf = (v) => (typeof v === 'string' && /^[a-f0-9]{16,40}$/.test(v) ? v : null);
// With Google sign-in switched on (GOOGLE_CLIENT_ID), free readings need a signed-in customer and are counted per
// account; until then they are counted per phone.
const signinOn = () => !!(process.env.GOOGLE_CLIENT_ID || '').trim();
/** The keys this reader is counted under: the account (or phone, or connection) and the connection. */
function freeKeys(request, device, customer) {
  const ip = 'ip:' + sha256('qi-ai|' + ipOf(request)).slice(0, 32);
  return { dev: customer ? 'acct:' + customer.id : device ? 'dev:' + sha256('qi-ai|' + device).slice(0, 32) : ip + ':nodev', ip };
}
export function unlimited(request) { const t = readToken(request); return !!t && (t.role === 'admin' || t.role === 'shop'); }
async function customerOf(request) { const { currentCustomer } = await import('./account.js'); return currentCustomer(request); }
/** How many free readings are left this month (the smaller of the account's or phone's and the connection's). */
export async function freeLeftFor(request, device, customer) {
  const lim = FREE(), k = freeKeys(request, device, customer), m = monthKey();
  const rows = await q('SELECT key, n FROM studio_ai_uses WHERE month = $1 AND key = ANY($2)', [m, [k.dev, k.ip]]);
  const used = (key) => rows.find((r) => r.key === key)?.n || 0;
  return { left: Math.max(0, Math.min(lim.device - used(k.dev), lim.ip - used(k.ip))), limit: lim.device };
}
async function freeTake(request, device, customer, by) {
  const k = freeKeys(request, device, customer), m = monthKey();
  if (Math.random() < 0.02) await q('DELETE FROM studio_ai_uses WHERE month < $1', [m]); // earlier months are not kept
  for (const key of [k.dev, k.ip]) await q(`INSERT INTO studio_ai_uses (month, key, n) VALUES ($1, $2, GREATEST($3, 0)) ON CONFLICT (month, key) DO UPDATE SET n = GREATEST(studio_ai_uses.n + $3, 0)`, [m, key, by]);
}

/** Lets the studio know whether Claude reading is switched on (otherwise it reads on the device), and how many free
 *  readings this phone has left this month. */
export async function GET(request) {
  const ai = !!process.env.ANTHROPIC_API_KEY, device = deviceOf(new URL(request.url).searchParams.get('device'));
  if (!ai) return json({ ai, promo: true });
  if (unlimited(request)) return json({ ai, promo: true, unlimited: true });
  try {
    const cust = signinOn() ? await customerOf(request) : null;
    if (signinOn() && !cust) return json({ ai, promo: true, signin: true, free: { left: null, limit: FREE().device } });
    return json({ ai, promo: true, signin: signinOn(), ...(cust ? { account: { email: cust.email, name: cust.name } } : {}), free: await freeLeftFor(request, device, cust) });
  } catch (e) { console.error('read-card free', e.message); return json({ ai, promo: true }); }
}

/** AI reading needs a promo code. Codes live only in the AI_PROMO_CODES setting (comma separated), never in this public code. */
export function promoOk(code) {
  const norm = (v) => String(v || '').trim().toUpperCase().replace(/\s+/g, '');
  const want = norm(code);
  if (!want) return false;
  const codes = (process.env.AI_PROMO_CODES || '').split(',').map(norm).filter(Boolean);
  return codes.includes(want);
}
const promoTries = new Map();
function promoLimited(ip) {
  const now = Date.now(), list = (promoTries.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  list.push(now); promoTries.set(ip, list);
  return list.length > 10;
}

export async function POST(request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: 'Card reading is not switched on for this site yet. Please type your details instead.', code: 'no_key' }, 503);
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return json({ error: 'Too many cards at once. Please wait a minute and try again.' }, 429);

  let x;
  try { x = await request.json(); } catch { return json({ error: 'The request was not valid.' }, 400); }
  const device = deviceOf(x.device);
  let free = false; // this reading uses one of the month's free readings
  if (x.code && !promoOk(x.code)) {
    if (promoLimited(ip)) return json({ error: 'Too many tries. Please wait a few minutes.', code: 'bad_promo' }, 429);
    return json({ error: "That promo code isn't valid.", code: 'bad_promo' }, 403);
  }
  if (x.check) return x.code ? json({ ok: true }) : json({ error: 'Enter your promo code.', code: 'bad_promo' }, 403); // the studio checking a code
  let cust = null;
  if (!x.code && !unlimited(request)) {
    if (signinOn()) {
      cust = await customerOf(request).catch(() => null);
      if (!cust) return json({ error: `Sign in with Google to get ${FREE().device} free AI readings a month, or enter a promo code.`, code: 'signin' }, 401);
    }
    try {
      const f = await freeLeftFor(request, device, cust);
      if (f.left <= 0) return json({ error: `You've used this month's ${f.limit} free AI readings. Read on this device instead (untick “Read with AI”), enter a promo code, or type your details.`, code: 'free_used', free: f }, 403);
      await freeTake(request, device, cust, 1); free = true;
    } catch (e) { console.error('read-card free count', e.message); } // the count is unavailable: the burst limit still applies
  }
  const giveBack = async () => { if (free) await freeTake(request, device, cust, -1).catch(() => {}); };
  const images = (Array.isArray(x.images) ? x.images : []).slice(0, 4)
    .map((u) => (typeof u === 'string' ? u.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/) : null))
    .filter((m) => m && m[2].length < 3_000_000);
  if (!images.length) return json({ error: 'Add a photo of your card.' }, 400);

  const model = x.quality === 'approximate'
    ? process.env.INVITE_AI_MODEL_FAST || 'claude-haiku-5-5'
    : process.env.INVITE_AI_MODEL || 'claude-sonnet-5-5';
  let prompt = PROMPT;
  if (images.length > 1) {
    prompt = `There are ${images.length} photos: separate printed cards for the same family's celebration (for example one for the Nikah and one for the Walima). Read all of them and combine them into ONE answer: the people's names and families once, and every function from every card as its own entry, in date order, without repeating a function that appears on more than one card.\n` + prompt;
  }
  const content = [...images.map((m) => ({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } })), { type: 'text', text: prompt }];

  let forced = !noForce.has(model), last = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch((process.env.ANTHROPIC_API_BASE || 'https://api.anthropic.com') + '/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model, max_tokens: 3000, tools: [TOOL],
        tool_choice: forced ? { type: 'tool', name: 'save_card' } : { type: 'auto' },
        messages: [{ role: 'user', content }],
      }),
    });
    if (!res.ok) {
      const body = (await res.text()).slice(0, 400);
      console.error('read-card', model, res.status, body);
      if (res.status === 400 && forced && body.includes('tool_choice')) { noForce.add(model); forced = false; continue; }
      if (/credit/i.test(body)) { await giveBack(); await logProblem('ai', 'card reading', 'The AI account is out of credit: card reading is paused.').catch(() => {}); return json({ error: 'Card reading is paused right now. Please type your details instead.' }, 503); }
      if (res.status === 401) { await giveBack(); await logProblem('ai', 'card reading', 'The AI key was refused (ANTHROPIC_API_KEY).').catch(() => {}); return json({ error: 'Card reading is not set up correctly. Please type your details instead.', code: 'no_key' }, 503); }
      last = `status ${res.status}`;
      continue;
    }
    const data = await res.json();
    let got = null;
    for (const b of data.content || []) if (b.type === 'tool_use' && b.name === 'save_card') got = cleanCard(b.input);
    if (!got) got = cleanCard(jsonFromText((data.content || []).map((b) => (b.type === 'text' ? b.text : '')).join('')));
    if (got) return json({ card: got, model, ...(free ? { free: await freeLeftFor(request, device, cust).catch(() => null) } : {}) });
    last = 'nothing could be read';
  }
  console.error('read-card failed', last);
  await logProblem('ai', 'card reading (' + model + ')', 'A card could not be read: ' + last).catch(() => {});
  await giveBack();
  return json({ error: "We couldn't read this card. Try a clearer, straight photo in good light, or type your details instead." }, 422);
}
