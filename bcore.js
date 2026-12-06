
// ===== تنظیمات اتصال: این دو مقدار را از Supabase > Project Settings > API بردارید =====
const SUPABASE_URL = "https://rihsaoanupsmuxwgioww.supabase.co";
const SUPABASE_KEY = "sb_publishable_O-NaAcZd-dVtKYQbOEOzfQ_KoB_PB2C";
// ======================================================================================
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);
const esc = x => String(x).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ===== تنظیمات کاربر (رنگ، زبان، ...) =====
const PAL = { red:['229,37,47','#a80f19','#fff'], blue:['45,125,255','#1347b8','#fff'], green:['31,191,117','#0d7a47','#fff'], yellow:['245,197,24','#9c7600','#1a1400'],
  violet:['155,92,255','#5b2bc4','#fff'], cyan:['24,200,216','#0c7f8d','#00262b'], orange:['255,122,26','#b84a00','#fff'], pink:['255,79,154','#b81e63','#fff'] };
const PN = { fa:{red:'قرمز',blue:'آبی',green:'سبز',yellow:'زرد',violet:'بنفش',cyan:'فیروزه‌ای',orange:'نارنجی',pink:'صورتی'},
             en:{red:'Red',blue:'Blue',green:'Green',yellow:'Yellow',violet:'Violet',cyan:'Cyan',orange:'Orange',pink:'Pink'} };
let S = { lang:'fa', accent:'red', sound:true, vib:true, anim:true };
try { S = { ...S, ...JSON.parse(localStorage.getItem('anbar_s') || '{}') }; } catch (e) {}
const saveS = () => { try { localStorage.setItem('anbar_s', JSON.stringify(S)); } catch (e) {} };


// ===== قوانین بارکد و قفسه =====
// قفسه‌ها از دیتابیس هر شعبه می‌آیند (setShelves)؛ تا آن موقع قفسه‌های پیش‌فرض A1 تا O5
const SHELVES = new Set(), SHGRP = {}, ALL = [];
function setShelves(list){
  SHELVES.clear(); ALL.length = 0; Object.keys(SHGRP).forEach(k => delete SHGRP[k]);
  list.forEach(x => { const n = String(x.name).toUpperCase(); SHELVES.add(n); ALL.push(n); SHGRP[n] = x.grp || n[0]; });
  const pk = $('pick'); if (pk) pk.innerHTML = '<option value="">—</option>' + ALL.map(n => `<option>${esc(n)}</option>`).join('');
}
const SHELF_LIKE = { test: s => SHELVES.has(String(s).toUpperCase()) };
const validShelf = s => SHELVES.has(String(s).toUpperCase());
const ITEM_MIN = 12, ITEM_MAX = 14, BLOCK_PREFIXES = [];   // برای تغییر قانون بارکد کالا این سه مقدار را عوض کنید
const isItem = c => /^\d+$/.test(c) && c.length >= ITEM_MIN && c.length <= ITEM_MAX && !BLOCK_PREFIXES.some(p => c.startsWith(p));
const okForMode = c => ((mode === 'in' || mode === 'count') && SHELF_LIKE.test(c.toUpperCase())) || (mode === 'find' ? /^\d{8,14}$/.test(c) : isItem(c));
const DEF = []; for (const l of 'ABCDEFGHIJKLMNO') for (let n = 1; n <= (/[MNO]/.test(l) ? 5 : 4); n++) DEF.push({ name:l + n, grp:l });
setShelves(DEF);

let mode = 'in', reason = 'sale', shelf = '', force = '', email = '', sub = null, qr = null, busy = false, last = '', lastT = 0;
let names = {};
const sel = new Set();
const ck = k => `<input type="checkbox" class="ck" data-k="${k}" ${sel.has(k) ? 'checked' : ''}>`;
const z0 = s => String(s).replace(/^0+/, '');
const nameOf = b => names[z0(b)] || names[z0(String(b).slice(0, 8))] || '';
const nmh = b => `<span class="nm">${nameOf(b) ? `<span>${esc(nameOf(b))}</span>` : ''}<small class="bc">${b}</small></span>`;
async function loadNames(){
  names = {}; let from = 0;
  while (true) {
    const { data, error } = await db.from('products').select('code,name').range(from, from + 999);
    if (error) return;
    data.forEach(r => { names[z0(r.code)] = r.name; });
    if (data.length < 1000) break; from += 1000;
  }
}

