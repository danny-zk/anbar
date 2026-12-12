// ===== آدرس‌دهی خودکار از اکسل (bulk-address.js) v2 =====
// وابسته به: bcore.js, branch.js, XLSX
(function(){
  console.log('[bulk-address] v2 loaded');

  const MAX_PER_SHELF = 20;
  const MALE_RANGE = ['A','B','C','D'];
  const FEMALE_RANGE = ['E','F','G','H'];

  // ===== تشخیص نوع کالا از نام =====
  // ترتیب مهمه: کلمات طولانی‌تر اول
  const CATEGORY_RULES = [
    // کفش
    { words: ['اسنیکرز','کتانی','بوت','کفش','صندل','دمپایی','نیم‌بوت','نیم بوت'], cat: 'کفش' },
    // شلوار
    { words: ['شلوارک','شلوار'], cat: 'شلوار' },
    // تیشرت و تاپ
    { words: ['تیشرت','تی شرت','تاپ','پلوشرت'], cat: 'تیشرت' },
    // پیراهن
    { words: ['پیراهن'], cat: 'پیراهن' },
    // دامن
    { words: ['دامن'], cat: 'دامن' },
    // شورت
    { words: ['شورت'], cat: 'شورت' },
    // کیف
    { words: ['کیف','کوله','ساک'], cat: 'کیف' },
    // کلاه
    { words: ['کلاه','شال','روسری'], cat: 'کلاه' },
    // بافت و پلیور
    { words: ['کاردیگان','سوئتشرت','هودی','پلیور','بلوز','بافت','ژاکت'], cat: 'بافت' },
    // کاپشن و کت
    { words: ['کاپشن','بارانی','پالتو','جکت','وست','کت'], cat: 'کت' },
  ];

  function detectCategory(partName){
    const n = String(partName || '').toLowerCase();
    for (const rule of CATEGORY_RULES) {
      for (const w of rule.words) {
        if (n.includes(w)) return rule.cat;
      }
    }
    return 'سایر';
  }

  // تشخیص جنسیت
  function detectGender(partName){
    const n = String(partName || '');
    if (n.includes('زنانه')) return 'F';
    if (n.includes('مردانه')) return 'M';
    return null;
  }

  function getArticle(partCode){
    return String(partCode || '').replace(/\D/g, '').slice(0, 8);
  }

  function shelvesFor(gender){
    const range = gender === 'F' ? FEMALE_RANGE : MALE_RANGE;
    if (typeof ALL === 'undefined' || !ALL.length) {
      const out = [];
      for (const g of range) for (let i = 1; i <= 4; i++) out.push(g + i);
      return out;
    }
    return ALL.filter(s => range.includes(s[0]));
  }

  // شمارش موجودی هر قفسه + نوع کالاهای هر قفسه
  async function loadShelfData(){
    const { data, error } = await db.from('units')
      .select('shelf,model,barcode')
      .eq('status', 'in_stock');
    if (error) throw error;

    const counts = {};       // shelf -> total count
    const shelfCats = {};    // shelf -> { cat: count }

    // برای تشخیص نوع، از نام کالا استفاده می‌کنیم (از names)
    // ولی names در حافظه‌ی local هست، پس مستقیم از DB نمی‌خونیم
    // راه‌حل: برای هر shelf، barcode ها رو بگیریم و از nameOf استفاده کنیم
    (data || []).forEach(r => {
      counts[r.shelf] = (counts[r.shelf] || 0) + 1;
      const name = (typeof nameOf === 'function') ? nameOf(r.barcode) : '';
      const cat = detectCategory(name);
      shelfCats[r.shelf] = shelfCats[r.shelf] || {};
      shelfCats[r.shelf][cat] = (shelfCats[r.shelf][cat] || 0) + 1;
    });

    return { counts, shelfCats };
  }

  // آرتیکل -> قفسه فعلی
  async function loadArticleShelfMap(articles){
    if (!articles.length) return {};
    const map = {};
    for (let i = 0; i < articles.length; i += 50) {
      const chunk = articles.slice(i, i + 50);
      const { data, error } = await db.from('units')
        .select('model,shelf')
        .eq('status', 'in_stock')
        .in('model', chunk);
      if (error) throw error;
      (data || []).forEach(r => { map[r.model] = r.shelf; });
    }
    return map;
  }

  // الگوریتم اصلی
  async function planAddressing(rows){
    const { counts, shelfCats } = await loadShelfData();
    const articles = [...new Set(rows.map(r => getArticle(r.PartCode)).filter(Boolean))];
    const articleMap = await loadArticleShelfMap(articles);

    // برای هر آرتیکل، قفسه انتخاب کن
    const articleTargetShelf = {};
    for (const art of articles) {
      if (articleMap[art]) {
        articleTargetShelf[art] = articleMap[art];
        continue;
      }
      const sample = rows.find(r => getArticle(r.PartCode) === art);
      const gender = detectGender(sample.PartName);
      const category = detectCategory(sample.PartName);
      const shelves = shelvesFor(gender);

      // اولویت ۱: قفسه‌های هم‌جنسیت که هم‌نوع دارن
      const sameCat = shelves.filter(s => (shelfCats[s] || {})[category] > 0);
      // اولویت ۲: قفسه‌های هم‌جنسیت (هر نوع)
      const pool = sameCat.length ? sameCat : shelves;

      // از بین pool، کم‌تعدادترین که جا داره
      pool.sort((a, b) => (counts[a] || 0) - (counts[b] || 0));
      let chosen = pool.find(s => (counts[s] || 0) + 1 <= MAX_PER_SHELF) || pool[0];
      articleTargetShelf[art] = chosen;
    }

    // برای هر ردیف، قفسه نهایی
    const plan = [];
    for (const row of rows) {
      const art = getArticle(row.PartCode);
      const gender = detectGender(row.PartName);
      const category = detectCategory(row.PartName);
      const qty = Math.max(1, parseInt(row.Quantity, 10) || 1);
      let shelf = articleTargetShelf[art];
      const shelves = shelvesFor(gender);

      // اگه ظرفیت پر شد، قفسه‌ی بعدی که هم‌نوع داره و جا داره
      if ((counts[shelf] || 0) + qty > MAX_PER_SHELF) {
        const sameCat = shelves.filter(s => (shelfCats[s] || {})[category] > 0);
        const pool = sameCat.length ? sameCat : shelves;
        const sorted = pool.slice().sort((a, b) => (counts[a] || 0) - (counts[b] || 0));
        for (const s of sorted) {
          if ((counts[s] || 0) + qty <= MAX_PER_SHELF) { shelf = s; break; }
        }
      }
      counts[shelf] = (counts[shelf] || 0) + qty;
      // اضافه کردن به shelfCats
      shelfCats[shelf] = shelfCats[shelf] || {};
      shelfCats[shelf][category] = (shelfCats[shelf][category] || 0) + qty;

      plan.push({
        date: row.Date,
        partCode: row.PartCode,
        partName: row.PartName,
        qty,
        article: art,
        gender,
        category,
        shelf,
        status: articleMap[art] ? 'موجود' : 'جدید',
        warning: ((counts[shelf] || 0) > MAX_PER_SHELF) ? `قفسه ${shelf} بیش از ${MAX_PER_SHELF}` : ''
      });
    }
    return plan;
  }

  // ===== UI (همون قبلی با اضافه شدن ستون دسته) =====
  const box = document.createElement('div');
  box.id = 'bulkaddr';
  box.className = 'panel';
  box.style.display = 'none';
  const app = document.getElementById('app');
  if (app) app.appendChild(box);

  let plan = [];

  function renderPlan(){
    if (!plan.length) { box.innerHTML = ''; return; }
    const rowsHtml = plan.map((r, i) => `
      <tr data-i="${i}" style="border-bottom:1px solid rgba(255,255,255,.1)">
        <td style="padding:6px"><input type="checkbox" class="addr-ck" data-i="${i}"></td>
        <td style="padding:6px;font-size:12px">${esc(r.date || '')}</td>
        <td style="padding:6px;font-family:monospace;direction:ltr;font-size:12px">${esc(r.partCode)}</td>
        <td style="padding:6px;font-size:12px">${esc(r.partName)}</td>
        <td style="padding:6px;text-align:center"><input type="number" class="addr-qty" data-i="${i}" value="${r.qty}" min="1" style="width:60px;padding:4px;text-align:center;direction:ltr;background:rgba(0,0,0,.3);color:var(--ink);border:1px solid rgba(255,255,255,.2);border-radius:6px"></td>
        <td style="padding:6px;text-align:center">
          <select class="addr-shelf" data-i="${i}" style="padding:4px;background:rgba(0,0,0,.3);color:var(--ink);border:1px solid rgba(255,255,255,.2);border-radius:6px;font-family:inherit">
            ${shelvesFor(r.gender).map(s => `<option ${s === r.shelf ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
        <td style="padding:6px;text-align:center;font-size:12px">${r.gender === 'F' ? 'زنانه' : 'مردانه'}</td>
        <td style="padding:6px;text-align:center;font-size:11px;color:var(--brand)">${esc(r.category)}</td>
        <td style="padding:6px;text-align:center;font-size:11px;color:${r.status === 'جدید' ? 'var(--brand)' : 'var(--mute)'}">${r.status}</td>
        <td style="padding:6px;text-align:center;font-size:11px;color:var(--warn)">${esc(r.warning)}</td>
      </tr>
    `).join('');

    box.innerHTML = `
      <h2 style="margin:0 0 8px">پیش‌نمایش آدرس‌دهی — ${plan.length} ردیف</h2>
      <div style="max-height:50vh;overflow:auto;border:1px solid rgba(255,255,255,.1);border-radius:8px">
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead style="position:sticky;top:0;background:rgba(0,0,0,.6);z-index:1">
            <tr>
              <th style="padding:6px"><input type="checkbox" id="addr-ck-all"></th>
              <th style="padding:6px">تاریخ</th>
              <th style="padding:6px">بارکد</th>
              <th style="padding:6px">نام</th>
              <th style="padding:6px">تعداد</th>
              <th style="padding:6px">قفسه</th>
              <th style="padding:6px">جنسیت</th>
              <th style="padding:6px">دسته</th>
              <th style="padding:6px">وضعیت</th>
              <th style="padding:6px">هشدار</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="btnrow" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="gobtn" id="addr-confirm">تایید و افزودن به انبار</button>
        <button class="gobtn alt" id="addr-export">دانلود گزارش اکسل</button>
        <button class="gobtn alt" id="addr-cancel">انصراف</button>
        <span id="addr-progress" class="mute" style="margin-inline-start:auto"></span>
      </div>
    `;

    box.querySelectorAll('.addr-qty').forEach(inp => {
      inp.onchange = () => { const i = +inp.dataset.i; plan[i].qty = Math.max(1, parseInt(inp.value, 10) || 1); };
    });
    box.querySelectorAll('.addr-shelf').forEach(sel => {
      sel.onchange = () => { const i = +sel.dataset.i; plan[i].shelf = sel.value; plan[i].warning = ''; };
    });
    box.querySelector('#addr-ck-all').onchange = e => {
      box.querySelectorAll('.addr-ck').forEach(c => { c.checked = e.target.checked; });
    };

    const bulkBtn = document.createElement('button');
    bulkBtn.className = 'gobtn alt';
    bulkBtn.textContent = 'تغییر قفسه انتخاب‌شده‌ها';
    bulkBtn.onclick = () => {
      const sel = [...box.querySelectorAll('.addr-ck')].filter(c => c.checked).map(c => +c.dataset.i);
      if (!sel.length) return alert('هیچ ردیفی انتخاب نشده');
      const target = prompt('قفسه‌ی مقصد را وارد کنید (مثلاً A2):');
      if (!target) return;
      const t = target.trim().toUpperCase();
      sel.forEach(i => { plan[i].shelf = t; plan[i].warning = ''; });
      renderPlan();
    };
    box.querySelector('#addr-confirm').parentNode.insertBefore(bulkBtn, box.querySelector('#addr-confirm'));

    box.querySelector('#addr-confirm').onclick = doConfirm;
    box.querySelector('#addr-export').onclick = doExport;
    box.querySelector('#addr-cancel').onclick = () => { box.style.display = 'none'; plan = []; };
  }

  async function doConfirm(){
    if (!plan.length) return;
    const total = plan.reduce((s, r) => s + r.qty, 0);
    if (!confirm(`${total} واحد در ${plan.length} ردیف به انبار اضافه شود؟`)) return;
    const btn = box.querySelector('#addr-confirm');
    const prog = box.querySelector('#addr-progress');
    btn.disabled = true;

    const inserts = [];
    for (const r of plan) for (let i = 0; i < r.qty; i++) inserts.push({ barcode: r.partCode, shelf: r.shelf });

    let done = 0;
    try {
      for (let i = 0; i < inserts.length; i += 500) {
        const chunk = inserts.slice(i, i + 500);
        const { error } = await db.from('units').insert(chunk);
        if (error) throw error;
        done += chunk.length;
        prog.textContent = `${done} / ${inserts.length}`;
      }
      msg('ok', `${done} واحد با موفقیت به انبار اضافه شد`);
      if (typeof pushUndo === 'function') {
        const barcodes = [...new Set(plan.map(r => r.partCode))];
        pushUndo(`افزودن ${done} واحد از اکسل`, async () => {
          for (const bc of barcodes) {
            const { data } = await db.from('units').select('id').eq('barcode', bc).order('created_at', { ascending: false }).limit(plan.filter(r => r.partCode === bc).reduce((s, r) => s + r.qty, 0));
            if (data && data.length) await db.from('units').delete().in('id', data.map(x => x.id));
          }
        });
      }
      if (typeof loadRecent === 'function') loadRecent();
      if (typeof loadShelves === 'function') loadShelves();
      plan = [];
      box.style.display = 'none';
    } catch (err) {
      msg('err', 'خطا: ' + err.message + ` (${done} تا ثبت شد)`);
    } finally { btn.disabled = false; }
  }

  function doExport(){
    if (!plan.length) return;
    const rows = plan.map(r => ({
      'تاریخ': r.date || '',
      'بارکد': r.partCode,
      'نام کالا': r.partName,
      'آرتیکل': r.article,
      'جنسیت': r.gender === 'F' ? 'زنانه' : 'مردانه',
      'دسته': r.category,
      'تعداد': r.qty,
      'قفسه': r.shelf,
      'وضعیت': r.status,
      'هشدار': r.warning || ''
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'آدرس‌دهی');
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.writeFile(wb, 'address-' + new Date().toISOString().slice(0, 10) + '.xlsx');
  }

  async function onFile(f){
    box.style.display = '';
    box.innerHTML = `<p class="mute">در حال خواندن فایل...</p>`;
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });
      if (!raw.length) throw new Error('فایل خالی است');

      const sample = raw[0];
      const cols = Object.keys(sample);
      const dateCol = cols.find(c => /date|تاریخ/i.test(c)) || cols[0];
      const codeCol = cols.find(c => /partcode|barcode|بارکد|کد/i.test(c)) || cols[1];
      const nameCol = cols.find(c => /partname|name|نام/i.test(c)) || cols[2];
      const qtyCol  = cols.find(c => /quantity|qty|تعداد/i.test(c)) || cols[3];

      const rows = raw.map(r => ({
        Date: r[dateCol],
        PartCode: String(r[codeCol]).trim(),
        PartName: String(r[nameCol] || '').trim(),
        Quantity: parseInt(r[qtyCol], 10) || 1
      })).filter(r => r.PartCode && r.PartCode.length >= 8);

      if (!rows.length) throw new Error('هیچ ردیف معتبری نیست');

      plan = await planAddressing(rows);
      renderPlan();
    } catch (err) {
      box.innerHTML = `<p style="color:var(--err)">خطا: ${esc(err.message)}</p>`;
    }
  }

  function addMenuButton(){
    const mImport = document.getElementById('mImport');
    if (!mImport || document.getElementById('mAddress')) return;
    const btn = document.createElement('button');
    btn.id = 'mAddress';
    btn.className = 'mi';
    btn.textContent = 'آدرس‌دهی خودکار از اکسل';
    btn.onclick = () => { closeMenu(); document.getElementById('addrfile').click(); };
    mImport.insertAdjacentElement('afterend', btn);
  }

  const fileIn = document.createElement('input');
  fileIn.type = 'file';
  fileIn.accept = '.xlsx,.xls,.csv';
  fileIn.id = 'addrfile';
  fileIn.hidden = true;
  document.body.appendChild(fileIn);
  fileIn.onchange = e => { const f = e.target.files[0]; if (f) onFile(f); e.target.value = ''; };

  const iv = setInterval(() => {
    if (document.getElementById('mImport')) { addMenuButton(); clearInterval(iv); }
  }, 500);
  setTimeout(() => clearInterval(iv), 10000);

  console.log('[bulk-address] v2 ready');
})();
