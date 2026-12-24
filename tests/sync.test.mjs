import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../js/data.js';
import { normalize, stamp, merge, canonical } from '../js/logic.js';
import { validUrl, makeLink, readLink, syncOnce } from '../js/sync.js';
import { fakeScript } from './fake-apps-script.mjs';

const fresh = () => normalize({ items: structuredClone(ITEMS), history: [] });
const edit = (s, t, fn) => { const n = structuredClone(s); fn(n); return stamp(s, n, t); };
const log = (id, date = '2026-12-20') => ({ id, date, km: 45000, cost: 450000, place: '=1+1', note: '', items: ['s20'], names: {} });

test('stamp: perubahan, hapus, dan pemulihan', () => {
  const a = edit(fresh(), 100, (s) => { s.history.push(log('h1')); s.car.odo = 5; });
  assert.equal(a.history[0].u, 100); assert.equal(a.car.u, 100); assert.equal(a.settings.u, 0); assert.ok(a.items.every((i) => i.u === 0));
  const b = edit(a, 50, (s) => { s.history = []; }); // jam mundur
  assert.ok(b.deleted.h1 > 100);
  const c = edit(b, 60, (s) => { s.history.push(log('h1')); });
  assert.equal(merge(b, c).history.length, 1); assert.deepEqual(merge(c, b).deleted, {});
});
test('merge: dua perangkat, komutatif, hapus tidak muncul lagi', () => {
  const base = edit(fresh(), 10, (s) => { s.history.push(log('h0')); });
  const a = edit(base, 20, (s) => { s.history.push(log('h1')); s.items[0].days = 100; });
  const b = edit(base, 30, (s) => { s.history = [log('h2')]; s.items[1].days = 200; s.car.name = 'Brio'; });
  const m = merge(a, b);
  assert.equal(canonical(m), canonical(merge(b, a))); assert.equal(canonical(merge(m, a)), canonical(m));
  assert.deepEqual(m.history.map((h) => h.id).sort(), ['h1', 'h2']);
  assert.deepEqual([m.items[0].days, m.items[1].days, m.car.name], [100, 200, 'Brio']);
  assert.equal(canonical(merge(fresh(), m)), canonical(m)); // perangkat baru tidak menimpa
});
test('alamat dan tautan', () => {
  const cfg = { url: 'https://script.google.com/macros/s/AKfy-c_b/exec', kode: 'a'.repeat(32) };
  assert.ok(validUrl(cfg.url)); assert.ok(validUrl('https://script.google.com/a/macros/contoh.com/s/AKf/exec'));
  for (const u of ['https://script.google.com.evil.com/macros/s/a/exec', 'http://script.google.com/macros/s/a/exec', 'https://script.google.com/macros/s/a/dev']) assert.ok(!validUrl(u), u);
  assert.deepEqual(readLink(new URL(makeLink('https://x.io/a/', cfg)).hash), cfg); assert.equal(readLink('#sambung=abc'), null);
});
test('skrip asli: simpan, bentrok, tab lama aman, teks bukan rumus', async (t) => {
  const g = fakeScript(); const cfg = { url: 'x', kode: g.kode };
  t.mock.method(globalThis, 'fetch', async (_, o) => new Response(g.post(o.body)));
  const dev = (s) => ({ s, sync() { return syncOnce(cfg, () => this.s, (n) => { this.s = n; }, () => ({ riwayat: this.s.history.map((h) => [h.date, h.km, 'Oli', h.cost, h.place, h.note]), jadwal: [['Oli', 7000, 180, '2026-12-20', 45000, '2027-06-18', 52000]] })); } });
  const a = dev(edit(fresh(), 10, (s) => s.history.push(log('h1')))), b = dev(edit(fresh(), 20, (s) => s.history.push(log('h2'))));
  await Promise.all([a.sync(), b.sync()]); await a.sync();
  assert.equal(a.s.history.length, 2); assert.equal(canonical(a.s), canonical(b.s));
  assert.equal(g.tabs['1. JADWAL'].cells[0][0], 'asli');
  assert.equal(g.tabs['Servisku Riwayat'].cells[1][4], "'=1+1"); assert.equal(g.tabs['Servisku Jadwal'].cells[1][7], '=F2-TODAY()');
  // Data besar dipecah, lalu mengecil lagi.
  a.s = edit(a.s, 99, (s) => { for (let i = 0; i < 400; i++) s.history.push({ ...log(`x${i}`), note: '='.repeat(290) }); }); await a.sync();
  assert.ok(g.tabs._servisku.cells.length > 3); assert.ok(g.tabs._servisku.cells.every((r) => r[0].length < 50000)); await b.sync(); assert.equal(b.s.history.length, 402);
  b.s = edit(b.s, 200, (s) => { s.history = []; }); await b.sync(); await a.sync(); assert.equal(a.s.history.length, 0);
  await assert.rejects(syncOnce({ url: 'x', kode: 'salah' }, () => a.s, () => {}, () => ({})), /Kode rahasia salah/);
});

