// ===== تصویر سه‌بعدی انبار بر اساس قفسه — نسخه مقاوم =====
(function(){
  console.log('[shelf3d] start');

  const MAP = [
    { from:'A1', to:'D4', img:'warehouseA.png' },
    { from:'E1', to:'L4', img:'warehouseE.png' },
    { from:'M1', to:'O5', img:'warehouseM.png' }
  ];

  function ready(fn){
    if (document.body) return fn();
    document.addEventListener('DOMContentLoaded', fn, { once:true });
  }

  ready(function(){
    // حذف نسخه‌های قبلی اگه هستن
    const old = document.getElementById('shelf3d-wrap');
    if (old) old.remove();

    const wrap = document.createElement('div');
    wrap.id = 'shelf3d-wrap';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;background:#000;perspective:900px';
    document.body.prepend(wrap);

    const lay = [0,1].map(() => {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;inset:0;background-size:cover;background-position:center;opacity:0;transition:opacity .7s ease;will-change:transform,opacity;backface-visibility:hidden';
      wrap.appendChild(d);
      return d;
    });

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
      if (!src) { lay[active].style.opacity = 0; curImg = ''; return; }
      if (src === curImg) return;
      const next = 1 - active;
      lay[next].style.backgroundImage = `url('${src}')`;
      lay[next].style.opacity = '0.55';
      lay[active].style.opacity = '0';
      active = next;
      curImg = src;
      lay[active].style.transform = 'scale(1.08)';
      console.log('[shelf3d] image:', src);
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
      let code = '';
      try { code = (typeof shelf !== 'undefined' && shelf) ? shelf : ''; } catch(e){}
      if (!code) {
        const big = document.getElementById('shelfbig');
        if (big && big.textContent && big.textContent.trim() !== '—') code = big.textContent.trim();
      }
      if (code !== lastCode) { lastCode = code; setImage(getImg(code)); }
    }

    requestAnimationFrame(anim);
    setInterval(sync, 300);
    sync();

    console.log('[shelf3d] ready');
  });
})();
