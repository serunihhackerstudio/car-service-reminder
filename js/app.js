import { ITEMS, TIRE, FLUIDS, TIPS, TIPS_SOURCE } from './data.js';
import { evaluate, evaluateAll, normalize, buildICS, todayISO, diffDays, isDate, lastService } from './logic.js';

const KEY = 'servisku.v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nf = new Intl.NumberFormat('id-ID');
const df = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const num = (n) => nf.format(n);
const date = (iso) => df.format(new Date(`${iso}T00:00:00Z`));
const uid = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const fresh = () => normalize({ items: structuredClone(ITEMS), history: [] });

/* ---------- penyimpanan ---------- */
let state = load();
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch {
    // Data rusak: simpan salinannya supaya tidak hilang tertimpa.
    try { if (raw) localStorage.setItem(`${KEY}.rusak`, raw); } catch { /* penyimpanan tidak tersedia */ }
  }
  return fresh();
}
function save(msg) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); if (msg) toast(msg); }
  catch { toast('Gagal menyimpan: penyimpanan browser penuh atau diblokir.'); }
  render();
}
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; clearTimeout(toastT); toastT = setTimeout(() => { t.textContent = ''; }, 3500); }

/* ---------- teks ---------- */
const LABEL = { over: 'Terlambat', soon: 'Segera', ok: 'Aman', unset: 'Belum dicatat' };
function span(d) {
  if (d < 60) return `${d} hari`;
  if (d < 720) return `${Math.round(d / 30)} bulan`;
  return `${nf.format(Math.round(d / 36.5) / 10)} tahun`;
}
function leftText(r) {
  const p = [];
  if (r.daysLeft != null) p.push(r.daysLeft < 0 ? `lewat ${num(-r.daysLeft)} hari` : r.daysLeft === 0 ? 'hari ini' : `${num(r.daysLeft)} hari lagi`);
  if (r.kmLeft != null) p.push(r.kmLeft < 0 ? `lewat ${num(-r.kmLeft)} km` : `${num(r.kmLeft)} km lagi`);
  const s = p.join(' / ');
  return s ? s[0].toUpperCase() + s.slice(1) : LABEL.unset;
}
function dueText(r) {
  return [r.dueDate && date(r.dueDate), r.dueKm != null && `${num(r.dueKm)} km`].filter(Boolean).join(' atau ');
}
function every(i) {
  const km = i.kmLabel && !/^[\d.]+ ?km$/i.test(i.kmLabel) ? i.kmLabel.replace(/KM/g, 'km') : i.km ? `${num(i.km)} km` : '';
  if (!i.km && i.days) return /oli/i.test(km) ? `${km}, atau ${span(i.days)}` : `Tiap ${span(i.days)}`;
  if (/tahun|bulan/i.test(km)) return `Tiap ${km}`;
  return km ? `Tiap ${km}${i.days ? ` atau ${span(i.days)}` : ''}` : 'Interval belum diatur';
}

/* ---------- komponen ---------- */
const row = (r) => `<li class="item">
  <button class="open" data-act="item" data-id="${r.item.id}">${esc(r.item.name)}</button>
  <button class="btn done" data-act="log" data-id="${r.item.id}" aria-label="Catat servis ${esc(r.item.name)}">Catat</button>
  <div><span class="pill ${r.status} num">${leftText(r)}</span>${r.status === 'unset' ? '' : `<div class="bar" aria-hidden="true"><i class="${r.status}" style="width:${Math.max(3, r.used * 100)}%"></i></div>`}</div>
  <div class="meta num">${esc(every(r.item))}${dueText(r) ? `. Jatuh tempo ${dueText(r)}` : ''}</div></li>`;
const list = (rs) => `<ul class="list">${rs.map(row).join('')}</ul>`;

const today = () => todayISO();
const results = () => evaluateAll({ ...state, items: state.items.filter((i) => i.active) }, today());
const count = (rs) => rs.reduce((a, r) => (a[r.status]++, a), { over: 0, soon: 0, ok: 0, unset: 0 });

