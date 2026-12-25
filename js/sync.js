// Komunikasi dengan Google Apps Script (apps-script/Servisku.gs).
import { merge, normalize, canonical } from './logic.js?v=17';

const URL_RE = /^https:\/\/script\.google\.com\/(?:a\/)?(?:macros\/)?(?:[\w.-]+\/)?(?:macros\/)?s\/[\w-]+\/exec$/;
export const validUrl = (u) => URL_RE.test(u);
export const validCode = (c) => /^[0-9a-f]{32}$/.test(c);

export const makeLink = (base, { url, kode }) => `${base}#sambung=${btoa(`${url}|${kode}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
export function readLink(hash) {
  const m = /^#sambung=([\w-]+)$/.exec(hash);
  if (!m) return null;
  try { const [url, kode] = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')).split('|'); return validUrl(url) && validCode(kode) ? { url, kode } : null; } catch { return null; }
}

const MSG = {
  kode: 'Kode rahasia salah. Periksa kode di Log eksekusi Apps Script.',
  jaringan: 'Tidak bisa menghubungi Google Sheet. Periksa internet, dan pastikan akses deployment diatur ke "Siapa saja".',
  balasan: 'Balasan skrip tidak dikenali. Pastikan alamat berasal dari deployment Aplikasi web yang terbaru.',
};
const fail = (code, detail) => Object.assign(new Error(MSG[code] || `Skrip di Google Sheet bermasalah${detail ? `: ${detail}` : '.'}`), { code });

async function call(cfg, body) {
  let res;
  // text/plain menghindari preflight CORS yang tidak didukung Apps Script.
  try { res = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kode: cfg.kode, ...body }), signal: AbortSignal.timeout(45000) }); }
  catch { throw fail('jaringan'); }
  let j;
  try { j = await res.json(); } catch { throw fail('balasan'); }
  if (!j || typeof j.ok !== 'boolean') throw fail('balasan');
  if (!j.ok && j.error !== 'bentrok') throw fail(j.error, j.message);
  return j;
}

/**
 * Ambil, gabung, lalu simpan bila ada yang baru. get() mengembalikan data lokal terkini;
 * apply() menerima hasil gabungan. Mengembalikan versi skrip di Sheet (1 = belum punya tab BBM, 2 = belum punya tab Cek Pagi). Bila perangkat lain menyimpan bersamaan, gabung ulang.
 */
export async function syncOnce(cfg, get, apply, views) {
  let r = await call(cfg, { aksi: 'ambil' });
  for (let i = 0; i < 4; i++) {
    const remote = r.data ? normalize(r.data) : null;
    if (remote) apply(merge(get(), remote));
    const mine = get(), sent = canonical(mine);
    if (remote && canonical(remote) === sent && !r.perlu) return r.versi || 1;
    r = await call(cfg, { aksi: 'simpan', rev: r.rev, data: mine, ...views(mine) });
    if (r.ok) return r.versi || 1;
  }
  throw fail('', 'data terus berubah dari perangkat lain, coba lagi');
}
