let ses = store.get('ses', null), me = null, shop = null, day = '', now = '', items = [], tab = 'tDay', signup = location.hash === '#basvuru', req = 0, known = null, refreshing = null, shown = '', only1 = '', setTab = 'team', repMode = 'week', moving = null;
const SECS = ['login', 'newPass', 'tDay', 'tSet', 'tRep', 'tApply', 'tAdmin'];
const only = id => SECS.forEach(s => $(s).hidden = s !== id);

// ---- oturum ----
const many = () => (shop?.barbers || []).length > 1;
const keep = r => { ses = { a: r.access_token, r: r.refresh_token, e: Date.now() + r.expires_in * 1000, u: r.user?.id }; store.set('ses', ses); };
const adopt = () => { const s = store.get('ses', null); if (!s || !ses || s.r === ses.r) return false; ses = s; return true; };
async function swap(old) {
  if (!ses) throw new Error('Giriş yapın.');
  adopt(); if (ses.r !== old && Date.now() < ses.e - 60000) return;
  let r; try { r = await http('/auth/v1/token?grant_type=refresh_token', { refresh_token: ses.r }); } catch (e) { if (adopt()) return; throw e; }
  if (!ses) throw new Error('Giriş yapın.');
  keep(r);
}
addEventListener('storage', e => {
  if (e.key !== 'ka2_ses') return;
  const s = store.get('ses', null), u = ses?.u;
  if (!s) { if (ses) logout(); return; }
  const fresh = !ses || u !== s.u; ses = s; if (fresh && $('newPass').hidden) boot();
});
async function renew() {
  const old = ses?.r;
  refreshing ||= (navigator.locks ? navigator.locks.request('ka2_ses', () => swap(old)) : swap(old)).finally(() => refreshing = null);
  try { await refreshing; } catch (e) { if (!e.net && e.status < 500) { logout(); throw new Error('Oturumunuz kapandı. Tekrar giriş yapın.'); } throw e; }
}
async function rpc(fn, a) {
  if (!ses) throw new Error('Giriş yapın.');
  if (Date.now() > ses.e - 60000) await renew();
  try { return await http('/rest/v1/rpc/' + fn, a, { token: ses.a }); }
  catch (e) { if (e.status !== 401) throw e; await renew(); return http('/rest/v1/rpc/' + fn, a, { token: ses.a }); }
}
function logout() {
  ['pend', 'list', 'cust', 'setWarn', 'adm', 'kpis', 'repKpis', 'repBarbers', 'repServices', 'repDays'].forEach(x => { $(x).innerHTML = $(x)._h = ''; });
  $('repStatus').hidden = true;
  found = []; shown = ''; $('cq').value = ''; moving = null;
  ses = me = shop = known = null; only1 = ''; items = []; req++;
  store.set('ses', null); document.title = 'Kuaför paneli — Kuaförüm Ali';
  $('tabs').hidden = $('out').hidden = true; $('status').hidden = true;
  only('login'); drawLogin();
}
function drawLogin() {
  const hideSign = cfg.tekIsletme && location.hash !== '#basvuru';
  if (hideSign) signup = false;
  $('toSign').hidden = hideSign;
  $('loginTitle').textContent = signup ? 'İşletme hesabı açın' : 'Giriş yapın';
  $('loginBtn').textContent = signup ? 'Hesap aç' : 'Giriş yap';
  $('toSign').textContent = signup ? 'Hesabım var, giriş yap' : 'İşletmem için hesap aç';
  $('pass').autocomplete = signup ? 'new-password' : 'current-password';
  $('forgot').hidden = signup;
}
const AUTH = {
  invalid_credentials: 'E-posta veya şifre hatalı.',
  email_not_confirmed: 'Önce e-postanıza gelen onay bağlantısına dokunun.',
  user_already_exists: 'Bu e-postayla hesap var. Giriş yapın.',
  weak_password: 'Daha güçlü bir şifre seçin.',
  over_email_send_rate_limit: 'Çok fazla e-posta istendi. Bir saat sonra deneyin.',
  over_request_rate_limit: 'Çok fazla deneme yapıldı. Biraz bekleyin.',
  signup_disabled: 'Yeni hesap açma kapalı.',
  same_password: 'Yeni şifre eskisinden farklı olmalı.',
};
const auth = (p, b, o) => http('/auth/v1/' + p, b, o).catch(e => { if (AUTH[e.code]) e.message = AUTH[e.code]; throw e; });
const here = () => encodeURIComponent(location.origin + location.pathname);
$('toSign').onclick = () => { signup = !signup; drawLogin(); };
$('loginForm').onsubmit = e => {
  e.preventDefault();
  busy($('loginBtn'), async () => {
    const b = { email: $('email').value.trim(), password: $('pass').value };
    const r = await auth(signup ? 'signup?redirect_to=' + here() : 'token?grant_type=password', b);
    $('pass').value = '';
    if (!r.access_token) { signup = false; drawLogin(); return toast('Hesabınız açıldı. E-postanıza gelen bağlantıyla onaylayıp giriş yapın.'); }
    keep(r); await boot();
  });
};
$('forgot').onclick = e => busy(e.target, async () => {
  const email = $('email').value.trim(); if (!email) throw new Error('Önce e-postanızı yazın.');
  await auth('recover?redirect_to=' + here(), { email });
  toast('Bu e-posta kayıtlıysa şifre yenileme bağlantısı gönderildi.');
});
$('newPassForm').onsubmit = e => {
  e.preventDefault();
  busy(e.submitter, async () => {
    await auth('user', { password: $('pass2').value }, { token: ses.a, method: 'PUT' });
    toast('Şifreniz değişti.'); await boot();
  });
};
$('out').onclick = async () => {
  if (!await ask('Panelden çıkılsın mı?', 'Çıkış yap')) return;
  const t = ses?.a; logout();
  http('/auth/v1/logout?scope=local', {}, { token: t }).catch(() => {});
};