function beep(ok){
  if (S.sound) try { const a = new (window.AudioContext || webkitAudioContext)(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = ok ? 880 : 220; o.type = ok ? 'sine' : 'square'; g.gain.value = .15; o.connect(g); g.connect(a.destination);
    o.start(); o.stop(a.currentTime + (ok ? .12 : .5)); } catch (e) {}
  if (S.vib) try { navigator.vibrate(ok ? 60 : [200, 100, 200]); } catch (e) {}
}
function msg(kind, text){ const m = $('msg'); m.removeAttribute('data-i'); m.className = ''; void m.offsetWidth; m.className = kind; m.textContent = text; beep(kind === 'ok'); }
function setShelf(v){ shelf = v; $('pick').value = v; $('shelfbig').textContent = v || '—'; if (mode === 'count') { cnt = {}; loadSys().then(renderCount); } }
const TOUCH = matchMedia('(pointer:coarse)').matches;   // گوشی: خودکار فوکوس نمی‌کنیم تا کیبورد مزاحم نشود
function focusScan(){ if (!TOUCH && !$('app').hidden && !qr && !fast && !document.body.classList.contains('menu')) $('s').focus(); }

// ===== ورود، خروج، جستجو =====
async function scanIn(code){
  const up = code.toUpperCase();
  if (SHELF_LIKE.test(up)) {
    if (!validShelf(up)) return msg('err', t('shelfNo', { s:up }));
    setShelf(up); force = ''; return msg('ok', t('curShelfMsg', { s:up }));
  }
  if (!shelf) return msg('err', t('needShelf'));
  const { data:o } = await db.from('units').select('shelf').eq('model', code.slice(0, 8)).eq('status', 'in_stock').neq('shelf', shelf).limit(1);
  if (o && o.length && force !== code) { force = code; return msg('err', t('wrongAddr', { s:o[0].shelf })); }
  force = '';
  const { error } = await db.from('units').insert({ barcode:code, shelf });
  error ? msg('err', t('errPre') + error.message) : msg('ok', t('saved', { n:nameOf(code) || code, s:shelf }));
}
async function scanOut(code){
  const { data } = await db.from('units').select('id,shelf').eq('barcode', code).eq('status', 'in_stock').order('created_at').limit(1);
  if (!data || !data.length) return msg('err', t('notIn'));
  const status = reason === 'sale' ? 'sold' : 'to_floor';
  const { data:u, error } = await db.from('units').update({ status, out_at:new Date().toISOString(), out_by:email }).eq('id', data[0].id).eq('status', 'in_stock').select();
  if (error || !u.length) return msg('err', t('retry'));
  msg('ok', (nameOf(code) ? nameOf(code) + ' — ' : '') + t('takeFrom', { s:data[0].shelf, l:lab(status) }));
}
async function scanFind(code){
  const { data } = await db.from('units').select('barcode,shelf').eq('model', code.slice(0, 8)).eq('status', 'in_stock');
  if (!data || !data.length) return msg('err', t('modelNot'));
  const by = {};
  data.forEach(r => { by[r.shelf] = by[r.shelf] || { m:0, b:0 }; by[r.shelf].m++; if (r.barcode === code) by[r.shelf].b++; });
  msg('ok', (nameOf(code) ? nameOf(code) + ' — ' : '') + Object.entries(by).map(([s, c]) => t('findLine', { s, b:c.b, m:c.m })).join(' | '));
}

// ===== حذف دائمی =====
const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"/></svg>';
let delBarcode = '';
async function delRows(query, question){
  if (!confirm(question)) return false;
  const { data, error } = await query.select('id');
  if (error) { msg('err', t('errPre') + error.message); return false; }
  if (!data || !data.length) { msg('err', t('delDenied')); return false; }
  msg('ok', t('delDone', { n:data.length })); return true;
}
async function showDel(code){
  const { data, error } = await db.from('units').select('id,shelf,status,created_at').eq('barcode', code).order('created_at', { ascending:false }).limit(50);
  if (error) { msg('err', t('errPre') + error.message); return 0; }
  delBarcode = data.length ? code : '';
  $('dellist').innerHTML = data.map(r => `<div class="row">${ck('u:' + r.id)}${nmh(code)}<span>${r.shelf} <span class="tag ${r.status}">${lab(r.status)}</span></span><span class="mute">${new Date(r.created_at).toLocaleDateString(loc())}</span><button class="del" data-id="${r.id}" aria-label="x">${TRASH}</button></div>`).join('');
  $('delall').hidden = data.length < 2; $('delall').textContent = t('delAllBtn', { n:data.length });
  return data.length;
}
async function scanDel(code){
  const n = await showDel(code);
  n ? msg('ok', t('delFound', { n })) : msg('err', t('delNone'));
}
$('dellist').onclick = async e => { const b = e.target.closest('.del'); if (!b) return;
  if (await delRows(db.from('units').delete().eq('id', b.dataset.id), t('delRow'))) { await showDel(delBarcode); loadRecent(); } };
$('delall').onclick = async () => { if (!delBarcode) return;
  if (await delRows(db.from('units').delete().eq('barcode', delBarcode), t('delAllQ', { b:delBarcode }))) { await showDel(delBarcode); loadRecent(); } };

// ===== شمارش قفسه =====
let cnt = {}, sys = {};
async function loadSys(){
  sys = {}; if (!shelf) return;
  const { data } = await db.from('units').select('barcode').eq('shelf', shelf).eq('status', 'in_stock').limit(5000);
  (data || []).forEach(r => { sys[r.barcode] = (sys[r.barcode] || 0) + 1; });
}
async function scanCount(code){
  const up = code.toUpperCase();
  if (SHELF_LIKE.test(up)) { if (!validShelf(up)) return msg('err', t('shelfNo', { s:up })); setShelf(up); return msg('ok', t('curShelfMsg', { s:up })); }
  if (!shelf) return msg('err', t('needShelf'));
  cnt[code] = (cnt[code] || 0) + 1; renderCount();
  const nm = nameOf(code) || code;
  cnt[code] > (sys[code] || 0) ? msg('err', t('extraMsg', { n:nm })) : msg('ok', `${nm}: ${cnt[code]} / ${sys[code]}`);
}
function renderCount(){
  const box = $('countbox');
  if (!shelf) { box.innerHTML = `<h2>${t('countTitle')}</h2><span class="mute">${t('countPick')}</span>`; return; }
  const keys = [...new Set([...Object.keys(sys), ...Object.keys(cnt)])];
  const df = b => (cnt[b] || 0) - (sys[b] || 0);
  keys.sort((a, b) => Math.abs(df(b)) - Math.abs(df(a)) || a.localeCompare(b));
  let miss = 0, extra = 0, okc = 0;
  const rows = keys.map(b => { const s = sys[b] || 0, c = cnt[b] || 0, d = c - s;
    if (d < 0) miss -= d; else if (d > 0) extra += d; else okc += c;
    return `<div class="crow"><span class="nm">${nameOf(b) ? `<span>${esc(nameOf(b))}</span>` : ''}<small class="bc">${b}</small></span><span class="mute">${t('sysL')} ${s}</span><span class="mute">${t('cntL')} ${c}</span><b class="${d === 0 ? 'good' : d < 0 ? 'low' : 'high'}">${d > 0 ? '+' + d : d}</b></div>`; }).join('');
  box.innerHTML = `<h2>${t('countTitle')} ${shelf}</h2><div class="sumrow"><span class="good">${t('okN')}: ${okc}</span><span class="low">${t('missN')}: ${miss}</span><span class="high">${t('extraN')}: ${extra}</span></div>${rows}` +
    `<div class="btnrow"><button class="gobtn" id="cExtra" ${extra ? '' : 'disabled'}>${t('applyExtra')}</button><button class="gobtn" id="cMiss" ${miss ? '' : 'disabled'}>${t('applyMiss')}</button><button class="gobtn alt" id="cReset">${t('restart')}</button></div>`;
  $('cExtra').onclick = applyExtra; $('cMiss').onclick = applyMiss; $('cReset').onclick = () => { cnt = {}; renderCount(); };
}
async function applyExtra(){
  const arr = []; Object.keys(cnt).forEach(b => { const d = cnt[b] - (sys[b] || 0); for (let i = 0; i < d; i++) arr.push({ barcode:b, shelf }); });
  if (!arr.length || !confirm(t('extraQ', { n:arr.length, s:shelf }))) return;
  const { error } = await db.from('units').insert(arr); if (error) return msg('err', t('errPre') + error.message);
  await loadSys(); renderCount(); msg('ok', t('doneOk'));
}
async function applyMiss(){
  const need = Object.keys(sys).map(b => [b, (sys[b] || 0) - (cnt[b] || 0)]).filter(x => x[1] > 0), n = need.reduce((a, x) => a + x[1], 0);
  if (!n || !confirm(t('missQ', { n }))) return;
  for (const [b, k] of need) {
    const { data } = await db.from('units').select('id').eq('shelf', shelf).eq('barcode', b).eq('status', 'in_stock').order('created_at').limit(k);
    const ids = (data || []).map(r => r.id);
    if (ids.length) await db.from('units').update({ status:'sold', out_at:new Date().toISOString(), out_by:email }).in('id', ids);
  }
  await loadSys(); renderCount(); msg('ok', t('doneOk'));
}

// ===== فرم اسکن دستی و تب‌ها =====
const FN = () => ({ in:scanIn, out:scanOut, find:scanFind, del:scanDel, count:scanCount }[mode]);
const handle = txt => FN()(txt);
$('f').addEventListener('submit', async e => {
  e.preventDefault();
  const code = $('s').value.trim(); $('s').value = ''; if (!code) return;
  if (!okForMode(code)) { msg('err', t('bad')); return; }
  await handle(code);
  if (!qr && !fast) $('s').focus();
});
function setMode(m){
  mode = m; [...$('tabs').children].forEach(x => x.classList.toggle('on', x.dataset.m === m));
  $('ctx-in').hidden = !(m === 'in' || m === 'count'); $('ctx-out').hidden = m !== 'out'; $('delbox').hidden = m !== 'del';
  $('scanpanel').hidden = m === 'shelves'; $('shelfbox').hidden = m !== 'shelves'; $('countbox').hidden = m !== 'count';
  $('dellist').innerHTML = ''; $('delall').hidden = true; delBarcode = ''; sel.clear(); renderBulk();
  const mm = $('msg'); mm.className = ''; mm.textContent = t('scanPrompt'); mm.setAttribute('data-i', 'scanPrompt');
  if (m === 'shelves') loadShelves();
  if (m === 'count') { cnt = {}; loadSys().then(renderCount); }
  focusScan();
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); };
$('ctx-out').onclick = e => { const b = e.target.closest('button'); if (!b) return; reason = b.dataset.r;
  [...b.parentNode.children].forEach(x => x.classList.toggle('on', x === b)); focusScan(); };
