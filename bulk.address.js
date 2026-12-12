// ===== آدرس‌دهی خودکار از اکسل (bulk-address.js) v2 =====
(function(){
  console.log('[bulk-address] v2 loaded');
  const MAX_PER_SHELF = 20;
  const MALE_RANGE = ['A','B','C','D'];
  const FEMALE_RANGE = ['E','F','G','H'];
  const CATEGORY_RULES = [
    { words: ['اسنیکرز','کتانی','بوت','کفش','صندل','دمپایی','نیم‌بوت','نیم بوت'], cat: 'کفش' },
    { words: ['شلوارک','شلوار'], cat: 'شلوار' },
    { words: ['تیشرت','تی شرت','تاپ','پلوشرت'], cat: 'تیشرت' },
    { words: ['پیراهن'], cat: 'پیراهن' },
    { words: ['دامن'], cat: 'دامن' },
    { words: ['شورت'], cat: 'شورت' },
    { words: ['کیف','کوله','ساک'], cat: 'کیف' },
    { words: ['کلاه','شال','روسری'], cat: 'کلاه' },
    { words: ['کاردیگان','سوئتشرت','هودی','پلیور','بلوز','بافت','ژاکت'], cat: 'بافت' },
    { words: ['کاپشن','بارانی','پالتو','جکت','وست','کت'], cat: 'کت' },
  ];
  function detectCategory(p){ const n = String(p||'').toLowerCase(); for (const r of CATEGORY_RULES) for (const w of r.words) if (n.includes(w)) return r.cat; return 'سایر'; }
  function detectGender(p){ const n = String(p||''); if (n.includes('زنانه')) return 'F'; if (n.includes('مردانه')) return 'M'; return null; }
  function getArticle(c){ return String(c||'').replace(/\D/g,'').slice(0,8); }
  function shelvesFor(g){
    const range = g === 'F' ? FEMALE_RANGE : MALE_RANGE;
    if (typeof ALL === 'undefined' || !ALL.length) {
      const out = []; for (const x of range) for (let i=1;i<=4;i++) out.push(x+i); return out;
    }
    return ALL.filter(s => range.includes(s[0]));
  }
  async function loadShelfData(){
    const { data, error } = await db.from('units').select('shelf,barcode').eq('status','in_stock');
    if (error) throw error;
    const counts = {}, shelfCats = {};
    (data||[]).forEach(r => {
      counts[r.shelf] = (counts[r.shelf]||0)+1;
      const name = (typeof nameOf === 'function') ? nameOf(r.barcode) : '';
      const cat = detectCategory(name);
      shelfCats[r.shelf] = shelfCats[r.shelf] || {};
      shelfCats[r.shelf][cat] = (shelfCats[r.shelf][cat]||0)+1;
    });
    return { counts, shelfCats };
  }
  async function loadArticleShelfMap(articles){
    if (!articles.length) return {};
    const map = {};
    for (let i=0;i<articles.length;i+=50){
      const chunk = articles.slice(i,i+50);
      const { data, error } = await db.from('units').select('model,shelf').eq('status','in_stock').in('model', chunk);
      if (error) throw error;
      (data||[]).forEach(r => { map[r.model] = r.shelf; });
    }
    return map;
  }
  async function planAddressing(rows){
    const { counts, shelfCats } = await loadShelfData();
    const articles = [...new Set(rows.map(r => getArticle(r.PartCode)).filter(Boolean))];
    const articleMap = await loadArticleShelfMap(articles);
    const articleTargetShelf = {};
    for (const art of articles) {
      if (articleMap[art]) { articleTargetShelf[art] = articleMap[art]; continue; }
      const sample = rows.find(r => getArticle(r.PartCode) === art);
      const gender = detectGender(sample.PartName);
      const category = detectCategory(sample.PartName);
      const shelves = shelvesFor(gender);
      const sameCat = shelves.filter(s => (shelfCats[s]||{})[category] > 0);
      const pool = sameCat.length ? sameCat : shelves;
      pool.sort((a,b) => (counts[a]||0) - (counts[b]||0));
      let chosen = pool.find(s => (counts[s]||0)+1 <= MAX_PER_SHELF) || pool[0];
      articleTargetShelf[art] = chosen;
    }
    const plan = [];
    for (const row of rows) {
      const art = getArticle(row.PartCode);
      const gender = detectGender(row.PartName);
      const category = detectCategory(row.PartName);
      const qty = Math.max(1, parseInt(row.Quantity,10)||1);
      let shelf = articleTargetShelf[art];
      const shelves = shelvesFor(gender);
      if ((counts[shelf]||0)+qty > MAX_PER_SHELF) {
        const sameCat = shelves.filter(s => (shelfCats[s]||{})[category] > 0);
        const pool = sameCat.length ? sameCat : shelves;
        const sorted = pool.slice().sort((a,b) => (counts[a]||0) - (counts[b]||0));
        for (const s of sorted) if ((counts[s]||0)+qty <= MAX_PER_SHELF) { shelf = s; break; }
      }
      counts[shelf] = (counts[shelf]||0)+qty;
      shelfCats[shelf] = shelfCats[shelf] || {};
      shelfCats[shelf][category] = (shelfCats[shelf][category]||0)+qty;
      plan.push({
        date: row.Date, partCode: row.PartCode, partName: row.PartName, qty, article: art, gender, category, shelf,
        status: articleMap[art] ? 'موجود' : 'جدید',
        warning: ((counts[shelf]||0) > MAX_PER_SHELF) ? `قفسه ${shelf} بیش از ${MAX_PER_SHELF}` : ''
      });
    }
    return plan;
  }
  const box = document.createElement('div');
  box.id = 'bulkaddr'; box.className = 'panel'; box.style.display = 'none';
  const app = document.getElementById('app');
  if (app) app.appendChild(box);
  let plan = [];
  function renderPlan(){
    if (!plan.length) { box.innerHTML = ''; return; }
    const rowsHtml = plan.map((r,i) => `
      <tr style="border-bottom:1px solid rgba(255,255,255,.1)">
        <td style="padding:6px"><input type="checkbox" class="addr-ck" data-i="${i}"></td>
        <td style="padding:6px;font-size:12px">${esc(r.date||'')}</td>
        <td style="padding:6px;font-family:monospace;direction:ltr;font-size:12px">${esc(r.partCode)}</td>
        <td style="padding:6px;font-size:12px">${esc(r.partName)}</td>
        <td style="padding:6px;text-align:center"><input type="number" class="addr-qty" data-i="${i}" value="${r.qty}" min="1" style="width:60px;padding:4px;text-align:center;direction:ltr;background:rgba(0,0,0,.3);color:var(--ink);border:1px solid rgba(255,255,255,.2);border-radius:6px"></td>
        <td style="padding:6px;text-align:center">
          <select class="addr-shelf" data-i="${i}" style="padding:4px;background:rgba(0,0,0,.3);color:var(--ink);border:1px solid rgba(255,255,255,.2);border-radius:6px;font-family:inherit">
            ${shelvesFor(r.gender).map(s => `<option ${s===r.shelf?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        <td style="padding:6px;text-align:center;font-size:12px">${r.gender==='F'?'زنانه':'مردانه'}</td>
        <td style="padding:6px;text-align:center;font-size:11px;color:var(--brand)">${esc(r.category)}</td>
        <td style="padding:6px;text-align:center;font-size:11px;color:${r.status==='جدید'?'var(--brand)':'var(--mute)'}">${r.status}</td>
        <td style="padding:6px;text-align:center;font-size:11px;color:var(--warn)">${esc(r.warning)}</td>
      </tr>`).join('');
    box.innerHTML = `
      <h2 style="margin:0 0 8px">پیش‌نمایش آدرس‌دهی — ${plan.length} ردیف</h2>
      <div style="max-height:50vh;overflow:auto;border:1px solid rgba(255,255,255,.1);border-radius:8px">
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead style="position:sticky;top:0;background:rgba(0,0,0,.6);z-index:1">
            <tr><th style="padding:6px"><input type="checkbox" id="