// ---- açılış ----
async function boot() {
  $('status').hidden = true;
  try { me = await rpc('my_panel'); } catch (e) {
    if (!ses) return toast(e.message, true);
    only(''); $('status').hidden = false;
    $('status').innerHTML = `<p>${esc(e.message)}</p><button id="again" style="margin-top:8px">Tekrar dene</button>`;
    $('again').onclick = boot; return;
  }
  const g = !me.guard ? 'Robot koruması kapalı: takvim sahte randevularla doldurulabilir. Kurulum belgesindeki "Robot koruması" adımını tamamlayın.'
    : !cfg.turnstile ? 'Müşteriler şu an randevu alamıyor: ayar.js dosyasında Turnstile "Site Key" eksik.' : '';
  $('guard').textContent = g; $('guard').hidden = !g;
  now = me.now; day ||= now.slice(0, 10); $('out').hidden = false;
  const act = me.shops.filter(s => s.status === 'active');
  shop = act.find(s => s.id === (shop?.id || store.get('shop'))) || act[0] || null;
  const t = [];
  if (shop) t.push(['tDay', 'Randevular'], ['tRep', 'Rapor'], ['tSet', 'Ayarlar']);
  if (me.admin) t.push(['tAdmin', 'Yönetici']);
  if (!shop) t.push(['tApply', 'Başvuru']);
  $('tabs').innerHTML = t.map(([id, n]) => `<button data-t="${id}">${n}</button>`).join('');
  $('tabs').hidden = t.length < 2;
  $('shopPickL').hidden = act.length < 2;
  $('shopPick').innerHTML = act.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  if (shop) $('shopPick').value = shop.id;
  go(t.some(x => x[0] === tab) ? tab : t[0][0]);
}
function go(id) {
  tab = id; only(id); $('status').hidden = true;
  $('tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === id));
  if (id === 'tDay') { $('shopTitle').textContent = shop.name; drawPushBar(); load(); }
  if (id === 'tRep') loadReport();
  if (id === 'tSet') drawSet();
  if (id === 'tAdmin') loadAdmin();
  if (id === 'tApply') {
    const s = me.shops.find(x => x.status === 'pending') || me.shops.find(x => x.status === 'suspended');
    $('applyForm').hidden = !!s;
    const old = me.shops.find(x => x.status === 'rejected');
    const m = s ? (s.status === 'pending' ? `${s.name} başvurusu inceleniyor. Onaylanınca paneliniz burada açılacak.` : `${s.name} şu an yayında değil. Platform yöneticisiyle görüşün.`)
      : old ? `${old.name} başvurusu onaylanmadı. Bilgileri düzeltip yeniden başvurabilirsiniz.` : '';
    $('status').hidden = !m; $('status').textContent = m;
  }
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.t); };
$('shopPick').onchange = e => { shop = me.shops.find(s => s.id === e.target.value); store.set('shop', shop.id); known = null; only1 = ''; go('tDay'); };

