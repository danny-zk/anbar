// ===== دیباگ: بررسی اجرا و عکس‌ها =====
console.log('shelf3d.js loaded');
(function(){
  const MAP = [
    { from:'A1', to:'D4', img:'warehouseA.PNG' },
    { from:'E1', to:'L4', img:'warehouseE.PNG' },
    { from:'M1', to:'O5', img:'warehouseM.PNG' }
  ];
  console.log('MAP:', MAP);

  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:-2;pointer-events:none;overflow:hidden;background:#000;perspective:900px';
  document.body.prepend(wrap);
  console.log('wrap added');

  const lay = [0,1].map(() => {
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;inset:0;background-size:cover;background-position:center;opacity:0;transition:opacity .7s ease;will-change:transform,opacity;backface-visibility:hidden';
    wrap.appendChild(d);
    return d;
  });
  console.log('layers added:', lay.length);

  let active = 0, curImg = '';

  function parseShelf(code){
    if (!code) return null;
    const m = String(code).toUpperCase().match(/([A-Z]+)(\d+)/);
    if (!m) return null;
    return { col: m[1], row: parseInt(m[2], 10) };
  }
  function inRange(code, from, to){
    const a = parseShelf(code); if (!a) return false;
    const f = parseShelf(from), t = parseShelf(to);
    if (!f || !t) return false;
    return a.col >= f.col && a.col <= t.col && a.row >= f.row && a.row <= t.row;
  }
  function getImg(code){
    for (const r of MAP) if (inRange(code, r.from, r.to)) return r.img;
    return MAP[0].img;
  }

  function setImage(src){
    console.log('setImage:', src, '| current:', curImg);
    if (!src || src === curImg) {
      if (!src) { lay[active].style.opacity = 0; curImg = ''; }
      return;
    }
    const next = 1 - active;
    lay[next].style.backgroundImage = `url('${src}')`;
    lay[next].style.opacity = '0.55';
    lay[active].style.opacity = '0';
    active = next;
    curImg = src;
    lay[active].style.transform = 'scale(1.08)';
    console.log('image set, active layer:', active);
  }

  let t0 = performance.now();
  function anim(now){
    const t = (now - t0) / 1000;
    const rotY = Math.sin(t * 0.25) * 4;
    const rotX = Math.cos(t * 0.20) * 2;
    const sc   = 1.06 + Math.sin(t * 0.15) * 0.02;
    if (lay[active]) lay[active].style.transform = `rotateY(${rotY}deg) rotateX(${rotX}deg) scale(${sc})`;
    requestAnimationFrame(anim);
  }

  let lastCode = '__';
  function sync(){
    let code = (typeof shelf !== 'undefined') ? shelf : '';
    if (code !== lastCode) {
      console.log('shelf changed:', lastCode, '->', code);
      lastCode = code;
      setImage(getImg(code));
    }
  }

  requestAnimationFrame(anim);
  setInterval(sync, 300);
  console.log('shelf3d initialized');
})();
