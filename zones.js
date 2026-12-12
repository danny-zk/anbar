// ===== تصویر ناحیه‌ی قفسه‌ها + چرخش ۳۶۰ + زوم روی قفسه + اسکرول متحرک (zones.js) =====
// تنظیم ناحیه‌ها: from/to = حرف اول قفسه‌ها، cols = تعداد قفسه در هر ردیف عکس (۱ تا cols از چپ به راست)،
// ردیف‌ها (حرف‌ها) از بالا به پایین عکس‌اند. اگر عکس شما برعکس است flipX / flipY را true کنید.
const ZONES = [
  { from:'A', to:'D', cols:4, img:'zone1.jpg', fa:'ناحیه‌ی ۱ — A1 تا D4', en:'Zone 1 — A1 to D4', hue:'#e5252f' },
  { from:'E', to:'L', cols:4, img:'zone2.jpg', fa:'ناحیه‌ی ۲ — E1 تا L4', en:'Zone 2 — E1 to L4', hue:'#2d7dff' },
  { from:'M', to:'O', cols:5, img:'zone3.jpg', fa:'ناحیه‌ی ۳ — M1 تا O5', en:'Zone 3 — M1 to O5', hue:'#1fbf75' } ];
ZONES.forEach(z => { z.rows = []; for (let c = z.from.charCodeAt(0); c <= z.to.charCodeAt(0); c++) z.rows.push(String.fromCharCode(c)); });
const zoneIdx = name => { const c = String(name).trim().toUpperCase()[0] || ''; return ZONES.findIndex(z => c >= z.from && c <= z.to); };
const zoneLabel = i => ZONES[i][S.lang === 'fa' ? 'fa' : 'en'];
// جای قفسه داخل عکس (کسری از ۰ تا ۱)
function shelfPos(name, i){
  const z = ZONES[i], s = String(name).trim().toUpperCase(), r = Math.max(0, z.rows.indexOf(s[0])), n = parseInt((s.match(/(\d+)$/) || [])[1]) || 1, c = Math.min(z.cols - 1, Math.max(0, n - 1));
  let x = (c + .5) / z.cols, y = (r + .5) / z.rows.length; if (z.flipX) x = 1 - x; if (z.flipY) y = 1 - y; return { x, y };
}
const zoomK = i => ZONES[i].rows.length >= 6 ? 3.2 : 2.4;

