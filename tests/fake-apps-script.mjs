// Menjalankan apps-script/Servisku.gs yang asli di atas tiruan kecil layanan Google.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';

export function fakeScript() {
  const props = {}, tabs = {}, logs = [];
  const sheet = (name, cells = []) => (tabs[name] = {
    cells, hideSheet() {}, setFrozenRows() {}, clearContents() { this.cells.length = 0; },
    getLastRow() { let n = this.cells.length; while (n && this.cells[n - 1].every((c) => c === '' || c == null)) n--; return n; },
    getRange(r, c, h = 1, w = 1) {
      const self = this, range = {
        setNote: () => range, setFontWeight: () => range, setNumberFormats: () => range,
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => self.cells[r - 1 + i]?.[c - 1 + j] ?? '')),
        setValues(v) {
          if (v.length !== h || v.some((x) => x.length !== w)) throw new Error('ukuran range salah');
          v.forEach((x, i) => { while (self.cells.length < r + i) self.cells.push([]); x.forEach((y, j) => { self.cells[r - 1 + i][c - 1 + j] = y; }); });
          return range;
        } };
      return range;
    } });
  sheet('1. JADWAL', [['asli']]);
  const ss = { getName: () => 'x', getSheetByName: (n) => tabs[n] || null, insertSheet: (n) => sheet(n), getNumSheets: () => Object.keys(tabs).length, getSpreadsheetTimeZone: () => 'Asia/Jakarta' };
  const ctx = vm.createContext({
    console: { log: (m) => logs.push(m) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    Utilities: { getUuid: () => randomUUID(), parseDate: (s) => new Date(`${s}T00:00:00+07:00`) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) },
  });
  vm.runInContext(readFileSync(new URL('../apps-script/Servisku.gs', import.meta.url), 'utf8'), ctx);
  ctx.pasang();
  return { kode: logs[0].split(': ')[1], tabs, post: (body) => ctx.doPost({ postData: { contents: body } }).t };
}
