# Spec: foundation

> Modul 1 dari [capability map](SPEC.md). Konteks produk: [PRD](docs/PRD.md) · [TD](docs/TD.md) · [ERD](docs/ERD.md) · [Design System](docs/DESIGN-SYSTEM.md). Tidak bergantung pada modul lain. Semua modul desktop dibangun di atasnya.

## Objective
Menyediakan kerangka aplikasi desktop ClipForge yang **bisa dijalankan, dibangun, dan diuji di Windows, macOS, dan Linux**, dengan semua konvensi yang dipakai modul berikutnya sudah ditetapkan: struktur repo, pola error & IPC Rust↔Svelte, design token "Pro-Studio Dark", i18n ID/EN, database SQLite dengan migrasi, logging, crash report opt-in, dan CI yang menegakkan kepatuhan lisensi.

**Pengguna modul ini:** developer modul berikutnya (bukan end-user). Yang dilihat end-user hanya jendela kosong bertema dengan tiga rute placeholder.

**Di luar cakupan:** logika login/lisensi (`licensing`), deteksi hardware (`hardware-profiler`), FFmpeg (`ffmpeg-build`/`media-engine`), isi layar onboarding/workspace, updater & signing (`release`).

## Tech Stack
| Lapisan | Pilihan | Versi (terverifikasi 2026-12-10) | Lisensi |
|---|---|---|---|
| Shell | `tauri` (+ `protocol-asset`), `tauri-build` | 2.13.0 / 2.8.0 | MIT/Apache-2.0 |
| Async / paralel | `tokio`, `rayon` | 1.54.1 / 1.12.0 | MIT |
| Error | `thiserror`, `anyhow` (hanya di `main`/setup) | 2.0.21 / 1.0.105 | MIT/Apache-2.0 |
| Serialisasi | `serde`, `serde_json` | 1.0.230 / 1.0.157 | MIT/Apache-2.0 |
| DB | `rusqlite` (`bundled`), `rusqlite_migration` | 0.43.0 / 2.9.0 | MIT / Apache-2.0 |
| Logging | `tracing`, `tracing-subscriber` (`env-filter`), `tracing-appender` | 0.1.44 / 0.3.23 / 0.2.5 | MIT |
| Frontend | `@sveltejs/kit` + `@sveltejs/adapter-static` (SPA), `svelte` (runes), `vite` | 3.5.2 / 4.0.1 / 5.60.2 / 8.4.2 | MIT |
| Styling | `tailwindcss` + `@tailwindcss/vite` (token via `@theme`) | 4.3.5 | MIT |
| Primitive UI | `bits-ui`, ikon `@lucide/svelte` | 2.24.0 / 1.89.0 | MIT / ISC |
| i18n | `@inlang/paraglide-js` (kompilasi, tanpa runtime berat) | 3.5.1 | MIT |
| Font (self-host, tanpa CDN) | `@fontsource-variable/plus-jakarta-sans`, `@fontsource-variable/jetbrains-mono` | 5.3.1 | OFL-1.1 |
| IPC frontend | `@tauri-apps/api`, `@tauri-apps/cli` | 2.13.0 | MIT/Apache-2.0 |
| Test & cek | `vitest`, `svelte-check`, `typescript` | 5.1.2 / 4.7.9 / **6.0.x** | MIT / Apache-2.0 |
| Buka folder OS | `tauri-plugin-opener` + `@tauri-apps/plugin-opener` (capability dibatasi ke folder log/data app) | 2.7.3 | Apache-2.0 OR MIT |
| Test UI (dev) | `@playwright/test` (frontend + `mockIPC`), `webdriverio` + `@wdio/*` + `tauri-driver` (E2E app asli) | 1.65.2 / 10.2.0 / 2.2.0 | Apache-2.0 / MIT / Apache-2.0 OR MIT |
| Kepatuhan lisensi | `cargo-deny` (Rust), `license-checker-rseidelsohn` (npm) | 0.22 / 5.0.1 | MIT/Apache / BSD-3 |

MSRV Rust: **1.92** (tauri 2.13). Naikkan bila modul berikutnya menambah crate dengan MSRV lebih tinggi (mis. sysinfo 0.40 → 1.95).