// ---- randevular ----
let ac; document.addEventListener('pointerdown', () => { try { ac ||= new AudioContext(); ac.resume(); } catch {} });
function ding() { try { [660, 880].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.15; o.connect(g).connect(ac.destination); o.start(ac.currentTime + i * 0.18); o.stop(ac.currentTime + i * 0.18 + 0.16); }); } catch {} }
async function load() {
  if (!shop) return;
  const my = ++req, key = shop.id + day;
  if (shown !== key) {
    if (!shown.startsWith(shop.id)) { items = []; $('pend').innerHTML = $('pend')._h = ''; }
    shown = ''; $('dTitle').textContent = gun(day); $('dSum').textContent = '';
    $('list').innerHTML = $('list')._h = '<div class="skel-wrap"><div class="skel"></div><div class="skel"></div></div>';
  }
  try {
    const r = await rpc('shop_appointments', { p_shop: shop.id, p_day: day });
    if (my !== req) return;
    now = r.now; items = r.items; shown = key;
    const p = items.filter(x => x.status === 'pending' && x.start > now);
    if (known && p.some(x => !known.has(x.id))) { ding(); toast('Yeni randevu talebi var.'); }
    known = new Set(p.map(x => x.id));
    document.title = (p.length ? `(${p.length}) ` : '') + 'Kuaför paneli — Kuaförüm Ali';
    drawDay(p);
  } catch (e) {
    if (my !== req || !ses) return;
    if (shown === key) $('dSum').textContent = 'Liste güncellenemedi: ' + e.message;
    else $('list').innerHTML = $('list')._h = `<div class="note"><p>Bu günün listesi alınamadı: ${esc(e.message)}</p><button data-again style="margin-top:8px">Tekrar dene</button></div>`;
  }
}
function card(a, full) {
  const blk = a.kind === 'block', past = a.start <= now, b = [], mob = /^05/.test(a.phone);
  const btn = (s, t, c = '') => b.push(`<button class="sm ${c}" data-id="${esc(a.id)}" data-s="${s}">${t}</button>`);
  if (blk) btn('cancelled', 'Saati aç');
  else {
    if (a.status === 'pending') btn('confirmed', 'Onayla', 'main');
    if (past && ['confirmed', 'noshow'].includes(a.status)) btn('done', 'Geldi', a.status === 'confirmed' ? 'main' : '');
    if (past && ['confirmed', 'done'].includes(a.status)) btn('noshow', 'Gelmedi');
    if (!past && ['pending', 'confirmed'].includes(a.status)) b.push(`<button class="sm" data-move="${esc(a.id)}">Taşı</button>`);
    if (a.phone) b.push(`<a class="btn sm" href="tel:${esc(a.phone)}">${ICO.phone}Ara</a>`);
    if (mob && a.status === 'confirmed' && !past) {
      b.push(`<a class="btn sm" target="_blank" rel="noopener" href="${esc(wa(a.phone, `Merhaba ${a.name}, ${gun(a.start)} saat ${a.start.slice(11)} ${a.service}${many() && a.barber ? ` (${a.barber})` : ''} randevunuz onaylandı. ${shop.name}`))}">${ICO.wa}WhatsApp</a>`);
    }
    if (['pending', 'confirmed'].includes(a.status) && !(past && a.status === 'confirmed')) btn('cancelled', a.status === 'pending' ? 'Reddet' : 'İptal et', 'red');
  }
  return `<div class="card appt ${blk ? 'block' : 's-' + esc(a.status)} ${['cancelled', 'noshow'].includes(a.status) ? 'off' : ''}">
    <div class="t">${esc(a.start.slice(11))}<small>${esc(a.end.slice(11))}</small></div>
    <div class="row sb">
      <h3>${blk ? 'Kapalı' : esc(a.name) || 'Bilgisi silinmiş müşteri'}</h3>
      ${blk ? '' : `<span class="badge ${esc(a.status)}">${DURUM[a.status]}${a.cancelled_by === 'customer' ? ' (müşteri)' : ''}</span>`}
    </div>
    <p class="mut">${full ? gun(a.start) + ' • ' : ''}${many() && a.barber ? `<b style="color:var(--ink)">${esc(a.barber)}</b>${blk && !a.note ? '' : ' • '}` : ''}${blk ? esc(a.note) : `${esc(a.service)} • <b style="color:var(--gold-hi)">${tl(a.price)}</b>${a.phone ? ' • <span class="nw tnum">' + esc(tel(a.phone)) + '</span>' : ''}`}</p>
    <div class="row">${b.join('')}</div>
  </div>`;
}
function drawDay(p) {
  const bl = many() ? '<option value="">Tüm berberler</option>' + shop.barbers.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('') : '';
  if ($('bf')._h !== bl) { $('bf').innerHTML = $('bf')._h = bl; if (!shop.barbers?.some(b => b.id === only1)) only1 = ''; $('bf').value = only1; }
  $('bfL').hidden = !bl;
  const d = items.filter(x => x.start.slice(0, 10) === day && (!only1 || x.barber_id === only1));
  const ok = d.filter(x => x.kind === 'booking' && !['cancelled', 'noshow'].includes(x.status));
  const doneN = d.filter(x => x.kind === 'booking' && x.status === 'done').length;
  const rev = ok.reduce((s, x) => s + x.price, 0);
  const kh = `
    <div class="kpi"><small>Randevu</small><b>${ok.length}</b></div>
    <div class="kpi ${p.length ? 'warn' : ''}"><small>Onay bekleyen</small><b>${p.length}</b></div>
    <div class="kpi gold"><small>Günlük ciro</small><b>${tl(rev)}</b></div>
    <div class="kpi"><small>Tamamlanan</small><b>${doneN}</b></div>`;
  if ($('kpis')._h !== kh) $('kpis').innerHTML = $('kpis')._h = kh;

  $('dTitle').textContent = (day === now.slice(0, 10) ? 'Bugün, ' : '') + gun(day);
  $('dSum').textContent = `${ok.length} aktif randevu • ${tl(rev)}`;
  const other = p.filter(x => x.start.slice(0, 10) !== day);
  const h1 = other.length ? `<h2>Diğer günlerde onay bekleyen ${other.length} randevu</h2>` + other.map(x => card(x, true)).join('') : '';
  const h2 = (shop.services.length ? '' : '<p class="note warn-box">Müşterilerin sizi görebilmesi için Ayarlar bölümünden en az bir hizmet ekleyin.</p>') + (d.map(x => card(x)).join('') || '<p class="note">Bu gün için kayıt yok.</p>');
  for (const [id, h] of [['pend', h1], ['list', h2]]) if ($(id)._h !== h) $(id).innerHTML = $(id)._h = h;
}
$('tDay').onclick = e => {
  if (e.target.closest('[data-again]')) return load();
  const mv = e.target.closest('[data-move]');
  if (mv) {
    const a = items.find(x => x.id === mv.dataset.move);
    if (a) openMove(a);
    return;
  }
  const b = e.target.closest('[data-s]'); if (!b) return;
  const a = items.find(x => x.id === b.dataset.id), s = b.dataset.s;
  busy(b, async () => {
    if (s === 'cancelled' && a.kind !== 'block' && !await ask(`${a.name}, ${gun(a.start)} ${a.start.slice(11)} randevusu iptal edilsin mi? Müşteriye ayrıca haber vermeniz gerekir.`, 'Evet, iptal et')) return;
    try { await rpc('set_appointment_status', { p_id: a.id, p_status: s }); } finally { await load(); }
    if (s === 'confirmed' && a.kind !== 'block' && /^05/.test(a.phone || '')) {
      const msg = `Merhaba ${a.name}, ${gun(a.start)} saat ${a.start.slice(11)} ${a.service}${many() && a.barber ? ` (${a.barber})` : ''} randevunuz onaylandı. ${shop.name}`;
      if (await ask(`${a.name} randevusu onaylandı. Müşteriye WhatsApp ile onay mesajı gönderilsin mi?`, 'WhatsApp gönder')) {
        window.open(wa(a.phone, msg), '_blank', 'noopener');
      }
    }
  });
};
$('bf').onchange = e => { only1 = e.target.value; drawDay(items.filter(x => x.status === 'pending' && x.start > now)); };
const setDay = d => { day = d; load(); };
$('prev').onclick = () => setDay(addDays(day, -1));
$('next').onclick = () => setDay(addDays(day, 1));
$('today').onclick = () => setDay(now.slice(0, 10));
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
const fday = () => day < now.slice(0, 10) ? now.slice(0, 10) : day;
const brOpts = () => (shop.barbers || []).map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');

