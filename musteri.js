let shops = [], now = '', shop, barber, service, day, time, busyList = null, req = 0, lastDraw = '', daysFrom = '', attempt = null;
const rpc = (fn, a) => http('/rest/v1/rpc/' + fn, a);
const show = (id, v) => { $(id).hidden = !v; queueMicrotask(() => { drawBar(); drawSteps(); }); };
const isUuid = s => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || '');
const trackUrl = token => `${location.origin}${location.pathname}?r=${encodeURIComponent(token)}`;
const copyText = (txt, msg = 'Bağlantı kopyalandı.') =>
  navigator.clipboard?.writeText(txt).then(() => toast(msg), () => prompt('Bağlantıyı kopyalayın:', txt));

// ---- alttaki özet çubuğu ----
let formSeen = false, rest = false;
new IntersectionObserver(e => { formSeen = e.at(-1).isIntersecting; drawBar(); }).observe($('sInfo'));
function drawBar() {
  const on = !!shop && !rest && !formSeen && !!(service || (barber && shop.barbers.length > 1));
  $('bar').hidden = !on; document.body.classList.toggle('bar', on); if (!on) return;
  $('barT').textContent = [barber?.name, service?.name].filter(Boolean).join(' • ');
  const [text, btn, to] = !barber && shop.barbers?.length ? ['Berber seçin', 'Berber seç', 'sBarber']
    : !service ? ['Hizmet seçin', 'Hizmet seç', 'sService']
    : !time ? ['Saat seçin', 'Saat seç', 'sTime']
    : [`${gun(day)}, ${time}`, 'Devam et', 'sInfo'];
  $('barS').textContent = (service ? tl(service.price) + ' • ' : '') + text;
  $('barB').textContent = btn; $('barB').onclick = () => go(to);
}
const go = id => $(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });

// ---- 4 Adımlı İlerleme Çubuğu ----
function drawSteps() {
  const box = $('steps');
  if (!shop) { box.hidden = true; return; }
  box.hidden = false;
  const s1 = !!barber || !shop.barbers?.length, s2 = !!service, s3 = !!time;
  const cur = !s1 ? 1 : !s2 ? 2 : !s3 ? 3 : 4;
  const defs = [
    [1, 'Berber', s1, true, 'sBarber'],
    [2, 'Hizmet', s2, s1, 'sService'],
    [3, 'Saat', s3, s1 && s2, 'sTime'],
    [4, 'Onay', false, s1 && s2 && s3, 'sInfo'],
  ];
  const h = defs.map(([n, label, done, en, to]) => {
    const cls = n === cur ? 'cur' : done ? 'done' : '';
    return `<button type="button" class="${cls}" ${en ? '' : 'disabled'} data-to="${to}"><span class="num">${done && n !== cur ? ICO.check : n}</span><span>${label}</span></button>`;
  }).join('');
  if (box._h !== h) { box.innerHTML = box._h = h; }
}
$('steps').onclick = e => { const b = e.target.closest('[data-to]'); if (b && !b.disabled) go(b.dataset.to); };

