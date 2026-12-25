import { ITEMS, TIRE, FLUIDS, TIPS, TIPS_SOURCE, MORNING, MORNING_SRC } from './data.js?v=19';
import { evaluate, evaluateAll, normalize, buildICS, todayISO, diffDays, addDays, isDate, lastService, fuelLog, checkStats, stamp, canonical, sheetViews } from './logic.js?v=19';
import { syncOnce, validUrl, validCode, makeLink, readLink } from './sync.js?v=19';
import { mountSpbu, openSpbu, pickSpbu, allSpbu } from './spbu.js?v=19';

const KEY = 'servisku.v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const nf = new Intl.NumberFormat('id-ID');
const df = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const short = (v) => (v >= 1e6 ? `${nf1.format(v / 1e6)} jt` : `${Math.round(v / 1000)} rb`);
const num = (n) => nf.format(n);
const date = (iso) => df.format(new Date(`${iso}T00:00:00Z`));
const uid = () => `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const fresh = () => normalize({ items: structuredClone(ITEMS), history: [] });

/* ---------- penyimpanan ---------- */
let state = load();
let saved = structuredClone(state); // keadaan terakhir yang tersimpan, untuk mengetahui apa yang berubah
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw), n = normalize(d);
      if (d.v === 2) return n;
      // Format lama belum punya waktu ubah. Tandai sekali saja lalu simpan. Bila sudah tersambung, isinya pernah
      // terkirim, jadi beri waktu paling tua supaya tidak menimpa perubahan dari perangkat lain.
      const up = stamp(fresh(), n, localStorage.getItem('servisku.sync') ? 1 : Date.now());
      try { localStorage.setItem(KEY, JSON.stringify(up)); } catch { /* penyimpanan penuh */ }
      return up;
    }
  } catch {
    // Data rusak: simpan salinannya supaya tidak hilang tertimpa.
    try { if (raw) localStorage.setItem(`${KEY}.rusak`, raw); } catch { /* penyimpanan tidak tersedia */ }
  }
  return fresh();
}
function write() {
  saved = structuredClone(state);
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { toast('Gagal menyimpan: penyimpanan browser penuh atau diblokir.'); return false; }
}
function save(msg) {
  state = stamp(saved, state, Date.now()); sync.wait = true;
  if (write() && msg) toast(msg);
  // Di halaman jadwal, tunggu dialog tertutup lalu biarkan kartu meluncur ke kelompok barunya.
  if (page === 'jadwal' && document.startViewTransition && !calm()) setTimeout(() => { if (page === 'jadwal' && !dlg.open) { document.documentElement.dataset.go = 'saring'; transit(() => render(), true); } else render(); }, 520);
  else render();
  syncSoon();
}
let toastT;
function toast(m) {
  const t = $('#toast'); clearTimeout(toastT);
  $('span', t).textContent = m;
  // Popover: selalu tampil di atas dialog yang sedang terbuka.
  try { t.hidePopover(); t.showPopover(); } catch { /* browser lama */ }
  t.classList.add('show');
  toastT = setTimeout(() => { t.classList.remove('show'); try { t.hidePopover(); } catch { /* browser lama */ } }, 3500);
}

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
const ICONS = [
  [/oli|coolant|minyak|cairan/i, '<path d="M12 3.5c3 3.7 5.5 6.5 5.5 10a5.5 5.5 0 0 1-11 0c0-3.5 2.5-6.3 5.5-10z"/>'],
  [/ban\b|spooring|balancing|angin|velg/i, '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5"/>'],
  [/rem\b/i, '<circle cx="12" cy="12" r="5"/><path d="M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13M12 9.5v3M12 14.5v.1"/>'],
  [/\bAC\b|kabin/, '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>'],
  [/aki|battery|busi|kabel/i, '<path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z"/>'],
  [/filter|fuel/i, '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>'],
  [/radiator|thermostat|fan/i, '<path d="M14 13.5V5a2 2 0 0 0-4 0v8.5a4 4 0 1 0 4 0zM12 9v7"/>'],
];
const WRENCH = '<path d="M20 7.5a5 5 0 0 1-6.6 4.7L7 18.6a1.8 1.8 0 0 1-2.6-2.6l6.4-6.4A5 5 0 0 1 16.5 4L13.8 6.7l.7 2.8 2.8.7z"/>';
const icon = (name) => `<svg viewBox="0 0 24 24">${(ICONS.find(([re]) => re.test(name)) || [0, WRENCH])[1]}</svg>`;
const ring = (r) => `<span class="ring ${r.status}" aria-hidden="true"><svg class="arc" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/>${r.status === 'unset' ? '' : `<circle class="v" cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="${Math.max(4, r.used * 100)} 100"/>`}</svg>${icon(r.item.name)}</span>`;
const row = (r, n) => `<li class="item" style="--n:${Math.min(n, 12)}">${ring(r)}
  <div class="body"><button class="open" data-act="item" data-id="${r.item.id}">${esc(r.item.name)}</button>
  <p class="left ${r.status} num">${leftText(r)}</p>
  <p class="meta num">${esc(every(r.item))}${dueText(r) ? `. Jatuh tempo ${dueText(r)}` : ''}</p></div>
  <button class="btn done" data-act="log" data-id="${r.item.id}" aria-label="Catat servis ${esc(r.item.name)}">Catat</button></li>`;
const list = (rs) => `<ul class="list">${rs.map(row).join('')}</ul>`;

const today = () => todayISO();
const results = () => evaluateAll({ ...state, items: state.items.filter((i) => i.active) }, today());
const count = (rs) => rs.reduce((a, r) => (a[r.status]++, a), { over: 0, soon: 0, ok: 0, unset: 0 });

/* ---------- halaman ---------- */
// Panel instrumen: busur 240 derajat, jarum dari -120 sampai +120.
const ang = (p) => -120 + p * 2.4;
function dialSVG(p) {
  const ticks = Array.from({ length: 25 }, (_, i) => `<path d="M100 ${i % 6 ? 27 : 24}V33" transform="rotate(${-120 + i * 10} 100 100)" class="${i % 6 ? '' : 'big'}"/>`).join('');
  const tone = p == null ? '' : p >= 80 ? 'ok' : p >= 50 ? 'soon' : 'over';
  return `<svg viewBox="0 0 200 160" aria-hidden="true"><path class="track" d="M27.3 142A84 84 0 1 1 172.7 142"/>
  ${p == null ? '' : `<path class="val ${tone}" pathLength="100" style="--p:${p}" d="M27.3 142A84 84 0 1 1 172.7 142"/>`}
  <g class="ticks">${ticks}</g><g class="needle" style="--a:${ang(p ?? 0)}deg"><path d="M97.5 60L100 30L102.5 60Z"/></g></svg>`;
}

// Lampu indikator: menyala menurut kondisi terburuk di kelompoknya, padam bila belum ada yang tercatat.
const LAMPS = [['Oli', /oli mesin|filter oli/i, 'oli'], ['Rem', /rem\b/i, 'rem'], ['Ban', /\bban\b|spooring|balancing|angin/i, 'ban'], ['AC', /\bAC\b|kabin/, 'AC'], ['Aki', /\baki\b|battery/i, 'aki'], ['Radiator', /coolant|radiator|thermostat/i, 'radiator']];
const lampItems = (i) => results().filter((r) => LAMPS[i][1].test(r.item.name));
const lamps = () => `<div class="lamps">${LAMPS.map(([name, , ic], i) => {
  const st = lampItems(i)[0]?.status || 'unset';
  return `<button class="lamp ${st}" style="--n:${i}" data-act="lamp" data-i="${i}" aria-label="${name}: ${LABEL[st]}"><span>${icon(ic)}</span>${name}</button>`;
}).join('')}</div>`;

/** Jadwal terdekat yang masih aman, digabung bila jatuh tempo di hari yang sama. */
function upcoming(rs) {
  const groups = new Map();
  for (const r of rs.filter((x) => x.status === 'ok')) { const k = r.dueDate || `km${r.dueKm}`; if (groups.has(k)) groups.get(k).push(r); else if (groups.size < 4) groups.set(k, [r]); }
  return [...groups.values()].map((g, n) => {
    const [a] = g, [d, m] = a.dueDate ? date(a.dueDate).split(' ') : [];
    return `<li class="up" style="--n:${n}"><div class="when-b num" aria-hidden="true">${d ? `<b>${d}</b>${m}` : `<svg viewBox="0 0 24 24">${PATHS.odo}</svg>`}</div><div><p class="left ok num">${a.dueDate ? `<span class="sr">${date(a.dueDate)}. </span>${span(a.daysLeft)} lagi${a.daysLeft > 330 ? `<span aria-hidden="true">, ${a.dueDate.slice(0, 4)}</span>` : ''}` : leftText(a)}</p>
      <ul>${g.map((r) => `<li><button class="open" data-act="item" data-id="${r.item.id}">${icon(r.item.name)}<span>${esc(r.item.name)}</span></button></li>`).join('')}</ul></div></li>`;
  }).join('');
}

function fuelLink() {
  const F = fuelLog(state.fuel), tr = fuelTrend(F);
  const [a, b] = F.avg != null ? [`Rata-rata ${nf1.format(F.avg)} km per liter`, `Terakhir ${nf1.format(F.segs.at(-1).kml)}${tr ? `, ${tr.text}` : ''}`] : state.fuel.length ? ['Menunggu isi penuh berikutnya', 'Km per liter dihitung setelah Anda mencatatnya'] : ['Hitung km per liter mobil Anda', 'Catat setiap kali isi bensin'];
  return `<a class="lastv" href="#bbm">${badge(PUMP)}<span><b class="num">${a}</b><span class="mute num">${b}</span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>`;
}

function home() {
  const rs = results(), c = count(rs), last = [...state.history].sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0))[0], due = rs.filter((r) => r.status === 'over' || r.status === 'soon');
  const next = upcoming(rs), first = rs[0], { car } = state, since = last?.km != null && car.odo >= last.km ? car.odo - last.km : null;
  const has = first && first.status !== 'unset';
  const title = c.over ? `${c.over} perawatan sudah lewat jadwal` : has ? first.item.name : 'Belum ada servis tercatat';
  const when = c.over ? `Paling lama: ${esc(first.item.name)}, ${leftText(first).toLowerCase()}` : has ? `${leftText(first)}, ${dueText(first)}` : 'Catat servis pertama untuk mulai menghitung.';
  const tracked = c.over + c.soon + c.ok, pct = tracked ? Math.round(((c.ok + c.soon) / tracked) * 100) : null;
  const wheel = '0123456789'.split('').map((d) => `<i>${d}</i>`).join('');
  const digits = car.odo == null ? '<b>–</b>'.repeat(6) : [...String(car.odo).padStart(6, '0')].map((d, i) => `<b><span class="roll" data-d="${d}" style="--d:${d};--i:${i}">${wheel}</span></b>`).join('');
  const dueIds = due.map((r) => r.item.id).join(' ');
  return `<div class="cluster">
    <div class="dial" role="img" aria-label="${pct == null ? 'Belum ada perawatan yang dihitung' : `${pct} persen perawatan tercatat masih sesuai jadwal`}">${dialSVG(pct)}
      <p class="pct"><b class="num" ${pct == null ? '' : `data-count="${pct}"`}>${pct ?? '–'}</b>${pct == null ? '' : '<span>%</span>'}</p><p class="cap">sesuai jadwal</p></div>
    <div class="say"><p class="lab">${esc(car.name)}${car.plate ? `<span class="plate">${esc(car.plate)}</span>` : ''}</p><h1>${esc(title)}</h1><p class="when num">${when}</p>
      ${lamps()}</div>
    <div class="odo"><div><p class="lab">Odometer</p><div class="digits" role="img" aria-label="${car.odo == null ? 'Belum diisi' : `${num(car.odo)} kilometer`}">${digits}<span>km</span></div></div>
      <div class="st-act"><button class="btn ghost" data-act="odo">${car.odo == null ? 'Isi odometer' : 'Perbarui'}</button><button class="btn lit" data-act="log">Catat servis</button></div></div>
  </div>
  <div class="tally num"><div class="mix" aria-hidden="true">${Object.keys(c).map((k, i) => (c[k] ? `<i class="${k}" style="flex-grow:${c[k]};--n:${i}"></i>` : '')).join('')}</div>${Object.keys(c).map((k, i) => `<a class="${k}" href="#jadwal/${k}" style="--n:${i}"><b data-count="${c[k]}">${c[k]}</b>${LABEL[k]}</a>`).join('')}</div>
  <section><div class="head"><h2>Perlu dikerjakan</h2>${due.length > 1 ? `<button class="link" data-act="log" data-ids="${dueIds}">Catat semua sekaligus</button>` : ''}</div>
    ${due.length ? cards(due).replace('class="cards"', `class="cards slide${due.length > 1 ? '' : ' one'}" ${due.length > 1 ? 'tabindex="0" role="group" aria-label="Perawatan yang perlu dikerjakan"' : ''}`) : `<div class="clear"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" pathLength="1"/><path d="M15 25l6.5 6.5L34 18" pathLength="1"/></svg><div><h3>${c.ok ? 'Semua beres' : 'Belum ada yang bisa dihitung'}</h3><p class="mute">${c.ok ? 'Perawatan yang tercatat masih dalam jadwal.' : 'Catat servis terakhir mobil Anda untuk memulai.'}</p></div></div>`}</section>
  ${next ? `<section><div class="head"><h2>Berikutnya</h2><button class="link" data-act="ics">Pasang ke kalender</button></div><ul class="ups">${next}</ul><a class="btn more" href="#jadwal">Lihat semua jadwal</a></section>` : ''}
  <section><h2>Cek pagi ini</h2>${morningLink()}</section>
  <section><h2>Konsumsi BBM</h2>${fuelLink()}</section>
  ${last ? `<section><h2>Servis terakhir</h2><a class="lastv" href="#riwayat">${badge(WRENCH)}<span><b class="num">${date(last.date)}${last.place ? `, ${esc(last.place)}` : ''}</b><span class="mute num">${last.items.length} perawatan, ${ago(diffDays(today(), last.date)).toLowerCase()}${since ? `. Sudah ${num(since)} km sejak itu` : ''}</span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a></section>` : ''}`;
}

let query = '';
const FILTERS = { semua: 'Semua', ...LABEL, nonaktif: 'Nonaktif' };
const isMonth = (f) => /^\d{4}-(0[1-9]|1[0-2])$/.test(f);
const monthName = (ym, o) => new Intl.DateTimeFormat('id-ID', { ...o, timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));

function meter(label, left, size, warn, unit) {
  const tone = left < 0 ? 'over' : left <= Math.min(warn, size * 0.2) ? 'soon' : 'ok', used = Math.max(3, Math.min(100, (1 - left / size) * 100));
  const text = left < 0 ? `lewat ${num(-left)} ${unit}` : left === 0 && unit === 'hari' ? 'hari ini' : `${num(left)} ${unit} lagi`;
  return `<div class="mt"><span>${label}</span><b class="left ${tone}">${text}</b><span class="mb" aria-hidden="true"><i class="${tone}" style="width:${used}%"></i></span></div>`;
}
function card(r, n) {
  const { item: i, last } = r, { warnDays, warnKm } = state.settings;
  const hint = i.km && last && r.kmLeft == null ? (last.km == null ? 'Km servis terakhir belum dicatat' : 'Odometer belum diisi') : '';
  return `<li class="card ${r.status}" data-card="${i.id}" style="--n:${Math.min(n, 10)}"><div class="ct">${ring(r)}<div><button class="open" data-act="item" data-id="${i.id}">${esc(i.name)}</button><p class="meta num">${esc(every(i))}</p></div></div>
    <div class="mts num">${r.daysLeft != null ? meter('Waktu', r.daysLeft, i.days, warnDays, 'hari') : ''}${r.kmLeft != null ? meter('Jarak', r.kmLeft, i.km, warnKm, 'km') : ''}${hint ? `<p class="meta">${hint}</p>` : ''}</div>
    <div class="cf"><p class="meta num">Jatuh tempo<br><b>${dueText(r)}</b></p><button class="btn done" data-act="log" data-id="${i.id}" aria-label="Catat servis ${esc(i.name)}">Catat</button></div></li>`;
}
const cards = (rs, n0 = 0) => `<ul class="cards">${rs.map((r, n) => card(r, n0 + n)).join('')}</ul>`;
const group = (title, rs, n0) => `<section class="grp"><h2>${title} <span class="mute num">${rs.length}</span></h2>${cards(rs, n0)}</section>`;

function scheduleRows(f) {
  const q = query.trim().toLowerCase(), hit = (r) => r.item.name.toLowerCase().includes(q);
  if (f === 'nonaktif') {
    const rs = state.items.filter((i) => !i.active).map((i) => evaluate(i, state, today())).filter(hit);
    if (rs.length) return list(rs);
  }
  const rs = f === 'nonaktif' ? [] : results().filter((r) => hit(r) && (f === 'semua' || r.status === f || (isMonth(f) && r.daysLeft >= 0 && r.dueDate?.startsWith(f))));
  if (!rs.length) return `<p class="empty">${q ? `Tidak ada perawatan yang cocok dengan “${esc(query)}”.` : f === 'nonaktif' ? 'Tidak ada perawatan nonaktif. Nonaktifkan perawatan yang tidak berlaku untuk mobil Anda, misalnya transmisi matic pada mobil manual.' : 'Tidak ada perawatan di kelompok ini.'}</p>`;
  if (isMonth(f)) return group(monthName(f, { month: 'long', year: 'numeric' }), rs, 0);
  let n = 0;
  return Object.keys(LABEL).map((k) => {
    const part = rs.filter((r) => r.status === k), n0 = n; n += part.length;
    if (!part.length) return '';
    if (k !== 'unset') return group(LABEL[k], part, n0);
    return `<details class="grp un" ${f === 'unset' || q || part.length === rs.length ? 'open' : ''}><summary><span><b>${LABEL.unset} <span class="mute num">${part.length}</span></b><span class="mute small">Catat servis terakhirnya supaya jadwalnya mulai dihitung</span></span></summary>${list(part)}</details>`;
  }).join('');
}

/** Grafik 12 bulan: satu kotak untuk tiap perawatan yang jatuh tempo pada bulan itu. */
function monthPanel(f) {
  const rs = results().filter((r) => r.dueDate), late = rs.filter((r) => r.daysLeft < 0), [y, m] = today().split('-').map(Number);
  if (!rs.length) return '';
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7); return { d, rs: rs.filter((r) => r.daysLeft >= 0 && r.dueDate.startsWith(d)) }; });
  const top = months.reduce((a, b) => (b.rs.length > a.rs.length ? b : a)), next = months.find((x) => x.rs.length), after = rs.length - late.length - months.reduce((a, x) => a + x.rs.length, 0);
  const col = (href, label, items, cls, name, i) => { const inner = `<span class="cnt">${items.length || ''}</span><span class="stk">${items.slice(0, 7).map((_, k) => `<i style="--k:${k}"></i>`).join('')}</span><span class="ml">${label}</span>`;
    return items.length ? `<a class="mon ${cls}" style="--n:${i}" href="#jadwal/${href}" ${f === href ? 'aria-current="true"' : ''} aria-label="${name}, ${items.length} perawatan">${inner}</a>` : `<span class="mon nil" style="--n:${i}">${inner}</span>`; };
  return `<div class="panel plan"><p class="lab">12 bulan ke depan</p><p class="ph">${next ? `Berikutnya ${monthName(next.d, { month: 'long' })}, ${next.rs.length} perawatan` : 'Tidak ada jatuh tempo terdekat'}</p>
    <div class="mons num">${col('over', 'Lewat', late, 'late', 'Terlambat', 0)}${months.map((x, i) => col(x.d, monthName(x.d, { month: 'short' }), x.rs, x === top ? 'peak' : '', monthName(x.d, { month: 'long', year: 'numeric' }), i + 1)).join('')}</div>
    <p class="small pn">${[after > 0 && `${after} perawatan lain jatuh tempo sesudahnya.`, 'Yang hanya berdasarkan km tidak tampil di grafik.'].filter(Boolean).join(' ')}</p></div>`;
}

function schedule(f) {
  const c = count(results()), n = { semua: results().length, ...c, nonaktif: state.items.filter((i) => !i.active).length };
  return `<div class="head"><h1>Jadwal perawatan</h1><button class="btn" data-act="add">Tambah perawatan</button></div>
  ${monthPanel(f)}
  <div class="tools"><label class="find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" id="q" placeholder="Cari, misalnya oli atau rem" aria-label="Cari perawatan" value="${esc(query)}"></label>
  <div class="chips">${Object.entries(FILTERS).map(([k, v]) => `<a class="${k}" href="#jadwal/${k}" ${k === f ? 'aria-current="true"' : ''}>${v} <span class="num">${n[k]}</span></a>`).join('')}</div></div>
  <div id="rows">${scheduleRows(f)}</div>`;
}

const ago = (d) => (d <= 0 ? 'Hari ini' : d === 1 ? 'Kemarin' : `${span(d)} lalu`);
function historyPage() {
  const hs = [...state.history].sort((a, b) => b.date.localeCompare(a.date) || (b.km ?? 0) - (a.km ?? 0));
  const head = '<div class="head"><h1>Riwayat servis</h1><button class="btn pri" data-act="log">Catat servis</button></div>' + where() + trendLink();
  if (!hs.length) return `${head}<div class="empty blank"><span class="ring" aria-hidden="true"><svg viewBox="0 0 24 24">${WRENCH}</svg></span><h2>Belum ada catatan</h2><p>Setiap servis yang Anda catat akan muncul di sini, dan jadwal berikutnya dihitung ulang otomatis.</p><button class="btn" data-act="log">Catat servis pertama</button></div>`;
  const name = (h, id) => state.items.find((i) => i.id === id)?.name || h.names[id] || 'Perawatan terhapus';
  const [last] = hs, { odo } = state.car, year = today().slice(0, 4);
  const paid = hs.filter((h) => h.date.startsWith(year) && h.cost != null), since = odo != null && last.km != null && odo >= last.km ? odo - last.km : null;
  const stats = [['Jarak sejak itu', since == null ? '–' : `${num(since)} km`], [`Biaya ${year}`, paid.length ? `Rp${num(paid.reduce((s, h) => s + h.cost, 0))}` : 'Belum diisi'], ['Servis tercatat', `${hs.length} kali`]];
  const entry = (h, n) => {
    const prev = h.km == null ? null : hs.slice(hs.indexOf(h) + 1).find((x) => x.km != null), gap = prev ? h.km - prev.km : 0, [d, m] = date(h.date).split(' ');
    return `<li class="visit" style="--n:${Math.min(n, 10)}"><div class="when-b num" aria-hidden="true"><b>${d}</b>${m}</div>
      <article><div class="hd"><div><h3 class="num">${h.km != null ? `${num(h.km)} km` : 'Kilometer tidak dicatat'}</h3><p class="mute small num"><span class="sr">${date(h.date)}. </span>${esc(h.place) || 'Bengkel tidak dicatat'}</p></div>
        ${h.cost != null ? `<p class="cost num">Rp${num(h.cost)}</p>` : ''}</div>
      <ul class="jobs">${h.items.map((id) => `<li>${icon(name(h, id))}${esc(name(h, id))}</li>`).join('')}</ul>
      ${h.note ? `<p class="note">${esc(h.note)}</p>` : ''}
      <div class="ft"><span class="mute small num">${gap > 0 ? `${num(gap)} km dari servis sebelumnya` : ''}</span><button class="link" data-act="edit-log" data-id="${h.id}" aria-label="Ubah catatan ${date(h.date)}">Ubah</button></div></article></li>`;
  };
  const years = [...new Set(hs.map((h) => h.date.slice(0, 4)))];
  return `${head}<div class="panel sum"><div><p class="lab">Servis terakhir</p><p class="big num">${ago(diffDays(today(), last.date))}</p><p class="when num">${date(last.date)}${last.place ? `, ${esc(last.place)}` : ''}</p></div>
    <dl class="num">${stats.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>
  ${years.map((y) => `<section><h2 class="num">${y}</h2><ol class="line">${hs.filter((h) => h.date.startsWith(y)).map((h) => entry(h, hs.indexOf(h))).join('')}</ol></section>`).join('')}`;
}

/* ---------- BBM ---------- */
const PUMP = '<path d="M5 20.5V5.5A2 2 0 0 1 7 3.5h5a2 2 0 0 1 2 2v15M3.5 20.5h12M7.5 7h4v3.5h-4zM14 12h1.5a1.5 1.5 0 0 1 1.5 1.5V17a1.7 1.7 0 0 0 3.4 0V9.5L17.5 6.5"/>';
/** Pengisian terakhir dibanding rata-rata pengisian sebelumnya. */
function fuelTrend({ segs }) {
  if (segs.length < 2) return null;
  const last = segs.at(-1), old = segs.slice(0, -1), base = old.reduce((a, x) => a + x.km, 0) / old.reduce((a, x) => a + x.liters, 0), pc = Math.round((last.kml / base - 1) * 100);
  return { pc, warn: pc <= -15, text: Math.abs(pc) < 3 ? 'sama seperti biasanya' : `${Math.abs(pc)}% lebih ${pc > 0 ? 'hemat' : 'boros'} dari biasanya` };
}
const segText = (x) => `${date(x.date)}: ${nf1.format(x.kml)} km per liter, ${num(x.km)} km dengan ${num(Math.round(x.liters * 100) / 100)} liter`;
function fuelChart({ segs, avg }) {
  const xs = segs.slice(-12); if (xs.length < 2) return '';
  const v = xs.map((x) => x.kml), lo = Math.max(0, Math.floor(Math.min(avg, ...v) - 0.5)), hi = Math.ceil(Math.max(avg, ...v) + 0.5);
  const x = (i) => ((i + 0.5) / xs.length) * 100, y = (k) => (1 - (k - lo) / (hi - lo)) * 100, n = xs.length - 1, pts = xs.map((s, i) => `${x(i)} ${y(s.kml)}`).join('L');
  return `<section class="bx fch"><div class="fh"><h2>Km per liter</h2><p class="key small mute"><i aria-hidden="true"></i>rata-rata</p></div>
    <p class="rd num" id="fuel-rd" aria-live="polite">${segText(xs[n])}</p>
    <div class="plot"><span class="yl num" style="top:0">${hi}</span><span class="yl num" style="top:100%">${lo}</span>
      <div class="pa"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="gr" d="M0 0H100M0 50H100M0 100H100"/></svg>
      <svg class="ln" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient></defs><path class="ar" d="M${x(0)} 100L${pts}L${x(n)} 100Z"/><path d="M${pts}"/></svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="av" d="M0 ${y(avg)}H100"/></svg>
      ${xs.map((s, i) => `<button class="pt" style="left:${x(i)}%;width:${100 / xs.length}%;--y:${y(s.kml)}%;--n:${i}" data-act="fuel-pt" data-id="${s.id}" aria-pressed="${i === n}" aria-label="${segText(s)}"><i></i></button>`).join('')}</div></div>
    <div class="xl num mute" aria-hidden="true"><span>${date(xs[0].date)}</span><span>${date(xs[n].date)}</span></div></section>`;
}
/** Biaya bensin 6 bulan terakhir, tampil setelah ada dua bulan yang berisi biaya. */
function fuelMonths() {
  const [y, m] = today().split('-').map(Number), ms = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7))
    .map((d) => ({ d, sum: state.fuel.reduce((a, f) => a + (f.date.startsWith(d) ? f.cost || 0 : 0), 0) })), top = Math.max(...ms.map((x) => x.sum));
  if (ms.filter((x) => x.sum).length < 2) return '';
  return `<section class="bx"><h2>Biaya per bulan</h2><ul class="mb6 num">${ms.map((x, i) => `<li style="--h:${x.sum / top};--n:${i}" class="${i === 5 ? 'now' : ''}"><span class="v">${x.sum ? `<span class="sr">Rp${num(x.sum)}</span><span aria-hidden="true">${short(x.sum)}</span>` : ''}</span><i aria-hidden="true"></i><span class="mute">${monthName(x.d, { month: 'short' })}</span></li>`).join('')}</ul></section>`;
}
/** Jalur dari isi penuh pertama ke isi penuh berikutnya. */
const trip = (start) => `<div class="trip ${start ? 'go' : ''}"><div class="rd-l" aria-hidden="true"><span class="nd ${start ? 'on' : ''}"><svg viewBox="0 0 24 24">${PUMP}</svg></span><span class="way"><svg viewBox="0 0 24 24">${PATHS.car}</svg></span><span class="nd"><svg viewBox="0 0 24 24">${PUMP}</svg></span></div>
  <div class="tl num"><p><b>Isi penuh pertama</b><span>${start ? `Sudah, di ${num(start.km)} km` : 'Catat odometer dan liter'}</span></p><p><b>Isi penuh berikutnya</b><span>Km per liter muncul</span></p></div></div>`;
function pickFuel(id) {
  const x = fuelLog(state.fuel).segs.find((q) => q.id === id), rd = $('#fuel-rd'); if (!x || rd.textContent === segText(x)) return;
  document.querySelectorAll('.pt').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id));
  rd.textContent = segText(x);
}
const FUEL_STATE = { awal: ['Titik awal hitungan', 'Km per liter muncul setelah isi penuh berikutnya.'], sebagian: ['Isi sebagian', 'Liternya ikut dihitung pada isi penuh berikutnya.'], lepas: ['Isi sebagian', 'Belum bisa dihitung karena belum ada isi penuh sebelumnya.'] };
const SPBU = '<div id="spbu-slot"></div>'; // diganti peta SPBU oleh mountSpbu()
function fuelPage() {
  const F = fuelLog(state.fuel), { log, segs, avg, perKm } = F, tr = fuelTrend(F), rows = [...log].reverse();
  const head = '<div class="head"><h1>Konsumsi BBM</h1><button class="btn pri" data-act="fuel">Catat isi bensin</button></div>' + where();
  if (!rows.length) return `${head}<div class="panel pump"><div><h2 class="big">Berapa km per liter mobil Anda?</h2><p class="when">Isi bensin sampai penuh dua kali, catat setiap kalinya, lalu aplikasi menghitung sisanya.</p></div>${trip(null)}<button class="btn lit" data-act="fuel">Catat isi bensin pertama</button></div>${SPBU}`;
  const month = today().slice(0, 7), paid = state.fuel.filter((f) => f.date.startsWith(month) && f.cost != null), last = segs.at(-1), end = rows[0].f, best = Math.max(...segs.map((x) => x.kml));
  const open = [...log].reverse().find((x) => x.f.full)?.f;
  const stats = [perKm != null && [PATHS.odo, 'Biaya per km', perKm, 'rp', 'Rp'], paid.length && [PATHS.cal, `Biaya ${monthName(month, { month: 'long' })}`, paid.reduce((a, f) => a + f.cost, 0), 'rp', 'Rp'],
    [PUMP, 'Total diisi', state.fuel.reduce((a, f) => a + f.liters, 0), 'lit', '', ' liter'], segs.length && [PATHS.car, 'Jarak terhitung', segs.reduce((a, x) => a + x.km, 0), 'rp', '', ' km']].filter(Boolean);
  const lcd = (label, v, f, unit) => `<div><dt>${label}</dt><dd>${v == null ? '–' : `<span data-count="${v}" data-f="${f}">${COUNT[f](v)}</span>`}<small>${unit}</small></dd></div>`;
  const entry = ({ f, seg, state: st }, n) => {
    const [d, m] = date(f.date).split(' '), per = f.cost != null ? `Rp${num(Math.round(f.cost / f.liters))} per liter` : '', [title, hint] = seg ? [`${nf1.format(seg.kml)} km per liter`, `Menempuh ${num(seg.km)} km${seg.liters !== f.liters ? ` dengan ${num(Math.round(seg.liters * 100) / 100)} liter` : ''}`] : FUEL_STATE[st];
    return `<li class="visit ${seg ? '' : 'pending'}" style="--n:${Math.min(n, 10)}"><div class="when-b num" aria-hidden="true"><b>${d}</b>${m}</div>
      <article><div class="hd"><div><h3 class="num">${title}</h3><p class="mute small num"><span class="sr">${date(f.date)}. </span>${num(f.km)} km${f.kind ? `, ${esc(f.kind)}` : ''}</p></div>${f.cost != null ? `<p class="cost num">Rp${num(f.cost)}</p>` : ''}</div>
      ${seg ? `<div class="eff" aria-hidden="true"><i style="width:${(seg.kml / best) * 100}%"></i></div>` : ''}
      <p class="fl-l num"><b>${num(f.liters)} liter</b>${per ? `<span class="mute">${per}</span>` : ''}${segs.length > 2 && seg?.kml === best ? '<span class="best">Paling hemat</span>' : ''}</p>
      <div class="ft"><span class="mute small num">${hint}</span><button class="link" data-act="edit-fuel" data-id="${f.id}" aria-label="Ubah pengisian ${date(f.date)}">Ubah</button></div></article></li>`;
  };
  const years = [...new Set(rows.map((x) => x.f.date.slice(0, 4)))];
  const tone = !tr || Math.abs(tr.pc) < 3 ? '' : tr.pc > 0 ? 'up' : 'dn', charts = fuelChart(F) + fuelMonths();
  return `${head}<div class="panel pump">${avg == null ? `<div><p class="lab">Km per liter</p><p class="big">${open ? 'Satu kali isi penuh lagi' : 'Belum ada isi penuh'}</p>${trip(open)}</div>`
    : `<div><p class="lab">Rata-rata</p><p class="big num"><span data-count="${avg}" data-f="km">${nf1.format(avg)}</span> <small>km per liter</small></p>
      <p class="tr-p num ${tone}">${tone ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${tone === 'up' ? 'M5 16l5-5 3 3 6-7M14 7h5v5' : 'M5 8l5 5 3-3 6 7M14 17h5v-5'}"/></svg>` : ''}Terakhir ${nf1.format(last.kml)}${tr ? `, ${tr.text}` : ' dari satu pengisian'}</p></div>`}
    <div class="lcd num"><p class="lab">Pengisian terakhir, ${date(end.date)}</p><dl>${lcd('Total', end.cost, 'rp', 'rupiah')}${lcd('Jumlah', end.liters, 'lit', 'liter')}${lcd('Harga per liter', end.cost == null ? null : end.cost / end.liters, 'rp', 'rupiah')}</dl></div></div>
  ${rows.length < 2 ? '' : `<ul class="tiles num">${stats.map(([ic, a, v, f, pre, post = ''], i) => `<li style="--n:${i}">${badge(ic)}<span><span class="mute small">${a}</span><b>${pre}<span data-count="${v}" data-f="${f}">${f === 'lit' ? num(Math.round(v * 100) / 100) : COUNT[f](v)}</span>${post}</b></span></li>`).join('')}</ul>`}
  ${charts ? `<div class="bxs">${charts}</div>` : ''}
  ${tr?.warn ? `<div class="clear tipb">${badge(PATHS.warn, 'red')}<div><h3>Lebih boros dari biasanya</h3><p class="mute">Kalau rute dan kemacetannya sama, periksa tekanan ban, filter udara, busi, dan oli mesin.</p></div></div>` : ''}
  ${SPBU}
  ${years.map((y) => `<section><h2 class="num">Riwayat isi bensin ${y}</h2><ol class="line">${rows.map((x, i) => (x.f.date.startsWith(y) ? entry(x, i) : '')).join('')}</ol></section>`).join('')}`;
}

