// ===== تم، رنگ پس‌زمینه و تصویر ۳ بعدی انبار (theme3d.js) — آخرین فایل لود می‌شود =====
Object.assign(I.fa, { sBg:'رنگ پس‌زمینه', s3d:'تصویر ۳ بعدی انبار' });
Object.assign(I.en, { sBg:'Background color', s3d:'3D warehouse scene' });
const BG = { black:['#000000', 'مشکی', 'Black'], midnight:['#050a1c', 'سرمه‌ای', 'Midnight'], violet:['#0d0620', 'بنفش تیره', 'Deep violet'], forest:['#03130d', 'سبز تیره', 'Forest'],
  graphite:['#141416', 'گرافیت', 'Graphite'], wine:['#1a0509', 'شرابی', 'Wine'], ocean:['#021418', 'اقیانوسی', 'Ocean'], brown:['#140c05', 'قهوه‌ای', 'Brown'] };
if (S.bg === undefined) S.bg = 'black';
if (S.scene3d === undefined) S.scene3d = false;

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
let T3 = null;
function load3D(cb){
  if (window.THREE) return cb();
  const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'; s.onload = cb; s.onerror = () => {}; document.head.appendChild(s);
}
function build3D(){
  const cv = document.createElement('canvas'); cv.id = 'scene3d';
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:.8';
  document.body.prepend(cv);
  let renderer; try { renderer = new THREE.WebGLRenderer({ canvas:cv, alpha:true, antialias:true }); } catch (e) { cv.remove(); return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .1, 100), rack = new THREE.Group(), lineM = [], faceM = [], floaters = [];
  cam.position.set(0, 1.2, 11); scene.add(rack);
  const col = () => new THREE.Color('rgb(' + (PAL[S.accent] || PAL.red)[0] + ')');
  const mkBox = (w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d), grp = new THREE.Group();
    const fm = new THREE.MeshBasicMaterial({ color:col(), transparent:true, opacity:.07, depthWrite:false }), lm = new THREE.LineBasicMaterial({ color:col(), transparent:true, opacity:.85 });
    faceM.push(fm); lineM.push(lm); grp.add(new THREE.Mesh(g, fm), new THREE.LineSegments(new THREE.EdgesGeometry(g), lm)); return grp;
  };
  const addBox = (w, h, d, x, y, z, parent) => { const b = mkBox(w, h, d); b.position.set(x, y, z); (parent || rack).add(b); return b; };
  const W = 6, H = 5, D = 1.6, LV = 4; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) addBox(.12, H, .12, x, 0, z);               // ستون‌ها
  for (let i = 0; i <= LV; i++) addBox(W, .08, D, 0, -H / 2 + i * H / LV, 0);                                  // طبقه‌ها
  for (let lv = 0; lv < LV; lv++) { let x = -W / 2 + .35;                                                       // کارتن‌ها
    while (x < W / 2 - .6) { const w = .5 + rnd() * .6, h = .45 + rnd() * .4, d = .7 + rnd() * .6;
      if (rnd() > .18) addBox(w, h, d, x + w / 2, -H / 2 + lv * H / LV + .04 + h / 2, (rnd() - .5) * .3); x += w + .08 + rnd() * .12; } }
  for (let i = 0; i < 6; i++) { const f = addBox(.45, .45, .45, 0, 0, 0, scene); f.userData = { a:rnd() * 6.28, r:4 + rnd() * 2, y:(rnd() - .5) * 5, s:.18 + rnd() * .25 }; floaters.push(f); }
  rack.rotation.y = .6;
  let base = { x:3.2, y:0, s:1 }, raf = 0, last = 0;
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    base = w / h < 1 ? { x:0, y:2.3, s:.6 } : { x:3.2, y:0, s:1 }; rack.scale.setScalar(base.s); rack.position.x = base.x; };
  resize(); addEventListener('resize', resize);
  const draw = () => { rack.position.y = base.y + Math.min(scrollY, 1500) * .0015; renderer.render(scene, cam); };
  const tick = t => { raf = requestAnimationFrame(tick); const dt = Math.min(.05, (t - last) / 1000); last = t; rack.rotation.y += dt * .12;
    floaters.forEach(f => { const u = f.userData; u.a += dt * u.s; f.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(u.a * 2) * .3, Math.sin(u.a) * u.r * .5 - 1); f.rotation.x += dt * .3; f.rotation.y += dt * .4; }); draw(); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const start = () => { stop(); if (!S.anim || document.hidden) draw(); else { last = performance.now(); raf = requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', () => { if (S.scene3d) start(); });
  const setColor = () => { const c = col(); lineM.forEach(m => m.color.copy(c)); faceM.forEach(m => m.color.copy(c)); };
  return { cv, start, stop, setColor };
}
function apply3D(){
  if (!S.scene3d) { if (T3) { T3.stop(); T3.cv.style.display = 'none'; } return; }
  if (T3) { T3.cv.style.display = ''; T3.setColor(); T3.start(); return; }
  load3D(() => { if (T3 || !S.scene3d) return; T3 = build3D(); if (T3) { T3.setColor(); T3.start(); } });
}
const _applyAccent = applyAccent; applyAccent = function () { _applyAccent(); applyBg(); apply3D(); };
applyBg(); renderBg(); apply3D(); applyLang();