/* ---------- halaman ---------- */
function home() {
  const rs = results(), c = count(rs), due = rs.filter((r) => r.status === 'over' || r.status === 'soon');
  const next = rs.filter((r) => r.status === 'ok').slice(0, 5), first = rs[0], { car } = state;
  const has = first && first.status !== 'unset';
  const title = c.over ? `${c.over} perawatan sudah lewat jadwal` : has ? first.item.name : 'Belum ada servis tercatat';
  const when = c.over ? `Paling lama: ${esc(first.item.name)}, ${leftText(first).toLowerCase()}` : has ? `${leftText(first)}, ${dueText(first)}` : 'Catat servis pertama untuk mulai menghitung.';
  const digits = car.odo == null ? '<b>–</b><b>–</b><b>–</b><b>–</b><b>–</b><b>–</b>' : [...String(car.odo).padStart(6, '0')].map((d) => `<b>${d}</b>`).join('');
  return `<div class="sticker"><div>
    <div class="st-main"><p class="lab">${esc(car.name)}${car.plate ? `, ${esc(car.plate)}` : ''}</p><h1>${esc(title)}</h1><p class="st-when num">${when}</p>
      <div class="st-act"><button class="btn" data-act="log">Catat servis</button><button class="btn alt" data-act="ics">Pasang ke kalender</button></div></div>
    <div class="st-odo"><div><p class="lab">Odometer</p><div class="digits" role="img" aria-label="${car.odo == null ? 'Belum diisi' : `${num(car.odo)} kilometer`}">${digits}<span>km</span></div></div>
      <button class="btn alt" data-act="odo">${car.odo == null ? 'Isi odometer' : 'Perbarui'}</button></div>
  </div></div>
  <div class="tally num">${Object.keys(c).map((k) => `<a class="${k}" href="#jadwal/${k}"><b>${c[k]}</b>${LABEL[k]}</a>`).join('')}</div>
  <section><div class="head"><h2>Perlu dikerjakan</h2></div>${due.length ? list(due) : '<p class="empty">Tidak ada yang mendesak. Semua perawatan yang tercatat masih dalam jadwal.</p>'}</section>
  ${next.length ? `<section><div class="head"><h2>Berikutnya</h2><a href="#jadwal">Lihat semua jadwal</a></div>${list(next)}</section>` : ''}`;
}

let query = '';
const FILTERS = { semua: 'Semua', ...LABEL, nonaktif: 'Nonaktif' };
function scheduleRows(f) {
  const q = query.trim().toLowerCase();
  const rs = (f === 'nonaktif' ? state.items.filter((i) => !i.active).map((i) => evaluate(i, state, today())) : results().filter((r) => f === 'semua' || r.status === f))
    .filter((r) => r.item.name.toLowerCase().includes(q));
  if (rs.length) return list(rs);
  return `<p class="empty">${q ? `Tidak ada perawatan yang cocok dengan “${esc(query)}”.` : f === 'nonaktif' ? 'Tidak ada perawatan nonaktif. Nonaktifkan perawatan yang tidak berlaku untuk mobil Anda, misalnya transmisi matic pada mobil manual.' : 'Tidak ada perawatan di kelompok ini.'}</p>`;
}
function schedule(f) {
  return `<div class="head"><h1>Jadwal perawatan</h1><button class="btn" data-act="add">Tambah perawatan</button></div>
  <div class="tools"><input type="search" id="q" placeholder="Cari, misalnya oli atau rem" aria-label="Cari perawatan" value="${esc(query)}">
  <div class="chips">${Object.entries(FILTERS).map(([k, v]) => `<a href="#jadwal/${k}" ${k === f ? 'aria-current="true"' : ''}>${v}</a>`).join('')}</div></div>
  <div id="rows">${scheduleRows(f)}</div>`;
}

function historyPage() {
  const hs = [...state.history].sort((a, b) => b.date.localeCompare(a.date));
  const year = today().slice(0, 4), cost = hs.filter((h) => h.date.startsWith(year)).reduce((s, h) => s + (h.cost || 0), 0);
  const name = (h, id) => state.items.find((i) => i.id === id)?.name || h.names[id] || 'Perawatan terhapus';
  return `<div class="head"><h1>Riwayat servis</h1><button class="btn pri" data-act="log">Catat servis</button></div>
  ${hs.length ? `<p class="mute num" style="margin-bottom:12px">Biaya tahun ${year}: Rp${num(cost)}</p><ul class="list">${hs.map((h) => `<li class="hist">
    <div class="hd"><h3 class="num">${date(h.date)}</h3><span class="num">${h.cost != null ? `Rp${num(h.cost)}` : ''}</span></div>
    <p class="mute small num">${[h.km != null && `${num(h.km)} km`, esc(h.place)].filter(Boolean).join(', ')}</p>
    <ul>${h.items.map((id) => `<li>${esc(name(h, id))}</li>`).join('')}</ul>${h.note ? `<p class="mute">${esc(h.note)}</p>` : ''}
    <button class="link" data-act="edit-log" data-id="${h.id}">Ubah catatan</button></li>`).join('')}</ul>`
    : '<div class="empty">Belum ada catatan. Setiap servis yang Anda catat akan muncul di sini, dan jadwal berikutnya dihitung ulang otomatis.<br><button class="btn" data-act="log">Catat servis pertama</button></div>'}`;
}

