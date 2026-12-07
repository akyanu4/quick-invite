// Razorpay (tests/run.mjs section 13): a stand-in Razorpay answers order creation; the checks cover the order, the
// signature check on return, the webhook backstop, and that nothing can be marked paid without a valid signature.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createHmac } from 'node:crypto';

export async function razorpayFlow(root, port, manifest) {
  const res = []; const ok = (c, m) => res.push((c ? 'ok   ' : 'FAIL ') + m);
  const KEY = 'rzp_test_abc', SECRET = 'rzp-secret-0123456789', HOOK = 'hook-secret-0123456789';
  let n = 0; const made = [];
  const rz = createServer((req, rq) => { // POST /v1/orders with basic auth
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      const send = (c, j) => { rq.writeHead(c, { 'content-type': 'application/json' }); rq.end(JSON.stringify(j)); };
      if (req.headers.authorization !== 'Basic ' + Buffer.from(`${KEY}:${SECRET}`).toString('base64')) return send(401, { error: { description: 'auth' } });
      const x = JSON.parse(b); const o = { id: `order_T${++n}`, amount: x.amount, currency: x.currency, receipt: x.receipt }; made.push(o); send(200, o);
    });
  });
  await new Promise((r) => rz.listen(port + 1, '127.0.0.1', r));
  const srv = spawn(process.execPath, [join(root, 'tools/dev-server.mjs'), String(port)], { env: { ...process.env, PGLITE_DIR: 'memory', WORKER_SECRET: 'test-secret-0123456789abcdef', SESSION_SECRET: 'session-secret-0123456789abcdef', ADMIN_PASSWORD: 'admin-pass-123456',
    RAZORPAY_KEY_ID: KEY, RAZORPAY_KEY_SECRET: SECRET, RAZORPAY_WEBHOOK_SECRET: HOOK, RAZORPAY_API_BASE: `http://127.0.0.1:${port + 1}`, STUDIO_EMAIL: 'studio@example.com', UPI_NAME: 'Test Studio' }, stdio: 'ignore' });
  const B = `http://127.0.0.1:${port}`;
  const call = async (path, body, headers = {}) => { const r = await fetch(B + path, { method: body != null ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...headers }, body: body != null ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined }); return [r.status, await r.json().catch(() => ({}))]; };
  const claim = async () => (await call('/api/hd-worker?op=claim', { worker: 'pc1' }, { authorization: 'Bearer test-secret-0123456789abcdef' }))[1].job;
  const sign = (o, p) => createHmac('sha256', SECRET).update(`${o}|${p}`).digest('hex');
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/hd-pay?op=config'); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    let [s, j] = await call('/api/hd-pay?op=config'); ok(j.on && j.online && j.contact.email === 'studio@example.com' && j.payee === 'Test Studio', 'config: online payment on, contact details for the policy pages');
    const [, o] = await call('/api/hd-order', { name: 'Ayesha', phone: '9876543210', manifest }); ok(o.price === 200 && o.pay_status === 'unpaid', 'with Razorpay only, an order must be paid first');
    [s, j] = await call(`/api/hd-status?id=${o.id}&t=${o.token}`); ok(j.rzp === true && !j.upi, 'its status offers online payment (no UPI ID set: no manual UPI)');
    [s, j] = await call('/api/hd-pay?op=rzp-order', { id: o.id, t: o.token }); const ro = j;
    ok(s === 200 && ro.key === KEY && ro.amount === 20000 && made[0]?.receipt === o.id, 'a Razorpay order is made for ₹200 (20000 paise), receipt = our order');
    ok(!(await claim()), 'not made before it is paid');
    [s, j] = await call('/api/hd-pay?op=rzp-verify', { id: o.id, t: o.token, razorpay_order_id: ro.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: 'ab'.repeat(32) }); ok(s === 400, 'a wrong signature is refused');
    [s, j] = await call('/api/hd-pay?op=rzp-verify', { id: o.id, t: o.token, razorpay_order_id: 'order_other', razorpay_payment_id: 'pay_1', razorpay_signature: sign('order_other', 'pay_1') }); ok(s === 400, 'a payment for another Razorpay order is refused');
    [s, j] = await call('/api/hd-pay?op=rzp-verify', { id: o.id, t: 'wrong', razorpay_order_id: ro.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: sign(ro.order_id, 'pay_1') }); ok(s === 404, 'without the order key nothing happens');
    [s, j] = await call('/api/hd-pay?op=rzp-verify', { id: o.id, t: o.token, razorpay_order_id: ro.order_id, razorpay_payment_id: 'pay_1', razorpay_signature: sign(ro.order_id, 'pay_1') });
    ok(s === 200 && j.pay_status === 'paid', 'the signed payment marks it paid');
    let job = await claim(); ok(job?.id === o.id, 'the PC makes it straight away');
    // the webhook backstop: the customer closed the page before the return
    const [, o2] = await call('/api/hd-order', { name: 'Imran', phone: '9876500000', manifest: { ...manifest, pace: 1.1 } });
    const [, ro2] = await call('/api/hd-pay?op=rzp-order', { id: o2.id, t: o2.token });
    const ev = (amount) => JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_2', order_id: ro2.order_id, amount } } } });
    [s, j] = await call('/api/hd-pay?op=rzp-hook', ev(20000), { 'x-razorpay-signature': 'ab'.repeat(32) }); ok(s === 400, 'webhook: a wrong signature is refused');
    [s, j] = await call('/api/hd-pay?op=rzp-hook', ev(100), { 'x-razorpay-signature': createHmac('sha256', HOOK).update(ev(100)).digest('hex') }); ok(s === 400, 'webhook: a different amount is refused');
    [s, j] = await call(`/api/hd-status?id=${o2.id}&t=${o2.token}`); ok(j.pay_status === 'unpaid', '…and the order stays unpaid');
    [s, j] = await call('/api/hd-pay?op=rzp-hook', ev(20000), { 'x-razorpay-signature': createHmac('sha256', HOOK).update(ev(20000)).digest('hex') }); ok(s === 200 && j.ok, 'webhook: the signed capture is accepted');
    [s, j] = await call(`/api/hd-status?id=${o2.id}&t=${o2.token}`); ok(j.pay_status === 'paid', '…and marks the order paid');
    [s, j] = await call('/api/hd-pay?op=rzp-hook', ev(20000), { 'x-razorpay-signature': createHmac('sha256', HOOK).update(ev(20000)).digest('hex') }); ok(s === 200, 'webhook: a repeat is harmless');
    // the admin sees how it was paid
    [s, j] = await call('/api/admin?op=login', { password: 'admin-pass-123456' }); const A = { authorization: 'Bearer ' + j.token };
    [s, j] = await call('/api/admin?op=summary', null, A); ok(j.orders.find((x) => x.id === o2.id)?.utr === 'rzp:pay_2', 'the admin sees the Razorpay payment id');
  } finally { srv.kill(); rz.close(); }
  return res;
}
