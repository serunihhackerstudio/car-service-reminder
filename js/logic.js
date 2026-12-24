// Perhitungan murni (tanpa DOM) supaya mudah diuji.
const DAY = 86400000;
const toUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };

export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && !Number.isNaN(toUTC(s)) && new Date(toUTC(s)).toISOString().slice(0, 10) === s;
export const addDays = (iso, n) => new Date(toUTC(iso) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / DAY);
export const todayISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Servis terakhir: catatan riwayat terbaru, atau data awal bila itu lebih baru. */
export function lastService(item, history) {
  let last = item.baseDate || item.baseKm != null ? { date: item.baseDate, km: item.baseKm } : null;
  for (const h of history) {
    if (!h.items.includes(item.id)) continue;
    if (!last || !last.date || h.date >= last.date) last = { date: h.date, km: h.km };
  }
  return last;
}

/** status: over | soon | ok | unset */
export function evaluate(item, state, today) {
  const last = lastService(item, state.history);
  const r = { item, last, dueDate: null, daysLeft: null, dueKm: null, kmLeft: null, used: 0, status: 'unset', rank: Infinity };
  const { warnDays, warnKm } = state.settings;
  let over = false, soon = false;
  if (item.days && last?.date) {
    r.dueDate = addDays(last.date, item.days);
    r.daysLeft = diffDays(r.dueDate, today);
    r.used = 1 - r.daysLeft / item.days;
    r.rank = r.daysLeft;
    over ||= r.daysLeft < 0;
    // Interval pendek (mis. 30 hari) tidak boleh selalu berstatus "segera".
    soon ||= r.daysLeft <= Math.min(warnDays, item.days * 0.2);
  }
  if (item.km && last?.km != null) {
    r.dueKm = last.km + item.km;
    if (state.car.odo != null) {
      r.kmLeft = r.dueKm - state.car.odo;
      r.used = Math.max(r.used, 1 - r.kmLeft / item.km);
      r.rank = Math.min(r.rank, r.kmLeft / 33); // hanya untuk urutan: anggap ±1.000 km/bulan
      over ||= r.kmLeft < 0;
      soon ||= r.kmLeft <= Math.min(warnKm, item.km * 0.2);
    }
  }
  r.used = Math.max(0, Math.min(1, r.used));
  if (r.daysLeft != null || r.kmLeft != null) r.status = over ? 'over' : soon ? 'soon' : 'ok';
  return r;
}

/** Hitung km per liter dengan metode isi penuh ke isi penuh. Isi sebagian ikut dijumlahkan ke isi penuh berikutnya. */
export function fuelLog(fuel) {
  const log = [], segs = [];
  let start = null, liters = 0, cost = 0;
  const from = (f) => { start = f; liters = 0; cost = 0; };
  for (const f of [...fuel].sort((a, b) => a.km - b.km || a.date.localeCompare(b.date))) {
    if (f.gap) start = null; // ada pengisian yang tidak tercatat, jadi hitungan dimulai lagi
    if (!start) { if (f.full) from(f); log.push({ f, seg: null, state: f.full ? 'awal' : 'lepas' }); continue; }
    liters += f.liters; cost = cost == null || f.cost == null ? null : cost + f.cost;
    if (!f.full) { log.push({ f, seg: null, state: 'sebagian' }); continue; }
    const km = f.km - start.km, seg = km > 0 ? { id: f.id, date: f.date, km, liters, cost, kml: km / liters } : null;
    if (seg) segs.push(seg);
    log.push({ f, seg, state: seg ? 'hasil' : 'awal' }); from(f);
  }
  const sum = (xs, k) => xs.reduce((a, x) => a + x[k], 0), paid = segs.filter((s) => s.cost != null);
  return { log, segs, avg: segs.length ? sum(segs, 'km') / sum(segs, 'liters') : null, perKm: paid.length ? sum(paid, 'cost') / sum(paid, 'km') : null };
}

const ORDER = { over: 0, soon: 1, ok: 2, unset: 3 };
export const evaluateAll = (state, today) => state.items.map((i) => evaluate(i, state, today))
  .sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.rank === b.rank ? 0 : a.rank - b.rank));

const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
// RFC 5545: baris maksimal 75 oktet.
const fold = (line) => {
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > 74) { out += '\r\n '; n = 1; } out += ch; n += b; }
  return out;
};

