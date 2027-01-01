let shops = [], now = '', shop, barber, service, day, time, busyList = null, req = 0, lastDraw = '', daysFrom = '', attempt = null;
const rpc = (fn, a) => http('/rest/v1/rpc/' + fn, a);
const show = (id, v) => { $(id).hidden = !v; queueMicrotask(drawBar) };
// ---- alttaki özet çubuğu ----
let formSeen = false, rest = false; // rest: randevu alındı, yeni seçime kadar çubuk gizli
new IntersectionObserver(e => { formSeen = e.at(-1).isIntersecting; drawBar() }).observe($('sInfo'));
function drawBar() {
  const on = !!shop && !rest && !formSeen && !!(service || barber && shop.barbers.length > 1);
  $('bar').hidden = !on; document.body.classList.toggle('bar', on); if (!on) return;
  $('barT').textContent = [barber?.name, service?.name].filter(Boolean).join(' • ');
  const [text, btn, to] = !barber && shop.barbers?.length ? ['Berber seçin', 'Berber seç', 'sBarber'] : !service ? ['Şimdi hizmet seçin', 'Hizmet seç', 'sService'] : !time ? ['Saat seçin', 'Saat seç', 'sTime'] : [`${gun(day)}, ${time}`, 'Devam et', 'sInfo'];
  $('barS').textContent = (service ? tl(service.price) + ' • ' : '') + text; $('barB').textContent = btn; $('barB').onclick = () => go(to);
}
const go = id => $(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });

async function start() {
  if (!ready) { $('status').textContent = 'Kurulum tamamlanmadı: ayar.js dosyasına veritabanı bilgileri yazılmalı.'; return }
  try {
    const r = await rpc('list_shops'); shops = r.shops; now = r.now;
  } catch (e) {
    $('status').innerHTML = `<p>${esc(e.message)}</p><button id="again">Tekrar dene</button>`; $('again').onclick = start; return;
  }
  show('status', !shops.length); $('status').textContent = 'Şu an randevu alan işletme yok.';
  $('name').value = store.get('me', {}).name || ''; $('phone').value = store.get('me', {}).phone || '';
  loadMine();
  show('sShop', shops.length > 1);
  $('shops').innerHTML = shops.map(s => `<button class="opt" data-id="${esc(s.id)}"><span>${esc(s.name)}<small>${esc([s.type, s.city].filter(Boolean).join(', '))}</small></span></button>`).join('');
  const want = new URLSearchParams(location.search).get('isletme');
  const first = shops.find(s => s.id === want) || (shops.length === 1 && shops[0]);
  if (first) pickShop(first.id, true);
}
const mark = (box, attr, v) => box.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset[attr] === v); b.setAttribute('aria-pressed', b.dataset[attr] === v); queueMicrotask(drawBar) });

