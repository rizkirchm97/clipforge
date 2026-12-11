# SPEC — `ffmpeg-build`

> Modul gelombang 1. Bergantung pada: — . Dipakai oleh: `hardware-profiler`, `media-engine`, `export`, `release`.
> Dokumen produk: [PRD](docs/PRD.md) (NFR lisensi & platform), [TD](docs/TD.md) (arsitektur sidecar), keputusan di [SPEC.md](SPEC.md).

## Objective

Menyediakan biner **`ffmpeg` dan `ffprobe` berlisensi murni LGPL v2.1+** untuk 4 target (Windows x64, macOS arm64, macOS x86_64, Linux x64) yang:

- dibangun **dari source dengan versi & checksum terkunci** di repo publik `rizkirchm97/clipforge-ffmpeg` (GitHub Actions gratis tanpa batas untuk repo publik; source + skrip build sekaligus memenuhi kewajiban LGPL),
- memuat encoder GPU/OS (NVENC, AMF, QSV, Media Foundation, VideoToolbox, VAAPI); **tanpa OpenH264** — encoder CPU dibuat di Rust (lihat Keputusan), ffmpeg cukup menyediakan frame mentah lewat pipe dan me-mux stream H.264 hasilnya,
- memuat `libass` untuk burn-in caption ASS dan `dav1d` untuk decode AV1,
- **tidak bisa mengakses jaringan** (`--disable-network`), sesuai prinsip local-first,
- diunduh ke repo aplikasi oleh skrip dengan **SHA256 terkunci** dan dibundel sebagai sidecar Tauri `externalBin`.

Pengguna akhir tidak melihat modul ini langsung; keberhasilannya terlihat saat `hardware-profiler` dan `media-engine` bisa memanggil ffmpeg yang sama di 3 OS.

## Keputusan yang sudah dikunci (SPEC.md, 2026-12-10)

| Topik | Keputusan |
|---|---|
| Versi | FFmpeg **9.0.3** (terbaru di seri 9.0); naik versi lewat satu variabel |
| Lisensi | LGPL v2.1+: tanpa `--enable-gpl`, tanpa `--enable-version3`, tanpa `--enable-nonfree` |
| Distribusi | Dibundel di installer sebagai `externalBin` |
| macOS | arm64 dan x86_64 terpisah |
| OpenH264 | **Tidak ada di ffmpeg.** Encoder CPU = Rust (`openh264` crate, BSD-2, fitur `libloading` saja, **tanpa** fitur `source`) yang memuat biner resmi Cisco 2.7.0; diunduh terpisah oleh aplikasi + toggle + teks atribusi Cisco (modul `media-engine`/`export`, disetujui 2026-12-11) |
| Decoder | Decoder bawaan FFmpeg disertakan; review hukum paten codec wajib sebelum rilis berbayar (modul `release`) |
| Repo | `rizkirchm97/clipforge-ffmpeg` (publik) |

## Tech Stack

### Dependensi yang di-compile (statis ke dalam ffmpeg)

| Library | Versi | Lisensi | Fungsi |
|---|---|---|---|
| FFmpeg | 9.0.3 | LGPL-2.1-or-later | inti |
| libass | 0.17.5 | ISC | render subtitle ASS (`subtitles`/`ass` filter) |
| FreeType | 2.15.0 | FTL (dipilih dari dual FTL/GPLv2) | rasterisasi font untuk libass |
| HarfBuzz | 15.2.0 | MIT | shaping teks |
| FriBidi | 1.0.18 | LGPL-2.1-or-later | teks dua arah |
| Fontconfig | 2.18.4 | MIT-style (HPND) | pencarian font, **Linux saja** (Windows: DirectWrite, macOS: CoreText) |
| Expat | 2.11.0 | MIT | parser XML yang dibutuhkan Fontconfig, **Linux saja** (disetujui 2026-12-11) |
| dav1d | 1.5.5 | BSD-2-Clause | decode AV1 |
| zlib | 1.4 | Zlib | header MOV terkompresi, PNG |
| nv-codec-headers | 13.1.15.0 | MIT | NVENC/NVDEC (driver dimuat dinamis oleh ffmpeg) |
| AMF headers | 1.5.3 | MIT | encoder AMD (runtime dimuat dinamis) |
| libvpl | 2.17.0 | MIT | encoder Intel QSV (dispatcher statis, runtime dimuat dinamis) |