const readFuel = (fd, id) => ({ id, date: getStr(fd, 'date'), km: getNum(fd, 'km'), liters: Number(getStr(fd, 'liters').replace(',', '.')) || null, cost: getNum(fd, 'cost'), kind: getStr(fd, 'kind'), full: fd.has('full'), gap: fd.has('gap') });
const others = (id) => state.fuel.filter((f) => f.id !== id);
function fuelDialog(rec) {
  const id = rec?.id || uid(), prev = [...others(id)].sort((a, b) => b.km - a.km)[0], kinds = [...new Set([...state.fuel.map((f) => f.kind).filter(Boolean), 'Pertalite', 'Pertamax', 'Pertamax Turbo'])];
  open(rec ? 'Ubah pengisian' : 'Catat isi bensin', `<div class="res num" id="res" aria-live="polite"></div>
    <div class="two">${numField('Odometer', 'km', rec?.km, 'km', prev && !rec ? `placeholder="${num(prev.km)}"` : '')}<label class="f">Jumlah<span class="un-in"><input name="liters" value="${rec ? num(rec.liters) : ''}" autocomplete="off" inputmode="decimal" data-dec><span aria-hidden="true">liter</span></span></label></div>
    <div class="two">${numField('Total bayar', 'cost', rec?.cost, 'Rp')}${field('Jenis BBM', 'kind', rec ? rec.kind : [...state.fuel].sort((a, b) => b.km - a.km)[0]?.kind, 'maxlength="40" list="kinds"')}</div><datalist id="kinds">${kinds.map((k) => `<option value="${esc(k)}">`).join('')}</datalist>
    <div>${field('Tanggal', 'date', rec?.date || today(), `type="date" max="${today()}"`)}<div class="qd"><button type="button" data-act="qdate" data-d="${today()}">Hari ini</button><button type="button" data-act="qdate" data-d="${yesterday()}">Kemarin</button></div></div>
    <div class="bk">${toggle('full', !rec || rec.full, 'Diisi sampai penuh', 'Km per liter dihitung dari isi penuh ke isi penuh')}${prev || rec ? toggle('gap', rec?.gap, 'Ada pengisian yang terlewat', 'Nyalakan jika pengisian sebelum ini tidak dicatat') : ''}</div>`,
  `${rec ? `<button type="button" class="btn bad" data-act="del-fuel" data-id="${id}">Hapus</button>` : ''}${SAVE}`, (fd) => {
    const f = readFuel(fd, id);
    if (f.km == null) return fail('Isi angka odometer saat mengisi bensin.');
    if (!f.liters) return fail('Isi jumlah liter, lihat di struk atau layar pompa.');
    if (!isDate(f.date)) return fail('Isi tanggal pengisian.');
    if (diffDays(f.date, today()) > 0) return fail('Tanggal pengisian tidak boleh di masa depan.');
    const bad = others(id).find((o) => o.km === f.km || (o.date < f.date && o.km > f.km) || (o.date > f.date && o.km < f.km));
    if (bad) return fail(`Odometer tidak cocok dengan pengisian ${date(bad.date)} di ${num(bad.km)} km. Periksa angka atau tanggalnya.`);
    state.fuel = [...others(id), f];
    if (state.car.odo == null || f.km > state.car.odo) state.car.odo = f.km;
    const seg = fuelLog(state.fuel).segs.find((x) => x.id === id);
    dlg.close(); save(seg ? `Tersimpan: ${nf1.format(seg.kml)} km per liter.` : 'Pengisian bensin tersimpan.');
    if (page === 'bbm' && !rec) { scrollTo(0, 0); render(true); }
  }, { lead: badge(PUMP), sub: prev && !rec ? `Terakhir ${date(prev.date)}, ${num(prev.km)} km` : rec ? date(rec.date) : 'Lihat angkanya di struk' });
  dlg.fuelId = id; preview(); markDate();
}
/** Hasil langsung terlihat selagi mengisi. */
function preview() {
  const box = $('#res', dlg); if (!box) return;
  const f = readFuel(new FormData($('form', dlg)), dlg.fuelId), ready = f.km != null && f.liters && isDate(f.date);
  const hit = ready && fuelLog([...others(f.id), f]).log.find((x) => x.f.id === f.id), seg = hit?.seg;
  const odd = seg && (seg.kml > 40 || seg.kml < 3);
  box.className = `res num ${odd ? 'odd' : seg ? 'on' : ''}`;
  const html = seg ? `<b>${nf1.format(seg.kml)}<small> km per liter</small></b><span>${odd ? 'Angkanya tidak wajar. Periksa odometer dan liternya.' : `${num(seg.km)} km dengan ${num(Math.round(seg.liters * 100) / 100)} liter${seg.cost != null ? `, Rp${num(Math.round(seg.cost / seg.km))} per km` : ''}`}</span>`
    : `<span>${hit ? FUEL_STATE[hit.state].join('. ') : 'Isi odometer dan liter untuk melihat hasilnya.'}</span>`;
  if (box.innerHTML !== html) box.innerHTML = html;
}