/** Kalender .ics. Item yang jatuh di tanggal sama digabung; yang terlambat dijadwalkan besok. */
export function buildICS(results, today, stamp, carName) {
  const groups = new Map();
  for (const r of results) {
    if (!r.dueDate) continue;
    const date = r.daysLeft <= 0 ? addDays(today, 1) : r.dueDate;
    groups.set(date, [...(groups.get(date) || []), r]);
  }
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Servisku//ID', 'CALSCALE:GREGORIAN'];
  for (const [date, rs] of [...groups].sort()) {
    const d = date.replaceAll('-', '');
    L.push('BEGIN:VEVENT', `UID:${d}-${rs.map((r) => r.item.id).join('-')}@servisku`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${addDays(date, 1).replaceAll('-', '')}`,
      `SUMMARY:${icsText(`Servis ${carName}: ${rs.length > 1 ? `${rs.length} perawatan` : rs[0].item.name}`)}`,
      `DESCRIPTION:${icsText(rs.map((r) => `- ${r.item.name}`).join('\n'))}`);
    for (const t of ['-P7D', 'PT9H']) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Pengingat servis mobil', `TRIGGER:${t}`, 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

const numOrNull = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.round(Number(v)));
const decimal = (v) => { const n = Math.round(Number(v) * 1000) / 1000; return n > 0 && n < 1000 ? n : null; };
const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Bersihkan data dari penyimpanan / file cadangan. Melempar error bila bukan data Servisku. */
export function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || !Array.isArray(raw.history)) throw new Error('Format file tidak dikenali');
  const items = raw.items.filter((i) => i && /^[\w-]+$/.test(i.id) && str(i.name)).map((i) => ({
    id: String(i.id), name: str(i.name, 120), km: numOrNull(i.km) || null, kmLabel: str(i.kmLabel, 80), days: numOrNull(i.days) || null,
    note: str(i.note), baseDate: isDate(i.baseDate) ? i.baseDate : null, baseKm: numOrNull(i.baseKm), active: i.active !== false, u: numOrNull(i.u) || 0,
  }));
  if (!items.length) throw new Error('File tidak berisi jadwal');
  const history = raw.history.filter((h) => h && /^[\w-]+$/.test(h.id) && isDate(h.date) && Array.isArray(h.items)).map((h) => ({
    id: String(h.id), date: h.date, km: numOrNull(h.km), cost: numOrNull(h.cost), place: str(h.place, 120), note: str(h.note), items: h.items.map(String),
    names: h.names && typeof h.names === 'object' ? Object.fromEntries(Object.entries(h.names).map(([k, v]) => [k, str(v, 120)])) : {},
    u: numOrNull(h.u) || 0,
  }));
  const fuel = (Array.isArray(raw.fuel) ? raw.fuel : []).filter((f) => f && /^[\w-]+$/.test(f.id) && isDate(f.date) && numOrNull(f.km) != null && decimal(f.liters)).map((f) => ({
    id: String(f.id), date: f.date, km: numOrNull(f.km), liters: decimal(f.liters), cost: numOrNull(f.cost), kind: str(f.kind, 40), full: f.full !== false, gap: f.gap === true, u: numOrNull(f.u) || 0,
  }));
  const checks = (Array.isArray(raw.checks) ? raw.checks : []).filter((c) => c && isDate(c.date) && c.id === `cek-${c.date}` && c.v && typeof c.v === 'object').map((c) => {
    const v = Object.fromEntries(Object.entries(c.v).filter(([k, x]) => /^\w+$/.test(k) && (x === 'ok' || x === 'no')).sort(([a], [b]) => (a < b ? -1 : 1)));
    return { id: c.id, date: c.date, v, n: Math.max(Object.keys(v).length, Math.min(numOrNull(c.n) || 0, 50)), u: numOrNull(c.u) || 0 };
  }).filter((c) => Object.keys(c.v).length);
  return {
    v: 2, items, history, fuel, checks,
    deleted: raw.deleted && typeof raw.deleted === 'object' ? Object.fromEntries(Object.entries(raw.deleted).filter(([k, t]) => /^[\w-]+$/.test(k) && numOrNull(t)).map(([k, t]) => [k, numOrNull(t)])) : {},
    car: { name: str(raw.car?.name, 60) || 'Mobil Saya', plate: str(raw.car?.plate, 15), odo: numOrNull(raw.car?.odo), u: numOrNull(raw.car?.u) || 0 },
    settings: { warnDays: numOrNull(raw.settings?.warnDays) ?? 30, warnKm: numOrNull(raw.settings?.warnKm) ?? 1000, u: numOrNull(raw.settings?.u) || 0 },
  };
}

/** Ringkasan cek pagi: runtun hari, keteraturan, hari per minggu (Senin sampai Minggu), dan catatan tiap komponen. */
export function checkStats(checks, today) {
  const log = checks.filter((c) => c.date <= today).sort((a, b) => a.date.localeCompare(b.date)), has = new Set(log.map((c) => c.date)), first = log[0]?.date;
  const count = (to, n) => { let k = 0; for (let i = 0; i < n; i++) if (has.has(addDays(to, -i))) k++; return k; };
  let streak = 0, best = 0, run = 0, prev = null;
  for (let d = has.has(today) ? today : addDays(today, -1); has.has(d); d = addDays(d, -1)) streak++;
  for (const { date } of log) { run = prev && addDays(prev, 1) === date ? run + 1 : 1; best = Math.max(best, run); prev = date; }
  const age = first ? diffDays(today, first) + 1 : 0, monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const weeks = Array.from({ length: 8 }, (_, i) => { const start = addDays(monday, (i - 7) * 7); return { start, days: count(addDays(start, 6), 7) }; });
  const parts = {};
  for (const c of log) for (const [k, x] of Object.entries(c.v)) (parts[k] ||= []).push({ date: c.date, bad: x === 'no' });
  // Tujuh hari terakhir dibanding tujuh hari sebelumnya, hanya bila catatannya sudah sepanjang itu.
  return { log, streak, best, days: count(today, 30), of: Math.min(age, 30), delta: age >= 14 ? count(today, 7) - count(addDays(today, -7), 7) : null, weeks, parts };
}

/* ---------- sinkronisasi ----------
   u = waktu perubahan terakhir (ms). deleted = { id: waktu hapus }. Data awal bernilai u = 0,
   sehingga perangkat baru tidak pernah menimpa data yang sudah pernah diubah. */
const LISTS = ['items', 'history', 'fuel', 'checks'], SINGLES = ['car', 'settings'];
const bare = (x) => JSON.stringify({ ...x, u: 0 });

/** Tandai apa saja yang berubah, ditambah, atau dihapus dibanding prev. */
export function stamp(prev, raw, now) {
  const next = normalize(raw), deleted = { ...prev.deleted };
  for (const k of LISTS) {
    const old = new Map(prev[k].map((x) => [x.id, x]));
    for (const x of next[k]) {
      const p = old.get(x.id);
      x.u = p && bare(p) === bare(x) ? p.u : Math.max(now, (p?.u || 0) + 1, (deleted[x.id] || 0) + 1);
      delete deleted[x.id]; old.delete(x.id);
    }
    for (const p of old.values()) deleted[p.id] = Math.max(now, p.u + 1);
  }
  for (const k of SINGLES) next[k].u = bare(prev[k]) === bare(next[k]) ? prev[k].u : Math.max(now, prev[k].u + 1);
  next.deleted = deleted;
  return next;
}

const newer = (a, b) => (a.u !== b.u ? (a.u > b.u ? a : b) : JSON.stringify(a) >= JSON.stringify(b) ? a : b);
/** Gabungkan dua salinan per catatan: perubahan terbaru menang. Hasilnya sama apa pun urutannya. */
export function merge(a, b) {
  const deleted = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted)) deleted[id] = Math.max(t, deleted[id] || 0);
  const out = { v: 2, deleted };
  for (const k of LISTS) {
    const m = new Map(a[k].map((x) => [x.id, x]));
    for (const x of b[k]) m.set(x.id, m.has(x.id) ? newer(m.get(x.id), x) : x);
    out[k] = [...m.values()].filter((x) => { if ((deleted[x.id] || 0) >= x.u && deleted[x.id]) return false; delete deleted[x.id]; return true; });
  }
  for (const k of SINGLES) out[k] = newer(a[k], b[k]);
  return normalize(out);
}
export function canonical(s) {
  const by = (x) => [...x].sort((p, q) => (p.id < q.id ? -1 : 1));
  return JSON.stringify([by(s.items), by(s.history), by(s.fuel), by(s.checks), s.car, s.settings, Object.entries(s.deleted).sort(([p], [q]) => (p < q ? -1 : 1))]);
}

/** Baris untuk tab yang mudah dibaca di Google Sheet. */
export function sheetViews(state, today, parts = []) {
  const names = new Map(state.items.map((i) => [i.id, i.name]));
  return {
    riwayat: [...state.history].sort((a, b) => b.date.localeCompare(a.date)).map((h) => [h.date, h.km, h.items.map((i) => names.get(i) || h.names[i] || 'Perawatan terhapus').join(', '), h.cost, h.place, h.note]),
    jadwal: evaluateAll({ ...state, items: state.items.filter((i) => i.active) }, today).map((r) => [r.item.name, r.item.km, r.item.days, r.last?.date ?? null, r.last?.km ?? null, r.dueDate, r.dueKm]),
    bbm: fuelLog(state.fuel).log.reverse().map(({ f, seg }) => [f.date, f.km, f.liters, f.cost, f.kind, f.full ? 'Penuh' : 'Sebagian', seg && Math.round(seg.kml * 100) / 100]),
    cek: { komponen: parts.map((p) => p.name), baris: [...state.checks].sort((a, b) => b.date.localeCompare(a.date)).map((c) => {
      const n = Object.keys(c.v).length, bad = parts.filter((p) => c.v[p.id] === 'no').map((p) => p.name);
      return [c.date, bad.length ? 'Ada masalah' : n < c.n ? 'Aman, belum semua dicek' : 'Semua aman', n, c.n, bad.join(', '), parts.map((p) => ({ ok: 'Aman', no: 'Bermasalah' })[c.v[p.id]] || '')];
    }) },
  };
}
