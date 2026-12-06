// ===== چند شعبه‌ای (branch.js) — بعد از lang.js, bcore.js, undo.js, bulk.js لود می‌شود =====
Object.assign(I.fa, { signup:'ثبت‌نام', signupCheck:'ثبت‌نام انجام شد. ایمیل تأیید را باز کنید و بعد وارد شوید.', pwShort:'ایمیل و رمز (حداقل ۶ حرف) را وارد کنید',
  onTitle:'به کدام شعبه تعلق دارید؟', onMgr:'مدیر شعبه‌ی جدید', onMgrHint:'نام شعبه و «کلید مدیر» (از صاحب برنامه بگیرید)', brName:'نام شعبه', mgrKey:'کلید مدیر', createBr:'ساخت شعبه',
  onStaff:'کارمند یک شعبه', onStaffHint:'کد شعبه را از مدیرتان بگیرید', brCode:'کد شعبه', joinBr:'پیوستن',
  errKey:'کلید مدیر اشتباه است', errCode:'کد شعبه اشتباه است', errMember:'شما قبلاً عضو یک شعبه هستید',
  roleMgr:'مدیر', roleStaff:'کارمند', mCodeL:'کد شعبه برای کارمندها', mNewCode:'ساخت کد جدید', mCopy:'کپی', copied:'کپی شد', newCodeQ:'کد قبلی از کار می‌افتد. کد جدید ساخته شود؟',
  mShelves:'مدیریت قفسه‌ها', shTitle:'مدیریت قفسه‌ها', shQuick:'ساخت سریع یک ردیف', shGrp:'ردیف (مثلاً A)', shCount:'تعداد', shStart:'از شماره', shMake:'بساز',
  shAdd1:'افزودن یک قفسه', shName:'نام قفسه', shAdd:'افزودن', shDelQ:'قفسه {s} حذف شود؟', shHasStock:'در قفسه {s} هنوز {n} کالا هست. اول آن‌ها را حذف کنید.',
  shDupe:'این نام قبلاً هست', shNone:'هنوز قفسه‌ای ندارید. با «ساخت سریع» شروع کنید.', shDone:'ذخیره شد', close:'بستن', noShelvesStaff:'مدیر هنوز قفسه‌ای نساخته است.' });
Object.assign(I.en, { signup:'Sign up', signupCheck:'Signed up. Open the confirmation email, then sign in.', pwShort:'Enter email and a password (6+ characters)',
  onTitle:'Which branch do you belong to?', onMgr:'Manager of a new branch', onMgrHint:'Branch name and the "manager key" (ask the app owner)', brName:'Branch name', mgrKey:'Manager key', createBr:'Create branch',
  onStaff:'Staff of a branch', onStaffHint:'Get the branch code from your manager', brCode:'Branch code', joinBr:'Join',
  errKey:'Wrong manager key', errCode:'Wrong branch code', errMember:'You already belong to a branch',
  roleMgr:'Manager', roleStaff:'Staff', mCodeL:'Branch code for staff', mNewCode:'New code', mCopy:'Copy', copied:'Copied', newCodeQ:'The old code will stop working. Create a new code?',
  mShelves:'Manage shelves', shTitle:'Manage shelves', shQuick:'Quick-build a row', shGrp:'Row (e.g. A)', shCount:'Count', shStart:'Start at', shMake:'Build',
  shAdd1:'Add one shelf', shName:'Shelf name', shAdd:'Add', shDelQ:'Delete shelf {s}?', shHasStock:'Shelf {s} still holds {n} item(s). Delete them first.',
  shDupe:'That name already exists', shNone:'No shelves yet. Start with "Quick-build".', shDone:'Saved', close:'Close', noShelvesStaff:'The manager has not created shelves yet.' });

let ME = null, BR = {}, SHROWS = [];
const norm = x => String(x).trim().toUpperCase();

// ----- ظاهر: استایل و عناصر جدید -----
const bst = document.createElement('style');
bst.textContent = `body.staff .del,body.staff #delall,body.staff input.ck,body.staff .acts .danger,body.staff #bulk,body.staff #mProducts,body.staff #mShelves{display:none!important}
.mrow{display:flex!important;gap:6px;align-items:center;flex-wrap:wrap}.mrow>b{min-width:22px;text-align:center}.cell{flex:1 0 58px;max-width:110px}
.srow{display:flex;gap:6px;align-items:center;margin-top:6px}.si{margin:0!important;font-size:15px!important;padding:9px!important;flex:1;min-width:0;text-align:start!important}
.sbtn{flex:none!important;min-width:0!important;width:44px;padding:8px!important}#onboard{max-width:520px;margin:0 auto}`;
document.head.appendChild(bst);

{ const hb = document.querySelector('header b'), w = document.createElement('div'), sm = document.createElement('small');
  sm.id = 'brHead'; sm.className = 'mute'; sm.style.display = 'block'; hb.replaceWith(w); w.append(hb, sm); }
