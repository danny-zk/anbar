// ===== پیشنهاد قفسه‌ی درست هنگام آدرس‌دهی اشتباه (smart-shelf.js) =====
(function(){
  console.log('[smart-shelf.js] loaded');

  // override کردن scanIn
  if (typeof scanIn === 'function') {
    const _scanIn = scanIn;
    window.scanIn = async function(code){
      const up = code.toUpperCase();

      // اگه قفسه‌ست، همون رفتار قبلی
      if (SHELF_LIKE.test(up)) return _scanIn(code);

      // اگه قفسه انتخاب نشده
      if (!shelf) return _scanIn(code);

      // چک مدل: آیا در قفسه‌ی دیگه‌ایه؟
      const model = code.slice(0, 8);
      const { data: otherShelves } = await db.from('units')
        .select('shelf')
        .eq('model', model)
        .eq('status', 'in_stock')
        .neq('shelf', shelf)
        .limit(1);

      if (otherShelves && otherShelves.length) {
        const other = otherShelves[0].shelf;
        // پیام خطا با دکمه‌ی «برو به قفسه X»
        showWrongShelfMsg(code, other);
        return;
      }

      // بقیه‌ی حالت‌ها رو به scanIn اصلی بسپار
      return _scanIn(code);
    };
  }

  function showWrongShelfMsg(code, otherShelf){
    const m = document.getElementById('msg');
    if (!m) return;

    // ساخت پیام با دکمه
    m.removeAttribute('data-i');
    m.className = 'err';
    m.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;align-items:stretch;width:100%">
        <div>آدرس‌دهی اشتباه! این مدل در قفسه <b>${esc(otherShelf)}</b> است. ثبت نشد.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button id="gotoShelfBtn" class="gobtn" style="padding:8px 14px;min-width:0">برو به قفسه ${esc(otherShelf)}</button>
          <button id="forceScanBtn" class="gobtn alt" style="padding:8px 14px;min-width:0">ثبت اجباری در ${esc(shelf)}</button>
        </div>
      </div>
    `;

    // دکمه‌ی «برو به قفسه»
    document.getElementById('gotoShelfBtn').onclick = () => {
      setShelf(otherShelf);
      force = '';
      msg('ok', `قفسه فعلی: ${otherShelf}`);
      // ذخیره‌ی بارکد برای اسکن بعدی (اختیاری)
      const input = document.getElementById('s');
      if (input) { input.value = code; input.focus(); }
    };

    // دکمه‌ی «ثبت اجباری»
    document.getElementById('forceScanBtn').onclick = async () => {
      force = code;
      try {
        await _scanInOriginal(code);
        msg('ok', `ثبت اجباری شد: ${code} در ${shelf}`);
      } catch (err) {
        msg('err', 'خطا: ' + err.message);
      }
    };

    if (typeof beep === 'function') beep(false);
  }

  // تابع کمکی برای ثبت اجباری
  let _scanInOriginal = null;
  if (typeof scanIn === 'function') {
    // scanIn اصلی که override کردیم
    _scanInOriginal = scanIn;
  }

  // اگه `setShelf` رو override کرده باشیم (از zones.js)، اینجا هم لازم نیست
  console.log('[smart-shelf.js] ready');
})();
