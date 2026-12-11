# Plan — `ffmpeg-build`

Sumber: [SPEC-ffmpeg-build.md](../SPEC-ffmpeg-build.md). Plan modul sebelumnya: [archive/foundation-plan.md](archive/foundation-plan.md).

## Ringkasan

Dua repo:

- **`rizkirchm97/clipforge` (private, aplikasi):** dibuat di Task 1 beserta CI bertingkat hemat kuota; lalu skrip pengambil biner + sidecar Tauri (Task 7–8).
- **`rizkirchm97/clipforge-ffmpeg` (publik, baru):** skrip build FFmpeg 9.0.3 LGPL untuk 4 target, `verify.sh`, dan GitHub Release yang dapat diaudit (Task 2–6).

Irisan vertikal: satu target (Linux x64) dibuat lengkap dulu dari source sampai artefak terverifikasi (Task 3), baru diperluas ke Windows dan macOS. Rilis pertama `ffmpeg-9.0.3-cf1` baru dibuat setelah keempat target hijau.

## Graf ketergantungan

```mermaid
flowchart TD
    T1[T1 Repo aplikasi + CI bertingkat]
    T2[T2 Repo publik: source terkunci + fixture]
    T3[T3 Linux x64: deps + ffmpeg + verify]
    T4[T4 Windows x64: cross-compile + verify di runner Windows]
    T5[T5 macOS arm64 + x86_64 + VideoToolbox]
    T6[T6 Release: artefak, THIRD_PARTY, SHA256SUMS]
    T7[T7 ffmpeg:fetch + lock checksum]
    T8[T8 Sidecar externalBin + CI aplikasi]
    T2 --> T3 --> T4 --> T6
    T3 --> T5 --> T6
    T6 --> T7 --> T8
    T1 --> T8
```

## Fase

| Fase | Task | Checkpoint |
|---|---|---|
| **1. Repo & fondasi build** | T1 Repo aplikasi + CI bertingkat · T2 Repo publik, source terkunci, fixture uji | **A:** CI Linux aplikasi hijau; repo publik mengunduh & memverifikasi semua source |
| **2. Satu target lengkap** | T3 Linux x64 | **B:** artefak Linux lolos `verify.sh` (lisensi, dependensi, encoder, uji fungsional) |
| **3. Semua target + rilis** | T4 Windows · T5 macOS · T6 Release | **C:** Release `ffmpeg-9.0.3-cf1` terbit lengkap; ukuran tercatat |
| **4. Integrasi aplikasi** | T7 `ffmpeg:fetch` · T8 sidecar + CI | **D:** `tauri build --no-bundle` memuat ffmpeg/ffprobe yang jalan; modul selesai |

## Keputusan di plan

- **Verifikasi di OS target, build boleh di tempat lain.** Windows di-cross-compile di Ubuntu, tapi `verify.sh` dijalankan di runner `windows-latest` atas artefak itu (exe harus benar-benar jalan di Windows).
- **Fixture H.264 untuk uji mux** (`sample.h264`) dibuat saat CI di runner Ubuntu memakai `ffmpeg` dari paket distro (build GPL) **hanya sebagai alat uji**, lalu diteruskan sebagai artefak ke job Windows/macOS. Alat itu tidak pernah dirilis atau di-link; isi fixture sintetis (`testsrc`).
- **Iterasi lokal Linux lewat WSL (Ubuntu 26.04)** untuk mempercepat debug resep build; sumber kebenaran tetap runner `ubuntu-22.04` (glibc 2.35).
- **Rilis hanya lewat `workflow_dispatch` / tag `ffmpeg-*`**; push biasa hanya build + verify (repo publik: tanpa batas kuota).

## Aturan eksekusi build

Sama dengan modul foundation: satu commit per task di branch `feat/ffmpeg-build-*` (repo aplikasi) atau langsung bertahap di repo publik sebelum ada rilis, berhenti di setiap checkpoint, merge ke `main` dengan `--no-ff` setelah review. **Membuat repo GitHub dan push dikonfirmasi tepat sebelum dijalankan.**

## Risks and Mitigations

| Risiko | Dampak | Mitigasi |
|---|---|---|
| **Proteksi branch tidak tersedia untuk repo private di GitHub Free** | Sedang | Diverifikasi di Task 1; bila tidak tersedia, `main` dijaga lewat disiplin lokal (merge hanya di checkpoint) + CI; dicatat di spec |
| Cross-compile mingw untuk dependensi (HarfBuzz/meson, libvpl/cmake) gagal | Tinggi | Pola BtbN/media-autobuild sebagai referensi; resep per dependensi terisolasi; Linux dulu agar resep dasar sudah teruji |
| `--disable-autodetect` membuat fitur OS (MF, VideoToolbox) tidak aktif tanpa flag eksplisit | Sedang | Encoder wajib dicek `verify.sh` di setiap target |
| Ukuran > 80 MB | Rendah | `--disable-debug`, strip, matikan komponen tak terpakai (`--disable-filters` + enable seperlunya) bila perlu; penyimpangan ditanyakan |
| Biner macOS x86_64 dibuat di runner Intel yang langka/lambat | Sedang | Cross-compile x86_64 dari runner arm64 (`-arch x86_64`), verifikasi lewat Rosetta di runner arm64 |
| Kuota CI aplikasi (private) terkuras oleh percobaan Task 8 | Sedang | Iterasi pakai `ci:local` di Windows; macOS di repo aplikasi hanya dipicu manual |

## Checkpoint

### Checkpoint A — Repo & source siap
- [x] CI Linux aplikasi hijau di GitHub; macOS dicoba sekali lewat pemicu manual
- [x] Repo publik: semua source terunduh dengan SHA256 cocok; checksum salah membuat build gagal

### Checkpoint B — Linux x64 lengkap
- [ ] `verify.sh` hijau di `ubuntu-22.04`; review artefak & `buildconf`

### Checkpoint C — Release
- [ ] Release `ffmpeg-9.0.3-cf1` lengkap (8 biner + source + THIRD_PARTY + buildconf + SHA256SUMS); ukuran ≤ 80 MB per target

### Checkpoint D — Modul selesai
- [ ] Success criteria `SPEC-ffmpeg-build.md` terpenuhi; merge ke `main`