> SvelteKit sudah major v3 dan Paraglide v3: konfigurasi SPA (`adapter-static` + fallback, `ssr = false`) dan setup Paraglide **wajib dicek ke dokumentasi resmi** saat implementasi, bukan dari ingatan.
>
> **Temuan i18n (Task 8, 2026-12-10):** Paraglide 3 memakai *custom client strategy* `custom-clipforge` (lalu `baseLocale` en) — locale dibaca dari `settings` SQLite lewat `app_bootstrap` dan disimpan lewat command `set_locale` (hanya `en`/`id`). Ganti bahasa = simpan lalu reload dokumen (perilaku default `setLocale`); tanpa strategi `url`/`cookie`, jadi tidak perlu hook `reroute`. `@inlang/cli` dari generator dibuang; kelengkapan key `id`/`en` dijaga vitest. Import TS lewat `#lib` wajib berakhiran `.js`.
>
> **Temuan scaffold (Task 2, 2026-12-10):** template resmi `sv` 1.9 memakai **TypeScript 6** (belum 7) — diikuti. SvelteKit 3 tidak lagi memakai `svelte.config.js`; konfigurasi (adapter, compilerOptions) ada di plugin `sveltekit()` dalam `vite.config.ts`. Alias `$lib` diganti package imports **`#lib`**. Vite harus mengabaikan `target/` dan `src-tauri/` (EBUSY saat cargo menulis).

## Commands
```bash
bun install                                   # dependensi frontend
bun run tauri dev                             # jalankan app (hot reload)
bun run tauri build                           # installer lokal (belum signed)
bun run check                                 # svelte-check + tsc
bun run test                                  # vitest
bun run lint:licenses                         # license-checker-rseidelsohn --onlyAllow ... --excludePrivatePackages
bun run lint:css                              # gagal bila ada backdrop-filter di src/

cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cargo deny check licenses
```

## Project Structure
```
clipforge/
├── SPEC.md, SPEC-*.md          → capability map + spec per modul
├── docs/ideas/                 → hasil idea-refine
├── Cargo.toml                  → workspace (members: src-tauri; modul lain menambah crates/*)
├── deny.toml                   → whitelist lisensi + pengecualian MPL-2.0 per-crate (dependensi inti Tauri)
├── package.json, bun.lock, vite.config.ts (konfigurasi SvelteKit 3), tsconfig.json, prettier.config.js
├── scripts/lint-css.ts         → gagal bila ada backdrop-filter di src/
├── project.inlang/, messages/{id,en}.json   → sumber teks i18n
├── src/                        → SvelteKit SPA
│   ├── app.html
│   ├── app.css                 → @theme token Pro-Studio Dark + @font-face
│   ├── lib/
│   │   ├── ipc.ts              → wrapper invoke bertipe + tipe AppError
│   │   └── components/         → komponen bersama; foundation hanya membuat TitleBar.svelte
│   └── routes/
│       ├── +layout.ts          → ssr = false
│       ├── +layout.svelte      → memuat app.css, memanggil app_bootstrap, mengarahkan rute
│       ├── login/+page.svelte       (placeholder → licensing)
│       ├── onboarding/+page.svelte  (placeholder → onboarding)
│       └── workspace/+page.svelte   (placeholder → workspace-ui)
├── src-tauri/
│   ├── Cargo.toml, build.rs, tauri.conf.json, capabilities/default.json
│   ├── icons/                  → source.svg (placeholder) + hasil `tauri icon`
│   └── src/
│       ├── main.rs             → tipis: memanggil clipforge_lib::run()
│       ├── lib.rs              → Builder, setup, registrasi command
│       ├── error.rs            → AppError (thiserror + Serialize {code, message})
│       ├── state.rs            → AppState (koneksi DB, setting)
│       ├── db.rs + migrations/0001_init.sql
│       ├── settings.rs         → locale, crash_report_opt_in
│       └── logging.rs          → file log berotasi + panic hook
└── .github/workflows/ci.yml    → matriks windows-latest, macos-latest, ubuntu-22.04
```
Modul lain menambah folder di `src-tauri/src/<module>/` dan `crates/` sendiri — foundation tidak membuat folder kosong untuk mereka.

## Code Style

