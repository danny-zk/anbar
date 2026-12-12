// ===== افزودن آیتم به قفسه از نقشه (shelf-add.js) v3 =====
(function(){
  console.log('[shelf-add.js] v3 loaded');

  async function addItemsToShelf(shelf, barcode, qty){
    if (!shelf || !barcode) throw new Error('قفسه و بارکد الزامی است');
    if (!/^\d{8,14}$/.test(barcode)) throw new Error('بارکد باید ۸ تا ۱۴ رقم باشد');
    const n = Math.max(1, parseInt(qty, 10) || 1);

    const model = barcode.slice(0, 8);
    const { data: otherShelves } = await db.from('units')
      .select('shelf')
      .eq('model', model)
      .eq('status', 'in_stock')
      .neq('shelf', shelf)
      .limit(1);

    if (otherShelves && otherShelves.length) {
      return { action: 'wrong', otherShelf: otherShelves[0].shelf, barcode, qty: n };
    }

    const { count, error: e1 } = await db.from('units')
      .select('id', { count: 'exact', head: true })
      .eq('shelf', shelf)
      .eq('status', 'in_stock');
    if (e1) throw e1;
    if ((count || 0) + n > 20) {
      if (!confirm(`قفسه ${shelf} الان ${count} عدد دارد. با ${n} عدد جدید، از ۲۰ بیشتر می‌شود. ادامه؟`)) return { action: 'cancel' };
    }

    const arr = [];
    for (let i = 0; i < n; i++) arr.push({ barcode, shelf });
    const { data, error } = await db.from('units').insert(arr).select('id');
    if (error) throw error;
    if (!data || data.length !== n) throw new Error('همه‌ی ردیف‌ها ثبت نشد');

    if (typeof pushUndo === 'function') {
      const ids = data.map(x => x.id);
      pushUndo(`افزودن ${n} عدد ${barcode} به ${shelf}`, async () => {
        const { error: e2 } = await db.from('units').delete().in('id', ids);
        if (e2) throw e2;
      });
    }
    sessionStorage.removeItem('shelfDataCache');
    return { action: 'ok', count: n };
  }

  if (typeof showShelfDetail === 'function') {
    const _showShelfDetail = showShelfDetail;
    window.showShelfDetail = function(k){
      _showShelfDetail(k);
      setTimeout(() => {
        const detail = document.getElementById('shelfdetail');
        if (!detail) return;
        const old = detail.querySelector('#add-to-shelf');
        if (old) old.remove();

        const addBox = document.createElement('div');
        addBox.id = 'add-to-shelf';
        addBox.style.cssText = 'margin-top:12px;padding:12px;border:1px dashed rgba(255,255,255,.3);border-radius:12px;background:rgba(255,255,255,.03)';
        addBox.innerHTML = `
          <h2 style="margin:0 0 8px;font-size:14px">افزودن آیتم جدید به قفسه ${esc(k)}</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input id="add-bc" type="text" inputmode="numeric" placeholder="بارکد (۸ تا ۱۴ رقم)" autocomplete="off"
                   style="flex:1;min-width:160px;padding:10px;direction:ltr;text-align:center;background:rgba(0,0,0,.4);color:var(--ink);border:1px solid rgba(229,37,47,.6);border-radius:10px;font-family:inherit;font-size:16px">
            <input id="add-qty" type="number" min="1" value="1" inputmode="numeric" placeholder="تعداد"
                   style="width:80px;padding:10px;text-align:center;direction:ltr;background:rgba(0,0,0,.4);color:var(--ink);border:1px solid rgba(255,255,255,.2);border-radius:10px;font-family:inherit;font-size:16px">
            <button id="add-go" class="gobtn" style="padding:10px 18px;min-width:0">افزودن</button>
          </div>
          <div id="add-msg" class="mute" style="margin:6px 0 0;font-size:12px"></div>
        `;
        detail.appendChild(addBox);

        const bcInput = addBox.querySelector('#add-bc');
        const qtyInput = addBox.querySelector('#add-qty');
        const msgEl = addBox.querySelector('#add-msg');
        const goBtn = addBox.querySelector('#add-go');
        bcInput.focus();

        bcInput.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); qtyInput.focus(); qtyInput.select(); }
        });
        qtyInput.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); goBtn.click(); }
        });

        goBtn.onclick = async () => {
          const bc = bcInput.value.trim();
          const qty = qtyInput.value;
          if (!bc) { msgEl.textContent = 'بارکد را وارد کنید'; msgEl.style.color = 'var(--err)'; return; }
          goBtn.disabled = true;
          msgEl.textContent = 'در حال افزودن...';
          msgEl.style.color = 'var(--mute)';
          try {
            const result = await addItemsToShelf(k, bc, qty);
            if (result.action === 'ok') {
              msgEl.textContent = `${qty} عدد ${bc} به ${k} اضافه شد`;
              msgEl.style.color = 'var(--ok, #3ddc97)';
              bcInput.value = '';
              qtyInput.value = '1';
              bcInput.focus();
              if (typeof loadShelves === 'function') loadShelves();
              if (typeof loadRecent === 'function') loadRecent();
            } else if (result.action === 'wrong') {
              msgEl.innerHTML = `
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">
                  <div style="color:var(--err)">⚠️ این مدل در قفسه <b>${esc(result.otherShelf)}</b> موجود است.</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="gobtn" id="gotoOtherBtn" style="padding:6px 12px;min-width:0;font-size:13px">برو به قفسه ${esc(result.otherShelf)}</button>
                    <button class="gobtn alt" id="forceAddBtn" style="padding:6px 12px;min-width:0;font-size:13px">ثبت اجباری در ${esc(k)}</button>
                  </div>
                </div>
              `;
              msgEl.style.color = '';
              document.getElementById('gotoOtherBtn').onclick = () => {
                if (typeof loadShelves === 'function') loadShelves();
                const cell = document.querySelector(`.cell[data-s="${result.otherShelf}"]`);
                if (cell) cell.click();
                setTimeout(() => {
                  const m = document.getElementById('add-msg');
                  if (m) { m.textContent = `قفسه ${result.otherShelf} باز شد — بارکد را دوباره وارد کنید`; m.style.color = 'var(--mute)'; }
                  const inp = document.getElementById('add-bc');
                  if (inp) { inp.value = result.barcode; inp.focus(); }
                }, 200);
              };
              document.getElementById('forceAddBtn').onclick = async () => {
                try {
                  const arr = [];
                  for (let i = 0; i < result.qty; i++) arr.push({ barcode: result.barcode, shelf: k });
                  const { data, error } = await db.from('units').insert(arr).select('id');
                  if (error) throw error;
                  if (typeof pushUndo === 'function') {
                    const ids = data.map(x => x.id);
                    pushUndo(`افزودن ${result.qty} عدد ${result.barcode} به ${k}`, async () => {
                      await db.from('units').delete().in('id', ids);
                    });
                  }
                  sessionStorage.removeItem('shelfDataCache');
                  msgEl.textContent = `${result.qty} عدد ${result.barcode} به ${k} اضافه شد`;
                  msgEl.style.color = 'var(--ok, #3ddc97)';
                  bcInput.value = '';
                  qtyInput.value = '1';
                  if (typeof loadShelves === 'function') loadShelves();
                  if (typeof loadRecent === 'function') loadRecent();
                } catch (err) {
                  msgEl.textContent = 'خطا: ' + err.message;
                  msgEl.style.color = 'var(--err)';
                }
              };
            } else {
              msgEl.textContent = 'لغو شد';
              msgEl.style.color = 'var(--mute)';
            }
          } catch (err) {
            msgEl.textContent = 'خطا: ' + err.message;
            msgEl.style.color = 'var(--err, #e5252f)';
          } finally {
            goBtn.disabled = false;
          }
        };
      }, 50);
    };
  }

  console.log('[shelf-add.js] v3 ready');
})();
