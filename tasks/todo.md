# Todo: foundation

> Plan: [plan.md](plan.md) · Spec: [SPEC-foundation.md](../SPEC-foundation.md)
> Definition of Done tiap task: acceptance terpenuhi, verifikasi dijalankan & hasilnya dilaporkan, tidak ada `unwrap()` non-test, teks lewat i18n (mulai Task 8), commit Conventional Commits `…(foundation): …`.

## Fase 1 — Kerangka (`feat/foundation-scaffold`)

- [x] **Task 1: Inisialisasi repo git lokal** · XS
  - Acceptance:
    - [ ] `git init` dengan branch `main`; commit awal berisi `SPEC*.md`, `docs/`, `tasks/`
    - [ ] `.gitignore` (target/, node_modules/, build/, .svelte-kit/, *.db, .env*), `.gitattributes` (`* text=auto eol=lf`), `.editorconfig`
  - Verify: `git status` bersih; `git log --oneline` menampilkan 1 commit
  - Files: `.gitignore`, `.gitattributes`, `.editorconfig`
  - Dependencies: —

- [x] **Task 2: Scaffold Tauri v2 + SvelteKit 3 SPA yang membuka jendela** · M (sebagian besar hasil generator)
  - Acceptance:
    - [ ] SvelteKit SPA (`adapter-static` + fallback, `ssr = false`) dikonfigurasi sesuai dokumentasi resmi SvelteKit 3; `bun run build` menghasilkan folder statis
    - [ ] Workspace Cargo root (`members = ["src-tauri"]`, `edition 2024`, `rust-version 1.92`); `identifier = app.clipforge.desktop`; `main.rs` tipis memanggil `clipforge_lib::run()`
    - [ ] `bun run tauri dev` membuka jendela berisi halaman Svelte; `bun run check` lolos (bila TS 7 tidak kompatibel: pin versi yang didukung & catat di spec)
  - Verify: `bun run build` · `bun run check` · `cargo check --workspace` · manual: jendela terbuka di Windows
  - Files: `package.json`, `svelte.config.js`, `vite.config.ts`, `Cargo.toml`, `src-tauri/{Cargo.toml,tauri.conf.json,src/main.rs,src/lib.rs}` (+ file generator)
  - Dependencies: Task 1

- [x] **Task 3: Kepatuhan lisensi otomatis** · S
  - Acceptance:
    - [ ] `deny.toml` dengan allowlist permisif + pengecualian MPL-2.0 per-crate untuk dependensi inti Tauri; `cargo deny check licenses` lolos
    - [ ] Skrip `lint:licenses` (`license-checker-rseidelsohn --onlyAllow … --excludePrivatePackages`) lolos; allowlist tercatat di `package.json`
    - [ ] Skrip `lint:css` gagal bila `backdrop-filter` ada di `src/` (diuji dengan file sementara)
  - Verify: `cargo deny check licenses` · `bun run lint:licenses` · `bun run lint:css`
  - Files: `deny.toml`, `package.json`
  - Dependencies: Task 2

### ✅ Checkpoint A — Kerangka hidup
- [x] Jendela terbuka via `bun run tauri dev`; semua perintah Task 2–3 hijau
- [x] Merge `feat/foundation-scaffold` → `main` (`--no-ff`); review bersama sebelum Fase 2

## Fase 2 — Konvensi inti (`feat/foundation-core`)

- [x] **Task 4: `AppError` + lint workspace** · S
  - Acceptance:
    - [ ] `[workspace.lints.clippy]` `unwrap_used = "deny"`, `expect_used = "warn"`; `src-tauri` mewarisi `[lints] workspace = true`
    - [ ] `AppError` (thiserror) dengan `code()` stabil dan `Serialize` → `{code, message}`
    - [ ] Unit test: setiap varian menghasilkan `code` yang diharapkan & JSON berbentuk `{code, message}`
  - Verify: `cargo test -p clipforge` · `cargo clippy --workspace --all-targets -- -D warnings`
  - Files: `Cargo.toml`, `src-tauri/Cargo.toml`, `src-tauri/src/error.rs`, `src-tauri/src/lib.rs`
  - Dependencies: Task 3

