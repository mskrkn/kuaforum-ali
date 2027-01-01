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