test('BBM: gabung, hapus, dan tab di Sheet; skrip lama tetap jalan', async (t) => {
  const { sheetViews } = await import('../js/logic.js');
  const fill = (id, km) => ({ id, date: '2026-12-01', km, liters: 30, cost: 300000, kind: '=x', full: true, gap: false });
  const g = fakeScript(), cfg = { url: 'x', kode: g.kode }; let old = false;
  t.mock.method(globalThis, 'fetch', async (_, o) => { const j = JSON.parse(g.post(o.body)); if (old) { delete j.versi; delete j.perlu; } return new Response(JSON.stringify(j)); });
  const dev = (s) => ({ s, sync() { return syncOnce(cfg, () => this.s, (n) => { this.s = n; }, (x) => sheetViews(x, '2026-12-24')); } });
  const a = dev(edit(fresh(), 10, (s) => s.fuel.push(fill('f1', 1000)))), b = dev(edit(fresh(), 20, (s) => s.fuel.push(fill('f2', 1420))));
  assert.equal(await a.sync(), 3); await b.sync(); await a.sync();
  assert.equal(a.s.fuel.length, 2); assert.equal(canonical(a.s), canonical(b.s));
  assert.deepEqual([...g.tabs['Servisku BBM'].cells[1]].slice(1), [1420, 30, 300000, "'=x", 'Penuh', 14]);
  delete g.tabs['Servisku BBM']; await a.sync(); assert.equal(g.tabs['Servisku BBM'].cells.length, 3); // tab dibuat walau data sama
  b.s = edit(b.s, 50, (s) => { s.fuel = s.fuel.filter((x) => x.id !== 'f1'); }); await b.sync(); await a.sync(); assert.deepEqual(a.s.fuel.map((x) => x.id), ['f2']);
  old = true; a.s = edit(a.s, 90, (s) => s.fuel.push(fill('f3', 1900))); assert.equal(await a.sync(), 1); await b.sync(); assert.equal(b.s.fuel.length, 2);
});

test('cek pagi: dua perangkat, hapus, lalu isi lagi di tanggal yang sama', () => {
  const base = normalize({ items: [{ id: 's1', name: 'x' }], history: [] }), put = (s, date, v, t) => stamp(s, { ...s, checks: [...s.checks.filter((c) => c.date !== date), ...(v ? [{ id: `cek-${date}`, date, v, n: 10 }] : [])] }, t);
  const a = put(base, '2026-12-23', { oli: 'ok' }, 10), b = put(put(base, '2026-12-24', { ban: 'no' }, 20), '2026-12-23', { oli: 'no' }, 30), m = merge(a, b);
  assert.equal(canonical(m), canonical(merge(b, a))); assert.equal(m.checks.length, 2); assert.equal(m.checks.find((c) => c.date === '2026-12-23').v.oli, 'no');
  const gone = put(m, '2026-12-24', null, 40); assert.equal(merge(m, gone).checks.length, 1);
  const again = put(gone, '2026-12-24', { ban: 'ok' }, 40); assert.equal(merge(again, m).checks.length, 2); assert.equal(merge(gone, again).checks.find((c) => c.date === '2026-12-24').v.ban, 'ok');
});

test('tab Servisku Cek Pagi: dibuat, diisi, dan aplikasi lama tidak mengosongkannya', async (t) => {
  const { sheetViews } = await import('../js/logic.js');
  const { MORNING } = await import('../js/data.js');
  const g = fakeScript(), cfg = { url: 'x', kode: g.kode };
  t.mock.method(globalThis, 'fetch', async (_, o) => new Response(g.post(o.body)));
  let s = edit(fresh(), 10, (x) => x.checks.push({ id: 'cek-2026-12-23', date: '2026-12-23', v: { oli: 'ok', ban: 'no' }, n: 10 }, { id: 'cek-2026-12-24', date: '2026-12-24', v: { oli: 'ok' }, n: 1 }));
  const go = (views) => syncOnce(cfg, () => s, (n) => { s = n; }, views), full = (x) => sheetViews(x, '2026-12-24', MORNING), cells = () => g.tabs['Servisku Cek Pagi'].cells.map((r) => [...r]);
  await go(full);
  assert.deepEqual(cells()[0].slice(0, 6), ['Tanggal', 'Hasil', 'Dicek', 'Dari', 'Bermasalah', 'Oli mesin']); assert.equal(cells()[0].length, 15);
  assert.deepEqual(cells()[1].slice(1, 6), ['Semua aman', 1, 1, '', 'Aman']);
  assert.deepEqual([...cells()[2].slice(1, 6), cells()[2][11]], ['Ada masalah', 2, 10, 'Ban', 'Aman', 'Bermasalah']);
  s = edit(s, 50, (x) => { x.car.odo = 9; }); await go((x) => { const { cek, ...old } = full(x); return old; }); assert.equal(cells().length, 3);
  delete g.tabs['Servisku Cek Pagi']; await go(full); assert.equal(cells().length, 3);
  assert.deepEqual(g.tabs['1. JADWAL'].cells, [['asli']]);
});
