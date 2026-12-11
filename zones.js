// ===== تصویر ناحیه‌ی قفسه‌ها (zones.js) — بعد از bulk.js و branch.js لود می‌شود =====
// ناحیه‌ها را اینجا تعریف کنید: قفسه‌هایی که حرف اولشان بین from و to است، عکس همان ناحیه را می‌گیرند.
// عکس‌های خودتان را با همین اسم‌ها کنار بقیه‌ی فایل‌ها در گیت‌هاب آپلود کنید؛ اگر نبودند، یک تصویر ساخته‌شده نشان داده می‌شود.
const ZONES = [
  { from:'A', to:'D', img:'zone1.jpg', fa:'ناحیه‌ی ۱ — A1 تا D4', en:'Zone 1 — A1 to D4', hue:'#e5252f' },
  { from:'E', to:'L', img:'zone2.jpg', fa:'ناحیه‌ی ۲ — E1 تا L4', en:'Zone 2 — E1 to L4', hue:'#2d7dff' },
  { from:'M', to:'O', img:'zone3.jpg', fa:'ناحیه‌ی ۳ — M1 تا O5', en:'Zone 3 — M1 to O5', hue:'#1fbf75' } ];
const zoneIdx = name => { const c = String(name).trim().toUpperCase()[0] || ''; return ZONES.findIndex(z => c >= z.from && c <= z.to); };
const zoneLabel = i => ZONES[i][S.lang === 'fa' ? 'fa' : 'en'];

// تصویر جایگزین (اگر عکسی آپلود نشده باشد): قفسه‌ی ۳ بعدی‌نما با رنگ همان ناحیه
const artBox = (r, c, z) => { const j = (c * 7 + r * 3) % 3, h = 34 - j * 6;
  return `<rect x="${86 + c * 80 + (r % 2) * 10}" y="${60 + r * 62 - h}" width="${52 + ((c + r) % 3) * 10}" height="${h}" rx="3" fill="${z.hue}" fill-opacity=".22" stroke="${z.hue}" stroke-width="2"/>`; };
const ART = ZONES.map(z => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${z.hue}" stop-opacity=".55"/><stop offset="1" stop-color="#05060a"/></linearGradient></defs><rect width="640" height="320" fill="url(#g)"/>` +
  [0, 1, 2, 3].map(r => `<rect x="70" y="${60 + r * 62}" width="500" height="6" fill="${z.hue}"/>` + [0, 1, 2, 3, 4, 5].map(c => artBox(r, c, z)).join('')).join('') +
  `<rect x="64" y="30" width="8" height="250" fill="${z.hue}"/><rect x="568" y="30" width="8" height="250" fill="${z.hue}"/><text x="320" y="306" text-anchor="middle" font-family="Arial" font-size="26" font-weight="700" fill="#fff">${z.from} – ${z.to}</text></svg>`));
const zimg = (i, s, cls) => `<img class="zimg ${cls}" data-z="${i}" data-s="${esc(s)}" src="${ZONES[i].img}" alt="${esc(zoneLabel(i))}" loading="lazy">`;
document.addEventListener('error', e => { const el = e.target; if (el.classList && el.classList.contains('zimg') && !el.dataset.fb) { el.dataset.fb = 1; el.src = ART[el.dataset.z]; } }, true);

const zst = document.createElement('style');
zst.textContent = `.zban{position:relative;border-radius:14px;overflow:hidden;margin-bottom:10px;height:130px;border:1px solid var(--edge);animation:rise .3s both}
.zban img{width:100%;height:100%;object-fit:cover;display:block;cursor:zoom-in}
.zban span{position:absolute;inset-inline:0;bottom:0;padding:18px 12px 8px;background:linear-gradient(transparent,rgba(0,0,0,.85));font-weight:700;font-size:13px;pointer-events:none}
.zth{width:54px;height:54px;border-radius:12px;object-fit:cover;border:2px solid var(--brand);cursor:zoom-in;box-shadow:0 0 14px var(--glow)}
.loc .zdot{width:20px;height:20px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-inline-end:6px}
.zlb{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.88);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);display:grid;place-items:center;align-content:center;gap:10px;padding:16px;animation:pop .25s}
.zlb img{max-width:100%;max-height:74vh;border-radius:18px;box-shadow:0 0 40px var(--glow)}.zlb p{margin:0;font-weight:700}`;
document.head.appendChild(zst);

// ۱) کنار «قفسه فعلی» در تب ورود به قفسه
const zth = document.createElement('img'); zth.className = 'zimg zth'; zth.hidden = true; $('shelfbig').insertAdjacentElement('afterend', zth);
function updZone(v){ const i = zoneIdx(v); if (!v || i < 0 || !SHELVES.has(String(v).toUpperCase())) { zth.hidden = true; return; }
  zth.dataset.z = i; zth.dataset.s = v; delete zth.dataset.fb; zth.src = ZONES[i].img; zth.alt = zoneLabel(i); zth.hidden = false; }
const _setShelf = setShelf; setShelf = function (v) { _setShelf(v); updZone(v); };

// ۲) بالای جزئیات هر قفسه در تب قفسه‌ها
const _showShelfDetail = showShelfDetail;
showShelfDetail = function (k) { _showShelfDetail(k); const i = zoneIdx(k);
  if (i >= 0) $('shelfdetail').insertAdjacentHTML('afterbegin', `<div class="zban">${zimg(i, k, '')}<span>${esc(k)} · ${esc(zoneLabel(i))}</span></div>`); };

// ۳) کنار هر قفسه‌ی نتیجه در جستجوی گروهی
const _renderLook = renderLook;
renderLook = function () { _renderLook(); document.querySelectorAll('#lkOut .loc').forEach(b => { const i = zoneIdx(b.dataset.s);
  if (i >= 0 && !b.querySelector('.zdot')) b.insertAdjacentHTML('afterbegin', zimg(i, b.dataset.s, 'zdot')); }); };

// بزرگ کردن عکس با لمس
document.addEventListener('click', e => {
  const im = e.target.closest('.zimg'); if (im && !im.closest('.zlb') && !im.classList.contains('zdot')) {
    const i = +im.dataset.z, w = document.createElement('div'); w.className = 'zlb';
    w.innerHTML = `<img class="zimg" data-z="${i}" src="${im.src}" alt=""><p>${esc(im.dataset.s)} · ${esc(zoneLabel(i))}</p>`; w.onclick = () => w.remove(); document.body.appendChild(w); }
});
updZone(shelf); applyLang();
