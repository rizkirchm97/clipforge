# Smoke test — modul `ffmpeg-build`

Checklist per OS untuk sidecar FFmpeg di aplikasi. Biner dibangun dan diverifikasi di repo publik [`clipforge-ffmpeg`](https://github.com/rizkirchm97/clipforge-ffmpeg) (`verify.sh` di CI tiap target); di sini dicek bahwa aplikasi mengambil, mengunci, dan membawa biner yang benar.

Release terkunci: `ffmpeg-9.0.3-cf1` (`src-tauri/binaries/ffmpeg.lock.json`).

## Persiapan

```sh
bun install
bun run ffmpeg:fetch      # juga otomatis lewat beforeDevCommand / beforeBuildCommand
bun run ci:local
```

Memperbarui ke Release baru (butuh GitHub CLI): `bun run ffmpeg:lock ffmpeg-<versi>-cf<n>`, lalu commit lock-nya.

## Checklist

| # | Kriteria | Cara cek | Windows | macOS | Linux |
| --- | --- | --- | --- | --- | --- |
| 1 | Fetch mengunduh biner OS ini dan mencocokkan SHA256 | `bun run ffmpeg:fetch` → `downloaded`/`cached` untuk ffmpeg & ffprobe | ✅ | CI | CI |
| 2 | Checksum salah ditolak, file lama utuh | ubah satu SHA256 di lock, hapus biner itu, `bun run ffmpeg:fetch` → `SHA256 mismatch`, exit 1 (vitest juga) | ✅ | vitest | vitest |
| 3 | Lock memeriksa attestation | `bun run ffmpeg:lock ffmpeg-9.0.3-cf1` → `attested` ×8 | ✅ | — | — |
| 4 | Sidecar tersalin di samping executable dan berjalan, tanpa GPL | `cargo test --test sidecar` (tidak mencetak `skipped`) | ✅ | CI | CI |
| 5 | Build rilis membawa sidecar | `bun run tauri build --no-bundle` → `target/release/ffmpeg[.exe] -version` | ✅ | — (light) | CI |
| 6 | Izin eksekusi di macOS/Linux | `ls -l src-tauri/binaries/ffmpeg-*` → `-rwxr-xr-x` | — | manual | CI (#4 gagal tanpa izin) |
| 7 | Encode GPU nyata (NVENC/AMF) | `ffmpeg -f lavfi -i testsrc2 -t 2 -c:v h264_nvenc out.mp4` (atau `h264_amf`) | butuh GPU NVIDIA/AMD | — | butuh GPU NVIDIA |
| 8 | Biner macOS di macOS 12 asli | jalankan #1, #4 di mesin macOS 12 | — | sebelum rilis | — |

Item 7 dan 8 belum teruji (tidak ada perangkatnya); wajib dicek sebelum rilis aplikasi.
