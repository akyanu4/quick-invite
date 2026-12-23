// Cloudflare R2 (S3-compatible) without any extra package: every request is a short-lived presigned URL (AWS
// Signature V4, region "auto"). Needs, in Vercel:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL (the bucket's public https address)
// R2_ENDPOINT is only set by the tests (a stand-in R2).
import { createHash, createHmac } from 'node:crypto';

const need = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL'];
export function r2Config() {
  if (!need.every((k) => (process.env[k] || '').trim())) return null;
  const e = (k) => process.env[k].trim();
  return { key: e('R2_ACCESS_KEY_ID'), secret: e('R2_SECRET_ACCESS_KEY'), bucket: e('R2_BUCKET'), base: e('R2_PUBLIC_URL').replace(/\/+$/, ''),
    endpoint: (process.env.R2_ENDPOINT || `https://${e('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`).replace(/\/+$/, '') };
}
export const r2Ready = () => !!r2Config();

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();

/** A presigned URL for one request on the bucket (key '' = the bucket itself, e.g. for listing). */
export function presign(method, key, { query = {}, expires = 600, now = new Date() } = {}) {
  const c = r2Config(); if (!c) throw new Error('R2 is not set up in Vercel (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL).');
  const u = new URL(c.endpoint);
  const path = `${u.pathname.replace(/\/+$/, '')}/${enc(c.bucket)}/${key ? key.split('/').map(enc).join('/') : ''}`;
  const amz = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), day = amz.slice(0, 8), scope = `${day}/auto/s3/aws4_request`;
  const qs = { ...query, 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${c.key}/${scope}`, 'X-Amz-Date': amz, 'X-Amz-Expires': String(expires), 'X-Amz-SignedHeaders': 'host' };
  const cq = Object.keys(qs).sort().map((k) => `${enc(k)}=${enc(String(qs[k]))}`).join('&');
  const canonical = [method, path, cq, `host:${u.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const sts = ['AWS4-HMAC-SHA256', amz, scope, createHash('sha256').update(canonical).digest('hex')].join('\n');
  const kSign = hmac(hmac(hmac(hmac('AWS4' + c.secret, day), 'auto'), 's3'), 'aws4_request');
  return `${u.protocol}//${u.host}${path}?${cq}&X-Amz-Signature=${hmac(kSign, sts).toString('hex')}`;
}

/** The public address of a key, and back (null when the link is not in this bucket). */
export const r2Url = (key) => `${r2Config().base}/${key.split('/').map(enc).join('/')}`;
export function r2Key(url) {
  const c = r2Config(); const s = String(url || '').split('?')[0];
  if (!c || !s.startsWith(c.base + '/')) return null;
  try { return s.slice(c.base.length + 1).split('/').map(decodeURIComponent).join('/'); } catch { return null; }
}

const xml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** Every object under a prefix: { key, bytes, created_at }. */
export async function r2List(prefix, { maxPages = 20 } = {}) {
  const out = []; let token = '';
  for (let page = 0; page < maxPages; page++) {
    const r = await fetch(presign('GET', '', { query: { 'list-type': '2', prefix, 'max-keys': '1000', ...(token ? { 'continuation-token': token } : {}) } }), { signal: AbortSignal.timeout(20000) });
    const t = await r.text(); if (!r.ok) throw new Error(`R2 answered ${r.status}: ${(/<Message>([^<]*)/.exec(t) || [])[1] || r.statusText}`);
    for (const m of t.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const g = (n) => xml((new RegExp(`<${n}>([^<]*)</${n}>`).exec(m[1]) || [])[1] || '');
      out.push({ key: g('Key'), bytes: +g('Size') || 0, created_at: g('LastModified') });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(t) ? xml((/<NextContinuationToken>([^<]*)/.exec(t) || [])[1] || '') : '';
    if (!token) return out;
  }
  return Object.assign(out, { partial: true });
}
export async function r2Delete(key) {
  const r = await fetch(presign('DELETE', key), { method: 'DELETE', signal: AbortSignal.timeout(20000) });
  if (!r.ok && r.status !== 404) throw new Error(`R2 delete answered ${r.status}`);
}
/** Size and type of one object, or null when it is not there. */
export async function r2Head(key) {
  const r = await fetch(presign('HEAD', key), { method: 'HEAD', signal: AbortSignal.timeout(15000) });
  return r.ok ? { bytes: +r.headers.get('content-length') || 0, type: r.headers.get('content-type') || '' } : null;
}