### Dari OS (tidak dibundel)
Media Foundation, D3D11VA/DXVA2 (Windows); VideoToolbox, AudioToolbox, CoreText (macOS); **libva** + driver VAAPI, glibc (Linux).

### Tooling build
GitHub Actions di repo publik. Windows: **cross-compile dari Ubuntu** dengan `mingw-w64` (posix threads) — satu toolchain untuk semua dependensi, hasil bisa direproduksi. macOS: runner `macos-15` (arm64) dan `macos-15-intel` (x86_64), `MACOSX_DEPLOYMENT_TARGET=12.0`. Linux: `ubuntu-22.04` (glibc 2.35, jalan di Ubuntu 22.04+ / Fedora 40+).

## Konfigurasi FFmpeg

Basis (semua OS):

```
--disable-autodetect --disable-gpl --disable-nonfree --disable-network
--disable-doc --disable-ffplay --disable-debug --enable-static --disable-shared
--enable-libass --enable-libfreetype --enable-libharfbuzz --enable-libfribidi
--enable-libdav1d --enable-zlib
```

| OS | Tambahan |
|---|---|
| Windows | `--enable-ffnvcodec --enable-nvenc --enable-nvdec --enable-amf --enable-libvpl --enable-mediafoundation --enable-d3d11va --enable-dxva2` |
| macOS | `--enable-videotoolbox --enable-audiotoolbox --enable-coreimage` (tanpa NVENC/AMF/QSV) |
| Linux | `--enable-ffnvcodec --enable-nvenc --enable-nvdec --enable-vaapi --enable-libvpl --enable-libfontconfig` |

`--disable-autodetect` dipakai supaya tidak ada library tak terduga yang ikut ter-link (mis. GPL yang kebetulan terpasang di runner).

## Commands

Di repo `clipforge-ffmpeg`:

```sh
./build.sh <target>          # target: windows-x64 | macos-arm64 | macos-x64 | linux-x64
./verify.sh <dist-dir>       # pemeriksaan lisensi, dependensi dinamis, encoder, uji encode
```

Workflow: `build.yml` (manual `workflow_dispatch` + tag `ffmpeg-*`) membangun 4 target paralel, menjalankan `verify.sh`, lalu membuat GitHub Release.

Di repo aplikasi `clipforge`:

```sh
bun run ffmpeg:fetch         # unduh biner untuk OS ini (atau --all), cek SHA256, taruh di src-tauri/binaries/
```

## Project Structure

Repo `rizkirchm97/clipforge-ffmpeg` (publik):

```
clipforge-ffmpeg/
├── README.md                 # tujuan, lisensi, cara build ulang (penawaran source LGPL)
├── LICENSE                   # BSD-2-Clause untuk skrip build (FFmpeg tetap LGPL)
├── versions.env              # versi + SHA256 tarball setiap source (satu-satunya tempat versi)
├── build.sh                  # orkestrasi per target
├── deps/<lib>.sh             # resep build per dependensi
├── verify.sh
├── test/caption.ass          # uji burn-in libass
└── .github/workflows/build.yml
```

Aset tiap Release `ffmpeg-<versi>-cf<n>` (mis. `ffmpeg-9.0.3-cf1`):

```
ffmpeg-<triple>[.exe], ffprobe-<triple>[.exe]     # triple: x86_64-pc-windows-msvc, aarch64-apple-darwin,
                                                    #         x86_64-apple-darwin, x86_64-unknown-linux-gnu
sources.tar.xz                                    # semua tarball source + skrip + patch (kewajiban LGPL)
THIRD_PARTY.json                                  # nama, versi, lisensi, URL, teks lisensi tiap komponen
buildconf-<triple>.txt                            # output `ffmpeg -buildconf`
SHA256SUMS
```

Nama file memakai akhiran target triple Tauri (`externalBin` mencari `binaries/ffmpeg-<triple>`). Biner Windows di-compile dengan mingw tapi dinamai triple `-msvc` agar cocok dengan target aplikasi.

Repo aplikasi `clipforge` (perubahan modul ini):

```
scripts/ffmpeg-fetch.ts
src-tauri/binaries/ffmpeg.lock.json   # tag Release + SHA256 tiap aset (di-commit)
src-tauri/binaries/.gitignore         # biner tidak di-commit
src-tauri/tauri.conf.json             # bundle.externalBin: ["binaries/ffmpeg", "binaries/ffprobe"]
src-tauri/capabilities/default.json   # TIDAK diubah: frontend tidak boleh menjalankan sidecar
```