let tire = 0, spin = 0;
function tireSVG() {
  const t = (i, x) => `<tspan data-t="${i}" ${i === tire ? 'class="on"' : ''}>${x}</tspan>`;
  return `<svg viewBox="0 0 300 176" aria-hidden="true"><defs><path id="arc" d="M44 168A106 106 0 0 1 256 168"/></defs>
  <g class="wheel" style="--spin:${spin}deg"><circle cx="150" cy="168" r="146" fill="#1b222b"/><circle cx="150" cy="168" r="142" fill="none" stroke="#4b5661" stroke-width="8" stroke-linecap="butt" pathLength="64" stroke-dasharray=".66 .34"/>
  <circle cx="150" cy="168" r="96" fill="#aeb8c2"/><circle cx="150" cy="168" r="86" fill="#5f6c79"/>
  ${Array.from({ length: 10 }, (_, a) => `<path d="M141 168L145 83H155L159 168Z" fill="#e3e9ee" transform="rotate(${a * 36} 150 168)"/>`).join('')}<circle cx="150" cy="168" r="24" fill="#f3f6f8"/></g>
  <g class="dim ${tire === 1 ? 'on' : ''}" data-dim="1"><path d="M9 158H51M9 150v16M51 150v16"/></g><g class="dim ${tire === 3 ? 'on' : ''}" data-dim="3"><path d="M58 158H242M58 148v20M242 148v20"/></g>
  <text><textPath href="#arc" startOffset="50.3%">${t(0, '175')}/${t(1, '65')} ${t(2, 'R')}${t(3, '14')} ${t(4, '82')}${t(5, 'T')}</textPath></text></svg>`;
}
const tireExp = () => `<b class="num">${TIRE[tire].code}</b><div><h2>${TIRE[tire].title}</h2><p>${TIRE[tire].text}</p></div>`;
const tireBox = () => `${tireSVG()}<div><div class="codes">${TIRE.map((t, i) => `<button data-act="tire" data-i="${i}" aria-pressed="${i === tire}" aria-label="${t.code}, ${t.title}">${t.code}</button>`).join('')}</div>
  <div class="exp" aria-live="polite">${tireExp()}</div></div>`;
