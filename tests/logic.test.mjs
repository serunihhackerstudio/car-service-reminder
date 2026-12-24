import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../js/data.js';
import { evaluate, evaluateAll, normalize, buildICS, isDate, lastService } from '../js/logic.js';

const mk = (x = {}) => normalize({ items: structuredClone(ITEMS), history: [], ...x });
const get = (s, id, t = '2026-12-24') => evaluate(s.items.find((i) => i.id === id), s, t);

test('hasil sama dengan kolom H dan I di spreadsheet', () => {
  const s = mk();
  assert.equal(s.items.length, 43);
  const sheet = { s1: ['2027-01-26', 33], s2: ['2027-01-26', 33], s5: ['2026-03-02', -297], s7: ['2028-01-21', 393], s8: ['2028-01-21', 393],
    s15: ['2026-07-30', -147], s17: ['2028-01-21', 393], s20: ['2026-07-23', -154], s25: ['2027-01-26', 33], s26: ['2026-07-23', -154],
    s31: ['2027-01-26', 33], s43: ['2029-11-09', 1051] };
  for (const [id, [d, n]] of Object.entries(sheet)) { const r = get(s, id); assert.deepEqual([id, r.dueDate, r.daysLeft], [id, d, n]); }
});
test('kilometer ikut menentukan status', () => {
  const s = mk({ car: { odo: 56800 }, history: [{ id: 'h1', date: '2026-12-01', km: 50000, items: ['s20'] }] });
  assert.equal(get(s, 's20').kmLeft, 200); assert.equal(get(s, 's20').status, 'soon');
  s.car.odo = 57001; assert.equal(get(s, 's20').status, 'over');
});
test('riwayat terbaru menang, catatan lama tidak menimpa data awal', () => {
  const s = mk({ history: [{ id: 'a', date: '2025-01-01', items: ['s5'] }] });
  assert.equal(lastService(s.items[4], s.history).date, '2026-01-31');
  s.history.push({ id: 'b', date: '2026-12-24', km: null, items: ['s5'] });
  assert.equal(get(s, 's5').status, 'ok'); assert.equal(get(s, 's5').daysLeft, 30);
});
test('urutan & ICS', () => {
  const all = evaluateAll(mk(), '2026-12-24');
  assert.equal(all[0].item.id, 's5'); assert.equal(all.at(-1).status, 'unset');
  const ics = buildICS(all, '2026-12-24', '20261224T000000Z', 'A, B');
  assert.match(ics, /DTSTART;VALUE=DATE:20261225/); assert.match(ics, /Servis A\\, B/);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});
test('validasi', () => {
  assert.throws(() => normalize({})); assert.equal(isDate('2026-02-30'), false);
});

test('BBM: isi penuh ke isi penuh', async () => {
  const { fuelLog, normalize: nz } = await import('../js/logic.js');
  const f = (id, km, liters, o = {}) => ({ id, date: '2026-12-01', km, liters, cost: liters * 10000, full: true, gap: false, ...o });
  const a = fuelLog([f('c', 14720, 20), f('a', 14000, 35), f('b', 14420, 30)]);
  assert.deepEqual(a.segs.map((s) => [s.id, s.km, s.liters, s.kml]), [['b', 420, 30, 14], ['c', 300, 20, 15]]);
  assert.equal(a.avg, 720 / 50); assert.equal(a.perKm, 500000 / 720);
  // Isi sebagian dijumlahkan; pengisian terlewat memulai ulang; biaya kosong tidak merusak biaya per km.
  const b = fuelLog([f('p0', 900, 5, { full: false }), f('a', 1000, 30), f('p', 1200, 10, { full: false }), f('b', 1420, 20, { cost: null }), f('g', 2500, 30, { gap: true }), f('h', 2800, 20)]);
  assert.deepEqual(b.log.map((x) => x.state), ['lepas', 'awal', 'sebagian', 'hasil', 'awal', 'hasil']);
  assert.deepEqual(b.segs.map((s) => s.kml), [14, 15]); assert.equal(b.segs[0].cost, null); assert.equal(b.perKm, 200000 / 300);
  assert.deepEqual(fuelLog([]), { log: [], segs: [], avg: null, perKm: null });
  assert.deepEqual(fuelLog([f('x', 10, 5), f('y', 10, 5)]).segs, []);
  const n = nz({ items: [{ id: 's1', name: 'x' }], history: [], fuel: [f('a', 10, 30.4567), f('b', 10, 0), f('c', null, 3), { id: 'd' }] });
  assert.deepEqual(n.fuel.map((x) => x.liters), [30.457]); assert.deepEqual(nz({ items: n.items, history: [] }).fuel, []);
});
