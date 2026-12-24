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
const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Bersihkan data dari penyimpanan / file cadangan. Melempar error bila bukan data Servisku. */
export function normalize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || !Array.isArray(raw.history)) throw new Error('Format file tidak dikenali');
  const items = raw.items.filter((i) => i && /^[\w-]+$/.test(i.id) && str(i.name)).map((i) => ({
    id: String(i.id), name: str(i.name, 120), km: numOrNull(i.km) || null, kmLabel: str(i.kmLabel, 80), days: numOrNull(i.days) || null,
    note: str(i.note), baseDate: isDate(i.baseDate) ? i.baseDate : null, baseKm: numOrNull(i.baseKm), active: i.active !== false,
  }));
  if (!items.length) throw new Error('File tidak berisi jadwal');
  const history = raw.history.filter((h) => h && /^[\w-]+$/.test(h.id) && isDate(h.date) && Array.isArray(h.items)).map((h) => ({
    id: String(h.id), date: h.date, km: numOrNull(h.km), cost: numOrNull(h.cost), place: str(h.place, 120), note: str(h.note), items: h.items.map(String),
    names: h.names && typeof h.names === 'object' ? Object.fromEntries(Object.entries(h.names).map(([k, v]) => [k, str(v, 120)])) : {},
  }));
  return {
    v: 1, items, history,
    car: { name: str(raw.car?.name, 60) || 'Mobil Saya', plate: str(raw.car?.plate, 15), odo: numOrNull(raw.car?.odo) },
    settings: { warnDays: numOrNull(raw.settings?.warnDays) ?? 30, warnKm: numOrNull(raw.settings?.warnKm) ?? 1000 },
  };
}