- [x] **Task 5: SQLite + migrasi + settings** · M
  - Acceptance:
    - [ ] `clipforge.db` di direktori **local** app-data (`app_local_data_dir`); `journal_mode=WAL`, `foreign_keys=ON`; migrasi `rusqlite_migration` dijalankan di `db::open` (pemanggilan saat startup dipasang di Task 6 bersama penanganan gagal-start)
    - [ ] Migrasi 1 membuat `settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`; `settings::get/set` bertipe
    - [ ] Test integrasi: DB baru → versi skema 1; menjalankan migrasi dua kali tidak mengubah versi; WAL aktif; set/get round-trip
  - Verify: `cargo test -p clipforge --test db`
  - Files: `src-tauri/src/db.rs`, `src-tauri/src/settings.rs`, `src-tauri/src/state.rs`, `src-tauri/tests/db.rs`, `src-tauri/Cargo.toml`
  - Dependencies: Task 4

- [x] **Task 6: `app_bootstrap` + wrapper IPC + rute placeholder** · M
  - Acceptance:
    - [ ] Command `app_bootstrap` → `{ locale: string | null, crashReportOptIn, route: "login" }` (camelCase)
    - [ ] `src/lib/ipc.ts`: `invoke` bertipe yang melempar `AppError { code, message }`; fungsi `errorMessageKey(code)` → `error_<code>` dengan fallback `error_unknown`
    - [ ] Kegagalan inisialisasi (DB/direktori) tidak membuat app panic: state menyimpan error, `app_bootstrap` mengembalikan `AppError`, frontend menampilkan layar "Gagal memulai" (kode error + lokasi log; tombol buka folder log menyusul di Task 10)
    - [ ] `+layout.svelte` memanggil bootstrap lalu mengarahkan ke `/login`; rute `login`, `onboarding`, `workspace` ada sebagai placeholder
    - [ ] Vitest: pemetaan error & fallback kode tak dikenal
  - Verify: `bun run test` · `bun run check` · manual: app terbuka di `/login`
  - Files: `src-tauri/src/lib.rs`, `src/lib/ipc.ts`, `src/lib/ipc.test.ts`, `src/routes/+layout.svelte`, `src/routes/{login,onboarding,workspace}/+page.svelte`
  - Dependencies: Task 5

### ✅ Checkpoint B — Konvensi inti
- [x] `cargo test --workspace`, `cargo clippy … -D warnings`, `bun run test`, `bun run check` hijau
- [x] App membuka `/login` dari hasil bootstrap; merge `feat/foundation-core` → `main`

## Fase 3 — Tampilan & bahasa (`feat/foundation-ui`)

- [x] **Task 7: Design token + font + tanpa kilatan putih** · S
  - Acceptance:
    - [ ] `src/app.css` berisi seluruh token `docs/DESIGN-SYSTEM.md §2` (warna, font, tipografi, radius, gerak, layout) dalam `@theme`; font Plus Jakarta Sans & JetBrains Mono dari `@fontsource-variable` (tanpa CDN)
    - [ ] Vitest: nilai warna di `app.css` identik dengan blok warna di `DESIGN-SYSTEM.md`
    - [ ] Latar `canvas` sejak frame pertama (`backgroundColor` jendela + style inline `app.html`)
  - Verify: `bun run test` · `bun run lint:css` · manual: tidak ada kilatan putih saat start (Windows)
  - Files: `src/app.css`, `src/app.html`, `src/lib/tokens.test.ts`, `src-tauri/tauri.conf.json`, `package.json`
  - Dependencies: Task 6

- [x] **Task 8: i18n ID/EN (Paraglide)** · M
  - Acceptance:
    - [ ] Paraglide 3 dikonfigurasi sesuai dokumentasi resmi; `messages/id.json` & `messages/en.json` untuk semua teks placeholder + `error_*`; teks ID tanpa kata ganti orang
    - [ ] Locale awal: setting tersimpan → bila kosong, `navigator.languages` (`id*` → id, lainnya en) lalu disimpan via command `set_locale`
    - [ ] Kontrol ganti bahasa sementara di placeholder login; pilihan bertahan setelah restart
    - [ ] Vitest: fungsi deteksi locale (`id`, `id-ID`, `en-US`, `fr`, daftar kosong)
  - Verify: `bun run test` · `cargo test -p clipforge` · manual: ganti bahasa → restart → tetap
  - Files: `project.inlang/settings.json`, `messages/id.json`, `messages/en.json`, `src/lib/locale.ts`, `src/lib/locale.test.ts`
  - Dependencies: Task 6
  - Catatan: perbarui tabel Testing Strategy di `SPEC-foundation.md` (parser locale pindah ke vitest)

