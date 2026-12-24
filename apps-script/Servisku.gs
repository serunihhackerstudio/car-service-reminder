/**
 * Servisku: sinkronisasi aplikasi dengan Google Sheet ini.
 * Skrip hanya menulis ke tab "Servisku Riwayat", "Servisku Jadwal", "Servisku BBM", "Servisku Cek Pagi",
 * dan "_servisku" (tersembunyi).
 *
 * @OnlyCurrentDoc
 */
var TAB_DATA = '_servisku';
var TAB_RIWAYAT = 'Servisku Riwayat';
var TAB_JADWAL = 'Servisku Jadwal';
var TAB_BBM = 'Servisku BBM';
var TAB_CEK = 'Servisku Cek Pagi';
var VERSI = 3;
var POTONG = 45000; // batas satu sel Google Sheet adalah 50.000 karakter

/** Jalankan fungsi ini sekali. Kode rahasia muncul di "Log eksekusi" di bawah editor. */
function pasang() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KODE')) gantiKode();
  else console.log('KODE RAHASIA: ' + p.getProperty('KODE'));
}

/** Jalankan bila kode bocor. Semua perangkat harus disambungkan ulang dengan kode baru. */
function gantiKode() {
  var kode = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('KODE', kode);
  SpreadsheetApp.getActiveSpreadsheet().getName(); // memicu izin akses ke spreadsheet
  console.log('KODE RAHASIA: ' + kode);
}

function doGet() {
  return ContentService.createTextOutput('Servisku aktif. Tempel alamat halaman ini di aplikasi.');
}

function doPost(e) {
  var hasil;
  try { hasil = proses(JSON.parse(e.postData.contents)); }
  catch (err) { hasil = { ok: false, error: 'server', message: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(hasil)).setMimeType(ContentService.MimeType.JSON);
}

function proses(req) {
  var kode = PropertiesService.getScriptProperties().getProperty('KODE');
  if (!kode || req.kode !== kode) return { ok: false, error: 'kode' };
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var kini = baca(ss);
    if (req.aksi === 'ambil') return { ok: true, rev: kini.rev, data: kini.data, versi: VERSI, perlu: !ss.getSheetByName(TAB_BBM) || !ss.getSheetByName(TAB_CEK) };
    if (req.aksi !== 'simpan' || !req.data || !Array.isArray(req.data.items)) return { ok: false, error: 'permintaan' };
    // Perangkat lain sudah menyimpan lebih dulu: kembalikan data terbaru supaya digabung oleh aplikasi.
    if (req.rev !== kini.rev) return { ok: false, error: 'bentrok', rev: kini.rev, data: kini.data };
    var rev = kini.rev + 1;
    tulis(ss, rev, req.data);
    var peringatan = '';
    try { tampilkan(ss, req.riwayat || [], req.jadwal || [], req.bbm, req.cek); } catch (err) { peringatan = String(err); }
    SpreadsheetApp.flush();
    return { ok: true, rev: rev, versi: VERSI, peringatan: peringatan };
  } finally { lock.releaseLock(); }
}

function baca(ss) {
  var sh = ss.getSheetByName(TAB_DATA);
  if (!sh || !sh.getLastRow()) return { rev: 0, data: null };
  var sel = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).slice(1); });
  return { rev: Number(sel[0]), data: JSON.parse(sel.slice(1).join('')) };
}

function tulis(ss, rev, data) {
  var sh = ss.getSheetByName(TAB_DATA);
  if (!sh) { sh = ss.insertSheet(TAB_DATA, ss.getNumSheets()); sh.hideSheet(); }
  var json = JSON.stringify(data), sel = [['#' + rev]]; // awalan # supaya isi tidak dibaca sebagai rumus/angka
  for (var i = 0; i < json.length; i += POTONG) sel.push(['#' + json.slice(i, i + POTONG)]);
  var lama = sh.getLastRow();
  while (sel.length < lama) sel.push(['']);
  sh.getRange(1, 1, sel.length, 1).setValues(sel);
}

function tampilkan(ss, riwayat, jadwal, bbm, cek) {
  var zona = ss.getSpreadsheetTimeZone();
  function tgl(s) { return s ? Utilities.parseDate(s, zona, 'yyyy-MM-dd') : ''; }
  function teks(s) { s = String(s == null ? '' : s); return /^[=+\-@']/.test(s) ? "'" + s : s; } // cegah teks menjadi rumus
  function angka(n) { return typeof n === 'number' ? n : ''; }
  isi(ss, TAB_RIWAYAT, ['Tanggal', 'Kilometer', 'Perawatan', 'Biaya (Rp)', 'Bengkel', 'Catatan'],
    riwayat.map(function (r) { return [tgl(r[0]), angka(r[1]), teks(r[2]), angka(r[3]), teks(r[4]), teks(r[5])]; }),
    ['d mmm yyyy', '#,##0', '@', '#,##0', '@', '@']);
  isi(ss, TAB_JADWAL, ['Perawatan', 'Interval KM', 'Interval Hari', 'Servis Terakhir', 'KM Terakhir', 'Jatuh Tempo', 'Jatuh Tempo KM', 'Sisa Hari'],
    jadwal.map(function (r, i) { return [teks(r[0]), angka(r[1]), angka(r[2]), tgl(r[3]), angka(r[4]), tgl(r[5]), angka(r[6]), r[5] ? '=F' + (i + 2) + '-TODAY()' : '']; }),
    ['@', '#,##0', '#,##0', 'd mmm yyyy', '#,##0', 'd mmm yyyy', '#,##0', '0']);
  // Aplikasi versi lama tidak mengirim bbm atau cek: biarkan tab apa adanya.
  if (bbm) isi(ss, TAB_BBM, ['Tanggal', 'Kilometer', 'Liter', 'Total Bayar (Rp)', 'Jenis BBM', 'Pengisian', 'KM per Liter'],
    bbm.map(function (r) { return [tgl(r[0]), angka(r[1]), angka(r[2]), angka(r[3]), teks(r[4]), teks(r[5]), angka(r[6])]; }),
    ['d mmm yyyy', '#,##0', '0.00#', '#,##0', '@', '@', '0.00']);
  // Nama komponen dikirim aplikasi, satu kolom per komponen.
  if (cek) isi(ss, TAB_CEK, ['Tanggal', 'Hasil', 'Dicek', 'Dari', 'Bermasalah'].concat(cek.komponen.map(teks)),
    cek.baris.map(function (r) { return [tgl(r[0]), teks(r[1]), angka(r[2]), angka(r[3]), teks(r[4])].concat(r[5].map(teks)); }),
    ['d mmm yyyy', '@', '0', '0', '@'].concat(cek.komponen.map(function () { return '@'; })));
}

function isi(ss, nama, judul, baris, format) {
  var sh = ss.getSheetByName(nama);
  if (!sh) {
    sh = ss.insertSheet(nama, ss.getNumSheets());
    sh.setFrozenRows(1);
    sh.getRange(1, 1).setNote('Dibuat otomatis oleh Servisku. Ubah data lewat aplikasi, karena isi tab ini akan ditimpa.');
  }
  sh.clearContents();
  sh.getRange(1, 1, 1, judul.length).setValues([judul]).setFontWeight('bold');
  if (!baris.length) return;
  sh.getRange(2, 1, baris.length, judul.length).setNumberFormats(baris.map(function () { return format; })).setValues(baris);
}