document.addEventListener('click', e => { if (!e.target.closest('a,select,#cam,#drawer,#burger')) setTimeout(focusScan, 0); });

// ===== آخرین فعالیت‌ها =====
async function loadRecent(){
  const { data } = await db.from('units').select('id,barcode,shelf,status,updated_at,created_by,out_by').order('updated_at', { ascending:false }).limit(12);
  $('recentbox').innerHTML = (data || []).map(r => {
    const tm = new Date(r.updated_at).toLocaleTimeString(loc(), { hour:'2-digit', minute:'2-digit' });
    const who = ((r.status === 'in_stock' ? r.created_by : r.out_by) || '').split('@')[0];
    return `<div class="row">${ck('u:' + r.id)}${nmh(r.barcode)}<span>${r.shelf} <span class="tag ${r.status}">${lab(r.status)}</span><br><small class="mute">${esc(who)}</small></span><span class="mute">${tm}</span><button class="del" data-id="${r.id}" aria-label="x">${TRASH}</button></div>`;
  }).join('') || `<span class="mute">${t('none')}</span>`;
}
$('recentbox').onclick = async e => { const b = e.target.closest('.del'); if (!b) return;
  if (await delRows(db.from('units').delete().eq('id', b.dataset.id), t('delRow'))) loadRecent(); };