// ---- boş slot önerisi (Randevu ekle & Taşı) ----
async function loadFreeSlots(boxId, inputId, barberId, dateStr, durMin) {
  const box = $(boxId);
  if (!shop || !barberId || !dateStr) { box.hidden = true; return; }
  const h = shop.hours[dow(dateStr)];
  if (!h) { box.hidden = false; box.innerHTML = '<small>İşletme bu gün kapalı (isterseniz elle saat yazabilirsiniz).</small>'; return; }
  box.hidden = false; box.innerHTML = '<small>Boş saatler yükleniyor…</small>';
  let busyList = [];
  try {
    const r = await http('/rest/v1/rpc/get_busy', { p_shop: shop.id, p_day: dateStr, p_barber: barberId });
    busyList = r.busy || [];
  } catch { box.hidden = true; return; }
  const end = mins(h[1]), ls = shop.lunch_start ? mins(shop.lunch_start) : 1e4, le = shop.lunch_end ? mins(shop.lunch_end) : 1e4;
  const free = [];
  for (let m = mins(h[0]); m < end; m += shop.slot_min) {
    const e = m + (durMin || 30);
    if (dateStr === now.slice(0, 10) && m <= mins(now.slice(11))) continue;
    if (m >= ls && m < le) continue;
    if (e > end || (m < le && e > ls)) continue;
    if (busyList.some(([a, b]) => m < mins(b) && e > mins(a))) continue;
    free.push(hhmm(m));
  }
  const cur = $(inputId).value;
  box.innerHTML = free.length
    ? `<small>Önerilen boş saatler (dokunup seçin):</small><div class="slot-chips">${free.map(t => `<button type="button" data-slot="${t}" class="${t === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`
    : '<small>Uygun boş saat yok (isterseniz elle saat yazabilirsiniz).</small>';
  box.onclick = e => {
    const b = e.target.closest('[data-slot]'); if (!b) return;
    $(inputId).value = b.dataset.slot;
    box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  };
}
const addDur = () => shop.services.find(v => v.id === $('bs').value)?.duration || 30;
const syncAddSlots = () => loadFreeSlots('bSlots', 'bt', $('bb').value, $('bd').value, addDur());
$('bb').onchange = syncAddSlots; $('bs').onchange = syncAddSlots; $('bd').onchange = syncAddSlots;
$('bt').oninput = () => $('bSlots').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.slot === $('bt').value));

$('addB').onclick = () => {
  $('bb').innerHTML = brOpts(); if (only1) $('bb').value = only1;
  if (!shop.services.length) return toast('Önce Ayarlar bölümünden hizmet ekleyin.', true);
  $('bs').innerHTML = shop.services.map(v => `<option value="${esc(v.id)}">${esc(v.name)} (${v.duration} dk)</option>`).join('');
  $('bd').value = fday();
  $('addD').showModal();
  syncAddSlots();
};

function openMove(a) {
  moving = a;
  $('moveInfo').textContent = `${a.name || 'Müşteri'} • ${a.service} • ${gun(a.start)}, ${a.start.slice(11)}`;
  $('mb').innerHTML = brOpts();
  $('mb').value = a.barber_id;
  $('md').value = a.start.slice(0, 10);
  $('mt').value = a.start.slice(11);
  $('moveD').showModal();
  syncMoveSlots();
}
const moveDur = () => moving ? Math.max(5, mins(moving.end.slice(11)) - mins(moving.start.slice(11))) : 30;
const syncMoveSlots = () => loadFreeSlots('mSlots', 'mt', $('mb').value, $('md').value, moveDur());
$('mb').onchange = syncMoveSlots; $('md').onchange = syncMoveSlots;
$('mt').oninput = () => $('mSlots').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.slot === $('mt').value));
function syncAllDay() {
  const on = $('kAll').checked;
  $('k1').disabled = $('k2').disabled = on;
  if (on && $('kd').value) {
    const h = shop.hours[dow($('kd').value)];
    $('k1').value = h?.[0] || '08:00';
    $('k2').value = h?.[1] || '23:00';
  }
}
$('kAll').onchange = syncAllDay;
$('kd').onchange = syncAllDay;
$('blockB').onclick = () => {
  $('kb').innerHTML = (many() ? '<option value="">Tüm berberler</option>' : '') + brOpts();
  if (only1) $('kb').value = only1;
  $('kd').value = fday();
  $('kAll').checked = false;
  syncAllDay();
  $('blockD').showModal();
};
const dlg = (f, d, fn) => $(f).onsubmit = async e => {
  e.preventDefault(); const b = e.submitter; if (b.disabled) return;
  b.disabled = true; $(f).querySelector('.err')?.remove();
  try { await fn(); $(d).close(); $(f).reset(); $('k1').disabled = $('k2').disabled = false; toast('Kaydedildi.'); load(); }
  catch (x) { const p = document.createElement('p'); p.className = 'err'; p.setAttribute('role', 'alert'); p.textContent = x.message; $(f).append(p); }
  finally { b.disabled = false; }
};
dlg('addF', 'addD', async () => {
  await rpc('owner_book', { p_shop: shop.id, p_service: $('bs').value, p_start: $('bd').value + 'T' + $('bt').value, p_name: $('bn').value, p_phone: $('bp').value, p_barber: $('bb').value || null });
  if (only1) only1 = $('bf').value = $('bb').value;
  day = $('bd').value;
});
dlg('blockF', 'blockD', async () => {
  await rpc('add_block', { p_shop: shop.id, p_start: $('kd').value + 'T' + $('k1').value, p_end: $('kd').value + 'T' + $('k2').value, p_note: $('kn').value, p_barber: $('kb').value || null });
  day = $('kd').value;
});
dlg('moveF', 'moveD', async () => {
  if (!moving) return;
  await rpc('reschedule_appointment', { p_id: moving.id, p_barber: $('mb').value, p_start: $('md').value + 'T' + $('mt').value });
  day = $('md').value;
  if (only1) only1 = $('bf').value = $('mb').value;
  moving = null;
});

