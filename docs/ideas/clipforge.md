# ClipForge

> Hasil sesi idea-refine, 2026-12-10. Masukan untuk tahap spec → plan.

## Problem Statement
Bagaimana kreator bisa mengubah video panjang menjadi klip vertikal siap viral tanpa mengunggah media dan tanpa biaya per menit?

## Recommended Direction
Aplikasi desktop **Tauri v2** (SvelteKit SPA + Svelte 5, Tailwind v4, Bits UI, Lucide, design system "Pro-Studio Dark") dengan semua pemrosesan media/AI di perangkat. Proses Rust dipecah:
- **Shell `src-tauri`**: IPC UI, job queue (tokio + rayon `max(cores-2,1)`), hardware profiler, FFmpeg sidecar, vision YuNet via `tract` (pure Rust, tanpa DLL onnxruntime), SQLite, keyring, verifikasi lisensi.
- **Sidecar `clipforge-stt`** (whisper.cpp via `whisper-rs`) dan **`clipforge-llm`** (llama.cpp via `llama-cpp-2` + GBNF). Harus dua biner: keduanya vendor `ggml` statis → duplicate symbol bila digabung. Bonus: VRAM pasti bebas saat proses selesai, crash GPU tidak menjatuhkan UI, antrean GPU otomatis serial.
- Akselerasi AI: **Vulkan** (Windows/Linux), **Metal** (macOS). CUDA tidak di v1.

**Lisensi & akun:** login akun wajib (tanpa tab offline key). Setelah login, server menerbitkan **sertifikat lisensi bertanda tangan Ed25519** yang disimpan di OS keyring; aplikasi memverifikasinya offline dengan grace period 14–30 hari. Backend **Rust Axum** sendiri (auth email/password + OAuth, reset password, verifikasi email, penerbit lisensi). Pembayaran **Xendit/Midtrans** (QRIS, e-wallet, VA) → webhook → terbitkan lisensi. Harga **sekali bayar + 1 tahun update** (tanggal akhir update tertanam di sertifikat; versi lama tetap jalan selamanya).

**Platform:** Windows, macOS, dan Linux sekaligus di rilis berbayar pertama.

## Keputusan yang sudah dikunci
| Area | Keputusan | Alasan |
|---|---|---|
| LLM Standar | **Qwen3-4B-Instruct-2507** Q4_K_M (Apache 2.0) | Qwen2.5-3B ternyata *Qwen Research License* (non-komersial) — terverifikasi di Hugging Face |
| LLM Pro | Qwen2.5-7B / Qwen3-8B Q4_K_M (Apache 2.0) | Lisensi terverifikasi |
| STT | **Whisper large-v3-turbo** (Q5) untuk kedua paket | Akurasi ID-EN campur; risiko kecepatan CPU, lihat asumsi |
| Encoder fallback CPU | Windows `h264_mf`, macOS `h264_videotoolbox`, Linux `libopenh264` (biner Cisco diunduh runtime) | Paten H.264 OpenH264 hanya tercakup untuk biner resmi Cisco |
| Deteksi encoder | Uji encode nyata 3 frame, bukan `-encoders` | `h264_nvenc` terdaftar walau tanpa GPU NVIDIA |
| FFmpeg | **Build sendiri via CI**, `--disable-gpl`, profiler menolak build GPL/nonfree saat runtime | Asal-usul jelas, kepatuhan LGPL |
| Video preview | Asset protocol Tauri (sudah dukung HTTP Range) + **proxy MP4 H.264** saat impor | WebView tidak memutar semua MKV/HEVC |
| Vision | YuNet (MIT) via `tract` | Model kecil, CPU ~5 fps cukup |

## Temuan dari spike (sudah dihapus)
- Versi terverifikasi crates.io: tauri 2.13, tokio 1.54, rayon 1.12, rusqlite 0.43 (`bundled`), keyring 4.2 (default `v1` = native store 3 OS), ed25519-dalek 3.0 (BSD-3), reqwest 0.13 (`rustls`), sysinfo 0.40 (MSRV 1.95), whisper-rs 0.16 (Unlicense), llama-cpp-2 0.1.161, tract-onnx 0.23.
- `cargo deny check licenses` lolos untuk 605 crate setelah pengecualian **MPL-2.0 per-crate** untuk dependensi inti Tauri (`cssparser`, `cssparser-macros`, `selectors`, `dtoa-short`, `option-ext`) — copyleft tingkat file, aman bila tidak dimodifikasi.
- cargo-deny hanya melihat crate Rust; C/C++ vendored (whisper.cpp, llama.cpp, SQLite) dan sidecar FFmpeg harus dicatat manual di daftar atribusi.