let tire = 0;
function tireSVG() {
  const hl = (i) => `fill="${i === tire ? '#ffc93d' : '#fff'}"`;
  return `<svg viewBox="0 0 300 190" aria-hidden="true"><defs><path id="arc" d="M32 168A118 118 0 0 1 268 168"/><clipPath id="c"><rect width="300" height="176"/></clipPath></defs>
  <g clip-path="url(#c)"><circle cx="150" cy="168" r="146" fill="#20262d"/><circle cx="150" cy="168" r="142" fill="none" stroke="#4b5661" stroke-width="8" stroke-dasharray="9 5"/>
  <circle cx="150" cy="168" r="96" fill="#aeb8c2"/><circle cx="150" cy="168" r="86" fill="#7b8793"/>
  ${[-72, -36, 0, 36, 72].map((a) => `<path d="M140 168L144 84H156L160 168Z" fill="#dfe5ea" transform="rotate(${a} 150 168)"/>`).join('')}<circle cx="150" cy="168" r="22" fill="#eef2f5"/></g>
  <text font-family="Barlow Condensed" font-weight="700" font-size="31" text-anchor="middle" letter-spacing="1"><textPath href="#arc" startOffset="50%"><tspan ${hl(0)}>175</tspan><tspan fill="#fff">/</tspan><tspan ${hl(1)}>65</tspan> <tspan ${hl(2)}>R</tspan><tspan ${hl(3)}>14</tspan> <tspan ${hl(4)}>82</tspan><tspan ${hl(5)}>T</tspan></textPath></text></svg>`;
}
const tireBox = () => `${tireSVG()}<div><div class="codes">${TIRE.map((t, i) => `<button data-act="tire" data-i="${i}" aria-pressed="${i === tire}" aria-label="${t.code}, ${t.title}">${t.code}</button>`).join('')}</div>
  <div class="exp" aria-live="polite"><h3>${TIRE[tire].title}</h3><p>${TIRE[tire].text}</p></div></div>`;
