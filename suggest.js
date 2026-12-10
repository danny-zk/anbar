// ===== جستجوی هوشمند هنگام تایپ (suggest.js) — بعد از bulk.js و branch.js لود می‌شود =====
Object.assign(I.fa, { sgStock:'موجود {n} · {s}', sgNone:'در انبار نیست', sgModel:'مدل (بارکد کامل ثبت نشده)' });
Object.assign(I.en, { sgStock:'In stock {n} · {s}', sgNone:'Not in stock', sgModel:'Model (no full barcode yet)' });

const sgStyle = document.createElement('style');
sgStyle.textContent = `.sug{margin-top:8px;border:1px solid var(--edge);border-radius:14px;overflow:hidden;background:rgba(0,0,0,.5);animation:rise .2s both}
.sg{display:flex;align-items:center;gap:10px;padding:9px 12px;border-bottom:1px solid rgba(255,255,255,.08);cursor:pointer;font-size:13px}.sg:last-child{border:0}.sg:active{background:rgba(var(--rgb),.18)}
.sg .nm{flex:1}.sg mark{background:rgba(var(--rgb),.45);color:var(--ink);border-radius:3px;padding:0 1px}.sg .meta{color:var(--mute);font-size:12px;text-align:end;max-width:40%}
.sgadd{flex:none;width:38px;height:38px;border-radius:12px;border:0;background:linear-gradient(135deg,var(--brand),var(--brand2));color:var(--on);font-size:24px;line-height:1;cursor:pointer;box-shadow:0 0 14px var(--glow)}`;
document.head.appendChild(sgStyle);

const sgRank = (c, q) => c.startsWith(q) ? 0 : c.endsWith(q) ? 1 : 2;
async function findSug(q){
  const items = new Map();
  const put = (code, kind, n, shelves) => { if (!items.has(code)) items.set(code, { code, kind, n:0, shelves:[] }); const it = items.get(code); it.n += n; shelves.forEach(s => { if (!it.shelves.includes(s)) it.shelves.push(s); }); };
  if (/^\d+$/.test(q)) {   // عدد: هر جای بارکد (مثلاً ۴ رقم آخر آرتیکل) پیدا می‌شود
    const r = await db.rpc('suggest', { q, lim:8 });
    if (!r.error) (r.data || []).forEach(x => put(x.barcode, 'bc', +x.in_stock, x.shelves ? x.shelves.split(', ') : []));
    else { const f = await db.from('units').select('barcode,shelf,status').like('barcode', '%' + q + '%').limit(400);
      (f.data || []).forEach(x => put(x.barcode, 'bc', x.status === 'in_stock' ? 1 : 0, x.status === 'in_stock' ? [x.shelf] : [])); }
    const p = await db.from('products').select('code').like('code', '%' + q + '%').limit(8);
    (p.data || []).forEach(x => { if (!items.has(x.code)) put(x.code, x.code.length >= 12 ? 'bc' : 'model', 0, []); });
  } else {   // متن: بر اساس نام کالا
    const p = await db.from('products').select('code').ilike('name', '%' + q + '%').limit(8), codes = (p.data || []).map(x => x.code);
    const full = codes.filter(c => c.length >= 12), mods = codes.filter(c => c.length < 12).map(c => c.padStart(8, '0')), qs = [];
    if (full.length) qs.push(db.from('units').select('barcode,shelf').eq('status', 'in_stock').in('barcode', full));
    if (mods.length) qs.push(db.from('units').select('barcode,shelf').eq('status', 'in_stock').in('model', mods));
    (await Promise.all(qs)).forEach(r => (r.data || []).forEach(x => put(x.barcode, 'bc', 1, [x.shelf])));
    full.forEach(c => put(c, 'bc', 0, [])); mods.forEach(m => { if (![...items.keys()].some(k => k.startsWith(m))) put(m, 'model', 0, []); });
  }
  const num = /^\d+$/.test(q);
  return [...items.values()].sort((a, b) => (num ? sgRank(a.code, q) - sgRank(b.code, q) : 0) || b.n - a.n).slice(0, 8);
}
function drawSug(box, items, q, canAdd){
  if (!items.length) { box.hidden = true; box.innerHTML = ''; return; }
  const hl = c => /^\d+$/.test(q) ? c.replace(q, `<mark>${q}</mark>`) : c;
  box.innerHTML = items.map(i => `<div class="sg" data-c="${i.code}"><span class="nm">${nameOf(i.code) ? `<span>${esc(nameOf(i.code))}</span>` : ''}<small class="bc">${hl(i.code)}</small></span>` +
    `<span class="meta">${i.kind === 'model' ? t('sgModel') : i.n ? t('sgStock', { n:i.n, s:i.shelves.join('، ') }) : t('sgNone')}</span>` +
    (canAdd && i.kind === 'bc' ? `<button class="sgadd" data-c="${i.code}" aria-label="+">+</button>` : '') + `</div>`).join('');
  box.hidden = false;
}

// --- کادر اصلی تایپ دستی (ورود به قفسه، جستجو، ...) ---
let sgN = 0, sgT;
const sug = document.createElement('div'); sug.className = 'sug'; sug.id = 'sug'; sug.hidden = true; $('f').insertAdjacentElement('afterend', sug);
function runSug(){
  clearTimeout(sgT); const q = $('s').value.trim();
  if (!(/^\d{3,11}$/.test(q) || (/\D/.test(q) && q.length >= 2 && !validShelf(q)))) { sug.hidden = true; return; }
  sgT = setTimeout(async () => { const n = ++sgN, items = await findSug(q); if (n === sgN && $('s').value.trim() === q) drawSug(sug, items, q, mode === 'in'); }, 220);
}
$('s').addEventListener('input', runSug);
$('f').addEventListener('submit', () => { sgN++; sug.hidden = true; });
$('tabs').addEventListener('click', () => { sug.hidden = true; });
sug.onclick = async e => {
  const row = e.target.closest('.sg'); if (!row) return; const code = row.dataset.c;
  if (e.target.closest('.sgadd')) { await handle(code); runSug(); return; }          // «+» = ثبت در قفسه‌ی فعلی
  sug.hidden = true;
  if (mode === 'in') { $('s').value = code; $('s').focus(); } else { $('s').value = ''; await handle(code); }
};

// --- جستجوی گروهی: پیشنهاد برای کلمه‌ی در حال تایپ ---
if ($('lkText')) {
  const lk = document.createElement('div'); lk.className = 'sug'; lk.id = 'lksug'; lk.hidden = true; $('lkText').insertAdjacentElement('afterend', lk);
  let lkn = 0, lkt; const tokRe = /[^\s,;،]*$/;
  $('lkText').addEventListener('input', () => {
    clearTimeout(lkt); const ta = $('lkText'), tok = faDigits(ta.value.slice(0, ta.selectionStart)).match(tokRe)[0];
    if (!/^\d{3,11}$/.test(tok)) { lk.hidden = true; return; }
    lkt = setTimeout(async () => { const n = ++lkn, items = await findSug(tok); if (n === lkn) drawSug(lk, items, tok, false); }, 220);
  });
  lk.onclick = e => {
    const row = e.target.closest('.sg'); if (!row) return; const ta = $('lkText'), pos = ta.selectionStart;
    ta.value = ta.value.slice(0, pos).replace(tokRe, '') + row.dataset.c + '\n' + ta.value.slice(pos); lk.hidden = true; ta.focus();
  };
}
applyLang();