// ---- Salon Hero & Canlı Açık/Kapalı Durumu ----
function openState(s) {
  if (!s || !now) return { cls: 'closed', text: 'Bilgi yükleniyor' };
  const today = now.slice(0, 10), curM = mins(now.slice(11)), d = dow(today);
  const h = s.hours[d];
  if (h) {
    const o = mins(h[0]), c = mins(h[1]);
    const ls = s.lunch_start ? mins(s.lunch_start) : -1, le = s.lunch_end ? mins(s.lunch_end) : -1;
    if (curM >= o && curM < c) {
      if (ls >= 0 && curM >= ls && curM < le) return { cls: 'break', text: `Mola • ${s.lunch_end}'de açılır` };
      return { cls: 'open', text: `Şu an açık • ${h[1]}'ye kadar` };
    }
    if (curM < o) return { cls: 'closed', text: `Kapalı • Bugün ${h[0]}'de açılır` };
  }
  for (let i = 1; i <= 7; i++) {
    const nd = addDays(today, i), nh = s.hours[dow(nd)];
    if (nh) return { cls: 'closed', text: `Kapalı • ${i === 1 ? 'Yarın' : GUN[dow(nd) - 1]} ${nh[0]}'de açılır` };
  }
  return { cls: 'closed', text: 'Şu an randevuya kapalı' };
}
function drawHero() {
  if (!shop) { $('hero').hidden = true; return; }
  $('hero').hidden = false;
  const st = openState(shop);
  const addr = [shop.address, shop.city].filter(Boolean).join(', ');
  const mapUrl = addr ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([shop.name, addr].join(', ')) : '';
  const mob = /^05/.test(shop.phone || '');
  $('hero').innerHTML = `
    <div class="hero-top">
      <span class="live-pill ${st.cls}"><i class="dot" aria-hidden="true"></i>${esc(st.text)}</span>
      ${shop.type ? `<span class="mut" style="font-size:12px">${esc(shop.type)}</span>` : ''}
    </div>
    <h1>${esc(shop.name)}</h1>
    <div class="hero-meta">
      ${addr ? `<span>${ICO.map}${esc(addr)}</span>` : ''}
      ${shop.phone ? `<span class="tnum">${ICO.phone}${esc(tel(shop.phone))}</span>` : ''}
    </div>
    <div class="hero-actions">
      ${shop.phone ? `<a class="btn" href="tel:${esc(shop.phone)}">${ICO.phone}Ara</a>` : ''}
      ${mob ? `<a class="btn" target="_blank" rel="noopener" href="${esc(wa(shop.phone, `Merhaba ${shop.name}, randevu hakkında bilgi almak istiyorum.`))}">${ICO.wa}WhatsApp</a>` : ''}
      ${mapUrl ? `<a class="btn" target="_blank" rel="noopener" href="${esc(mapUrl)}">${ICO.route}Yol tarifi</a>` : ''}
    </div>`;
}
function drawFooter() {
  if (cfg.tekIsletme) {
    const addr = shop ? [shop.address, shop.city].filter(Boolean).join(', ') : '';
    $('footer').innerHTML = `${shop ? `<span><b>${esc(shop.name)}</b>${addr ? ' • ' + esc(addr) : ''}</span>` : ''}
      <span class="row" style="justify-content:center;gap:14px">${shop ? `<button type="button" class="link" id="kvkkFoot">Aydınlatma metni (KVKK)</button>` : ''}<a class="link" href="panel.html">Kuaför paneli</a></span>`;
    if ($('kvkkFoot')) $('kvkkFoot').onclick = openKvkk;
  } else {
    $('footer').innerHTML = `<span>Kuaför müsünüz? <a class="link" href="panel.html#basvuru">İşletmenizi ekleyin</a></span>`;
  }
}