## Perilaku

1. **Build dari source terkunci.** Setiap tarball diunduh dari URL resmi dan dicocokkan dengan SHA256 di `versions.env`; tidak cocok → build gagal. Tidak ada paket sistem yang ikut ter-link kecuali daftar "Dari OS".
2. **Lisensi diperiksa di build, bukan dipercaya.** `verify.sh` gagal bila `ffmpeg -buildconf` memuat `--enable-gpl`, `--enable-nonfree`, atau `--enable-version3`, atau bila `ffmpeg -L` tidak menyebut "GNU Lesser General Public License version 2.1 or later".
3. **Jalur encoder CPU (dipakai encoder Rust).** ffmpeg harus bisa (a) menulis frame `rawvideo` `yuv420p` ke stdout setelah crop/scale/burn-in caption, dan (b) me-mux stream H.264 Annex B dari stdin/file bersama audio ke MP4 dengan `-c copy`. ffmpeg **tidak** memuat `libopenh264`.
4. **Tanpa dependensi dinamis tak terduga.** `verify.sh` mencocokkan output `objdump -p` (Windows), `otool -L` (macOS), `readelf -d` (Linux) dengan allowlist per OS (DLL sistem Windows; framework/`libSystem` macOS; `libc`, `libm`, `libpthread`, `libdl`, `libva*`, `libdrm` Linux).
5. **Encoder wajib ada.** `ffmpeg -encoders` harus memuat: semua OS `aac`, dan **tidak** memuat `libopenh264`/`libx264`/`libx265`; Windows `h264_nvenc`, `h264_amf`, `h264_qsv`, `h264_mf`; macOS `h264_videotoolbox`; Linux `h264_nvenc`, `h264_vaapi`, `h264_qsv`. Filter `subtitles`/`ass` dan decoder `libdav1d`, `h264`, `hevc`, `aac` wajib ada.
6. **Uji fungsional di CI tanpa GPU:** (a) `testsrc` 1080×1920 + burn-in `test/caption.ass` → `rawvideo yuv420p` ke pipe menghasilkan tepat `1080×1920×1,5` byte per frame; (b) `test/sample.h264` (Annex B, di-commit) + audio `sine` → MP4 dengan `-c copy`, lalu `ffprobe` melihat stream H.264 + AAC; (c) macOS: encode `h264_videotoolbox`; Windows/Linux: encoder GPU hanya dicek keberadaannya (runner tanpa GPU).
7. **Rilis dapat diaudit.** Setiap Release memuat `sources.tar.xz`, `THIRD_PARTY.json`, `buildconf-*.txt`, `SHA256SUMS`. `THIRD_PARTY.json` dipakai modul `release` untuk halaman Open Source Licenses.
8. **Pengambilan di repo aplikasi.** `bun run ffmpeg:fetch` membaca `ffmpeg.lock.json`, mengunduh aset untuk triple OS ini (atau semua dengan `--all`), memverifikasi SHA256, dan menaruhnya di `src-tauri/binaries/` dengan izin eksekusi. Checksum salah → gagal tanpa menimpa file lama. Sudah ada & cocok → tidak mengunduh ulang. `ci:local` dan CI aplikasi menjalankannya sebelum build.
9. **Bundling.** `tauri.conf.json` mendaftarkan `externalBin`; `tauri build --no-bundle` di ketiga OS menyertakan ffmpeg & ffprobe di samping executable aplikasi. Belum ada kode Rust yang memanggil ffmpeg (itu `hardware-profiler`/`media-engine`); modul ini hanya memastikan biner ada dan bisa dijalankan dari path sidecar.
10. **Ukuran.** Target ffmpeg + ffprobe ≤ 80 MB per target (tanpa kompresi); diukur dan dicatat di setiap Release.

## Code Style

- Skrip build: POSIX `sh`/`bash` dengan `set -euo pipefail`; satu file resep per dependensi, fungsi kecil, tanpa logika tersembunyi di YAML (workflow hanya memanggil `build.sh`/`verify.sh`).
- `ffmpeg-fetch.ts`: TypeScript, mengikuti gaya `scripts/ci.ts`.

## Testing Strategy