**Rust — error & command:**
```rust
// src-tauri/src/error.rs
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("invalid setting value: {0}")]
    InvalidSetting(String),
}

impl AppError {
    /// Stabil, dipakai frontend sebagai key i18n: `error_<code>`.
    pub const fn code(&self) -> &'static str {
        match self {
            Self::Db(_) => "db",
            Self::InvalidSetting(_) => "invalid_setting",
        }
    }
}

impl serde::Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut st = s.serialize_struct("AppError", 2)?;
        st.serialize_field("code", self.code())?;
        st.serialize_field("message", &self.to_string())?;
        st.end()
    }
}

// Setiap command: async bila menyentuh I/O, mengembalikan Result<_, AppError>.
#[tauri::command]
pub async fn set_locale(state: tauri::State<'_, AppState>, locale: String) -> Result<(), AppError> {
    settings::set_locale(&state.db, &locale)
}
```
- `snake_case` untuk command & field Rust; DTO ke frontend memakai `#[serde(rename_all = "camelCase")]`.
- `unwrap_used = "deny"`, `expect_used = "warn"` di `[workspace.lints.clippy]`; `expect` hanya untuk invariant yang dibuktikan di komentar.
- `anyhow` hanya di `lib.rs::run()`/setup; modul memakai enum `thiserror` sendiri yang dikonversi ke `AppError`.
- Kerja CPU berat → `rayon` di dalam `tokio::task::spawn_blocking`; jangan memblok runtime tokio.

**Svelte 5 — runes, token, i18n:**
```svelte
<script lang="ts">
  import { m } from '#lib/paraglide/messages';
  let { score }: { score: number } = $props();
  const tone = $derived(score >= 80 ? 'text-status-gpu' : score >= 60 ? 'text-status-cpu' : 'text-muted');
</script>

<div class="rounded-md bg-elevated px-2 py-1">
  <span class="text-xs text-muted">{m.virality_label()}</span>
  <span class="font-mono tabular-nums {tone}">{score}</span>
</div>
```
- Hanya runes (`$state`, `$derived`, `$props`, `$effect`); tanpa store legacy.
- Semua teks yang terlihat pengguna lewat `m.*()` (Paraglide); tidak ada string literal di markup.
- Warna hanya dari token `@theme`; **tanpa `backdrop-filter`**; angka (timecode, skor, %, MB/s) wajib `font-mono tabular-nums`.
- Prettier default + `prettier-plugin-svelte` + `prettier-plugin-tailwindcss`.

