# ClipForge — Capability Map

Indeks spec. Dokumen SDLC tingkat produk (dirujuk oleh setiap `SPEC-<module-id>.md`):

| Dokumen | Isi |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Masalah, persona, metrik, kebutuhan fungsional (FR-*) & non-fungsional (NFR-*), kriteria rilis |
| [docs/TD.md](docs/TD.md) | Arsitektur proses, kontrak IPC/sidecar/sertifikat/API, alur utama, keamanan, CI, ADR |
| [docs/ERD.md](docs/ERD.md) | Skema SQLite lokal & PostgreSQL server |
| [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) | Token, tipografi, layout, komponen, aksesibilitas, microcopy |
| [docs/ideas/clipforge.md](docs/ideas/clipforge.md) | Hasil idea-refine & alasan keputusan |

Module id dikunci — jangan diganti nama. Setiap modul punya `SPEC-<module-id>.md` dan dijalankan **per modul sampai selesai** (spec → plan → implement) sesuai urutan build.

| Module id | Tanggung jawab | Bergantung pada | Repo | Status |
|---|---|---|---|---|
| `foundation` | Workspace, shell Tauri, SvelteKit SPA, design token, i18n ID/EN, SQLite + migrasi, konvensi error/IPC, logging + crash report opt-in, CI | — | desktop | selesai (CI 3 OS hijau) |
| `ffmpeg-build` | Pipeline CI biner `ffmpeg`/`ffprobe` LGPL 3 OS + source & atribusi | — | **clipforge-ffmpeg (publik)** + pengunduh/checksum di desktop | selesai (`ffmpeg-9.0.3-cf1`) |
| `license-server` | Axum: akun, OAuth Google, verifikasi email, reset password, registri 2 perangkat, sertifikat Ed25519 (`kid`), webhook Xendit (Midtrans pasca-rilis), refresh, API admin (TOTP + audit), `POST /crash` (crash report opt-in) | — | **clipforge-server (terpisah)** | spec |
| `web` | SvelteKit: beli lisensi (checkout Xendit), login/daftar/verifikasi/reset, halaman akun & perangkat, halaman admin (TOTP) | license-server | **clipforge-web (terpisah)** | — |
| `licensing` | Login, keyring, verifikasi sertifikat, refresh 30 hari, grace, mode terkunci, lepas perangkat | foundation, license-server | desktop | — |
| `hardware-profiler` | CPU/RAM, uji encode encoder, backend GPU AI, profil eksekusi, ukuran pool rayon | foundation, ffmpeg-build | desktop | — |
| `media-engine` | Job queue (GPU serial), runner FFmpeg + progres, impor + proxy, ekstraksi audio, data waveform, unduh biner OpenH264 Cisco (SHA256) + toggle Pengaturan dengan teks "OpenH264 Video Codec provided by Cisco Systems, Inc." | foundation, hardware-profiler | desktop | — |
| `ai-setup` | Unduh paket model (resume + SHA256), pemilihan provider per tahap, key BYOK di keyring, Test Connection | foundation | desktop | — |
| `transcription` | Sidecar `clipforge-stt`, protokol stdio, adapter BYOK STT, timestamp per kata | media-engine, ai-setup | desktop | — |
| `clip-discovery` | Sidecar `clipforge-llm` + GBNF, sliding window, adapter BYOK LLM, skor virality | transcription, ai-setup | desktop | — |
| `auto-reframe` | YuNet via tract, sampling frame, wajah terbesar + smoothing → keyframe crop | media-engine | desktop | — |
| `captions` | Preset caption, pembuatan ASS dari timestamp kata, edit typo transkrip | transcription | desktop | — |
| `export` | Render 9:16: crop + caption burn-in + encoder terpilih, progres | media-engine, auto-reframe, captions | desktop | — |
| `onboarding` | Wizard 3 langkah | licensing, hardware-profiler, ai-setup | desktop | — |
| `workspace-ui` | NLE 4 zona: feed klip, preview + SafeZoneMask, editor transkrip, timeline waveform | clip-discovery, auto-reframe, captions, export | desktop | — |
| `release` | Tauri updater, installer 3 OS, halaman Open Source Licenses, **review hukum paten codec (wajib; termasuk klausul AVC "personal use" untuk kreator yang dibayar)**, deklarasi `libva2` di paket Linux, **code signing (wajib, terakhir)** | semua | desktop | — |

## Urutan build
1. `foundation` · `ffmpeg-build` · `license-server`
2. `licensing` · `web` · `hardware-profiler` · `ai-setup`
3. `media-engine`
4. `transcription` · `auto-reframe`
5. `clip-discovery` · `captions`
6. `export`
7. `onboarding` · `workspace-ui`
8. `release`

