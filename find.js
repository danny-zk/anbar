// ===== جستجوی بارکد با نتایج قابل حذف (find.js) — بعد از zones.js لود می‌شود =====
(function(){
  console.log('[find.js] loaded');

  // ظرف نتایج
  const box = document.createElement('div');
  box.id = 'findresults';
  box.style.cssText = 'margin-top:12px';
  const scanPanel = document.getElementById('scanpanel');
  if (scanPanel) scanPanel.insertAdjacentElement('afterend', box);

  // گرفتن فرم سرچ و جلوگیری از scanFind قدیمی در حالت find
  const form = document.getElementById('f');
  const input = document.getElementById('s');
  if (!form || !input) { console.warn('[find.js] form not found'); return; }

  // شنونده capture: قبل از شنونده‌ی اصلی، اجرا می‌شه
  form.addEventListener('submit', async (e) => {
    if (typeof mode === 'undefined' || mode !== 'find') return;
    // فقط اگه بارکد معتبر باشه
    const code = input.value.trim();
    if (!code) return;
    if (!/^\d{8,14}$/.test(code)) return; // okForMode برای find
    e.preventDefault();
    e.stopImmediatePropagation();
    input.value = '';
    await renderFindResults(code);
    if (!qr && !fast) input.focus();
  }, true); // capture = true

  // پاک کردن نتایج وقتی مود عوض می‌شه یا تب عوض می‌شه
  document.getElementById('tabs')?.addEventListener('click', () => {
    setTimeout(() => { if (typeof mode !== 'undefined' && mode !== 'find') box.innerHTML = ''; }, 50);
  });

  async function renderFindResults(code){
    box.innerHTML = `<p class="mute">در حال جستجو...</p>`;
    try {
      const { data, error } = await db.from('units')
        .select('barcode,shelf')
        .eq('model', code.slice(0, 8))
        .eq('status', 'in_stock');
      if (error) throw error;
      if (!data || !data.length) {
        box.innerHTML = `<p class="mute">این مدل در انبار موجود نیست</p>`;
        return;
      }

      const by = {};
      data.forEach(r => {
        by[r.shelf] = by[r.shelf] || { total: 0, exact: 0 };
        by[r.shelf].total++;
        if (r.barcode === code) by[r.shelf].exact++;
      });

      const sorted = Object.entries(by).sort((a, b) =>
        (typeof ALL !== 'undefined' ? ALL.indexOf(a[0]) - ALL.indexOf(b[0]) : a[0].localeCompare(b[0]))
      );

      const name = (typeof nameOf === 'function' && nameOf(code)) ? nameOf(code) : '';

      const rows = sorted.map(([shelf, c]) => `
        <div class="findrow" data-shelf="${esc(shelf)}" data-barcode="${esc(code)}"
             style="display:flex;gap:8px;align-items:center;padding:10px;border-bottom:1px solid rgba(255,255,255,.1);flex-wrap:wrap">
          <div style="flex:1;min-width:140px">
            <b>قفسه ${esc(shelf)}</b>
            <span class="mute" style="font-size:13px"> — ${c.exact} عدد از همین بارکد${c.total > c.exact ? ` (${c.total} از کل مدل)` : ''}</span>
          </div>
          <input type="number" min="1" max="${c.exact}" value="1" inputmode="numeric" class="findqty"
                 style="width:72px;padding:8px;text-align:center;direction:ltr;border-radius:10px;background:rgba(0,0,0,.4);color:var(--ink);border:1px solid rgba(229,37,47,.6);font-family:inherit">
          <button class="gobtn finddel" style="padding:8px 14px;min-width:0">حذف</button>
        </div>
      `).join('');

      box.innerHTML = `<h2>نتایج جستجو${name ? ' — ' + esc(name) : ''} <span class="mute" style="font-size:13px">(${esc(code)})</span></h2>${rows}`;

      box.querySelectorAll('.finddel').forEach(btn => {
        btn.onclick = async () => {
          const row = btn.closest('.findrow');
          const shelf = row.dataset.shelf, bc = row.dataset.barcode;
          const qtyInp = row.querySelector('.findqty');
          const qty = parseInt(qtyInp.value, 10) || 0;
          const max = parseInt(qtyInp.max, 10) || 0;

          if (qty < 1) return msg('err', 'تعداد باید حداقل ۱ باشد');
          if (qty > max) return msg('err', `فقط ${max} عدد از این بارکد در قفسه ${shelf} هست`);

          if (!confirm(`${qty} عدد از بارکد ${bc} در قفسه ${shelf} برای همیشه حذف شود؟`)) return;

          btn.disabled = true;
          try {
            const { data: units, error: e1 } = await db.from('units')
              .select('id')
              .eq('barcode', bc)
              .eq('shelf', shelf)
              .eq('status', 'in_stock')
              .order('created_at')
              .limit(qty);
            if (e1) throw e1;
            if (!units || units.length < qty) throw new Error(`فقط ${units ? units.length : 0} عدد پیدا شد`);

            const ids = units.map(u => u.id);
            const { data: del, error: e2 } = await db.from('units')
              .delete()
              .in('id', ids)
              .select('id');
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
