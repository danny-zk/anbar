// ===== آدرس‌دهی خودکار با تایید (smart-shelf.js) — آخرین فایل لود شود =====
(function () {
  'use strict';

  // ---------- تنظیمات ----------
  // from..to = قفسه‌های عادی هر جنسیت؛ sp = ردیف قفسه‌های ویژه (نات‌شو و تک‌سایز) همان جنسیت
  const ZONES = { men: { from: 'A', to: 'D', sp: 'J', fa: 'مردانه' }, women: { from: 'E', to: 'H', sp: 'K', fa: 'زنانه' } };
  const RE_SP = /نات\s*شو|not\s*show|تک\s*سایز|single\s*size/;   // نام کالا یا هر خانه‌ی ردیف اکسل
  const SP_FA = 'نات‌شو/تک‌سایز';
  const LS = { full: 'anbar_full', auto: 'anbar_auto', pend: 'anbar_pending_', cap: 'anbar_cap', pn: 'anbar_pnames_', shop: 'anbar_shop_', par: 'anbar_par', ovr: 'anbar_ovr_' };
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
  const RE_W = /زنانه|خانم|بانوان|دخترانه|women|woman|ladies|lady|female|(?:^|\s)زن(?:\s|$)/;
  const RE_M = /مردانه|آقایان|آقا|پسرانه|\bmen\b|\bman\b|\bmale\b|(?:^|\s)مرد(?:\s|$)/;
  const RE_WI = /دامن|تاپ|کراپ|سارافون|شومیز|تونیک|مانتو|ساپورت|blouse|skirt/;
  const cache = new Map(), NONE = Object.freeze({ gender: '', cat: '', type: '', label: '', key: '|?' });
  function classify(barcode) {
    const bi = biOf(barcode), raw = (nameOf(barcode) + ' ' + (bi ? (bi.gender || '') + ' ' + (bi.subgroup || '') : '')).trim();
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
  const BI = { bar: new Map(), art: new Map(), n: 0, at: '', loaded: false }, NS = new Set();   // موجودی کل شعبه (branch_items) و مدل‌های نات‌شو (not_show)
  let pull = [], ovr = {}, loadingBI = null;
  const parN = () => Math.max(0, parseInt(read(LS.par, '1')) || 0);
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
    write(LS.ovr + email, JSON.stringify(ovr));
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
    if (!loading) loading = Promise.all([fetchRows(), loadBI()]).then(([rows]) => {
      const st = { sh: {}, model: {}, bar: {}, at: {} };
      rows.forEach(r => {
        const bc = String(r.barcode), n = +r.n || 1;
        add(st, bc, r.shelf, n); st.bar[bc] = (st.bar[bc] || 0) + n;
        const at = st.at[bc] || (st.at[bc] = {}); at[r.shelf] = (at[r.shelf] || 0) + n;
      });
      pend.forEach(p => add(st, p.b, p.shelf, p.q));
      base = st; baseT = Date.now();
    }).finally(() => { loading = null; });
    return loading;
  }

  // قفسه‌ی J/K که این مدل الان (در انبار یا در لیست انتظار) در آن است؛ وگرنه ''
  function specialShelfOf(b) {
    const at = base && base.model && base.model[String(b).slice(0, 8)];
    return at ? Object.keys(at).find(s => at[s] > 0 && isSpShelf(s)) || '' : '';
  }

  // ---------- پیشنهاد قفسه ----------
  const letterOf = x => String(SHGRP[x] || x[0]).toUpperCase();
  const isSpShelf = x => Object.values(ZONES).some(z => letterOf(x) === z.sp);
  function zoneShelves(g, sp) {
    const z = ZONES[g]; if (!z) return [];
    return ALL.filter(x => { const l = letterOf(x); return sp ? l === z.sp : (l >= z.from && l <= z.to); });
  }
  function kindOf(s) {
    if (!s || s.n <= 0) return '';
    const t1 = s.t.top || 0, b = s.t.bottom || 0;
    return t1 && !b ? 'top' : b && !t1 ? 'bottom' : t1 || b ? 'mixed' : 'other';
  }
  function suggest(c, barcode, sp) {
    const st = base || { sh: {}, model: {} };
    const at = st.model[String(barcode).slice(0, 8)];
    // مدلی که یک بار در J/K رفته، همیشه در J/K می‌ماند (حتی اگر قفسه‌اش پر باشد: قفسه‌ی دیگرِ J/K)
    const spAt = at ? Object.keys(at).find(s => at[s] > 0 && isSpShelf(s)) : '';
    sp = !!sp || !!spAt;
    if (at) {
      const best = Object.entries(at).filter(([s, n]) => n > 0 && !full.has(s) && isSpShelf(s) === sp).sort((a, b) => b[1] - a[1])[0];
      if (best) return { shelf: best[0], why: 'model' };
    }
    let gender = c.gender;
    if (!gender && spAt) gender = Object.keys(ZONES).find(g => ZONES[g].sp === letterOf(spAt)) || '';   // J=مردانه، K=زنانه
    if (!gender) return { shelf: '', why: 'unknown' };
    const zone = zoneShelves(gender, sp); if (!zone.length) return { shelf: '', why: 'nozone' };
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
    items.forEach(p => { const sg = suggest(classify(p.b), p.b, p.sp); reassign(p, sg.shelf, sg.why, false); });
  }
  function enqueue(code, q, sp, note, warn) {
    let it = pend.find(p => p.b === code);
    if (it) { it.q += q; if (note) it.note = note; add(base, code, it.shelf, q); return it; }
    const f = !!sp || RE_SP.test(flat(nameOf(code))) || NS.has(code.slice(0, 8)) || !!specialShelfOf(code);
    const sg = suggest(classify(code), code, f);
    it = { b: code, q, shelf: '', why: sg.why, manual: false, sp: f, note: note || '', warn: !!warn }; pend.push(it);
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

  // ---------- موجودی کل شعبه و تصمیم «فروشگاه / انبار» ----------
  const biOf = b => { b = String(b); return BI.bar.get(b) || (BI.art.get(b.slice(0, 8)) || [])[0] || null; };
  const sizeOf = b => { const r = BI.bar.get(String(b)); return r && r.size ? String(r.size) : ''; };
  const isManager = () => typeof ME !== 'undefined' && !!ME && ME.role === 'manager';
  function loadBI(force) {
    if (loadingBI) return loadingBI;
    if (!force && BI.loaded) return Promise.resolve();
    loadingBI = (async () => {
      try {
        const bar = new Map(), art = new Map(); let at = '';
        for (let from = 0; ; from += 1000) {
          const { data, error } = await db.from('branch_items').select('*').order('barcode').range(from, from + 999);
          if (error) throw error;
          data.forEach(r => {
            r.total_qty = +r.total_qty || 0; r.sold_qty = +r.sold_qty || 0; bar.set(r.barcode, r);
            if (!art.has(r.article)) art.set(r.article, []);
            art.get(r.article).push(r); if (r.updated_at > at) at = r.updated_at;
          });
          if (data.length < 1000) break;
        }
        const ns = await db.from('not_show').select('article');
        NS.clear(); (ns.data || []).forEach(r => NS.add(r.article));
        applyAdds(bar, art, at); BI.bar = bar; BI.art = art; BI.n = bar.size; BI.at = at;
      } catch (e) { console.warn('[smart-shelf] branch_items:', e.message); }
      finally { BI.loaded = true; loadingBI = null; cache.clear(); showBr(); }
    })();
    return loadingBI;
  }
  function showBr() {
    const el = $('brStat'); if (!el) return;
    const days = BI.at ? Math.floor((Date.now() - new Date(BI.at)) / 864e5) : 0;
    el.innerHTML = BI.n ? `موجودی شعبه: ${BI.n} بارکد · آخرین ورود: ${esc(new Date(BI.at).toLocaleDateString('fa-IR'))}` +
        (days >= 2 ? ` <b style="color:#f0a030">(${days} روز پیش؛ قبل از هر بار، موجودی را تازه کنید)</b>` : '')
      : '<b style="color:#f0a030">موجودی شعبه وارد نشده؛ تصمیم فروشگاه/انبار فعال نیست و همه‌چیز به انبار می‌رود.</b>';
    const sa = read(LSS.at + email, ''); if (sa && BI.n) el.innerHTML += ' · آخرین ثبت فروش: ' + esc(new Date(sa).toLocaleDateString('fa-IR'));
    const n = Object.keys(ovr).length;
    $('brOvr').innerHTML = n ? `ترجیح‌های ذخیره‌شده‌ی شما: ${n} مدل <button type="button" class="abtn" data-a="clrovr">پاک کردن</button>` : '';
    $('brImp').hidden = !isManager(); $('brGhost').hidden = !isManager(); $('brSales').hidden = !isManager();
  }
  // موجودی روی فروشگاه = «مانده»ی فایل شعبه − آنچه در انبارِ اپ ثبت است (+ آنچه همین الان به فروشگاه رفته)
  const floorOf = (b, adj = 0) => {
    const r = BI.bar.get(b), w = (base && base.bar && base.bar[b]) || 0, sq = shop.filter(s => s.b === b).reduce((a, s) => a + s.q, 0);
    return Math.max(0, (r ? r.total_qty : 0) - adj - w) + sq;
  };
  const modelOnFloor = (A, adj) => (BI.art.get(A) || []).some(r => floorOf(r.barcode, adj ? adj(r.barcode) : 0) > 0);
  function decide(b, q, onFloor, counted) {
    const A = b.slice(0, 8), par = parN();
    if (NS.has(A)) return { fl: 0, wh: q, sp: true, why: 'نات‌شو: فقط انبار' };
    const spSh = specialShelfOf(b);
    if (spSh) return { fl: 0, wh: q, sp: true, why: `مدل در قفسه‌ی ویژه ${spSh} است: فقط انبار` };
    if (ovr[A] === 'f') return { fl: q, wh: 0, why: 'ترجیح شما: فروشگاه' };
    if (ovr[A] === 'w') return { fl: 0, wh: q, why: 'ترجیح شما: انبار' };
    // مدل جدید یا مدلی که روی فروشگاه نیست: فقط «حداقل هر سایز» به فروشگاه، مازاد به انبار (آدرس‌دهی)
    if (!BI.art.has(A)) { const fl = Math.min(q, par); return { fl, wh: q - fl, why: `مدل جدید: ${fl} عدد به فروشگاه، مازاد انبار` }; }
    if (!onFloor) { const fl = Math.min(q, par); return { fl, wh: q - fl, why: `مدل روی فروشگاه نیست: ${fl} عدد به فروشگاه، مازاد انبار` }; }
    const have = floorOf(b, counted ? q : 0), fl = Math.min(q, Math.max(0, par - have)), odd = !BI.bar.has(b);
    return { fl, wh: q - fl, warn: odd,
      why: odd ? `سایز/رنگ تازه از مدلِ موجود؛ سطح فروش ${have} از ${par}` : fl ? `سطح فروش ${have} از ${par}: ${fl} عدد کمبود` : `سطح فروش پر است (${have} از ${par})` };
  }
  function addShop(b, q, why, warn, sp) {
    const s = shop.find(x => x.b === b);
    if (s) s.q += q; else shop.push({ b, q, sp: !!sp, why: why || '', warn: !!warn });
  }
  // سایزهای ناقصِ مدل‌هایی که روی فروشگاه‌اند ولی در انبار موجودند
  function buildPull(articles) {
    const out = [];
    articles.forEach(A => { if (!modelOnFloor(A)) return;
      (BI.art.get(A) || []).forEach(r => {
        if (r.total_qty <= 0) return;
        const wh = (base && base.bar && base.bar[r.barcode]) || 0, need = Math.min(Math.max(0, parN() - floorOf(r.barcode)), wh);
        if (need > 0) out.push({ b: r.barcode, q: need, shelves: Object.entries((base.at || {})[r.barcode] || {}).map(([sh, n]) => sh + '×' + n).join('، ') });
      }); });
    return out;
  }
  async function importBranch(f) {
    const el = $('autoInfo');
    if (!isManager()) { el.textContent = 'فقط مدیر می‌تواند موجودی شعبه را وارد کند.'; return; }
    el.textContent = 'در حال خواندن فایل موجودی شعبه...';
    try {
      const rows = await readRows(f);
      const pat = { barcode: /بارکد|barcode/i, qty: /مانده|موجودی|تعداد|qty|quantity|stock/i, size: /سایز|size/i, color: /رنگ|colou?r/i, gender: /جنسیت|gender/i,
        subgroup: /زیر\s*گروه|subgroup/i, year: /سال|year/i, quarter: /فصل|quarter|season/i, article: /کد\s*کالا|کد\s*مدل|آرتیکل|article|مدل|model/i };
      let hi = -1, col = {};
      for (let i = 0; i < Math.min(rows.length, 20); i++) {
        const r = rows[i].map(cell), c = {}, used = new Set();
        Object.keys(pat).forEach(k => { const j = r.findIndex((x, jj) => !used.has(jj) && pat[k].test(x)); if (j > -1) { c[k] = j; used.add(j); } });
        if (c.barcode !== undefined && c.qty !== undefined) { hi = i; col = c; break; }
      }
      if (hi < 0) { el.textContent = 'سرستون «بارکد» و «مانده» در ۲۰ ردیف اول فایل پیدا نشد.'; return; }
      const map = new Map(); let bad = 0, fixedN = 0;
      rows.slice(hi + 1).forEach(r => {
        if (r.every(c => String(c).trim() === '')) return;
        const g = k => col[k] === undefined ? '' : cell(r[col[k]] ?? '');
        const a0 = digits(g('article')), art = /^\d{5,8}$/.test(a0) ? a0.padStart(8, '0') : '';
        const raw = digits(g('barcode')), b = fixCode(raw, art);
        if (!b) { if (raw) bad++; return; }
        if (b !== raw) fixedN++;
        const q = Math.max(0, parseInt(digits(g('qty'))) || 0), o = map.get(b);
        if (o) { o.total_qty += q; return; }
        map.set(b, { barcode: b, article: art || b.slice(0, 8), color: g('color'), size: g('size'), gender: g('gender'), subgroup: g('subgroup'), year: g('year'), quarter: g('quarter'), total_qty: q });
      });
      const arr = [...map.values()];
      if (!arr.length) { el.textContent = 'ردیف معتبری پیدا نشد.'; return; }
      if (!confirm(`موجودی ${arr.length} بارکد جایگزین موجودی قبلی شعبه شود؟ (بارکدهایی که در فایل نیستند صفر می‌شوند)`)) { el.textContent = ''; return; }
      const t0 = new Date().toISOString(); let done = 0, soldCol = true; const nFile = arr.length, inFile = new Set(arr.map(x => x.barcode));
      // فروش تخمینی = کاهش موجودی نسبت به ورود قبلی؛ بارکدی که در فایل جدید نیست یعنی کل موجودی قبلی‌اش فروش رفته
      arr.forEach(x => { const p = BI.bar.get(x.barcode); x.sold_qty = p ? (p.sold_qty || 0) + Math.max(0, p.total_qty - x.total_qty) : 0; });
      BI.bar.forEach(p => { if (!inFile.has(p.barcode) && p.total_qty > 0) arr.push({ barcode: p.barcode, article: p.article, color: p.color, size: p.size, gender: p.gender, subgroup: p.subgroup, year: p.year, quarter: p.quarter, total_qty: 0, sold_qty: (p.sold_qty || 0) + p.total_qty }); });
      for (let i = 0; i < arr.length; i += 500) {
        const chunk = arr.slice(i, i + 500).map(x => ({ ...x, updated_at: t0 })), up = c => db.from('branch_items').upsert(c, { onConflict: 'branch_id,barcode' });
        let r = await up(chunk);
        if (r.error && /sold_qty/.test(r.error.message)) { soldCol = false; r = await up(chunk.map(({ sold_qty, ...o }) => o)); }
        if (r.error) throw r.error;
        done += chunk.length; el.textContent = `${done} / ${arr.length}`;
      }
      await loadBI(true); base = null; render(); openGhosts(true);
      el.textContent = `موجودی ${nFile} بارکد ذخیره شد. ${soldCol ? '' : 'ستون sold_qty در دیتابیس نیست؛ فروش تخمینی ثبت نشد. '}${fixedN ? 'صفر اول ' + fixedN + ' بارکد برگردانده شد. ' : ''}${bad ? bad + ' ردیف بارکد نامعتبر نادیده گرفته شد.' : ''}`;
    } catch (e) { el.textContent = 'ورود موجودی شعبه انجام نشد: ' + e.message; }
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
        const o = items.get(b) || { q: 0, sp: false };
        items.set(b, { q: o.q + q, sp: o.sp || RE_SP.test(flat(r.map(cell).join(' '))) });
      });
      if (!items.size) { info.textContent = 'ردیف معتبری پیدا نشد.'; return; }
      const list = [...items].sort((a, b) => classify(a[0]).key.localeCompare(classify(b[0]).key) || a[0].localeCompare(b[0]));
      const useBI = BI.n > 0; let toFl = 0, toWh = 0; const touched = new Set(), pre = {};
      // اگر فایل موجودی شعبه بعد از ورود همین بار گرفته شده، تعداد همین فایل را از «مانده» کم می‌کنیم تا دو بار شمرده نشود
      const fq = new Map(list.map(([b, o]) => [b, o.q])), cmode = $('autoCnt').value;
      let counted = cmode === '1';
      if (cmode === 'auto' && useBI) counted = list.filter(([b, o]) => (BI.bar.get(b) || {}).total_qty >= o.q).length >= list.length * 0.7;
      const csig = ['c', f.name, f.size, list.length, list.reduce((a, x) => a + x[1].q, 0)].join('|'), csigs = json(LSC.csig + email);
      if (useBI && csigs.includes(csig) && !confirm('این فایل شارژ قبلاً وارد شده است. دوباره وارد شود؟')) { info.textContent = ''; return; }
      write(LSC.csig + email, JSON.stringify([...csigs, csig].slice(-30)));
      const nSold = exportSold(true); if (nSold) write(LSC.sold + email, '{}');   // فروخته‌شده‌هایی که در انبار موجودند (قبل از ثبت همین شارژ)
      if (useBI) list.forEach(([b]) => { const A = b.slice(0, 8); if (!(A in pre)) pre[A] = modelOnFloor(A, counted ? (x => fq.get(x) || 0) : 0); });   // وضعیت قبل از همین فایل
      list.forEach(([b, o]) => {
        if (!useBI) { enqueue(b, o.q, o.sp); toWh += o.q; return; }
        const d = decide(b, o.q, pre[b.slice(0, 8)], counted); touched.add(b.slice(0, 8));
        if (d.fl) { addShop(b, d.fl, d.why, d.warn, o.sp); toFl += d.fl; }
        if (d.wh) { enqueue(b, d.wh, o.sp || d.sp, d.why, d.warn); toWh += d.wh; }
      });
      pull = useBI ? buildPull(touched) : [];
      if (useBI && !counted) { addAdds(list); await loadBI(true); }   // شارژِ حساب‌نشده به موجودی شعبه اضافه می‌شود تا بعداً مغایرت غلط نسازد
      if (toFl) openState.set('__shop', true);
      if (pull.length) openState.set('__pull', true);
      savePend(); render();
      const total = list.reduce((a, x) => a + x[1].q, 0), un = pend.filter(p => !p.shelf).length, nsp = pend.filter(p => p.sp).length;
      info.textContent = `${list.length} کالا (${total} عدد) خوانده شد؛ ${useBI && counted ? '(موجودی شعبه این فایل را از قبل شامل بود) ' : ''}${nSold ? 'خروجی «فروخته‌شده‌ها و موجود در انبار» (' + nSold + ' ردیف) دانلود شد. ' : ''}${useBI ? 'به فروشگاه ' + toFl + ' عدد، به انبار ' + toWh + ' عدد. ' : 'موجودی شعبه وارد نشده؛ همه به انبار. '}${pull.length ? pull.length + ' سایز ناقص روی فروشگاه (از انبار بیاورید). ' : ''}${nsp ? nsp + ' کالای ' + SP_FA + ' (قفسه‌ی ویژه). ' : ''}${un ? un + ' مورد بدون قفسه است. ' : ''}${fixed ? 'صفر اول ' + fixed + ' بارکد برگردانده شد. ' : ''}${bad ? bad + ' ردیف بدون بارکد معتبر نادیده گرفته شد. ' : ''}هنوز چیزی در انبار ثبت نشده.`;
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
.pkgrid .cur{border-color:#fff;background:rgba(255,255,255,.2)}.pkgrid .isfull{opacity:.45}
.arow.warn{border-inline-start:3px solid #f0a030;padding-inline-start:8px}`;
  document.head.appendChild(css);

  const panel = document.createElement('div');
  panel.className = 'panel'; panel.id = 'autopanel'; panel.hidden = true;
  panel.innerHTML = `<h2>آدرس‌دهی خودکار</h2>
    <label class="aut"><input type="checkbox" id="autoOn"><span>فعال: قفسه پیشنهاد می‌شود و فقط با «تایید و ثبت» وارد انبار می‌شود</span></label>
    <div class="btnrow" style="margin-top:10px"><button class="gobtn alt" id="autoXl" type="button">ورود اکسل شارژ / نیوکالکشن</button><button class="gobtn alt" id="autoExp" type="button">خروجی اکسل</button></div>
    <label class="aut" style="margin-top:8px"><span>ظرفیت تقریبی هر قفسه (۰ = بدون محدودیت):</span><input type="number" id="autoCap" min="0" style="width:72px;margin:0;padding:6px;font-size:15px"></label>
    <input type="file" id="autoXlIn" accept=".xlsx,.xls,.csv" hidden>
    <div id="brStat" class="mute" style="font-size:13px;margin-top:10px"></div>
    <div class="btnrow" style="margin-top:6px"><button class="gobtn alt" id="brImp" type="button" hidden>ورود موجودی کل شعبه (مدیر)</button><button class="gobtn alt" id="brGhost" type="button" hidden>مغایرت موجودی با آدرس‌های انبار (مدیر)</button><button class="gobtn alt" id="brSales" type="button" hidden>ثبت فروش (مدیر)</button><button class="gobtn alt" id="brSold" type="button">خروجی فروخته‌شده‌ها (موجود در انبار)</button></div>
    <input type="file" id="brIn" accept=".xlsx,.xls,.csv" hidden><input type="file" id="brSalesIn" accept=".xlsx,.xls,.csv" hidden>
    <label class="aut" style="margin-top:8px"><span>حداقل موجودی هر سایز روی فروشگاه:</span><input type="number" id="autoPar" min="0" style="width:72px;margin:0;padding:6px;font-size:15px"></label>
    <label class="aut" style="margin-top:8px"><span>فایل شارژ در موجودی شعبه:</span><select id="autoCnt"><option value="auto">تشخیص خودکار</option><option value="1">قبلاً حساب شده</option><option value="0">حساب نشده</option></select></label>
    <div id="brOvr" class="mute" style="font-size:12px;margin-top:6px"></div>
    <div id="autoInfo" class="mute" style="font-size:13px;margin-top:6px"></div>
    <input id="autoQ" type="search" dir="auto" autocomplete="off" placeholder="جستجو: نام، بارکد یا مدل (با ، جدا کنید)" style="font-size:15px;text-align:start;margin-top:10px">
    <div id="autoFull"></div><div id="autoList"></div>`;
  $('scanpanel').insertAdjacentElement('afterend', panel);
  $('autoOn').checked = autoOn(); $('autoCap').value = capN();
  $('autoXl').onclick = () => $('autoXlIn').click();
  $('brImp').onclick = () => $('brIn').click();
  $('brGhost').onclick = () => openGhosts(false);
  $('brIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importBranch(f); };
  $('autoPar').value = parN(); $('autoCnt').value = read('anbar_cnt', 'auto');
  $('autoXlIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };

  // ---------- پنل جدا برای آیتم‌های فروشگاه (خروجی اکسل مستقل از آدرس‌دهی) ----------
  const shopPanel = document.createElement('div');
  shopPanel.className = 'panel'; shopPanel.id = 'shoppanel'; shopPanel.hidden = true;
  shopPanel.innerHTML = `<h2>آیتم‌های فروشگاه</h2><div class="btnrow"><button class="gobtn alt" id="shopExp" type="button">خروجی اکسل فروشگاه</button></div><div id="shopList"></div>`;
  panel.insertAdjacentElement('afterend', shopPanel);
  function exportShop() {
    if (!shop.length && !pull.length) return msg('err', 'لیستی برای خروجی نیست');
    const wb = XLSX.utils.book_new();
    if (shop.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shop.map(s => {
      const r = rowOf(s.b, s.q, '', s.why || 'فروشگاه', s.sp); delete r['قفسه']; delete r['نوع']; r['هشدار'] = s.warn ? 'سایز/رنگ تازه' : ''; return r; })), 'ارسال به فروشگاه');
    if (pull.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pull.map(x => ({ 'بارکد': x.b, 'نام کالا': nameOf(x.b), 'سایز': sizeOf(x.b), 'تعداد (از انبار بیاورید)': x.q, 'قفسه‌ها': x.shelves }))), 'بیاور از انبار');
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, 'shop-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    msg('ok', 'خروجی اکسل فروشگاه ساخته شد');
  }
  shopPanel.addEventListener('click', async e => {
    e.stopPropagation();
    const b = e.target.closest('[data-a],#shopClear,#shopExp'); if (!b) return;
    if (b.id === 'shopExp') return exportShop();
    if (b.id === 'shopClear') { if (!confirm('لیست فروشگاه پاک شود؟')) return; shop = []; pull = []; savePend(); return render(); }
    if (b.dataset.a === 'tog') { openState.set(b.dataset.s, !openState.get(b.dataset.s)); return render(); }
    if (b.dataset.a === 'restore') {
      const row = b.closest('.arow'), x = row && shop.find(y => y.b === row.dataset.b); if (!x) return;
      try { await loadBase(); } catch (_) {}
      shop.splice(shop.indexOf(x), 1); ovr[x.b.slice(0, 8)] = 'w'; enqueue(x.b, x.q, x.sp); savePend(); render();
    }
  });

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
      const s = shop.find(x => x.b === it.b); if (s) s.q += it.q; else shop.push({ b: it.b, q: it.q, sp: !!it.sp, why: 'انتقال دستی', warn: false });
      ovr[it.b.slice(0, 8)] = 'f';   // یادگیری: دفعه‌ی بعد این مدل مستقیم به فروشگاه
    });
    savePend();
  }
  function rowOf(b, q, shelf, why, sp) {
    const c = classify(b);
    return { 'قفسه': shelf || '', 'بارکد': String(b), 'مدل': String(b).slice(0, 8), 'نام کالا': nameOf(b), 'سایز': sizeOf(b), 'رنگ': (biOf(b) || {}).color || '', 'جنسیت': ZONES[c.gender] ? ZONES[c.gender].fa : '',
      'نوع': TYPE_FA[c.type] || '', 'دسته': c.label, 'تعداد': q, 'ویژه': sp ? SP_FA : '', 'دلیل': why };
  }
  const ord = s => s ? ALL.indexOf(s) : -1;
  function exportList() {
    if (!pend.length) return msg('err', 'لیستی برای خروجی نیست');
    const rows = [...pend].sort((a, b) => ord(a.shelf) - ord(b.shelf) || classify(a.b).key.localeCompare(classify(b.b).key) || a.b.localeCompare(b.b))
      .map(p => rowOf(p.b, p.q, p.shelf, (WHY[p.manual ? 'manual' : p.why] || '') + (p.note ? ' | ' + p.note : ''), p.sp));
    const sum = {};
    pend.forEach(p => { const s = sum[p.shelf] || (sum[p.shelf] = { n: 0, k: 0 }); s.n += p.q; s.k++; });
    const sumRows = Object.keys(sum).sort((a, b) => ord(a) - ord(b)).map(s => ({ 'قفسه': s || '—', 'تعداد کل': sum[s].n, 'تعداد بارکد': sum[s].k }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'آدرس‌دهی');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sumRows), 'جمع هر قفسه');
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, 'address-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    msg('ok', 'خروجی اکسل ساخته شد');
  }

  // ---------- رسم لیست (فقط ردیف‌های قفسه‌ی باز) ----------
  function itemRow(p) {
    const c = classify(p.b), b = esc(p.b);
    const info = (sizeOf(p.b) ? 'سایز ' + sizeOf(p.b) + ' · ' : '') + (p.sp ? SP_FA + ' · ' : '') + [ZONES[c.gender] ? ZONES[c.gender].fa : '؟', TYPE_FA[c.type] || '؟', c.label || '؟'].join(' · ') + ' — ' + (WHY[p.manual ? 'manual' : p.why] || '') + (p.note ? ' | ' + p.note : '');
    const grid = picking !== p.b ? '' : `<div class="pkgrid">` + ALL.map(x =>
      `<button type="button" class="abtn${x === p.shelf ? ' cur' : ''}${full.has(x) ? ' isfull' : ''}" data-a="set" data-s="${esc(x)}">${esc(x)}</button>`).join('') + `</div>`;
    return `<div class="arow${p.warn ? ' warn' : ''}" data-b="${b}">${nmh(p.b)}<small class="mute">${esc(info)}</small>` +
      `<div class="aq"><button type="button" data-a="m">−</button><b>${p.q}</b><button type="button" data-a="p">+</button></div>` +
      `<button type="button" class="abtn" data-a="sp" title="کالای نات‌شو یا تک‌سایز: به قفسه‌ی ویژه می‌رود">${p.sp ? '✓ ' : ''}${SP_FA}</button>` +
      `<button type="button" class="abtn" data-a="pick">${p.shelf ? 'قفسه ' + esc(p.shelf) : 'انتخاب قفسه'} ${picking === p.b ? '▴' : '▾'}</button>` +
      `<button type="button" class="del" data-a="rm" title="رفت به فروشگاه" aria-label="x">${TRASH}</button>${grid}</div>`;
  }
  function renderNow() {
    showBr();
    const fl = [...full].filter(x => ALL.includes(x));
    $('autoFull').innerHTML = fl.length ? `<div class="mute" style="font-size:12px;margin-top:8px">قفسه‌های پر:</div>` +
      fl.map(x => `<span class="achip" data-a="unfull" data-s="${esc(x)}">${esc(x)} ✕</span>`).join('') : '';
    const shopOpen = openState.get('__shop');
    const shopHtml0 = !shop.length ? '' :
      `<div class="agh"><span class="mute">رفته به فروشگاه: ${shop.length} مدل (${shop.reduce((a, s) => a + s.q, 0)} عدد)</span><button type="button" class="abtn" data-a="tog" data-s="__shop">${shopOpen ? 'بستن' : 'نمایش'}</button></div>` +
      (shopOpen ? shop.map(s => `<div class="arow${s.warn ? ' warn' : ''}" data-b="${esc(s.b)}">${nmh(s.b)}<small class="mute">${esc((sizeOf(s.b) ? 'سایز ' + sizeOf(s.b) + ' — ' : '') + (s.why || ''))}</small><b>${s.q}</b><button type="button" class="abtn" data-a="restore">بازگرداندن</button></div>`).join('') +
        `<button type="button" class="gobtn alt" id="shopClear" style="margin-top:8px">پاک کردن لیست فروشگاه</button>` : '');
    const pullOpen = openState.get('__pull');
    const pullHtml = !pull.length ? '' :
      `<div class="agh"><span class="mute">سایز ناقص روی فروشگاه (از انبار بیاورید): ${pull.length}</span><button type="button" class="abtn" data-a="tog" data-s="__pull">${pullOpen ? 'بستن' : 'نمایش'}</button></div>` +
      (pullOpen ? pull.map(x => `<div class="arow">${nmh(x.b)}<small class="mute">${esc((sizeOf(x.b) ? 'سایز ' + sizeOf(x.b) + ' — ' : '') + x.shelves)}</small><b>${x.q}</b></div>`).join('') : '');
    $('shopList').innerHTML = shopHtml0 + pullHtml; shopPanel.hidden = panel.hidden || !(shop.length || pull.length);
    const shopHtml = '';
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
    renderT = requestAnimationFrame(() => { renderT = null; renderNow(); alertsRender(); });
  }

  // ---------- رویدادها ----------
  let typeT = null;
  panel.addEventListener('input', e => {
    if (e.target.id !== 'autoQ') return;
    query = e.target.value; clearTimeout(typeT); typeT = setTimeout(render, 200);
  });
  panel.addEventListener('change', e => {
    if (e.target.id === 'autoCnt') write('anbar_cnt', e.target.value);
    if (e.target.id === 'autoPar') write(LS.par, String(Math.max(0, parseInt(e.target.value) || 0)));
    if (e.target.id === 'autoCap') write(LS.cap, String(Math.max(0, parseInt(e.target.value) || 0)));
    if (e.target.id === 'autoOn') { write(LS.auto, e.target.checked ? '1' : '0'); render(); }
  });
  panel.addEventListener('click', async e => {
    e.stopPropagation(); // تا کلیک‌ها فوکوس و صفحه را به کادر اسکن نبرند
    const b = e.target.closest('[data-a],#autoCommit,#autoClear,#autoShopAll,#autoExp'); if (!b) return;
    if (b.id === 'autoExp') return exportList();
    if (committing) return;
    if (b.id === 'autoCommit') return commit();
    if (b.id === 'autoClear') { if (!confirm('همه‌ی موارد در انتظار پاک شوند؟')) return; pend.forEach(p => add(base, p.b, p.shelf, -p.q)); pend = []; savePend(); return render(); }
    if (b.id === 'autoShopAll') {
      const v = pend.filter(p => matchItem(p, tokens(query)));
      if (!v.length || !confirm(`${v.length} مدل از لیست انبار حذف و «رفته به فروشگاه» ثبت شود؟`)) return;
      toShop(v); return render();
    }
    const a = b.dataset.a, s = b.dataset.s;
    if (a === 'tog') { openState.set(s, !b.dataset.open); return render(); }
    if (a === 'more') { limits.set(s, (limits.get(s) || PAGE) + PAGE); return render(); }
    if (a === 'full') { try { await loadBase(); } catch (_) {} full.add(s); saveFull(); resuggest(s); savePend(); return render(); }
    if (a === 'clrovr') { ovr = {}; savePend(); showBr(); return; }
    if (a === 'unfull') { full.delete(s); saveFull(); return render(); }
    const row = b.closest('.arow'); if (!row) return;
    const it = pend.find(p => p.b === row.dataset.b); if (!it) return;
    if (a === 'pick') { picking = picking === it.b ? '' : it.b; return render(); }
    if (a === 'set') { reassign(it, s, 'manual', true); picking = ''; openState.set(s, true); msg('ok', `${nameOf(it.b) || it.b} ← قفسه ${s} (هنوز ثبت نشده)`); }
    else if (a === 'sp') {
      it.sp = !it.sp; const A = it.b.slice(0, 8);
      if (isManager() && it.sp !== NS.has(A) && confirm(it.sp ? 'این مدل برای همیشه «نات‌شو» (فقط انبار) ثبت شود؟' : 'این مدل از لیست دائمی نات‌شو حذف شود؟')) {
        const q = it.sp ? db.from('not_show').upsert({ article: A }, { onConflict: 'branch_id,article' }) : db.from('not_show').delete().eq('article', A);
        q.then(r => { if (r.error) msg('err', t('errPre') + r.error.message); else if (it.sp) NS.add(A); else NS.delete(A); });
      }
      const sg = suggest(classify(it.b), it.b, it.sp); reassign(it, sg.shelf, sg.why, false); }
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
    shop = json(LS.shop + email).filter(s => s && s.b && s.q >= 1).map(s => ({ b: String(s.b), q: +s.q, sp: !!s.sp, why: s.why || '', warn: !!s.warn }));
    try { ovr = JSON.parse(read(LS.ovr + email, '{}')) || {}; } catch (e) { ovr = {}; }
    pend = json(LS.pend + email).filter(p => p && p.b && p.q >= 1)
      .map(p => ({ b: String(p.b), q: +p.q, shelf: validShelf(p.shelf) ? p.shelf : '', why: p.why || '', manual: !!p.manual, sp: !!p.sp, note: p.note || '', warn: !!p.warn }));
  }
  function sync() {
    panel.hidden = mode !== 'in';
    notifPanel.hidden = panel.hidden; if (panel.hidden) ghostPanel.hidden = true;
    if (panel.hidden) { shopPanel.hidden = true; return; }
    ensureLoaded(); render();
    if (email) loadBI().then(render);
    if (email && autoOn()) loadBase().catch(() => {}); // از قبل بارگذاری می‌شود تا اولین اسکن معطل نشود
  }
  const _scanIn = window.scanIn;
  window.scanIn = async function (code) {
    if (!autoOn() || SHELF_LIKE.test(String(code).toUpperCase())) return _scanIn(code);
    return queueItem(code);
  };
  const _setMode = setMode;
  setMode = function (m) { _setMode(m); sync(); };

  // ---------- شارژهای بعد از آخرین فایل موجودی + خروجی «فروخته‌شده‌ها که در انبار موجودند» ----------
  const LSC = { add: 'anbar_cadd_', sold: 'anbar_soldsince_', csig: 'anbar_csig_' };
  const jobj = k => { try { return JSON.parse(read(k, 'null')); } catch (e) { return null; } };
  function virtualRow(b) {
    const p = String(nameOf(b) || '').split('-').map(x => x.trim()), n = p.length, ok = n >= 5;
    return { barcode: b, article: b.slice(0, 8), color: ok ? p[n - 2] : '', size: ok ? p[n - 1] : '', gender: ok ? p[n - 4] : '', subgroup: '', year: '', quarter: '', total_qty: 0, sold_qty: 0 };
  }
  // شارژهایی که بعد از آخرین فایل موجودی شعبه وارد شده‌اند، در حافظه به موجودی اضافه می‌شوند تا موجودی کم‌شمار نباشد
  function applyAdds(bar, art, at) {
    const a = jobj(LSC.add + email); if (!a || !a.m) return;
    if (a.at !== at) { write(LSC.add + email, 'null'); return; }   // فایل موجودی تازه‌تری وارد شده و شارژها در آن حساب شده‌اند
    Object.entries(a.m).forEach(([b, q]) => {
      let r = bar.get(b);
      if (!r) { r = virtualRow(b); bar.set(b, r); if (!art.has(r.article)) art.set(r.article, []); art.get(r.article).push(r); }
      r.total_qty += q;
    });
  }
  function addAdds(list) {
    let a = jobj(LSC.add + email); if (!a || a.at !== BI.at) a = { at: BI.at, m: {} };
    list.forEach(([b, o]) => { const k = (BI.bar.get(b) || {}).barcode || b; a.m[k] = (a.m[k] || 0) + o.q; });
    write(LSC.add + email, JSON.stringify(a));
  }
  function exportSold(silent) {
    const s = jobj(LSC.sold + email) || {};
    if (!base) { if (!silent) msg('err', 'موجودی انبار هنوز بارگذاری نشده است.'); return 0; }
    const rows = Object.entries(s).filter(([b, q]) => q > 0 && ((base.bar || {})[b] || 0) > 0).map(([b, q]) => {
      const r = BI.bar.get(b) || {}, at = (base.at || {})[b] || {};
      return { b, _s: Object.keys(at)[0] || '', 'قفسه‌ها': Object.entries(at).map(([sh, n]) => sh + '×' + n).join('، '), 'بارکد': b, 'نام کالا': nameOf(b), 'سایز': r.size || '', 'رنگ': r.color || '',
        'فروش از آخرین شارژ': q, 'موجودی انبار': base.bar[b], 'روی فروشگاه (تخمین)': floorOf(b) };
    }).sort((x, y) => ord(x._s) - ord(y._s) || x.b.localeCompare(y.b)).map(({ b, _s, ...o }) => o);
    if (!rows.length) { if (!silent) msg('err', 'فروش ثبت‌شده‌ای که هنوز در انبار موجود باشد نیست.'); return 0; }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'فروخته‌شده و موجود در انبار');
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, 'sold-in-stock-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    if (!silent) msg('ok', rows.length + ' ردیف در خروجی اکسل');
    return rows.length;
  }

  // ---------- ثبت فروش: کم‌کردن فروش از موجودی شعبه و پیدا کردن آنچه از انبار حذف نشده ----------
  const LSS = { at: 'anbar_sales_at_', sig: 'anbar_sales_sig_' };
  async function importSales(f) {
    const el = $('autoInfo');
    if (!isManager()) { el.textContent = 'فقط مدیر می‌تواند فروش را ثبت کند.'; return; }
    if (!BI.n) { el.textContent = 'اول موجودی کل شعبه را وارد کنید.'; return; }
    el.textContent = 'در حال خواندن فایل فروش...';
    try {
      const rows = await readRows(f); let hi = -1, cq = -1;
      for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const q = rows[i].map(cell).findIndex(x => /تعداد|qty|quantity|count|فروش/i.test(x));
        if (q > -1) { hi = i; cq = q; break; }
      }
      const data = rows.slice(hi + 1).filter(r => r.some(c => String(c).trim() !== '')), sample = data.slice(0, 300);
      const width = Math.max(0, ...data.slice(0, 50).map(r => r.length));
      let cb = -1, best = 0;
      for (let j = 0; j < width; j++) { const n = sample.filter(r => /^\d{11,14}$/.test(digits(cell(r[j] ?? '')))).length; if (n > best) { best = n; cb = j; } }
      if (cb < 0) { el.textContent = 'ستون بارکد ۱۲ تا ۱۴ رقمی در فایل فروش پیدا نشد.'; return; }
      const agg = new Map();
      data.forEach(r => {
        const b = fixCode(digits(cell(r[cb] ?? '')), ''); if (!b) return;
        const q = cq > -1 ? (parseInt(digits(cell(r[cq] ?? ''))) || 0) : 1; if (!q) return;   // تعداد منفی = مرجوعی
        agg.set(b, (agg.get(b) || 0) + q);
      });
      if (!agg.size) { el.textContent = 'ردیف فروش معتبری پیدا نشد.'; return; }
      const byNz = new Map(); BI.bar.forEach((r, k) => byNz.set(nz(k), r));
      const upd = new Map(), unknown = [], over = []; let sumQ = 0;
      agg.forEach((q, b) => { const r = BI.bar.get(b) || byNz.get(nz(b)); if (!r) { unknown.push(b); return; }
        const u = upd.get(r.barcode) || { r, q: 0 }; u.q += q; upd.set(r.barcode, u); });
      const cap = new Map(); upd.forEach(u => { sumQ += u.q; if (u.q > u.r.total_qty) over.push(u.r.barcode); if (u.q > 0) cap.set(nz(u.r.barcode), u.q); });
      if (!upd.size) { el.textContent = 'هیچ‌کدام از بارکدهای فایل در موجودی شعبه نبود (' + unknown.length + ' بارکد).'; return; }
      const sig = [f.name, f.size, agg.size, sumQ].join('|'), sigs = json(LSS.sig + email);
      if (sigs.includes(sig) && !confirm('این فایل فروش قبلاً ثبت شده است. دوباره ثبت شود؟ (فروش دوبار کم می‌شود)')) { el.textContent = ''; return; }
      if (!confirm(`${sumQ} عدد فروش برای ${upd.size} بارکد از موجودی شعبه کم شود؟` + (unknown.length ? `\n(${unknown.length} بارکد در موجودی شعبه نیست و نادیده گرفته می‌شود)` : ''))) { el.textContent = ''; return; }
      const out = [...upd.values()].map(({ r, q }) => ({ barcode: r.barcode, article: r.article, color: r.color, size: r.size, gender: r.gender, subgroup: r.subgroup, year: r.year, quarter: r.quarter,
        total_qty: Math.max(0, r.total_qty - q), sold_qty: Math.max(0, (r.sold_qty || 0) + q) }));
      let soldCol = true;
      for (let i = 0; i < out.length; i += 500) {
        const chunk = out.slice(i, i + 500), up = c => db.from('branch_items').upsert(c, { onConflict: 'branch_id,barcode' });
        let r = await up(chunk);
        if (r.error && /sold_qty/.test(r.error.message)) { soldCol = false; r = await up(chunk.map(({ sold_qty, ...o }) => o)); }
        if (r.error) throw r.error;
      }
      write(LSS.sig + email, JSON.stringify([...sigs, sig].slice(-30))); write(LSS.at + email, new Date().toISOString());
      const soldAcc = jobj(LSC.sold + email) || {}; upd.forEach(u => { const k = u.r.barcode; soldAcc[k] = (soldAcc[k] || 0) + u.q; if (soldAcc[k] <= 0) delete soldAcc[k]; }); write(LSC.sold + email, JSON.stringify(soldAcc));
      const ad = jobj(LSC.add + email); if (ad && ad.m) { upd.forEach(u => { delete ad.m[u.r.barcode]; }); write(LSC.add + email, JSON.stringify(ad)); }   // شارژِ این بارکدها حالا در دیتابیس است
      await loadBI(true); baseT = 0; try { await loadBase(); } catch (_) {}
      const gl = ghostList().filter(g => cap.has(nz(g.b))); render();
      el.textContent = `${sumQ} عدد فروش برای ${upd.size} بارکد ثبت شد. ${soldCol ? '' : 'ستون sold_qty در دیتابیس نیست؛ فروش تخمینی ثبت نشد. '}${unknown.length ? unknown.length + ' بارکد در موجودی شعبه نبود (نمونه: ' + unknown.slice(0, 4).join('، ') + '). ' : ''}${over.length ? over.length + ' بارکد بیشتر از موجودی ثبت‌شده فروش رفته بود (صفر شد). ' : ''}${gl.length ? gl.length + ' بارکد هنوز در انبار آدرس دارد که نباید.' : 'آدرس‌های انبار با موجودی می‌خواند.'}`;
      openGhosts(true, cap);
    } catch (e) { el.textContent = 'ثبت فروش انجام نشد: ' + e.message; }
  }
  $('brSales').onclick = () => $('brSalesIn').click();
  $('brSold').onclick = () => exportSold(false);
  $('brSalesIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importSales(f); };

  // ---------- مغایرت موجودی شعبه با آدرس‌های انبار ----------
  // zero = در موجودی شعبه صفر (یا نیست) ولی هنوز آدرس دارد؛ less = تعدادِ ثبت‌شده در انبار از موجودی کل شعبه بیشتر است (اضافه‌ی انبار)
  const nz = b => String(b).replace(/^0+/, '');
  function ghostList() {
    if (!BI.n || !base || !base.bar) return [];
    const have = new Map(); BI.bar.forEach(r => { const k = nz(r.barcode); have.set(k, (have.get(k) || 0) + r.total_qty); });
    const firstShelf = b => { const at = (base.at || {})[b]; return at ? Object.keys(at)[0] : ''; };
    const out = [];
    Object.entries(base.bar).forEach(([b, n]) => {
      const total = have.get(nz(b)) || 0;
      if (n > 0 && n > total) out.push({ b, n, total, del: n - total, kind: total ? 'less' : 'zero', on: false,
        shelves: Object.entries((base.at || {})[b] || {}).map(([s, k]) => s + '×' + k).join('، ') });
    });
    return out.sort((x, y) => ord(firstShelf(x.b)) - ord(firstShelf(y.b)) || x.b.localeCompare(y.b));
  }
  const ghostPanel = document.createElement('div');
  ghostPanel.className = 'panel'; ghostPanel.id = 'ghostpanel'; ghostPanel.hidden = true;
  panel.insertAdjacentElement('beforebegin', ghostPanel);
  let ghosts = [];
  const ghostOn = () => ghosts.slice(0, 200).forEach(g => { g.on = true; });
  let ghostCap = null;   // وقتی از «ثبت فروش» باز شود: فقط بارکدهای همان فایل و حداکثر به اندازه‌ی فروش
  const applyCap = () => { if (ghostCap) ghosts = ghosts.filter(g => ghostCap.has(nz(g.b))).map(g => { g.del = Math.min(g.del, ghostCap.get(nz(g.b))); return g; }); };
  async function openGhosts(auto, cap) {
    if (!isManager()) { if (!auto) msg('err', 'فقط مدیر می‌تواند این بخش را ببیند.'); return; }
    baseT = 0; try { await loadBase(); } catch (e) { return msg('err', t('errPre') + e.message); }
    ghostCap = cap || null; ghosts = ghostList(); applyCap(); if (ghostCap) ghostOn();
    if (!ghosts.length) { ghostPanel.hidden = true; if (!auto) msg('ok', 'مغایرتی بین موجودی شعبه و آدرس‌های انبار نیست.'); return; }
    drawGhosts(); ghostPanel.hidden = panel.hidden; if (!ghostPanel.hidden) ghostPanel.scrollIntoView({ behavior: 'smooth' });
  }
  function drawGhosts() {
    const tot = ghosts.reduce((a, g) => a + g.del, 0), picked = ghosts.filter(g => g.on), pn = picked.reduce((a, g) => a + g.del, 0);
    ghostPanel.innerHTML = `<h2>مغایرت با موجودی شعبه: ${ghosts.length} بارکد (${tot} عدد اضافه در انبار)</h2>
      <p class="mute" style="font-size:12px">«صفرشده»: در موجودی شعبه نیست ولی در انبار آدرس دارد (همه حذف می‌شود). «اضافه»: انبار از کل موجودی شعبه بیشتر ثبت دارد (فقط مقدار اضافه حذف می‌شود، از قدیمی‌ترین ثبت‌ها). قبل از حذف، لیست را بررسی کنید.${ghostCap ? ' فقط آیتم‌های همین فایل فروش آمده و مقدار حذف از تعداد فروش بیشتر نیست.' : ' تیک‌ها به‌صورت پیش‌فرض خاموش‌اند.'}${ghosts.length > 200 ? ' ۲۰۰ مورد اول نمایش داده می‌شود؛ بعد از حذف دوباره بررسی کنید.' : ''}</p>
      <div class="btnrow"><button type="button" class="gobtn danger" data-g="del" ${picked.length ? '' : 'disabled'}>حذف ${picked.length} بارکد (${pn} عدد)</button><button type="button" class="gobtn alt" data-g="all">انتخاب همه / هیچ</button><button type="button" class="gobtn alt" data-g="close">بستن</button></div>` +
      ghosts.slice(0, 200).map((g, i) => `<label class="arow"><input type="checkbox" data-i="${i}" ${g.on ? 'checked' : ''} style="width:20px;height:20px;margin:0;padding:0;flex:none">${nmh(g.b)}<small class="mute">${esc(g.shelves)} — ${g.kind === 'zero' && g.del >= g.n ? 'صفرشده' : 'انبار ' + g.n + ' · شعبه ' + g.total}</small><b>−${g.del}</b></label>`).join('');
  }
  ghostPanel.addEventListener('change', e => { const c = e.target.closest('input[data-i]'); if (!c) return; ghosts[+c.dataset.i].on = c.checked; drawGhosts(); });
  ghostPanel.addEventListener('click', async e => {
    e.stopPropagation(); const b = e.target.closest('[data-g]'); if (!b) return; const a = b.dataset.g;
    if (a === 'close') { ghostPanel.hidden = true; return; }
    if (a === 'all') { const on = !ghosts.slice(0, 200).every(g => g.on); ghosts.slice(0, 200).forEach(g => { g.on = on; }); return drawGhosts(); }
    const sel = ghosts.filter(g => g.on); if (a !== 'del' || !sel.length || !isManager()) return;
    const n = sel.reduce((s, g) => s + g.del, 0);
    if (!confirm(`${n} عدد از ${sel.length} بارکد برای همیشه از انبار حذف شود؟`)) return;
    if (sel.length > Object.keys(base.bar).length * 0.3 && !confirm('تعداد زیادی از انبار حذف می‌شود. مطمئنید فایل موجودی شعبه کامل بود؟')) return;
    b.disabled = true; let done = 0; const backup = [], keep = r => backup.push({ barcode: r.barcode, shelf: r.shelf });
    try {
      const full0 = g => g.kind === 'zero' && g.del >= g.n, zero = sel.filter(full0);
      for (let i = 0; i < zero.length; i += 40) {
        const { data, error } = await db.from('units').delete().in('barcode', zero.slice(i, i + 40).map(g => g.b)).eq('status', 'in_stock').select('barcode,shelf');
        if (error) throw error; (data || []).forEach(keep); done += (data || []).length;
      }
      for (const g of sel.filter(g => !full0(g))) {
        const q = await db.from('units').select('id').eq('barcode', g.b).eq('status', 'in_stock').order('created_at').limit(g.del);
        if (q.error) throw q.error; const ids = (q.data || []).map(r => r.id); if (!ids.length) continue;
        const d = await db.from('units').delete().in('id', ids).select('barcode,shelf');
        if (d.error) throw d.error; (d.data || []).forEach(keep); done += (d.data || []).length;
      }
    } catch (err) { msg('err', t('errPre') + err.message); }
    if (!done) { drawGhosts(); return msg('err', t('delDenied')); }
    if (typeof pushUndo === 'function') pushUndo(`حذف ${done} واحد مغایر با موجودی شعبه`, async () => { for (let i = 0; i < backup.length; i += 500) { const r = await db.from('units').insert(backup.slice(i, i + 500)); if (r.error) throw r.error; } });
    msg('ok', t('delDone', { n: done })); loadRecent(); if (mode === 'shelves') loadShelves();
    baseT = 0; try { await loadBase(); } catch (_) {}
    ghosts = ghostList(); applyCap(); if (ghostCap) ghostOn();
    if (ghosts.length) drawGhosts(); else ghostPanel.hidden = true;
    render();
  });

  // ---------- مرکز اعلان‌ها ----------
  const LSN = { ack: 'anbar_ack_', sold: 'anbar_n_sold', low: 'anbar_n_low' };
  const nSold = () => Math.max(1, parseInt(read(LSN.sold, '3')) || 3), nLow = () => Math.max(0, parseInt(read(LSN.low, '2')) || 0);
  let ack = new Set(), ackLoaded = false, showAck = false;
  const notifPanel = document.createElement('div');
  notifPanel.className = 'panel'; notifPanel.id = 'notifpanel'; notifPanel.hidden = true;
  notifPanel.innerHTML = `<h2 id="nTitle">اعلان‌ها</h2>
    <div class="mute" style="font-size:12px;margin-bottom:6px">پرفروش = حداقل <input id="nSold" type="number" min="1" style="width:56px;margin:0 4px;padding:4px;font-size:14px"> فروش تخمینی؛ کم‌موجودی = حداکثر <input id="nLow" type="number" min="0" style="width:56px;margin:0 4px;padding:4px;font-size:14px"> عدد باقی‌مانده از همان رنگ</div>
    <div id="nList"></div>`;
  panel.insertAdjacentElement('beforebegin', notifPanel);
  $('nSold').value = nSold(); $('nLow').value = nLow();
  const bell = document.createElement('button');
  bell.id = 'bellBtn'; bell.type = 'button'; bell.textContent = '🔔';
  bell.style.cssText = 'margin-inline-start:8px;padding:6px 12px;border-radius:10px;border:1px solid var(--edge);background:var(--glass);color:var(--ink);font-family:inherit;font-size:13px;cursor:pointer';
  const hdr = document.querySelector('header'); if (hdr) hdr.appendChild(bell);
  bell.onclick = () => { setMode('in'); setTimeout(() => notifPanel.scrollIntoView({ behavior: 'smooth' }), 80); };

  const artLabel = a => { const r = (BI.art.get(a) || [])[0], n = r ? String(nameOf(r.barcode) || '').split('-')[0].trim() : ''; return (n ? n + ' ' : '') + a; };
  function computeAlerts() {
    const out = [], A = (type, level, key, title, detail, b) => out.push({ type, level, key, title, detail, b });
    if (!BI.n) { A('stale', 'hi', 'nobi', 'موجودی شعبه وارد نشده', 'بدون فایل موجودی شعبه، تصمیم فروشگاه/انبار و بیشتر اعلان‌ها کار نمی‌کند.'); }
    else { const d = Math.floor((Date.now() - new Date(BI.at)) / 864e5); if (d >= 2) A('stale', 'mid', 'stale|' + d, 'موجودی شعبه قدیمی است', d + ' روز از آخرین ورود فایل موجودی گذشته؛ اعلان‌ها ممکن است دقیق نباشند.'); }
    const ns = pend.filter(p => !p.shelf).length, wn = pend.filter(p => p.warn).length, pq = pend.reduce((s, p) => s + p.q, 0);
    if (ns) A('pend', 'mid', 'noshelf|' + ns, ns + ' کالا در لیست آدرس‌دهی قفسه ندارد', 'قفسه را دستی انتخاب کنید.');
    if (wn) A('pend', 'lo', 'warn|' + wn, wn + ' ردیف سایز/رنگ تازه از مدلِ موجود', 'بررسی کنید بارکد و سایز درست باشد.');
    if (pq) A('pend', 'lo', 'pend|' + pq, pq + ' عدد در انتظار تایید و ثبت در انبار است', '');
    if (!BI.n || !base) return out;
    const gh = ghostList(); if (gh.length) A('ghost', 'mid', 'ghost|' + gh.length + '|' + gh.reduce((a, g) => a + g.del, 0), gh.length + ' بارکد در انبار با موجودی شعبه نمی‌خواند', gh.reduce((a, g) => a + g.del, 0) + ' عدد اضافه (صفرشده یا بیشتر از موجودی شعبه). مدیر از «مغایرت موجودی با آدرس‌های انبار» می‌تواند پاکشان کند.');
    const cap = capN(); if (cap) Object.entries(base.sh).forEach(([s, v]) => { if (v.n >= cap) A('shelf', 'lo', 'cap|' + s + '|' + v.n, 'قفسه ' + s + ' ظرفیت پر شده', v.n + ' عدد (ظرفیت ' + cap + ')'); });
    buildPull(new Set(BI.art.keys())).forEach(x => A('short', 'mid', 'short|' + x.b + '|' + x.q,
      'سایز ناقص روی فروشگاه: ' + (nameOf(x.b) || artLabel((biOf(x.b) || {}).article || x.b.slice(0, 8)) + (sizeOf(x.b) ? ' · سایز ' + sizeOf(x.b) : '')),
      'از انبار بیاورید: ' + x.q + ' عدد' + (x.shelves ? ' (' + x.shelves + ')' : ''), x.b));
    BI.art.forEach((rows, a) => {
      if (NS.has(a) || !modelOnFloor(a)) return;
      const cols = {}; rows.forEach(r => (cols[r.color || ''] = cols[r.color || ''] || []).push(r));
      Object.entries(cols).forEach(([col, rs]) => {
        const stock = rs.reduce((s, r) => s + r.total_qty, 0), sold = rs.reduce((s, r) => s + (r.sold_qty || 0), 0);
        const goneR = rs.filter(r => r.total_qty <= 0 && r.size), gone = goneR.map(r => r.size), id = artLabel(a) + (col ? ' · ' + col : '');
        if (sold >= nSold() && stock <= nLow()) A('best', 'hi', 'best|' + a + '|' + col + '|' + stock, 'پرفروش رو به اتمام: ' + id, `فروش تخمینی ${sold} عدد، موجودی کل ${stock} عدد` + (gone.length ? ' · سایز تمام‌شده: ' + gone.join('، ') : ''));
        else if (gone.length && stock > 0) goneR.forEach(r => A('gone', 'lo', 'gone|' + r.barcode, 'سایز تمام‌شده: ' + (nameOf(r.barcode) || id + ' · ' + r.size), 'این بارکد موجود نیست؛ سایزهای دیگر همین رنگ: ' + stock + ' عدد', r.barcode));
      });
    });
    return out;
  }
  function alertsRender() {
    if (!ackLoaded && email) { ack = new Set(json(LSN.ack + email)); ackLoaded = true; }
    let all; try { all = computeAlerts(); } catch (e) { console.warn('[alerts]', e); all = []; }
    const live = all.filter(a => !ack.has(a.key)), hid = all.length - live.length, rank = { hi: 0, mid: 1, lo: 2 }, col = { hi: '#ff6b6b', mid: '#f0a030', lo: '#8aa0b0' };
    const shown = (showAck ? all : live).sort((a, b) => rank[a.level] - rank[b.level]), lim = limits.get('__n') || 12;
    bell.textContent = '🔔' + (live.length ? ' ' + live.length : ''); bell.style.borderColor = live.some(a => a.level === 'hi') ? '#ff6b6b' : '';
    $('nTitle').textContent = `اعلان‌ها (${live.length})`;
    $('nList').innerHTML = (shown.slice(0, lim).map(a => `<div class="arow" data-k="${esc(a.key)}"><span style="color:${col[a.level]}">●</span><span class="nm"><span>${esc(a.title)}</span>${a.b ? `<small class="bc">${esc(a.b)}</small>` : ''}<small class="mute">${esc(a.detail)}</small></span>${ack.has(a.key) ? '' : '<button type="button" class="abtn" data-n="ack">✓ دیدم</button>'}</div>`).join('')
        || '<p class="mute" style="font-size:13px">اعلان فعالی نیست.</p>') +
      (shown.length > lim ? `<button type="button" class="abtn" data-n="more" style="width:100%;margin-top:6px">نمایش بیشتر (${shown.length - lim})</button>` : '') +
      (hid ? `<button type="button" class="abtn" data-n="all" style="margin-top:6px">${showAck ? 'پنهان‌کردن دیده‌شده‌ها' : 'نمایش دیده‌شده‌ها (' + hid + ')'}</button>` : '');
  }
  notifPanel.addEventListener('click', e => {
    e.stopPropagation(); const b = e.target.closest('[data-n]'); if (!b) return; const n = b.dataset.n;
    if (n === 'ack') { ack.add(b.closest('.arow').dataset.k); write(LSN.ack + email, JSON.stringify([...ack])); }
    else if (n === 'more') limits.set('__n', (limits.get('__n') || 12) + 12);
    else if (n === 'all') showAck = !showAck;
    alertsRender();
  });
  notifPanel.addEventListener('change', e => {
    if (e.target.id === 'nSold') write(LSN.sold, String(Math.max(1, parseInt(e.target.value) || 3)));
    if (e.target.id === 'nLow') write(LSN.low, String(Math.max(0, parseInt(e.target.value) || 0)));
    alertsRender();
  });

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