| Level | Alat | Lokasi | Cakupan |
|---|---|---|---|
| Verifikasi build | `verify.sh` | repo ffmpeg, CI 4 target | Perilaku #2, #4, #5, #6 |
| Skrip fetch | vitest | repo aplikasi `scripts/ffmpeg-fetch.test.ts` | checksum cocok/salah, file sudah ada, triple tiap OS |
| Integrasi aplikasi | E2E/manual | repo aplikasi | `tauri build --no-bundle` memuat sidecar; `ffmpeg -version` dari folder build jalan |

## Boundaries

- **Always:** versi & SHA256 hanya di `versions.env` / `ffmpeg.lock.json`; setiap Release lolos `verify.sh`; source lengkap ikut di Release; biner tidak pernah di-commit ke repo aplikasi.
- **Ask first:** menambah library/codec baru; mengaktifkan jaringan; menaikkan versi major FFmpeg; mengubah allowlist dependensi dinamis; mengubah capability Tauri untuk sidecar.
- **Never:** `--enable-gpl`, `--enable-version3`, `--enable-nonfree`; libx264/libx265/fdk-aac atau library GPL apa pun; OpenH264 di dalam ffmpeg; mengompilasi OpenH264 dari source (termasuk fitur `source` crate `openh264` di aplikasi); membundel biner Cisco di installer; yt-dlp/downloader; memakai biner FFmpeg buatan pihak ketiga.

## Success Criteria

