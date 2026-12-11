// ===== Undo (Ctrl+Z) — برگرداندن آخرین عملیات (undo.js) — آخرین فایل لود شود =====
(function(){
  console.log('[undo.js] loaded');

  // استک عملیات (حداکثر ۲۰ تا)
  const stack = [];
  const MAX = 20;

  // ثبت یه عملیات قابل برگشت
  // type: 'delete' | 'update' | 'insert'
  window.pushUndo = function(label, undoFn){
    stack.push({ label, undoFn, time: Date.now() });
    if (stack.length > MAX) stack.shift();
    updateBtn();
  };

  // دکمه‌ی Undo در هدر
  let btn = document.getElementById('undoBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'undoBtn';
    btn.title = 'برگرداندن آخرین عملیات (Ctrl+Z)';
    btn.style.cssText = 'margin-inline-start:8px;padding:6px 12px;border-radius:10px;border:1px solid var(--edge);background:var(--glass);color:var(--ink);font-family:inherit;font-size:13px;cursor:pointer;display:none';
    btn.textContent = '↶ برگردان';
    const header = document.querySelector('header');
    if (header) header.appendChild(btn);
  }

  function updateBtn(){
    if (!btn) return;
    btn.style.display = stack.length ? '' : 'none';
    btn.textContent = stack.length ? `↶ برگردان (${stack.length})` : '↶ برگردان';
  }

  async function doUndo(){
    if (!stack.length) return;
    const last = stack.pop();
    updateBtn();
    if (!confirm(`«${last.label}» برگردانده شود؟`)) { stack.push(last); updateBtn(); return; }
    try {
      await last.undoFn();
      if (typeof msg === 'function') msg('ok', `برگردانده شد: ${last.label}`);
      if (typeof loadRecent === 'function') loadRecent();
      if (typeof mode !== 'undefined') {
        if (mode === 'shelves' && typeof loadShelves === 'function') loadShelves();
        if (mode === 'lookup' && typeof runLook === 'function') runLook();
      }
    } catch (err) {
      if (typeof msg === 'function') msg('err', 'برگرداندن نشد: ' + err.message);
      stack.push(last); updateBtn();
    }
  }

  if (btn) btn.onclick = doUndo;

  // Ctrl+Z / Cmd+Z
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      // اگه توی input هستیم، بذار مرورگر خودش undo کنه
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      e.preventDefault();
      doUndo();
    }
  });

  // ===== اتصال به توابع موجود =====

  // ۱) delRows (حذف تکی/گروهی)
  if (typeof delRows === 'function') {
    const _delRows = delRows;
    window.delRows = async function(query, question){
      // قبل از حذف، idها رو ذخیره کن
      const { data: rows } = await query.select('*');
      if (!rows || !rows.length) {
        // بذار تابع اصلی پیام خطا بده
        return _delRows(query, question);
      }
      if (!confirm(question)) return false;
      const { data: del, error } = await db.from('units').delete().in('id', rows.map(r => r.id)).select('id');
      if (error) { msg('err', 'خطا: ' + error.message); return false; }
      if (!del || !del.length) { msg('err', 'حذف نشد'); return false; }
      // ثبت در Undo
      pushUndo(`حذف ${del.length} واحد`, async () => {
        // برگرداندن با insert (بدون id، چون id خودکاره)
        const toInsert = rows.map(r => {
          const { id, ...rest } = r;
          return rest;
        });
        const { error: e2 } = await db.from('units').insert(toInsert);
        if (e2) throw e2;
      });
      msg('ok', `${del.length} ردیف حذف شد`);
      return true;
    };
  }

  // ۲) shelfAct (حذف/فروش/انتقال از تب قفسه‌ها)
  if (typeof shelfAct === 'function') {
    const _shelfAct = shelfAct;
    window.shelfAct = async function(k, b, a){
      if (a === 'del' || a === 'sale' || a === 'floor') {
        // قبل از تغییر، یه نسخه بگیر
        const { data: before } = await db.from('units').select('*').eq('shelf', k).eq('barcode', b).eq('status', 'in_stock').order('created_at').limit(1);
        if (!before || !before.length) return _shelfAct(k, b, a);
        const orig = before[0];

        if (a === 'del') {
          if (!confirm('یک واحد از این کالا برای همیشه حذف شود؟')) return;
          const { error } = await db.from('units').delete().eq('id', orig.id).select('id');
          if (error) return msg('err', 'خطا: ' + error.message);
          pushUndo(`حذف ۱ واحد از ${b}`, async () => {
            const { id, ...rest } = orig;
            const { error: e2 } = await db.from('units').insert(rest);
            if (e2) throw e2;
          });
          msg('ok', 'انجام شد');
          if (typeof loadShelves === 'function') loadShelves();
          if (typeof loadRecent === 'function') loadRecent();
          return;
        } else {
          // sale یا floor
          const status = a === 'sale' ? 'sold' : 'to_floor';
          const { error } = await db.from('units').update({ status, out_at:new Date().toISOString(), out_by:email }).eq('id', orig.id);
          if (error) return msg('err', 'خطا: ' + error.message);
          pushUndo(`خروج ۱ واحد از ${b}`, async () => {
            const { error: e2 } = await db.from('units').update({ status:'in_stock', out_at:null, out_by:null }).eq('id', orig.id);
            if (e2) throw e2;
          });
          msg('ok', 'انجام شد');
          if (typeof loadShelves === 'function') loadShelves();
          if (typeof loadRecent === 'function') loadRecent();
          return;
        }
      }
      return _shelfAct(k, b, a);
    };
  }

  // ۳) scanOut (خروج با اسکن)
  if (typeof scanOut === 'function') {
    const _scanOut = scanOut;
    window.scanOut = async function(code){
      const { data } = await db.from('units').select('id,shelf,status,out_at,out_by').eq('barcode', code).eq('status', 'in_stock').order('created_at').limit(1);
      if (!data || !data.length) return _scanOut(code);
      const before = data[0];
      const r = await _scanOut(code);
      // اگه موفق بود، Undo ثبت کن
      pushUndo(`خروج ${code} از قفسه ${before.shelf}`, async () => {
        const { error } = await db.from('units').update({ status:'in_stock', out_at:null, out_by:null }).eq('id', before.id);
        if (error) throw error;
      });
      return r;
    };
  }

  // ۴) scanIn (ورود با اسکن)
  if (typeof scanIn === 'function') {
    const _scanIn = scanIn;
    window.scanIn = async function(code){
      const beforeCount = await db.from('units').select('id', { count:'exact', head:true }).eq('barcode', code).eq('shelf', shelf);
      const r = await _scanIn(code);
      // اگه insert انجام شد (تعداد زیاد شد)
      const afterCount = await db.from('units').select('id', { count:'exact', head:true }).eq('barcode', code).eq('shelf', shelf);
      if (afterCount.count > beforeCount.count) {
        pushUndo(`ورود ${code} به قفسه ${shelf}`, async () => {
          // آخرین insert این بارکد در این قفسه رو حذف کن
          const { data: last } = await db.from('units').select('id').eq('barcode', code).eq('shelf', shelf).eq('status', 'in_stock').order('created_at', { ascending:false }).limit(1);
          if (last && last.length) {
            const { error } = await db.from('units').delete().eq('id', last[0].id);
            if (error) throw error;
          }
        });
      }
      return r;
    };
  }

  console.log('[undo.js] ready, functions patched');
})();