function pickTire(i) {
  spin += (i - tire) * 72; tire = i;
  $('.wheel').style.setProperty('--spin', `${spin}deg`);
  document.querySelectorAll('[data-t]').forEach((e) => e.classList.toggle('on', Number(e.dataset.t) === i));
  document.querySelectorAll('[data-dim]').forEach((e) => e.classList.toggle('on', Number(e.dataset.dim) === i));
  document.querySelectorAll('.codes button').forEach((e, n) => e.setAttribute('aria-pressed', n === i));
  const x = $('.exp'); x.innerHTML = tireExp();
  if (!calm()) x.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: EASE });
}
/* Cek pagi: satu catatan per tanggal di state.checks, ikut tersinkron. Daftar yang dilewati hanya di perangkat ini. */
const PKEY = 'servisku.pagi', SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>';
const P_ICON = { setir: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2"/><path d="M3.8 10.5L10 11.5M20.2 10.5L14 11.5M12 14v6.5"/>', wiper: '<path d="M3 17a11.5 11.5 0 0 1 18 0M12 19L7 9.5M12 19h.1"/>',
  lampu: '<path d="M11 6c-5 0-7 3-7 6s2 6 7 6c1.5-3.5 1.5-8.5 0-12zM15.5 8l5-1M16 12h5M15.5 16l5 1"/>', asap: '<path d="M3 17h7M3 13h7v4M13.5 15.5c2 0 2-2 4-2s2-2 3.5-2M13 11.5c1.5 0 1.5-2 3.5-2s2-2 3.5-2"/>' };