async function start() {
  drawFooter();
  if (!ready) {
    $('status').className = 'note';
    $('status').textContent = 'Kurulum tamamlanmadı: ayar.js dosyasına veritabanı bilgileri yazılmalı.';
    return;
  }
  // Takip linki (?r=<uuid>) varsa cihazdaki listeye kaydet ve URL'yi temizle
  const qp = new URLSearchParams(location.search);
  const trackTok = qp.get('r');
  let jumpMine = false;
  if (trackTok && isUuid(trackTok)) {
    const tokens = store.get('tokens', []);
    if (!tokens.includes(trackTok)) store.set('tokens', [...tokens, trackTok].slice(-50));
    qp.delete('r');
    const qs = qp.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    jumpMine = true;
  }
  try {
    const r = await rpc('list_shops'); shops = r.shops; now = r.now;
  } catch (e) {
    $('status').className = 'note';
    $('status').innerHTML = `<p>${esc(e.message)}</p><button id="again" style="margin-top:8px">Tekrar dene</button>`;
    $('again').onclick = start;
    return;
  }
  $('status').className = 'note';
  show('status', !shops.length);
  $('status').textContent = 'Şu an randevu alan işletme yok.';
  $('name').value = store.get('me', {}).name || '';
  $('phone').value = store.get('me', {}).phone || '';
  const mineP = loadMine();
  show('sShop', shops.length > 1);
  $('shops').innerHTML = shops.map(s => `<button class="opt" data-id="${esc(s.id)}">
    <span class="opt-lead"><span class="ico-box">${ICO.scissors}</span><span class="opt-meta"><span class="opt-title">${esc(s.name)}</span><small>${esc([s.type, s.city].filter(Boolean).join(', '))}</small></span></span>
    <span class="opt-chk">${ICO.check}</span></button>`).join('');
  const want = qp.get('isletme');
  const first = shops.find(s => s.id === want) || (shops.length === 1 && shops[0]);
  if (first) pickShop(first.id, true);
  if (jumpMine) {
    const list = await mineP;
    if (list?.length) setTimeout(() => go('mine'), 150);
    else toast('Bu takip bağlantısına ait randevu bulunamadı.', true);
  }
}

const mark = (box, attr, v) => box.querySelectorAll('button').forEach(b => {
  b.classList.toggle('on', b.dataset[attr] === v);
  b.setAttribute('aria-pressed', b.dataset[attr] === v);
  queueMicrotask(() => { drawBar(); drawSteps(); });
});

