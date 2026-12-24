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
