// POST /api/assist — AI design assistant for Quick Invite Studio (Vercel Function).
// Suggests a template, colour version, font pairing and wording. Returns JSON only.
// The studio falls back to its built-in assistant if this route fails or has no API key.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// light, best-effort limit per IP (instances are short-lived, so this only stops bursts)
const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  return list.length > 10;
}

export async function POST(request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: 'The AI assistant is not configured.' }, 503);
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return json({ error: 'Too many requests. Please wait a minute.' }, 429);

  let x;
  try { x = await request.json(); } catch { return json({ error: 'The request was not valid JSON.' }, 400); }
  const prompt = str(x.prompt, 600);
  if (!prompt) return json({ error: 'Describe the invitation you want.' }, 400);
  const catalog = Array.isArray(x.catalog) ? x.catalog.slice(0, 60) : [];
  const pairings = Array.isArray(x.pairings) ? x.pairings.slice(0, 12).map((p) => str(p, 20)) : [];
  const current = x.current && typeof x.current === 'object' ? JSON.stringify(x.current).slice(0, 2000) : 'none';

  const system = `You are a senior invitation designer for a South Asian (especially Hyderabadi) invitation studio.
Recommend designs ONLY from this catalog (id, name, style, events, colour versions): ${JSON.stringify(catalog).slice(0, 8000)}
Font pairings available: ${pairings.join(', ')}.
Rules: keep religious wording respectful and correct; never invent or alter Quranic text (use exactly "بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" if a Bismillah is wanted); do not suggest Hindu ritual imagery for Muslim functions; wording is short and elegant and never includes names, dates or venues (the user already entered those).
Reply with JSON only, no prose, in this shape:
{"event":"wedding|nikah|walima|engagement|birthday|anniversary|babyshower|housewarming|corporate|custom","summary":"one line","templates":[{"id":"catalog id","variant":0,"why":"short reason"}],"pairing":"one pairing key","colors":["#RRGGBB"],"wording":[{"label":"Formal","arabic":"optional","pre":"optional short opening line","heading":"optional event title","message":"one or two sentences that lead into the names"}],"tips":["short layout tip"]}
Give up to 3 templates (variant is the 0-based index of the colour version), 3 wording options and 2-3 tips.`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.INVITE_AI_MODEL_FAST || 'claude-haiku-5-5',
      max_tokens: 1200,
      system,
      messages: [{ role: 'user', content: `Occasion selected in the app: ${str(x.event, 30) || 'unknown'}\nCurrent invitation: ${current}\n\nRequest: ${prompt}` }],
    }),
  });
  if (!res.ok) {
    console.error('assist', res.status, (await res.text()).slice(0, 300));
    return json({ error: 'The AI assistant is busy. Please try again.' }, 502);
  }
  const data = await res.json();
  const text = (data.content || []).map((c) => (c.type === 'text' ? c.text : '')).join('');
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return json({ error: 'The AI assistant gave no suggestions.' }, 502);
  try { return json(JSON.parse(match[0])); }
  catch { return json({ error: 'The AI assistant gave an unreadable answer.' }, 502); }
}