function pickShop(id, quiet) {
  shop = shops.find(s => s.id === id); barber = service = day = time = null; req++; mark($('shops'), 'id', id); drawShop();
  const list = shop.barbers || [], pick = list.length > 1;
  show('sBarber', true); show('sService', !pick); show('sTime', false); show('sInfo', false);
  if (list.length === 1) { barber = list[0]; mark($('chairs'), 'id', barber.id) }
  if (!quiet) go('sBarber');
}
// Her berberin takvimi ayrıdır: berber değişince saatler yeniden yüklenir
function pickBarber(id) {
  if (barber?.id === id && !$('sService').hidden) return go(service ? 'sTime' : 'sService');
  barber = shop.barbers.find(b => b.id === id); mark($('chairs'), 'id', id); show('sService', true);
  if (service) { show('sTime', true); pickDay(day); go('sTime') } else go('sService');
}
function drawShop() {
  $('shopName').textContent = shop.name; show('shopName', shops.length > 1); // tek işletmede ad zaten üst çubukta
  $('shopInfo').textContent = [shop.address, shop.city, shop.phone && tel(shop.phone)].filter(Boolean).join(' • ');
  const list = shop.barbers || []; show('chairsT', list.length); show('chairs', list.length); $('chairsT').textContent = list.length > 1 ? 'Berberinizi seçin' : 'Berberiniz';
  // Ad koltuğun sırtına sığsın diye en uzun kelimeye göre küçülür
  $('chairs').innerHTML = list.map(b => `<button class="chair" data-id="${esc(b.id)}" aria-label="${esc(b.name)}"><img src="koltuk.svg" alt="" width="240" height="300"><span style="--n:${Math.max(6, ...b.name.split(' ').map(w => w.length))}">${esc(b.name)}</span></button>`).join('');
  $('services').innerHTML = shop.services.map(v => `<button class="opt" data-id="${esc(v.id)}"><span>${esc(v.name)}<small>${v.duration} dakika</small></span><b>${tl(v.price)}</b></button>`).join('');
}
function pickService(id) {
  service = shop.services.find(v => v.id === id); mark($('services'), 'id', id); time = null;
  const open = drawDays();
  show('sTime', true); show('sInfo', false);
  pickDay(open.includes(day) ? day : open[0]); go('sTime');
}
// Gün şeridini bugünden başlatır, seçilebilen günleri döndürür
function drawDays() {
  const today = daysFrom = now.slice(0, 10), list = [];
  for (let i = 0; i <= shop.max_days; i++) list.push(addDays(today, i));
  $('days').innerHTML = list.map(d => `<button data-d="${d}" ${shop.hours[dow(d)] ? '' : 'disabled'} aria-label="${gun(d)}"><small>${d === today ? 'Bugün' : KISA[dow(d) - 1]}</small>${+d.slice(8)}<small>${AY[+d.slice(5, 7) - 1].slice(0, 3)}</small></button>`).join('');
  mark($('days'), 'd', day || '-'); return list.filter(d => shop.hours[dow(d)]);
}
// Kuaför açık sayfadayken fiyatı, hizmeti veya saatleri değiştirmiş olabilir
async function refreshShops() {
  let r; try { r = await rpc('list_shops') } catch { return }
  shops = r.shops; now = r.now; if (!shop) return;
  const s = shops.find(x => x.id === shop.id), old = service;
  if (!s) { shop = barber = service = day = time = null; req++; ['sBarber', 'sService', 'sTime', 'sInfo'].forEach(x => show(x, false)); return start() }
  if (JSON.stringify(s) === JSON.stringify(shop)) return;
  shop = s; drawShop();
  const list = s.barbers || [], had = barber; barber = list.find(b => b.id === had?.id) || (!had && list.length === 1 ? list[0] : null);
  if (barber) mark($('chairs'), 'id', barber.id);
  if (!barber && list.length) { // seçilen berber ayrıldı ya da sayfa açıkken ikinci berber eklendi
    service = s.services.find(v => v.id === old?.id) || null; if (service) mark($('services'), 'id', service.id);
    time = null; req++; ['sService', 'sTime', 'sInfo'].forEach(x => show(x, false));
    if (had) { toast('Seçtiğiniz berber artık randevu almıyor. Başka bir berber seçin.', true); go('sBarber') } return;
  }
  if (!old) return show('sService', true);
  service = s.services.find(v => v.id === old.id) || null;
  if (!service) { time = null; req++; show('sTime', false); show('sInfo', false); return toast('Seçtiğiniz hizmet artık sunulmuyor. Başka bir hizmet seçin.', true) }
  mark($('services'), 'id', service.id);
  const open = drawDays(); if (!open.includes(day)) return pickDay(open[0]);
  if (time) { drawSum(); if (service.price !== old.price) toast(`${service.name} fiyatı değişti: ${tl(service.price)}`, true) }
  if (busyList) drawTimes();
}
function pickDay(d) {
  if (!d) { req++; day = time = null; $('dayTitle').textContent = $('live').textContent = ''; $('times').innerHTML = '<p class="mut">Bu işletme şu an randevuya kapalı.</p>'; return show('sInfo', false) }
  day = d; time = null; busyList = null; lastDraw = ''; mark($('days'), 'd', d);
  $('dayTitle').textContent = gun(d); $('times').innerHTML = '<p class="mut">Saatler yükleniyor…</p>'; show('sInfo', false); loadBusy();
}
async function loadBusy() {
  if (!shop || !day || !barber && shop.barbers?.length) return; const my = ++req;
  try {
    const r = await rpc('get_busy', { p_shop: shop.id, p_day: day, ...(barber && { p_barber: barber.id }) }); if (my !== req) return;
    now = r.now;
    if (daysFrom !== now.slice(0, 10)) { // sayfa gece yarısını açık geçti
      const open = drawDays(); if (!open.includes(day)) { toast('Yeni güne geçildi. Günü ve saati yeniden seçin.'); return pickDay(open[0]) }
    }
    busyList = r.busy; $('live').textContent = 'Canlı • ' + now.slice(11); drawTimes();
  } catch (e) { if (my === req) { $('live').textContent = 'Bağlantı yok'; if (!busyList) $('times').innerHTML = `<p class="mut">${esc(e.message)}</p>` } }
}
function slots() {
  const h = shop.hours[dow(day)]; if (!h) return [];
  const end = mins(h[1]), ls = shop.lunch_start ? mins(shop.lunch_start) : 1e4, le = shop.lunch_end ? mins(shop.lunch_end) : 1e4, out = [];
  for (let m = mins(h[0]); m < end; m += shop.slot_min) {
    const e = m + service.duration;
    if (day === now.slice(0, 10) && m <= mins(now.slice(11)) || m >= ls && m < le) continue;
    const full = busyList.some(([a, b]) => m >= mins(a) && m < mins(b));
    const short = e > end || m < le && e > ls || busyList.some(([a, b]) => m < mins(b) && e > mins(a));
    out.push({ t: hhmm(m), s: full ? 'full' : short ? 'short' : '' });
  }
  return out;
}
function drawTimes() {
  const list = slots();
  if (time && list.find(x => x.t === time)?.s !== '') {
    time = null; show('sInfo', false);
    // Saati dolduran, yanıtı bize ulaşmamış kendi randevumuz olabilir
    const full = () => toast('Seçtiğiniz saat az önce doldu. Başka bir saat seçin.', true);
    if (attempt) settle(attempt.token).then(ok => ok || full()); else full();
  }
  const btns = l => l.map(x =>
    `<button data-t="${x.t}" class="${x.s}" ${x.s ? 'disabled' : ''}><span>${x.t}</span>${x.s ? `<small>${x.s === 'full' ? 'Dolu' : 'Süre yetmez'}</small>` : ''}</button>`).join('');
  const html = [['Sabah', 0, 720], ['Öğleden sonra', 720, 1020], ['Akşam', 1020, 1e4]].map(([n, a, b]) => [n, list.filter(x => mins(x.t) >= a && mins(x.t) < b)]).filter(g => g[1].length)
    .map(([n, l]) => `<div class="tg"><h4>${n}</h4><div class="times">${btns(l)}</div></div>`).join('') || '<p class="mut">Bu gün için saat kalmadı. Başka bir gün seçin.</p>';
  if (html !== lastDraw) { $('times').innerHTML = lastDraw = html } mark($('times'), 't', time || '-');
}
// ---- Robot kontrolü (Cloudflare Turnstile) ----
let proof = '', widget = null, botLoading = false;
function botFail() { $('bot').innerHTML = '<p class="mut">Robot kontrolü yüklenemedi. Reklam engelleyici varsa kapatıp sayfayı yenileyin ya da işletmeyi arayın.</p>' }
function loadBot() {
  if (!cfg.turnstile || widget !== null || botLoading) return; botLoading = true; $('bot').hidden = false;
  const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.onerror = () => { botLoading = false; s.remove(); botFail() };
  s.onload = () => {
    botLoading = false; $('bot').innerHTML = '';
    widget = turnstile.render('#bot', { sitekey: cfg.turnstile, theme: 'dark', language: 'tr', size: $('bot').clientWidth < 300 ? 'compact' : 'flexible',
      callback: t => proof = t, 'expired-callback': () => proof = '', 'error-callback': () => { proof = '' } });
  };
  document.head.append(s);
}
// Yanıt tek kullanımlıktır; her denemeden sonra yenisi istenir
function newProof() { proof = ''; if (widget !== null) turnstile.reset(widget) }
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
const drawSum = () => $('sum').textContent = `${barber ? barber.name + ' • ' : ''}${gun(day)}, ${time} • ${service.name} • ${tl(service.price)}`;
const calOf = b => { const s = shops.find(x => x.name === b.shop); return { ...b, phone: b.shop_phone, address: [b.address, s?.city].filter(Boolean).join(', '), duration: b.duration || s?.services.find(v => v.name === b.service)?.duration } };
function booked(b) {
  attempt = time = null; rest = true; show('sInfo', false); mark($('times'), 't', '-');
  const ok = b.status === 'confirmed', c = calOf(b);
  $('doneT').textContent = ok ? 'Randevunuz onaylandı' : 'Randevunuz alındı'; $('doneTime').textContent = b.start.slice(11); $('doneDay').textContent = gun(b.start);
  $('doneList').innerHTML = [['Berber', b.barber], ['Hizmet', b.service], ['Ücret', tl(b.price)], ['Adres', c.address]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('doneNote').textContent = ok ? 'Gelemeyecekseniz bu sayfadaki Randevularım bölümünden iptal edin.' : 'Kuaför onaylayınca durumu bu sayfadaki Randevularım bölümünde göreceksiniz.';
  $('doneMap').hidden = !c.address; $('doneMap').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([b.shop, c.address].join(', '));
  $('doneCal').onclick = () => addCal(c); if (!$('done').open) $('done').showModal();
}
$('done').onclose = () => go('mine');
// Yanıtı gelmeyen istek aslında kaydolmuş mu?
async function settle(token) {
  const b = (await loadMine())?.find(x => x.token === token); if (b) booked(b); return !!b;
}
let mineNow = [];
async function loadMine() {
  const tokens = store.get('tokens', []); if (!tokens.length) return show('mine', false);
  let list; try { list = await rpc('my_bookings', { p_tokens: tokens.slice(-50) }) } catch { return }
  show('mine', list.length); mineNow = list;
  // Yaklaşanlar en yakından başlar, ardından geçmiş
  const up = list.filter(b => b.can_cancel).reverse(), old = list.filter(b => !b.can_cancel).slice(0, 3);
  $('mineList').innerHTML = [...up, ...old].map(b => `<div class="card"><div class="row sb"><span class="big">${gun(b.start)}, ${esc(b.start.slice(11))}</span><span class="st ${esc(b.status)}">${DURUM[b.status]}${b.status === 'cancelled' && b.cancelled_by === 'shop' ? ' (işletme)' : ''}</span></div>
    <p class="mut">${esc(b.shop)} • ${b.barber ? esc(b.barber) + ' • ' : ''}${esc(b.service)} • ${tl(b.price)}</p>${b.can_cancel ? `<div class="row">${b.shop_phone ? `<a class="btn" href="tel:${esc(b.shop_phone)}">Ara</a>${/^05/.test(b.shop_phone) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(wa(b.shop_phone, `Merhaba, ${gun(b.start)} saat ${b.start.slice(11)} için ${b.service} randevusu aldım.`))}">WhatsApp</a>` : ''}` : ''}<button data-cal="${esc(b.token)}">Takvime ekle</button><button class="red" data-cancel="${esc(b.token)}">İptal et</button></div>` : ''}</div>`).join('');
  return list;
}
for (const x of ['shops', 'chairs', 'services', 'days', 'times']) $(x).addEventListener('click', () => { rest = false });
$('shops').onclick = e => { const b = e.target.closest('button'); if (b) pickShop(b.dataset.id) };
$('chairs').onclick = e => { const b = e.target.closest('button'); if (b) pickBarber(b.dataset.id) };
$('services').onclick = e => { const b = e.target.closest('button'); if (b) pickService(b.dataset.id) };
$('days').onclick = e => { const b = e.target.closest('button'); if (b) pickDay(b.dataset.d) };
$('times').onclick = e => { const b = e.target.closest('button'); if (b) pickTime(b.dataset.t) };
$('kvkkBtn').onclick = () => {
  $('kvkkWho').textContent = [shop.legal_name && shop.legal_name !== shop.name ? `${shop.legal_name} (${shop.name})` : shop.name, [shop.address, shop.city].filter(Boolean).join(', '), shop.phone && tel(shop.phone)].filter(Boolean).join(' • ');
  $('kvkkKeep').textContent = shop.keep_months; $('kvkk').showModal(); $('kvkk').scrollTop = 0;
};
$('mineList').onclick = e => {
  const k = e.target.closest('[data-cal]'); if (k) return addCal(calOf(mineNow.find(x => x.token === k.dataset.cal)));
  const b = e.target.closest('[data-cancel]'); if (!b) return;
  busy(b, async () => {
    if (!await ask('Randevunuz iptal edilsin mi? Saat başkalarına açılacak.', 'Evet, iptal et')) return;
    await rpc('cancel_booking', { p_token: b.dataset.cancel }); toast('Randevunuz iptal edildi.'); loadMine(); loadBusy();
  });
};
$('form').onsubmit = e => {
  e.preventDefault();
  busy($('send'), async () => {
    if (!time) return;
    const human = await getProof(); if (!time) return; // beklerken saat dolmuş olabilir
    const name = $('name').value.trim(), phone = $('phone').value.trim();
    // Randevu kodu istekten ÖNCE telefona yazılır; yanıt kaybolsa da randevu listede bulunur
    const key = [shop.id, barber?.id, service.id, day, time, phone].join('|'); if (attempt?.key !== key) attempt = { key, token: uuid() };
    const { token } = attempt, tokens = store.get('tokens', []); if (!tokens.includes(token)) store.set('tokens', [...tokens, token]);
    store.set('me', { name, phone });
    // Yanıt beklenirken saat listesi yenilenip seçimi silebilir; onay ekranı bu kopyayı kullanır
    const snap = { start: day + 'T' + time, barber: barber?.name, service: service.name, price: service.price, duration: service.duration, shop: shop.name, address: shop.address, shop_phone: shop.phone };
    let r;
    try { r = await rpc('book', { p_shop: shop.id, p_service: service.id, p_start: day + 'T' + time, p_name: name, p_phone: phone, p_token: token, p_price: service.price, p_proof: human, ...(barber && { p_barber: barber.id }) }) }
    catch (err) {
      if (err.code === 'P0001') { // kesin ret: kayıt açılmadı
        attempt = null; store.set('tokens', store.get('tokens', []).filter(x => x !== token)); await refreshShops(); if (service) await loadBusy(); throw err;
      }
      if (await settle(token)) return loadBusy();
      throw new Error('Yanıt alınamadı. Düğmeye tekrar dokunun; aynı randevu iki kez açılmaz.');
    } finally { newProof() }
    booked({ ...snap, status: r.status });
    await Promise.all([loadBusy(), loadMine()]);
  });
};
// Başkasının aldığı saat birkaç saniye içinde "Dolu" olur
setInterval(() => { if (!document.hidden && service) loadBusy() }, 7000);
setInterval(() => { if (!document.hidden) loadMine() }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ready) { refreshShops().then(() => { if (service) loadBusy() }); loadMine() } });
setInterval(() => { if (!document.hidden && shop) refreshShops() }, 120000);
start();