- [x] **Task 9: Title bar custom + aturan jendela** · M
  - Acceptance:
    - [ ] Jendela 1440×900, minimum 1280×720; Windows `decorations: false` (via `tauri.windows.conf.json`), Linux dekorasi native; macOS via `tauri.macos.conf.json` `titleBarStyle: "Overlay"` + judul tersembunyi
    - [ ] `TitleBar.svelte` 48 px di layout: area drag, double-click maximize/restore, tombol min/max-restore/close (hanya Windows, ≥ 44×32 px, `aria-label` i18n, close hover `danger`), padding kiri untuk traffic lights (macOS)
    - [ ] Capability hanya `start-dragging`, `minimize`, `toggle-maximize`, `close`, `is-maximized` (+ yang dibutuhkan IPC app)
  - Verify: `bun run check` · manual (Windows): drag, double-click, tiga tombol, resize dari tepi, tidak bisa < 1280×720, tidak ada title bar native
  - Files: `src/lib/components/TitleBar.svelte`, `src/routes/+layout.svelte`, `src-tauri/tauri.conf.json`, `src-tauri/tauri.macos.conf.json`, `src-tauri/capabilities/default.json`
  - Dependencies: Task 7

- [x] **Task 9b: Test UI Playwright + `mockIPC`** · S
  - Acceptance:
    - [ ] `@playwright/test` (dev) + `playwright.config.ts`: `webServer` = `vite build && vite preview`, Chromium saja (WebView2 & WebKitGTK diuji di E2E)
    - [ ] Mock IPC lewat `@tauri-apps/api/mocks` diinjeksi sebelum app jalan (`addInitScript`); tanpa mengubah kode produksi
    - [ ] Test: bootstrap → `/login`; bootstrap error → layar "Gagal memulai" dengan kode error; ganti bahasa ID↔EN mengubah teks & memanggil `set_locale`; latar `canvas` + font Plus Jakarta Sans terpakai
    - [ ] Screenshot regression (`toHaveScreenshot`) untuk login, gagal-start, title bar; baseline per OS di-commit
    - [ ] Script `bun run test:ui`; lisensi tetap lolos `lint:licenses`
  - Verify: `bun run test:ui` hijau; screenshot dilampirkan untuk Checkpoint C
  - Files: `playwright.config.ts`, `tests/ui/*.spec.ts`, `tests/ui/mock-ipc.ts`, `package.json`
  - Dependencies: Task 8, 9

### ✅ Checkpoint C — Visual (Windows)
- [x] Review visual bersama dari screenshot test UI: tema, tipografi, title bar, ganti bahasa
- [x] Merge `feat/foundation-ui` → `main` (drag & resize ditunda ke smoke Checkpoint D)

## Fase 4 — Operasional & rilis lokal (`feat/foundation-ops`)

- [x] **Task 10: Logging berotasi + crash report lokal** · M
  - Acceptance:
    - [ ] `tracing` ke file harian di direktori log OS, simpan 7 file; level via `CLIPFORGE_LOG` (default `info`)
    - [ ] Panic hook menulis laporan JSON (pesan, backtrace, versi app, OS) ke direktori log; home directory pengguna diganti `~` dalam teks laporan
    - [ ] Tombol "Buka folder log" di layar gagal-start via `tauri-plugin-opener`; capability opener hanya untuk folder log app
    - [ ] Command `set_crash_report_opt_in` (default false, disimpan di settings); command `debug_panic` hanya di build debug; tidak ada pengiriman jaringan
    - [ ] Unit test: penyusunan laporan & sanitasi path
  - Verify: `cargo test -p clipforge` · manual: panggil `debug_panic` → file laporan muncul, tidak ada request jaringan
  - Files: `src-tauri/src/logging.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/settings.rs`, `src-tauri/Cargo.toml`
  - Dependencies: Task 5