// ===== نقشه‌ی قفسه‌ها و تغییر دستی =====
async function stockAll(){
  let all = [], from = 0;
  while (true) {
    const { data, error } = await db.from('units').select('barcode,shelf').eq('status', 'in_stock').order('id').range(from, from + 999);
    if (error) throw error;
    all = all.concat(data); if (data.length < 1000) break; from += 1000;
  }
  return all;
}
let shelfData = {}, selShelf = '';
async function loadShelves(){
  const box = $('shelfbox'); if (!selShelf) box.innerHTML = `<span class="mute">${t('loading')}</span>`;
  try {
    const rows = await stockAll(); shelfData = {};
    rows.forEach(r => { shelfData[r.shelf] = shelfData[r.shelf] || {}; shelfData[r.shelf][r.barcode] = (shelfData[r.shelf][r.barcode] || 0) + 1; });
    const tot = s => Object.values(shelfData[s] || {}).reduce((n, c) => n + c, 0);
    const max = Math.max(1, ...ALL.map(tot));
    box.innerHTML = `<h2>${t('mapTitle', { n:rows.length })}</h2><div id="map">` +
      [...new Set(ALL.map(x => SHGRP[x]))].map(g => `<div class="mrow"><b>${esc(g)}</b>` + ALL.filter(x => SHGRP[x] === g).map((x, i) => { const n = tot(x);
        return `<button class="cell ${n ? 'has' : ''}" data-s="${esc(x)}" style="--a:${n / max};animation-delay:${i * 40}ms"><i>${esc(x)}</i><span>${n || '·'}</span></button>`; }).join('') +
        `</div>`).join('') + `</div><div id="shelfdetail"></div>`;
    if (selShelf) showShelfDetail(selShelf);
  } catch (e) { box.textContent = t('errPre') + e.message; }
}
function showShelfDetail(k){
  selShelf = k; document.querySelectorAll('.cell').forEach(c => c.classList.toggle('sel', c.dataset.s === k));
  const items = Object.entries(shelfData[k] || {}).sort(), total = items.reduce((n, [, v]) => n + v, 0);
  $('shelfdetail').innerHTML = `<h2>${t('shelfWord')} ${k} — <span class="cnt">${total}</span> · ${items.length} ${t('kinds')}</h2>` +
    (items.map(([b, n]) => `<div class="item"><div class="top">${ck('b:' + b + '@' + k)}${nmh(b)}<span class="cnt">${n}</span></div><div class="acts">` +
      `<button data-a="sale" data-b="${b}">${t('sale')}</button><button data-a="floor" data-b="${b}">${t('floor')}</button><button data-a="add" data-b="${b}">${t('addOne')}</button>` +
      `<button class="danger" data-a="del" data-b="${b}" aria-label="x">${TRASH}</button></div></div>`).join('') || `<span class="mute">${t('emptyShelf')}</span>`);
}
async function shelfAct(k, b, a){
  if (a === 'add') { const { error } = await db.from('units').insert({ barcode:b, shelf:k }); if (error) return msg('err', t('errPre') + error.message); msg('ok', t('doneOk')); return loadShelves(); }
  const { data } = await db.from('units').select('id').eq('shelf', k).eq('barcode', b).eq('status', 'in_stock').order('created_at').limit(1);
  if (!data || !data.length) return msg('err', t('notIn'));
  if (a === 'del') {
    if (!confirm(t('oneDelQ'))) return;
    const { data:d, error } = await db.from('units').delete().eq('id', data[0].id).select('id');
    if (error || !d.length) return msg('err', t('delDenied'));
  } else {
    const { error } = await db.from('units').update({ status:a === 'sale' ? 'sold' : 'to_floor', out_at:new Date().toISOString(), out_by:email }).eq('id', data[0].id);
    if (error) return msg('err', t('errPre') + error.message);
  }
  msg('ok', t('doneOk')); loadShelves(); loadRecent();
}
$('shelfbox').onclick = e => {
  const c = e.target.closest('.cell'); if (c) return showShelfDetail(c.dataset.s);
  const x = e.target.closest('[data-a]'); if (x && selShelf) shelfAct(selShelf, x.dataset.b, x.dataset.a);
};