function pickShop(id, quiet) {
  shop = shops.find(s => s.id === id); barber = service = day = time = null; req++;
  mark($('shops'), 'id', id); drawHero(); drawShop(); drawFooter();
  const list = shop.barbers || [], pick = list.length > 1;
  show('sBarber', true); show('sService', !pick); show('sTime', false); show('sInfo', false);
  if (list.length === 1) { barber = list[0]; mark($('chairs'), 'id', barber.id); }
  drawSteps();
  if (!quiet) go('sBarber');
}
function pickBarber(id) {
  if (barber?.id === id && !$('sService').hidden) return go(service ? 'sTime' : 'sService');
  barber = shop.barbers.find(b => b.id === id); mark($('chairs'), 'id', id); show('sService', true);
  if (service) {
    show('sTime', true);
    const open = drawDays();
    if (!open.includes(day)) {
      if (day) toast(`${barber.name} seçili günde izinli; en yakın müsait gün açıldı.`);
      pickDay(open[0]);
    } else pickDay(day);
    go('sTime');
  } else go('sService');
}
function drawShop() {
  $('shopName').textContent = shop.name;
  show('shopName', shops.length > 1);
  $('shopInfo').textContent = shops.length > 1 ? [shop.address, shop.city, shop.phone && tel(shop.phone)].filter(Boolean).join(' • ') : '';
  $('shopInfo').hidden = ! $('shopInfo').textContent;
  const list = shop.barbers || [];
  const todayDow = now ? dow(now.slice(0, 10)) : 0;
  show('chairsT', list.length); show('chairs', list.length);
  $('chairsT').textContent = list.length > 1 ? 'Berberinizi seçin' : 'Berberiniz';
  $('chairs').classList.toggle('one', list.length === 1);
  $('chairs').innerHTML = list.map(b => {
    const longest = Math.max(5, ...b.name.split(/\s+/).map(w => w.length));
    const isOffToday = todayDow && (b.off_days || []).includes(todayDow);
    return `<button type="button" class="chair" data-id="${esc(b.id)}" aria-label="${esc(b.name)}">
      <div class="chair-media">
        <img src="koltuk.webp?v=6" alt="" width="480" height="600" loading="eager">
        <span class="back-name" style="--n:${longest}">${b.name.trim().split(/\s+/).map(w => `<i>${esc(w)}</i>`).join('')}</span>
      </div>
      <div class="plate"><b>${esc(b.name)}</b><small${isOffToday ? ' class="off"' : ''}>${isOffToday ? 'Bugün izinli' : 'Randevuya açık'}</small></div>
    </button>`;
  }).join('');
  $('services').innerHTML = shop.services.map(v => `<button type="button" class="opt" data-id="${esc(v.id)}">
    <span class="opt-lead">
      <span class="ico-box">${svcIcon(v.name)}</span>
      <span class="opt-meta"><span class="opt-title">${esc(v.name)}</span><small>${ICO.clock}${v.duration} dakika</small></span>
    </span>
    <span class="opt-end"><b class="opt-price">${tl(v.price)}</b><span class="opt-chk">${ICO.check}</span></span>
  </button>`).join('');
}
function pickService(id) {
  service = shop.services.find(v => v.id === id); mark($('services'), 'id', id); time = null;
  const open = drawDays();
  show('sTime', true); show('sInfo', false);
  pickDay(open.includes(day) ? day : open[0]); go('sTime');
}
function drawDays() {
  const today = daysFrom = now.slice(0, 10), list = [], off = barber?.off_days || [];
  for (let i = 0; i <= shop.max_days; i++) list.push(addDays(today, i));
  const isOpen = d => !!shop.hours[dow(d)] && !off.includes(dow(d));
  $('days').innerHTML = list.map(d => {
    const bOff = !!shop.hours[dow(d)] && off.includes(dow(d));
    const dis = !isOpen(d);
    return `<button type="button" data-d="${d}" ${dis ? 'disabled' : ''} aria-label="${gun(d)}${bOff ? ' (izinli)' : ''}"><small>${d === today ? 'Bugün' : KISA[dow(d) - 1]}</small>${+d.slice(8)}<small>${bOff ? 'İzinli' : AY[+d.slice(5, 7) - 1].slice(0, 3)}</small></button>`;
  }).join('');
  mark($('days'), 'd', day || '-');
  return list.filter(isOpen);
}
async function refreshShops() {
  let r; try { r = await rpc('list_shops'); } catch { return; }
  shops = r.shops; now = r.now; if (!shop) return;
  const s = shops.find(x => x.id === shop.id), old = service;
  if (!s) { shop = barber = service = day = time = null; req++; ['sBarber', 'sService', 'sTime', 'sInfo', 'steps', 'hero'].forEach(x => show(x, false)); return start(); }
  if (JSON.stringify(s) === JSON.stringify(shop)) { drawHero(); return; }
  shop = s; drawHero(); drawShop(); drawFooter();
  const list = s.barbers || [], had = barber;
  barber = list.find(b => b.id === had?.id) || (!had && list.length === 1 ? list[0] : null);
  if (barber) mark($('chairs'), 'id', barber.id);
  if (!barber && list.length) {
    service = s.services.find(v => v.id === old?.id) || null; if (service) mark($('services'), 'id', service.id);
    time = null; req++; ['sService', 'sTime', 'sInfo'].forEach(x => show(x, false));
    if (had) { toast('Seçtiğiniz berber artık randevu almıyor. Başka bir berber seçin.', true); go('sBarber'); }
    return;
  }
  if (!old) return show('sService', true);
  service = s.services.find(v => v.id === old.id) || null;
  if (!service) { time = null; req++; show('sTime', false); show('sInfo', false); return toast('Seçtiğiniz hizmet artık sunulmuyor. Başka bir hizmet seçin.', true); }
  mark($('services'), 'id', service.id);
  const open = drawDays(); if (!open.includes(day)) return pickDay(open[0]);
  if (time) { drawSum(); if (service.price !== old.price) toast(`${service.name} fiyatı değişti: ${tl(service.price)}`, true); }
  if (busyList) drawTimes();
}
function pickDay(d) {
  if (!d) { req++; day = time = null; $('dayTitle').textContent = $('live').textContent = ''; $('times').innerHTML = '<p class="note">Bu işletme şu an randevuya kapalı.</p>'; return show('sInfo', false); }
  day = d; time = null; busyList = null; lastDraw = ''; mark($('days'), 'd', d);
  $('dayTitle').textContent = gun(d);
  $('times').innerHTML = '<div class="skel-wrap"><div class="skel"></div><div class="skel"></div></div>';
  show('sInfo', false); loadBusy();
}
async function loadBusy() {
  if (!shop || !day || (!barber && shop.barbers?.length)) return;
  const my = ++req;
  try {
    const r = await rpc('get_busy', { p_shop: shop.id, p_day: day, ...(barber && { p_barber: barber.id }) });
    if (my !== req) return;
    now = r.now; drawHero();
    if (daysFrom !== now.slice(0, 10)) {
      const open = drawDays();
      if (!open.includes(day)) { toast('Yeni güne geçildi. Günü ve saati yeniden seçin.'); return pickDay(open[0]); }
    }
    busyList = r.busy; $('live').textContent = 'Canlı • ' + now.slice(11); drawTimes();
  } catch (e) {
    if (my === req) {
      $('live').textContent = 'Bağlantı yok';
      if (!busyList) $('times').innerHTML = `<p class="note">${esc(e.message)}</p>`;
    }
  }
}
function slots() {
  const h = shop.hours[dow(day)]; if (!h) return [];
  const end = mins(h[1]), ls = shop.lunch_start ? mins(shop.lunch_start) : 1e4, le = shop.lunch_end ? mins(shop.lunch_end) : 1e4, out = [];
  for (let m = mins(h[0]); m < end; m += shop.slot_min) {
    const e = m + service.duration;
    if ((day === now.slice(0, 10) && m <= mins(now.slice(11))) || (m >= ls && m < le)) continue;
    const full = busyList.some(([a, b]) => m >= mins(a) && m < mins(b));
    const short = e > end || (m < le && e > ls) || busyList.some(([a, b]) => m < mins(b) && e > mins(a));
    out.push({ t: hhmm(m), s: full ? 'full' : short ? 'short' : '' });
  }
  return out;
}
function drawTimes() {
  const list = slots();
  if (time && list.find(x => x.t === time)?.s !== '') {
    time = null; show('sInfo', false);
    const full = () => toast('Seçtiğiniz saat az önce doldu. Başka bir saat seçin.', true);
    if (attempt) settle(attempt.token).then(ok => ok || full()); else full();
  }
  const btns = l => l.map(x =>
    `<button type="button" data-t="${x.t}" class="${x.s}" ${x.s ? 'disabled' : ''}><span>${x.t}</span>${x.s ? `<small>${x.s === 'full' ? 'Dolu' : 'Kısa'}</small>` : ''}</button>`).join('');
  const groups = [['Sabah', ICO.sun, 0, 720], ['Öğleden sonra', ICO.sunset, 720, 1020], ['Akşam', ICO.moon, 1020, 1e4]]
    .map(([n, ic, a, b]) => [n, ic, list.filter(x => mins(x.t) >= a && mins(x.t) < b)])
    .filter(g => g[2].length);
  const html = groups.length
    ? groups.map(([n, ic, l]) => `<div class="tg"><h4>${ic}${n}</h4><div class="times">${btns(l)}</div></div>`).join('') +
      `<div class="time-legend"><span><i></i>Müsait</span><span><i class="lg-on"></i>Seçili</span><span><i class="lg-full"></i>Dolu / Süre yetersiz (Kısa)</span></div>`
    : '<p class="note">Bu gün için uygun saat kalmadı. Başka bir gün seçin.</p>';
  if (html !== lastDraw) { $('times').innerHTML = lastDraw = html; }
  mark($('times'), 't', time || '-');
}