- [x] **Task 11: CSP + capability minimal** · XS
  - Acceptance:
    - [ ] CSP sesuai spec (perilaku #8); asset protocol aktif dengan scope kosong
    - [ ] Tidak ada pelanggaran CSP di konsol devtools saat app berjalan
  - Verify: `bun run tauri dev` + devtools console bersih
  - Files: `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
  - Dependencies: Task 9

- [x] **Task 12: Ikon placeholder + `tauri build`** · XS
  - Acceptance:
    - [ ] `src-tauri/icons/source.svg` (bentuk sederhana, warna token) → set ikon dari `bun run tauri icon`
    - [ ] `bun run tauri build --no-bundle` sukses
  - Verify: perintah build sukses; ikon tampil di taskbar Windows
  - Files: `src-tauri/icons/source.svg` (+ hasil generator)
  - Dependencies: Task 2

- [x] **Task 12b: E2E app asli (WebdriverIO + `tauri-driver`)** · M
  - Acceptance:
    - [x] `tauri-driver` 2.2 via `cargo install --locked`; `msedgedriver` yang cocok dengan versi WebView2 (Windows) / `WebKitWebDriver` (Linux); skrip setup terdokumentasi
    - [x] `wdio.conf.ts` menjalankan build debug (`tauri build --debug --no-bundle`) dengan data dir sementara agar tidak menyentuh data asli
    - [x] Test: tidak ada pelanggaran CSP di konsol (event `securitypolicyviolation`) dan `fetch` ke host luar diblokir CSP
    - [x] Test: jendela terbuka di `/login`; tombol maximize/restore berfungsi dan min/close ada (Windows); ukuran minimum 1280×720 **tidak bisa** diotomasi (resize lewat WebDriver memotong batas OS) → smoke manual Checkpoint D; bahasa yang dipilih bertahan setelah app di-restart
    - [x] Script `bun run test:e2e`; dilewati otomatis di macOS dengan pesan jelas
  - Verify: `bun run test:e2e` hijau di Windows
  - Files: `wdio.conf.ts`, `tests/e2e/*.e2e.ts`, `src-tauri/src/lib.rs` (override data dir khusus debug), `package.json`, `docs/smoke/foundation.md`
  - Dependencies: Task 9b, 12

- [x] **Task 13: Workflow CI 3 OS + skrip `ci:local`** · S
  - Acceptance:
    - [x] `.github/workflows/ci.yml`: matriks `windows-latest`, `macos-latest`, `ubuntu-22.04` menjalankan fmt, clippy, cargo test, cargo deny, svelte-check, vitest, lint:licenses, lint:css, `test:ui`, `tauri build --no-bundle`, `test:e2e` (Windows & Linux)
    - [x] `bun run ci:local` menjalankan rangkaian yang sama secara lokal dan gagal di langkah pertama yang gagal
  - Verify: `bun run ci:local` hijau di Windows; YAML valid (parse; `actionlint` tidak terpasang); workflow baru benar-benar berjalan setelah remote GitHub dibuat
  - Files: `.github/workflows/ci.yml`, `package.json`
  - Dependencies: Task 8, 10, 11, 12, 12b

- [ ] **Task 14: Checklist smoke + verifikasi akhir** · XS
  - Acceptance:
    - [ ] `docs/smoke/foundation.md` berisi langkah manual per OS untuk setiap success criteria
    - [ ] Semua success criteria spec diverifikasi di Windows dengan bukti (output perintah); kriteria macOS/Linux ditandai *menunggu remote*
  - Verify: `bun run ci:local` + checklist smoke Windows
  - Files: `docs/smoke/foundation.md`, `SPEC.md` (status modul)
  - Dependencies: Task 13

### ✅ Checkpoint D — Foundation selesai
- [ ] Merge `feat/foundation-ops` → `main`
- [ ] Review bersama; status `foundation` di `SPEC.md` → selesai (Windows) / menunggu verifikasi macOS & Linux