// ===== خواندن فایل اکسل =====
async function readRows(f){
  const wb = XLSX.read(await f.arrayBuffer(), { type:'array' });
  const ws = wb.Sheets[wb.SheetNames.find(n => n.includes('ثبت')) || wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header:1, raw:true, defval:'' });
}
const cell = v => typeof v === 'number' ? String(v) : String(v).trim();

// ===== ورود اکسل موجودی =====
let impRows = [];
$('impfile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  const box = $('imp'); box.hidden = false; box.innerHTML = `<span class="mute">${t('impReading')}</span>`;
  try {
    const rows = await readRows(f);
    let hi = -1, cb = 0, cs = 1, cq = -1;
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const r = rows[i].map(cell), b = r.findIndex(x => /بارکد|barcode/i.test(x)), s = r.findIndex(x => /قفسه|shelf/i.test(x));
      if (b > -1 && s > -1) { hi = i; cb = b; cs = s; cq = r.findIndex(x => /تعداد|qty|count/i.test(x)); break; }
    }
    const ok = [], bad = [], ms = {};
    rows.slice(hi + 1).forEach((r, k) => {
      const line = hi + 2 + k;
      if (r.every(c => String(c).trim() === '') || r.some(c => String(c).includes('نمونه'))) return;
      const b = cell(r[cb] ?? ''), sh = cell(r[cs] ?? '').toUpperCase();
      if (!isItem(b)) { bad.push(t('impBadRow', { l:line, v:esc(b) })); return; }
      if (!validShelf(sh)) { bad.push(t('impBadShelf', { l:line, v:esc(sh) })); return; }
      const q = cq > -1 ? Math.min(500, Math.max(1, parseInt(r[cq]) || 1)) : 1;
      for (let n = 0; n < q; n++) ok.push({ barcode:b, shelf:sh });
      (ms[b.slice(0, 8)] = ms[b.slice(0, 8)] || new Set()).add(sh);
    });
    impRows = ok;
    const spread = Object.entries(ms).filter(([, v]) => v.size > 1);
    const codes = new Set(ok.map(x => x.barcode)).size, used = new Set(ok.map(x => x.shelf)).size;
    box.innerHTML = `<h2>${t('impTitle', { f:esc(f.name) })}</h2>
      <div class="row2"><span>${t('impOk')}</span><span class="cnt">${ok.length}</span></div>
      <div class="row2"><span>${t('impCodes')}</span><span class="cnt">${codes} / ${used}</span></div>
      <div class="row2"><span>${t('impBad')}</span><span class="cnt">${bad.length}</span></div>
      <div class="row2"><span>${t('impSpread')}</span><span class="cnt">${spread.length}</span></div>` +
      (bad.length ? `<p class="mute" style="font-size:13px">${bad.slice(0, 5).join('<br>')}${bad.length > 5 ? '<br>...' : ''}</p>` : '') +
      (spread.length ? `<p class="mute" style="font-size:13px">${t('eg')}: ${spread.slice(0, 3).map(([m, v]) => `${m}: ${[...v].join(', ')}`).join(' | ')}</p>` : '') +
      `<p style="color:var(--warn);font-size:13px">${t('impWarn')}</p><div class="btnrow"><button class="gobtn" id="impgo" ${ok.length ? '' : 'disabled'}>${t('impGo', { n:ok.length })}</button><button class="gobtn alt" id="impno">${t('cancel')}</button></div><p id="impprog" class="mute"></p>`;
    $('impno').onclick = () => { box.hidden = true; impRows = []; };
    $('impgo').onclick = doImport;
  } catch (err) { box.textContent = t('impFail') + err.message; }
};
async function doImport(){
  const arr = impRows; if (!arr.length) return; $('impgo').disabled = true; let done = 0;
  for (let i = 0; i < arr.length; i += 500) {
    const { error } = await db.from('units').insert(arr.slice(i, i + 500));
    if (error) { msg('err', t('impErrAfter', { n:done, e:error.message })); $('impgo').disabled = false; return; }
    done = Math.min(arr.length, i + 500); $('impprog').textContent = `${done} / ${arr.length}`;
  }
  impRows = []; $('imp').hidden = true; msg('ok', t('impDone', { n:done })); loadRecent();
}

