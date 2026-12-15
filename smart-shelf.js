// ===== آدرس‌دهی خودکار با تایید (smart-shelf.js) — آخرین فایل لود شود =====
(function () {
  'use strict';

  // ---------- تنظیمات ----------
  const ZONES = { men: { from: 'A', to: 'D', fa: 'مردانه' }, women: { from: 'E', to: 'H', fa: 'زنانه' } };
  const LS = { full: 'anbar_full', auto: 'anbar_auto', pend: 'anbar_pending_', cap: 'anbar_cap', pn: 'anbar_pnames_', shop: 'anbar_shop_' };
  const PAGE = 30; // تعداد ردیفی که در هر قفسه یک‌جا رسم می‌شود
  const TYPE_FA = { top: 'بالاتنه', bottom: 'پایین‌تنه' };
  const WHY = { model: 'همان مدل', cat: 'هم‌دسته', empty: 'قفسه‌ی خالی', type: 'هم‌نوع',
    unknown: 'جنسیت/دسته نامشخص', nozone: 'محدوده ندارد', nospace: 'جای خالی نیست', manual: 'دستی' };

  const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const json = (k) => { try { return JSON.parse(read(k, '[]')) || []; } catch (e) { return []; } };
  const capN = () => Math.max(0, parseInt(read(LS.cap, '20')) || 0);
  const autoOn = () => read(LS.auto, '1') !== '0';

  // ---------- طبقه‌بندی از روی نام کالا ----------
  const flat = s => String(s || '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\-_]+/g, ' ').toLowerCase();
  const CATS = [
    [/شلوار\s*جین|جین|jean|denim/, 'jeans', 'bottom', 'شلوار جین'],
    [/شلوارک|short/, 'shorts', 'bottom', 'شلوارک'],
    [/دامن|skirt/, 'skirt', 'bottom', 'دامن'],
    [/ساپورت|لگ(?=\s|$)|legging/, 'leggings', 'bottom', 'ساپورت'],
    [/شلوار|pant|trouser|jogger|اسلک/, 'pants', 'bottom', 'شلوار'],
    [/هودی|سویشرت|hood|sweat/, 'hoodie', 'top', 'سویشرت'],
    [/تی\s?شرت|t\s?shirt|\btee\b/, 'tshirt', 'top', 'تی‌شرت'],
    [/پولو|polo/, 'polo', 'top', 'پولوشرت'],
    [/تاپ|کراپ|\btop\b|crop/, 'top', 'top', 'تاپ'],
    [/بلوز|شومیز|blouse/, 'blouse', 'top', 'بلوز و شومیز'],
    [/پیراهن|shirt/, 'shirt', 'top', 'پیراهن'],
    [/پلیور|ژاکت|بافت|sweater|cardigan|knit/, 'knit', 'top', 'بافت'],
    [/(?:^|\s)کت(?:\s|$)|کاپشن|پالتو|بارانی|jacket|coat|blazer/, 'jacket', 'top', 'کت و ژاکت'],
    [/مانتو|تونیک|سارافون|tunic/, 'tunic', 'top', 'مانتو و تونیک']
  ];
  const RE_W = /زنانه|خانم|بانوان|دخترانه|women|woman|ladies|lady|female/;
  const RE_M = /مردانه|آقایان|آقا|پسرانه|\bmen\b|\bman\b|\bmale\b/;
  const RE_WI = /دامن|تاپ|کراپ|سارافون|شومیز|تونیک|مانتو|ساپورت|blouse|skirt/;
  const cache = new Map(), NONE = Object.freeze({ gender: '', cat: '', type: '', label: '', key: '|?' });
  function classify(barcode) {
    const raw = nameOf(barcode);
    if (!raw) return NONE;
    let r = cache.get(raw);
    if (r) return r;
    const n = flat(raw), hit = CATS.find(c => c[0].test(n)), w = RE_W.test(n), m = RE_M.test(n);
    let gender = w && !m ? 'women' : m && !w ? 'men' : '';
    if (!gender && !(w && m) && RE_WI.test(n)) gender = 'women';
    r = { gender, cat: hit ? hit[1] : '', type: hit ? hit[2] : '', label: hit ? hit[3] : '', key: gender + '|' + (hit ? hit[1] : '?') };
    cache.set(raw, r);
    return r;
  }

  // ---------- وضعیت ----------
  let base = null, baseT = 0, loading = null, loaded = false;
  let pend = [], shop = [], stash = new Map();
  let query = '', picking = '', committing = false;
  const openState = new Map(), limits = new Map();
  const full = new Set(json(LS.full));
  const saveFull = () => write(LS.full, JSON.stringify([...full]));

  let saveT = null;
  function savePendNow() {
    clearTimeout(saveT);
    if (!loaded) return;
    write(LS.shop + email, JSON.stringify(shop));
    write(LS.pend + email, JSON.stringify(pend));
    write(LS.pn + email, JSON.stringify([...stash]));
  }
  const savePend = () => { clearTimeout(saveT); saveT = setTimeout(savePendNow, 250); };
  window.addEventListener('pagehide', savePendNow);
  const setName = (code, name) => { stash.set(code, name); names[z0(code)] = name; };

  function add(st, b, shelf, n) {
    if (!st || !shelf) return;
    const c = classify(b), s = st.sh[shelf] || (st.sh[shelf] = { n: 0, g: {}, t: {} });
    s.n += n;
    s.g[c.key] = Math.max(0, (s.g[c.key] || 0) + n);
    if (c.type) s.t[c.type] = Math.max(0, (s.t[c.type] || 0) + n);
    const m = String(b).slice(0, 8), mm = st.model[m] || (st.model[m] = {});
    mm[shelf] = Math.max(0, (mm[shelf] || 0) + n);
  }

  async function fetchRows() {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from('stock_summary').select('shelf,barcode,n')
        .order('shelf').order('barcode').range(from, from + 999);
      if (error) { console.warn('[smart-shelf] stock_summary:', error.message); return stockAll(); }
      all.push(...data);
      if (data.length < 1000) return all;
    }
  }
  // فقط یک بارگذاری همزمان
  function loadBase() {
    if (base && Date.now() - baseT < 60000) return Promise.resolve();
    if (!loading) loading = fetchRows().then(rows => {
      const st = { sh: {}, model: {} };
      rows.forEach(r => add(st, String(r.barcode), r.shelf, +r.n || 1));
      pend.forEach(p => add(st, p.b, p.shelf, p.q));
      base = st; baseT = Date.now();
    }).finally(() => { loading = null; });
    return loading;
  }

  // ---------- پیشنهاد قفسه ----------
  function zoneShelves(g) {
    const z = ZONES[g]; if (!z) return [];
    return ALL.filter(x => { const l = String(SHGRP[x] || x[0]).toUpperCase(); return l >= z.from && l <= z.to; });
  }
  function kindOf(s) {
    if (!s || s.n <= 0) return '';
    const t1 = s.t.top || 0, b = s.t.bottom || 0;
    return t1 && !b ? 'top' : b && !t1 ? 'bottom' : t1 || b ? 'mixed' : 'other';
  }
  function suggest(c, barcode) {
    const st = base || { sh: {}, model: {} };
    const at = st.model[String(barcode).slice(0, 8)];
    if (at) {
      const best = Object.entries(at).filter(([s, n]) => n > 0 && !full.has(s)).sort((a, b) => b[1] - a[1])[0];
      if (best) return { shelf: best[0], why: 'model' };
    }
    if (!c.gender) return { shelf: '', why: 'unknown' };
    const zone = zoneShelves(c.gender); if (!zone.length) return { shelf: '', why: 'nozone' };
    const cap = capN(), count = x => (st.sh[x] && st.sh[x].n) || 0;
    const open = zone.filter(x => !full.has(x) && !(cap && count(x) >= cap));
    const share = x => ((st.sh[x] && st.sh[x].g[c.key]) || 0) / Math.max(1, count(x));
    const same = open.filter(x => share(x) >= .5).sort((a, b) => share(b) - share(a));
    if (same.length) return { shelf: same[0], why: 'cat' };
    const empty = open.filter(x => !count(x));
    if (empty.length) return { shelf: c.type === 'bottom' ? empty[empty.length - 1] : empty[0], why: 'empty' };
    if (c.type) {
      const same2 = open.filter(x => kindOf(st.sh[x]) === c.type).sort((a, b) => count(a) - count(b));
      if (same2.length) return { shelf: same2[0], why: 'type' };
    }
    return { shelf: '', why: 'nospace' };
  }

  function reassign(it, shelf, why, manual) {
    add(base, it.b, it.shelf, -it.q);
    it.shelf = shelf; it.why = why; it.manual = !!manual;
    add(base, it.b, shelf, it.q);
  }
  function resuggest(shelf) {
    const items = pend.filter(p => p.shelf === shelf && !p.manual);
    items.forEach(p => reassign(p, '', p.why, false));
    items.forEach(p => { const sg = suggest(classify(p.b), p.b); reassign(p, sg.shelf, sg.why, false); });
  }
  function enqueue(code, q) {
    let it = pend.find(p => p.b === code);
    if (it) { it.q += q; add(base, code, it.shelf, q); return it; }
    const sg = suggest(classify(code), code);
    it = { b: code, q, shelf: '', why: sg.why, manual: false }; pend.push(it);
    reassign(it, sg.shelf, sg.why, false);
    return it;
  }

  async function queueItem(code) {
    ensureLoaded();
    if (!base) { try { await loadBase(); } catch (e) { return msg('err', t('errPre') + e.message); } }
    else loadBase().catch(() => {}); // تازه‌سازی در پس‌زمینه
    const it = enqueue(code, 1);
    savePend(); render();
    const nm = nameOf(code) || code;
    it.shelf ? msg('ok', `${nm} ← پیشنهاد: قفسه ${it.shelf} (هنوز ثبت نشده)`) : msg('err', `${nm}: قفسه‌ای پیشنهاد نشد، دستی انتخاب کنید`);
  }

  async function commit() {
    if (committing) return;
    const items = pend.filter(p => p.shelf && validShelf(p.shelf)).map(p => ({ p, b: p.b, q: p.q, shelf: p.shelf }));
    if (!items.length) return;
    const n = items.reduce((a, x) => a + x.q, 0), k = new Set(items.map(x => x.shelf)).size;
    if (!confirm(`${n} عدد در ${k} قفسه در انبار ثبت شود؟`)) return;
    committing = true; render();
    let done = 0, i = 0;
    try {
      while (i < items.length) {
        const batch = []; let cnt = 0;
        while (i < items.length && (!cnt || cnt + items[i].q <= 500)) { cnt += items[i].q; batch.push(items[i++]); }
        const arr = [];
        batch.forEach(x => { for (let j = 0; j < x.q; j++) arr.push({ barcode: x.b, shelf: x.shelf }); });
        const { data, error } = await db.from('units').insert(arr).select('id');
        if (error) throw error;
        done += arr.length;
        batch.forEach(x => { x.p.q -= x.q; const at = pend.indexOf(x.p); if (x.p.q <= 0 && at > -1) pend.splice(at, 1); });
        savePendNow();
        if (typeof pushUndo === 'function' && data) {
          const ids = data.map(r => r.id);
          pushUndo(`ثبت ${arr.length} عدد (آدرس‌دهی خودکار)`, async () => { const r = await db.from('units').delete().in('id', ids); if (r.error) throw r.error; });
        }
      }
      msg('ok', `${done} عدد در انبار ثبت شد`);
      if (!pend.length && stash.size) await saveNames();
    } catch (e) { msg('err', `${t('errPre')}${e.message} (${done} عدد ثبت شده بود)`); }
    committing = false; render(); loadRecent(); if (mode === 'shelves') loadShelves();
  }

  async function saveNames() {
    const arr = [...stash].map(([code, name]) => ({ code, name }));
    try {
      for (let i = 0; i < arr.length; i += 500) {
        const { error } = await db.from('products').upsert(arr.slice(i, i + 500), { onConflict: 'code' });
        if (error) throw error;
      }
      stash = new Map(); savePend(); await loadNames();
    } catch (e) { msg('err', 'موجودی ثبت شد ولی نام کالاها ذخیره نشد: ' + e.message); }
  }

  // ---------- ورود اکسل ----------
  const digits = v => String(v == null ? '' : v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\s/g, '');
  function fixCode(b, m) { // برگرداندن صفر اولی که اکسل خورده (m = مدل ۸ رقمی همان ردیف، اگر در فایل باشد)
    if (!/^\d{11,14}$/.test(b)) return '';
    if (b.length >= 13) return b;
    const cands = [...new Set([b, b.padStart(12, '0'), b.padStart(13, '0')])];
    if (m) { const hit = cands.find(c => c.slice(0, 8) === m); if (hit) return hit; }
    if (b.length === 12 && base && base.model[b.slice(0, 8)]) return b;
    if (base) { const st = cands.find(c => c.length > b.length && base.model[c.slice(0, 8)]); if (st) return st; }
    return b.length === 11 ? b.padStart(13, '0') : b;
  }
  async function importFile(f) {
    ensureLoaded();
    const info = $('autoInfo'); info.textContent = 'در حال خواندن فایل...';
    try {
      const rows = await readRows(f);
      let hi = -1, cn = -1, cq = -1;
      for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const r = rows[i].map(cell), n = r.findIndex(x => /نام|name|محصول|product|کالا|شرح|عنوان|title|description|توضیح/i.test(x));
        if (n > -1) { hi = i; cn = n; cq = r.findIndex(x => /تعداد|qty|quantity|count/i.test(x)); break; }
      }
      const data = rows.slice(hi + 1).filter(r => r.some(c => String(c).trim() !== '')), sample = data.slice(0, 300);
      const width = Math.max(0, ...data.slice(0, 50).map(r => r.length));
      const bestCol = (re, skip) => {
        let col = -1, best = 0;
        for (let j = 0; j < width; j++) {
          if (skip.includes(j)) continue;
          const s = sample.filter(r => re.test(digits(cell(r[j] ?? '')))).length;
          if (s > best) { best = s; col = j; }
        }
        return col;
      };
      const cb = bestCol(/^\d{11,14}$/, []), cm = bestCol(/^\d{5,8}$/, [cb, cq]);
      if (cn < 0) {
        let bl = 0;
        for (let j = 0; j < width; j++) {
          if (j === cb || j === cm) continue;
          const l = sample.reduce((a, r) => a + (/\D/.test(cell(r[j] ?? '')) ? String(r[j] ?? '').length : 0), 0);
          if (l > bl) { bl = l; cn = j; }
        }
      }
      if (cb < 0) { info.textContent = 'ستون بارکد ۱۲ تا ۱۴ رقمی در فایل پیدا نشد.'; return; }
      await loadBase();

      const items = new Map(); let bad = 0, fixed = 0;
      data.forEach(r => {
        const raw = digits(cell(r[cb] ?? '')), m0 = cm > -1 ? digits(cell(r[cm] ?? '')) : '';
        const m = /^\d{5,8}$/.test(m0) ? m0.padStart(8, '0') : '';
        const nm = cn > -1 ? cell(r[cn] ?? '') : '', b = fixCode(raw, m);
        if (nm) { if (b) setName(b, nm); if (m) setName(m, nm); }
        if (!b) { if (raw || m0) bad++; return; }
        if (b !== raw) fixed++;
        const q = cq > -1 ? Math.min(500, Math.max(1, parseInt(r[cq]) || 1)) : 1;
        items.set(b, (items.get(b) || 0) + q);
      });
      if (!items.size) { info.textContent = 'ردیف معتبری پیدا نشد.'; return; }
      const list = [...items].sort((a, b) => classify(a[0]).key.localeCompare(classify(b[0]).key) || a[0].localeCompare(b[0]));
      list.forEach(([b, q]) => enqueue(b, q));
      savePend(); render();
      const total = list.reduce((a, x) => a + x[1], 0), un = pend.filter(p => !p.shelf).length;
      info.textContent = `${list.length} کالا (${total} عدد) خوانده شد؛ ${un ? un + ' مورد بدون قفسه است. ' : ''}${fixed ? 'صفر اول ' + fixed + ' بارکد برگردانده شد. ' : ''}${bad ? bad + ' ردیف بدون بارکد معتبر نادیده گرفته شد. ' : ''}هنوز چیزی در انبار ثبت نشده.`;
    } catch (e) { info.textContent = t('impFail') + e.message; }
  }

  // ---------- ظاهر ----------
  const css = document.createElement('style');
  css.textContent = `#autopanel .aut{display:flex;gap:10px;align-items:center;font-size:14px;cursor:pointer}
#autopanel .aut input{width:20px;height:20px;margin:0;padding:0;flex:none}
.agh{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:12px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.3)}
.agh.no{border-color:#f0a030;color:#f0a030}
.arow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:13px}
.arow .nm{flex:1;min-width:140px}.arow .aq{display:flex;gap:6px;align-items:center}
.abtn,.arow .aq button{border:1px solid var(--edge);background:var(--glass);color:var(--ink);border-radius:10px;font-family:inherit;cursor:pointer;padding:8px 12px;touch-action:manipulation}
.achip{display:inline-block;margin:4px 4px 0 0;padding:3px 10px;border-radius:99px;border:1px solid var(--edge);font-size:12px;cursor:pointer}
.pkgrid{flex-basis:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:6px;max-height:240px;overflow:auto;padding:6px 0}
.pkgrid .cur{border-color:#fff;background:rgba(255,255,255,.2)}.pkgrid .isfull{opacity:.45}`;
  document.head.appendChild(css);

  const panel = document.createElement('div');
  panel.className = 'panel'; panel.id = 'autopanel'; panel.hidden = true;
  panel.innerHTML = `<h2>آدرس‌دهی خودکار</h2>
    <label class="aut"><input type="checkbox" id="autoOn"><span>فعال: قفسه پیشنهاد می‌شود و فقط با «تایید و ثبت» وارد انبار می‌شود</span></label>
    <div class="btnrow" style="margin-top:10px"><button class="gobtn alt" id="autoXl" type="button">ورود اکسل شارژ / نیوکالکشن</button><button class="gobtn alt" id="autoExp" type="button">خروجی اکسل</button></div>
    <label class="aut" style="margin-top:8px"><span>ظرفیت تقریبی هر قفسه (۰ = بدون محدودیت):</span><input type="number" id="autoCap" min="0" style="width:72px;margin:0;padding:6px;font-size:15px"></label>
    <input type="file" id="autoXlIn" accept=".xlsx,.xls,.csv" hidden>
    <div id="autoInfo" class="mute" style="font-size:13px;margin-top:6px"></div>
    <input id="autoQ" type="search" dir="auto" autocomplete="off" placeholder="جستجو: نام، بارکد یا مدل (با ، جدا کنید)" style="font-size:15px;text-align:start;margin-top:10px">
    <div id="autoFull"></div><div id="autoList"></div>`;
  $('scanpanel').insertAdjacentElement('afterend', panel);
  $('autoOn').checked = autoOn(); $('autoCap').value = capN();
  $('autoXl').onclick = () => $('autoXlIn').click();
  $('autoXlIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };

  // ---------- جستجو، فروشگاه، خروجی ----------
  const tokens = q => String(q || '').split(/[\n,;،]+/).map(s => s.trim()).filter(Boolean);
  function matchItem(p, toks) {
    const hay = flat(nameOf(p.b)) + ' ' + flat(classify(p.b).label);
    return toks.some(tk => { const d = digits(tk); return /^\d+$/.test(d) ? p.b.includes(d) : hay.includes(flat(tk)); });
  }
  function toShop(items) {
    items.forEach(it => {
      add(base, it.b, it.shelf, -it.q);
      const i = pend.indexOf(it); if (i > -1) pend.splice(i, 1);
      const s = shop.find(x => x.b === it.b); if (s) s.q += it.q; else shop.push({ b: it.b, q: it.q });
    });
    savePend();
  }
  function rowOf(b, q, shelf, why) {
    const c = classify(b);
    return { 'قفسه': shelf || '', 'بارکد': String(b), 'مدل': String(b).slice(0, 8), 'نام کالا': nameOf(b), 'جنسیت': ZONES[c.gender] ? ZONES[c.gender].fa : '',
      'نوع': TYPE_FA[c.type] || '', 'دسته': c.label, 'تعداد': q, 'دلیل': why };
  }
  const ord = s => s ? ALL.indexOf(s) : -1;
  function exportList() {
    if (!pend.length && !shop.length) return msg('err', 'لیستی برای خروجی نیست');
    const rows = [...pend].sort((a, b) => ord(a.shelf) - ord(b.shelf) || classify(a.b).key.localeCompare(classify(b.b).key) || a.b.localeCompare(b.b))
      .map(p => rowOf(p.b, p.q, p.shelf, WHY[p.manual ? 'manual' : p.why] || ''));
    const sum = {};
    pend.forEach(p => { const s = sum[p.shelf] || (sum[p.shelf] = { n: 0, k: 0 }); s.n += p.q; s.k++; });
    const sumRows = Object.keys(sum).sort((a, b) => ord(a) - ord(b)).map(s => ({ 'قفسه': s || '—', 'تعداد کل': sum[s].n, 'تعداد بارکد': sum[s].k }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'آدرس‌دهی');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sumRows), 'جمع هر قفسه');
    if (shop.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shop.map(s => rowOf(s.b, s.q, '', 'فروشگاه'))), 'فروشگاه');
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, 'address-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    msg('ok', 'خروجی اکسل ساخته شد');
  }

  // ---------- رسم لیست (فقط ردیف‌های قفسه‌ی باز) ----------
  function itemRow(p) {
    const c = classify(p.b), b = esc(p.b);
    const info = [ZONES[c.gender] ? ZONES[c.gender].fa : '؟', TYPE_FA[c.type] || '؟', c.label || '؟'].join(' · ') + ' — ' + (WHY[p.manual ? 'manual' : p.why] || '');
    const grid = picking !== p.b ? '' : `<div class="pkgrid">` + ALL.map(x =>
      `<button type="button" class="abtn${x === p.shelf ? ' cur' : ''}${full.has(x) ? ' isfull' : ''}" data-a="set" data-s="${esc(x)}">${esc(x)}</button>`).join('') + `</div>`;
    return `<div class="arow" data-b="${b}">${nmh(p.b)}<small class="mute">${esc(info)}</small>` +
      `<div class="aq"><button type="button" data-a="m">−</button><b>${p.q}</b><button type="button" data-a="p">+</button></div>` +
      `<button type="button" class="abtn" data-a="pick">${p.shelf ? 'قفسه ' + esc(p.shelf) : 'انتخاب قفسه'} ${picking === p.b ? '▴' : '▾'}</button>` +
      `<button type="button" class="del" data-a="rm" title="رفت به فروشگاه" aria-label="x">${TRASH}</button>${grid}</div>`;
  }
  function renderNow() {
    const fl = [...full].filter(x => ALL.includes(x));
    $('autoFull').innerHTML = fl.length ? `<div class="mute" style="font-size:12px;margin-top:8px">قفسه‌های پر:</div>` +
      fl.map(x => `<span class="achip" data-a="unfull" data-s="${esc(x)}">${esc(x)} ✕</span>`).join('') : '';
    const shopOpen = openState.get('__shop');
    const shopHtml = !shop.length ? '' :
      `<div class="agh"><span class="mute">رفته به فروشگاه: ${shop.length} مدل (${shop.reduce((a, s) => a + s.q, 0)} عدد)</span><button type="button" class="abtn" data-a="tog" data-s="__shop">${shopOpen ? 'بستن' : 'نمایش'}</button></div>` +
      (shopOpen ? shop.map(s => `<div class="arow" data-b="${esc(s.b)}">${nmh(s.b)}<b>${s.q}</b><button type="button" class="abtn" data-a="restore">بازگرداندن</button></div>`).join('') +
        `<button type="button" class="gobtn alt" id="shopClear" style="margin-top:8px">پاک کردن لیست فروشگاه</button>` : '');
    const empty = text => { $('autoList').innerHTML = `<p class="mute" style="font-size:13px">${text}</p>` + shopHtml; };
    if (!pend.length) return empty(autoOn() ? 'چیزی در انتظار تایید نیست. اسکن کنید یا فایل اکسل بدهید.' : 'غیرفعال است: اسکن مستقیم در قفسه‌ی انتخاب‌شده ثبت می‌شود.');
    const toks = tokens(query), view = toks.length ? pend.filter(p => matchItem(p, toks)) : pend;
    if (!view.length) return empty('موردی پیدا نشد.');
    let ready = 0; const used = new Set(), groups = new Map();
    pend.forEach(p => { if (p.shelf) { ready += p.q; used.add(p.shelf); } });
    view.forEach(p => { if (!groups.has(p.shelf)) groups.set(p.shelf, []); groups.get(p.shelf).push(p); });
    const html = [...groups.keys()].sort((a, b) => ord(a) - ord(b)).map(s => {
      const arr = groups.get(s), n = arr.reduce((a, p) => a + p.q, 0), lim = limits.get(s) || PAGE;
      const open = openState.has(s) ? openState.get(s) : (!!toks.length || s === '' || pend.length <= 40);
      let body = '';
      if (open) {
        arr.sort((a, b) => classify(a.b).key.localeCompare(classify(b.b).key));
        body = arr.slice(0, lim).map(itemRow).join('') +
          (arr.length > lim ? `<button type="button" class="abtn" data-a="more" data-s="${esc(s)}" style="width:100%;margin-top:6px">نمایش بیشتر (${arr.length - lim})</button>` : '');
      }
      return `<div class="agh ${s ? '' : 'no'}"><b>${s ? 'قفسه ' + esc(s) : 'بدون قفسه'}</b><span class="mute">${n} عدد</span>` +
        `<span><button type="button" class="abtn" data-a="tog" data-s="${esc(s)}" data-open="${open ? 1 : ''}">${open ? 'بستن' : 'کالاها (' + arr.length + ')'}</button> ` +
        (s ? `<button type="button" class="abtn" data-a="full" data-s="${esc(s)}">پر است</button>` : '') + `</span></div>` + body;
    }).join('');
    const head = toks.length ? `<p class="mute" style="font-size:13px">${view.length} نتیجه از ${pend.length}</p>` +
      `<button type="button" class="gobtn danger" id="autoShopAll">انتقال این ${view.length} مدل به «فروشگاه»</button>` : '';
    $('autoList').innerHTML = head + html +
      `<div class="btnrow" style="margin-top:12px"><button type="button" class="gobtn" id="autoCommit" ${ready && !committing ? '' : 'disabled'}>${committing ? 'در حال ثبت...' : `تایید و ثبت ${ready} عدد در ${used.size} قفسه`}</button><button type="button" class="gobtn alt" id="autoClear">پاک کردن لیست</button></div>` + shopHtml;
  }
  let renderT = null;
  function render() {
    if (renderT || panel.hidden) return;
    renderT = requestAnimationFrame(() => { renderT = null; renderNow(); });
  }

  // ---------- رویدادها ----------
  let typeT = null;
  panel.addEventListener('input', e => {
    if (e.target.id !== 'autoQ') return;
    query = e.target.value; clearTimeout(typeT); typeT = setTimeout(render, 200);
  });
  panel.addEventListener('change', e => {
    if (e.target.id === 'autoCap') write(LS.cap, String(Math.max(0, parseInt(e.target.value) || 0)));
    if (e.target.id === 'autoOn') { write(LS.auto, e.target.checked ? '1' : '0'); render(); }
  });
  panel.addEventListener('click', async e => {
    e.stopPropagation(); // تا کلیک‌ها فوکوس و صفحه را به کادر اسکن نبرند
    const b = e.target.closest('[data-a],#autoCommit,#autoClear,#autoShopAll,#shopClear,#autoExp'); if (!b) return;
    if (b.id === 'autoExp') return exportList();
    if (committing) return;
    if (b.id === 'autoCommit') return commit();
    if (b.id === 'autoClear') { if (!confirm('همه‌ی موارد در انتظار پاک شوند؟')) return; pend.forEach(p => add(base, p.b, p.shelf, -p.q)); pend = []; savePend(); return render(); }
    if (b.id === 'autoShopAll') {
      const v = pend.filter(p => matchItem(p, tokens(query)));
      if (!v.length || !confirm(`${v.length} مدل از لیست انبار حذف و «رفته به فروشگاه» ثبت شود؟`)) return;
      toShop(v); return render();
    }
    if (b.id === 'shopClear') { if (!confirm('لیست فروشگاه پاک شود؟')) return; shop = []; savePend(); return render(); }
    const a = b.dataset.a, s = b.dataset.s;
    if (a === 'tog') { openState.set(s, s === '__shop' ? !openState.get(s) : !b.dataset.open); return render(); }
    if (a === 'more') { limits.set(s, (limits.get(s) || PAGE) + PAGE); return render(); }
    if (a === 'full') { try { await loadBase(); } catch (_) {} full.add(s); saveFull(); resuggest(s); savePend(); return render(); }
    if (a === 'unfull') { full.delete(s); saveFull(); return render(); }
    const row = b.closest('.arow'); if (!row) return;
    if (a === 'restore') {
      try { await loadBase(); } catch (_) {}
      const x = shop.find(y => y.b === row.dataset.b); if (!x) return;
      shop.splice(shop.indexOf(x), 1); enqueue(x.b, x.q); savePend(); return render();
    }
    const it = pend.find(p => p.b === row.dataset.b); if (!it) return;
    if (a === 'pick') { picking = picking === it.b ? '' : it.b; return render(); }
    if (a === 'set') { reassign(it, s, 'manual', true); picking = ''; openState.set(s, true); msg('ok', `${nameOf(it.b) || it.b} ← قفسه ${s} (هنوز ثبت نشده)`); }
    else if (a === 'p') { it.q++; add(base, it.b, it.shelf, 1); }
    else if (a === 'm' && it.q > 1) { it.q--; add(base, it.b, it.shelf, -1); }
    else if (a === 'rm') toShop([it]);
    savePend(); render();
  });

  // ---------- اتصال به برنامه ----------
  function ensureLoaded() {
    if (loaded || !email) return;
    loaded = true;
    json(LS.pn + email).forEach(([c, n]) => setName(c, n));
    shop = json(LS.shop + email).filter(s => s && s.b && s.q >= 1).map(s => ({ b: String(s.b), q: +s.q }));
    pend = json(LS.pend + email).filter(p => p && p.b && p.q >= 1)
      .map(p => ({ b: String(p.b), q: +p.q, shelf: validShelf(p.shelf) ? p.shelf : '', why: p.why || '', manual: !!p.manual }));
  }
  function sync() {
    panel.hidden = mode !== 'in';
    if (panel.hidden) return;
    ensureLoaded(); render();
    if (email && autoOn()) loadBase().catch(() => {}); // از قبل بارگذاری می‌شود تا اولین اسکن معطل نشود
  }
  const _scanIn = window.scanIn;
  window.scanIn = async function (code) {
    if (!autoOn() || SHELF_LIKE.test(String(code).toUpperCase())) return _scanIn(code);
    return queueItem(code);
  };
  const _setMode = setMode;
  setMode = function (m) { _setMode(m); sync(); };

  const iv = setInterval(() => { if (email && !$('app').hidden) { clearInterval(iv); sync(); } }, 400);
})();

// ===== اصلاح انتخاب چندگانه: هر بار فقط از یک بخش =====
(function () {
  const AREAS = '#shelfdetail,#lkOut,#dellist,#recentbox';
  document.addEventListener('change', e => {
    const c = e.target.closest('.ck'); if (!c) return;
    const area = c.closest(AREAS); if (!area) return;
    const here = new Set([...area.querySelectorAll('.ck')].map(x => x.dataset.k));
    [...sel].forEach(k => { if (!here.has(k)) sel.delete(k); });
    document.querySelectorAll('.ck').forEach(x => { x.checked = sel.has(x.dataset.k); });
    renderBulk();
  });
  $('bulkAll').onclick = () => {
    const area = document.querySelector('.ck:checked')?.closest(AREAS); if (!area) return;
    area.querySelectorAll('.ck').forEach(c => { c.checked = true; sel.add(c.dataset.k); });
    renderBulk();
  };
})();