const pagi = () => { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch { return {}; } };
const keepPagi = (m) => { try { localStorage.setItem(PKEY, JSON.stringify(m)); } catch { /* penyimpanan penuh atau diblokir */ } };
/** Centang versi sebelumnya hanya ada di perangkat ini. Pindahkan sekali ke riwayat. */
function moveMorning() {
  const m = pagi(); if (!m.d) return;
  if (isDate(m.d) && m.v && !state.checks.some((c) => c.date === m.d)) { state.checks.push({ id: `cek-${m.d}`, date: m.d, v: m.v, n: MORNING.length - (m.skip?.length || 0) }); state = stamp(saved, state, Date.now()); write(); }
  keepPagi({ skip: m.skip });
}
function morning() {
  const s = pagi().skip, skip = Array.isArray(s) ? s : [], d = today(), v = { ...state.checks.find((c) => c.date === d)?.v }, list = MORNING.filter((x) => !(x.opt && skip.includes(x.id)));
  return { d, v, skip, list, bad: list.filter((x) => v[x.id] === 'no'), n: list.filter((x) => v[x.id]).length };
}
function keepMorning({ d, v, skip, list }) {
  keepPagi({ skip });
  state.checks = [...state.checks.filter((c) => c.date !== d), ...(Object.keys(v).length ? [{ id: `cek-${d}`, date: d, v, n: list.length }] : [])];
  state = stamp(saved, state, Date.now()); sync.wait = true; write(); syncSoon();
}
function morningText({ n, list, bad }) {
  const left = list.length - n, names = bad.map((x) => x.name.toLowerCase()).join(', ');
  if (!n) return ['Cek mobil sebelum berangkat', `${list.length} hal, mulai saat mesin masih dingin`];
  if (left) return [`${left} hal lagi`, bad.length ? `Perlu ditangani: ${names}` : 'Sejauh ini aman'];
  return bad.length ? [`${bad.length} hal perlu ditangani`, `Bereskan dulu: ${names}`] : ['Siap berangkat', 'Semua yang dicek pagi ini aman'];
}
function morningSay(m) {
  const [a, b] = morningText(m);
  return `<p class="lab num">${new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${m.d}T00:00:00Z`))}</p><h2 class="big num">${a}</h2><p class="when">${b}</p>
    <div class="pst" aria-hidden="true">${m.list.map((x) => `<i class="${m.v[x.id] || ''}"></i>`).join('')}</div>${m.n ? '<button class="link" data-act="pagi-reset">Ulangi dari awal</button>' : ''}`;
}
const mineRow = (ids) => {
  const r = results().find((x) => ids.includes(x.item.id) && x.status !== 'unset');
  return r ? `<button class="mine" data-act="item" data-id="${r.item.id}">${ring(r)}<span><span class="small mute">Jadwal di mobil Anda</span><b class="left ${r.status} num">${leftText(r)}</b></span></button>` : '';
};
const clock = (t) => `${Math.floor(t / 60)}.${String(t % 60).padStart(2, '0')}`;
function morningCard(x, m, n) {
  if (!m.list.includes(x)) return `<li class="pc off" style="--n:${n}"><span>${x.name}</span><button class="link" data-act="pagi-skip" data-id="${x.id}">Cek lagi</button></li>`;
  const st = m.v[x.id] || '', b = (k, l, p) => `<button data-act="pagi" data-id="${x.id}" data-v="${k}" class="${k}" aria-pressed="${st === k}" aria-label="${x.name}: ${l}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}" pathLength="1"/></svg>${l}</button>`;
  return `<li class="pc ${st && `p-${st}`}" data-pc="${x.id}" style="--n:${n}"><details><summary><span class="pi" aria-hidden="true">${P_ICON[x.icon] ? `<svg viewBox="0 0 24 24">${P_ICON[x.icon]}</svg>` : icon(x.icon)}</span><span class="tt"><b>${x.name}</b><span class="mute">${x.look}</span></span></summary>
    <div class="in"><ol>${x.how.map((h) => `<li>${h}</li>`).join('')}</ol>${x.note ? `<p class="note">${x.note}</p>` : ''}${x.item ? mineRow(x.item) : ''}
    <p class="pl"><a href="https://www.youtube.com/watch?v=${MORNING_SRC.v1}&t=${x.t}s" target="_blank" rel="noopener">Lihat di video, menit ${clock(x.t)}</a>${x.opt ? `<button class="link" data-act="pagi-skip" data-id="${x.id}">Tidak perlu di mobil saya</button>` : ''}</p></div></details>
    <div class="yn" role="group">${b('ok', 'Aman', 'M5 12.5l4.5 4.5L19 7.5')}${b('no', 'Bermasalah', 'M12 5v9M12 18v.1')}</div>
    <div class="pfx" role="status">${st === 'no' ? `<p>${x.fix}</p>` : ''}</div></li>`;
}
function morningPage() {
  const m = morning(), part = (title, on) => `<section class="pg"><h2>${title}</h2><ol class="pcs">${MORNING.map((x, i) => (!!x.on === on ? morningCard(x, m, i) : '')).join('')}</ol></section>`;
  return `<div class="panel dawn ${m.n === m.list.length ? 'full' : ''}" id="dawn" style="--p:${m.n / m.list.length}"><div id="dawn-say" aria-live="polite">${morningSay(m)}</div>
    <svg class="sky" viewBox="0 0 300 130" aria-hidden="true"><defs><clipPath id="hz"><path d="M0 0H300V104H0z"/></clipPath></defs><g clip-path="url(#hz)"><g class="sun"><path class="rays" d="${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, p = (q) => `${(150 + q * Math.cos(a)).toFixed(1)} ${(54 + q * Math.sin(a)).toFixed(1)}`; return `M${p(38)}L${p(47)}`; }).join('')}"/><circle cx="150" cy="54" r="29"/></g></g><path class="hz" d="M8 104H292"/><path class="rf" d="M112 113H188M128 122H172"/></svg></div>
  ${trendLink()}
  ${part('Sebelum mesin dinyalakan', false)}${part('Saat mesin menyala', true)}
  <p class="small mute lead">Diringkas dari video Dokter Mobil Indonesia: <a href="https://www.youtube.com/watch?v=${MORNING_SRC.v1}" target="_blank" rel="noopener">10 hal yang wajib dicek di pagi hari</a> dan <a href="https://www.youtube.com/watch?v=${MORNING_SRC.v2}" target="_blank" rel="noopener">cek mesin di pagi hari</a>. Aplikasi ini tidak berafiliasi dengan mereka. Selalu utamakan buku manual mobil Anda. Tanda dimulai lagi setiap hari, dan hasil tiap hari masuk ke tren dan riwayat.</p>`;
}
/** Perbarui kartu dan matahari di tempat, supaya rincian yang sedang terbuka tidak tertutup. */
function markMorning(id, val) {
  const card = $(`[data-pc="${id}"]`), old = morning();
  if (val) { if (old.v[id] === val) delete old.v[id]; else old.v[id] = val; }
  keepMorning(old);
  const m = morning(), st = m.v[id] || '', full = m.n === m.list.length;
  if (!card) return render();
  card.className = `pc ${st && `p-${st}`}`; card.querySelectorAll('.yn button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === st));
  $('.pfx', card).innerHTML = st === 'no' ? `<p>${MORNING.find((x) => x.id === id).fix}</p>` : '';
  $('#dawn-say').innerHTML = morningSay(m); $('#dawn').style.setProperty('--p', m.n / m.list.length); $('#dawn').classList.toggle('full', full);
  if (full && st) $('#dawn').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
}
function morningLink() {
  const [a, b] = morningText(morning());
  return `<a class="lastv" href="#panduan/pagi">${badge(SUN, 'sunb')}<span><b class="num">${a}</b><span class="mute num">${b}</span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>`;
}
/* Tren dan riwayat cek pagi */
let calMonth = null, calDay = null, allChecks = false;
const partName = (id) => MORNING.find((x) => x.id === id)?.name || 'Komponen lain', TREND = '<path d="M4 17l5-5 4 3 7-8M15 7h5v5"/>', TICK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>', BANG = '<path d="M12 5v9M12 18v.1"/>', HALF = '<path d="M6 12h12"/>';
const checkKind = (c) => (!c ? '' : Object.values(c.v).includes('no') ? 'no' : Object.keys(c.v).length < c.n ? 'part' : 'ok');
function checkText(c) {
  const bad = Object.keys(c.v).filter((k) => c.v[k] === 'no'), n = Object.keys(c.v).length;
  return { bad, n, title: bad.length ? `${bad.length} hal bermasalah` : n < c.n ? 'Aman, belum semua dicek' : 'Semua aman' };
}
const dayText = (d) => { const c = state.checks.find((x) => x.date === d); if (!c) return `<b>${date(d)}</b> Tidak ada pengecekan`; const t = checkText(c); return `<b>${date(d)}</b> ${t.title}, ${t.n} dari ${c.n} dicek${t.bad.length ? `: ${t.bad.map((k) => partName(k).toLowerCase()).join(', ')}` : ''}`; };
function trendLink() {
  if (!state.checks.length) return '';
  const { streak, days, of } = checkStats(state.checks, today());
  return `<a class="lastv" href="#panduan/tren">${badge(TREND)}<span><b>Tren dan riwayat cek</b><span class="mute num">${streak > 1 ? `${streak} hari berturut-turut` : `${days} hari dicek dalam ${of} hari`}</span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>`;
}
function trendCal() {
  const t = today(), first = [...state.checks].map((c) => c.date).sort()[0] || t, m = calMonth, [y, mo] = m.split('-').map(Number), shift = (k) => new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7);
  const len = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, by = new Map(state.checks.map((c) => [c.date, c]));
  const nav = (k, to, off, p, l) => `<button class="iconbtn" data-act="tren-bulan" data-k="${k}" data-m="${to}" ${off ? 'disabled' : ''} aria-label="${l}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></button>`;
  const cells = Array.from({ length: len }, (_, i) => {
    const d = `${m}-${String(i + 1).padStart(2, '0')}`, c = by.get(d), k = checkKind(c);
    return `<button class="tk-${k || 'none'} ${d === t ? 'now' : ''}" style="--n:${i}" data-act="tren-hari" data-d="${d}" aria-pressed="${d === calDay}" ${d > t ? 'disabled' : ''} aria-label="${date(d)}: ${c ? checkText(c).title : 'tidak dicek'}"><span>${i + 1}</span>${k ? `<svg viewBox="0 0 24 24" aria-hidden="true">${k === 'ok' ? TICK : k === 'no' ? BANG : HALF}</svg>` : ''}</button>`;
  }).join('');
  return `<div class="fh"><h2>${monthName(m, { month: 'long', year: 'numeric' })}</h2><div class="tk-nav">${nav('mundur', shift(-1), m <= first.slice(0, 7), 'M15 5l-7 7 7 7', 'Bulan sebelumnya')}${nav('maju', shift(1), m >= t.slice(0, 7), 'M9 5l7 7-7 7', 'Bulan berikutnya')}</div></div>
    <div class="tk-w small mute" aria-hidden="true">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((x) => `<span>${x}</span>`).join('')}</div><div class="tk-g num">${'<i></i>'.repeat(lead)}${cells}</div>
    <p class="tk-key small mute"><span><i class="tk-ok"></i>Semua aman</span><span><i class="tk-no"></i>Bermasalah</span><span><i class="tk-part"></i>Sebagian</span></p>`;
}
function trendPage() {
  const back = '<a class="tk-back" href="#panduan/pagi"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Cek pagi</a>', T = checkStats(state.checks, today()), { log } = T;
  if (!log.length) return `${back}<div class="empty blank"><span class="ring" aria-hidden="true"><svg viewBox="0 0 24 24">${TREND}</svg></span><h2>Belum ada pengecekan</h2><p>Setelah Anda melakukan cek pagi, hasil tiap hari terkumpul di sini.</p><a class="btn" href="#panduan/pagi">Mulai cek pagi</a></div>`;
  if (!log.some((c) => c.date === calDay)) calDay = log.at(-1).date;
  calMonth ||= today().slice(0, 7);
  const found = log.reduce((a, c) => a + checkText(c).bad.length, 0), { delta } = T, tone = !delta ? '' : delta > 0 ? 'up' : 'dn';
  const say = delta == null ? '' : delta ? `${Math.abs(delta)} hari lebih ${delta > 0 ? 'sering' : 'jarang'} dari 7 hari sebelumnya` : 'Sama seperti 7 hari sebelumnya';
  const parts = Object.entries(T.parts).map(([k, xs]) => ({ k, xs, bad: xs.filter((x) => x.bad) })).sort((a, b) => b.xs.at(-1).bad - a.xs.at(-1).bad || b.bad.length - a.bad.length || MORNING.findIndex((x) => x.id === a.k) - MORNING.findIndex((x) => x.id === b.k));
  const hit = parts.filter((x) => x.bad.length), safe = parts.filter((x) => !x.bad.length);
  const partRow = ({ k, xs, bad }, i) => {
    let since = null; for (const x of [...xs].reverse()) { if (!x.bad) break; since = x.date; }
    return `<li style="--n:${i}"><div><b>${partName(k)}</b><span class="small num ${since ? 'tk-red' : 'mute'}">${since ? `Bermasalah sejak ${date(since)}` : `Sekarang aman, ${bad.length} kali bermasalah`}</span></div><span class="tk-s" aria-hidden="true">${xs.slice(-10).map((x) => `<i class="${x.bad ? 'tk-no' : 'tk-ok'}"></i>`).join('')}</span></li>`;
  };
  const rows = [...log].reverse(), shown = allChecks ? rows : rows.slice(0, 7), used = T.weeks.filter((w) => w.days).length > 1;
  const row = (c, n) => {
    const t = checkText(c), [d, m] = date(c.date).split(' '), k = checkKind(c);
    return `<li class="visit" style="--n:${Math.min(n, 10)}"><div class="when-b num" aria-hidden="true"><b>${d}</b>${m}</div><article><div class="hd"><div><h3>${t.title}</h3><p class="mute small num"><span class="sr">${date(c.date)}. </span>${new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${c.date}T00:00:00Z`))}, ${t.n} dari ${c.n} dicek</p></div><span class="tk-b tk-${k}" aria-hidden="true"><svg viewBox="0 0 24 24">${k === 'ok' ? TICK : k === 'no' ? BANG : HALF}</svg></span></div>
      ${t.bad.length ? `<ul class="tk-l">${t.bad.map((x) => `<li>${partName(x)}</li>`).join('')}</ul>` : ''}<div class="ft"><span></span><button class="link" data-act="tren-hapus" data-d="${c.date}" aria-label="Hapus cek ${date(c.date)}">Hapus</button></div></article></li>`;
  };
  return `${back}<div class="panel sum tk-top"><div><p class="lab">Dicek berturut-turut</p><p class="big num"><span data-count="${T.streak}">${T.streak}</span> hari</p><p class="when">${log.some((c) => c.date === today()) ? 'Hari ini sudah dicek' : 'Hari ini belum dicek'}</p>${say ? `<p class="tr-p num ${tone}">${say}</p>` : ''}</div>
    <dl class="num"><div><dt>Hari dicek</dt><dd>${T.days} dari ${T.of}</dd></div><div><dt>Terpanjang</dt><dd>${T.best} hari</dd></div><div><dt>Masalah ditemukan</dt><dd>${found}</dd></div></dl></div>
  <div class="bxs"><div class="tk-c"><section class="bx"><div id="tk-cal">${trendCal()}</div><p class="tk-rd num" id="tk-rd" aria-live="polite">${dayText(calDay)}</p></section></div>
    <div class="tk-c"><section class="bx"><h2>Tren tiap komponen</h2>${hit.length ? `<p class="small mute">Hasil sampai 10 pengecekan terakhir, terbaru di kanan.</p><ul class="tk-p">${hit.map(partRow).join('')}</ul>` : ''}
      ${safe.length ? `<div class="tk-f"><span class="tk-b tk-ok" aria-hidden="true"><svg viewBox="0 0 24 24">${TICK}</svg></span><p><b>${hit.length ? 'Lainnya selalu aman' : 'Belum pernah bermasalah'}</b><span class="small mute">${safe.map((x) => partName(x.k)).join(', ')}</span></p></div>` : ''}</section>
    ${used ? `<section class="bx"><h2>Hari dicek per minggu</h2><ul class="mb6 tk-m num">${T.weeks.map((w, i) => `<li style="--h:${w.days / 7};--n:${i}" class="${i === 7 ? 'now' : ''}"><span class="v">${w.days || ''}</span><i aria-hidden="true"></i><span class="mute"><span class="sr">Minggu mulai </span>${date(w.start).split(' ').slice(0, 2).join(' ')}</span></li>`).join('')}</ul></section>` : ''}</div></div>
  <section><h2>Riwayat pengecekan</h2><ol class="line">${shown.map(row).join('')}</ol>${rows.length > shown.length ? `<button class="btn more" data-act="tren-semua">Tampilkan semua ${rows.length} hari</button>` : ''}</section>`;
}
const GUIDES = { pagi: 'Cek pagi', ban: 'Kode ban', cairan: 'Cairan' };
// Hubungan tips dengan foto dan item jadwal, supaya panduan bisa menampilkan kondisi mobil ini.
const LINKS = { 'Oli Mesin': ['Oli Mesin', 's19', 's20'], 'Air Radiator / Coolant': ['Air Radiator', 's25'], 'Minyak Rem': ['Minyak Rem', 's8'], 'Oli Transmisi': ['Oli Transmisi', 's23', 's24'], 'Power Steering': ['', 's10'], 'Oli Kompresor AC': ['', 's16'] };
const AXIS = 80000;
function rangeRow([label, text]) {
  const m = /([\d.]+)(?: – ([\d.]+))? km/.exec(text), n = (x) => Number(x.replaceAll('.', '')) / AXIS * 100;
  const a = m && n(m[1]), b = m && (m[2] ? n(m[2]) : a);
  return `<div class="rg"><dt>${label}</dt><dd>${text}</dd>${m ? `<span class="tr" aria-hidden="true"><i class="${a === b ? 'pt' : ''}" style="left:${a}%;width:${b - a}%"></i></span>` : ''}</div>`;
}
function fluidCard(t, n) {
  const [photo, ...ids] = LINKS[t.name] || [''], photos = FLUIDS.find((f) => f.name === photo)?.photos || [];
  const mine = results().filter((r) => ids.includes(r.item.id) && r.status !== 'unset')[0], isKm = ([, x]) => / km/.test(x), km = t.rows.filter(isKm), rest = t.rows.filter((x) => !isKm(x)), [lab, val] = t.rows[0];
  return `<details name="tips" class="fl" style="--n:${n}" ${n ? '' : 'open'}><summary>${photos.length ? `<img src="${photos[0].src}" alt="" width="60" height="60">` : `<span class="th" aria-hidden="true">${icon(t.name === 'Air Wiper' ? 'cairan' : t.name === 'Power Steering' ? 'ban' : t.name)}</span>`}
    <span class="tt"><b>${t.name}</b><span class="mute num">${/^(Ganti|Cek)/.test(lab) ? '' : `${lab}: `}${val}</span></span></summary>
    <div class="in"><p>${t.use}</p>
    ${mine ? `<button class="mine" data-act="item" data-id="${mine.item.id}">${ring(mine)}<span><span class="small mute">Di mobil Anda</span><b class="left ${mine.status} num">${leftText(mine)}</b></span></button>` : ''}
    ${km.length ? `<dl class="rgs num">${km.map(rangeRow).join('')}</dl><p class="ax num" aria-hidden="true"><span>0</span><span>40.000</span><span>80.000 km</span></p>` : ''}
    ${rest.length ? `<dl class="rgs num">${rest.map(rangeRow).join('')}</dl>` : ''}
    <p class="warn">${t.warn}</p>
    ${photos.length ? `<div class="photos">${photos.map((p) => `<figure><button data-act="zoom" data-src="${p.src}" data-cap="${esc(p.cap)}" aria-label="Perbesar foto ${esc(p.cap)}"><img src="${p.src}" alt="" loading="lazy"></button><figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>` : ''}</div></details>`;
}
function guide(f) {
  const keys = Object.keys(GUIDES), tab = f === 'tren' ? 'pagi' : f;
  return `<div class="head"><h1>Panduan</h1><div class="seg" style="--i:${keys.indexOf(tab)}"><i class="ind" aria-hidden="true"></i>${keys.map((k) => `<a href="#panduan/${k}" ${k === tab ? 'aria-current="true"' : ''}>${GUIDES[k]}</a>`).join('')}</div></div>
  ${f === 'pagi' ? morningPage() : f === 'tren' ? trendPage() : f === 'ban' ? `<div class="panel tyre" id="tyre">${tireBox()}</div><p class="mute lead">Kode ini tercetak di dinding samping ban. Ketuk tiap bagian untuk melihat artinya.</p>`
    : `<p class="mute lead">Banyak mobil rusak bukan karena umur, tapi karena cairan jarang diganti. Cairan punya umur pakai, jadi jangan menunggu habis atau rusak.</p>
  <div class="fls">${[TIPS.slice(0, 4), TIPS.slice(4)].map((col, c) => `<div>${col.map((t, i) => fluidCard(t, c * 4 + i)).join('')}</div>`).join('')}</div>
  <p class="small mute lead">Sumber: <a href="${TIPS_SOURCE}" target="_blank" rel="noopener">Komunitas Honda Brio Club Indonesia</a>. Selalu utamakan buku manual mobil Anda.</p>`}`;
}