// ---- Robot kontrolü (Cloudflare Turnstile) ----
let proof = '', widget = null, botLoading = false;
function botFail() { $('bot').innerHTML = '<p class="mut">Robot kontrolü yüklenemedi. Reklam engelleyici varsa kapatıp sayfayı yenileyin ya da işletmeyi arayın.</p>'; }
function loadBot() {
  if (!cfg.turnstile || widget !== null || botLoading) return;
  botLoading = true; $('bot').hidden = false;
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onerror = () => { botLoading = false; s.remove(); botFail(); };
  s.onload = () => {
    botLoading = false; $('bot').innerHTML = '';
    widget = turnstile.render('#bot', {
      sitekey: cfg.turnstile, theme: 'dark', language: 'tr',
      size: $('bot').clientWidth < 300 ? 'compact' : 'flexible',
      callback: t => proof = t, 'expired-callback': () => proof = '', 'error-callback': () => { proof = ''; },
    });
  };
  document.head.append(s);
}
function newProof() { proof = ''; if (widget !== null) turnstile.reset(widget); }
async function getProof() {
  if (!cfg.turnstile) return null;
  for (let i = 0; i < 80 && !proof; i++) await new Promise(r => setTimeout(r, 100));
  if (!proof) throw new Error('Robot kontrolü tamamlanmadı. Düğmenin üstündeki kutuyu tamamlayıp tekrar deneyin.');
  return proof;
}

