// ───────────────────────────── errors on customers' phones → the admin's Problems tab ─────────────────────────────
// At most 5 reports per visit, each message once; harmless browser noise is skipped. Off in the PC worker's render
// mode, where a failure is recorded on the order instead.
(() => {
  if (/[?&]render=1/.test(location.search)) return;
  const sent = new Set();
  const noise = /ResizeObserver loop|^Script error\.?$|Non-Error promise rejection|AbortError|The play\(\) request was interrupted|NotAllowedError: play\(\)/i;
  const report = (message, detail, where) => {
    message = String(message || '').slice(0, 300);
    if (!message || noise.test(message) || sent.has(message) || sent.size >= 5) return;
    sent.add(message);
    const body = JSON.stringify({ message, detail: `${String(detail || '').slice(0, 1200)}\n\npage: ${location.hash || '#home'} · ${navigator.userAgent}`, where: String(where || '').slice(0, 160) });
    try { fetch('/api/problems', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {}); } catch {}
  };
  window.addEventListener('error', (e) => { if (e.error || e.message) report(e.message || e.error?.message, e.error?.stack, `${(e.filename || '').split('/').pop()}:${e.lineno || ''}`); });
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; report(r?.message || String(r), r?.stack, 'promise'); });
  window.qiReportProblem = report;
})();