$('who').insertAdjacentHTML('afterend', '<div class="me" id="brInfo" style="margin-top:10px"></div>');
$('mSet').insertAdjacentHTML('beforebegin', '<button class="mi" id="mShelves" data-i="mShelves"></button>');
$('login').querySelector('button').insertAdjacentHTML('afterend', '<button type="button" id="signupBtn" data-i="signup" style="width:100%;margin-top:8px;background:var(--glass);color:var(--ink);border:1px solid var(--edge);box-shadow:none"></button>');
$('app').insertAdjacentHTML('beforebegin', `<div id="onboard" hidden>
  <div class="panel"><h2 data-i="onTitle"></h2></div>
  <div class="panel"><h2 data-i="onMgr"></h2><p class="mute" data-i="onMgrHint" style="font-size:13px"></p>
    <input id="obName" data-ip="brName" style="text-align:start"><input id="obKey" type="password" data-ip="mgrKey"><button class="gobtn" id="obMk" data-i="createBr" style="width:100%;margin-top:10px"></button></div>
  <div class="panel"><h2 data-i="onStaff"></h2><p class="mute" data-i="onStaffHint" style="font-size:13px"></p>
    <input id="obCode" data-ip="brCode"><button class="gobtn" id="obJoin" data-i="joinBr" style="width:100%;margin-top:10px"></button></div>
  <p id="obErr" style="color:var(--err);text-align:center"></p><button class="gobtn alt" id="obOut" data-i="mLogout" style="width:100%"></button></div>`);
$('shelfbox').insertAdjacentHTML('beforebegin', '<div class="panel" id="shelfedit" hidden></div>');

// ----- ثبت‌نام -----
$('signupBtn').onclick = async () => {
  const em = $('em').value.trim(), pw = $('pw').value;
  if (!em || pw.length < 6) { $('lerr').textContent = t('pwShort'); return; }
  const { data, error } = await db.auth.signUp({ email:em, password:pw });
  if (error) $('lerr').textContent = error.message; else if (data.session) startApp(data.session); else $('lerr').textContent = t('signupCheck');
};

// ----- انتخاب شعبه برای کاربر تازه -----
const showOnboard = () => { $('login').hidden = true; $('app').hidden = true; $('onboard').hidden = false; $('obErr').textContent = ''; };
async function obDone(error){
  if (error) { const m = error.message || ''; $('obErr').textContent = /manager key/.test(m) ? t('errKey') : /branch code/.test(m) ? t('errCode') : /already/.test(m) ? t('errMember') : m; return; }
  const { data } = await db.auth.getSession(); if (data.session) startApp(data.session);
}
$('obMk').onclick = async () => { const { error } = await db.rpc('create_branch', { p_name:$('obName').value, p_key:$('obKey').value }); obDone(error); };
$('obJoin').onclick = async () => { const { error } = await db.rpc('join_branch', { p_code:$('obCode').value }); obDone(error); };
$('obOut').onclick = async () => { await db.auth.signOut(); location.reload(); };

// ----- اطلاعات شعبه در منو -----
function renderBrInfo(){
  const mgr = ME.role === 'manager';
  $('brInfo').innerHTML = `<b>${esc(BR.name || '')}</b> · ${t(mgr ? 'roleMgr' : 'roleStaff')}` + (mgr ?
    `<div class="mute" style="margin-top:8px;font-size:12px">${t('mCodeL')}</div><div style="font-size:22px;letter-spacing:3px"><b>${esc(BR.join_code || '')}</b></div>` +
    `<div class="btnrow" style="margin-top:8px"><button class="gobtn alt" id="jcCopy" style="min-width:0;padding:8px">${t('mCopy')}</button><button class="gobtn alt" id="jcNew" style="min-width:0;padding:8px">${t('mNewCode')}</button></div>` : '');
  if (!mgr) return;
  $('jcCopy').onclick = async () => { try { await navigator.clipboard.writeText(BR.join_code); msg('ok', t('copied')); } catch (e) {} };
  $('jcNew').onclick = async () => { if (!confirm(t('newCodeQ'))) return;
    const { data, error } = await db.rpc('new_join_code'); if (error) return msg('err', t('errPre') + error.message); BR.join_code = data; renderBrInfo(); };
}

