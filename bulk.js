// ===== جستجوی گروهی بارکد + حذف (bulk.js) — بعد از core.js و undo.js لود می‌شود =====
Object.assign(I.fa, { tLook:'جستجوی گروهی', lkTitle:'چند بارکد را یک‌جا بگذارید (هر بارکد در یک خط، یا با فاصله/ویرگول جدا)', lkPh:'مثلاً ستون بارکد را از اکسل کپی و اینجا Paste کنید',
  lkGo:'پیدا کن', lkFile:'خواندن از فایل اکسل', lkClear:'پاک کردن', lkSort:'مرتب‌سازی بر اساس قفسه', lkSortIn:'ترتیب ورودی', lkXl:'دانلود نتیجه (اکسل)',
  lkOk:'موجود', lkModel:'فقط همین مدل', lkNo:'موجود نیست', lkBad:'نامعتبر', lkWorking:'در حال جستجو...', lkStatus:'نتیجه',
  lkDelQ:'همه‌ی {n} واحد این بارکد (در همه‌ی قفسه‌ها) برای همیشه حذف شود؟' });
Object.assign(I.en, { tLook:'Bulk find', lkTitle:'Paste many barcodes (one per line, or separated by space/comma)', lkPh:'e.g. copy the barcode column from Excel and paste here',
  lkGo:'Find', lkFile:'Read from Excel file', lkClear:'Clear', lkSort:'Sort by shelf', lkSortIn:'Input order', lkXl:'Download result (Excel)',
  lkOk:'In stock', lkModel:'Same model only', lkNo:'Not in stock', lkBad:'Invalid', lkWorking:'Searching...', lkStatus:'Result',
  lkDelQ:'Permanently delete all {n} unit(s) of this barcode (all shelves)?' });

// دکمه‌های فروش/انتقال در تب قفسه‌ها پنهان می‌شوند (فقط حذف و +۱ می‌ماند)

const lookBox = document.createElement('div');
lookBox.className = 'panel'; lookBox.id = 'lookbox'; lookBox.hidden = true;
lookBox.innerHTML = `<h2 data-i="lkTitle"></h2><textarea id="lkText" data-ip="lkPh" rows="6"></textarea>
  <div class="btnrow"><button class="gobtn" id="lkGo" data-i="lkGo"></button><button class="gobtn alt" id="lkFile" data-i="lkFile"></button><button class="gobtn alt" id="lkClear" data-i="lkClear"></button></div><div id="lkOut"></div>`;
$('countbox').insertAdjacentElement('beforebegin', lookBox);
const lkFileIn = document.createElement('input'); lkFileIn.type = 'file'; lkFileIn.accept = '.xlsx,.xls,.csv'; lkFileIn.hidden = true; document.body.appendChild(lkFileIn);
const lkStyle = document.createElement('style');
lkStyle.textContent = `#lkText{width:100%;box-sizing:border-box;font-weight:600;font-size:16px;font-family:inherit;direction:ltr;padding:12px;background:rgba(0,0,0,.45);color:var(--ink);border:1px solid rgba(var(--rgb),.7);border-radius:14px;resize:vertical;min-height:110px}
#lkText:focus{outline:none;box-shadow:0 0 0 3px rgba(var(--rgb),.4),0 0 22px var(--glow)}
.lk{padding:10px 0;border-bottom:1px solid rgba(255,255,255,.08);animation:rise .3s both}.lk .top{display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:13px}.lk .top .nm{flex:1}
.locs{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.loc{padding:5px 12px;border-radius:99px;border:1px solid rgba(var(--rgb),.7);background:rgba(var(--rgb),.14);font-size:14px;cursor:pointer;font-family:inherit;color:var(--ink)}
.loc b{color:var(--brand)}.st-ok{color:#3ddc97}.st-mid{color:#f0a030}.st-no{color:#ff6b6b}.st-bad{color:var(--mute)}
.acts [data-a="sale"],.acts [data-a="floor"]{display:none}`;
document.head.appendChild(lkStyle);

// فقط چهار تب می‌ماند: ورود به قفسه، جستجو، قفسه‌ها، جستجوی گروهی
const lkTab = document.createElement('button'); lkTab.dataset.m = 'lookup'; lkTab.setAttribute('data-i', 'tLook'); lkTab.textContent = t('tLook');
$('tabs').querySelector('[data-m="shelves"]').insertAdjacentElement('afterend', lkTab);
['out', 'count', 'del'].forEach(m => { const b = $('tabs').querySelector(`[data-m="${m}"]`); if (b) b.remove(); });
const _setMode = setMode;
setMode = function (m) { _setMode(m); const on = m === 'lookup'; $('lookbox').hidden = !on; if (on) { $('scanpanel').hidden = true; renderLook(); } };

