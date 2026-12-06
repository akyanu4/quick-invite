// /api/shop — shop accounts (phone + password). An approved shop gets the shop price and its own end card on its videos.
// POST ?op=signup { phone, password, name, shop_name, city } → { token, shop }
// POST ?op=login  { phone, password }                         → { token, shop }
// GET  ?op=me                                                  → { shop }
// POST ?op=card   { card | null }                              → { shop }   (logo PNG and a few short lines)
// GET  ?op=orders                                              → { orders }  (this shop's last 30 HD videos)

import { HttpError, checkPassword, currentShop, fail, hashPassword, json, loginGuard, loginResult, normPhone, one, publicShop, q, randomId, readJson, shopCardOf, signToken, str } from './_lib/hd.js';

export async function GET(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    const u = await currentShop(request); if (!u) throw new HttpError(401, 'Not signed in.');
    if (op === 'me') return json({ shop: publicShop(u) });
    if (op === 'orders') {
      const rows = await q(`SELECT id, name, status, progress, video_url, seconds, price, pay_status, created_at FROM hd_jobs WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 30`, [u.id]);
      return json({ orders: rows });
    }
    throw new HttpError(400, 'Unknown request.');
  } catch (e) { return fail(e); }
}

export async function POST(request) {
  try {
    const op = new URL(request.url).searchParams.get('op');
    const x = await readJson(request, op === 'card' ? 1_700_000 : 10_000);
    if (op === 'signup') {
      const phone = normPhone(x.phone), password = str(x.password, 100), name = str(x.name, 80), shop = str(x.shop_name, 120);
      if (password.length < 8) throw new HttpError(400, 'Use a password of at least 8 characters.');
      if (!name || !shop) throw new HttpError(400, 'Enter your name and shop name.');
      if (await one('SELECT id FROM studio_shops WHERE phone = $1', [phone])) throw new HttpError(409, 'This number is already registered. Sign in instead.');
      const id = randomId('shop');
      await q('INSERT INTO studio_shops (id, phone, name, shop_name, city, pass_hash) VALUES ($1,$2,$3,$4,$5,$6)', [id, phone, name, shop, str(x.city, 80), hashPassword(password)]);
      return json({ token: signToken({ sub: id, role: 'shop' }), shop: publicShop(await one('SELECT * FROM studio_shops WHERE id = $1', [id])) }, 201);
    }
    if (op === 'login') {
      const phone = normPhone(x.phone); await loginGuard('shop:' + phone);
      const u = await one('SELECT * FROM studio_shops WHERE phone = $1', [phone]);
      const ok = !!u && checkPassword(str(x.password, 100), u.pass_hash); await loginResult('shop:' + phone, ok);
      if (!ok) throw new HttpError(401, 'Mobile number or password is incorrect.');
      return json({ token: signToken({ sub: u.id, role: 'shop' }), shop: publicShop(u) });
    }
    if (op === 'card') {
      const u = await currentShop(request); if (!u) throw new HttpError(401, 'Not signed in.');
      const card = x.card ? shopCardOf(x.card) : null;
      await q('UPDATE studio_shops SET card = $2 WHERE id = $1', [u.id, card && typeof card === 'object' ? JSON.stringify(card) : null]);
      return json({ shop: publicShop(await one('SELECT * FROM studio_shops WHERE id = $1', [u.id])) });
    }
    throw new HttpError(400, 'Unknown request.');
  } catch (e) { return fail(e); }
}
