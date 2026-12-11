# Todo — `ffmpeg-build`

Plan: [plan.md](plan.md) · Spec: [SPEC-ffmpeg-build.md](../SPEC-ffmpeg-build.md)

## Fase 1 — Repo & fondasi build

- [x] **Task 1: Repo aplikasi private + CI bertingkat** · S
  - Acceptance:
    - [x] (Konfirmasi dulu) `gh repo create rizkirchm97/clipforge --private`, remote `origin`, push `main`
    - [x] Proteksi `main` (wajib CI, tanpa push langsung/force-push) — bila GitHub Free menolak untuk repo private, catat di `SPEC.md` dan pakai disiplin lokal
    - [x] `ci.yml` bertingkat: `push` ke branch selain `main` → Linux; `pull_request` ke `main` → Linux + Windows; `push` ke `main` / `workflow_dispatch` → + macOS jalur ringan; `paths-ignore` untuk `**/*.md`, `docs/**`; cache Rust + bun; `concurrency` cancel
    - [x] `scripts/ci.ts` mendukung jalur ringan (`CI_PROFILE=light`: tanpa Playwright, build rilis, E2E)
    - [x] Baseline screenshot Playwright Linux dihasilkan CI lalu di-commit
  - Verify: run CI Linux hijau di GitHub; satu run macOS manual hijau; `bun run ci:local` tetap hijau
  - Files: `.github/workflows/ci.yml`, `scripts/ci.ts`, `SPEC.md`, `tests/ui/app.spec.ts-snapshots/*-linux.png`
  - Dependencies: —
  - Catatan: repo dibuat **publik** oleh pemilik (bukan private); format hash SHA-256 (riwayat lokal dikonversi, isi tiap commit identik); proteksi `main`: wajib check `ubuntu-22.04` + `windows-latest`, tanpa force-push/hapus; admin tetap bisa push merge checkpoint. E2E di CI Windows dilewati (`CI_SKIP_E2E`, lihat SPEC-foundation #23). Run 3 OS hijau: 48670823615.

- [x] **Task 2: Repo publik `clipforge-ffmpeg` — source terkunci + fixture** · M
  - Acceptance:
    - [x] (Konfirmasi dulu) `gh repo create rizkirchm97/clipforge-ffmpeg --public`, folder lokal `C:\JAWA\hustle\clipforge-ffmpeg`
    - [x] `README.md` (Inggris: tujuan, lisensi, cara build ulang, penawaran source LGPL), `LICENSE` BSD-2-Clause "ClipForge contributors"
    - [x] `versions.env`: versi + URL resmi + SHA256 untuk FFmpeg 9.0.3, libass 0.17.5, FreeType 2.15.0, HarfBuzz 15.2.0, FriBidi 1.0.18, Fontconfig 2.18.4, dav1d 1.5.5, zlib 1.4, nv-codec-headers 13.1.15.0, AMF 1.5.3, libvpl 2.17.0
    - [x] `scripts/fetch-sources.sh` mengunduh & memverifikasi; checksum salah → exit ≠ 0
    - [x] `test/caption.ass` + satu font uji OFL; `test/make-fixtures.sh` membuat `sample.h264` dari `testsrc` dengan ffmpeg distro (alat uji saja)
    - [x] Workflow `build.yml` (job `sources` di `ubuntu-22.04`) hijau; `sources.tar.xz` jadi artefak
  - Verify: run workflow hijau; ubah satu SHA256 secara lokal → `fetch-sources.sh` gagal
  - Files: repo publik `README.md`, `LICENSE`, `versions.env`, `scripts/fetch-sources.sh`, `test/*`, `.github/workflows/build.yml`
  - Dependencies: —
  - Catatan: repo publik SHA-256; 12 source (+ Expat, disetujui) terverifikasi di CI run 48696252554; `sources.tar.xz` 54,5 MB; `sample.h264` 1,7 MB.

### Checkpoint A — Repo & source siap
- [x] CI Linux aplikasi hijau; macOS manual sekali hijau
- [x] Repo publik memverifikasi semua source

## Fase 2 — Satu target lengkap

- [x] **Task 3: Linux x64 — dependensi + ffmpeg + `verify.sh`** · L (dipecah per dependensi di commit)
  - Acceptance:
    - [x] `deps/*.sh` membangun statis: zlib, FreeType (FTL), FriBidi, HarfBuzz, Fontconfig, libass, dav1d, nv-codec-headers, libvpl
    - [x] `build.sh linux-x64` mengonfigurasi FFmpeg sesuai spec (`--disable-autodetect --disable-network` …, tanpa OpenH264) dan menghasilkan `ffmpeg-x86_64-unknown-linux-gnu`, `ffprobe-…`, `buildconf-….txt`
    - [x] `verify.sh`: (1) lisensi LGPL 2.1+ dan tanpa `--enable-gpl/version3/nonfree`; (2) `readelf -d` hanya `libc/libm/libpthread/libdl/libva*/libdrm`; (3) encoder `aac`, `h264_nvenc`, `h264_vaapi`, `h264_qsv` ada, `libopenh264/libx264/libx265` tidak ada; filter `subtitles`, decoder `libdav1d/h264/hevc/aac` ada; (4) `rawvideo yuv420p` 1080×1920 + burn-in ASS → ukuran byte per frame tepat; (5) mux `sample.h264` + audio `sine` → MP4, `ffprobe` melihat H.264 + AAC
    - [x] Uji negatif: `verify.sh` gagal pada biner yang dikonfigurasi dengan `--enable-gpl` (dijalankan sekali, hasil dicatat)
  - Verify: job `linux-x64` hijau di `ubuntu-22.04`; ukuran dicatat
  - Files: repo publik `build.sh`, `deps/*.sh`, `verify.sh`, `build.yml`
  - Dependencies: Task 2
  - Catatan: CI run 48702799847 hijau (ubuntu-22.04): ffmpeg+ffprobe 59 MiB; lokal WSL 72 MiB. Uji negatif `--enable-gpl` ditolak (lokal). Lihat keputusan #10 di spec.

### Checkpoint B — Linux x64 lengkap
- [ ] Review artefak, `buildconf`, ukuran

## Fase 3 — Semua target + rilis

- [x] **Task 4: Windows x64 — cross-compile mingw + verify di Windows** · M
  - Acceptance:
    - [x] `build.sh windows-x64` di Ubuntu dengan `mingw-w64` (posix threads), semua dependensi statis, + `amf`, `mediafoundation`, `d3d11va`, `dxva2`
    - [x] Job `verify-windows` di `windows-latest` menjalankan `verify.sh` (Git Bash) atas artefak: dependensi hanya DLL sistem Windows; encoder `h264_nvenc`, `h264_amf`, `h264_qsv`, `h264_mf` ada; uji fungsional (4) dan (5) lolos
  - Verify: kedua job hijau
  - Dependencies: Task 3
  - Catatan: CI run 48707667228 hijau — build di ubuntu-24.04 (mingw GCC 13), verify di windows-latest termasuk encode `h264_mf`: 66 MiB. Lokal (Intel UHD): `h264_mf` dan `h264_qsv` encode nyata berhasil; NVENC/AMF belum dicoba (tidak ada GPU NVIDIA/AMD).

- [x] **Task 5: macOS arm64 + x86_64** · M
  - Acceptance:
    - [x] `build.sh macos-arm64` dan `macos-x64` (`MACOSX_DEPLOYMENT_TARGET=12.0`), + `videotoolbox`, `audiotoolbox`, `coreimage`; libass memakai CoreText
    - [x] `verify.sh`: `otool -L` hanya framework sistem & `libSystem`; `h264_videotoolbox` ada dan encode `testsrc` berhasil; uji fungsional (4)(5) lolos untuk kedua arsitektur (x86_64 lewat Rosetta bila dibangun di arm64)
  - Verify: job macOS hijau untuk kedua arsitektur
  - Dependencies: Task 3
  - Catatan: CI run 48716273191 hijau — arm64 45 MiB, x86_64 55 MiB (diverifikasi lewat Rosetta 2, termasuk encode `h264_videotoolbox`); header Mach-O dicek: arm64 dan x86_64. minos 12.0 dicek di kedua biner.

- [x] **Task 6: Release yang dapat diaudit** · S
  - Acceptance:
    - [x] Job `release` (tag `ffmpeg-*` / `workflow_dispatch`) mengumpulkan 8 biner, `buildconf-*.txt`, `sources.tar.xz`, `THIRD_PARTY.json` (nama, versi, lisensi, URL, teks lisensi), `SHA256SUMS`, laporan ukuran
    - [x] Tanda tangan GPG diverifikasi untuk FFmpeg, libass, FreeType, zlib, Expat (kunci publik pembuat di repo; dicek di CI)
    - [x] Release `ffmpeg-9.0.3-cf1` terbit
  - Verify: unduh Release, `sha256sum -c SHA256SUMS` lolos; ukuran ≤ 80 MB per target (atau ditanyakan)
  - Dependencies: Task 4, 5

### Checkpoint C — Release
- [x] Review Release & ukuran

## Fase 4 — Integrasi aplikasi

- [x] **Task 7: `bun run ffmpeg:fetch` + lock checksum** · S
  - Acceptance:
    - [x] `src-tauri/binaries/ffmpeg.lock.json` berisi tag Release + SHA256 tiap aset (diambil dari `SHA256SUMS`)
    - [x] `scripts/ffmpeg-lock.ts` (`bun run ffmpeg:lock <tag>`): ambil `SHA256SUMS`, `gh attestation verify` tiap biner, tulis lock
    - [x] `scripts/ffmpeg-fetch.ts`: unduh untuk triple OS ini atau `--all`; verifikasi SHA256; file lama tidak ditimpa bila gagal; tidak mengunduh ulang bila sudah cocok; izin eksekusi di macOS/Linux
    - [x] vitest: checksum cocok/salah, file sudah ada, pemetaan triple tiap OS
    - [x] `src-tauri/binaries/` di-`.gitignore` kecuali `ffmpeg.lock.json`
  - Verify: `bun run test`; `bun run ffmpeg:fetch` di Windows sukses; checksum diubah → gagal
  - Dependencies: Task 6

- [ ] **Task 8: Sidecar `externalBin` + CI aplikasi** · S
  - Acceptance:
    - [ ] `tauri.conf.json` `bundle.externalBin: ["binaries/ffmpeg", "binaries/ffprobe"]`; capability tidak diubah (frontend tidak bisa menjalankan sidecar)
    - [ ] `scripts/ci.ts` dan `ci.yml` menjalankan `ffmpeg:fetch` sebelum build
    - [ ] Test Rust (integration) menemukan `ffmpeg` di samping executable dan menjalankan `-version` (dilewati bila biner tidak ada, dengan pesan)
    - [ ] `docs/smoke/ffmpeg-build.md`: cek per OS
  - Verify: `bun run ci:local` hijau; `target/release/ffmpeg.exe -version` jalan; CI Linux aplikasi hijau
  - Dependencies: Task 1, 7

### Checkpoint D — Modul selesai
- [ ] Success criteria spec terpenuhi (Windows lokal + CI Linux; macOS lewat pemicu manual); merge ke `main`; status `SPEC.md`