// ===== ورود نام کالاها از اکسل (کالکشن جدید = فقط فایل جدید) =====
let prodRows = [];
$('pfile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  const box = $('imp'); box.hidden = false; box.innerHTML = `<span class="mute">${t('impReading')}</span>`;
  try {
    const rows = await readRows(f);
    let hi = -1, ci = 0, ni = 1;
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const r = rows[i].map(cell), c = r.findIndex(x => /بارکد|barcode|کد|code|article|آرتیکل|مدل|model/i.test(x));
      const n = r.findIndex((x, j) => j !== c && /نام|name|محصول|product|کالا|شرح|عنوان|title|description|توضیح/i.test(x));
      if (c > -1 && n > -1) { hi = i; ci = c; ni = n; break; }
    }
    const map = new Map();
    rows.slice(hi + 1).forEach(r => { const c = cell(r[ci] ?? '').replace(/\s/g, ''), n = cell(r[ni] ?? ''); if (/^\d{6,14}$/.test(c) && n) map.set(c, n); });
    prodRows = [...map].map(([code, name]) => ({ code, name }));
    box.innerHTML = `<h2>${t('pTitle', { f:esc(f.name) })}</h2><div class="row2"><span>${t('pCount')}</span><span class="cnt">${prodRows.length}</span></div>` +
      (prodRows.length ? `<p class="mute" style="font-size:13px">${t('eg')}: ${prodRows.slice(0, 3).map(p => `${p.code} = ${esc(p.name)}`).join(' | ')}</p>` : `<p style="color:var(--warn)">${t('pNoCols')}</p>`) +
      `<p class="mute" style="font-size:13px">${t('pWarn')}</p><div class="btnrow"><button class="gobtn" id="pgo" ${prodRows.length ? '' : 'disabled'}>${t('pGo', { n:prodRows.length })}</button><button class="gobtn alt" id="pno">${t('cancel')}</button></div><p id="pprog" class="mute"></p>`;
    $('pno').onclick = () => { box.hidden = true; prodRows = []; };
    $('pgo').onclick = async () => {
      $('pgo').disabled = true;
      for (let i = 0; i < prodRows.length; i += 500) {
        const { error } = await db.from('products').upsert(prodRows.slice(i, i + 500), { onConflict:'code' });
        if (error) { msg('err', /products/.test(error.message) ? t('pMissing') : t('errPre') + error.message); $('pgo').disabled = false; return; }
        $('pprog').textContent = `${Math.min(prodRows.length, i + 500)} / ${prodRows.length}`;
      }
      const n = prodRows.length; prodRows = []; box.hidden = true; await loadNames(); loadRecent(); if (mode === 'shelves') loadShelves(); if (mode === 'count') renderCount(); msg('ok', t('pDone', { n }));
    };
  } catch (err) { box.textContent = t('impFail') + err.message; }
};