// ---- ayarlar & alt sekmeler ----
function showSetTab(name) {
  setTab = name;
  $('setNav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.sg === name));
  $('tSet').querySelectorAll('[data-sg]').forEach(el => {
    if (el.tagName === 'BUTTON' && el.parentElement === $('setNav')) return;
    const list = el.dataset.sg.split(/\s+/);
    el.hidden = !list.includes(name);
  });
}
$('setNav').onclick = e => { const b = e.target.closest('[data-sg]'); if (b) showSetTab(b.dataset.sg); };
// Gizli alt sekmedeki zorunlu alan boşsa otomatik o sekmeye geç
$('setForm').addEventListener('invalid', e => {
  const pane = e.target.closest('[data-sg]');
  if (pane && pane !== $('setForm')) showSetTab(pane.dataset.sg.split(/\s+/)[0]);
}, true);

async function refreshShop() { me = await rpc('my_panel'); shop = me.shops.find(s => s.id === shop.id); }
const brbRow = b => {
  const off = new Set(b.off_days || []);
  const pills = KISA.map((k, i) => `<button type="button" data-d="${i + 1}" class="${off.has(i + 1) ? 'on' : ''}">${k}</button>`).join('');
  return `<div class="br" data-id="${esc(b.id || '')}">
    <div class="br-main"><label>Ad<input class="n" maxlength="24" placeholder="Örnek: Berber Veli" value="${esc(b.name)}"></label><button type="button" class="sm" data-a="save">Kaydet</button><button type="button" class="sm red" data-a="del">Kaldır</button></div>
    <div class="off-wrap"><small>Haftalık izin günleri (seçili günler kapalı görünür):</small><div class="off-pills">${pills}</div></div>
  </div>`;
};
const svcRow = v => `<div class="sv" data-id="${esc(v.id || '')}"><label>Hizmet<input class="n" maxlength="60" value="${esc(v.name)}"></label><label>Fiyat (TL)<input class="p" type="number" min="0" inputmode="numeric" value="${esc(v.price)}"></label><label>Süre (dk)<input class="d" type="number" min="5" max="480" step="5" inputmode="numeric" value="${esc(v.duration)}"></label><div class="row"><button type="button" class="sm" data-a="save">Kaydet</button><button type="button" class="sm red" data-a="del">Kaldır</button></div></div>`;
const drawSvc = () => $('svc').innerHTML = shop.services.map(svcRow).join('');
function drawSet() {
  $('brb').innerHTML = (shop.barbers || []).map(brbRow).join(''); drawSvc(); $('setWarn').hidden = true;
  $('hours').innerHTML = GUN.map((g, i) => { const h = shop.hours[i + 1]; return `<div class="hr"><label class="chk"><input type="checkbox" id="h${i}" ${h ? 'checked' : ''}>${g}</label><input type="time" id="o${i}" aria-label="${g} açılış" value="${h?.[0] || '09:00'}"><input type="time" id="c${i}" aria-label="${g} kapanış" value="${h?.[1] || '20:00'}"></div>`; }).join('');
  $('lunchOn').checked = !!shop.lunch_start; $('ls').value = shop.lunch_start || '12:00'; $('le').value = shop.lunch_end || '13:00';
  $('slot').value = shop.slot_min; $('maxd').value = shop.max_days; $('cm').value = shop.cancel_min ?? 60; $('auto').checked = shop.auto_confirm;
  $('sn').value = shop.name; $('sp').value = shop.phone; $('sc').value = shop.city; $('sa').value = shop.address;
  $('sl').value = shop.legal_name; $('km').value = shop.keep_months;
  $('cust').innerHTML = $('cq').value = '';
  $('lnk').textContent = new URL('./?isletme=' + shop.id, location.href).href;
  showSetTab(setTab);
  drawQrPoster();
}
$('brbAdd').onclick = () => { $('brb').insertAdjacentHTML('beforeend', brbRow({ name: '', off_days: [] })); $('brb').lastElementChild.querySelector('input').focus(); };
$('brb').onclick = e => {
  const dp = e.target.closest('[data-d]');
  if (dp) { dp.classList.toggle('on'); return; }
  const b = e.target.closest('[data-a]'); if (!b) return;
  const r = b.closest('.br'), id = r.dataset.id || null, name = r.querySelector('.n').value.trim();
  const offDays = [...r.querySelectorAll('.off-pills button.on')].map(x => +x.dataset.d);
  busy(b, async () => {
    if (b.dataset.a === 'save') {
      const payload = { p_shop: shop.id, p_id: id, p_name: name };
      const hasOffCol = shop.barbers.some(x => Array.isArray(x.off_days)) || offDays.length > 0;
      if (hasOffCol) payload.p_off_days = offDays;
      r.dataset.id = await rpc('save_barber', payload);
      await refreshShop();
      r.querySelector('.n').value = shop.barbers.find(x => x.id === r.dataset.id)?.name ?? name;
      return toast('Kaydedildi.');
    }
    if (!id) return r.remove();
    const was = shop.barbers.find(x => x.id === id)?.name || name;
    if (!await ask(`${was} listeden kaldırılsın mı? Geçmiş randevuları kalır, yeni randevu alamaz.`, 'Evet, kaldır')) return;
    await rpc('remove_barber', { p_shop: shop.id, p_id: id }); await refreshShop(); r.remove(); toast('Berber kaldırıldı.');
  });
};
$('svcAdd').onclick = () => { $('svc').insertAdjacentHTML('beforeend', svcRow({ name: '', price: '', duration: 30 })); $('svc').lastElementChild.querySelector('input').focus(); };
$('svc').onclick = e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const r = b.closest('.sv'), id = r.dataset.id || null, v = c => r.querySelector(c).value.trim();
  busy(b, async () => {
    let savedId = null;
    if (b.dataset.a === 'save') {
      if (!v('.n') || v('.p') === '' || !v('.d')) throw new Error('Hizmet adı, fiyat ve süreyi yazın.');
      savedId = await rpc('save_service', { p_shop: shop.id, p_id: id, p_name: v('.n'), p_price: Math.round(+v('.p')), p_duration: Math.round(+v('.d')) });
    } else if (id) {
      if (!await ask(`${v('.n')} listeden kaldırılsın mı? Alınmış randevular etkilenmez.`, 'Evet, kaldır')) return;
      await rpc('remove_service', { p_shop: shop.id, p_id: id });
    } else { r.remove(); return; }
    const was = r.dataset.id; await refreshShop();
    if (b.dataset.a === 'del') r.remove();
    else if (!was) r.dataset.id = savedId || shop.services.at(-1)?.id || '';
    toast('Kaydedildi.');
  });
};
$('setForm').onsubmit = e => {
  e.preventDefault();
  busy(e.submitter, async () => {
    const hours = {};
    GUN.forEach((_, i) => { if ($('h' + i).checked) hours[i + 1] = [$('o' + i).value, $('c' + i).value]; });
    $('setWarn').hidden = true;
    const out = await rpc('save_shop', {
      p_shop: shop.id,
      p: {
        name: $('sn').value, phone: $('sp').value, city: $('sc').value, address: $('sa').value,
        slot_min: $('slot').value, max_days: $('maxd').value, cancel_min: $('cm').value,
        auto_confirm: $('auto').checked, legal_name: $('sl').value, keep_months: $('km').value,
        lunch_start: $('lunchOn').checked ? $('ls').value : '', lunch_end: $('lunchOn').checked ? $('le').value : '', hours,
      },
    });
    if (out?.length) {
      $('setWarn').innerHTML = `<p><b>${out.length} randevu yeni çalışma düzeninizin dışında kaldı.</b> Kendiliğinden iptal edilmedi; müşterilerle görüşün ya da Randevular sekmesinden iptal edin.</p>` + out.slice(0, 20).map(x => `<p>${gun(x.start)}, ${esc(x.start.slice(11))} • ${esc(x.name)}</p>`).join('') + (out.length > 20 ? `<p>ve ${out.length - 20} randevu daha</p>` : '');
      $('setWarn').hidden = false;
    }
    await refreshShop(); toast('Ayarlar kaydedildi.');
  });
};

