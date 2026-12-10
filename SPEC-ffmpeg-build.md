# SPEC — `ffmpeg-build`

> Modul gelombang 1. Bergantung pada: — . Dipakai oleh: `hardware-profiler`, `media-engine`, `export`, `release`.
> Dokumen produk: [PRD](docs/PRD.md) (NFR lisensi & platform), [TD](docs/TD.md) (arsitektur sidecar), keputusan di [SPEC.md](SPEC.md).

## Objective

Menyediakan biner **`ffmpeg` dan `ffprobe` berlisensi murni LGPL v2.1+** untuk 4 target (Windows x64, macOS arm64, macOS x86_64, Linux x64) yang:

- dibangun **dari source dengan versi & checksum terkunci** di repo publik `rizkirchm97/clipforge-ffmpeg` (GitHub Actions gratis tanpa batas untuk repo publik; source + skrip build sekaligus memenuhi kewajiban LGPL),
- memuat encoder GPU/OS (NVENC, AMF, QSV, Media Foundation, VideoToolbox, VAAPI) dan **OpenH264 lewat shim** yang memuat biner resmi Cisco saat runtime (lisensi paten AVC Cisco berlaku; ffmpeg tetap jalan tanpa biner Cisco),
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
| OpenH264 | Tidak dibangun dari source; biner Cisco diunduh aplikasi (modul `media-engine`) hanya saat encoder CPU dibutuhkan |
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
| dav1d | 1.5.5 | BSD-2-Clause | decode AV1 |
| zlib | 1.4 | Zlib | header MOV terkompresi, PNG |
| nv-codec-headers | 13.1.15.0 | MIT | NVENC/NVDEC (driver dimuat dinamis oleh ffmpeg) |
| AMF headers | 1.5.3 | MIT | encoder AMD (runtime dimuat dinamis) |
| libvpl | 2.17.0 | MIT | encoder Intel QSV (dispatcher statis, runtime dimuat dinamis) |
| OpenH264 **headers** | 2.7.0 | BSD-2-Clause | API untuk shim; tanpa kode encoder |
| **shim `cf-openh264`** | (kode kita) | BSD-2-Clause | lihat Perilaku #3 |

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
--enable-libdav1d --enable-zlib --enable-libopenh264 --disable-decoder=libopenh264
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
├── LICENSE                   # BSD-2-Clause untuk skrip & shim (FFmpeg tetap LGPL)
├── versions.env              # versi + SHA256 tarball setiap source (satu-satunya tempat versi)
├── build.sh                  # orkestrasi per target
├── deps/<lib>.sh             # resep build per dependensi
├── shim/cf-openh264.c        # shim OpenH264 (dlopen biner Cisco)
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
3. **Shim OpenH264.** FFmpeg di-link ke `cf-openh264` (statis), yang mengekspor `WelsCreateSVCEncoder`, `WelsDestroySVCEncoder`, `WelsGetCodecVersion(Ex)`. Saat pertama dipanggil, shim memuat biner Cisco dari path di variabel lingkungan `CLIPFORGE_OPENH264_PATH` (dlopen/LoadLibrary) dan meneruskan panggilan. Bila variabel kosong, file tidak ada, atau versi ABI tidak cocok dengan header 2.7.0 → `WelsCreateSVCEncoder` mengembalikan error, sehingga `-c:v libopenh264` gagal **dengan pesan error biasa** dan semua fungsi ffmpeg lain tetap jalan. Shim tidak mengunduh apa pun.
4. **Tanpa dependensi dinamis tak terduga.** `verify.sh` mencocokkan output `objdump -p` (Windows), `otool -L` (macOS), `readelf -d` (Linux) dengan allowlist per OS (DLL sistem Windows; framework/`libSystem` macOS; `libc`, `libm`, `libpthread`, `libdl`, `libva*`, `libdrm` Linux).
5. **Encoder wajib ada.** `ffmpeg -encoders` harus memuat: semua OS `libopenh264`, `aac`; Windows `h264_nvenc`, `h264_amf`, `h264_qsv`, `h264_mf`; macOS `h264_videotoolbox`; Linux `h264_nvenc`, `h264_vaapi`, `h264_qsv`. Filter `subtitles`/`ass` dan decoder `libdav1d`, `h264`, `hevc`, `aac` wajib ada.
6. **Uji fungsional di CI tanpa GPU:** (a) `testsrc` 1080×1920 → encode `libopenh264` dengan biner Cisco 2.7.0 yang diunduh CI dari `ciscobinary.openh264.org` (SHA256 dicek) → `ffprobe` memastikan stream H.264 1080×1920; (b) tanpa `CLIPFORGE_OPENH264_PATH`, `ffmpeg -version` tetap jalan dan encode `libopenh264` gagal dengan exit ≠ 0 tanpa crash; (c) burn-in `test/caption.ass` dengan font bawaan repo berhasil; (d) macOS: encode `h264_videotoolbox` (runner macOS punya VideoToolbox).
7. **Rilis dapat diaudit.** Setiap Release memuat `sources.tar.xz`, `THIRD_PARTY.json`, `buildconf-*.txt`, `SHA256SUMS`. `THIRD_PARTY.json` dipakai modul `release` untuk halaman Open Source Licenses.
8. **Pengambilan di repo aplikasi.** `bun run ffmpeg:fetch` membaca `ffmpeg.lock.json`, mengunduh aset untuk triple OS ini (atau semua dengan `--all`), memverifikasi SHA256, dan menaruhnya di `src-tauri/binaries/` dengan izin eksekusi. Checksum salah → gagal tanpa menimpa file lama. Sudah ada & cocok → tidak mengunduh ulang. `ci:local` dan CI aplikasi menjalankannya sebelum build.
9. **Bundling.** `tauri.conf.json` mendaftarkan `externalBin`; `tauri build --no-bundle` di ketiga OS menyertakan ffmpeg & ffprobe di samping executable aplikasi. Belum ada kode Rust yang memanggil ffmpeg (itu `hardware-profiler`/`media-engine`); modul ini hanya memastikan biner ada dan bisa dijalankan dari path sidecar.
10. **Ukuran.** Target ffmpeg + ffprobe ≤ 80 MB per target (tanpa kompresi); diukur dan dicatat di setiap Release.

