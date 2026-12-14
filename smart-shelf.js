// ===== آدرس‌دهی خودکار با تایید (smart-shelf.js) — بازنویسی کامل + بهینه‌سازی + مودال انتخاب قفسه =====
// بعد از undo.js لود شود (آخرین فایل).
(function () {
  'use strict';

  // ---------- تنظیمات (قابل تغییر) ----------
  const ZONES = {
    men:   { from: 'A', to: 'D', fa: 'مردانه' },
    women: { from: 'E', to: 'H', fa: 'زنانه' }
  };
  const LS = { full: 'anbar_full', auto: 'anbar_auto', pend: 'anbar_pending_', cap: 'anbar_cap', pn: 'anbar_pnames_', shop: 'anbar_shop_' };
  const capN = () => { try { const v = localStorage.getItem(LS.cap); return v === null ? 20 : Math.max(0, parseInt(v) || 0); } catch (e) { return 20; } };
  const TYPE_FA = { top: 'بالاتنه', bottom: 'پایین‌تنه' };
  const WHY = { model: 'همان مدل', cat: 'هم‌دسته', empty: 'قفسه‌ی خالی', type: 'هم‌نوع',
    unknown: 'جنسیت/دسته نامشخص', nozone: 'محدوده ندارد', nospace: 'جای خالی نیست', manual: 'دستی' };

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
  const RE_W_IMPLIED = /دامن|تاپ|کراپ|سارافون|شومیز|تونیک|مانتو|ساپورت|blouse|skirt/;

  const cache = new Map();
  const EMPTY_CLS = Object.freeze({ gender:'', cat:'', type:'', label:'', key:'|?' });
  function classify(barcode) {
    const raw = nameOf(barcode) || '';
    if (!raw) return EMPTY_CLS;
    if (cache.has(raw)) return cache.get(raw);
    const n = flat(raw), hit = CATS.find(c => c[0].test(n)), w = RE_W.test(n), m = RE_M.test(n);
    let gender = w && !m ? 'women' : m && !w ? 'men' : '';
    if (!gender && !(w && m) && RE_W_IMPLIED.test(n)) gender = 'women';
    const r = { gender, cat: hit ? hit[1] : '', type: hit ? hit[2] : '', label: hit ? hit[3] : '', key: gender + '|' + (hit ? hit[1] : '?') };
    cache.set(raw, r);
    return r;
  }

  // ---------- وضعیت انبار (شامل موارد در انتظار تایید) ----------
  let base = null, baseT = 0, pend = [], loaded = false;
  let baseLoading = null;
  let full = new Set();
  try { full = new Set(JSON.parse(localStorage.getItem(LS.full) || '[]')); } catch (e) {}
  const saveFull = () => { try { localStorage.setItem(LS.full, JSON.stringify([...full])); } catch (e) {} };
  let stash = new Map(), shop = [];
  const openState = new Map();

  let saveT = null;
  const savePendNow = () => {
    try {
      localStorage.setItem(LS.shop + (email || ''), JSON.stringify(shop));
      localStorage.setItem(LS.pend + (email || ''), JSON.stringify(pend));
      localStorage.setItem(LS.pn + (email || ''), JSON.stringify([...stash]));
    } catch (e) {}
  };
  const savePend = () => { clearTimeout(saveT); saveT = setTimeout(savePendNow, 250); };

  const setName = (code, name) => { stash.set(code, name); names[z0(code)] = name; };
  const autoOn = () => { try { return localStorage.getItem(LS.auto) !== '0'; } catch (e) { return true; } };

  const newState = () => ({ sh: {}, model: {} });
  function add(st, b, shelf, n) {
    if (!st || !shelf) return;
    const c = classify(b), s = st.sh[shelf] || (st.sh[shelf] = { n: 0, g: {}, t: {} });
    s.n += n;
    const gk = c.key, gv = (s.g[gk] || 0) + n; s.g[gk] = gv > 0 ? gv : 0;
    if (c.type) { const tv = (s.t[c.type] || 0) + n; s.t[c.type] = tv > 0 ? tv : 0; }
    const m = String(b).slice(0, 8), mm = st.model[m] || (st.model[m] = {});
    const mv = (mm[shelf] || 0) + n; mm[shelf] = mv > 0 ? mv : 0;
  }

  // خواندن از view تجمیعی stock_summary (سریع)؛ اگر نبود، به stockAll برمی‌گردیم
  async function fetchSummary() {
    try {
      const all = []; let from = 0;
      while (true) {
        const { data, error } = await db.from('stock_summary').select('shelf,barcode,n').range(from, from + 999);
        if (error) throw error;
        all.push(...(data || []));
        if (!data || data.length < 1000) break;
        from += 1000;
      }
      return all;
    } catch (_) { return null; }
  }

  async function loadBase() {
    if (base && Date.now() - baseT < 60000) return;
    const rows = await fetchSummary();
    const st = newState();
    if (rows) {
      rows.forEach(r => add(st, String(r.barcode), r.shelf, +r.n || 1));
    } else {
      const fullRows = await stockAll();
      fullRows.forEach(r => add(st, String(r.barcode), r.shelf, 1));
    }
    pend.forEach(p => add(st, p.b, p.shelf, p.q));
    base = st; baseT = Date.now();
    if (pend.length && typeof render === 'function') render();
  }

  // ---------- پیشنهاد قفسه ----------
  function zoneShelves(g) {
    const z = ZONES[g]; if (!z) return [];
    return ALL.filter(x => { const l = String(SHGRP[x] || x[0]).toUpperCase(); return l >= z.from && l <= z.to; });
  }
  function kindOf(s) {
    if (!s || s.n <= 0) return '';
    const t = s.t.top || 0, b = s.t.bottom || 0;
    return t && !b ? 'top' : b && !t ? 'bottom' : t || b ? 'mixed' : 'other';
  }
  function suggest(c, barcode) {
    const st = base || newState();
    const at = st.model[String(barcode).slice(0, 8)];
    if (at) {
      const best = Object.entries(at).filter(([s, n]) => n > 0 && !full.has(s)).sort((a, b) => b[1] - a[1])[0];
      if (best) return { shelf: best[0], why: 'model' };
    }
    if (!c.gender) return { shelf: '', why: 'unknown' };
    const zone = zoneShelves(c.gender); if (!zone.length) return { shelf: '', why: 'nozone' };
    const cap = capN(), sh = x => st.sh[x];
    const open = zone.filter(x => !full.has(x) && !(cap && ((sh(x) && sh(x).n) || 0) >= cap));
    const share = x => ((sh(x) && sh(x).g[c.key]) || 0) / Math.max(1, (sh(x) && sh(x).n) || 1);
    const same = open.filter(x => share(x) >= .5).sort((a, b) => share(b) - share(a));
    if (same.length) return { shelf: same[0], why: 'cat' };
    const empty = open.filter(x => !(sh(x) && sh(x).n > 0));
    if (empty.length) return { shelf: c.type === 'bottom' ? empty[empty.length - 1] : empty[0], why: 'empty' };
    if (c.type) {
      const t = open.filter(x => kindOf(sh(x)) === c.type).sort((a, b) => sh(a).n - sh(b).n);
      if (t.length) return { shelf: t[0], why: 'type' };
    }
    return { shelf: '', why: 'nospace' };
  }

  // ---------- تغییر در صف انتظار ----------
  function reassign(it, shelf, why, manual) {
    if (!base) { it.shelf = shelf; it.why = why; it.manual = !!manual; return; }
    if (it.shelf) add(base, it.b, it.shelf, -it.q);
    it.shelf = shelf; it.why = why; it.manual = !!manual;
    if (shelf) add(base, it.b, shelf, it.q);
  }
  function resuggest(shelf) {
    const items = pend.filter(p => p.shelf === shelf && !p.manual);
    items.forEach(p => reassign(p, '', p.why, false));
    items.forEach(p => { const sg = suggest(classify(p.b), p.b); reassign(p, sg.shelf, sg.why, false); });
  }
  function enqueue(code, q) {
    let it = pend.find(p => p.b === code);
    if (it) { it.q += q; add(base, code, it.shelf, q); }
    else {
      const sg = suggest(classify(code), code);
      it = { b: code, q, shelf: '', why: sg.why, manual: false }; pend.push(it);
      reassign(it, sg.shelf, sg.why, false);
    }
    return it;
  }

  async function queueItem(code) {
    if (!autoOn()) return;
    ensureLoaded();
    if (!base) {
      try { await loadBase(); } catch (e) { return msg('err', t('errPre') + e.message); }
    } else if (Date.now() - baseT > 60000) {
      if (!baseLoading) {
        baseLoading = loadBase().catch(() => {}).finally(() => { baseLoading = null; });
      }
    }
    const it = enqueue(code, 1);
    savePend(); render();
    const nm = nameOf(code) || code;
    it.shelf ? msg('ok', `${nm} ← پیشنهاد: قفسه ${it.shelf} (هنوز ثبت نشده)`) : msg('err', `${nm}: قفسه‌ای پیشنهاد نشد، دستی انتخاب کنید`);
  }

  async function commit() {
    const items = pend.filter(p => p.shelf && validShelf(p.shelf)); if (!items.length) return;
    const n = items.reduce((a, p) => a + p.q, 0), k = new Set(items.map(p => p.shelf)).size;
    if (!confirm(`${n} عدد در ${k} قفسه در انبار ثبت شود؟`)) return;
    const btn = $('autoCommit'); if (btn) btn.disabled = true;
    let done = 0, i = 0;
    try {
      while (i < items.length) {
        const batch = []; let cnt = 0;
        while (i < items.length && (cnt === 0 || cnt + items[i].q <= 500)) { batch.push(items[i]); cnt += items[i].q; i++; }
        const arr = []; batch.forEach(p => { for (let j = 0; j < p.q; j++) arr.push({ barcode: p.b, shelf: p.shelf }); });
        const { data, error } = await db.from('units').insert(arr).select('id'); if (error) throw error;
        done += arr.length; batch.forEach(p => pend.splice(pend.indexOf(p), 1)); savePend();
        if (typeof pushUndo === 'function' && data) {
          const ids = data.map(x => x.id);
          pushUndo(`ثبت ${arr.length} عدد (آدرس‌دهی خودکار)`, async () => { const r = await db.from('units').delete().in('id', ids); if (r.error) throw r.error; });
        }
      }
      msg('ok', `${done} عدد در انبار ثبت شد`);
      if (!pend.length && stash.size) await saveNames();
    } catch (e) { msg('err', `${t('errPre')}${e.message} (${done} عدد ثبت شده بود)`); }
    render(); loadRecent(); if (mode === 'shelves') loadShelves();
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

  // ---------- ورود اکسل شارژ / نیوکالکشن ----------
  const digits = v => String(v == null ? '' : v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\s/g, '');
  function fixCode(b, m) {
    if (!/^\d{11,14}$/.test(b)) return '';
    if (base && base.model[b.slice(0, 8)]) return b;
    if (m && m.length === 8 && b.length < 8) {
      const cand = b.padStart(8, '0');
      if (cand.slice(0, 8) === m) return cand;
    }
    if (base) {
      for (const len of [12, 13, 14]) {
        if (len <= b.length) continue;
        const cand = b.padStart(len, '0');
        if (base.model[cand.slice(0, 8)]) return cand;
      }
    }
    if (m && m.length === 8) {
      const need = 8 - b.length;
      if (need > 0) {
        const cand = b.padStart(8, '0');
        if (cand.slice(0, 8) === m) return cand;
      }
    }
    if (b.length === 11) return b.padStart(13, '0');
    return b;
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
      const data = rows.slice(hi + 1).filter(r => r.some(c => String(c).trim() !== '')), sample = data.slice(0, 300), width = Math.max(0, ...data.slice(0, 50).map(r => r.length));
      const score = (j, re) => sample.filter(r => re.test(digits(cell(r[j] ?? '')))).length;
      let cb = -1, cm = -1, best = 0;
      for (let j = 0; j < width; j++) { const s = score(j, /^\d{11,14}$/); if (s > best) { best = s; cb = j; } }
      best = 0; for (let j = 0; j < width; j++) { if (j === cb) continue; const s = score(j, /^\d{5,8}$/); if (s > best && j !== cq) { best = s; cm = j; } }
      if (cn < 0) { let bl = 0; for (let j = 0; j < width; j++) { if (j === cb || j === cm) continue; const l = sample.reduce((a, r) => a + (/\D/.test(cell(r[j] ?? '')) ? String(r[j] ?? '').length : 0), 0); if (l > bl) { bl = l; cn = j; } } }
      if (cb < 0) { info.textContent = 'ستون بارکد ۱۲ تا ۱۴ رقمی در فایل پیدا نشد.'; return; }
      await loadBase();

      const items = new Map(); let noBarcode = 0, fixed = 0;
      data.forEach(r => {
        const raw = digits(cell(r[cb] ?? '')), m0 = cm > -1 ? digits(cell(r[cm] ?? '')) : '', m = /^\d{5,8}$/.test(m0) ? m0.padStart(8, '0') : '';
        const nm = cn > -1 ? cell(r[cn] ?? '') : '', b = fixCode(raw, m);
        if (nm) { if (b) setName(b, nm); if (m) setName(m, nm); }
        if (!b) { if (raw || m0) noBarcode++; return; }
        if (b !== raw) fixed++;
        const q = cq > -1 ? Math.min(500, Math.max(1, parseInt(r[cq]) || 1)) : 1;
        items.set(b, (items.get(b) || 0) + q);
      });
      if (!items.size) { info.textContent = 'ردیف معتبری پیدا نشد.'; return; }
      const list = [...items].sort((a, b) => classify(a[0]).key.localeCompare(classify(b[0]).key) || a[0].localeCompare(b[0]));
      list.forEach(([b, q]) => enqueue(b, q));
      savePend(); render();
      const total = list.reduce((a, x) => a + x[1], 0), un = pend.filter(p => !p.shelf).length;
      info.textContent = `${list.length} کالا (${total} عدد) خوانده شد؛ ${un ? un + ' مورد بدون قفسه است، دستی انتخاب کنید. ' : ''}${fixed ? 'صفر اول ' + fixed + ' بارکد که اکسل خورده بود برگردانده شد. ' : ''}${noBarcode ? noBarcode + ' ردیف بدون بارکد معتبر نادیده گرفته شد. ' : ''}هنوز چیزی در انبار ثبت نشده.`;
    } catch (e) { info.textContent = t('impFail') + e.message; }
  }

  // ---------- ظاهر ----------
  const st = document.createElement('style');
  st.textContent = `#autopanel .aut{display:flex;gap:10px;align-items:center;font-size:14px;cursor:pointer}
#autopanel .aut input{width:20px;height:20px;margin:0;padding:0;flex:none}
#autopanel select{font-size:14px;padding:6px 8px;max-width:120px}
.agh{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:12px;padding:6px 0;border-bottom:1px solid rgba(var(--rgb),.5)}
.agh.no{border-color:#f0a030;color:#f0a030}
.arow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:13px}
.arow .nm{flex:1;min-width:140px}.arow .aq{display:flex;gap:6px;align-items:center}
.arow .aq button,.abtn{border:1px solid var(--edge);background:var(--glass);color:var(--ink);border-radius:10px;font-family:inherit;cursor:pointer;padding:4px 10px}
.achip{display:inline-block;margin:4px 4px 0 0;padding:3px 10px;border-radius:99px;border:1px solid var(--edge);font-size:12px;cursor:pointer}
.qd{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.65);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);display:grid;place-items:center;padding:16px}
.qbox{width:min(100%,460px);max-height:86vh;display:flex;flex-direction:column;background:rgba(14,14,16,.94);border:1px solid rgba(var(--rgb),.7);border-radius:20px;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.7),0 0 26px var(--glow);animation:pop .25s}
.qlist{overflow:auto;margin:8px 0}
.pkbtn{width:100%;padding:6px 4px;text-align:center;font-size:13px}
.pkbtn.cur{border-color:var(--brand);background:rgba(var(--rgb),.2)}
.pkbtn.full{opacity:.5}`;
  document.head.appendChild(st);

  const panel = document.createElement('div');
  panel.className = 'panel'; panel.id = 'autopanel'; panel.hidden = true;
  panel.innerHTML = `<h2>آدرس‌دهی خودکار</h2>
    <label class="aut"><input type="checkbox" id="autoOn"><span>فعال: قفسه پیشنهاد می‌شود و بعد از اسکن فقط با «تایید و ثبت» وارد انبار می‌شود</span></label>
    <div class="btnrow" style="margin-top:10px"><button class="gobtn alt" id="autoXl" type="button">ورود اکسل شارژ / نیوکالکشن</button><button class="gobtn alt" id="autoExp" type="button">خروجی اکسل</button></div>
    <label class="aut" style="margin-top:8px"><span>ظرفیت تقریبی هر قفسه (۰ = بدون محدودیت):</span><input type="number" id="autoCap" min="0" style="width:72px;margin:0;padding:6px;font-size:15px"></label>
    <input type="file" id="autoXlIn" accept=".xlsx,.xls,.csv" hidden>
    <div id="autoInfo" class="mute" style="font-size:13px;margin-top:6px"></div>
    <input id="autoQ" type="search" dir="auto" autocomplete="off" placeholder="جستجو و حذف مدل‌های فروشگاه: نام، بارکد یا مدل (چند مورد را با ، یا خط جدید جدا کنید)" style="font-size:15px;text-align:start;margin-top:10px">
    <div id="autoFull"></div><div id="autoList"></div>`;
  $('scanpanel').insertAdjacentElement('afterend', panel);
  $('autoOn').checked = autoOn(); $('autoCap').value = capN();
  $('autoXl').onclick = () => $('autoXlIn').click();
  $('autoXlIn').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };
  panel.addEventListener('toggle', e => { const d = e.target; if (d.tagName === 'DETAILS') openState.set(d.dataset.g, d.open); }, true);

  // ---------- جستجو، فروشگاه و خروجی اکسل ----------
  let query = '';
  const tokens = q => String(q || '').split(/[\n,;،]+/).map(s => s.trim()).filter(Boolean);
  function matchItem(p, toks) {
    const c = classify(p.b), hay = flat(nameOf(p.b)) + ' ' + flat(c.label);
    return toks.some(tk => { const d = digits(tk); return /^\d+$/.test(d) ? p.b.includes(d) : hay.includes(flat(tk)); });
  }
  function toShop(items) {
    items.forEach(it => {
      if (base) add(base, it.b, it.shelf, -it.q);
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
  function exportList() {
    if (!pend.length && !shop.length) return msg('err', 'لیستی برای خروجی نیست');
    const ord = s => s ? ALL.indexOf(s) : 9999;
    const rows = [...pend].sort((a, b) => ord(a.shelf) - ord(b.shelf) || classify(a.b).key.localeCompare(classify(b.b).key) || a.b.localeCompare(b.b))
      .map(p => rowOf(p.b, p.q, p.shelf, WHY[p.manual ? 'manual' : p.why] || ''));
    const sum = {}; pend.forEach(p => { const k = p.shelf || '—'; sum[k] = sum[k] || { n: 0, k: 0 }; sum[k].n += p.q; sum[k].k++; });
    const sumRows = Object.keys(sum).sort((a, b) => ord(a === '—' ? '' : a) - ord(b === '—' ? '' : b)).map(s => ({ 'قفسه': s, 'تعداد کل': sum[s].n, 'تعداد بارکد': sum[s].k }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'آدرس‌دهی');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sumRows), 'جمع هر قفسه');
    if (shop.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(shop.map(s => rowOf(s.b, s.q, '', 'فروشگاه'))), 'فروشگاه');
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, 'address-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    msg('ok', `خروجی اکسل ساخته شد (${rows.length} ردیف انبار، ${shop.length} مورد فروشگاه)`);
  }

  // رندر با throttle
  let renderT = null;
  function renderNow() {
    const fl = [...full].filter(x => ALL.includes(x));
    $('autoFull').innerHTML = fl.length ? `<div class="mute" style="font-size:12px;margin-top:8px">قفسه‌های پر (برای برداشتن علامت بزنید):</div>` +
      fl.map(x => `<span class="achip" data-a="unfull" data-s="${esc(x)}">${esc(x)} ✕</span>`).join('') : '';
    const shopHtml = shop.length ? `<details data-g="__shop" ${openState.get('__shop') ? 'open' : ''} style="margin-top:14px"><summary class="mute" style="cursor:pointer;font-size:13px">رفته به فروشگاه: ${shop.length} مدل (${shop.reduce((a, s) => a + s.q, 0)} عدد)</summary>` +
      shop.map(s => `<div class="arow" data-b="${esc(s.b)}">${nmh(s.b)}<b>${s.q}</b><button class="abtn" data-a="restore">بازگرداندن به لیست</button></div>`).join('') +
      `<div class="btnrow" style="margin-top:8px"><button class="gobtn alt" id="shopClear">پاک کردن لیست فروشگاه</button></div></details>` : '';
    if (!pend.length) { $('autoList').innerHTML = `<p class="mute" style="font-size:13px">${autoOn() ? 'چیزی در انتظار تایید نیست. بارکدها را اسکن کنید یا فایل اکسل بدهید.' : 'غیرفعال است: اسکن مثل قبل مستقیم در قفسه‌ی انتخاب‌شده ثبت می‌شود.'}</p>` + shopHtml; return; }
    const toks = tokens(query), view = toks.length ? pend.filter(p => matchItem(p, toks)) : pend;
    let ready = 0; const rk = new Set(); pend.forEach(p => { if (p.shelf) { ready += p.q; rk.add(p.shelf); } });
    if (!view.length) { $('autoList').innerHTML = `<p class="mute" style="font-size:13px">موردی پیدا نشد.</p>` + shopHtml; return; }
    const groups = {};
    view.forEach(p => (groups[p.shelf] = groups[p.shelf] || []).push(p));
    const order = Object.keys(groups).sort((a, b) => (a === '' ? -1 : b === '' ? 1 : ALL.indexOf(a) - ALL.indexOf(b)));
    const MAX_ROWS = 50;
    const html = order.map(s => {
      const arr = groups[s].sort((a, b) => classify(a.b).key.localeCompare(classify(b.b).key)), n = arr.reduce((a, p) => a + p.q, 0);
      const shown = arr.slice(0, MAX_ROWS);
      const more = arr.length > MAX_ROWS ? `<div class="mute" style="font-size:12px;padding:6px 0">... و ${arr.length - MAX_ROWS} مورد دیگر (برای دیدن همه، از جستجو استفاده کنید)</div>` : '';
      return `<div class="agh ${s ? '' : 'no'}"><b>${s ? 'قفسه ' + esc(s) : 'بدون قفسه (انتخاب کنید)'}</b><span class="mute">${n} عدد</span>` +
        (s ? `<button class="abtn" data-a="full" data-s="${esc(s)}">پر است</button>` : '') + `</div>` +
        `<details data-g="${esc(s)}" ${(toks.length || (openState.has(s) ? openState.get(s) : (s === '' || arr.length <= 25))) ? 'open' : ''}><summary class="mute" style="font-size:12px;cursor:pointer">کالاها (${arr.length} نوع)</summary>` +
        shown.map(p => { const c = classify(p.b);
          const info = [ZONES[c.gender] ? ZONES[c.gender].fa : '؟', TYPE_FA[c.type] || '؟', c.label || '؟'].join(' · ') + ' — ' + (WHY[p.manual ? 'manual' : p.why] || '');
          return `<div class="arow" data-b="${esc(p.b)}">${nmh(p.b)}<small class="mute">${esc(info)}</small>` +
            `<div class="aq"><button data-a="m">−</button><b>${p.q}</b><button data-a="p">+</button></div>` +
            `<button class="abtn" data-a="pick" data-b="${esc(p.b)}">${p.shelf ? 'قفسه ' + esc(p.shelf) : 'انتخاب قفسه'}</button>` +
            `<button class="del" data-a="rm" title="رفت به فروشگاه (حذف از لیست)" aria-label="x">${TRASH}</button></div>`; }).join('') + more + '</details>';
    }).join('');
    const head = toks.length ? `<p class="mute" style="font-size:13px;margin:10px 0 0">${view.length} نتیجه از ${pend.length}</p>` +
      `<div class="btnrow" style="margin-top:8px"><button class="gobtn danger" id="autoShopAll">حذف این ${view.length} مدل از لیست (رفت به فروشگاه)</button></div>` : '';
    $('autoList').innerHTML = head + html +
      `<div class="btnrow" style="margin-top:12px"><button class="gobtn" id="autoCommit" ${ready ? '' : 'disabled'}>تایید و ثبت ${ready} عدد در ${rk.size} قفسه</button><button class="gobtn alt" id="autoClear">پاک کردن لیست</button></div>` + shopHtml;
  }
  function render() {
    if (renderT) return;
    renderT = requestAnimationFrame(() => { renderT = null; renderNow(); });
  }

  panel.addEventListener('input', e => { if (e.target.id === 'autoQ') { query = e.target.value; render(); } });
  panel.addEventListener('change', e => {
    if (e.target.id === 'autoCap') { try { localStorage.setItem(LS.cap, String(Math.max(0, parseInt(e.target.value) || 0))); } catch (_) {} return; }
    if (e.target.id === 'autoOn') { try { localStorage.setItem(LS.auto, e.target.checked ? '1' : '0'); } catch (_) {} render(); return; }
  });
  panel.addEventListener('click', async e => {
    if (e.target.closest('input,textarea')) { e.stopPropagation(); return; }
    const b = e.target.closest('[data-a],#autoCommit,#autoClear,#autoShopAll,#shopClear,#autoExp'); if (!b) return;
    if (b.id === 'autoExp') return exportList();
    if (b.id === 'autoCommit') return commit();
    if (b.id === 'autoClear') { if (!pend.length || !confirm('همه‌ی موارد در انتظار پاک شوند؟')) return; pend.forEach(p => add(base, p.b, p.shelf, -p.q)); pend = []; savePend(); return render(); }
    if (b.id === 'autoShopAll') {
      const v = pend.filter(p => matchItem(p, tokens(query))), n = v.reduce((a, p) => a + p.q, 0);
      if (!v.length || !confirm(`${v.length} مدل (${n} عدد) از لیست انبار حذف و به‌عنوان «رفته به فروشگاه» ثبت شود؟`)) return;
      toShop(v); return render();
    }
    if (b.id === 'shopClear') { if (!confirm('لیست فروشگاه پاک شود؟')) return; shop = []; savePend(); return render(); }
    const a = b.dataset.a;
    if (a === 'full') { full.add(b.dataset.s); saveFull(); resuggest(b.dataset.s); savePend(); return render(); }
    if (a === 'unfull') { full.delete(b.dataset.s); saveFull(); return render(); }
    if (a === 'pick') {
      const it = pend.find(p => p.b === b.dataset.b); if (!it) return;
      const cur = it.shelf;
      const w = document.createElement('div');
      w.className = 'qd';
      w.innerHTML = `<div class="qbox"><h2>انتخاب قفسه برای ${esc(nameOf(it.b) || it.b)}</h2>
        <div class="qlist" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;padding:8px 0">` +
        ALL.map(x => `<button class="abtn pkbtn${x === cur ? ' cur' : ''}${full.has(x) ? ' full' : ''}" data-s="${esc(x)}">${esc(x)}${full.has(x) ? ' •' : ''}</button>`).join('') +
        `</div><div class="btnrow"><button class="gobtn alt" id="pkNo">${t('cancel')}</button></div></div>`;
      document.body.appendChild(w);
      w.addEventListener('click', ev => {
        const btn = ev.target.closest('button'); if (!btn) return;
        if (btn.id === 'pkNo' || btn === w) { w.remove(); return; }
        const s = btn.dataset.s; if (!s) return;
        reassign(it, s, 'manual', true); savePend(); w.remove(); render();
      });
      return;
    }
    const row = b.closest('.arow'); if (!row) return;
    if (a === 'restore') {
      const s = shop.find(x => x.b === row.dataset.b); if (!s) return;
      try { await loadBase(); } catch (_) {}
      shop.splice(shop.indexOf(s), 1); enqueue(s.b, s.q); savePend(); return render();
    }
    const it = pend.find(p => p.b === row.dataset.b); if (!it) return;
    if (a === 'p') { it.q++; add(base, it.b, it.shelf, 1); }
    else if (a === 'm' && it.q > 1) { it.q--; add(base, it.b, it.shelf, -1); }
    else if (a === 'rm') { toShop([it]); }
    savePend(); render();
  });

  function ensureLoaded() {
    if (loaded || !email) return;
    loaded = true;
    try { JSON.parse(localStorage.getItem(LS.pn + email) || '[]').forEach(([c, n]) => setName(c, n)); } catch (e) {}
    try { shop = JSON.parse(localStorage.getItem(LS.shop + email) || '[]').filter(s => s && s.b && s.q >= 1).map(s => ({ b: String(s.b), q: +s.q })); } catch (e) { shop = []; }
    try { const a = JSON.parse(localStorage.getItem(LS.pend + email) || '[]'); pend = a.filter(p => p && p.b && p.q >= 1).map(p => ({ b: String(p.b), q: +p.q, shelf: validShelf(p.shelf) ? p.shelf : '', why: p.why || '', manual: !!p.manual })); } catch (e) { pend = []; }
  }
  const sync = () => { panel.hidden = mode !== 'in'; if (!panel.hidden) { ensureLoaded(); render(); } };

  // ---------- اتصال به برنامه ----------
  const _scanIn = window.scanIn;
  window.scanIn = async function (code) {
    if (!autoOn() || SHELF_LIKE.test(String(code).toUpperCase())) return _scanIn(code);
    return queueItem(code);
  };
  const _setMode = setMode;
  setMode = function (m) { _setMode(m); sync(); };

  const iv = setInterval(() => { if (email && !$('app').hidden) { clearInterval(iv); sync(); } }, 400);
})();