function pickTime(t) {
  time = t; mark($('times'), 't', t); show('sInfo', true);
  drawSum(); loadBot(); go('sInfo');
}
const drawSum = () => $('sum').textContent = `${barber ? barber.name + ' • ' : ''}${gun(day)}, ${time} • ${service.name} (${service.duration} dk) • ${tl(service.price)}`;
const calOf = b => {
  const s = shops.find(x => x.id === b.shop_id) || shops.find(x => x.name === b.shop);
  return {
    ...b,
    phone: b.shop_phone,
    address: [b.address, s?.city].filter(Boolean).join(', '),
    duration: b.duration || s?.services.find(v => v.name === b.service)?.duration || 30,
  };
};
function booked(b) {
  attempt = time = null; rest = true; show('sInfo', false); mark($('times'), 't', '-');
  const ok = b.status === 'confirmed', c = calOf(b);
  $('doneBadge').className = 'badge ' + (ok ? 'confirmed' : 'pending');
  $('doneBadge').textContent = ok ? 'Onaylandı' : 'Onay bekliyor';
  $('doneT').textContent = ok ? 'Randevunuz onaylandı' : 'Randevunuz alındı';
  $('doneTime').textContent = b.start.slice(11);
  $('doneDay').textContent = gun(b.start);
  $('doneList').innerHTML = [
    ['Berber', b.barber],
    ['Hizmet', b.service + (c.duration ? ` (${c.duration} dk)` : '')],
    ['Ücret', tl(b.price)],
    ['Adres', c.address],
  ].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('doneNote').textContent = ok
    ? 'Bu kartın ekran görüntüsünü alabilir veya takip bağlantısını kaydedebilirsiniz.'
    : 'Kuaför onaylayınca durumu bu sayfadaki Randevularım bölümünde göreceksiniz.';
  $('doneMap').hidden = !c.address;
  $('doneMap').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([b.shop, c.address].join(', '));
  $('doneCal').onclick = () => addCal(c);
  $('doneCopy').hidden = !b.token;
  $('doneCopy').onclick = () => copyText(trackUrl(b.token), 'Takip bağlantısı kopyalandı. İstediğiniz tarayıcıdan açabilirsiniz.');
  const pushOn = b.token && store.get('pushToks', []).includes(b.token);
  const canAskPush = !!b.token && pushSupported() && !isIosNonPwa();
  $('donePush').hidden = !canAskPush;
  $('iosTip').hidden = !b.token || !isIosNonPwa() || !cfg.vapidPublic;
  if (canAskPush) {
    $('donePush').innerHTML = pushOn ? `${ICO.check} Bildirimler açık` : `${ICO.bell} Randevu onay/değişiklik bildirimi al`;
    $('donePush').disabled = pushOn;
    $('donePush').onclick = () => busy($('donePush'), async () => {
      await enableCustPush(b.token);
      $('donePush').innerHTML = `${ICO.check} Bildirimler açık`;
      $('donePush').disabled = true;
      loadMine();
    });
  }
  if (!$('done').open) $('done').showModal();
}
async function enableCustPush(token) {
  const sub = await subscribePush();
  await rpc('save_customer_push', { p_token: token, p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth });
  const list = store.get('pushToks', []);
  if (!list.includes(token)) store.set('pushToks', [...list, token].slice(-50));
  toast('Bildirimler açıldı! Onay veya saat değişikliğinde telefonunuza bildirim düşecek.');
}
$('done').onclose = () => go('mine');

