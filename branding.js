// ===== تغییر برچسب «کارمند» به «فروشنده» (branding.js) =====
(function(){
  console.log('[branding.js] loaded');
  function patchI18n(){
    if (typeof I !== 'undefined' && I.fa) I.fa.roleStaff = 'فروشنده';
    if (typeof I !== 'undefined' && I.en) I.en.roleStaff = 'Seller';
  }
  patchI18n();
  function patchDom(){
    document.querySelectorAll('#brInfo, .me, header small').forEach(el => {
      if (!el) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue && node.nodeValue.includes('کارمند')) {
          node.nodeValue = node.nodeValue.replace(/کارمند/g, 'فروشنده');
        }
      }
    });
  }
  let tries = 0;
  const tick = () => { patchI18n(); patchDom(); tries++; if (tries > 40) clearInterval(iv); };
  const iv = setInterval(tick, 500);
  tick();
  console.log('[branding.js] ready');
})();
