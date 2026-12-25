import test from 'node:test';
import assert from 'node:assert/strict';
import { metres, far, parseStations, nearest, fetchStations } from '../js/spbu.js';
const ok = (elements) => ({ ok: true, json: async () => ({ elements }) }), el = (lat, lon, tags = {}) => ({ type: 'node', lat, lon, tags }), A = { lat: -7.3, lon: 112.68 };
test('jarak dan penulisannya', () => {
  assert.ok(Math.abs(metres(A, { lat: -7.31, lon: 112.68 }) - 1112) < 3);
  assert.equal(far(3), '10 m'); assert.equal(far(344), '340 m'); assert.equal(far(1250), '1,3 km'); assert.equal(far(960), '1,0 km');
});
test('data SPBU diringkas, kembaran digabung, terdekat dulu', () => {
  const r = nearest(parseStations({ elements: [el(-7.33, 112.68, { name: 'Shell' }), el(-7.31, 112.68, { name: 'Pertamina', brand: 'Pertamina', ref: 'SPBU 54.601.33' }), { type: 'way', center: { lat: -7.3101, lon: 112.68 }, tags: { brand: 'Pertamina', 'addr:full': '' } }, { type: 'way', tags: {} }] }), A);
  assert.deepEqual(r.map((s) => s.name), ['Pertamina 54.601.33', 'Shell']);
  assert.throws(() => parseStations({ elements: [], remark: 'runtime error' }));
});
test('server sibuk dilewati, lokasi dibulatkan', async () => {
  const urls = [];
  const r = await fetchStations({ lat: -7.312345, lon: 112.678912 }, 5000, { pause: 1, get: async (u) => { urls.push(decodeURIComponent(u)); return urls.length < 5 ? { ok: false, status: 504 } : ok([el(-7.3, 112.68)]); } });
  assert.equal(r.length, 1); assert.equal(urls.length, 5); assert.ok(urls.every((u) => u.includes('-7.312,112.679') && !u.includes('12345')));
});
test('server lambat tidak menahan server berikutnya; semua gagal menjadi galat', async () => {
  let n = 0;
  const r = await fetchStations(A, 5000, { pause: 1, slow: 20, get: () => (n++ ? Promise.resolve(ok([])) : new Promise(() => {})) });
  assert.deepEqual(r, []);
  await assert.rejects(fetchStations(A, 5000, { pause: 1, get: async () => ({ ok: false, status: 504 }) }));
});