// ===== دانلود اکسل =====
async function fetchAll(){
  let all = [], from = 0;
  while (true) {
    const { data, error } = await db.from('units').select('barcode,model,shelf,status,created_at,created_by,out_at,out_by').order('id').range(from, from + 999);
    if (error) throw error;
    all = all.concat(data); if (data.length < 1000) break; from += 1000;
  }
  return all;
}
async function doExport(){
  $('msg').removeAttribute('data-i'); $('msg').className = ''; $('msg').textContent = t('xlPrep');
  try {
    const rows = await fetchAll(), fmt = x => x ? new Date(x).toLocaleString(loc()) : '';
    const map = r => ({ [t('hBarcode')]:String(r.barcode), [t('hName')]:nameOf(r.barcode), [t('hModel')]:r.model, [t('hShelf')]:r.shelf, [t('hStatus')]:lab(r.status),
      [t('hCreated')]:fmt(r.created_at), [t('hBy')]:r.created_by || '', [t('hOutAt')]:fmt(r.out_at), [t('hOutBy')]:r.out_by || '' });
    const sheet = a => XLSX.utils.json_to_sheet(a.map(map)), wb = XLSX.utils.book_new(), inS = rows.filter(r => r.status === 'in_stock');
    XLSX.utils.book_append_sheet(wb, sheet(inS), t('sh1'));
    XLSX.utils.book_append_sheet(wb, sheet(rows.filter(r => r.status !== 'in_stock')), t('sh2'));
    const agg = {};
    inS.forEach(r => { const k = r.shelf + '|' + r.barcode; agg[k] = agg[k] || { shelf:r.shelf, b:String(r.barcode), m:r.model, n:0 }; agg[k].n++; });
    const list = Object.values(agg).sort((a, b) => ALL.indexOf(a.shelf) - ALL.indexOf(b.shelf) || a.b.localeCompare(b.b))
      .map(x => ({ [t('hShelf')]:x.shelf, [t('hBarcode')]:x.b, [t('hName')]:nameOf(x.b), [t('hModel')]:x.m, [t('hQty')]:x.n }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(list), t('sh3'));
    wb.Workbook = { Views:[{ RTL:S.lang === 'fa' }] };
    XLSX.writeFile(wb, 'anbar-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    msg('ok', t('xlDone', { n:rows.length }));
  } catch (err) { msg('err', t('xlFail') + err.message); }
}

// ===== اسکن از روی عکس =====
$('photo').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  $('msg').removeAttribute('data-i'); $('msg').className = ''; $('msg').textContent = t('photoRead');
  try {
    const F = Html5QrcodeSupportedFormats;
    const h = new Html5Qrcode('tmp', { verbose:false, formatsToSupport:[F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF] });
    const txt = await h.scanFile(f, false);
    try { h.clear(); } catch (_) {}
    if (!okForMode(txt)) return msg('err', t('bad'));
    await handle(txt);
  } catch (err) { msg('err', t('photoFail')); }
};

// ===== انتخاب قفسه =====
$('pick').onchange = e => { setShelf(e.target.value); force = ''; if (shelf) msg('ok', t('curShelfMsg', { s:shelf })); };

// ===== دوربین گوشی =====
let fast = false, stream = null, det = null;
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function loadDet(){
  if (det) return det;
  try { const m = await import('https://cdn.jsdelivr.net/npm/barcode-detector@3/+esm'); const C = m.BarcodeDetector || m.default; det = new C({ formats:FORMATS }); } catch (e) { det = null; }
  return det;
}
async function stopAll(){
  fast = false;
  if (stream) { stream.getTracks().forEach(x => x.stop()); stream = null; }
  $('vid').srcObject = null; $('fastbox').hidden = true;
  if (qr) { await qr.stop().catch(() => {}); try { qr.clear(); } catch (_) {} qr = null; $('reader').hidden = true; }
  $('cam').textContent = t('cam');
}
async function startFast(){
  const d = await loadDet(); if (!d) return false;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio:false, video:{ facingMode:'environment', width:{ ideal:1920 }, height:{ ideal:1080 } } });
    const v = $('vid'); v.srcObject = stream; await v.play();
    try { await stream.getVideoTracks()[0].applyConstraints({ advanced:[{ focusMode:'continuous' }] }); } catch (_) {}
    await d.detect(v);
  } catch (e) { if (stream) { stream.getTracks().forEach(x => x.stop()); stream = null; } return false; }
  $('fastbox').hidden = false; fast = true;
  (async () => {
    const v = $('vid');
    while (fast) {
      try {
        if (v.readyState >= 2 && !busy) {
          const r = await d.detect(v), txt = r.map(x => x.rawValue).find(okForMode), now = Date.now();
          if (txt && !(txt === last && now - lastT < 2500)) { busy = true; last = txt; lastT = now; try { await handle(txt); } finally { busy = false; } }
        }
      } catch (_) {}
      await sleep(60);
    }
  })();
  return true;
}
async function startLegacy(){
  const F = Html5QrcodeSupportedFormats;
  qr = new Html5Qrcode('reader', { verbose:false, experimentalFeatures:{ useBarCodeDetectorIfSupported:true },
    formatsToSupport:[F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF] });
  $('reader').hidden = false;
  try {
    await qr.start({ facingMode:'environment' }, { fps:15, qrbox:(w, h) => ({ width:Math.floor(w * 0.92), height:Math.floor(Math.min(h * 0.6, w * 0.5)) }),
      videoConstraints:{ facingMode:'environment', width:{ ideal:1920 }, height:{ ideal:1080 } } }, async txt => {
      const now = Date.now();
      if (!okForMode(txt) || busy || (txt === last && now - lastT < 2500)) return;
      busy = true; last = txt; lastT = now; try { await handle(txt); } finally { busy = false; }
    });
  } catch (e) { await stopAll(); msg('err', t('camFail')); }
}
$('cam').onclick = async () => {
  if (qr || fast) return stopAll();
  $('cam').textContent = t('camX'); const mm = $('msg'); mm.removeAttribute('data-i'); mm.className = ''; mm.textContent = t('camPrep');
  if (await startFast()) mm.textContent = t('camHint'); else { mm.textContent = t('camHint'); await startLegacy(); }
};

// ===== انتخاب چندگانه و حذف گروهی =====
function renderBulk(){ $('bulk').hidden = sel.size === 0; document.body.classList.toggle('bulk', sel.size > 0); $('bulkn').textContent = t('selN', { n:sel.size }); }
document.addEventListener('change', e => { const c = e.target.closest('.ck'); if (!c) return; c.checked ? sel.add(c.dataset.k) : sel.delete(c.dataset.k); renderBulk(); });
$('bulkX').onclick = () => { sel.clear(); document.querySelectorAll('.ck').forEach(c => { c.checked = false; }); renderBulk(); };
$('bulkAll').onclick = () => { document.querySelectorAll('.ck').forEach(c => { if (c.offsetParent !== null) { c.checked = true; sel.add(c.dataset.k); } }); renderBulk(); };
$('bulkDel').onclick = async () => {
  const keys = [...sel], ids = keys.filter(k => k[0] === 'u').map(k => +k.slice(2)), grp = keys.filter(k => k[0] === 'b').map(k => k.slice(2).split('@'));
  let n = ids.length; grp.forEach(([b, s]) => { n += (shelfData[s] && shelfData[s][b]) || 0; });
  if (!n || !confirm(t('bulkQ', { n }))) return;
  let done = 0;
  if (ids.length) { const { data, error } = await db.from('units').delete().in('id', ids).select('id'); if (error) return msg('err', t('errPre') + error.message); done += (data || []).length; }
  for (const [b, s] of grp) { const { data, error } = await db.from('units').delete().eq('barcode', b).eq('shelf', s).eq('status', 'in_stock').select('id'); if (error) return msg('err', t('errPre') + error.message); done += (data || []).length; }
  if (!done) return msg('err', t('delDenied'));
  sel.clear(); renderBulk(); msg('ok', t('delDone', { n:done })); loadRecent(); if (mode === 'shelves') loadShelves(); if (mode === 'del' && delBarcode) showDel(delBarcode);
};

