// İki sayfanın ortak kullandığı yardımcılar
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('ka2_' + k)) ?? d } catch { return d } },
  set(k, v) { try { v == null ? localStorage.removeItem('ka2_' + k) : localStorage.setItem('ka2_' + k, JSON.stringify(v)) } catch {} },
};
const cfg = window.AYAR || {}, ready = !!(cfg.url && cfg.anahtar), base = (cfg.url || '').replace(/\/+$/, '');

async function http(path, body, { token, method = 'POST' } = {}) {
  const headers = { apikey: cfg.anahtar, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
  let r, t;
  try {
    r = await fetch(base + path, { method, headers, body: JSON.stringify(body || {}), signal: stop.signal });
    t = await r.text();
  } catch { throw Object.assign(new Error('Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.'), { net: true }) }
  finally { clearTimeout(timer) }
  let j = null; try { j = t ? JSON.parse(t) : null } catch {}
  if (!r.ok) {
    // P0001: veritabanındaki kendi Türkçe hata mesajlarımız
    const e = new Error(j?.code === 'P0001' ? j.message : 'İşlem yapılamadı. Biraz sonra tekrar deneyin.');
    e.status = r.status; e.code = j?.error_code || j?.code; throw e;
  }
  return j;
}

const uuid = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
const AY = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const GUN = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
const KISA = ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
const utc = d => new Date(d.slice(0, 10) + 'T12:00:00Z');
const addDays = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) };
const dow = d => utc(d).getUTCDay() || 7;             // 1 = Pazartesi
const gun = d => `${+d.slice(8, 10)} ${AY[+d.slice(5, 7) - 1]} ${GUN[dow(d) - 1]}`;
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const hhmm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const tl = n => Number(n).toLocaleString('tr-TR') + ' TL';
const tel = p => p.replace(/^(\d{4})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4');
const wa = (p, msg) => 'https://wa.me/9' + p + '?text=' + encodeURIComponent(msg);
// Türkiye saati (UTC+3, yaz saati yok) -> takvim biçimi
const calUtc = (s, add = 0) => new Date(Date.parse(s + ':00+03:00') + add * 60000).toISOString().replace(/[-:]|\.\d+/g, '');
// Apple cihazlar .ics dosyasını doğrudan takvime ekler; diğerlerinde Google Takvim açılır. Müşteri adı ve telefonu yazılmaz.
function addCal(x) {
  const from = calUtc(x.start), to = calUtc(x.start, x.duration || 30), title = `${x.shop} randevusu`, where = [x.shop, x.address].filter(Boolean).join(', ');
  const info = [[x.barber, x.service].filter(Boolean).join(', '), x.phone && 'Telefon: ' + tel(x.phone), 'Randevunuzun güncel durumu: ' + location.origin + location.pathname].filter(Boolean).join('\n');
  if (!/iPhone|iPad|Macintosh/.test(navigator.userAgent)) return void window.open('https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: from + '/' + to, details: info, location: where, ctz: 'Europe/Istanbul' }), '_blank', 'noopener');
  const e = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  // Satırlar en çok 75 bayt olabilir; Türkçe harfler 2 bayttır
  const fold = l => { const out = []; let cur = '', n = 0; for (const c of l) { const k = new TextEncoder().encode(c).length; if (n + k > 73) { out.push(cur); cur = ' '; n = 1 } cur += c; n += k } return [...out, cur].join('\r\n') };
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kuaforum Ali//Randevu//TR', 'METHOD:PUBLISH', 'BEGIN:VEVENT', 'UID:' + from + '-' + (x.duration || 30) + '@kuaforum-ali', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART:' + from, 'DTEND:' + to, 'SUMMARY:' + e(title), 'LOCATION:' + e(where), 'DESCRIPTION:' + e(info),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' })); a.download = 'randevu.ics'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const DURUM = { pending: 'Onay bekliyor', confirmed: 'Onaylandı', done: 'Tamamlandı', noshow: 'Gelmedi', cancelled: 'İptal edildi' };

let toastT;
function toast(m, bad) {
  const t = $('toast'); t.textContent = m; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 4500);
}
// Düğmeyi işlem bitene kadar kilitler: çift dokunuş çift kayıt açmaz
async function busy(btn, fn) {
  if (btn.disabled) return; btn.disabled = true;
  try { return await fn() } catch (e) { toast(e.message, true) } finally { btn.disabled = false }
}
function ask(text, yes) {
  return new Promise(ok => {
    const d = $('ask'); $('askText').textContent = text; $('askYes').textContent = yes;
    d.onclose = () => ok(d.returnValue === 'yes'); d.returnValue = ''; d.showModal();
  });
}

// İnce çizgili minimal SVG ikon seti (currentColor, 24x24)
const _svg = (d, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  scissors: _svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>'),
  razor: _svg('<path d="M4 20 15 9"/><path d="m12 6 6 6 2-2a2.8 2.8 0 0 0-4-4l-2 2Z"/><path d="m14 4 6 6"/><path d="M5 13 3 15l6 6 2-2"/>'),
  combo: _svg('<circle cx="5.5" cy="7.5" r="2.5"/><path d="m19 4-11 8"/><circle cx="5.5" cy="16.5" r="2.5"/><path d="M8 15l4-2.5"/><path d="m15 14 5 5M14 20l6-6"/>'),
  sparkle: _svg('<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>'),
  clock: _svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  calendar: _svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  map: _svg('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
  phone: _svg('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.8 12.8 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.8 12.8 0 0 0 2.81.7A2 2 0 0 1 22 16.92Z"/>'),
  wa: _svg('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/>'),
  check: _svg('<path d="M20 6 9 17l-5-5"/>'),
  lock: _svg('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  share: _svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/>'),
  sun: _svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-17.07 7.07 1.41-1.41M17.66 6.34l1.41-1.41"/>'),
  sunset: _svg('<path d="M12 10V2m-7.07 7.07 1.41 1.41m11.32 0 1.41-1.41M2 18h2m16 0h2M6 18a6 6 0 0 1 12 0M2 22h20"/>'),
  moon: _svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'),
  user: _svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  panel: _svg('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>'),
  x: _svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  bell: _svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
  copy: _svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  block: _svg('<circle cx="12" cy="12" r="9"/><path d="m5.64 5.64 12.72 12.72"/>'),
  plus: _svg('<path d="M12 5v14M5 12h14"/>'),
  settings: _svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>'),
  route: _svg('<path d="M3 11l19-9-9 19-2-8-8-2Z"/>'),
  shield: _svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>'),
};
function svcIcon(name) {
  const n = String(name || '').toLocaleLowerCase('tr-TR');
  const hasSac = /sa[çc]|kesim|tra[şs]|f[öo]n/.test(n), hasSakal = /sakal|b[ıi]y[ıi]k/.test(n);
  if (hasSac && hasSakal) return ICO.combo;
  if (hasSakal) return ICO.razor;
  if (/bak[ıi]m|maske|a[ğg]da|y[ıi]kama|boya|keratin|cilt|buhar|masaj|ka[şs]|kil/.test(n)) return ICO.sparkle;
  return ICO.scissors;
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ---- Web Push yardımcıları ----
const isIosNonPwa = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  !(window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone);

const pushSupported = () =>
  !!(cfg.vapidPublic && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);

const b64ToU8 = b64 => {
  const pad = '='.repeat((4 - b64.length % 4) % 4);
  const bin = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};

const subToJson = sub => {
  const j = sub.toJSON();
  return { endpoint: j.endpoint, p256dh: j.keys?.p256dh || '', auth: j.keys?.auth || '' };
};

async function getPushSub() {
  if (!pushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch { return null; }
}

async function subscribePush() {
  if (isIosNonPwa()) throw new Error('iPhone\'da bildirim almak için önce Safari menüsünden "Ana ekrana ekle" yapıp uygulamayı oradan açın.');
  if (!pushSupported()) throw new Error('Bu tarayıcı bildirimleri desteklemiyor.');
  if (Notification.permission === 'denied') throw new Error('Bildirim izni engellenmiş. Tarayıcı site ayarlarından izin verin.');
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Bildirim izni verilmedi.');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ToU8(cfg.vapidPublic),
    });
  }
  return subToJson(sub);
}