/* ---------- navigasi ---------- */
const NAV = [['beranda', 'Beranda', '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'], ['jadwal', 'Jadwal', '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'],
  ['bbm', 'BBM', PUMP], ['riwayat', 'Riwayat', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'], ['panduan', 'Panduan', '<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>']];
const SUBS = { jadwal: FILTERS, panduan: { ...GUIDES, tren: '' } };
function route() {
  const [a, b = ''] = location.hash.slice(1).split('/'), p = NAV.some((n) => n[0] === a) ? a : 'beranda', subs = SUBS[p] || {};
  return { p, f: Object.hasOwn(subs, b) || (p === 'jadwal' && isMonth(b)) ? b : Object.keys(subs)[0] || '' };
}
$('#nav').innerHTML = `<i class="ind" aria-hidden="true"></i>${NAV.map(([k, l, i]) => `<a href="#${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${l}</a>`).join('')}`;
const PAGES = { beranda: home, jadwal: () => schedule(route().f), bbm: fuelPage, riwayat: historyPage, panduan: () => guide(route().f) };
const pos = (p) => NAV.findIndex((n) => n[0] === p);
let page = route().p, filter = route().f;

/* ---------- animasi ---------- */
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dash = { p: 0, odo: null };

function render(enter = false) {
  const { p } = route(), main = $('#main');
  $('#nav').style.setProperty('--i', pos(p));
  $('#nav').querySelectorAll('a').forEach((a, i) => (i === pos(p) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  main.innerHTML = PAGES[p]();
  main.classList.toggle('enter', enter);
  if (p === 'beranda') animateHome(enter);
  if (p === 'bbm') mountSpbu($('#spbu-slot'));
  if ((p === 'bbm' || (p === 'panduan' && filter === 'tren')) && enter && !calm()) countAll();
}

/** Jarum menyapu penuh saat masuk, seperti kontak mobil dinyalakan; sesudah itu hanya bergerak dari nilai lama. */
function animateHome(enter) {
  const val = $('.val'), p = Number(val?.style.getPropertyValue('--p') || 0), from = enter ? 0 : dash.p;
  const odo = [...document.querySelectorAll('.roll')], now = odo.map((e) => e.dataset.d).join(''), old = enter || !dash.odo ? '' : dash.odo;
  dash.p = p; dash.odo = now;
  if (calm()) return;
  if (enter || p !== from) {
    const stops = enter ? [0, 100, p] : [from, p], o = { duration: enter ? 1500 : 800, easing: 'ease-in-out' };
    $('.needle').animate(stops.map((v) => ({ transform: `rotate(${ang(v)}deg)` })), o);
    val?.animate(stops.map((v) => ({ strokeDashoffset: 100 - v })), o);
  }
  odo.forEach((e, i) => {
    const a = Number(old.padStart(odo.length, '0').at(i - odo.length)), b = Number(e.dataset.d);
    if (a !== b) e.animate([{ transform: `translateY(${-a * 10}%)` }, { transform: `translateY(${-b * 10}%)` }], { duration: 700 + (odo.length - i) * 110, easing: EASE });
  });
  if (enter) countAll();
}
const countAll = () => document.querySelectorAll('[data-count]').forEach((e) => countUp(e, Number(e.dataset.count)));
const COUNT = { km: (v) => nf1.format(v), lit: (v) => nf2.format(v), rp: (v) => num(Math.round(v)) };
function countUp(e, to, t0 = performance.now(), ms = 1100) {
  if (!to) return;
  const step = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0) / ms));
    const v = to * (1 - (1 - k) ** 3);
    e.textContent = (COUNT[e.dataset.f] || Math.round)(v);
    if (k < 1 && e.isConnected) requestAnimationFrame(step);
  };
  e.textContent = 0; requestAnimationFrame(step);
}

/** Perpindahan halaman memakai View Transitions bila ada; selain itu cukup animasi masuk CSS. */
function navigate() {
  const { p, f } = route(), moved = p !== page;
  if (!moved && f === filter) return;
  document.documentElement.dataset.go = moved ? (pos(p) > pos(page) ? 'maju' : 'mundur') : 'saring';
  const chips = $('.chips')?.scrollLeft || 0, seg = moved ? null : $('.seg')?.style.getPropertyValue('--i');
  const deep = f === 'tren' || filter === 'tren';
  page = p; filter = f;
  const swap = () => {
    if (moved) query = '';
    render(moved || p === 'panduan');
    if (deep) { scrollTo(0, 0); calMonth = calDay = null; allChecks = false; }
    if (moved) { scrollTo(0, 0); $('#main').focus({ preventScroll: true }); }
    else if (seg != null && $('.seg')) {
      const i = $('.seg .ind'); $('.seg [aria-current]').focus({ preventScroll: true });
      if (!calm()) i.animate([{ transform: `translateX(${seg * 100}%)` }, { transform: `translateX(${$('.seg').style.getPropertyValue('--i') * 100}%)` }], { duration: 450, easing: EASE });
    } else if ($('.chips')) { $('.chips').scrollLeft = chips; const c = $('.chips [aria-current]') || $('.mon[aria-current]'); if (!c) return; c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  if (!document.startViewTransition || calm()) return swap();
  transit(swap, !moved && p === 'jadwal');
}
/** Jalankan view transition. glide: tiap kartu jadwal meluncur dari posisi lama ke posisi barunya. */
function transit(swap, glide) {
  const tag = () => document.querySelectorAll('[data-card]').forEach((e) => {
    const b = e.getBoundingClientRect();
    if (b.bottom > 0 && b.top < innerHeight) { e.style.viewTransitionName = `kartu-${e.dataset.card}`; e.style.viewTransitionClass = 'kartu'; }
  });
  const untag = () => document.querySelectorAll('[data-card]').forEach((e) => { e.style.viewTransitionName = ''; });
  if (glide) tag();
  const vt = document.startViewTransition(() => { swap(); if (glide) tag(); });
  running = vt;
  vt.ready.catch(() => {});
  vt.finished.catch(() => {}).finally(() => { if (running === vt) { running = null; untag(); } });
}
addEventListener('hashchange', () => { if (!acceptLink()) navigate(); });
// Selama transisi, sentuhan ditangkap lapisan transisi. Teruskan ke tombol di bawahnya supaya tidak ada ketukan yang hilang.
let running = null, dropped = false;
addEventListener('pointerdown', (e) => { dropped = !!running && e.target === document.documentElement; if (dropped) running.skipTransition(); }, true);
addEventListener('click', (e) => { if (dropped && e.target === document.documentElement) { dropped = false; document.elementFromPoint(e.clientX, e.clientY)?.closest('a,button,summary,input,label')?.click(); } }, true);

/* ---------- dialog ---------- */
const dlg = $('#dlg'), askDlg = $('#ask');
let onSubmit = null, dirty = false;
const badge = (svg, cls = '') => `<span class="bdg ${cls}" aria-hidden="true"><svg viewBox="0 0 24 24">${svg}</svg></span>`;
const PATHS = { look: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>', car: '<path d="M4 16v-3.5l2-5A2 2 0 0 1 7.9 6h8.2A2 2 0 0 1 18 7.5l2 5V16zM4 12.5h16M6 16v2M18 16v2M7.5 14.3h.1M16.5 14.3h.1"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  cloud: '<path d="M7 18.5a4.2 4.2 0 0 1-.4-8.4 5.6 5.6 0 0 1 10.9 1.2A3.7 3.7 0 0 1 17 18.5z"/>', file: '<path d="M12 4v10M8 10.5l4 4 4-4M5 19.5h14"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>', odo: '<path d="M5 17a8.5 8.5 0 1 1 14 0M12 13.5l3.5-4"/>', plus: '<path d="M12 5v14M5 12h14"/>', warn: '<path d="M12 4l9 15.5H3zM12 10v4M12 16.7v.1"/>', ask: '<path d="M9 9.5a3 3 0 1 1 4.3 2.7c-.9.4-1.3 1-1.3 2M12 17.5v.1"/>' };
function open(title, body, foot, submit, { cls = '', lead = '', sub = '' } = {}) {
  onSubmit = submit; dirty = false; dlg.className = cls; dlg.style.transform = '';
  dlg.innerHTML = `<form novalidate><div class="dh"><i class="grab" aria-hidden="true"></i>${lead}<div class="dt"><h2 id="dlg-title">${esc(title)}</h2>${sub ? `<p class="mute small num">${sub}</p>` : ''}</div><button type="button" class="iconbtn x" data-act="close" aria-label="Tutup"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button></div><div class="db">${body}<p class="err" role="alert"></p></div>${foot ? `<div class="df">${foot}</div>` : ''}</form>`;
  if (!dlg.open) dlg.showModal();
}
const fail = (m) => {
  const e = $('.err', dlg); e.textContent = m; e.scrollIntoView({ block: 'nearest' });
  if (!calm()) $('.df', dlg)?.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340, easing: 'ease-out' });
};
/** Pengganti confirm() bawaan browser. */
let answer = null;
function ask(title, text, yes, danger = true) {
  answer?.(false);
  askDlg.innerHTML = `${badge(danger ? PATHS.warn : PATHS.ask, danger ? 'red' : '')}<h2 id="ask-title">${esc(title)}</h2><p id="ask-text">${esc(text)}</p><div class="ab"><button class="btn" data-act="ask-no">Batal</button><button class="btn ${danger ? 'red' : 'pri'}" data-act="ask-yes">${esc(yes)}</button></div>`;
  if (!askDlg.open) askDlg.showModal();
  return new Promise((ok) => { answer = ok; });
}
function reply(v) { const f = answer; answer = null; askDlg.close(); f?.(v); }
askDlg.addEventListener('cancel', (e) => { e.preventDefault(); reply(false); });
askDlg.addEventListener('click', (e) => { if (e.target === askDlg) reply(false); });