// ===== منو و تنظیمات =====
const closeMenu = () => document.body.classList.remove('menu');
$('burger').onclick = () => document.body.classList.toggle('menu');
$('bd').onclick = closeMenu;
$('mExport').onclick = () => { closeMenu(); doExport(); };
$('mImport').onclick = () => { closeMenu(); $('impfile').click(); };
$('mProducts').onclick = () => { closeMenu(); $('pfile').click(); };
$('mSet').onclick = () => { $('setbox').hidden = !$('setbox').hidden; };
$('mOut').onclick = async () => { await db.auth.signOut(); location.reload(); };
$('langseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.lang = b.dataset.l; saveS(); applyLang(); };
$('setbox').addEventListener('click', e => {
  const c = e.target.closest('.sw button'); if (c) { S.accent = c.dataset.c; saveS(); applyAccent(); renderSettings(); return; }
  const g = e.target.closest('.tgl'); if (g) { S[g.dataset.k] = !S[g.dataset.k]; saveS(); applyAccent(); renderSettings(); }
});
function renderSettings(){
  $('sw').innerHTML = Object.keys(PAL).map(k => `<button data-c="${k}" class="${S.accent === k ? 'on' : ''}" title="${PN[S.lang][k]}" aria-label="${PN[S.lang][k]}" style="background:rgb(${PAL[k][0]});color:rgb(${PAL[k][0]})"></button>`).join('');
  document.querySelectorAll('.tgl').forEach(g => g.classList.toggle('on', !!S[g.dataset.k]));
  [...$('langseg').children].forEach(b => b.classList.toggle('on', b.dataset.l === S.lang));
}
function makeIcon(){
  const p = PAL[S.accent] || PAL.red, c = document.createElement('canvas'); c.width = c.height = 180; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 180, 180); bg.addColorStop(0, `rgba(${p[0]},.3)`); bg.addColorStop(1, '#000');
  g.fillStyle = bg; g.fillRect(0, 0, 180, 180); g.fillStyle = `rgb(${p[0]})`;
  [[34,10],[50,4],[60,12],[78,5],[90,10],[106,4],[116,12],[134,6]].forEach(([x, w]) => g.fillRect(x, 50, w, 70));
  g.fillRect(22, 28, 136, 7); g.fillRect(22, 132, 136, 7);
  const u = c.toDataURL('image/png');
  ['apple-touch-icon', 'icon'].forEach(rel => { let l = document.querySelector(`link[rel="${rel}"]`); if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l); } l.href = u; });
}
function applyAccent(){
  const p = PAL[S.accent] || PAL.red, st = document.documentElement.style;
  st.setProperty('--rgb', p[0]); st.setProperty('--brand2', p[1]); st.setProperty('--on', p[2]);
  document.documentElement.classList.toggle('noanim', !S.anim); makeIcon();
}
function applyLang(){
  const fa = S.lang === 'fa', h = document.documentElement;
  h.lang = S.lang; h.dir = fa ? 'rtl' : 'ltr'; h.style.setProperty('--off', fa ? '-110%' : '110%'); h.style.setProperty('--sgn', fa ? -1 : 1);
  document.querySelectorAll('[data-i]').forEach(x => { x.textContent = t(x.dataset.i); });
  document.querySelectorAll('[data-ip]').forEach(x => { x.placeholder = t(x.dataset.ip); });
  document.title = t('appName'); $('pick').options[0].text = '—'; if (!qr && !fast) $('cam').textContent = t('cam'); renderSettings();
  if (!$('app').hidden) { loadRecent(); if (mode === 'shelves') loadShelves(); if (mode === 'count') renderCount(); if (mode === 'del' && delBarcode) showDel(delBarcode); }
}

// ===== شروع برنامه =====
let rt; const refresh = () => { clearTimeout(rt); rt = setTimeout(() => { loadRecent(); if (mode === 'shelves') loadShelves(); }, 500); };
async function startApp(session){
  email = session.user.email; $('who').textContent = email;
  $('login').hidden = true; $('app').hidden = false; await loadNames(); loadRecent(); focusScan();
  if (!sub) sub = db.channel('units').on('postgres_changes', { event:'*', schema:'public', table:'units' }, refresh).subscribe();
}
$('login').addEventListener('submit', async e => { e.preventDefault();
  const { data, error } = await db.auth.signInWithPassword({ email:$('em').value, password:$('pw').value });
  if (error) $('lerr').textContent = t('loginErr'); else startApp(data.session); });
applyAccent(); applyLang();
if (!window.NO_AUTOBOOT) db.auth.getSession().then(({ data }) => data.session ? startApp(data.session) : ($('login').hidden = false));