function guide() {
  return `<h1>Panduan</h1>
  <section><div class="head"><h2>Membaca kode ban 175/65 R14 82T</h2></div><div class="tyre" id="tyre">${tireBox()}</div></section>
  <section><div class="head"><h2>Oli dan cairan</h2></div><div class="fluids">${FLUIDS.map((f) => `<div class="fluid"><h3>${f.name}</h3><p class="mute">${f.use}</p><div class="photos">${f.photos.map((p) => `<figure><button data-act="zoom" data-src="${p.src}" data-cap="${esc(p.cap)}" aria-label="Perbesar foto ${esc(p.cap)}"><img src="${p.src}" alt="" loading="lazy"></button><figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div></div>`).join('')}</div></section>
  <section><div class="head"><h2>Kapan cairan diganti</h2></div><p class="mute" style="margin-bottom:12px">Banyak mobil rusak bukan karena umur, tapi karena cairan jarang diganti. Cairan punya umur pakai, jadi jangan menunggu habis atau rusak.</p>
  <div class="box">${TIPS.map((t) => `<details><summary>${t.name}</summary><div class="in"><p>${t.use}</p><dl class="kv num">${t.rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="warn">${t.warn}</p></div></details>`).join('')}</div>
  <p class="small mute" style="margin-top:12px">Sumber: <a href="${TIPS_SOURCE}" target="_blank" rel="noopener">Komunitas Honda Brio Club Indonesia</a>. Selalu utamakan buku manual mobil Anda.</p></section>`;
}

/* ---------- navigasi ---------- */
const NAV = [['beranda', 'Beranda', '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'], ['jadwal', 'Jadwal', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'],
  ['riwayat', 'Riwayat', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'], ['panduan', 'Panduan', '<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>']];
const route = () => { const [p, f] = location.hash.slice(1).split('/'); return { p: NAV.some((n) => n[0] === p) ? p : 'beranda', f: Object.hasOwn(FILTERS, f ?? '') ? f : 'semua' }; };
function render() {
  const { p, f } = route();
  $('#nav').innerHTML = NAV.map(([k, l, i]) => `<a href="#${k}" ${k === p ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${l}</a>`).join('');
  $('#main').innerHTML = { beranda: home, jadwal: () => schedule(f), riwayat: historyPage, panduan: guide }[p]();
}
let page = route().p;
addEventListener('hashchange', () => { render(); if (route().p !== page) { page = route().p; query = ''; render(); scrollTo(0, 0); $('#main').focus({ preventScroll: true }); } });

/* ---------- dialog ---------- */
const dlg = $('#dlg');
let onSubmit = null;
function open(title, body, foot, submit, cls = '') {
  onSubmit = submit; dlg.className = cls;
  dlg.innerHTML = `<form novalidate><div class="dh"><h2 id="dlg-title">${esc(title)}</h2><button type="button" class="iconbtn" data-act="close" aria-label="Tutup"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="db">${body}<p class="err" role="alert"></p></div>${foot ? `<div class="df">${foot}</div>` : ''}</form>`;
  if (!dlg.open) dlg.showModal();
}
const fail = (m) => { const e = $('.err', dlg); e.textContent = m; e.scrollIntoView({ block: 'nearest' }); };
dlg.addEventListener('submit', (e) => { e.preventDefault(); onSubmit?.(new FormData(e.target)); });
dlg.addEventListener('pointerdown', (e) => { if (e.target === dlg && dlg.classList.contains('zoom')) dlg.close(); });
const field = (label, name, value = '', attr = '') => `<label class="f">${label}<input name="${name}" value="${esc(value)}" autocomplete="off" ${attr}></label>`;
const numField = (label, name, v) => field(label, name, v == null ? '' : num(v), 'inputmode="numeric" data-num');
const getNum = (fd, k) => { const d = String(fd.get(k) || '').replace(/\D/g, ''); return d ? Number(d) : null; };
const getStr = (fd, k) => String(fd.get(k) || '').trim();
const SAVE = '<button class="btn pri">Simpan</button>';

function logDialog(id, rec) {
  const chosen = new Set(rec ? rec.items : id ? [id] : []);
  const rs = [...results()].sort((a, b) => chosen.has(b.item.id) - chosen.has(a.item.id));
  const seen = new Set(rs.map((r) => r.item.id));
  const extra = (rec?.items || (id ? [id] : [])).filter((x) => !seen.has(x)).map((x) => ({ id: x, name: state.items.find((i) => i.id === x)?.name || rec?.names[x] || 'Perawatan terhapus' }));
  const opt = (i, tag = '') => `<li><label class="ck"><input type="checkbox" name="items" value="${i.id}" ${chosen.has(i.id) ? 'checked' : ''}><span>${esc(i.name)}${tag}</span></label></li>`;
  open(rec ? 'Ubah catatan servis' : 'Catat servis', `
    <div class="two">${field('Tanggal', 'date', rec?.date || today(), `type="date" max="${today()}"`)}${numField('Kilometer saat servis', 'km', rec ? rec.km : state.car.odo)}</div>
    <div><p style="font-weight:600;font-size:15px;margin-bottom:5px" id="pl">Perawatan yang dikerjakan</p><ul class="list pick" role="group" aria-labelledby="pl">${extra.map((i) => opt(i)).join('')}${rs.map((r) => opt(r.item, r.status === 'over' || r.status === 'soon' ? ` <span class="pill ${r.status}">${LABEL[r.status]}</span>` : '')).join('')}</ul></div>
    <div class="two">${numField('Biaya (Rp)', 'cost', rec?.cost)}${field('Bengkel', 'place', rec?.place, 'maxlength="120"')}</div>
    ${field('Catatan', 'note', rec?.note, 'maxlength="300"')}`,
  `${rec ? `<button type="button" class="btn bad" data-act="del-log" data-id="${rec.id}">Hapus</button>` : ''}${SAVE}`, (fd) => {
    const items = fd.getAll('items'), d = getStr(fd, 'date'), km = getNum(fd, 'km');
    if (!isDate(d)) return fail('Isi tanggal servis.');
    if (diffDays(d, today()) > 0) return fail('Tanggal servis tidak boleh di masa depan.');
    if (!items.length) return fail('Pilih minimal satu perawatan.');
    const names = Object.fromEntries(items.map((x) => [x, state.items.find((i) => i.id === x)?.name || rec?.names[x] || '']));
    const h = { id: rec?.id || uid(), date: d, km, cost: getNum(fd, 'cost'), place: getStr(fd, 'place'), note: getStr(fd, 'note'), items, names };
    state.history = [...state.history.filter((x) => x.id !== h.id), h];
    if (km != null && (state.car.odo == null || km > state.car.odo)) state.car.odo = km;
    dlg.close(); save('Servis tersimpan. Jadwal berikutnya sudah dihitung ulang.');
  });
}

function itemDialog(id) {
  const i = state.items.find((x) => x.id === id), last = i && lastService(i, state.history), r = i && evaluate(i, state, today());
  open(i ? i.name : 'Tambah perawatan', `
    ${i ? `<div><span class="pill ${r.status} num">${leftText(r)}</span><dl class="kv num"><dt>Interval</dt><dd>${esc(every(i))}</dd><dt>Servis terakhir</dt><dd>${last ? [last.date && date(last.date), last.km != null && `${num(last.km)} km`].filter(Boolean).join(', ') : 'Belum dicatat'}</dd>${dueText(r) ? `<dt>Jatuh tempo</dt><dd>${dueText(r)}</dd>` : ''}</dl>
      ${i.km && last && last.km == null ? '<p class="small mute">Batas kilometer belum dihitung karena kilometer servis terakhir belum dicatat.</p>' : ''}</div>` : ''}
    ${field('Nama perawatan', 'name', i?.name, 'maxlength="120"')}
    <div class="two">${numField('Interval jarak (km)', 'km', i?.km)}${numField('Interval waktu (hari)', 'days', i?.days)}</div>
    <div class="two">${field('Tanggal servis awal', 'baseDate', i?.baseDate, `type="date" max="${today()}"`)}${numField('Kilometer servis awal', 'baseKm', i?.baseKm)}</div>
    <p class="small mute">Servis awal dipakai sampai ada catatan yang lebih baru di Riwayat.</p>
    ${field('Keterangan', 'note', i?.note, 'maxlength="300"')}
    <label class="ck list"><input type="checkbox" name="active" ${!i || i.active ? 'checked' : ''}><span>Berlaku untuk mobil saya</span></label>`,
  `${i && !/^s\d+$/.test(i.id) ? `<button type="button" class="btn bad" data-act="del-item" data-id="${i.id}">Hapus</button>` : ''}${i ? `<button type="button" class="btn" data-act="log" data-id="${i.id}">Catat servis</button>` : ''}${SAVE}`, (fd) => {
    const name = getStr(fd, 'name'), km = getNum(fd, 'km') || null, days = getNum(fd, 'days') || null, bd = getStr(fd, 'baseDate');
    if (!name) return fail('Isi nama perawatan.');
    if (!km && !days) return fail('Isi interval jarak atau interval waktu.');
    if (days > 36500) return fail('Interval waktu terlalu besar.');
    if (bd && (!isDate(bd) || diffDays(bd, today()) > 0)) return fail('Tanggal servis awal tidak valid.');
    const same = i && i.km === km && i.days === days;
    const next = { id: i?.id || uid(), name, km, days, kmLabel: same ? i.kmLabel : '', note: getStr(fd, 'note'), baseDate: bd || null, baseKm: getNum(fd, 'baseKm'), active: fd.has('active') };
    if (i) Object.assign(i, next); else state.items.push(next);
    dlg.close(); save('Perawatan tersimpan.');
  });
}

function settingsDialog() {
  const { car, settings: s } = state;
  open('Pengaturan', `
    <div class="two">${field('Nama mobil', 'name', car.name, 'maxlength="60"')}${field('Nomor polisi', 'plate', car.plate, 'maxlength="15"')}</div>
    ${numField('Odometer sekarang (km)', 'odo', car.odo)}
    <div class="two">${numField('Ingatkan sebelum (hari)', 'warnDays', s.warnDays)}${numField('Ingatkan sebelum (km)', 'warnKm', s.warnKm)}</div>
    <div><h3>Data</h3><p class="mute small">Data tersimpan hanya di browser ini. Simpan cadangan agar aman, atau untuk pindah ke perangkat lain.</p>
    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:10px"><button type="button" class="btn" data-act="backup">Unduh cadangan</button><button type="button" class="btn" data-act="restore">Pulihkan cadangan</button><button type="button" class="btn bad" data-act="reset">Kembali ke data awal</button></div></div>`,
  SAVE, (fd) => {
    Object.assign(car, { name: getStr(fd, 'name') || 'Mobil Saya', plate: getStr(fd, 'plate').toUpperCase(), odo: getNum(fd, 'odo') });
    Object.assign(s, { warnDays: getNum(fd, 'warnDays') ?? 30, warnKm: getNum(fd, 'warnKm') ?? 1000 });
    dlg.close(); save('Pengaturan tersimpan.');
  });
}