/** Tutup lewat X, Esc, ketuk latar, atau geser ke bawah. Isian yang belum disimpan ditanyakan dulu. */
async function dismiss() {
  if (dirty && !(await ask('Buang isian ini?', 'Perubahan yang belum disimpan akan hilang.', 'Buang'))) { dlg.style.transform = ''; return; }
  dirty = false; dlg.style.transform = ''; dlg.close();
}
dlg.addEventListener('submit', (e) => { e.preventDefault(); onSubmit?.(new FormData(e.target)); });
dlg.addEventListener('cancel', (e) => { e.preventDefault(); dismiss(); });
let downOut = false, drag = null;
dlg.addEventListener('pointerdown', (e) => {
  downOut = e.target === dlg;
  if (e.target.closest('.dh') && !e.target.closest('button') && innerWidth < 760) { drag = { y: e.clientY, t: e.timeStamp, d: 0 }; e.target.closest('.dh').setPointerCapture(e.pointerId); dlg.classList.add('drag'); }
});
dlg.addEventListener('pointermove', (e) => { if (drag) { drag.d = Math.max(0, e.clientY - drag.y); dlg.style.transform = `translateY(${drag.d}px)`; } });
const drop = (e) => {
  if (!drag) return;
  const { d, t } = drag; drag = null; dlg.classList.remove('drag');
  if (e.type === 'pointerup' && (d > 130 || (d > 30 && d / (e.timeStamp - t) > 0.6))) dismiss(); else dlg.style.transform = '';
};
dlg.addEventListener('pointerup', drop); dlg.addEventListener('pointercancel', drop);
dlg.addEventListener('click', (e) => { if (e.target === dlg && downOut) dismiss(); });
dlg.addEventListener('input', (e) => { if (e.target.name) dirty = true; });
const field = (label, name, value = '', attr = '') => `<label class="f">${label}<input name="${name}" value="${esc(value)}" autocomplete="off" ${attr}></label>`;
const numField = (label, name, v, unit = '', attr = '') => `<label class="f">${label}<span class="un-in ${unit === 'Rp' ? 'pre' : ''}"><input name="${name}" value="${v == null ? '' : num(v)}" autocomplete="off" inputmode="numeric" data-num ${attr}>${unit ? `<span aria-hidden="true">${unit}</span>` : ''}</span></label>`;
const toggle = (name, on, text, sub) => `<label class="sw"><span><b>${text}</b><span class="mute small">${sub}</span></span><input type="checkbox" role="switch" name="${name}" ${on ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
const block = (icon, title, body) => `<section class="bk"><h3>${badge(icon)}${title}</h3>${body}</section>`;
const getNum = (fd, k) => { const d = String(fd.get(k) || '').replace(/\D/g, ''); return d ? Number(d) : null; };
const getStr = (fd, k) => String(fd.get(k) || '').trim();
const SAVE = '<button class="btn pri save">Simpan</button>';
const yesterday = () => addDays(today(), -1);

function logDialog(id, rec, ids = id ? [id] : []) {
  const chosen = new Set(rec ? rec.items : ids);
  const rs = [...results()].sort((a, b) => chosen.has(b.item.id) - chosen.has(a.item.id));
  const seen = new Set(rs.map((r) => r.item.id));
  const extra = (rec?.items || ids).filter((x) => !seen.has(x)).map((x) => ({ id: x, name: state.items.find((i) => i.id === x)?.name || rec?.names[x] || 'Perawatan terhapus' }));
  const opt = (i, r) => `<li><label class="ck"><input type="checkbox" name="items" value="${i.id}" ${chosen.has(i.id) ? 'checked' : ''}><span class="ic" aria-hidden="true">${icon(i.name)}</span><span class="nm">${esc(i.name)}${r && r.status !== 'unset' ? `<span class="left ${r.status} num">${leftText(r)}</span>` : ''}</span><svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" pathLength="1"/></svg></label></li>`;
  const places = [...new Set(state.history.map((h) => h.place).filter(Boolean))];
  open(rec ? 'Ubah catatan servis' : 'Catat servis', `
    <div role="group" aria-labelledby="pl"><div class="ph2"><h3 id="pl">Perawatan yang dikerjakan</h3><span class="cn num" id="cn" aria-live="polite"></span></div>
      <label class="find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input type="search" id="pq" placeholder="Cari perawatan" aria-label="Cari perawatan"></label>
      <ul class="pick">${extra.map((i) => opt(i)).join('')}${rs.map((r) => opt(r.item, r)).join('')}</ul></div>
    <div class="two"><div>${field('Tanggal', 'date', rec?.date || today(), `type="date" max="${today()}"`)}<div class="qd"><button type="button" data-act="qdate" data-d="${today()}">Hari ini</button><button type="button" data-act="qdate" data-d="${yesterday()}">Kemarin</button></div></div>
      ${numField('Kilometer saat servis', 'km', rec ? rec.km : state.car.odo, 'km')}</div>
    <div class="two">${numField('Biaya', 'cost', rec?.cost, 'Rp')}${field('Bengkel', 'place', rec?.place, 'maxlength="120" list="places"')}</div><datalist id="places">${places.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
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
  }, { lead: badge(WRENCH), sub: rec ? date(rec.date) : 'Jadwal berikutnya dihitung otomatis' });
  countPicked(); markDate();
}

const markDate = () => dlg.querySelectorAll('[data-act=qdate]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === $('[name=date]', dlg).value));
function countPicked() {
  const n = dlg.querySelectorAll('[name=items]:checked').length, c = $('#cn'); if (!c) return;
  c.textContent = n ? `${n} dipilih` : 'Belum dipilih'; c.classList.toggle('on', n > 0);
  $('.save', dlg).textContent = n > 1 ? `Simpan ${n} perawatan` : 'Simpan';
}

function itemDialog(id) {
  const i = state.items.find((x) => x.id === id), last = i && lastService(i, state.history), r = i && evaluate(i, state, today());
  const form = `${field('Nama perawatan', 'name', i?.name, 'maxlength="120"')}
    <div class="two">${numField('Interval jarak', 'km', i?.km, 'km')}${numField('Interval waktu', 'days', i?.days, 'hari')}</div>
    <div class="two">${field('Tanggal servis awal', 'baseDate', i?.baseDate, `type="date" max="${today()}"`)}${numField('Km servis awal', 'baseKm', i?.baseKm, 'km')}</div>
    <p class="small mute">Servis awal dipakai sampai ada catatan yang lebih baru di Riwayat.</p>
    ${field('Keterangan', 'note', i?.note, 'maxlength="300"')}
    ${toggle('active', !i || i.active, 'Berlaku untuk mobil saya', 'Matikan jika mobil Anda tidak memerlukannya')}`;
  const past = i ? state.history.filter((h) => h.items.includes(i.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3) : [];
  const { warnDays, warnKm } = state.settings;
  const facts = i ? [['Servis terakhir', last ? [last.date && date(last.date), last.km != null && `${num(last.km)} km`].filter(Boolean).join(', ') : 'Belum dicatat'], ['Jatuh tempo', dueText(r) || 'Belum bisa dihitung'], i.note && ['Keterangan', esc(i.note)]].filter(Boolean) : [];
  open(i ? i.name : 'Tambah perawatan', i ? `
    <div class="bk">${r.status === 'unset' ? '<p class="mute">Catat servis terakhirnya supaya sisa waktu dan jarak mulai dihitung.</p>' : `<div class="mts num">${r.daysLeft != null ? meter('Waktu', r.daysLeft, i.days, warnDays, 'hari') : ''}${r.kmLeft != null ? meter('Jarak', r.kmLeft, i.km, warnKm, 'km') : ''}</div>`}
      <dl class="fx num">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      ${i.km && last && last.km == null ? '<p class="small mute">Batas kilometer belum dihitung karena kilometer servis terakhir belum dicatat.</p>' : ''}</div>
    ${past.length ? `<div class="bk"><h3>Riwayat perawatan ini</h3><ul class="ps num">${past.map((h) => `<li><b>${date(h.date)}</b><span class="mute">${[h.km != null && `${num(h.km)} km`, h.cost != null && `Rp${num(h.cost)}`, esc(h.place)].filter(Boolean).join(', ')}</span></li>`).join('')}</ul></div>` : ''}
    <details class="ed"><summary>Ubah jadwal perawatan ini</summary><div class="in">${form}${/^s\d+$/.test(i.id) ? '' : `<button type="button" class="btn bad" data-act="del-item" data-id="${i.id}">Hapus perawatan ini</button>`}</div></details>` : form,
  `${i ? `<button type="button" class="btn pri log" data-act="log" data-id="${i.id}">Catat servis</button>` : ''}${SAVE}`, (fd) => {
    const name = getStr(fd, 'name'), km = getNum(fd, 'km') || null, days = getNum(fd, 'days') || null, bd = getStr(fd, 'baseDate');
    if (!name) return fail('Isi nama perawatan.');
    if (!km && !days) return fail('Isi interval jarak atau interval waktu.');
    if (days > 36500) return fail('Interval waktu terlalu besar.');
    if (bd && (!isDate(bd) || diffDays(bd, today()) > 0)) return fail('Tanggal servis awal tidak valid.');
    const same = i && i.km === km && i.days === days;
    const next = { id: i?.id || uid(), name, km, days, kmLabel: same ? i.kmLabel : '', note: getStr(fd, 'note'), baseDate: bd || null, baseKm: getNum(fd, 'baseKm'), active: fd.has('active') };
    const cur = i && state.items.find((x) => x.id === i.id); // sinkronisasi bisa mengganti data selama dialog terbuka
    if (cur) Object.assign(cur, next); else state.items.push(next);
    dlg.close(); save('Perawatan tersimpan.');
  }, i ? { lead: ring(r), sub: esc(every(i)) } : { lead: badge(PATHS.plus), sub: 'Isi interval jarak, waktu, atau keduanya' });
}

/* Pilihan tampilan, hanya untuk perangkat ini. Gambar kecilnya meniru layar aplikasi. */
const mini = (dark, clip = '') => { const [bg, card, ln] = dark ? ['#0b1017', '#1f2a37', '#66768a'] : ['#e8edf2', '#fff', '#a9b5c1']; return `<g ${clip}><path fill="${bg}" d="M0 0h88v56H0z"/><rect x="8" y="8" width="72" height="18" rx="5" fill="#2350c4"/><rect x="8" y="31" width="72" height="17" rx="5" fill="${card}"/><path fill="${ln}" d="M14 37h34v2H14zM14 42h22v2H14z"/></g>`; };
const THEMES = [['auto', 'Otomatis', `${mini(false)}${mini(true, 'style="clip-path:polygon(60% 0,100% 0,100% 100%,40% 100%)"')}`], ['terang', 'Terang', mini(false)], ['gelap', 'Gelap', mini(true)]];
const themeHint = (t) => (t === 'auto' ? 'Mengikuti mode gelap atau terang di perangkat ini.' : `Selalu ${t} di perangkat ini.`);
function pickTheme(t, x, y) {
  const root = document.documentElement, was = root.hasAttribute('data-gelap'), dark = t === 'gelap' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const swap = () => { window.tema(t); document.querySelectorAll('.tm button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === t)); const h = $('#tm-h'); if (h) h.textContent = themeHint(t); };
  if (was === dark || !document.startViewTransition || calm()) return swap();
  // Tampilan baru membuka sebagai lingkaran dari tombol yang diketuk.
  root.dataset.go = 'tema'; transit(swap);
  running.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] }, { duration: 550, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
}
function settingsDialog() {
  const now = window.tema();
  const { car, settings: s } = state;
  open('Pengaturan', `
    ${block(PATHS.car, 'Mobil', `<div class="two">${field('Nama mobil', 'name', car.name, 'maxlength="60"')}${field('Nomor polisi', 'plate', car.plate, 'maxlength="15" autocapitalize="characters"')}</div>${numField('Odometer sekarang', 'odo', car.odo, 'km')}`)}
    ${block(PATHS.look, 'Tampilan', `<div class="tm" role="group" aria-label="Mode tampilan">${THEMES.map(([k, l, g]) => `<button type="button" data-act="tema" data-t="${k}" aria-pressed="${k === now}"><svg viewBox="0 0 88 56" aria-hidden="true">${g}</svg>${l}</button>`).join('')}</div><p class="mute small" id="tm-h" aria-live="polite">${themeHint(now)}</p>`)}
    ${block(PATHS.bell, 'Tandai "Segera" saat tersisa', `<div class="two">${numField('Waktu', 'warnDays', s.warnDays, 'hari')}${numField('Jarak', 'warnKm', s.warnKm, 'km')}</div>`)}
    ${block(PATHS.cloud, 'Google Sheet', `<p class="mute small">${sync.cfg ? 'Tersambung. Data tersimpan di browser ini dan di Google Sheet Anda.' : 'Belum tersambung. Data tersimpan hanya di browser ini.'}</p><button type="button" class="btn" data-act="sync">${sync.cfg ? 'Lihat sinkronisasi' : 'Sambungkan ke Google Sheet'}</button>`)}
    ${block(PATHS.file, 'Cadangan', '<p class="mute small">Simpan salinan semua data sebagai file, atau pulihkan dari file.</p><div class="two"><button type="button" class="btn" data-act="backup">Unduh</button><button type="button" class="btn" data-act="restore">Pulihkan</button></div><button type="button" class="link bad" data-act="reset">Kembali ke data awal</button>')}`,
  SAVE, (fd) => {
    Object.assign(state.car, { name: getStr(fd, 'name') || 'Mobil Saya', plate: getStr(fd, 'plate').toUpperCase(), odo: getNum(fd, 'odo') });
    Object.assign(state.settings, { warnDays: getNum(fd, 'warnDays') ?? 30, warnKm: getNum(fd, 'warnKm') ?? 1000 });
    dlg.close(); save('Pengaturan tersimpan.');
  }, { lead: badge(PATHS.gear) });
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
      if (!(await ask('Pulihkan cadangan ini?', `Semua data sekarang diganti dengan isi cadangan: ${next.items.length} perawatan, ${next.history.length} catatan servis, dan ${next.fuel.length} pengisian BBM.`, 'Pulihkan'))) return;
      state = next; dlg.close(); save('Cadangan dipulihkan.');
    } catch { fail('File ini bukan cadangan Servisku yang valid.'); }
  };
  i.click();
}

/* ---------- sinkronisasi Google Sheet ---------- */
const SYNC_KEY = 'servisku.sync';
function loadCfg() { try { const c = JSON.parse(localStorage.getItem(SYNC_KEY)); return c && validUrl(c.url) && validCode(c.kode) ? c : null; } catch { return null; } }
const sync = { cfg: loadCfg(), busy: false, again: false, error: '', at: null, timer: 0 };
function setCfg(c) {
  sync.cfg = c; sync.error = ''; sync.at = null;
  try { if (c) localStorage.setItem(SYNC_KEY, JSON.stringify(c)); else localStorage.removeItem(SYNC_KEY); } catch { toast('Sambungan tidak bisa disimpan di browser ini.'); }
  showSync();
}
const holds = () => `${state.history.length} catatan servis, ${state.fuel.length} pengisian BBM, dan ${state.checks.length} hari cek pagi`;
/** Baris status di halaman BBM dan Riwayat: apakah catatan di perangkat ini sudah sampai ke Sheet. */
const where = () => `<button class="wh ${!sync.cfg ? '' : sync.error ? 'er' : sync.at && !sync.busy && !sync.wait ? 'ok' : ''}" data-act="sync"><svg viewBox="0 0 24 24" aria-hidden="true">${PATHS.cloud}</svg><span>${!sync.cfg ? 'Hanya tersimpan di perangkat ini. Sambungkan ke Google Sheet' : sync.error ? 'Belum terkirim ke Google Sheet. Lihat masalahnya' : sync.at && !sync.busy && !sync.wait ? 'Sudah sama dengan Google Sheet' : 'Mengirim ke Google Sheet'}</span></button>`;
const syncText = () => (sync.busy ? 'Sedang menyinkronkan' : sync.error ? sync.error : sync.at ? `Sinkron terakhir pukul ${sync.at.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : 'Belum disinkronkan');
function showSync() {
  const b = $('#sync'); b.hidden = !sync.cfg;
  b.dataset.s = sync.busy ? 'busy' : sync.error ? 'err' : sync.at ? 'ok' : '';
  b.setAttribute('aria-label', `Google Sheet: ${syncText()}`);
  const w = $('.wh'); if (w) w.outerHTML = where();
  const t = $('#sync-state'); if (t) { t.textContent = syncText(); t.classList.toggle('bad', !sync.busy && !!sync.error); $('#sync-up').hidden = !(sync.ver < 3); }
}
function syncSoon(ms = 1200) { if (!sync.cfg) return; clearTimeout(sync.timer); sync.timer = setTimeout(runSync, ms); }
function applyRemote(next) {
  if (canonical(next) === canonical(state)) return;
  state = next; write();
  // Jangan ganggu orang yang sedang mengetik di kotak pencarian.
  if (document.activeElement?.id === 'q') $('#rows').innerHTML = scheduleRows(route().f); else render();
}
async function runSync() {
  if (!sync.cfg) return false;
  if (sync.busy) { sync.again = true; return false; }
  clearTimeout(sync.timer);
  const cfg = sync.cfg;
  sync.busy = true; sync.wait = false; showSync();
  try {
    const ver = await syncOnce(cfg, () => state, (n) => { if (sync.cfg === cfg) applyRemote(n); }, (s) => sheetViews(s, today(), MORNING));
    if (sync.cfg === cfg) { sync.error = ''; sync.at = new Date(); sync.ver = ver; }
  } catch (e) { if (sync.cfg === cfg) sync.error = e.message; }
  sync.busy = false; showSync();
  if (sync.again) { sync.again = false; syncSoon(0); }
  return sync.cfg === cfg && !sync.error;
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); } catch { fail('Browser menolak menyalin. Coba lagi, atau buka di browser lain.'); }
}
function syncDialog() {
  if (sync.cfg) {
    open('Google Sheet', `<div><p id="sync-state" class="left"></p><p class="mute small num">Di perangkat ini: ${holds()}.</p></div>
      <p>Setiap perubahan otomatis dikirim ke Google Sheet Anda. Data dari perangkat lain diambil saat aplikasi dibuka.</p>
      <button type="button" class="btn pri" data-act="sync-now">Sinkronkan sekarang</button>
      <div><h3>Sambungkan perangkat lain</h3><p class="mute small">Salin tautan ini lalu buka di HP atau laptop Anda yang lain. Tautan berisi kode rahasia, jadi jangan bagikan ke orang lain.</p>
      <button type="button" class="btn" style="margin-top:10px" data-act="sync-link">Salin tautan sambungan</button></div>
      <div id="sync-up" hidden><h3>Tampilkan cek pagi sebagai tab di Sheet</h3><p class="mute small">Hasil cek pagi sudah ikut tersinkron. Supaya juga tampil di tab "Servisku Cek Pagi", perbarui skripnya sekali: buka Ekstensi &gt; Apps Script, ganti seluruh isi editor dengan skrip ini, lalu simpan. Setelah itu buka Terapkan &gt; Kelola deployment, klik ikon pensil, pilih Versi baru, lalu Terapkan. URL dan kode rahasia tetap sama.</p>
      <button type="button" class="btn" style="margin-top:10px" data-act="copy-script">Salin skrip terbaru</button></div>
      <button type="button" class="btn bad" data-act="sync-off">Putuskan sambungan</button>`, '', null, { lead: badge(PATHS.cloud) });
    return showSync();
  }
  open('Sambungkan ke Google Sheet', `<p class="num">Di perangkat ini ada ${holds()} yang belum tersambung ke Google Sheet. Setelah disambungkan, semuanya digabung otomatis.</p>
    <p>Sudah pernah menyambungkan perangkat lain? Langsung isi langkah 5 dengan URL dan kode yang sama. Kalau belum, paling mudah dikerjakan lewat laptop.</p>
    <ol class="steps">
      <li><b>Batasi akses Sheet.</b> Di Google Sheet, buka Bagikan lalu ubah akses umum menjadi Dibatasi. Jika tidak, siapa pun yang punya tautan Sheet bisa melihat biaya dan nomor polisi Anda.</li>
      <li><b>Buka Ekstensi &gt; Apps Script</b> di Sheet itu. Hapus isi editor, tempel skrip ini, lalu simpan.<br><button type="button" class="btn" data-act="copy-script">Salin skrip</button></li>
      <li><b>Pilih fungsi pasang, lalu klik Jalankan.</b> Izinkan akses. Bila muncul peringatan aplikasi belum diverifikasi, pilih Lanjutan lalu buka proyeknya; skrip ini milik Anda sendiri. Salin kode rahasia dari Log eksekusi.</li>
      <li><b>Klik Terapkan &gt; Deployment baru</b>, pilih jenis Aplikasi web. Jalankan sebagai: Saya. Yang memiliki akses: Siapa saja. Salin URL aplikasi web.</li>
      <li><b>Isi keduanya di sini.</b></li></ol>
    ${field('URL aplikasi web', 'url', '', 'type="url" placeholder="https://script.google.com/macros/s/.../exec"')}
    ${field('Kode rahasia', 'kode', '', 'autocapitalize="off" spellcheck="false"')}`,
  '<button class="btn pri">Sambungkan</button>', async (fd) => {
    const cfg = { url: getStr(fd, 'url'), kode: getStr(fd, 'kode').toLowerCase() };
    if (!validUrl(cfg.url)) return fail('URL harus diawali https://script.google.com dan diakhiri /exec.');
    if (!validCode(cfg.kode)) return fail('Kode rahasia terdiri dari 32 huruf dan angka.');
    connect(cfg);
  }, { lead: badge(PATHS.cloud), sub: 'Cukup sekali, sekitar 5 menit' });
}
async function connect(cfg) {
  const b = $('.df .btn', dlg); if (b) { b.disabled = true; b.textContent = 'Menyambungkan…'; }
  setCfg(cfg);
  if (await runSync()) { if (dlg.open) dlg.close(); return toast('Tersambung ke Google Sheet.'); }
  const m = sync.error; setCfg(null);
  if (b?.isConnected) { b.disabled = false; b.textContent = 'Sambungkan'; fail(m); } else toast(m);
}
/** Tautan sambungan dari perangkat lain. Selalu minta persetujuan karena data akan dikirim ke alamat itu. */
function acceptLink() {
  const cfg = readLink(location.hash);
  if (!location.hash.startsWith('#sambung=')) return false;
  history.replaceState(null, '', location.pathname);
  if (!cfg) toast('Tautan sambungan tidak valid.');
  else ask('Sambungkan perangkat ini?', 'Data servis di perangkat ini akan digabung dan dikirim ke Google Sheet dari tautan. Lanjutkan hanya jika tautan ini Anda buat sendiri.', 'Sambungkan', false).then((ok) => { if (ok) connect(cfg); });
  return true;
}

