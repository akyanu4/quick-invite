// ───────────────────────────── export and sharing ─────────────────────────────
let EX = { fmt: 'png', override: false };

function openExport() {
  if (!S.scene) return;
  $$('.stepper li[data-step]').forEach((li) => li.classList.toggle('on', li.dataset.step === 'share'));
  EX.override = false;
  $('#export-result').innerHTML = '';
  $$('#m-export .fmt').forEach((b) => { b.classList.toggle('on', b.dataset.fmt === EX.fmt); b.onclick = () => { EX.fmt = b.dataset.fmt; $$('#m-export .fmt').forEach((x) => x.classList.toggle('on', x === b)); }; });
  $('#export-go').onclick = doExport;
  openModal('m-export');
  renderGate();
}

/** The invitation is only "complete" once its final layout has passed validation. */
function renderGate() {
  const r = validateScene(S.scene); S.report = r;
  const g = $('#export-gate');
  if (!r.critical.length) {
    g.innerHTML = `<div class="gate ok">${icon('shield', 18)} <b>Layout check passed · ${r.score}/100.</b> ${r.score < 90 ? 'There are a few suggestions in the Check tab.' : 'Spacing, contrast and readability look good.'}</div>`;
    $('#export-go').disabled = false;
    return;
  }
  g.innerHTML = `<div class="gate bad">${icon('alert', 18)} <b>${r.critical.length} problem${r.critical.length > 1 ? 's' : ''} must be fixed before sharing:</b><ul style="margin:6px 0 10px;padding-left:20px">${r.critical.map((i) => `<li>${esc(i.msg)}</li>`).join('')}</ul><button class="btn primary sm" id="gate-fix">${icon('wand', 16)}Fix automatically</button> <button class="btn ghost sm" id="gate-edit">Fix in editor</button></div>`;
  $('#export-go').disabled = !EX.override;
  $('#gate-fix').onclick = () => {
    const res = autoFix(S.scene); refresh();
    if (res.critical.length) { toast('Some problems need a manual change, for example a shorter message.', 'bad'); g.insertAdjacentHTML('beforeend', '<p class="note">Still blocked. <button class="btn ghost sm" id="gate-anyway">Export a draft anyway</button></p>'); $('#gate-anyway').onclick = () => { EX.override = true; $('#export-go').disabled = false; }; }
    else renderGate();
  };
  $('#gate-edit').onclick = () => { closeModal('m-export'); setTab('check'); };
}

function canvasBlob(cv, type, q) { return new Promise((res) => cv.toBlob(res, type, q)); }

async function doExport() {
  const s = S.scene, name = slug(sceneTitle(s));
  if (EX.fmt === 'mp4') { closeModal('m-export'); openVideo(); return; }
  const btn = $('#export-go'); btn.disabled = true; btn.textContent = 'Creating…';
  try {
    await document.fonts.ready;
    const { W, H } = FORMATS[s.format];
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    paint(cv.getContext('2d'), s, { scale: 1 });
    let blob, fname;
    if (EX.fmt === 'png') { blob = await canvasBlob(cv, 'image/png'); fname = name + '.png'; }
    else if (EX.fmt === 'jpg') { blob = await canvasBlob(cv, 'image/jpeg', 0.92); fname = name + '.jpg'; }
    else {
      // PDF at 2x for crisp print (5×7 in → 2160×3024)
      const k = 2, big = document.createElement('canvas'); big.width = W * k; big.height = H * k;
      paint(big.getContext('2d'), s, { scale: k });
      const jpg = new Uint8Array(await (await canvasBlob(big, 'image/jpeg', 0.94)).arrayBuffer());
      blob = makePdf(jpg, big.width, big.height, FORMATS[s.format].pdf); fname = name + '.pdf';
    }
    saveNow(true);
    showResult($('#export-result'), blob, fname, EX.fmt === 'pdf' ? 'pdf' : 'image');
  } catch (e) { console.error(e); toast('Export failed: ' + (e.message || e), 'bad'); }
  btn.disabled = false; btn.innerHTML = icon('download', 18) + 'Create file';
}

