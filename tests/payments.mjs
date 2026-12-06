// Payments, shop accounts and admin, against a dev server started with payments on (tests/run.mjs section 10).
export async function paymentFlow(B, manifest) {
const call = async (path, body, token, method) => { const r = await fetch(B + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
const W = { authorization: 'Bearer test-secret-0123456789abcdef' };
const claim = async () => (await (await fetch(B + '/api/hd-worker?op=claim', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ worker: 'pc1' }) })).json()).job;

const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
let [s, j] = await call('/api/hd-pay?op=config'); ok(j.on && j.prices.customer === 200 && j.prices.shop === 50, `config: payments on, ₹${j.prices?.customer} / ₹${j.prices?.shop}`);
[s, j] = await call('/api/hd-order', { name: 'Ayesha', phone: '9876543210', manifest }); const o1 = j; ok(s === 201 && j.price === 200 && j.pay_status === 'unpaid', `customer order: ₹${j.price}, ${j.pay_status}`);
ok(!(await claim()), 'the PC does not get an unpaid order');
[s, j] = await call(`/api/hd-status?id=${o1.id}&t=${o1.token}`); ok(j.pay_status === 'unpaid' && j.upi?.link.startsWith('upi://pay?pa=studio%40upi') && j.upi.link.includes('am=200.00'), 'status carries the UPI link for ₹200');
[s, j] = await call('/api/admin?op=login', { password: 'wrong' }); ok(s === 401, 'admin: wrong password refused');
[s, j] = await call('/api/admin?op=login', { password: 'admin-pass-123456' }); const A = j.token; ok(!!A, 'admin signs in');
[s, j] = await call('/api/admin?op=promo', { code: 'half50', discount_pct: 50, max_uses: 1 }, A); ok(j.ok, 'admin creates promo HALF50 (one use)');
[s, j] = await call('/api/hd-pay?op=promo', { id: o1.id, t: o1.token, code: 'HALF50' }); ok(j.price === 100 && j.pay_status === 'unpaid', `promo applied: ₹${j.price}`);
[s, j] = await call('/api/hd-pay?op=utr', { id: o1.id, t: o1.token, utr: '12' }); ok(s === 400, 'a too-short UTR is refused');
[s, j] = await call('/api/hd-pay?op=utr', { id: o1.id, t: 'wrong-token', utr: '412345678901' }); ok(s === 404, 'someone without the order key cannot pay');
[s, j] = await call('/api/hd-pay?op=utr', { id: o1.id, t: o1.token, utr: '412345678901' }); ok(j.pay_status === 'submitted', 'UTR sent: waiting for the check');
[s, j] = await call('/api/admin?op=summary', null, A); ok(j.payments.length === 1 && j.payments[0].utr === '412345678901', 'admin sees the payment to check');
[s, j] = await call('/api/admin?op=payment', { id: o1.id, approve: true }, A); ok(j.ok, 'admin approves');
let job = await claim(); ok(job?.id === o1.id, 'the PC now gets the paid order');
// second customer: promo already used up; UTR reused; rejected payment shows a note
[s, j] = await call('/api/hd-order', { name: 'Imran', phone: '9876500000', manifest: { ...manifest, pace: 1.1 } }); const o2 = j;
[s, j] = await call('/api/hd-pay?op=promo', { id: o2.id, t: o2.token, code: 'HALF50' }); ok(s === 400, 'a used-up promo code is refused');
[s, j] = await call('/api/hd-pay?op=utr', { id: o2.id, t: o2.token, utr: '412345678901' }); ok(s === 409, 'the same UTR cannot pay twice');
[s, j] = await call('/api/hd-pay?op=utr', { id: o2.id, t: o2.token, utr: '499999999999' });
[s, j] = await call('/api/admin?op=payment', { id: o2.id, approve: false, note: 'No payment with this ID.' }, A);
[s, j] = await call(`/api/hd-status?id=${o2.id}&t=${o2.token}`); ok(j.pay_status === 'rejected' && j.pay_note === 'No payment with this ID.', 'a rejected payment shows the note to the customer');
[s, j] = await call('/api/admin?op=promo', { code: 'FREE100', discount_pct: 100 }, A);
[s, j] = await call('/api/hd-pay?op=promo', { id: o2.id, t: o2.token, code: 'free100' }); ok(j.price === 0 && j.pay_status === 'paid', 'a 100% code makes it free at once');
// shops
[s, j] = await call('/api/shop?op=signup', { phone: '9000000001', password: 'shoppass1', name: 'Salim', shop_name: 'Salim Digitals', city: 'Hyderabad' }); const T = j.token; ok(s === 201 && j.shop.status === 'pending', 'shop signs up (pending)');
[s, j] = await call('/api/hd-order', { name: 'Shop customer', phone: '9000000002', manifest: { ...manifest, pace: 0.9 } }, T); ok(j.price === 200, 'a pending shop still pays the customer price');
[s, j] = await call('/api/admin?op=summary', null, A); const sid = j.shops[0].id;
await call('/api/admin?op=shop', { id: sid, approve: true }, A);
await call('/api/shop?op=card', { card: { name: 'Salim Digitals', phone: '9000000001', logo: '' } }, T);
[s, j] = await call('/api/hd-order', { name: 'Shop customer 2', phone: '9000000003', manifest: { ...manifest, pace: 0.8 } }, T); ok(j.price === 50, `an approved shop pays ₹${j.price}`);
[s, j] = await call('/api/shop?op=orders', null, T); ok(j.orders.length === 2, 'the shop sees its own orders');
for (let i = 0; i < 5; i++) await call('/api/shop?op=login', { phone: '9000000001', password: 'nope' });
[s, j] = await call('/api/shop?op=login', { phone: '9000000001', password: 'shoppass1' }); ok(s === 429, 'after 5 wrong passwords the account waits 15 minutes');
[s, j] = await call('/api/admin?op=summary', null, T); ok(s === 401, 'a shop cannot open the admin screen');
return res;
}