## Asumsi lintas modul (disetujui)
- Frontend memakai `bun`. Backend lisensi: Axum + PostgreSQL + sqlx, repo terpisah; kontrak API & format sertifikat didefinisikan di `SPEC-license-server.md`.
- OAuth v1: Google saja.
- OS minimum: Windows 10 22H2+, macOS 12+ (Apple Silicon & Intel), Ubuntu 22.04+ / Fedora 40+.
- Semua dependensi (Rust & npm) wajib berlisensi permisif; dicek otomatis di CI.
- **GitHub (diputuskan 2026-12-10):** semua repo di akun `rizkirchm97`. `clipforge` (aplikasi) dan `clipforge-server` **private**; `clipforge-ffmpeg` **publik** (hanya skrip build FFmpeg LGPL: Actions gratis tanpa batas di 3 OS sekaligus memenuhi kewajiban source LGPL). Biner FFmpeg diunduh dari GitHub Releases `clipforge-ffmpeg` dengan SHA256 yang dikunci di repo aplikasi. `clipforge-server` berada di `C:\JAWA\hustle\clipforge-server`.
- **FFmpeg (diputuskan 2026-12-10, rincian di `SPEC-ffmpeg-build.md`):** FFmpeg 9.0.x terbaru (saat ini 9.0.3), dibundel di installer sebagai sidecar Tauri `externalBin`; macOS arm64 dan x86_64 terpisah. OpenH264 **tidak** ada di FFmpeg: encoder CPU dibuat di Rust (crate `openh264` tanpa fitur `source`) yang memuat biner resmi Cisco, diunduh terpisah hanya saat dibutuhkan, dengan toggle + teks atribusi Cisco (syarat `BINARY_LICENSE.txt`). Decoder bawaan FFmpeg (H.264, HEVC, AAC, dst.) disertakan; paten codec di luar cakupan Cisco → **konsultasi hukum paten codec wajib sebelum rilis berbayar** (item modul `release`). Nama repo publik: `rizkirchm97/clipforge-ffmpeg`.
- **Repo aplikasi (2026-12-11):** `rizkirchm97/clipforge` dibuat **publik** oleh pemilik untuk sementara (Actions gratis tanpa batas); format hash **SHA-256** (butuh `actions/checkout@v6`+). Kebijakan CI bertingkat tetap berlaku agar siap saat repo dijadikan private.
- **Identitas commit (diputuskan 2026-12-11):** semua repo ClipForge memakai `44348107+rizkirchm97@users.noreply.github.com` (config per repo), bukan email kantor; riwayat lokal sebelum push pertama sudah ditulis ulang (isi tiap commit identik). Bila proteksi branch tidak tersedia untuk repo private di GitHub Free, `main` dijaga lewat disiplin merge di checkpoint + CI.
- **CI hemat kuota (repo private, GitHub Free 2.000 menit/bulan; Windows 2×, macOS 10×):** bertingkat per event — push ke branch fitur: Linux; PR ke `main`: Linux + Windows; merge ke `main` atau dipicu manual: + macOS jalur ringan (tanpa E2E & build rilis). Semua run memakai cache Rust/bun, membatalkan run lama, dan dilewati bila yang berubah hanya dokumen. Windows tetap dicek lokal dengan `bun run ci:local`.
- **license-server (diputuskan 2026-12-11):**
  - Hosting: VPS Indonesia + Docker Compose (API, PostgreSQL, Caddy untuk TLS). Deploy: GitHub Actions membangun image → GHCR private → job manual SSH `docker compose pull && up -d` (migrasi dulu).
  - Secret (kunci privat Ed25519, secret webhook, API key email/OAuth): file `.env` di VPS, **tidak pernah** di repo/image/log. Mitigasi wajib: mode 0600 milik user deploy, `.env` di luar direktori repo, kunci tidak dicetak di log/error/crash, cadangan kunci offline, rotasi lewat `kid`. Catatan: env terlihat lewat `docker inspect`/dump proses oleh siapa pun yang punya akses root/docker di VPS.
  - Pembayaran: Xendit dulu (Invoice/Payment Link: QRIS, e-wallet, VA, kartu); Midtrans pasca-rilis lewat antarmuka `PaymentProvider`.
  - Email transaksional: Resend, di balik trait `Mailer`.
  - Web app (beli, login, halaman akun): repo terpisah `clipforge-web` (SvelteKit); API dan web di subdomain satu domain (cookie `SameSite=Lax`, CORS hanya untuk origin web).
  - Domain: diputuskan nanti; spec memakai placeholder lewat konfigurasi. Wajib ada sebelum OAuth Google & email diuji di staging.
  - Pelepasan perangkat: maks. 3 per lisensi per 30 hari (bergulir); lewat batas → error jelas + kontak support; admin bisa me-reset.
  - Backup: `pg_dump` harian, dienkripsi age, ke object storage S3-compatible (R2/B2), retensi 30 hari, uji restore otomatis bulanan.
  - Admin (refund, lisensi manual, reset batas pelepasan, cabut saat chargeback): halaman admin di `clipforge-web`, wajib peran admin + 2FA (TOTP); setiap aksi admin tercatat di tabel audit.
  - Dev lokal: PostgreSQL lewat `scripts/dev-db.sh` (`podman run`, machine `wegrowth`, container `clipforge-db`, port 5433); produksi memakai `deploy/compose.yml` dengan Docker. Repo `rizkirchm97/clipforge-server` private, format SHA-256.