- [ ] Workflow repo publik menghasilkan Release `ffmpeg-9.0.3-cf1` berisi 8 biner (4 target × ffmpeg/ffprobe), `sources.tar.xz`, `THIRD_PARTY.json`, `buildconf-*.txt`, `SHA256SUMS`.
- [ ] `verify.sh` hijau di keempat target (lisensi LGPL 2.1+, allowlist dependensi, encoder wajib, uji fungsional).
- [ ] Jalur encoder CPU siap: frame `rawvideo` keluar lewat pipe dan stream H.264 Annex B bisa di-mux dengan audio (Perilaku #3, #6).
- [ ] `bun run ffmpeg:fetch` di Windows mengunduh & memverifikasi biner; checksum yang diubah membuat fetch gagal.
- [ ] `bun run tauri build --no-bundle` di Windows menyertakan `ffmpeg.exe`/`ffprobe.exe` dan keduanya jalan dari folder hasil build; macOS/Linux lewat CI aplikasi.
- [ ] Ukuran ffmpeg + ffprobe per target tercatat dan ≤ 80 MB (atau penyimpangan disetujui).

## Keputusan (dijawab 2026-12-11)

1. **Encoder CPU di Rust**, bukan shim C atau ffmpeg kedua: tidak ada kode C milik ClipForge. Syarat lisensi biner Cisco (`openh264.org/BINARY_LICENSE.txt`) dipenuhi di modul `media-engine`/`export`: (1) biner diunduh terpisah dari Cisco ke perangkat pengguna, tidak dibundel; (2) pengguna bisa mengaktifkan/menonaktifkan/mengaktifkan lagi di Pengaturan; (3) di lokasi itu tampil teks "OpenH264 Video Codec provided by Cisco Systems, Inc."; plus SHA256 biner diverifikasi dan CI aplikasi gagal bila fitur `source` crate `openh264` aktif.
2. **Klausul AVC "personal use … does not receive remuneration"** berlaku untuk semua encoder H.264 (termasuk GPU/OS), bukan khusus OpenH264 → masuk agenda review hukum paten codec di modul `release`.
3. **Linux:** `libva2` dideklarasikan sebagai dependensi paket `.deb`/`.rpm`; AppImage memeriksa dan memberi pesan jelas (modul `release`).
4. **Font caption** diputuskan di modul `captions`; modul ini memakai satu font uji OFL.
5. **Repo aplikasi `rizkirchm97/clipforge` (private) dibuat sebagai task pertama plan ini**, beserta proteksi `main` dan CI bertingkat hemat kuota (SPEC.md); create/push tetap dikonfirmasi tepat sebelum dijalankan.
6. **Repo publik `clipforge-ffmpeg` berbahasa Inggris** (README, komentar skrip, pesan commit); `LICENSE` BSD-2-Clause atas nama **"ClipForge contributors"**.
7. **Komponen FFmpeg (2026-12-11):** semua decoder/demuxer/filter bawaan tetap ada; dimatikan: device input/output (`--disable-devices`), dokumentasi, `ffplay`. Tanpa whitelist `--disable-everything`.
8. **Tanda tangan GPG (2026-12-11):** di Task 6, source yang menyediakan tanda tangan (FFmpeg, libass, FreeType, zlib, Expat) diverifikasi dengan kunci publik pembuat yang disimpan di repo publik; dicek di CI sebelum rilis.
9. **Iterasi lokal (2026-12-11):** resep Linux diuji dulu di WSL Ubuntu 26.04 milik pemilik; sumber kebenaran tetap runner `ubuntu-22.04`.
10. **Temuan build Linux (2026-12-11):** (a) Meson dijalankan dari wheel resmi 1.12.1 ber-SHA256 di `versions.env` (`TOOLS`), karena Fontconfig 2.18 butuh ≥ 1.11; (b) `--enable-indev=lavfi` satu-satunya pengecualian dari `--disable-devices` (input virtual, dipakai uji dan berguna untuk audio hening); (c) **untuk modul `export`:** mux H.264 Annex B dari encoder Rust **tanpa `-shortest`** — stream tanpa timestamp membuat `-shortest` membuang audio; potong durasi audio secara eksplisit; (d) dynamic loader `ld-linux-x86-64.so.2` termasuk allowlist glibc.
11. **Toolchain Windows (2026-12-11):** cross-compile memakai paket distro `mingw-w64` (posix threads) di runner **`ubuntu-24.04`** (job Windows saja; job Linux tetap `ubuntu-22.04` demi glibc 2.35). Target minimum **Windows 10** (`_WIN32_WINNT=0x0A00`), sesuai PRD NFR-5. Runtime mingw (libgcc, libstdc++, winpthreads) di-link statis. Iterasi lokal: build di WSL, `verify.sh` di Windows mesin pengembang.
12. **macOS (2026-12-11):** kedua biner (arm64 dan x86_64) dibangun di runner macOS **arm64**; x86_64 lewat `-arch x86_64` dan diverifikasi di runner yang sama lewat **Rosetta 2**. Target minimum **macOS 12** (`MACOSX_DEPLOYMENT_TARGET=12.0`, dicek lewat `minos` di biner). Alat build (nasm, ninja, cmake, pkg-config) dari Homebrew di runner, tidak ikut ke biner; `otool -L` memastikan tidak ada library Homebrew yang ter-link. Meson tetap dari wheel ber-SHA256.
13. **Temuan build macOS (2026-12-11):** (a) FreeType otomatis memakai `/usr/lib/libhvf.dylib` (font Apple HVF, tidak ada di macOS 12) bila tersedia di mesin build → dimatikan dengan `-Dhvf=disabled`; (b) FFmpeg 9.0 tidak punya opsi `--enable-coretext`; libass tetap memakai CoreText lewat library-nya sendiri; (c) filter `coreimage` butuh `--enable-appkit` (framework sistem).
14. **Release (2026-12-11).** Setiap aset Release diberi attestation `actions/attest-build-provenance`; attestation diperiksa saat lock dibuat (lihat #15), bukan di setiap fetch. Source tanpa tanda tangan GPG dari pembuatnya (HarfBuzz, FriBidi, Fontconfig, dav1d, nv-codec-headers, AMF, libvpl) cukup dikunci SHA256 (plus checksum resmi pembuat bila ada); `THIRD_PARTY.json` mencatat `verification: gpg|sha256` per paket. Release dibuat CI sebagai **draft**, diperiksa (`sha256sum -c`, ukuran, THIRD_PARTY.json), lalu diterbitkan setelah disetujui; push tag juga dikonfirmasi dulu.
15. **Lock & fetch (2026-12-11).** `bun run ffmpeg:lock <tag>` mengunduh `SHA256SUMS` Release itu, menjalankan `gh attestation verify` untuk setiap biner, lalu menulis `src-tauri/binaries/ffmpeg.lock.json` (butuh gh hanya di mesin yang memperbarui lock). `bun run ffmpeg:fetch` hanya mencocokkan SHA256 yang terkunci, sehingga developer dan CI cukup memakai bun.
16. **Sidecar di dev & CI (2026-12-11).** `beforeDevCommand`/`beforeBuildCommand` menjalankan `bun run ffmpeg:fetch` lebih dulu, sehingga `bun run tauri dev` langsung jalan (internet hanya saat pertama kali atau setelah lock berubah). CI aplikasi meng-cache `src-tauri/binaries/` dengan `actions/cache`, berkunci hash `ffmpeg.lock.json` + OS; SHA256 tetap dicek di setiap run.
