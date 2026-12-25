// Peta SPBU di sekitar pengguna. Data dan gambar peta dari OpenStreetMap; Leaflet dimuat hanya saat peta dibuka.
const KEY = 'servisku.spbu', WEEK = 7 * 864e5, NEAR = 5;
const SERVERS = ['https://overpass-api.de', 'https://overpass.private.coffee', 'https://overpass.kumi.systems'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Jarak lurus dalam meter. */
export function metres(a, b) {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(x)));
}
export const far = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`);

/** Jawaban Overpass menjadi daftar ringkas. SPBU yang digambar dua kali (titik dan bangunan) dihitung satu. */
export function parseStations(json) {
  if (!Array.isArray(json?.elements) || (json.remark && !json.elements.length)) throw new Error('Jawaban server tidak lengkap');
  const out = [];
  for (const e of json.elements) {
    const t = e.tags || {}, lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const base = t.name || t.brand || t.operator || 'SPBU', code = /\d{2}\.\d[\d.]{3,7}\d/.exec(t.ref || '')?.[0];
    const s = { lat, lon, name: code && !base.includes(code) ? `${base} ${code}` : base, brand: t.brand || t.name || '', addr: t['addr:full'] || [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), h24: t.opening_hours === '24/7' };
    const twin = out.findIndex((o) => metres(o, s) < 70 && (!o.brand || !s.brand || o.brand === s.brand));
    if (twin < 0) out.push(s); else if (s.name.length + s.addr.length > out[twin].name.length + out[twin].addr.length) out[twin] = s;
  }
  return out;
}
export const nearest = (list, pos) => list.map((s) => ({ ...s, m: metres(pos, s) })).sort((a, b) => a.m - b.m);

/** Server Overpass umum sering penuh, jadi dicoba bergantian empat putaran dengan jeda yang makin panjang; server berikutnya ikut dicoba bila yang pertama lambat. */
export async function fetchStations(pos, radius, { get = fetch, pause = 2000, slow = 6000, busy = () => {} } = {}) {
  // Lokasi dibulatkan sekitar 100 meter sebelum dikirim. Jarak dihitung di perangkat dari lokasi yang sebenarnya.
  const q = `[out:json][timeout:20];nwr(around:${radius},${pos.lat.toFixed(3)},${pos.lon.toFixed(3)})[amenity=fuel];out center tags;`;
  const stop = new AbortController(), ask = async (s) => {
    const r = await get(`${s}/api/interpreter?data=${encodeURIComponent(q)}`, { signal: stop.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return parseStations(await r.json());
  };
  const limit = setTimeout(() => stop.abort(), 45000), running = [];
  try {
    for (let i = 0; i < SERVERS.length * 4; i++) {
      if (i && i % SERVERS.length === 0) { busy(); await wait((pause * i) / SERVERS.length); }
      const job = ask(SERVERS[i % SERVERS.length]).then((v) => ({ v }), () => ({ bad: true }));
      running.push(job);
      const hit = await Promise.race([Promise.any(running.map((j) => j.then((x) => (x.bad ? Promise.reject() : x)))).catch(() => null), wait(slow).then(() => null)]);
      if (hit) return hit.v;
    }
    const rest = (await Promise.all(running)).find((x) => x.v);
    if (rest) return rest.v;
    throw new Error('Semua server sibuk');
  } finally { clearTimeout(limit); stop.abort(); }
}

/* ---------- tampilan ---------- */
const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.5c-4.5-4.7-7-8-7-11.5a7 7 0 0 1 14 0c0 3.5-2.5 6.8-7 11.5z"/><circle cx="12" cy="10" r="2.5"/></svg>';
const MAPS = 'https://www.google.com/maps/search/?api=1&query=SPBU+terdekat';
const route = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = () => { try { const c = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(c?.list) ? c : null; } catch { return null; } };
let root, map, me, pins = [], libs, busy = false, all = false, list = [];
const $ = (s) => root.querySelector(s);

function library() {
  return (libs ||= Promise.all([
    new Promise((ok, no) => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vendor/leaflet/leaflet.css', onload: ok, onerror: no }); document.head.prepend(l); }),
    new Promise((ok, no) => { const s = Object.assign(document.createElement('script'), { src: 'vendor/leaflet/leaflet.js', onload: ok, onerror: no }); document.head.append(s); }),
  ]).catch((e) => { libs = null; throw e; }));
}
const locate = () => new Promise((ok, no) => {
  if (!navigator.geolocation) return no({ code: 2 });
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }), no, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
});
const say = (t) => { $('.sp-say').innerHTML = t; };

function build() {
  root = document.createElement('section'); root.className = 'spbu'; root.setAttribute('aria-labelledby', 'sp-h');
  root.innerHTML = `<div class="head"><h2 id="sp-h">SPBU di sekitar Anda</h2><button class="link" data-act="spbu" hidden>Perbarui lokasi</button></div>
    <div class="empty sp-ask"><p>Lihat sebaran SPBU di peta, lengkap dengan jarak dan rutenya. Lokasi Anda dibulatkan sekitar 100 meter lalu dikirim ke OpenStreetMap untuk mencari SPBU, dan tidak masuk ke Google Sheet.</p><button class="btn pri" data-act="spbu">${PIN}Tampilkan SPBU terdekat</button></div>
    <p class="sp-say" role="status"></p><div class="sp-map" hidden role="region" aria-label="Peta SPBU"></div><ol class="sp-list"></ol><p class="sp-note mute small" hidden></p>`;
}

/** Bagian peta disimpan utuh dan dipasang kembali setiap halaman BBM digambar ulang. */
export function mountSpbu(slot) {
  if (!slot) return;
  const first = !root; if (first) build();
  slot.replaceWith(root); map?.invalidateSize();
  // Pernah dipakai dan izin lokasi sudah diberikan: langsung perbarui tanpa menunggu ketukan.
  if (first && load()) navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') openSpbu(); }).catch(() => {});
}

export async function openSpbu() {
  if (busy) return; busy = true;
  const btns = root.querySelectorAll('[data-act=spbu]'), lock = (v) => { root.classList.toggle('sp-busy', v); btns.forEach((b) => { b.disabled = v; }); };
  lock(true); say('Mencari lokasi Anda');
  try {
    let pos;
    try { pos = await locate(); } catch (e) {
      return say(e.code === 1 ? `Izin lokasi ditolak. Izinkan lokasi untuk situs ini di pengaturan browser, lalu coba lagi. Atau <a href="${MAPS}" target="_blank" rel="noopener">cari di Google Maps</a>.`
        : `Lokasi belum ditemukan. Pastikan GPS menyala, lalu coba lagi. Atau <a href="${MAPS}" target="_blank" rel="noopener">cari di Google Maps</a>.`);
    }
    try { await library(); } catch { return say('Peta gagal dimuat. Periksa internet Anda, lalu coba lagi.'); }
    $('.sp-ask').hidden = true; $('.head .link').hidden = false;
    drawMap(pos);
    let c = load(), old = '';
    if (!c || metres(c, pos) > 1000 || Date.now() - c.at > WEEK) {
      say('Mencari SPBU');
      try {
        const o = { busy: () => say('Server SPBU sedang sibuk, mencoba lagi') };
        let r = 5000, found = await fetchStations(pos, r, o);
        if (found.length < 3) { r = 25000; found = await fetchStations(pos, r, o); }
        c = { lat: pos.lat, lon: pos.lon, r, at: Date.now(), list: found };
        try { localStorage.setItem(KEY, JSON.stringify({ ...c, lat: +pos.lat.toFixed(3), lon: +pos.lon.toFixed(3) })); } catch { /* penyimpanan penuh */ }
      } catch {
        if (!c || metres(c, pos) > c.r) { list = []; drawStations(); return say(`Data SPBU belum bisa diambil karena servernya sibuk atau internet terputus. Coba lagi sebentar lagi, atau <a href="${MAPS}" target="_blank" rel="noopener">cari di Google Maps</a>.`); }
        old = ` Memakai data ${new Date(c.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} karena server sedang sibuk.`;
      }
    }
    list = nearest(c.list, pos); all = false; drawStations(pos);
    say((list.length ? `<b>${list.length} SPBU</b> dalam sekitar ${c.r / 1000} km. Terdekat ${far(list[0].m)}.` : `Belum ada SPBU yang tercatat dalam ${c.r / 1000} km. <a href="${MAPS}" target="_blank" rel="noopener">Cari di Google Maps</a>.`)
      + (pos.acc > 500 ? ` Lokasi Anda masih perkiraan, bisa meleset ${far(pos.acc)}.` : '') + old);
  } finally { lock(false); busy = false; }
}

function drawMap(pos) {
  const L = window.L, el = $('.sp-map'), at = [pos.lat, pos.lon]; el.hidden = false;
  if (!map) {
    // Di layar sentuh satu jari tetap menggulir halaman; peta digeser dengan dua jari.
    const touch = matchMedia('(pointer: coarse)').matches;
    map = L.map(el, { dragging: !touch, scrollWheelZoom: false, zoomControl: false, zoomAnimation: !calm(), fadeAnimation: !calm(), markerZoomAnimation: !calm() });
    // Tanpa ini browser mengambil gerakan dua jari untuk menggulir halaman.
    for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.control.zoom({ position: 'topright', zoomInTitle: 'Perbesar', zoomOutTitle: 'Perkecil' }).addTo(map);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© kontributor <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
    me = L.marker(at, { icon: L.divIcon({ className: 'sp-me', iconSize: [22, 22] }), keyboard: false, zIndexOffset: 2000, title: 'Lokasi Anda' }).addTo(map);
    $('.sp-note').textContent = `${touch ? 'Geser peta dengan dua jari. ' : ''}Jarak dihitung garis lurus, jadi jarak lewat jalan bisa lebih jauh. Data SPBU diisi relawan OpenStreetMap dan mungkin belum lengkap.`;
    $('.sp-note').hidden = false;
  }
  map.invalidateSize(); map.closePopup(); me.setLatLng(at); map.setView(at, 14, { animate: false });
}

const popup = (s) => `<b>${esc(s.name)}</b><span>${far(s.m)}${s.h24 ? ', buka 24 jam' : ''}</span>${s.addr ? `<span>${esc(s.addr)}</span>` : ''}<a href="${route(s)}" target="_blank" rel="noopener">Buka rute</a>`;
function drawStations(pos) {
  const L = window.L; pins.forEach((p) => p.remove());
  pins = list.map((s, i) => L.marker([s.lat, s.lon], { icon: L.divIcon({ className: `sp-pin${i ? '' : ' sp-top'}`, html: `<b>${i + 1}</b>`, iconSize: [32, 38], iconAnchor: [16, 38], popupAnchor: [0, -36] }), keyboard: false, title: s.name, zIndexOffset: 1000 - i * 10 })
    .bindPopup(popup(s), { closeButton: false, minWidth: 150, maxWidth: 230 }).addTo(map));
  if (list.length) map.fitBounds(L.latLngBounds([[pos.lat, pos.lon], ...list.slice(0, NEAR).map((s) => [s.lat, s.lon])]), { paddingTopLeft: [28, 48], paddingBottomRight: [28, 28], maxZoom: 16, animate: false });
  drawList();
}
function drawList() {
  $('.sp-list').innerHTML = (all ? list : list.slice(0, NEAR)).map((s, i) => `<li><button data-act="spbu-pin" data-i="${i}"><i class="num${i ? '' : ' sp-top'}">${i + 1}</i><span><b>${esc(s.name)}</b><span class="mute small num">${[far(s.m), s.addr && esc(s.addr), s.h24 && 'buka 24 jam'].filter(Boolean).join(', ')}</span></span></button><a class="btn" href="${route(s)}" target="_blank" rel="noopener" aria-label="Rute ke ${esc(s.name)}, ${far(s.m)}">Rute</a></li>`).join('')
    + (!all && list.length > NEAR ? `<li class="sp-more"><button class="link" data-act="spbu-all">Tampilkan semua ${list.length} SPBU</button></li>` : '');
}
export function allSpbu() { all = true; drawList(); $(`.sp-list [data-i="${NEAR}"]`)?.focus({ preventScroll: true }); }
export function pickSpbu(i) {
  const s = list[i]; if (!s) return;
  $('.sp-map').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  map.setView([s.lat, s.lon], Math.max(map.getZoom(), 15), { animate: !calm() }); pins[i].openPopup();
}