## Key Assumptions to Validate
- [ ] Qwen3-4B memilih klip yang layak dari transkrip ID/EN → bandingkan dengan pilihan manusia pada 10 video podcast nyata
- [ ] large-v3-turbo di laptop CPU-only 8 GB memproses video 1 jam dalam waktu yang bisa diterima → benchmark di 3 laptop low/mid
- [ ] Vulkan whisper/llama stabil di iGPU Intel/AMD → uji di 3 laptop berbeda
- [ ] Pemutaran proxy di WebKitGTK (Linux) mulus → spike di Ubuntu + Fedora
- [ ] Kreator mau membayar untuk local-first dibanding Opus Clip/Submagic → 5 wawancara / landing page

## MVP Scope
**Masuk:** login akun → lisensi Ed25519 → onboarding 3 langkah → impor MP4/MKV/MOV → proxy preview → transkrip per kata → saran klip AI (lokal atau BYOK) → reframe 9:16 wajah terbesar + smoothing → caption animasi burn-in (2–3 preset) → export.

## Not Doing (and Why)
- **Tab offline license key** — login akun dipilih; offline tetap via sertifikat cache + grace period
- **Active speaker & split-screen** — YuNet tidak tahu siapa yang bicara; butuh fusi audio-visual (v1.1)
- **Downloader YouTube/Twitch** — risiko ToS & payment gateway
- **Build CUDA** — Vulkan cukup; CUDA menambah ratusan MB
- **Brand Kit & batch export lanjutan** — bukan inti pembuktian nilai
- **Protokol byte-range kustom** — asset protocol Tauri sudah cukup
- **Langganan** — bertentangan dengan janji local-first tanpa biaya server

## Risiko yang diterima secara sadar
- **Tiga platform di v1**: ~15 kombinasi encoder × backend GPU × profil eksekusi harus diuji di hardware nyata; macOS butuh notarization (Apple Developer $99/thn).
- **Turbo di kedua paket**: laptop CPU-only bisa lambat; spec perlu target waktu proses dan UX progres yang jujur.
- **Code signing di akhir**: build selama pengembangan/beta tidak ditandatangani (peringatan SmartScreen, blokir Gatekeeper di macOS) — dapat diterima untuk penguji internal. Proses notarization Apple dan verifikasi identitas penerbit Windows bisa memakan beberapa hari hingga minggu; plan perlu memulai pendaftaran akun lebih awal agar tidak menahan rilis.
- **Backend Axum sendiri**: reset password, verifikasi email, OAuth, hosting, dan keamanan penandatanganan lisensi menjadi tanggung jawab penuh.

## Keputusan lisensi & performa (dijawab sebelum spec)
- **Signing key:** private key Ed25519 di secret manager hosting (tidak pernah di repo). Sertifikat membawa `kid`; aplikasi menyematkan 2 public key (aktif + cadangan) agar rotasi tidak memaksa update.
- **Perangkat:** maks. 2 perangkat aktif per lisensi; pengguna melepas sendiri dari aplikasi atau halaman akun. Identitas perangkat = install-id acak di keyring (bukan fingerprint hardware).
- **Perpanjangan:** sertifikat berlaku 30 hari, di-refresh diam-diam saat online. Grace habis → mode terkunci (proyek bisa dibuka, proses/export dikunci sampai online). Masa update 1 tahun habis → versi yang rilis setelah tanggal itu menolak lisensi; versi lama jalan selamanya; tawarkan diskon perpanjangan.
- **Target waktu (video 1 jam, transkrip + analisis):** GpuAccelerated ≤ 10 mnt, BalancedCpu ≤ 45 mnt, LowSpecFallback diarahkan ke BYOK (Groq ≤ 10 mnt). Progress bar menampilkan ETA nyata.

## Keputusan distribusi & produk
- **Update:** Tauri updater (paket update ditandatangani dengan kunci updater Tauri — gratis, terpisah dari code signing OS). **Code signing OS wajib (mandatori) sebelum rilis berbayar, dikerjakan paling akhir** setelah semua fitur selesai: Windows (mis. Azure Trusted Signing), macOS (Developer ID + notarization), Linux (AppImage + signature). Ini gerbang rilis: tidak ada penjualan tanpa build yang ditandatangani.
- **Bahasa UI:** Indonesia + Inggris, semua teks lewat key i18n sejak awal.
- **Telemetri:** crash report anonim **opt-in** (default mati; stack trace + profil hardware, tanpa nama file/isi media) + tombol "Export log" untuk support.
- **AI per tahap (hybrid):** STT dan LLM dipilih terpisah. STT: Whisper lokal, Groq, atau OpenAI. LLM: lokal (Qwen), Groq, OpenAI, atau Gemini. Contoh valid: Whisper lokal + LLM Gemini. Trait `AiProvider` dipecah per kapabilitas (transkripsi vs analisis klip).

## Open Questions
Tidak ada yang memblokir spec.