function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function restore() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json';
  i.onchange = async () => {
    try {
      const next = normalize(JSON.parse(await i.files[0].text()));
      if (!confirm(`Ganti semua data sekarang dengan cadangan ini (${next.items.length} perawatan, ${next.history.length} catatan servis)?`)) return;
      state = next; dlg.close(); save('Cadangan dipulihkan.');
    } catch { fail('File ini bukan cadangan Servisku yang valid.'); }
  };
  i.click();
}

const ACT = {
  close: () => dlg.close(),
  log: (d) => logDialog(d.id),
  'edit-log': (d) => logDialog(null, state.history.find((h) => h.id === d.id)),
  'del-log': (d) => { if (confirm('Hapus catatan servis ini? Jadwal akan dihitung ulang.')) { state.history = state.history.filter((h) => h.id !== d.id); dlg.close(); save('Catatan dihapus.'); } },
  item: (d) => itemDialog(d.id), add: () => itemDialog(),
  'del-item': (d) => { if (confirm('Hapus perawatan ini dari jadwal?')) { state.items = state.items.filter((i) => i.id !== d.id); dlg.close(); save('Perawatan dihapus.'); } },
  settings: settingsDialog,
  odo: () => open('Perbarui odometer', numField('Angka odometer sekarang (km)', 'odo', state.car.odo), SAVE, (fd) => {
    const v = getNum(fd, 'odo'); if (v == null) return fail('Isi angka odometer.');
    state.car.odo = v; dlg.close(); save('Odometer diperbarui.');
  }),
  ics: () => {
    const rs = results().filter((r) => r.dueDate);
    if (!rs.length) return toast('Belum ada jadwal bertanggal. Catat servis dulu.');
    open('Pasang ke kalender', `<p>Unduh file kalender berisi ${rs.length} perawatan, lalu buka di Google Calendar, Kalender iPhone, atau Outlook. Kalender akan mengingatkan 7 hari sebelumnya dan pada hari jatuh tempo.</p>
      <p class="mute">Perawatan yang sudah lewat dijadwalkan untuk besok. Batas kilometer tidak ikut karena tidak punya tanggal. Setelah mencatat servis baru, hapus acara lama lalu unduh ulang.</p>`,
    '<button class="btn pri">Unduh file kalender</button>', () => {
      const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
      download('jadwal-servis.ics', buildICS(rs, today(), stamp, state.car.name), 'text/calendar'); dlg.close(); toast('File kalender diunduh.');
    });
  },
  backup: () => { download(`servisku-${today()}.json`, JSON.stringify(state, null, 1), 'application/json'); toast('Cadangan diunduh.'); },
  restore,
  reset: () => { if (confirm('Hapus semua perubahan dan riwayat, lalu kembali ke data awal dari spreadsheet?')) { state = fresh(); dlg.close(); save('Data awal dipulihkan.'); } },
  tire: (d) => { tire = Number(d.i); $('#tyre').innerHTML = tireBox(); $(`[data-act=tire][data-i="${tire}"]`).focus(); },
  zoom: (d) => open(d.cap, `<img src="${d.src}" alt="${esc(d.cap)}">`, '', null, 'zoom'),
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act]?.(b.dataset); });
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { query = e.target.value; $('#rows').innerHTML = scheduleRows(route().f); }
  if ('num' in e.target.dataset) { const d = e.target.value.replace(/\D/g, '').slice(0, 10); e.target.value = d ? num(Number(d)) : ''; }
});
// Tab lain mengubah data, atau aplikasi dibuka lagi di hari berikutnya.
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== shown) { shown = today(); render(); } });

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
