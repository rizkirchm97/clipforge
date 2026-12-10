# Implementation Plan: foundation

> Spec: [SPEC-foundation.md](../SPEC-foundation.md) · Task detail & checklist: [todo.md](todo.md)

## Overview
Membangun kerangka aplikasi desktop ClipForge yang bisa dijalankan, dibangun, dan diuji: Tauri v2 + SvelteKit 3 SPA dengan konvensi error/IPC, SQLite + migrasi, design token, i18n ID/EN, title bar custom, logging + crash report lokal, CSP ketat, kepatuhan lisensi otomatis, dan workflow CI. Diverifikasi di Windows (mesin pengembang); macOS/Linux diverifikasi setelah remote GitHub tersedia.

## Architecture Decisions
- **Risiko di depan.** Scaffold (Task 2) dikerjakan sebelum konvensi apa pun: SvelteKit 3, Vite 8, Paraglide 3, dan TypeScript 7 semuanya major baru — ketidakcocokan harus ketahuan di hari pertama, bukan setelah 10 task.
- **Kepatuhan lisensi sejak dependensi pertama** (Task 3), bukan di akhir: setiap task berikutnya langsung terjaga `cargo deny` + `lint:licenses`.
- **Generator resmi untuk scaffold** (`sv create`, `tauri init`) — file hasil generator tidak dihitung sebagai kode tulisan tangan; konfigurasi SPA & Paraglide dicek ke dokumentasi resmi versi terpasang.
- **Deteksi locale OS di frontend** (`navigator.languages` di WebView, yang mengikuti bahasa OS) alih-alih crate Rust baru — tanpa dependensi tambahan. Spec diperbarui: unit test parser locale pindah dari Rust ke vitest.
- **Token drift dijaga test:** vitest membandingkan blok warna `src/app.css` dengan `docs/DESIGN-SYSTEM.md §2`, sehingga dokumen tetap sumber kebenaran.
- **Override per platform via `tauri.macos.conf.json`** untuk title bar Overlay macOS; `tauri.conf.json` dasar memakai `decorations: false` untuk Windows/Linux.
- **Git lokal, trunk-based:** commit awal berisi dokumen di `main`; pekerjaan per fase di branch `feat/foundation-<fase>`, di-merge ke `main` setelah checkpoint lolos.

## Dependency Graph
```mermaid
flowchart TD
    T1[1 Repo init] --> T2[2 Scaffold Tauri + SvelteKit]
    T2 --> T3[3 Kepatuhan lisensi]
    T3 --> T4[4 AppError + lint]
    T4 --> T5[5 SQLite + settings]
    T5 --> T6[6 Bootstrap + IPC + rute]
    T6 --> T7[7 Token + font]
    T6 --> T8[8 i18n]
    T6 --> T9[9 Title bar + jendela]
    T7 --> T9
    T8 --> T9b[9b Test UI Playwright]
    T9 --> T9b
    T5 --> T10[10 Logging + crash lokal]
    T9 --> T11[11 CSP + capability]
    T2 --> T12[12 Ikon placeholder + build]
    T9b --> T12b[12b E2E tauri-driver]
    T12 --> T12b
    T11 --> T13[13 CI workflow + ci:local]
    T12b --> T13
    T12 --> T13
    T8 --> T13
    T10 --> T13
    T13 --> T14[14 Smoke + verifikasi akhir]
```

## Task List

### Fase 1 — Kerangka (branch `feat/foundation-scaffold`)
- [x] Task 1: Inisialisasi repo git lokal
- [x] Task 2: Scaffold Tauri v2 + SvelteKit 3 SPA yang membuka jendela
- [x] Task 3: Kepatuhan lisensi otomatis (Rust + npm)

### Checkpoint A — Kerangka hidup
- [x] `bun run tauri dev` membuka jendela; `cargo deny` & `lint:licenses` lolos; review bersama sebelum lanjut

