// ===== برگرداندن آخرین حرکت (undo.js) — بعد از core.js لود می‌شود =====
Object.assign(I.fa, { undoBtn:'↩ برگرداندن آخرین حرکت', undoNone:'حرکتی برای برگرداندن پیدا نشد',
  undoInQ:'ثبت «{n}» در قفسه {s} برگردانده (حذف) شود؟',
  undoOutQ:'خروج «{n}» ({l}) برگردانده شود و دوباره در قفسه {s} موجود شود؟',
  undoDone:'برگردانده شد', undoDenied:'برگرداندن ممکن نشد (خطا یا نبودن اجازه).' });
Object.assign(I.en, { undoBtn:'↩ Undo last move', undoNone:'Nothing to undo',
  undoInQ:'Undo (delete) the entry of "{n}" on shelf {s}?',
  undoOutQ:'Undo the exit of "{n}" ({l}) and put it back on shelf {s}?',
  undoDone:'Undone', undoDenied:'Could not undo (error or missing permission).' });

const undoBtn = document.createElement('button');
undoBtn.id = 'undo'; undoBtn.className = 'gobtn alt'; undoBtn.style.cssText = 'width:100%;margin:0 0 12px;display:block';
undoBtn.setAttribute('data-i', 'undoBtn'); undoBtn.textContent = t('undoBtn');
$('msg').insertAdjacentElement('afterend', undoBtn);

// آخرین حرکت همین کاربر: یا ثبت تازه‌ی یک واحد، یا خروج یک واحد (زمان‌ها همه از ساعت دیتابیس است)
async function lastMove(){
  const e = email.replace(/[,()]/g, '');
  const { data, error } = await db.from('units').select('id,barcode,shelf,status,created_at,updated_at,created_by,out_by')
    .or(`created_by.eq.${e},out_by.eq.${e}`).order('updated_at', { ascending:false }).limit(40);
  if (error) return null;
  return (data || []).find(r => r.status !== 'in_stock' ? r.out_by === email : (r.created_by === email && r.updated_at === r.created_at)) || null;
}
undoBtn.onclick = async () => {
  const r = await lastMove(); if (!r) return msg('err', t('undoNone'));
  const nm = nameOf(r.barcode) || r.barcode;
  if (r.status === 'in_stock') {
    if (!confirm(t('undoInQ', { n:nm, s:r.shelf }))) return;
    const { data, error } = await db.from('units').delete().eq('id', r.id).select('id');
    if (error || !data.length) return msg('err', t('undoDenied'));
  } else {
    if (!confirm(t('undoOutQ', { n:nm, l:lab(r.status), s:r.shelf }))) return;
    const { data, error } = await db.from('units').update({ status:'in_stock', out_at:null, out_by:null }).eq('id', r.id).select('id');
    if (error || !data.length) return msg('err', t('undoDenied'));
  }
  msg('ok', t('undoDone')); loadRecent(); if (mode === 'shelves') loadShelves(); if (mode === 'count') loadSys().then(renderCount);
};
applyLang();