// تصویر جایگزین (اگر عکسی آپلود نشده باشد): قفسه‌بندی با اسم هر قفسه، همان رنگ ناحیه
const ART = ZONES.map(z => { const R = z.rows.length, C = z.cols, cw = 640 / C, ch = 360 / R; let s = '';
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const x = c * cw, y = r * ch, bw = cw * (.35 + ((c * 5 + r * 3) % 4) * .08), bh = ch * (.3 + ((c * 3 + r * 5) % 3) * .1);
    s += `<rect x="${x + 4}" y="${y + 4}" width="${cw - 8}" height="${ch - 8}" rx="6" fill="${z.hue}" fill-opacity=".08" stroke="${z.hue}" stroke-opacity=".7" stroke-width="2"/>` +
      `<rect x="${x + cw * .12}" y="${y + ch - 4 - bh - ch * .08}" width="${bw}" height="${bh}" rx="3" fill="${z.hue}" fill-opacity=".25" stroke="${z.hue}" stroke-width="1.5"/>` +
      `<text x="${x + cw / 2}" y="${y + Math.min(ch * .3, 24)}" text-anchor="middle" font-family="Arial" font-size="${Math.min(ch * .22, 18)}" fill="#fff" fill-opacity=".85">${z.rows[r]}${c + 1}</text>`; }
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${z.hue}" stop-opacity=".5"/><stop offset="1" stop-color="#05060a"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/>${s}</svg>`); });
document.addEventListener('error', e => { const el = e.target; if (el.classList && el.classList.contains('zimg') && !el.dataset.fb) { el.dataset.fb = 1; el.src = ART[el.dataset.z]; } }, true);

const zst = document.createElement('style');
zst.textContent = `.zban{position:relative;aspect-ratio:16/9;max-height:240px;width:100%;border-radius:16px;overflow:hidden;margin-bottom:10px;border:1px solid var(--edge);background:#000;box-shadow:0 10px 26px rgba(0,0,0,.5);transform:perspective(900px) rotateX(var(--tilt,0deg));animation:zfade .4s both}
@keyframes zfade{from{opacity:0}to{opacity:1}}
@keyframes spin360{from{transform:perspective(900px) rotateY(0)}to{transform:perspective(900px) rotateY(360deg)}}
.zban.spin{animation:spin360 .9s cubic-bezier(.45,.05,.25,1)}
.zpar{position:absolute;inset:-16px 0;transform:translateY(var(--py,0px))}
.zin{position:absolute;inset:0;transform-origin:var(--ox,50%) var(--oy,50%);transform:scale(var(--zs,1));transition:transform .9s cubic-bezier(.2,.8,.2,1)}
.zin img{width:100%;height:100%;object-fit:cover;display:block}
.zpin{position:absolute;left:var(--ox);top:var(--oy);width:calc(24px / var(--zs,1));height:calc(24px / var(--zs,1));margin:calc(-12px / var(--zs,1)) 0 0 calc(-12px / var(--zs,1));border-radius:50%;border:calc(3px / var(--zs,1)) solid #fff;background:rgba(var(--rgb),.45);box-shadow:0 0 0 0 var(--glow);opacity:0;transition:opacity .4s .5s;pointer-events:none}
.zban.zoomed .zpin{opacity:1;animation:zping 1.6s infinite}
@keyframes zping{70%{box-shadow:0 0 0 calc(18px / var(--zs,1)) rgba(var(--rgb),0)}100%{box-shadow:0 0 0 0 rgba(var(--rgb),0)}}
.zban span{position:absolute;inset-inline:0;bottom:0;padding:22px 12px 8px;background:linear-gradient(transparent,rgba(0,0,0,.85));font-weight:700;font-size:13px;pointer-events:none}
.zexp{position:absolute;top:8px;inset-inline-end:8px;width:34px;height:34px;border-radius:10px;border:1px solid var(--edge);background:rgba(0,0,0,.55);color:#fff;font-size:18px;cursor:pointer;z-index:2}
.zth{width:54px;height:54px;border-radius:12px;object-fit:cover;border:2px solid var(--brand);cursor:zoom-in;box-shadow:0 0 14px var(--glow)}
.zth.spin{animation:spin360 .9s cubic-bezier(.45,.05,.25,1)}
.loc .zdot{width:20px;height:20px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-inline-end:6px}
.zlb{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.88);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);display:grid;place-items:center;align-content:center;gap:10px;padding:16px;animation:pop .25s}
.zlb img{max-width:100%;max-height:74vh;border-radius:18px;box-shadow:0 0 40px var(--glow)}.zlb p{margin:0;font-weight:700}
.noanim .zban,.noanim .zth{animation:none!important}`;
document.head.appendChild(zst);
const zimg = (i, s, cls) => `<img class="zimg ${cls}" data-z="${i}" data-s="${esc(s)}" src="${ZONES[i].img}" alt="${esc(zoneLabel(i))}" loading="lazy">`;

// ۱) عکس کوچک کنار «قفسه فعلی»: وقتی ناحیه عوض شود ۳۶۰ درجه می‌چرخد
const zth = document.createElement('img'); zth.className = 'zimg zth'; zth.hidden = true; $('shelfbig').insertAdjacentElement('afterend', zth);
let lastThumb = -1;
function updZone(v){
  const i = zoneIdx(v); if (!v || i < 0 || !SHELVES.has(String(v).toUpperCase())) { zth.hidden = true; return; }
  const change = lastThumb !== -1 && lastThumb !== i; lastThumb = i; zth.dataset.s = v; zth.alt = zoneLabel(i); zth.hidden = false;
  const put = () => { zth.dataset.z = i; delete zth.dataset.fb; zth.src = ZONES[i].img; };
  if (change && S.anim) { zth.classList.remove('spin'); void zth.offsetWidth; zth.classList.add('spin'); setTimeout(put, 420); setTimeout(() => zth.classList.remove('spin'), 950); } else put();
}
const _setShelf = setShelf; setShelf = function (v) { _setShelf(v); updZone(v); };

// ۲) بنر بالای جزئیات قفسه: چرخش ۳۶۰ هنگام عوض شدن ناحیه، زوم روی خود قفسه، اسکرول متحرک
let lastBan = -1, lastBanShelf = '', zOn = true;
const zApply = (b, on) => { b.style.setProperty('--zs', on ? zoomK(+b.dataset.z) : 1); b.classList.toggle('zoomed', on); };
const _showShelfDetail = showShelfDetail;
showShelfDetail = function (k) {
  _showShelfDetail(k); const i = zoneIdx(k); if (i < 0) { lastBanShelf = ''; return; }
  const p = shelfPos(k, i), same = k === lastBanShelf, change = lastBan !== -1 && lastBan !== i;
  $('shelfdetail').insertAdjacentHTML('afterbegin', `<div class="zban" data-z="${i}" style="--ox:${(p.x * 100).toFixed(1)}%;--oy:${(p.y * 100).toFixed(1)}%;--zs:1"><div class="zpar"><div class="zin">${zimg(i, k, 'zb')}<i class="zpin"></i></div></div><span>${esc(k)} · ${esc(zoneLabel(i))}</span><button class="zexp" aria-label="expand">⤢</button></div>`);
  const b = $('shelfdetail').querySelector('.zban'); lastBan = i;
  if (same) { b.querySelector('.zin').style.transition = 'none'; zApply(b, zOn); }                 // بازخوانی خودکار: بدون انیمیشن دوباره
  else { zOn = true; if (change && S.anim) { b.classList.add('spin'); setTimeout(() => b.classList.remove('spin'), 950); } setTimeout(() => zApply(b, true), change && S.anim ? 700 : 120); }
  lastBanShelf = k; zScroll();
};
// اسکرول متحرک: عکس کمی جابه‌جا می‌شود و بنر کمی کج می‌شود
let zTick = false;
function zScroll(){ if (zTick) return; zTick = true; requestAnimationFrame(() => { zTick = false; if (!S.anim) return;
  document.querySelectorAll('.zban').forEach(b => { const r = b.getBoundingClientRect(), p = Math.max(-1, Math.min(1, ((r.top + r.height / 2) - innerHeight / 2) / (innerHeight / 2)));
    b.style.setProperty('--py', (p * -14).toFixed(1) + 'px'); b.style.setProperty('--tilt', (p * 6).toFixed(1) + 'deg'); }); }); }
addEventListener('scroll', zScroll, { passive:true });

// ۳) کنار هر قفسه‌ی نتیجه در جستجوی گروهی
const _renderLook = renderLook;
renderLook = function () { _renderLook(); document.querySelectorAll('#lkOut .loc').forEach(b => { const i = zoneIdx(b.dataset.s);
  if (i >= 0 && !b.querySelector('.zdot')) b.insertAdjacentHTML('afterbegin', zimg(i, b.dataset.s, 'zdot')); }); };

// لمس: روی بنر = زوم/خروج از زوم؛ دکمه‌ی ⤢ یا عکس کوچک = نمایش تمام‌صفحه
document.addEventListener('click', e => {
  const open = (i, s, src) => { const w = document.createElement('div'); w.className = 'zlb'; w.innerHTML = `<img class="zimg" data-z="${i}" src="${src}" alt=""><p>${esc(s)} · ${esc(zoneLabel(i))}</p>`; w.onclick = () => w.remove(); document.body.appendChild(w); };
  const ban = e.target.closest('.zban');
  if (ban) { if (e.target.closest('.zexp')) { const im = ban.querySelector('img'); open(+ban.dataset.z, im.dataset.s, im.src); } else { zOn = !ban.classList.contains('zoomed'); zApply(ban, zOn); } return; }
  const im = e.target.closest('.zimg'); if (im && !im.closest('.zlb') && !im.classList.contains('zdot')) open(+im.dataset.z, im.dataset.s, im.src);
});
updZone(shelf); applyLang();
