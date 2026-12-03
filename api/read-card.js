// POST /api/read-card — reads a photo of a printed invitation card (Vercel Function).
// Same approach as the Quick Invitations worker: Claude fills in a form (a tool) with what is printed,
// so the answer always comes back as data the studio can show for review.
// Body: { images: ["data:image/jpeg;base64,…", …up to 4], quality: "accurate" | "approximate" }

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const EVENTS = ['wedding', 'nikah', 'walima', 'engagement', 'birthday', 'anniversary', 'babyshower', 'housewarming', 'corporate', 'custom'];

const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  return list.length > 6;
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

/** Lets the studio know whether Claude reading is switched on (otherwise it reads on the device). */
export function GET() {
  return json({ ai: !!process.env.ANTHROPIC_API_KEY, promo: true });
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
  if (!promoOk(x.code)) {
    if (promoLimited(ip)) return json({ error: 'Too many tries. Please wait a few minutes.', code: 'bad_promo' }, 429);
    return json({ error: x.code ? "That promo code isn't valid." : 'Enter a promo code to use AI reading.', code: 'bad_promo' }, 403);
  }
  if (x.check) return json({ ok: true }); // the studio checking a code before reading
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
    const res = await fetch('https://api.anthropic.com/v1/messages', {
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
      if (/credit/i.test(body)) return json({ error: 'Card reading is paused right now. Please type your details instead.' }, 503);
      if (res.status === 401) return json({ error: 'Card reading is not set up correctly. Please type your details instead.', code: 'no_key' }, 503);
      last = `status ${res.status}`;
      continue;
    }
    const data = await res.json();
    let got = null;
    for (const b of data.content || []) if (b.type === 'tool_use' && b.name === 'save_card') got = cleanCard(b.input);
    if (!got) got = cleanCard(jsonFromText((data.content || []).map((b) => (b.type === 'text' ? b.text : '')).join('')));
    if (got) return json({ card: got, model });
    last = 'nothing could be read';
  }
  console.error('read-card failed', last);
  return json({ error: "We couldn't read this card. Try a clearer, straight photo in good light, or type your details instead." }, 422);
}
