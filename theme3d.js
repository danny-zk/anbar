// ===== تم، رنگ پس‌زمینه و تصویر ۳ بعدی انبار (theme3d.js) — آخرین فایل لود می‌شود =====
Object.assign(I.fa, { sBg:'رنگ پس‌زمینه', s3d:'تصویر ۳ بعدی انبار' });
Object.assign(I.en, { sBg:'Background color', s3d:'3D warehouse scene' });
const BG = { black:['#000000', 'مشکی', 'Black'], midnight:['#050a1c', 'سرمه‌ای', 'Midnight'], violet:['#0d0620', 'بنفش تیره', 'Deep violet'], forest:['#03130d', 'سبز تیره', 'Forest'],
  graphite:['#141416', 'گرافیت', 'Graphite'], wine:['#1a0509', 'شرابی', 'Wine'], ocean:['#021418', 'اقیانوسی', 'Ocean'], brown:['#140c05', 'قهوه‌ای', 'Brown'] };
if (S.bg === undefined) S.bg = 'black';
if (S.scene3d === undefined) S.scene3d = true;

// ----- استایل: زیباتر کردن ظاهر + دکمه‌های رنگ پس‌زمینه -----
const thStyle = document.createElement('style');
thStyle.textContent = `html{background:var(--bgc,#000)!important}
.panel{background:linear-gradient(160deg,rgba(255,255,255,.10),rgba(255,255,255,.03));box-shadow:0 14px 36px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.12),0 0 0 1px rgba(var(--rgb),.06)}
header b{background:linear-gradient(90deg,var(--ink) 30%,var(--brand));-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:800}
nav button{box-shadow:0 4px 14px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.1)}
nav button.on{box-shadow:0 0 24px var(--glow),inset 0 1px 0 rgba(255,255,255,.35);animation:glowp 3s ease-in-out infinite}
@keyframes glowp{50%{box-shadow:0 0 34px var(--glow),inset 0 1px 0 rgba(255,255,255,.35)}}
#map{perspective:900px}
.cell{transform:rotateX(14deg);transform-style:preserve-3d;box-shadow:0 6px 0 rgba(0,0,0,.45),0 8px 14px rgba(0,0,0,.35)}
.cell.has{box-shadow:0 6px 0 rgba(var(--rgb),.35),0 8px 18px rgba(var(--rgb),.25)}
.cell:active{transform:rotateX(0) translateY(5px)!important;box-shadow:0 1px 0 rgba(0,0,0,.45)}
.cell.sel{transform:rotateX(0) translateY(-3px)}
#msg.ok,#msg.err{backdrop-filter:blur(14px)}
.swb{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px}
.swb button{width:36px;height:36px;border-radius:50%;border:2px solid transparent;cursor:pointer;transition:transform .2s}
.swb button.on{border-color:#fff;transform:scale(1.18);box-shadow:0 0 14px rgba(255,255,255,.4)}
#scene3d{pointer-events:none}`;
document.head.appendChild(thStyle);

// ----- رنگ پس‌زمینه در تنظیمات -----
$('sw').insertAdjacentHTML('afterend', '<h2 data-i="sBg" style="margin-top:6px"></h2><div class="swb" id="bgsw"></div>');
$('setbox').insertAdjacentHTML('beforeend', '<div class="tg"><span data-i="s3d"></span><button class="tgl" data-k="scene3d"></button></div>');
function applyBg(){ document.documentElement.style.setProperty('--bgc', (BG[S.bg] || BG.black)[0]); }
function renderBg(){
  const el = $('bgsw'); if (!el) return; const li = S.lang === 'fa' ? 1 : 2;
  el.innerHTML = Object.entries(BG).map(([k, v]) => `<button data-b="${k}" class="${S.bg === k ? 'on' : ''}" title="${v[li]}" aria-label="${v[li]}" style="background:${v[0]};box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)"></button>`).join('');
}
$('setbox').addEventListener('click', e => { const b = e.target.closest('#bgsw button'); if (b) { S.bg = b.dataset.b; saveS(); applyBg(); renderBg(); } });
const _renderSettings = renderSettings; renderSettings = function () { _renderSettings(); renderBg(); };

// ----- صحنه‌ی ۳ بعدی: قفسه‌ی فلزی انبار با کارتن‌ها (three.js) -----
// (غیرفعال شده — به جای آن از shelf3d.js استفاده می‌شود)
function apply3D(){}

const _applyAccent = applyAccent; applyAccent = function () { _applyAccent(); applyBg(); };
applyBg(); renderBg(); applyLang();
