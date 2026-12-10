# Smoke test — modul `foundation`

Checklist manual untuk setiap success criteria di `SPEC-foundation.md`. Yang sudah dicakup test otomatis cukup dicek lewat `bun run ci:local`; langkah manual hanya untuk hal yang tidak bisa diotomasi (input mouse asli ke OS, traffic lights macOS, penilaian visual).

Status per 2026-12-10: **Windows terverifikasi** kecuali item bertanda _manual_. macOS dan Linux **menunggu remote** GitHub (CI) atau akses ke mesin.

## Persiapan

```sh
bun install
cargo install --locked tauri-driver@2.2.0   # sekali, untuk E2E (Windows/Linux)
bun run ci:local                            # semua pemeriksaan otomatis
bun run tauri dev                           # untuk langkah manual
```

Linux butuh paket `libwebkit2gtk-4.1-dev librsvg2-dev patchelf webkit2gtk-driver xvfb` (lihat `.github/workflows/ci.yml`).

## Checklist

| # | Kriteria | Cara cek | Windows | macOS | Linux |
|---|---|---|---|---|---|
| 1 | Jendela bertema gelap, rute awal `login`, tanpa kilatan putih | Otomatis: E2E "opens on the login route", screenshot Playwright. Manual: buka app, perhatikan tidak ada frame putih saat jendela muncul | ✅ | menunggu remote | menunggu remote |
| 2 | Jendela tidak bisa diperkecil di bawah 1280×720 | _Manual:_ seret tepi/pojok jendela sekecil mungkin; ukuran harus berhenti di 1280×720 | ⏳ manual | menunggu remote | menunggu remote |
| 3a | Title bar Windows: drag memindahkan jendela | _Manual:_ seret area title bar (bukan tombol) | ⏳ manual | — | — |
| 3b | Double-click title bar → maximize/restore | Diverifikasi dengan klik mouse asli (Win32) | ✅ | menunggu remote | — |
| 3c | Tombol min/max/close (Windows) | E2E maximize/restore; klik asli untuk minimize; tombol close hover merah (screenshot) | ✅ | — | — |
| 3d | Traffic lights macOS, tanpa title bar native | _Manual_ di macOS | — | menunggu remote | — |
| 3e | Linux: dekorasi native, top bar 48px di bawahnya, tanpa tombol sendiri | _Manual_ di Linux (resize/snap/tema GTK dari OS) | — | — | menunggu remote |
| 4 | Ganti bahasa ID↔EN langsung berubah dan bertahan setelah restart | E2E "keeps the chosen language after a restart"; Playwright "switching language" | ✅ | ✅ Playwright saja (tanpa E2E) | menunggu remote |
| 5 | `clipforge.db` di app-data lokal, WAL aktif, versi skema stabil | `cargo test` (`tests/db.rs`); DB terbukti di `%LOCALAPPDATA%\app.clipforge.desktop` | ✅ | menunggu remote | menunggu remote |
| 6 | Error command → `{code, message}` → teks `error_<code>` | vitest `ipc.test.ts`, Playwright layar gagal-start | ✅ | menunggu remote | menunggu remote |
| 7 | `debug_panic` → file laporan di folder log, tidak mengirim apa pun | Build debug + `invoke('debug_panic')`: `crash-*.json` tertulis tanpa nama akun; aplikasi tidak punya klien HTTP sama sekali (`cargo tree`) | ✅ | menunggu remote | menunggu remote |
| 8 | Semua pemeriksaan CI lolos lokal; workflow 3 OS siap | `bun run ci:local` exit 0 | ✅ | menunggu remote | menunggu remote |
| 9 | `cargo deny check` dan `bun run lint:licenses` lolos | Bagian dari `ci:local` | ✅ | menunggu remote | menunggu remote |

## Catatan

- **Panic di command sinkron menutup aplikasi (Windows).** Command sinkron berjalan di thread utama WebView2; panic di sana tidak bisa diurai sehingga proses di-abort. Laporan crash tetap tertulis (bisa dua file: panic asli + "panic in a function that cannot unwind").
- **CSP tidak berlaku di `tauri dev`**: cek CSP selalu lewat build (`ci:local` → E2E).
- **Build debug harus lewat `bun run test:e2e`**: `cargo build`/`cargo test` menimpa `target/debug/clipforge.exe` dengan versi yang memuat dev server.