/** Minimal PDF: one page, one embedded JPEG, sized to the card. */
function makePdf(jpeg, iw, ih, [pw, ph]) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body, stream) => { offs[n] = len; put(`${n} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  const content = enc.encode(`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`);
  obj(5, `<< /Length ${content.length} >>`, content);
  const xref = len;
  put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

function inviteText(s) {
  const get = (r) => s.elements.filter((e) => e.role === r && !e.hidden).map((e) => e.text.replace(/\n/g, ' ')).join(' ');
  const lines = [get('heading'), get('names'), get('message'), [get('date'), get('time')].filter(Boolean).join(' · '), get('venue'), get('address'), get('note')].filter(Boolean);
  return lines.join('\n');
}

function showResult(out, blob, fname, kind, note = '') {
  if (V.blobUrl) URL.revokeObjectURL(V.blobUrl);
  const url = (V.blobUrl = URL.createObjectURL(blob));
  const file = new File([blob], fname, { type: blob.type });
  const canFiles = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  const size = blob.size > 1e6 ? (blob.size / 1e6).toFixed(1) + ' MB' : Math.round(blob.size / 1e3) + ' KB';
  out.innerHTML = `<div class="result">
    ${kind === 'video' ? `<video src="${url}" controls playsinline loop></video>` : kind === 'pdf' ? `<p class="note">${icon('check', 16)} PDF ready (${size}), sized ${S.scene.format === 'card' ? '5×7 inches for printing' : 'for phones'}.</p>` : `<img src="${url}" alt="Your invitation">`}
    <p class="muted" style="font-size:13px;margin:0">${esc(fname)} · ${size}${kind !== 'pdf' ? ' · If the download does not start, press and hold the picture or video to save it.' : ''}${note ? '<br>' + esc(note) : ''}</p>
    <div class="share-row">
      <button class="btn primary" data-s="dl">${icon('download', 18)}Download</button>
      <button class="btn ghost" data-s="wa">${icon('whatsapp', 18)}WhatsApp</button>
      <button class="btn ghost" data-s="ig">${icon('insta', 18)}Instagram</button>
      <button class="btn ghost" data-s="fb">${icon('fb', 18)}Facebook</button>
      <button class="btn ghost" data-s="more">${icon('share', 18)}More…</button>
      <button class="btn ghost" data-s="copy">${icon('copy', 18)}Copy wording</button>
    </div>
    <p class="note" style="margin:0">${canFiles ? 'WhatsApp, Instagram and Facebook open your phone\'s share sheet with the file attached; choose the app there.' : 'This browser cannot attach files to apps directly. Download the file, then attach it in WhatsApp, Instagram or Facebook. WhatsApp also opens with your invitation text.'}</p>
  </div>`;
  const shareFile = async (title) => {
    if (canFiles) { try { await navigator.share({ files: [file], title, text: sceneTitle(S.scene) }); return true; } catch (e) { if (e.name === 'AbortError') return true; } }
    return false;
  };
  $('[data-s=dl]', out).onclick = () => { if (!downloadBlob(blob, fname)) toast('Press and hold the picture to save it.'); };
  $('[data-s=wa]', out).onclick = async () => {
    if (await shareFile('WhatsApp')) return;
    downloadBlob(blob, fname);
    const a = document.createElement('a'); a.href = 'https://wa.me/?text=' + encodeURIComponent(inviteText(S.scene)); a.target = '_blank'; a.rel = 'noopener'; a.click();
    toast('File downloaded. Attach it in the WhatsApp chat that opened.');
  };
  for (const k of ['ig', 'fb', 'more']) $(`[data-s=${k}]`, out).onclick = async () => { if (!(await shareFile(k))) { downloadBlob(blob, fname); toast(k === 'more' ? 'Sharing is not available here; the file was downloaded.' : `File downloaded. Open ${k === 'ig' ? 'Instagram' : 'Facebook'} and post it from your gallery.`); } };
  $('[data-s=copy]', out).onclick = async () => { try { await navigator.clipboard.writeText(inviteText(S.scene)); toast('Invitation wording copied.'); } catch { toast('Copy is blocked here.', 'bad'); } };
  $$('.stepper li[data-step]').forEach((li) => li.classList.toggle('done', true));
}