let found = [];
async function findCust() {
  found = await rpc('find_customers', { p_shop: shop.id, p_q: $('cq').value });
  $('cust').innerHTML = found.map((c, i) => `<div class="card"><h3>${esc(c.names.join(', '))}</h3><p class="mut">${c.phone ? esc(tel(c.phone)) : 'Telefon yok'} • ${c.count} randevu • son: ${gun(c.last)} ${c.last.slice(0, 4)}</p>${c.upcoming ? '<p class="mut">İleri tarihli randevusu var. Silmek için önce onu iptal edin.</p>' : `<div class="row"><button type="button" class="sm red" data-c="${i}">Bilgilerini sil</button></div>`}</div>`).join('') || '<p class="note">Kayıt bulunamadı.</p>';
}
$('custF').onsubmit = e => { e.preventDefault(); busy($('custF').querySelector('button'), findCust); };
$('cust').onclick = e => {
  const b = e.target.closest('[data-c]'); if (!b) return;
  const c = found[b.dataset.c];
  busy(b, async () => {
    if (!await ask(`${c.names.join(', ')}${c.phone ? ' (' + tel(c.phone) + ')' : ''} adlı müşterinin adı ve telefonu ${c.count} randevudan silinsin mi? Bu işlem geri alınamaz.`, 'Evet, sil')) return;
    await rpc('erase_customer', { p_shop: shop.id, p_phone: c.phone, p_name: c.names[0] });
    await findCust(); toast('Müşterinin bilgileri silindi.');
  });
};
$('copy').onclick = () => navigator.clipboard.writeText($('lnk').textContent).then(() => toast('Bağlantı kopyalandı.'), () => toast('Kopyalanamadı. Bağlantıya basılı tutup seçin.', true));