const faDigits = s => s.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const lkVariants = c => (c.length >= 11 && c.length <= 12) ? [c, c.padStart(13, '0')] : [c];   // اگر اکسل صفر اول را خورده باشد
const lkModel = c => lkVariants(c).slice(-1)[0].slice(0, 8);
const lkLocs = o => Object.entries(o).map(([shelf, n]) => ({ shelf, n })).sort((a, b) => ALL.indexOf(a.shelf) - ALL.indexOf(b.shelf));
const lkTotal = r => r ? r.locs.reduce((a, l) => a + l.n, 0) : 0;
let lastRes = [], lkSorted = false;

async function fetchIn(col, vals){
  let all = [];
  for (let i = 0; i < vals.length; i += 80) {
    const chunk = vals.slice(i, i + 80); let from = 0;
    while (true) {
      const { data, error } = await db.from('units').select('barcode,model,shelf').eq('status', 'in_stock').in(col, chunk).order('id').range(from, from + 999);
      if (error) throw error;
      all = all.concat(data); if (data.length < 1000) break; from += 1000;
    }
  }
  return all;
}
async function runLook(){
  const out = $('lkOut'), raw = faDigits($('lkText').value).split(/[\s,;،]+/).filter(Boolean);
  if (!raw.length) { lastRes = []; out.innerHTML = ''; return; }
  out.innerHTML = `<p class="mute">${t('lkWorking')}</p>`;
  const codes = [...new Set(raw)], okc = c => /^\d{8,14}$/.test(c), valid = codes.filter(okc);
  try {
    const rows = await fetchIn('barcode', [...new Set(valid.flatMap(lkVariants))]), by = {};
    rows.forEach(r => { by[r.barcode] = by[r.barcode] || {}; by[r.barcode][r.shelf] = (by[r.barcode][r.shelf] || 0) + 1; });
    const needM = [...new Set(valid.filter(c => !lkVariants(c).some(v => by[v])).map(lkModel))];
    const mrows = needM.length ? await fetchIn('model', needM) : [], byM = {};
    mrows.forEach(r => { byM[r.model] = byM[r.model] || {}; byM[r.model][r.shelf] = (byM[r.model][r.shelf] || 0) + 1; });
    lastRes = codes.map(c => {
      if (!okc(c)) return { code:c, kind:'bad', locs:[] };
      const hb = lkVariants(c).find(v => by[v]);
      if (hb) return { code:hb, kind:'ok', locs:lkLocs(by[hb]) };
      const lm = byM[lkModel(c)];
      return lm ? { code:c, kind:'mid', locs:lkLocs(lm) } : { code:c, kind:'no', locs:[] };
    });
    renderLook();
  } catch (e) { out.textContent = t('errPre') + e.message; }
}
function renderLook(){
  const out = $('lkOut'); if (!lastRes.length) { out.innerHTML = ''; return; }
  const n = k => lastRes.filter(r => r.kind === k).length, rank = r => r.locs.length ? ALL.indexOf(r.locs[0].shelf) : 999;
  const list = [...lastRes]; if (lkSorted) list.sort((a, b) => rank(a) - rank(b));
  out.innerHTML = `<div class="sumrow" style="margin-top:12px"><span class="st-ok">${t('lkOk')}: ${n('ok')}</span><span class="st-mid">${t('lkModel')}: ${n('mid')}</span><span class="st-no">${t('lkNo')}: ${n('no')}</span><span class="st-bad">${t('lkBad')}: ${n('bad')}</span></div>` +
    `<div class="btnrow"><button class="gobtn alt" id="lkSort">${t(lkSorted ? 'lkSortIn' : 'lkSort')}</button><button class="gobtn alt" id="lkXl">${t('lkXl')}</button></div>` +
    list.map(r => `<div class="lk"><div class="top">${r.kind === 'ok' ? ck('a:' + r.code) : ''}${nmh(r.code)}<span class="st-${r.kind}">${t({ ok:'lkOk', mid:'lkModel', no:'lkNo', bad:'lkBad' }[r.kind])}</span>` +
      (r.kind === 'ok' ? `<button class="del" data-b="${r.code}" aria-label="x">${TRASH}</button>` : '') + `</div>` +
      (r.locs.length ? `<div class="locs">${r.locs.map(l => `<button class="loc" data-s="${l.shelf}">${l.shelf} <b>×${l.n}</b></button>`).join('')}</div>` : '') + `</div>`).join('');
  $('lkSort').onclick = () => { lkSorted = !lkSorted; renderLook(); };
  $('lkXl').onclick = exportLook;
}
function exportLook(){
  const rows = [];
  lastRes.forEach(r => { const base = { [t('hBarcode')]:r.code, [t('hName')]:nameOf(r.code), [t('lkStatus')]:t({ ok:'lkOk', mid:'lkModel', no:'lkNo', bad:'lkBad' }[r.kind]) };
    if (r.locs.length) r.locs.forEach(l => rows.push({ ...base, [t('hShelf')]:l.shelf, [t('hQty')]:l.n })); else rows.push({ ...base, [t('hShelf')]:'', [t('hQty')]:0 }); });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), t('tLook'));
  wb.Workbook = { Views:[{ RTL:S.lang === 'fa' }] };
  XLSX.writeFile(wb, 'find-' + new Date().toISOString().slice(0, 10) + '.xlsx');
}
$('lkGo').onclick = runLook;
$('lkClear').onclick = () => { $('lkText').value = ''; lastRes = []; $('lkOut').innerHTML = ''; };
$('lkFile').onclick = () => lkFileIn.click();
lkFileIn.onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  try {
    const rows = await readRows(f); let ci = 0, hi = -1;
    for (let i = 0; i < Math.min(rows.length, 15); i++) { const j = rows[i].map(cell).findIndex(x => /بارکد|barcode/i.test(x)); if (j > -1) { ci = j; hi = i; break; } }
    $('lkText').value = rows.slice(hi + 1).map(r => cell(r[ci] ?? '')).filter(Boolean).join('\n'); runLook();
  } catch (err) { $('lkOut').textContent = t('impFail') + err.message; }
};
$('lkOut').onclick = async e => {
  const d = e.target.closest('.del');
  if (d) {   // حذف همه‌ی واحدهای موجود این بارکد (در همه‌ی قفسه‌ها)
    const n = lkTotal(lastRes.find(x => x.code === d.dataset.b));
    if (await delRows(db.from('units').delete().eq('barcode', d.dataset.b).eq('status', 'in_stock'), t('lkDelQ', { n }))) { loadRecent(); runLook(); }
    return;
  }
  const l = e.target.closest('.loc'); if (l) { selShelf = l.dataset.s; setMode('shelves'); }
};