### Fase 2 — Konvensi inti (branch `feat/foundation-core`)
- [x] Task 4: `AppError` + lint workspace
- [x] Task 5: SQLite + migrasi + settings
- [x] Task 6: `app_bootstrap` + wrapper IPC + rute placeholder

### Checkpoint B — Konvensi inti
- [x] Semua test Rust & vitest hijau; app membuka rute `login` dari hasil bootstrap

### Fase 3 — Tampilan & bahasa (branch `feat/foundation-ui`)
- [x] Task 7: Design token + font + tanpa kilatan putih
- [x] Task 8: i18n ID/EN (Paraglide)
- [ ] Task 9: Title bar custom + aturan jendela
- [ ] Task 9b: Test UI Playwright + `mockIPC` (screenshot untuk review visual)

### Checkpoint C — Visual (Windows)
- [ ] Jendela bertema, bahasa bisa diganti & bertahan, title bar berfungsi; review visual bersama dari screenshot test UI

### Fase 4 — Operasional & rilis lokal (branch `feat/foundation-ops`)
- [ ] Task 10: Logging berotasi + crash report lokal
- [ ] Task 11: CSP + capability minimal
- [ ] Task 12: Ikon placeholder + `tauri build`
- [ ] Task 12b: E2E app asli (WebdriverIO + `tauri-driver`, Windows & Linux)
- [ ] Task 13: Workflow CI 3 OS + skrip `ci:local`
- [ ] Task 14: Checklist smoke + verifikasi seluruh success criteria

### Checkpoint D — Foundation selesai
- [ ] Semua success criteria `SPEC-foundation.md` terpenuhi di Windows; kriteria macOS/Linux ditandai *menunggu remote*; review sebelum modul berikutnya

## Risks and Mitigations
| Risiko | Dampak | Mitigasi |
|---|---|---|
| TypeScript 7 (native) belum didukung `svelte-check` / plugin Vite | Tinggi | Cek di Task 2; bila gagal, pin TypeScript ke major terakhir yang didukung `svelte-check` dan catat di spec |
| SvelteKit 3 / Paraglide 3 berubah dari pola yang dikenal | Sedang | Ikuti dokumentasi resmi versi terpasang (source-driven), bukan ingatan |
| Kilatan putih WebView2 sebelum CSS termuat | Sedang | `backgroundColor` jendela di `tauri.conf.json` + `background` inline di `app.html` |
| `decorations: false` di Windows mengurangi perilaku native (resize, shadow) | Sedang | Uji resize dari tepi & bayangan jendela di Checkpoint C; Snap Layouts sudah diterima hilang |
| macOS & Linux tidak bisa diverifikasi tanpa remote/mesin | Tinggi | Workflow CI siap; kriteria 3 OS ditandai *menunggu remote*, bukan dicentang |
| Transitive dependency dengan lisensi baru (mis. MPL) | Sedang | `cargo deny` per-crate exception; `lint:licenses` allowlist eksplisit; gagal = berhenti & tanya |

## Parallelization
Pengembang tunggal → berurutan. Bila ada sesi paralel: Task 7, 8, dan 10 independen setelah Task 6 (Task 9 menunggu Task 7).

## Aturan Eksekusi Build (disetujui 2026-12-10)
- **Commit:** satu commit Conventional Commits per task di branch fase `feat/foundation-*`, dibuat setelah verifikasi task lolos. Merge ke `main` hanya di checkpoint setelah review. Tidak ada push (repo lokal).
- **Ritme:** task dikerjakan berurutan; berhenti untuk review di Checkpoint A, B, C (review visual), dan D.
- **Versi aplikasi:** `0.1.0` di `package.json`, `src-tauri/Cargo.toml`, dan `tauri.conf.json`; badge login membaca versi asli (`v0.1 • Local Engine`); naik ke `1.0.0` saat rilis berbayar.

## Open Questions
Tidak ada.