// ----- قفسه‌های شعبه -----
async function loadShelfList(){
  const { data } = await db.from('shelves').select('id,name,grp,sort').order('sort').order('name');
  SHROWS = data || []; setShelves(SHROWS);
}
function renderShelfEdit(){
  $('shelfedit').innerHTML = `<h2>${t('shTitle')} — ${esc(BR.name || '')}</h2><h2>${t('shQuick')}</h2>
    <div class="srow"><input class="si" id="qGrp" placeholder="${t('shGrp')}"><input class="si" id="qCnt" type="number" min="1" max="60" placeholder="${t('shCount')}"><input class="si" id="qStart" type="number" min="0" value="1" placeholder="${t('shStart')}"></div>
    <button class="gobtn" id="qMake" style="width:100%;margin:8px 0 14px">${t('shMake')}</button>
    <h2>${t('shAdd1')}</h2><div class="srow"><input class="si" id="aName" placeholder="${t('shName')}"><input class="si" id="aGrp" placeholder="${t('shGrp')}"></div>
    <button class="gobtn" id="aMake" style="width:100%;margin:8px 0 14px">${t('shAdd')}</button>` +
    (SHROWS.length ? SHROWS.map(r => `<div class="srow" data-id="${r.id}"><input class="si" value="${esc(r.name)}" data-f="name"><input class="si" value="${esc(r.grp)}" data-f="grp"><button class="gobtn alt sbtn" data-a="save">✓</button><button class="gobtn alt sbtn" data-a="del" style="color:var(--err)">${TRASH}</button></div>`).join('') : `<p class="mute">${t('shNone')}</p>`) +
    `<button class="gobtn alt" id="shClose" style="width:100%;margin-top:12px">${t('close')}</button>`;
}
function openShelfEdit(){ closeMenu(); $('shelfedit').hidden = false; renderShelfEdit(); $('shelfedit').scrollIntoView({ behavior:'smooth' }); }
$('mShelves').onclick = () => { if (ME && ME.role === 'manager') openShelfEdit(); };
const shDone = async error => {
  if (error) { msg('err', error.code === '23505' ? t('shDupe') : t('errPre') + error.message); return false; }
  await loadShelfList(); renderShelfEdit(); if (mode === 'shelves') loadShelves(); msg('ok', t('shDone')); return true;
};
$('shelfedit').onclick = async e => {
  const b = e.target.closest('button'); if (!b || !ME || ME.role !== 'manager') return;
  const base = Math.max(0, ...SHROWS.map(r => r.sort)) + 1;
  if (b.id === 'shClose') { $('shelfedit').hidden = true; return; }
  if (b.id === 'qMake') {
    const g = norm($('qGrp').value), n = Math.min(60, parseInt($('qCnt').value) || 0), s = parseInt($('qStart').value), st = isNaN(s) ? 1 : s;
    if (!g || !n) return;
    return shDone((await db.from('shelves').insert(Array.from({ length:n }, (_, i) => ({ name:g + (st + i), grp:g, sort:base + i })))).error);
  }
  if (b.id === 'aMake') {
    const nm = norm($('aName').value); if (!nm) return;
    return shDone((await db.from('shelves').insert({ name:nm, grp:norm($('aGrp').value) || nm.replace(/[\d۰-۹\s]+$/, '') || nm, sort:base })).error);
  }
  const row = b.closest('.srow[data-id]'); if (!row) return;
  const old = SHROWS.find(r => r.id === +row.dataset.id); if (!old) return;
  if (b.dataset.a === 'del') {
    const { count } = await db.from('units').select('id', { count:'exact', head:true }).eq('shelf', old.name).eq('status', 'in_stock');
    if (count > 0) return msg('err', t('shHasStock', { s:old.name, n:count }));
    if (!confirm(t('shDelQ', { s:old.name }))) return;
    return shDone((await db.from('shelves').delete().eq('id', old.id)).error);
  }
  if (b.dataset.a === 'save') {
    const nn = norm(row.querySelector('[data-f="name"]').value), gg = norm(row.querySelector('[data-f="grp"]').value) || old.grp; if (!nn) return;
    if (nn !== old.name) {
      if (SHROWS.some(r => r.name === nn)) return msg('err', t('shDupe'));
      const u = await db.from('units').update({ shelf:nn }).eq('shelf', old.name); if (u.error) return msg('err', t('errPre') + u.error.message);
    }
    return shDone((await db.from('shelves').update({ name:nn, grp:gg }).eq('id', old.id)).error);
  }
};

// ----- شروع برنامه: بعد از ورود، شعبه‌ی کاربر را پیدا می‌کنیم -----
startApp = async function (session) {
  email = session.user.email;
  const { data: m } = await db.from('members').select('branch_id,role').eq('user_id', session.user.id).maybeSingle();
  if (!m) return showOnboard();
  ME = m; const { data: b } = await db.from('branches').select('name,join_code').eq('id', m.branch_id).maybeSingle(); BR = b || {};
  await loadShelfList();
  document.body.classList.toggle('staff', m.role !== 'manager');
  $('who').textContent = email; $('brHead').textContent = BR.name || ''; renderBrInfo();
  $('login').hidden = true; $('onboard').hidden = true; $('app').hidden = false;
  await loadNames(); loadRecent(); focusScan();
  if (!SHROWS.length) { if (m.role === 'manager') openShelfEdit(); else msg('err', t('noShelvesStaff')); }
  if (!sub) sub = db.channel('units').on('postgres_changes', { event:'*', schema:'public', table:'units' }, refresh).subscribe();
};
applyLang();
db.auth.getSession().then(({ data }) => data.session ? startApp(data.session) : ($('login').hidden = false));