## Code Style

- Skrip build: POSIX `sh`/`bash` dengan `set -euo pipefail`; satu file resep per dependensi, fungsi kecil, tanpa logika tersembunyi di YAML (workflow hanya memanggil `build.sh`/`verify.sh`).
- Shim C: C11, tanpa alokasi global selain handle library, tanpa thread-unsafe lazy init (pakai `pthread_once`/`InitOnceExecuteOnce`).
- `ffmpeg-fetch.ts`: TypeScript, mengikuti gaya `scripts/ci.ts`.

## Testing Strategy

| Level | Alat | Lokasi | Cakupan |
|---|---|---|---|
| Verifikasi build | `verify.sh` | repo ffmpeg, CI 4 target | Perilaku #2, #4, #5, #6 |
| Unit shim | test C kecil | `shim/test.c` | path kosong/salah/ABI salah → error; path benar → encoder dibuat |
| Skrip fetch | vitest | repo aplikasi `scripts/ffmpeg-fetch.test.ts` | checksum cocok/salah, file sudah ada, triple tiap OS |
| Integrasi aplikasi | E2E/manual | repo aplikasi | `tauri build --no-bundle` memuat sidecar; `ffmpeg -version` dari folder build jalan |

## Boundaries

- **Always:** versi & SHA256 hanya di `versions.env` / `ffmpeg.lock.json`; setiap Release lolos `verify.sh`; source lengkap ikut di Release; biner tidak pernah di-commit ke repo aplikasi.
- **Ask first:** menambah library/codec baru; mengaktifkan jaringan; menaikkan versi major FFmpeg; mengubah allowlist dependensi dinamis; mengubah capability Tauri untuk sidecar.
- **Never:** `--enable-gpl`, `--enable-version3`, `--enable-nonfree`; libx264/libx265/fdk-aac atau library GPL apa pun; mengompilasi OpenH264 dari source; membundel biner Cisco di installer; yt-dlp/downloader; memakai biner FFmpeg buatan pihak ketiga.

## Success Criteria

- [ ] Workflow repo publik menghasilkan Release `ffmpeg-9.0.3-cf1` berisi 8 biner (4 target × ffmpeg/ffprobe), `sources.tar.xz`, `THIRD_PARTY.json`, `buildconf-*.txt`, `SHA256SUMS`.
- [ ] `verify.sh` hijau di keempat target (lisensi LGPL 2.1+, allowlist dependensi, encoder wajib, uji fungsional).
- [ ] Tanpa biner Cisco: ffmpeg jalan normal, encode `libopenh264` gagal dengan error tanpa crash. Dengan biner Cisco 2.7.0: encode H.264 1080×1920 berhasil.
- [ ] `bun run ffmpeg:fetch` di Windows mengunduh & memverifikasi biner; checksum yang diubah membuat fetch gagal.
- [ ] `bun run tauri build --no-bundle` di Windows menyertakan `ffmpeg.exe`/`ffprobe.exe` dan keduanya jalan dari folder hasil build; macOS/Linux lewat CI aplikasi.
- [ ] Ukuran ffmpeg + ffprobe per target tercatat dan ≤ 80 MB (atau penyimpangan disetujui).

## Pertanyaan Terbuka

1. **Shim OpenH264 (Perilaku #3)** — dibanding alternatif: (a) ffmpeg kedua khusus OpenH264 (+20–40 MB installer), (b) encoder Rust terpisah memakai crate `openh264` dengan pipe frame mentah dari ffmpeg (logika pindah ke modul `export`). Rekomendasi: shim.
2. **Linux tanpa `libva`** — ffmpeg yang di-link ke `libva` gagal start bila `libva2` tidak terpasang (umumnya terpasang di desktop Ubuntu/Fedora). Rekomendasi: deklarasikan `libva2` sebagai dependensi paket `.deb`/`.rpm` di modul `release`; AppImage memeriksa dan menampilkan pesan.
3. **Font caption** — libass butuh file font; rekomendasi: font caption dibundel aplikasi (diputuskan di modul `captions`), di modul ini cukup satu font uji OFL di repo ffmpeg.