## Design Tokens (`src/app.css`)
Sumber kebenaran: [docs/DESIGN-SYSTEM.md §2](docs/DESIGN-SYSTEM.md#2-token). Foundation mengimplementasikan **seluruh** token di sana (warna termasuk varian `-strong`/`-fg` hasil koreksi kontras WCAG, tipografi, spasi, radius, gerak, layout) ke `@theme` di `src/app.css`, tanpa menambah atau mengubah nilai. Contoh kode di spec ini memakai nama token tersebut.

## Perilaku yang ditetapkan
1. **Bootstrap:** command `app_bootstrap` → `{ locale, crashReportOptIn, route }`. Di foundation `route` selalu `"login"`; `licensing` dan `onboarding` kelak yang menentukannya. Frontend mengarahkan ke rute tersebut sebelum render.
2. **Jendela:** ukuran awal 1440×900, **minimum 1024×640** (muat di area kerja laptop 1080p @150% = 1280×688; di bawah lebar 1280 panel kiri/kanan workspace bisa dilipat — dikerjakan `workspace-ui`; diubah dari 1280×720 pada 2026-12-10), latar `canvas` sejak frame pertama (tanpa kilatan putih). **Hanya tema gelap** — tidak ada toggle tema.
3. **Title bar custom** yang menyatu dengan top bar 48px (komponen `TitleBar.svelte` dipakai di semua rute):
   - macOS: `titleBarStyle: "Overlay"` + judul tersembunyi; traffic lights native tetap ada, konten diberi padding kiri agar tidak tertutup.
   - Windows: `decorations: false` (via `tauri.windows.conf.json`); tombol minimize / maximize-restore / close sendiri (ikon Lucide, area klik ≥ 44×32 px, close hover `danger`).
   - Linux: dekorasi native OS; top bar 48px tanpa tombol jendela sendiri.
   - Area kosong top bar = `data-tauri-drag-region`; double-click = maximize/restore.
   - Capability hanya menambah izin window yang dipakai (`start-dragging`, `minimize`, `toggle-maximize`, `close`, `is-maximized`).
   - Diterima: Snap Layouts Windows 11 (hover tombol maximize) tidak muncul dengan tombol custom; snap via drag ke tepi layar & `Win+Arrow` tetap berfungsi.
4. **Database:** `clipforge.db` di direktori **local** app-data OS (Tauri `app_local_data_dir`: Windows `%LOCALAPPDATA%\app.clipforge.desktop`) — juga lokasi file besar modul berikutnya (proxy, audio, model), agar tidak ikut profil roaming; `PRAGMA journal_mode=WAL`, `foreign_keys=ON`; migrasi via `rusqlite_migration` dijalankan saat startup, idempoten. Skema awal: tabel `settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`. Tabel domain dibuat oleh modul pemiliknya.
5. **i18n:** default mengikuti locale OS yang dibaca WebView lewat `navigator.languages` (`id*` → ID, selain itu EN; tanpa crate tambahan); pilihan pengguna disimpan di `settings` dan bertahan setelah restart.
6. **Logging:** `tracing` ke file harian berotasi di direktori log OS, simpan 7 hari; level default `info`, bisa diubah via `CLIPFORGE_LOG`. Log **tidak boleh** memuat path file pengguna penuh, API key, token, atau isi transkrip.
7. **Crash report:** panic hook selalu menulis laporan lokal (pesan panic, backtrace, versi app, OS) ke direktori log. Pengiriman ke `POST /crash` di license-server hanya bila `crashReportOptIn = true` (default **false**); laporan yang dikirim tidak memuat path file pengguna maupun isi media/transkrip.
8. **Gagal start:** bila inisialisasi (DB, direktori data) gagal, jendela tetap dibuka; `app_bootstrap` mengembalikan `AppError` dan frontend menampilkan layar "Gagal memulai" berisi kode error, lokasi folder log, dan tombol buka folder log. Tidak ada `panic`/`expect` untuk kegagalan yang bisa terjadi di perangkat pengguna.
9. **Keamanan Tauri:** CSP ketat (`default-src 'self'`; `style-src 'self'` dengan pengecualian **hanya atribut** `style-src-attr 'unsafe-inline'` untuk route announcer internal SvelteKit (disetujui 2026-12-10); `object-src 'none'`, `form-action 'none'`; `media-src`/`img-src` hanya `self`, `asset:`, `http://asset.localhost`, `blob:`, `data:`; `connect-src` hanya `ipc:` dan `http://ipc.localhost`); capability `default.json` hanya memberi izin yang dipakai; asset protocol **scope kosong** di foundation (diisi `media-engine` per file yang diimpor).

## Testing Strategy
| Level | Alat | Lokasi | Cakupan |
|---|---|---|---|
| Unit Rust | `cargo test` | `#[cfg(test)]` di file yang sama | Serialisasi `AppError` (`code`/`message`), set/get setting, penyusunan & sanitasi crash report |
| Integrasi Rust | `cargo test` | `src-tauri/tests/` | Migrasi pada DB baru dan DB versi lama (idempoten), WAL aktif |
| Unit TS | `vitest` | `src/**/*.test.ts` | Wrapper `ipc.ts` memetakan error `{code,message}` ke key i18n; deteksi locale dari `navigator.languages`; token `app.css` identik dengan Design System |
| UI frontend | Playwright | `tests/ui/*.spec.ts` | Frontend di Chromium via `vite preview`, backend dipalsukan `mockIPC` (`@tauri-apps/api/mocks`): rute bootstrap, layar gagal-start, ganti bahasa, token/font terpakai, screenshot regression per OS |
| E2E app asli | WebdriverIO + `tauri-driver` | `tests/e2e/*.spec.ts` | Build debug asli di **Windows & Linux** (macOS tidak didukung WebDriver): jendela terbuka di `/login`, ukuran minimum, tombol jendela (Windows), bahasa bertahan setelah restart |
| Tipe | `svelte-check` | — | Nol error & nol warning |
| Smoke manual | checklist | `docs/smoke/foundation.md` | Sisa yang tidak bisa diotomasi: drag jendela dengan mouse, traffic lights macOS, penilaian estetika |

Tidak ada target coverage persentase; aturannya: setiap logika non-trivial (cabang, parser, migrasi) punya test. Penilaian estetika tetap oleh manusia di checkpoint visual, memakai screenshot yang dihasilkan test UI. Baseline screenshot dibuat per OS (rendering font berbeda).

## Repo & Git Workflow
- **Hosting:** GitHub private, **dibuat nanti**. Untuk sekarang repo git **lokal saja**; workflow CI ditulis di `.github/workflows/ci.yml` dan mulai berjalan setelah remote ditambahkan. Sampai saat itu, semua pemeriksaan CI dijalankan lokal sebelum merge.
- **Trunk-based:** branch fitur berumur pendek (`feat/<module-id>-<ringkas>`, `fix/...`) → PR ke `main`. `main` diproteksi: wajib lolos CI, tanpa push langsung, tanpa force-push.
- **Commit:** Conventional Commits (`feat(foundation): ...`, `fix(media-engine): ...`) — scope = module id.
- **Merge checkpoint:** `git merge --no-ff` branch fase ke `main` — commit per task tetap utuh untuk revert, merge commit menandai checkpoint.
- **Rilis:** tag semver `vX.Y.Z` di `main`; CHANGELOG dibuat dari commit. Branch `release/X.Y` hanya bila perlu hotfix versi lama.

## Boundaries
- **Always:** jalankan `fmt`, `clippy -D warnings`, `cargo test`, `bun run check`, `bun run test` sebelum commit; kerja di branch fitur, bukan langsung di `main`; Conventional Commits dengan scope module id; semua teks lewat i18n; semua warna lewat token; cek lisensi setiap dependensi baru.
- **Ask first:** menambah dependensi apa pun (Rust/npm); mengubah skema DB; mengubah CI; melonggarkan CSP atau capability Tauri; mengubah/menambah design token; menaikkan MSRV.
- **Never:** dependensi GPL/AGPL/SSPL/non-komersial; commit secret, key, atau `.env`; `backdrop-filter` di UI; memuat font/skrip dari CDN (app harus jalan offline); mengirim data media/transkrip ke server mana pun; `unwrap()` di kode non-test.

## Success Criteria
> Status 2026-12-10: diverifikasi di **Windows** termasuk drag title bar dan batas 1024×640 (dicek manual di Checkpoint D); macOS/Linux **menunggu remote**. Rincian per OS: `docs/smoke/foundation.md`.

- [ ] `bun run tauri dev` membuka jendela bertema Pro-Studio Dark di Windows, macOS, dan Linux; rute awal `login` tampil tanpa kilatan putih.
- [ ] Jendela tidak bisa diperkecil di bawah 1024×640.
- [ ] Title bar custom berfungsi di Windows dan macOS: drag memindahkan jendela, double-click maximize/restore, tombol min/max/close (Windows) dan traffic lights (macOS) bekerja, tidak ada title bar native yang tampil. Linux memakai dekorasi native (resize/snap/tema GTK dari OS), top bar 48px tetap tampil di bawahnya tanpa tombol jendela sendiri.
- [ ] Ganti bahasa ID↔EN mengubah semua teks placeholder seketika dan bertahan setelah restart.
- [ ] `clipforge.db` dibuat di app-data dengan WAL aktif; menjalankan app dua kali tidak mengubah versi skema (test integrasi hijau).
- [ ] Command yang gagal sampai di frontend sebagai `{code, message}` dan ditampilkan lewat teks i18n `error_<code>` (test vitest hijau).
- [ ] Panic yang dipicu sengaja (build debug, command `debug_panic`) menghasilkan file laporan di direktori log dan tidak mengirim apa pun saat opt-in mati.
- [ ] Semua pemeriksaan CI lolos **lokal** (OS pengembang); file workflow untuk 3 OS siap dipakai begitu remote GitHub dibuat: fmt, clippy, cargo test, cargo deny, svelte-check, vitest, lint:licenses, lint:css, dan `tauri build --no-bundle`.
- [ ] `cargo deny check licenses` dan `bun run lint:licenses` lolos; daftar lisensi yang diizinkan tercatat di `deny.toml` dan `package.json`.

## Keputusan (dijawab 2026-12-10)
1. **Crash report opt-in** dikirim ke endpoint `POST /crash` di `license-server` (kontraknya didefinisikan di `SPEC-license-server.md`). Foundation hanya menulis laporan lokal + menyimpan setting opt-in; pengiriman diimplementasikan setelah endpoint tersedia.
2. **Bundle identifier:** `app.clipforge.desktop` (permanen). Disarankan membeli domain `clipforge.app` sebelum rilis.
3. **Font UI:** Plus Jakarta Sans (Tokotype, OFL-1.1) self-host; JetBrains Mono untuk angka (timecode, skor, %).
4. **Repo:** GitHub private + Actions; trunk-based dengan `main` terproteksi (lihat Repo & Git Workflow).
5. **Title bar:** custom, menyatu dengan top bar 48px.
6. **Tema:** gelap saja.
7. **Repo:** git lokal dulu; remote GitHub private & proteksi `main` diatur setelah repo dibuat.
8. **Ikon aplikasi:** placeholder SVG sesuai token → `tauri icon`; aset final di modul `release`.
9. **Microcopy:** tanpa kata ganti orang (lihat Design System §8).
10. **Lokasi data:** local app-data (bukan roaming).
11. **Gagal start:** layar error di jendela app, tanpa dependensi baru.
12. **Merge:** `--no-ff` di setiap checkpoint.
13. **Title bar Linux native:** `decorations: false` di Linux sering menghilangkan tepi resize dan bayangan (GNOME Wayland); Linux tetap memakai dekorasi OS, custom hanya Windows + macOS.
14. **Test UI otomatis:** Playwright + `mockIPC` untuk frontend (3 OS) dan WebdriverIO + `tauri-driver` untuk E2E app asli (Windows & Linux). Dependensi dev ini disetujui 2026-12-10.
15. **Buka folder log:** `tauri-plugin-opener` (disetujui 2026-12-10), dipakai ulang modul `export` untuk "Tampilkan di folder".
16. **Drag & resize jendela:** diverifikasi manual di Checkpoint D (input sintetis tidak mencapai loop move/size OS).
17. **CSP hanya ditegakkan di build, bukan `tauri dev`** (WebView memuat dev server langsung). Verifikasi CSP memakai build debug + WebView2 remote debugging (CDP); dicek ulang otomatis di E2E (Task 12b).
18. **E2E tanpa `@wdio/tauri-service`** (dicoba 2026-12-10): service 1.5.1 hanya untuk WebdriverIO 9 dan tanpa plugin di dalam app terus mengulang perintah sampai klik macet. Dipakai rangkaian manual: WebdriverIO 10 + `tauri-driver`, msedgedriver yang cocok dengan WebView2 diunduh otomatis lewat `edgedriver` (MIT).
19. **`CLIPFORGE_DATA_DIR` hanya di build debug:** E2E mengarahkan data & log ke folder sementara (Windows mengambil folder data dari API sistem, bukan env). Build rilis tidak bisa dialihkan.
20. **Allowlist lisensi npm** ditambah `Zlib` dan `PSF-2.0` (permisif); `@promptbook/utils` (CC-BY-4.0, dependensi WebdriverIO, tidak ikut ke app) dikecualikan.
21. **Semua Tauri command `async` dan isinya dibungkus `guard(...)`** (disetujui 2026-12-10). Command sinkron berjalan di thread utama WebView2: panic di sana meng-abort seluruh app. Di command async tanpa `guard`, panic memutus IPC, JS Tauri mengulang lewat jalur cadangan (command jalan dua kali) lalu menggantung. Dengan `guard`, panic → `AppError::Internal` (`code: "internal"`), laporan crash tetap ditulis hook, app tetap hidup. Berlaku untuk semua modul berikutnya.
22. **Ukuran minimum jendela 1024×640** (disetujui 2026-12-10). Di laptop 1920×1200 @150% (logis 1280×800) batas lama 1280×720 sama dengan lebar layar sehingga jendela tidak bisa di-resize, dan di 1080p @150% lebih tinggi dari area kerja (1280×688). Resize Windows tanpa dekorasi lewat bingkai bayangan ±8 px **di luar** tepi terlihat (hit-test OS terverifikasi).
23. **E2E di CI (2026-12-11):** WebView2 di runner Windows GitHub tidak pernah membuka port DevTools (`DevToolsActivePort file doesn't exist`, tauri-apps/tauri#10670; satu percobaan perbaikan gagal), jadi CI Windows memakai `CI_SKIP_E2E=1`. E2E tetap jalan di CI Linux dan wajib lolos lewat `bun run ci:local` di Windows lokal pada setiap checkpoint.

## Open Questions
Tidak ada.
