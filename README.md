# Servisku

Aplikasi pengingat jadwal servis mobil berdasarkan waktu dan kilometer. HTML, CSS, dan JavaScript biasa: tanpa proses build, langsung jalan di GitHub Pages.

- **Data awal** ada di `js/data.js`, disalin dari spreadsheet (jadwal, kode ban, cairan, tips).
- **Cek pagi** (Panduan) diringkas dari video Dokter Mobil Indonesia; isi dan menit videonya di `MORNING` pada `js/data.js`.
- **Data pengguna** tersimpan di browser (localStorage). Cadangkan lewat Pengaturan.
- **Peta SPBU** (menu BBM) ada di `js/spbu.js`: lokasi dari browser, data dari OpenStreetMap lewat server Overpass umum, peta dengan Leaflet (`vendor/leaflet`, lisensi BSD). Lokasi hanya dikirim setelah pengguna menekan tombolnya, dibulatkan sekitar 100 meter.
- **Perhitungan jadwal dan km per liter** ada di `js/logic.js`. Km per liter dihitung dari isi penuh ke isi penuh.

## Deploy

Settings > Pages > Source: *Deploy from a branch*, pilih branch dan folder `/ (root)`.

## Menjalankan di komputer

    npm start   # http://localhost:8080
    npm test    # uji perhitungan (Node 20+)

## Sinkronisasi Google Sheet

Skrip `apps-script/Servisku.gs` dipasang di Google Sheet milik pengguna sebagai Aplikasi web; langkahnya ada di aplikasi (Pengaturan > Sambungkan ke Google Sheet). Alamat dan kode rahasia hanya disimpan di browser, jangan pernah dimasukkan ke repo.

Saat mengubah file di `js/` atau `css/`, naikkan angka `?v=` di `index.html` dan di baris import, serta nama cache di `sw.js`.
