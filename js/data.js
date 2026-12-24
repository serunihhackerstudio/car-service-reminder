// Data awal dari sheet "1. JADWAL". baseDate = kolom Start Date, days = kolom hari.
export const ITEMS = [
  {"id": "s1", "name": "Spooring", "km": 10000, "kmLabel": "10.000 KM", "days": 360, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s2", "name": "Balancing", "km": 10000, "kmLabel": "10.000 KM", "days": 360, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s3", "name": "Ganti Oli Gardan", "km": 20000, "kmLabel": "20.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s4", "name": "Cek Kondisi Ban & Tekanan Angin", "km": 10000, "kmLabel": "10.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s5", "name": "Cek Angin Nitrogen", "km": null, "kmLabel": "1 Bulan", "days": 30, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s6", "name": "Ganti Filter Solar (Orisinil)", "km": 40000, "kmLabel": "40.000 KM", "days": null, "note": "Biasa: 5.000 - 7.000 KM", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s7", "name": "Servis Rem", "km": 20000, "kmLabel": "20.000 KM", "days": 720, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s8", "name": "Kuras Minyak Rem", "km": 20000, "kmLabel": "20.000 KM", "days": 720, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s9", "name": "Kuras Minyak Kopling", "km": 20000, "kmLabel": "20.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s10", "name": "Kuras Minyak Power Steering", "km": 50000, "kmLabel": "50.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s11", "name": "Ganti Thermostat", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s12", "name": "Ganti Karet Wiper", "km": 40000, "kmLabel": "40.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s13", "name": "Ganti Timing V-Belt", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s14", "name": "Ganti Timing Chain", "km": 150000, "kmLabel": "150.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s15", "name": "Fogging AC & Ganti Filter Kabin", "km": 10000, "kmLabel": "10.000 KM", "days": 180, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s16", "name": "Ganti Filter Dryer AC & Oli Kompresor", "km": 70000, "kmLabel": "70.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s17", "name": "Tune Up", "km": 20000, "kmLabel": "20.000 KM", "days": 720, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s18", "name": "Carbon Cleaner / Gurah Ruang Bakar", "km": 20000, "kmLabel": "20.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s19", "name": "Ganti Oli Mesin (Semi Synthetic)", "km": 5000, "kmLabel": "5.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s20", "name": "Ganti Oli Mesin (Full Synthetic)", "km": 7000, "kmLabel": "7.000 KM", "days": 180, "note": "", "baseDate": "2026-01-24", "baseKm": null, "active": true},
  {"id": "s21", "name": "Cleaning Injector", "km": 20000, "kmLabel": "20.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s22", "name": "Cleaning Fuel Filter", "km": 70000, "kmLabel": "70.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s23", "name": "Ganti Oli Transmisi Manual", "km": 20000, "kmLabel": "20.000 KM", "days": 540, "note": "", "baseDate": "2026-04-07", "baseKm": null, "active": true},
  {"id": "s24", "name": "Ganti Minyak Transmisi Matic", "km": 15000, "kmLabel": "15.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s25", "name": "Ganti Coolant", "km": 20000, "kmLabel": "20.000 KM / 1 Tahun", "days": 360, "note": "Mana yang tercapai lebih dulu", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s26", "name": "Ganti Filter Oli", "km": null, "kmLabel": "Setiap Ganti Oli Mesin", "days": 180, "note": "", "baseDate": "2026-01-24", "baseKm": null, "active": true},
  {"id": "s27", "name": "Pemeriksaan Selang / Komponen Heater AC", "km": 70000, "kmLabel": "70.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s28", "name": "Cleaning Body Valve", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s29", "name": "Filter Udara", "km": 40000, "kmLabel": "40.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s30", "name": "Bersihkan Filter Bensin Luar", "km": 10000, "kmLabel": "10.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s31", "name": "Cek Battery", "km": 10000, "kmLabel": "10.000 KM", "days": 360, "note": "", "baseDate": "2026-01-31", "baseKm": null, "active": true},
  {"id": "s32", "name": "Uji Emisi Bersertifikat", "km": 10000, "kmLabel": "10.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s33", "name": "Tambahkan Kabel Ground", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s34", "name": "Service Radiator", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s35", "name": "Saran Ganti Radiator Matic", "km": 150000, "kmLabel": "150.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s36", "name": "Ganti Master Kopling", "km": 140000, "kmLabel": "140.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s37", "name": "Cek Kampas Kopling", "km": 70000, "kmLabel": "70.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s38", "name": "Ganti V-Belt", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s39", "name": "Servis Motor Fan", "km": 80000, "kmLabel": "80.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s40", "name": "Pembersihan Filter Transmisi Matic", "km": 100000, "kmLabel": "100.000 KM", "days": null, "note": "", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s41", "name": "Ganti Busi Iridium", "km": 100000, "kmLabel": "100.000 KM", "days": 720, "note": "Cek setiap 2 tahun", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s42", "name": "Ganti Busi Nikel", "km": 20000, "kmLabel": "20.000 KM", "days": 720, "note": "ganti setiap 2 tahun", "baseDate": null, "baseKm": null, "active": true},
  {"id": "s43", "name": "Ganti Aki", "km": 80000, "kmLabel": "80.000 - 100.000 km", "days": 1440, "note": "", "baseDate": "2025-11-30", "baseKm": null, "active": true},
];

// Sheet "2. BAN"
export const TIRE = [
  { code: '175', title: 'Lebar Ban', text: 'Lebar tapak ban adalah 175 milimeter dari dinding samping ke dinding samping.' },
  { code: '65', title: 'Aspek Rasio', text: 'Tinggi dinding ban adalah 65% dari lebarnya. Semakin kecil angkanya, semakin tipis profil bannya.' },
  { code: 'R', title: 'Konstruksi', text: 'Menunjukkan ban ini bertipe Radial, standar untuk mobil penumpang saat ini.' },
  { code: '14', title: 'Diameter Velg', text: 'Ban ini dibuat untuk dipasang pada velg berukuran 14 inci.' },
  { code: '82', title: 'Indeks Beban', text: 'Kode beban maksimal yang bisa ditopang ban. Angka 82 berarti ban mampu menahan beban hingga 475 kg.' },
  { code: 'T', title: 'Simbol Kecepatan', text: 'Kecepatan maksimum yang disarankan. Huruf T berarti aman dipacu hingga 190 km/jam.' },
];

// Sheet "3. OLI & CAIRAN"
export const FLUIDS = [
  { name: 'Oli Mesin', use: 'Melumasi mesin', photos: [
    { src: 'img/oli-shell.webp', cap: 'Shell Helix Ultra SQ 0W-20, 4 L' },
    { src: 'img/oli-honda.webp', cap: 'Honda E-Pro Gold SN 0W-20, 1 L' } ] },
  { name: 'Air Radiator', use: 'Coolant / pendingin mesin agar tidak overheat', photos: [
    { src: 'img/coolant.webp', cap: 'Master Premixed Radiator Coolant (merah), 1 galon' } ] },
  { name: 'Minyak Rem', use: 'Sistem hidrolik pengereman', photos: [
    { src: 'img/minyak-rem.webp', cap: 'Prestone DOT 3, 300 mL' } ] },
  { name: 'Oli Transmisi', use: 'Melumasi gear transmisi', photos: [
    { src: 'img/oli-transmisi.webp', cap: 'Gulf Gear MP 80W-90, 1 L' } ] },
];

// Sheet "3. TIPS"
export const TIPS = [
  { name: 'Oli Mesin', use: 'Melumasi, mendinginkan, dan melindungi komponen mesin.',
    rows: [['Oli mineral', '3.000 – 5.000 km'], ['Oli semi/full synthetic', '5.000 – 10.000 km'], ['Batas waktu', 'maksimal 6 bulan']],
    warn: 'Telat ganti oli = mesin kasar, boros BBM, umur mesin pendek.' },
  { name: 'Air Radiator / Coolant', use: 'Menjaga suhu mesin stabil dan mencegah overheat.',
    rows: [['Ganti tiap', '20.000 – 40.000 km'], ['Atau', '1 – 2 tahun']],
    warn: 'Jangan pakai air biasa / air mineral. Bisa karat, radiator mampet, mesin panas.' },
  { name: 'Minyak Rem', use: 'Menyalurkan tekanan saat pengereman.',
    rows: [['Ganti tiap', '40.000 km'], ['Atau', '2 tahun']],
    warn: 'Minyak rem menyerap air, sehingga rem jadi ngempos dan berisiko blong.' },
  { name: 'Oli Transmisi', use: 'Melumasi gear transmisi.',
    rows: [['Manual', '15.000 – 30.000 km atau 1 – 2 tahun'], ['Drain', '15.000 – 30.000 km'], ['Flush', '40.000 – 80.000 km (sesuai kondisi)']],
    warn: 'Telat ganti = perpindahan gigi kasar, tarikan berat.' },
  { name: 'Air Wiper', use: 'Membersihkan kaca depan.',
    rows: [['Cek', 'setiap servis'], ['Isi ulang', 'saat berkurang']],
    warn: 'Disarankan pakai cairan washer khusus supaya kaca tidak baret.' },
  { name: 'Power Steering', use: 'Meringankan putaran setir.',
    rows: [['Hidrolik', '40.000 – 60.000 km atau 2 – 3 tahun'], ['EPS', 'tidak pakai oli (cukup cek sistem)']],
    warn: 'Oli PS kotor bikin setir berat dan pompa cepat rusak.' },
  { name: 'Oli Kompresor AC', use: 'Melumasi kompresor AC. Biasanya sekalian servis AC.',
    rows: [['Ganti tiap', '40.000 – 60.000 km'], ['Atau', '2 – 3 tahun']],
    warn: 'Oli kering = kompresor jebol (biaya mahal).' },
];
export const TIPS_SOURCE = 'https://www.facebook.com/groups/398844563513193/';

// Cek pagi. Diringkas dari checklist 10 hal di video Dokter Mobil Indonesia; t = detik mulainya poin itu di video.
// Bagian "note" bukan dari checklist itu: tambahan dari video kedua mereka (v2) atau catatan aplikasi.
export const MORNING_SRC = { v1: 'JwOFLwd0d-0', v2: 'Tvyra53YRhE' };
export const MORNING = [
  { id: 'oli', t: 83, name: 'Oli mesin', icon: 'oli', item: ['s19', 's20'], look: 'Di antara dua tanda dipstick, sebaiknya setengah ke atas',
    how: ['Cabut dipstick bertulisan ENGINE OIL saat mesin masih dingin, lalu lihat batas olinya.', 'Perhatikan warnanya. Kalau sudah parah, ganti tanpa menunggu jadwal km.', 'Cocokkan odometer dengan km ganti oli berikutnya.'],
    fix: 'Di bawah tanda bawah: segera tambah oli sebelum mobil dipakai, lalu cari tahu kenapa berkurang.' },
  { id: 'rem', t: 189, name: 'Minyak rem', icon: 'rem', item: ['s8'], look: 'Di batas atas tabung, warnanya bening',
    how: ['Cari tabung minyak rem di ruang mesin, biasanya di belakang dekat booster rem.', 'Lihat garis batas di samping tabung.', 'Lihat warnanya. Yang masih baik terlihat bening.'],
    fix: 'Warna sudah butek: waktunya diganti. Kalau minyaknya terus berkurang, periksakan remnya ke bengkel sebelum dipakai jauh.' },
  { id: 'ps', t: 231, name: 'Oli power steering', icon: 'setir', item: ['s10'], opt: true, look: 'Sesuai garis batas, warnanya merah dan encer',
    how: ['Buka tutup bertulisan POWER STEERING FLUID.', 'Lihat garis batas. Saat mesin dingin, pakai tanda COLD.', 'Warna normalnya merah dan encer.'],
    fix: 'Warna sudah gelap: waktunya diganti.', note: 'Mobil dengan power steering elektrik (EPS) tidak memakai oli ini.' },
  { id: 'atf', t: 267, name: 'Oli transmisi matic', icon: 'oli', item: ['s23', 's24'], opt: true, look: 'Di antara dua tanda dipstick ATF',
    how: ['Cari dipstick bertulisan ATF. Letaknya terpisah dari dipstick oli mesin.', 'Pakai tanda bawah saat dingin dan tanda HOT saat mesin panas.', 'Warna oli transmisi berbeda-beda, jadi bandingkan dengan warna biasanya.'],
    fix: 'Di luar batas atau warnanya berubah: tanyakan ke bengkel langganan.', note: 'Di video lain, Dokter Mobil menyarankan bagian ini cukup dicek saat di bengkel. Mobil manual tidak perlu.' },
  { id: 'air', t: 340, name: 'Air radiator', icon: 'radiator', item: ['s25'], look: 'Tabung cadangan di antara batas L dan F',
    how: ['Lihat tabung cadangan (reservoir). Permukaan air di antara L dan F berarti cukup.', 'Kalau mobil tidak punya tabung cadangan, buka tutup radiator saat mesin dingin dan pastikan airnya penuh.'],
    fix: 'Kosong atau terus berkurang: isi coolant, lalu cari penyebab kebocorannya.', note: 'Jangan pernah membuka tutup radiator saat mesin panas. Airnya bisa menyembur.' },
  { id: 'wiper', t: 365, name: 'Air wiper', icon: 'wiper', look: 'Tabung terisi dan airnya menyemprot',
    how: ['Pastikan tabung air wiper terisi.', 'Basahi kaca dulu sebelum menyalakan wiper. Kaca berdebu yang langsung diseka bisa lecet.'], fix: 'Isi ulang tabungnya sebelum berangkat.' },
  { id: 'ban', t: 381, name: 'Ban', icon: 'ban', item: ['s4'], look: 'Tidak kempes, alur masih dalam, samping mulus',
    how: ['Lihat keempat ban. Kalau ada yang agak kempes, tambah angin sesuai tekanan yang dianjurkan.', 'Lihat kedalaman alur dan dinding sampingnya.'],
    fix: 'Kempes: tambah angin dan cari penyebabnya. Botak atau rusak: ganti, jangan menunggu pecah di jalan.' },
  { id: 'lampu', t: 425, name: 'Lampu', icon: 'lampu', on: true, look: 'Lampu depan, sein, dan lampu rem menyala semua',
    how: ['Nyalakan lampu depan dan sein, lalu lihat dari luar.', 'Injak rem dan minta orang lain melihat lampu belakang, atau lihat pantulannya di tembok.'],
    fix: 'Ganti bohlam yang mati sebelum berangkat. Lampu mati berbahaya dan bisa ditilang.' },
  { id: 'aki', t: 456, name: 'Aki', icon: 'aki', item: ['s43'], on: true, look: 'Starter langsung menyala, indikator biru',
    how: ['Dengarkan suara starter. Aki yang baik langsung menghidupkan mesin.', 'Kalau aki punya indikator: biru berarti baik, merah berarti rusak.'],
    fix: 'Starter tersendat: periksa aki dengan battery tester dan siapkan penggantian.', note: 'Aki bisa mati mendadak walau starternya masih bagus. Hasil paling pasti dari battery tester.' },
  { id: 'asap', t: 525, name: 'Asap knalpot', icon: 'asap', on: true, look: 'Agak putih saat dingin itu wajar, lalu hilang',
    how: ['Lihat asap saat mesin baru hidup. Agak keputihan masih wajar.', 'Lihat lagi setelah mesin panas. Seharusnya sudah tidak berwarna.'],
    fix: 'Mesin sudah panas tapi asapnya putih, hitam, atau kebiruan: segera periksakan ke bengkel.' },
];
