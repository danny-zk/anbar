// ===== جستجوی بارکد با نتایج قابل حذف (find.js) — نسخه اصلاح‌شده =====
(function(){
  console.log('[find.js] loaded');

  const box = document.createElement('div');
  box.id = 'findresults';
  box.style.cssText = 'margin-top:12px';
  const scanPanel = document.getElementById('scanpanel');
  if (scanPanel) scanPanel.insertAdjacentElement('afterend', box);

  const form = document.getElementById('f');
  const input = document.getElementById('s');
  if (!form || !input) { console.warn('[find.js] form not found'); return; }

  form.addEventListener('submit', async (e) => {
    if (typeof mode === 'undefined' || mode !== 'find') return;
    const code = input.value.trim();
    if (!code) return;
    if (!/^\d{8,14}$/.test(code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    input.value = '';
    await renderFindResults(code);
    if (!qr && !fast) input.focus();
  }, true);

  document.getElementById('tabs')?.addEventListener('click', () => {
    setTimeout(() => { if (typeof mode !== 'undefined' && mode !== 'find') box.innerHTML = ''; }, 50);
  });

  // هماهنگ با runLook در bulk.js
  const lkVariants = c => (c.length >= 11 && c.length <= 12) ? [c, c.padStart(13, '0')] : [c];
  const lkModel = c => lkVariants(c).slice(-1)[0].slice(0, 8);

  async function renderFindResults(code){
    box.innerHTML = `<p class="mute">در حال جستجو...</p>`;
    try {
      const variants = lkVariants(code);
      const model = lkModel(code);

      // ۱) جستجو با barcode دقیق
      let rows = [];
      {
        const { data, error } = await db.from('units')
          .select('barcode,shelf')
          .eq('status', 'in_stock')
          .in('barcode', variants);
        if (error) throw error;
        rows = data || [];
      }

      // ۲) اگه نبود، با model
      let usedModelOnly = false;
      if (!rows.length) {
        const { data, error } = await db.from('units')
          .select('barcode,shelf')
          .eq('status', 'in_stock')
          .eq('model', model);
        if (error) throw error;
        rows = data || [];
        usedModelOnly = true;
      }

      if (!rows.length) {
        box.innerHTML = `<p class="mute">این مدل در انبار موجود نیست</p>`;
        return;
      }

      const by = {};
      rows.forEach(r => {
        by[r.shelf] = by[r.shelf] || { total: 0, exact: 0 };
        by[r.shelf].total++;
        if (variants.includes(r.barcode)) by[r.shelf].exact++;
      });

      const sorted = Object.entries(by).sort((a, b) =>
        (typeof ALL !== 'undefined' ? ALL.indexOf(a[0]) - ALL.indexOf(b[0]) : a[0].localeCompare(b[0]))
      );

      const name = (typeof nameOf === 'function' && nameOf(code)) ? nameOf(code) : '';
      const note = usedModelOnly ? ' <span class="mute" style="font-size:12px">(همین مدل)</span>' : '';

      const rowsHtml = sorted.map(([shelf, c]) => {
        // تعداد قابل حذف: اگه exact>0، همون exact؛ وگرنه کل total مدل
        const deletable = c.exact > 0 ? c.exact : c.total;
        const bcToDelete = c.exact > 0 ? code : ''; // اگه exact=0، باید با model حذف کنیم
        return `
        <div class="findrow" data-shelf="${esc(shelf)}" data-barcode="${esc(code)}"
             data-exact="${c.exact}" data-total="${c.total}"
             style="display:flex;gap:8px;align-items:center;padding:10px;border-bottom:1px solid rgba(255,255,255,.1);flex-wrap:wrap">
          <div style="flex:1;min-width:140px">
            <b>قفسه ${esc(shelf)}</b>
            <span class="mute" style="font-size:13px"> — ${c.exact} عدد از همین بارکد${c.total > c.exact ? ` (${c.total} از کل مدل)` : ''}</span>
          </div>
          <input type="number" min="1" max="${deletable}" value="1" inputmode="numeric" class="findqty"
                 style="width:72px;padding:8px;text-align:center;direction:ltr;border-radius:10px;background:rgba(0,0,0,.4);color:var(--ink);border:1px solid rgba(229,37,47,.6);font-family:inherit">
          <button class="gobtn finddel" style="padding:8px 14px;min-width:0">حذف</button>
        </div>`;
      }).join('');

      box.innerHTML = `<h2>نتایج جستجو${name ? ' — ' + esc(name) : ''}${note} <span class="mute" style="font-size:13px">(${esc(code)})</span></h2>${rowsHtml}`;

      box.querySelectorAll('.finddel').forEach(btn => {
        btn.onclick = async () => {
          const row = btn.closest('.findrow');
          const shelf = row.dataset.shelf;
          const exact = parseInt(row.dataset.exact, 10) || 0;
          const total = parseInt(row.dataset.total, 10) || 0;
          const qtyInp = row.querySelector('.findqty');
          const qty = parseInt(qtyInp.value, 10) || 0;
          const max = parseInt(qtyInp.max, 10) || 0;

          if (qty < 1) return msg('err', 'تعداد باید حداقل ۱ باشد');
          if (qty > max) return msg('err', `فقط ${max} عدد در این قفسه هست`);

          const what = exact > 0
            ? `${qty} عدد از بارکد ${code}`
            : `${qty} عدد از مدل ${model}`;

          if (!confirm(`${what} در قفسه ${shelf} برای همیشه حذف شود؟`)) return;

          btn.disabled = true;
          try {
            // پیدا کردن idها: اگه exact، با barcode؛ وگرنه با model
            let query = db.from('units').select('id')
              .eq('shelf', shelf)
              .eq('status', 'in_stock');
            if (exact > 0) {
              query = query.eq('barcode', code);
            } else {
              query = query.eq('model', model);
            }
            const { data: units, error: e1 } = await query.order('created_at').limit(qty);
            if (e1) throw e1;
            if (!units || units.length < qty) throw new Error(`فقط ${units ? units.length : 0} عدد پیدا شد`);

            const ids = units.map(u => u.id);
            const { data: del, error: e2 } = await db.from('units').delete().in('id', ids).select('id');
            if (e2) throw e2;
            if (!del || del.length < qty) throw new Error('حذف نشد. اجازه‌ی حذف را در Supabase بررسی کنید');

            msg('ok', `${del.length} عدد حذف شد`);
            await renderFindResults(code);
            if (typeof loadRecent === 'function') loadRecent();
          } catch (err) {
            msg('err', 'خطا: ' + err.message);
            btn.disabled = false;
          }
        };
      });
    } catch (err) {
      box.innerHTML = `<p style="color:var(--err)">خطا: ${esc(err.message)}</p>`;
    }
  }

  console.log('[find.js] ready');
})();