const ACT = {
  close: dismiss, 'ask-yes': () => reply(true), 'ask-no': () => reply(false),
  qdate: (d) => { $('[name=date]', dlg).value = d.d; dirty = true; markDate(); preview(); },
  log: (d) => logDialog(d.id, undefined, d.ids?.split(' ')),
  lamp: (d) => {
    const rs = lampItems(d.i), [name, , ic] = LAMPS[d.i], st = rs[0]?.status || 'unset';
    open(name, rs.length ? list(rs) : '<p class="mute">Tidak ada perawatan aktif di kelompok ini.</p>', '', null, { lead: `<span class="bdg st ${st}" aria-hidden="true">${icon(ic)}</span>`, sub: rs.length ? `${rs.length} perawatan, ${LABEL[st].toLowerCase()}` : '' });
  },
  'edit-log': (d) => logDialog(null, state.history.find((h) => h.id === d.id)),
  'del-log': async (d) => { if (await ask('Hapus catatan servis ini?', 'Jadwal berikutnya akan dihitung ulang tanpa catatan ini.', 'Hapus')) { state.history = state.history.filter((h) => h.id !== d.id); dlg.close(); save('Catatan dihapus.'); } },
  item: (d) => itemDialog(d.id), add: () => itemDialog(),
  'del-item': async (d) => { if (await ask('Hapus perawatan ini?', 'Perawatan ini hilang dari jadwal. Catatan servisnya tetap ada di Riwayat.', 'Hapus')) { state.items = state.items.filter((i) => i.id !== d.id); dlg.close(); save('Perawatan dihapus.'); } },
  spbu: () => openSpbu(), 'spbu-pin': (d) => pickSpbu(Number(d.i)), 'spbu-all': () => allSpbu(),
  fuel: () => fuelDialog(), 'edit-fuel': (d) => fuelDialog(state.fuel.find((f) => f.id === d.id)), 'fuel-pt': (d) => pickFuel(d.id),
  'del-fuel': async (d) => { if (await ask('Hapus pengisian ini?', 'Km per liter akan dihitung ulang tanpa catatan ini.', 'Hapus')) { state.fuel = others(d.id); dlg.close(); save('Pengisian dihapus.'); } },
  pagi: (d) => markMorning(d.id, d.v),
  'pagi-reset': async () => { if (await ask('Ulangi cek hari ini?', 'Semua tanda pada cek pagi hari ini dihapus. Hari lain tidak berubah.', 'Ulangi')) { keepMorning({ ...morning(), v: {} }); render(); } },
  'tren-bulan': (d) => { calMonth = d.m; const c = $('#tk-cal'); c.innerHTML = trendCal(); ($(`[data-k="${d.k}"]:not([disabled])`, c) || $('[data-k]:not([disabled])', c))?.focus(); if (!calm()) $('.tk-g', c).animate([{ opacity: 0, transform: `translateX(${d.k === 'maju' ? 24 : -24}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE }); },
  'tren-hari': (d) => { calDay = d.d; $('#tk-rd').innerHTML = dayText(d.d); document.querySelectorAll('.tk-g button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === d.d)); },
  'tren-semua': () => { allChecks = true; const y = scrollY; render(); scrollTo(0, y); },
  'tren-hapus': async (d) => { if (await ask(`Hapus cek ${date(d.d)}?`, 'Tren akan dihitung ulang tanpa hari itu.', 'Hapus')) { state.checks = state.checks.filter((c) => c.date !== d.d); save('Catatan cek dihapus.'); } },
  'pagi-skip': (d) => { const m = morning(); m.skip = m.skip.includes(d.id) ? m.skip.filter((x) => x !== d.id) : [...m.skip, d.id]; m.list = MORNING.filter((x) => !(x.opt && m.skip.includes(x.id))); delete m.v[d.id]; keepMorning(m); render(); },
  settings: settingsDialog,
  tema: (d) => { const b = $(`.tm [data-t=${d.t}]`).getBoundingClientRect(); pickTheme(d.t, b.x + b.width / 2, b.y + b.height / 2); },
  odo: () => open('Perbarui odometer', numField('Angka odometer sekarang', 'odo', state.car.odo, 'km', 'autofocus class="huge"'), SAVE, (fd) => {
    const v = getNum(fd, 'odo'); if (v == null) return fail('Isi angka odometer.');
    state.car.odo = v; dlg.close(); save('Odometer diperbarui.');
  }, { lead: badge(PATHS.odo), sub: 'Dipakai untuk menghitung sisa jarak' }),
  ics: () => {
    const rs = results().filter((r) => r.dueDate);
    if (!rs.length) return toast('Belum ada jadwal bertanggal. Catat servis dulu.');
    open('Pasang ke kalender', `<p>Unduh file kalender berisi ${rs.length} perawatan, lalu buka di Google Calendar, Kalender iPhone, atau Outlook. Kalender akan mengingatkan 7 hari sebelumnya dan pada hari jatuh tempo.</p>
      <p class="mute">Perawatan yang sudah lewat dijadwalkan untuk besok. Batas kilometer tidak ikut karena tidak punya tanggal. Setelah mencatat servis baru, hapus acara lama lalu unduh ulang.</p>`,
    '<button class="btn pri">Unduh file kalender</button>', () => {
      const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
      download('jadwal-servis.ics', buildICS(rs, today(), stamp, state.car.name), 'text/calendar'); dlg.close(); toast('File kalender diunduh.');
    }, { lead: badge(PATHS.cal) });
  },
  backup: () => { download(`servisku-${today()}.json`, JSON.stringify(state, null, 1), 'application/json'); toast('Cadangan diunduh.'); },
  restore,
  reset: async () => { if (await ask('Kembali ke data awal?', `Semua perubahan, riwayat, dan catatan BBM dihapus, lalu diisi ulang dari data awal spreadsheet.${sync.cfg ? ' Riwayat dan BBM di Google Sheet dan perangkat lain yang tersambung juga ikut terhapus.' : ''}`, 'Hapus semua')) { state = fresh(); dlg.close(); save('Data awal dipulihkan.'); } },
  sync: () => syncDialog(),
  'sync-now': async () => { if (await runSync()) toast('Data sudah sinkron.'); },
  'sync-off': async () => { if (await ask('Putuskan sambungan?', 'Data di perangkat ini dan di Google Sheet tetap ada, tetapi tidak lagi disamakan.', 'Putuskan')) { setCfg(null); dlg.close(); toast('Sambungan diputus.'); } },
  'sync-link': () => copy(makeLink(location.href.split('#')[0], sync.cfg), 'Tautan disalin. Buka di perangkat Anda yang lain.'),
  'copy-script': async () => { try { const r = await fetch('apps-script/Servisku.gs'); if (!r.ok) throw 0; copy(await r.text(), 'Skrip disalin.'); } catch { fail('Skrip gagal dimuat. Periksa internet Anda.'); } },
  tire: (d) => pickTire(Number(d.i)),
  zoom: (d) => open(d.cap, `<img src="${d.src}" alt="${esc(d.cap)}">`, '', null, { cls: 'zoom' }),
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) ACT[b.dataset.act]?.(b.dataset); });
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { $('#main').classList.remove('enter'); query = e.target.value; $('#rows').innerHTML = scheduleRows(route().f); }
  if (e.target.id === 'pq') { const q = e.target.value.trim().toLowerCase(); dlg.querySelectorAll('.pick li').forEach((li) => { li.hidden = !li.textContent.toLowerCase().includes(q); }); }
  if (e.target.name === 'items') countPicked();
  if (e.target.name === 'date') markDate();
  if ('dec' in e.target.dataset) { const [a, ...b] = e.target.value.replace(/[^\d.,]/g, '').split(/[.,]/); e.target.value = a.slice(0, 3) + (b.length ? `,${b.join('').slice(0, 3)}` : ''); }
  if ('num' in e.target.dataset) { const d = e.target.value.replace(/\D/g, '').slice(0, 10); e.target.value = d ? num(Number(d)) : ''; }
  if (dlg.contains(e.target)) preview();
});
for (const t of ['pointerover', 'focusin']) document.addEventListener(t, (e) => { const b = e.target.closest?.('.pt'); if (b) pickFuel(b.dataset.id); });
// Tab lain mengubah data, atau aplikasi dibuka lagi di hari berikutnya.
addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); saved = structuredClone(state); render(); } if (e.key === 'servisku.tema') window.tema(); if (e.key === SYNC_KEY) { sync.cfg = loadCfg(); showSync(); } });
let shown = today();
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (today() !== shown) { shown = today(); render(); } syncSoon(0); });
addEventListener('online', () => syncSoon(0));

moveMorning();
render(true);
showSync();
if (!acceptLink()) syncSoon(0);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