// حذف گروهی (نوار پایین) — علاوه بر ردیف و قفسه، «همه‌ی واحدهای یک بارکد» را هم پوشش می‌دهد
$('bulkDel').onclick = async () => {
  const keys = [...sel], ids = keys.filter(k => k[0] === 'u').map(k => +k.slice(2)),
    grp = keys.filter(k => k[0] === 'b').map(k => k.slice(2).split('@')), all = keys.filter(k => k[0] === 'a').map(k => k.slice(2));
  let n = ids.length;
  grp.forEach(([b, s]) => { n += (shelfData[s] && shelfData[s][b]) || 0; });
  all.forEach(b => { n += lkTotal(lastRes.find(x => x.code === b)); });
  if (!keys.length || !confirm(t('bulkQ', { n:n || keys.length }))) return;
  let done = 0;
  try {
    if (ids.length) { const { data, error } = await db.from('units').delete().in('id', ids).select('id'); if (error) throw error; done += data.length; }
    for (const [b, s] of grp) { const { data, error } = await db.from('units').delete().eq('barcode', b).eq('shelf', s).eq('status', 'in_stock').select('id'); if (error) throw error; done += data.length; }
    for (const b of all) { const { data, error } = await db.from('units').delete().eq('barcode', b).eq('status', 'in_stock').select('id'); if (error) throw error; done += data.length; }
  } catch (e) { return msg('err', t('errPre') + e.message); }
  if (!done) return msg('err', t('delDenied'));
  sel.clear(); renderBulk(); msg('ok', t('delDone', { n:done })); loadRecent();
  if (mode === 'shelves') loadShelves(); if (mode === 'del' && delBarcode) showDel(delBarcode); if (mode === 'lookup') runLook();
};
applyLang();
