// ===== مشخص کردن تعداد قبل از هر حذف (qty.js) — بعد از bulk.js و suggest.js لود می‌شود =====
Object.assign(I.fa, { qTitle:'چند واحد حذف شود؟', qAll:'همه ({n})', qDel:'حذف {n} واحد', qFixed:'{n} ردیف انتخاب‌شده' });
Object.assign(I.en, { qTitle:'How many units to delete?', qAll:'All ({n})', qDel:'Delete {n} unit(s)', qFixed:'{n} selected row(s)' });
const qst = document.createElement('style');
qst.textContent = `.qd{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.65);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);display:grid;place-items:center;padding:16px}
.qbox{width:min(100%,460px);max-height:86vh;display:flex;flex-direction:column;background:rgba(14,14,16,.94);border:1px solid rgba(var(--rgb),.7);border-radius:20px;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.7),0 0 26px var(--glow);animation:pop .25s}
.qlist{overflow:auto;margin:8px 0}.qrow{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:13px}
.qs{display:flex;gap:4px;align-items:center}.qs button{width:34px;height:34px;border-radius:10px;border:1px solid var(--edge);background:var(--glass);color:var(--ink);font-size:18px;cursor:pointer}
.qs .qall{width:auto;padding:0 8px;font-size:12px}.qs input{width:56px!important;margin:0!important;padding:6px!important;font-size:16px!important;text-align:center}`;
document.head.appendChild(qst);

// پنجره‌ی انتخاب تعداد: rows = [{label, sub, max, def, fixed}] ← خروجی: آرایه‌ی تعدادها یا null (انصراف)
function qtyDialog(rows){
  return new Promise(resolve => {
    const w = document.createElement('div'); w.className = 'qd';
    w.innerHTML = `<div class="qbox"><h2>${t('qTitle')}</h2><div class="qlist">` + rows.map((r, i) => r.fixed ?
      `<div class="qrow"><span class="nm"><span>${r.label}</span></span><b class="cnt">${r.max}</b></div>` :
      `<div class="qrow" data-i="${i}"><span class="nm"><span>${r.label}</span><small>${r.sub}</small></span><div class="qs"><button data-d="-1">−</button><input type="number" min="0" max="${r.max}" value="${r.def}" inputmode="numeric"><button data-d="1">+</button><button class="qall" data-all="1">${t('qAll', { n:r.max })}</button></div></div>`).join('') +
      `</div><div class="btnrow"><button class="gobtn danger" id="qOk"></button><button class="gobtn alt" id="qNo">${t('cancel')}</button></div></div>`;
    document.body.appendChild(w);
    const vals = () => rows.map((r, i) => r.fixed ? r.max : Math.max(0, Math.min(r.max, parseInt(w.querySelector(`.qrow[data-i="${i}"] input`).value) || 0)));
    const upd = () => { const n = vals().reduce((a, b) => a + b, 0); $('qOk').textContent = t('qDel', { n }); $('qOk').disabled = n === 0; };
    w.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const row = b.closest('.qrow[data-i]');
      if (row) { const i = +row.dataset.i, el = row.querySelector('input'), cur = parseInt(el.value) || 0;
        if (b.dataset.d) el.value = Math.max(0, Math.min(rows[i].max, cur + +b.dataset.d)); if (b.dataset.all) el.value = rows[i].max; upd(); return; }
      if (b.id === 'qOk') { const v = vals(); w.remove(); resolve(v); } else if (b.id === 'qNo') { w.remove(); resolve(null); }
    });
    w.addEventListener('input', upd); upd();
  });
}
// حذف n واحد موجود از یک بارکد (در یک قفسه‌ی مشخص، یا هر جا)
async function delUnits(barcode, sh, n){
  let q = db.from('units').select('id').eq('barcode', barcode).eq('status', 'in_stock').order('created_at').limit(n);
  if (sh) q = q.eq('shelf', sh);
  const { data, error } = await q; if (error) throw error;
  const ids = (data || []).map(r => r.id); if (!ids.length) return 0;
  const r = await db.from('units').delete().in('id', ids).select('id'); if (r.error) throw r.error; return r.data.length;
}
function finishDel(done){
  if (!done) return msg('err', t('delDenied'));
  sel.clear(); renderBulk(); msg('ok', t('delDone', { n:done })); loadRecent(); if (mode === 'shelves') loadShelves(); if (mode === 'lookup') runLook();
}

// ۱) سطل کنار هر کالا در جستجوی گروهی
const _lkClick = $('lkOut').onclick;
$('lkOut').onclick = async e => {
  const d = e.target.closest('.del'); if (!d) return _lkClick.call($('lkOut'), e);
  const r = lastRes.find(x => x.code === d.dataset.b); if (!r) return;
  const v = await qtyDialog(r.locs.map(l => ({ label:esc(nameOf(r.code) || r.code), sub:esc(l.shelf) + ' · ' + l.n, max:l.n, def:r.locs.length === 1 ? 1 : 0 })));
  if (!v) return;
  let done = 0; try { for (let i = 0; i < v.length; i++) if (v[i]) done += await delUnits(r.code, r.locs[i].shelf, v[i]); } catch (err) { return msg('err', t('errPre') + err.message); }
  finishDel(done);
};
// ۲) سطل کنار هر کالا در تب قفسه‌ها
const _shelfAct = shelfAct;
shelfAct = async function (k, b, a) {
  if (a !== 'del') return _shelfAct(k, b, a);
  const max = (shelfData[k] && shelfData[k][b]) || 0; if (!max) return msg('err', t('notIn'));
  const v = await qtyDialog([{ label:esc(nameOf(b) || b), sub:esc(k) + ' · ' + max, max, def:1 }]); if (!v) return;
  try { finishDel(await delUnits(b, k, v[0])); } catch (err) { msg('err', t('errPre') + err.message); }
};
// ۳) حذف گروهی (نوار پایین) با مربع‌های انتخاب
$('bulkDel').onclick = async () => {
  const keys = [...sel], ids = keys.filter(k => k[0] === 'u').map(k => +k.slice(2)), rows = [], plan = [];
  keys.filter(k => k[0] === 'a').forEach(k => { const c = k.slice(2), r = lastRes.find(x => x.code === c);
    (r ? r.locs : []).forEach(l => { rows.push({ label:esc(nameOf(c) || c), sub:esc(l.shelf) + ' · ' + l.n, max:l.n, def:l.n }); plan.push([c, l.shelf]); }); });
  keys.filter(k => k[0] === 'b').forEach(k => { const [c, s] = k.slice(2).split('@'), n = (shelfData[s] && shelfData[s][c]) || 0;
    if (n) { rows.push({ label:esc(nameOf(c) || c), sub:esc(s) + ' · ' + n, max:n, def:n }); plan.push([c, s]); } });
  if (ids.length) { rows.push({ label:t('qFixed', { n:ids.length }), max:ids.length, fixed:true }); plan.push(null); }
  if (!rows.length) return;
  const v = await qtyDialog(rows); if (!v) return;
  let done = 0;
  try { for (let i = 0; i < rows.length; i++) { if (!v[i]) continue;
      if (plan[i] === null) { const r = await db.from('units').delete().in('id', ids).select('id'); if (r.error) throw r.error; done += r.data.length; }
      else done += await delUnits(plan[i][0], plan[i][1], v[i]); } } catch (err) { return msg('err', t('errPre') + err.message); }
  finishDel(done);
};
applyLang();