async function settle(token) {
  const b = (await loadMine())?.find(x => x.token === token);
  if (b) booked(b);
  return !!b;
}

let mineNow = [];
async function loadMine() {
  const tokens = store.get('tokens', []);
  if (!tokens.length) { show('mine', false); return []; }
  let list; try { list = await rpc('my_bookings', { p_tokens: tokens.slice(-50) }); } catch { return []; }
  show('mine', list.length); mineNow = list;
  const active = list.filter(b => b.can_cancel || b.cancel_locked).reverse();
  const old = list.filter(b => !b.can_cancel && !b.cancel_locked).slice(0, 3);
  const pushToks = store.get('pushToks', []);
  const showPushBtn = pushSupported() && !isIosNonPwa();
  $('mineList').innerHTML = [...active, ...old].map(b => {
    const canAct = b.can_cancel || b.cancel_locked;
    const pOn = pushToks.includes(b.token);
    return `<div class="card mine-card s-${esc(b.status)}">
      <div class="row sb">
        <span class="big tnum">${gun(b.start)}, ${esc(b.start.slice(11))}</span>
        <span class="badge ${esc(b.status)}">${DURUM[b.status]}${b.status === 'cancelled' && b.cancelled_by === 'shop' ? ' (işletme)' : ''}</span>
      </div>
      <p class="mut">${esc(b.shop)} • ${b.barber ? esc(b.barber) + ' • ' : ''}${esc(b.service)} • <b style="color:var(--gold-hi)">${tl(b.price)}</b></p>
      ${canAct ? `<div class="row">
        ${b.shop_phone ? `<a class="btn sm" href="tel:${esc(b.shop_phone)}">${ICO.phone}Ara</a>${/^05/.test(b.shop_phone) ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(wa(b.shop_phone, `Merhaba, ${gun(b.start)} saat ${b.start.slice(11)} için ${b.service} randevusu aldım.`))}">${ICO.wa}WhatsApp</a>` : ''}` : ''}
        <button type="button" class="sm" data-cal="${esc(b.token)}">${ICO.calendar}Takvim</button>
        ${showPushBtn ? `<button type="button" class="sm" data-push="${esc(b.token)}" ${pOn ? 'disabled' : ''}>${pOn ? ICO.check + 'Bildirim açık' : ICO.bell + 'Bildirim al'}</button>` : ''}
        <button type="button" class="sm" data-copy="${esc(b.token)}">${ICO.copy}Takip linki</button>
        ${b.can_cancel ? `<button type="button" class="sm red" data-cancel="${esc(b.token)}">İptal et</button>` : ''}
      </div>
      ${b.cancel_locked ? `<p class="mut" style="color:var(--wait)">Randevuya az kaldığı için online iptal kapalı. Değişiklik için lütfen işletmeyi arayın.</p>` : ''}` : ''}
    </div>`;
  }).join('');
  return list;
}

for (const x of ['shops', 'chairs', 'services', 'days', 'times']) $(x).addEventListener('click', () => { rest = false; });
$('shops').onclick = e => { const b = e.target.closest('button'); if (b) pickShop(b.dataset.id); };
$('chairs').onclick = e => { const b = e.target.closest('button'); if (b) pickBarber(b.dataset.id); };
$('services').onclick = e => { const b = e.target.closest('button'); if (b) pickService(b.dataset.id); };
$('days').onclick = e => { const b = e.target.closest('button'); if (b) pickDay(b.dataset.d); };
$('times').onclick = e => { const b = e.target.closest('button'); if (b) pickTime(b.dataset.t); };

function openKvkk() {
  if (!shop) return;
  $('kvkkWho').textContent = [shop.legal_name && shop.legal_name !== shop.name ? `${shop.legal_name} (${shop.name})` : shop.name, [shop.address, shop.city].filter(Boolean).join(', '), shop.phone && tel(shop.phone)].filter(Boolean).join(' • ');
  $('kvkkKeep').textContent = shop.keep_months;
  $('kvkk').showModal(); $('kvkk').scrollTop = 0;
}
$('kvkkBtn').onclick = openKvkk;

$('mineList').onclick = e => {
  const p = e.target.closest('[data-push]');
  if (p) return busy(p, async () => { await enableCustPush(p.dataset.push); loadMine(); });
  const c = e.target.closest('[data-copy]');
  if (c) return copyText(trackUrl(c.dataset.copy), 'Takip bağlantısı kopyalandı.');
  const k = e.target.closest('[data-cal]');
  if (k) return addCal(calOf(mineNow.find(x => x.token === k.dataset.cal)));
  const b = e.target.closest('[data-cancel]'); if (!b) return;
  busy(b, async () => {
    if (!await ask('Randevunuz iptal edilsin mi? Saat başkalarına açılacak.', 'Evet, iptal et')) return;
    await rpc('cancel_booking', { p_token: b.dataset.cancel });
    toast('Randevunuz iptal edildi.');
    loadMine(); loadBusy();
  });
};

$('form').onsubmit = e => {
  e.preventDefault();
  busy($('send'), async () => {
    if (!time) return;
    const human = await getProof(); if (!time) return;
    const name = $('name').value.trim(), phone = $('phone').value.trim();
    const key = [shop.id, barber?.id, service.id, day, time, phone].join('|');
    if (attempt?.key !== key) attempt = { key, token: uuid() };
    const { token } = attempt, tokens = store.get('tokens', []);
    if (!tokens.includes(token)) store.set('tokens', [...tokens, token].slice(-50));
    store.set('me', { name, phone });
    const snap = {
      token, shop_id: shop.id, start: day + 'T' + time, barber: barber?.name,
      service: service.name, price: service.price, duration: service.duration,
      shop: shop.name, address: shop.address, shop_phone: shop.phone,
    };
    let r;
    try {
      r = await rpc('book', {
        p_shop: shop.id, p_service: service.id, p_start: day + 'T' + time,
        p_name: name, p_phone: phone, p_token: token, p_price: service.price,
        p_proof: human, ...(barber && { p_barber: barber.id }),
      });
    } catch (err) {
      if (err.code === 'P0001') {
        attempt = null;
        store.set('tokens', store.get('tokens', []).filter(x => x !== token));
        await refreshShops(); if (service) await loadBusy(); throw err;
      }
      if (await settle(token)) return loadBusy();
      throw new Error('Yanıt alınamadı. Düğmeye tekrar dokunun; aynı randevu iki kez açılmaz.');
    } finally { newProof(); }
    booked({ ...snap, token: r.token || token, status: r.status });
    await Promise.all([loadBusy(), loadMine()]);
  });
};

setInterval(() => { if (!document.hidden && service) loadBusy(); }, 7000);
setInterval(() => { if (!document.hidden) loadMine(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ready) { refreshShops().then(() => { if (service) loadBusy(); }); loadMine(); } });
setInterval(() => { if (!document.hidden && shop) refreshShops(); }, 120000);
start();