// ---- Doğrudan Telefon Bildirimi (Web Push) ----
async function drawPushBar() {
  const box = $('pushCard');
  if (!shop || !cfg.vapidPublic) { box.hidden = true; return; }
  box.hidden = false;
  if (isIosNonPwa()) {
    box.className = 'push-bar';
    box.innerHTML = `<div class="pb-info"><span class="pb-title">${ICO.bell}Telefon bildirimi (iPhone)</span><small class="mut">Safari menüsünden "Ana ekrana ekle" yapıp uygulamayı oradan açarak bildirimleri açabilirsiniz.</small></div>`;
    return;
  }
  if (!pushSupported()) { box.hidden = true; return; }
  const sub = await getPushSub();
  const savedShop = store.get('pushShop', '');
  const on = !!(sub && savedShop === shop.id);
  box.className = 'push-bar' + (on ? ' on' : '');
  if (on) {
    box.innerHTML = `<div class="pb-info"><span class="pb-title">${ICO.bell}Telefon bildirimleri açık</span><small class="mut">Yeni randevu ve iptaller ekran kilitliyken de sesli düşer.</small></div>
      <div class="row"><button type="button" class="sm" id="pushTest">Test gönder</button><button type="button" class="sm red" id="pushOff">Kapat</button></div>`;
    $('pushTest').onclick = () => busy($('pushTest'), async () => {
      await rpc('test_owner_push', { p_shop: shop.id, p_endpoint: sub.endpoint });
      toast('Deneme bildirimi gönderildi.');
    });
    $('pushOff').onclick = () => busy($('pushOff'), async () => {
      await rpc('remove_owner_push', { p_shop: shop.id, p_endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
      store.set('pushShop', null);
      toast('Bu cihazda bildirimler kapatıldı.');
      drawPushBar();
    });
  } else {
    const pick = many()
      ? `<select id="pushBrb" aria-label="Bildirim berberi"><option value="">Tüm berberler</option>${shop.barbers.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select>`
      : '';
    box.innerHTML = `<div class="pb-info"><span class="pb-title">${ICO.bell}Telefon bildirimi kapalı</span><small class="mut">Yeni talep ve iptaller doğrudan bu telefona düşsün (Telegram ile birlikte çalışır).</small></div>
      <div class="row">${pick}<button type="button" class="main sm" id="pushOn">Bildirimleri aç</button></div>`;
    $('pushOn').onclick = () => busy($('pushOn'), async () => {
      const s = await subscribePush();
      const brb = $('pushBrb') ? ($('pushBrb').value || null) : null;
      await rpc('save_owner_push', { p_shop: shop.id, p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth, p_barber: brb });
      store.set('pushShop', shop.id);
      toast('Telefon bildirimleri açıldı! "Test gönder" ile deneyebilirsiniz.');
      drawPushBar();
    });
  }
}

// ---- Lüks QR Kod Afişi (indirilebilir PNG + yazdırma) ----
function renderQrPoster(canvas, W, H, ambImg) {
  if (!window.makeQR || !shop) return;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const url = cfg.tekIsletme ? new URL('./', location.href).href : new URL('./?isletme=' + shop.id, location.href).href;
  const sc = W / 1080;

  // Arka plan (sıcak abanoz radyal ışık)
  const bg = ctx.createRadialGradient(W / 2, H * 0.25, 0, W / 2, H * 0.45, H * 0.85);
  bg.addColorStop(0, '#231b11'); bg.addColorStop(0.55, '#0f0d0a'); bg.addColorStop(1, '#060504');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // Çift altın çerçeve
  ctx.strokeStyle = 'rgba(230,195,115,0.62)'; ctx.lineWidth = 4 * sc;
  ctx.strokeRect(44 * sc, 44 * sc, W - 88 * sc, H - 88 * sc);
  ctx.strokeStyle = 'rgba(230,195,115,0.28)'; ctx.lineWidth = 2 * sc;
  ctx.strokeRect(60 * sc, 60 * sc, W - 120 * sc, H - 120 * sc);

  // Amblem
  let curY = 104 * sc;
  if (ambImg && ambImg.naturalWidth) {
    const aw = 148 * sc, ah = aw * (ambImg.naturalHeight / ambImg.naturalWidth);
    ctx.drawImage(ambImg, (W - aw) / 2, curY, aw, ah);
    curY += ah + 28 * sc;
  } else curY += 60 * sc;

  // İşletme adı & başlık
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6df9e';
  ctx.font = `700 ${Math.round(58 * sc)}px Georgia, serif`;
  ctx.fillText(shop.name.toLocaleUpperCase('tr-TR'), W / 2, curY + 46 * sc);
  curY += 72 * sc;
  ctx.fillStyle = '#c8b895';
  ctx.font = `600 ${Math.round(28 * sc)}px system-ui, sans-serif`;
  ctx.fillText('ONLINE RANDEVU', W / 2, curY + 24 * sc);
  curY += 64 * sc;

  // Beyaz yuvarlak QR kartı
  const m = window.makeQR(url), N = m.length, qz = 4;
  const cardSz = 560 * sc, cell = cardSz / (N + qz * 2);
  const qx = (W - cardSz) / 2, qy = curY;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(qx, qy, cardSz, cardSz, 28 * sc) : ctx.rect(qx, qy, cardSz, cardSz);
  ctx.fill();
  ctx.fillStyle = '#110e09';
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (m[r][c]) ctx.fillRect(qx + (c + qz) * cell, qy + (r + qz) * cell, Math.ceil(cell), Math.ceil(cell));
  }
  curY += cardSz + 54 * sc;

  // Açıklama & telefon
  ctx.fillStyle = '#f7f3eb';
  ctx.font = `600 ${Math.round(32 * sc)}px system-ui, sans-serif`;
  ctx.fillText('Randevu almak için kameranızla okutun', W / 2, curY);
  curY += 50 * sc;
  if (shop.phone) {
    ctx.fillStyle = '#e6c373';
    ctx.font = `700 ${Math.round(34 * sc)}px Georgia, serif`;
    ctx.fillText(tel(shop.phone), W / 2, curY);
    curY += 44 * sc;
  }
  ctx.fillStyle = '#a89f91';
  ctx.font = `400 ${Math.round(22 * sc)}px system-ui, sans-serif`;
  ctx.fillText(url.replace(/^https?:\/\//, '').slice(0, 48), W / 2, Math.min(H - 92 * sc, curY + 6 * sc));
}
let _amb = null;
function getAmb() {
  if (_amb) return _amb;
  _amb = new Promise(res => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => res(null);
    img.src = 'amblem.webp';
  });
  return _amb;
}
async function drawQrPoster() {
  if (!$('qrCanvas') || !shop || !window.makeQR) return;
  const img = await getAmb();
  renderQrPoster($('qrCanvas'), 540, 675, img);
}
$('qrDl').onclick = async () => {
  const img = await getAmb(), c = document.createElement('canvas');
  renderQrPoster(c, 1080, 1350, img);
  const a = document.createElement('a');
  a.href = c.toDataURL('image/png');
  a.download = 'kuaforum-ali-qr.png';
  document.body.append(a); a.click(); a.remove();
  toast('QR afiş indirildi.');
};
$('qrPrint').onclick = async () => {
  const img = await getAmb(), c = document.createElement('canvas');
  renderQrPoster(c, 1080, 1350, img);
  const dataUrl = c.toDataURL('image/png');
  const w = window.open('', '_blank');
  if (!w) return toast('Yazdırma penceresi açılamadı.', true);
  w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(shop.name)} QR Afiş</title><style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#fff}img{max-width:92vw;max-height:94vh;box-shadow:0 4px 24px rgba(0,0,0,.15)}@media print{img{max-width:100%;max-height:100%;box-shadow:none}}</style></head><body><img src="${dataUrl}" alt="QR"><script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`);
  w.document.close();
};

// ---- Rapor ----
function repRange(mode) {
  const today = (now || new Date().toISOString()).slice(0, 10);
  if (mode === 'today') return [today, today];
  if (mode === 'week') return [addDays(today, -6), today];
  if (mode === 'month') return [today.slice(0, 7) + '-01', today];
  return [addDays(today, -29), today];
}
async function loadReport() {
  if (!shop) return;
  $('repNav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.rp === repMode));
  $('repStatus').hidden = true;
  $('repKpis').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  const [from, to] = repRange(repMode);
  try {
    const r = await rpc('shop_report', { p_shop: shop.id, p_from: from, p_to: to });
    $('repKpis').innerHTML = `
      <div class="kpi gold"><small>Toplam ciro</small><b>${tl(r.revenue)}</b></div>
      <div class="kpi"><small>Randevu</small><b>${r.active}</b></div>
      <div class="kpi"><small>Tamamlanan</small><b>${r.done}</b></div>
      <div class="kpi ${r.cancelled + r.noshow ? 'warn' : ''}"><small>İptal / Gelmedi</small><b>${r.cancelled} / ${r.noshow}</b></div>`;
    $('repBarbers').innerHTML = r.by_barber.length
      ? r.by_barber.map(b => `<div class="rep-item"><div><strong>${esc(b.name)}</strong><div class="mut">${b.count} randevu • ${b.done} tamamlandı${b.cancelled + b.noshow ? ` • ${b.cancelled} iptal, ${b.noshow} gelmedi` : ''}</div></div><b>${tl(b.revenue)}</b></div>`).join('')
      : '<p class="mut">Bu dönemde kayıt yok.</p>';
    $('repServices').innerHTML = r.by_service.length
      ? r.by_service.map(v => `<div class="rep-item"><div><strong>${esc(v.name)}</strong><div class="mut">${v.count} adet</div></div><b>${tl(v.revenue)}</b></div>`).join('')
      : '<p class="mut">Bu dönemde kayıt yok.</p>';
    const maxRev = Math.max(1, ...r.by_day.map(x => x.revenue));
    $('repDays').innerHTML = r.by_day.length
      ? r.by_day.map(x => `<div class="rep-row"><span class="rep-lbl">${+x.day.slice(8)} ${AY[+x.day.slice(5, 7) - 1].slice(0, 3)}</span><div class="rep-track"><div class="rep-fill" style="width:${Math.round((x.revenue / maxRev) * 100)}%"></div></div><span class="rep-val">${tl(x.revenue)}</span></div>`).join('')
      : '<p class="mut">Bu dönemde ciro kaydı yok.</p>';
  } catch (e) {
    $('repKpis').innerHTML = '';
    $('repBarbers').innerHTML = $('repServices').innerHTML = $('repDays').innerHTML = '';
    $('repStatus').hidden = false;
    $('repStatus').textContent = 'Rapor alınamadı: ' + e.message + ' (kurulum/7-faz3.sql dosyasını çalıştırdığınızdan emin olun.)';
  }
}
$('repNav').onclick = e => { const b = e.target.closest('[data-rp]'); if (b) { repMode = b.dataset.rp; loadReport(); } };

// ---- başvuru ve yönetici ----
$('applyForm').onsubmit = e => {
  e.preventDefault();
  busy(e.submitter, async () => {
    await rpc('apply_shop', { p_name: $('an').value, p_owner: $('ao').value, p_phone: $('ap').value, p_city: $('ac').value, p_address: $('aa').value, p_type: $('at').value });
    toast('Başvurunuz gönderildi.'); tab = 'tApply'; await boot();
  });
};
const SDUR = { pending: ['İnceleniyor', 'pending'], active: ['Yayında', 'confirmed'], suspended: ['Durduruldu', 'cancelled'], rejected: ['Reddedildi', 'cancelled'] };
async function loadAdmin() {
  try {
    const l = await rpc('admin_shops');
    const b = (s, st, t, c = '') => `<button class="sm ${c}" data-id="${esc(s.id)}" data-st="${st}" data-n="${esc(s.name)}">${t}</button>`;
    $('adm').innerHTML = l.map(s => `<div class="card"><div class="row sb"><h3>${esc(s.name)}</h3><span class="badge ${SDUR[s.status][1]}">${SDUR[s.status][0]}</span></div><p class="mut">${esc([s.type, s.owner, s.phone && tel(s.phone), s.city, s.address].filter(Boolean).join(' • '))}</p><div class="row">${s.status === 'pending' ? b(s, 'active', 'Onayla', 'main') + b(s, 'rejected', 'Reddet', 'red') : s.status === 'active' ? b(s, 'suspended', 'Yayını durdur', 'red') : b(s, 'active', 'Yayına al')}</div></div>`).join('');
  } catch (e) { toast(e.message, true); }
}
$('adm').onclick = e => {
  const b = e.target.closest('[data-st]');
  if (b) busy(b, async () => {
    if (b.dataset.st !== 'active' && !await ask(`${b.dataset.n} müşterilere kapatılsın mı?`, 'Evet')) return;
    await rpc('admin_set_shop', { p_shop: b.dataset.id, p_status: b.dataset.st });
    await loadAdmin(); toast('Güncellendi.');
  });
};

setInterval(() => { if (ses && shop && tab === 'tDay' && $('newPass').hidden) load(); }, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ses && shop && tab === 'tDay') load(); });
(function init() {
  if (!ready) { $('status').hidden = false; $('status').textContent = 'Kurulum tamamlanmadı: ayar.js dosyasına veritabanı bilgileri yazılmalı.'; return; }
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('access_token')) {
    keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600 });
    history.replaceState(null, '', location.pathname);
    if (h.get('type') === 'recovery') return only('newPass');
  }
  const bad = h.get('error') || h.get('error_code'); if (bad) history.replaceState(null, '', location.pathname);
  const why = 'E-postadaki bağlantının süresi dolmuş veya daha önce kullanılmış. Şifre yenilemek için "Şifremi unuttum" düğmesiyle yeni bağlantı isteyin.';
  if (ses) boot().then(() => { if (bad) toast(why, true); });
  else { only('login'); drawLogin(); if (bad) { $('status').textContent = why; $('status').hidden = false; } }
})();
