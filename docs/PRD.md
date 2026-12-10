# PRD — ClipForge v1.0

| | |
|---|---|
| Status | Draf untuk review |
| Tanggal | 2026-12-10 |
| Dokumen terkait | [Ide](ideas/clipforge.md) · [TD](TD.md) · [ERD](ERD.md) · [Design System](DESIGN-SYSTEM.md) · [Capability Map](../SPEC.md) |

## 1. Ringkasan
ClipForge adalah aplikasi desktop (Windows, macOS, Linux) yang mengubah video panjang — podcast, siaran langsung, webinar — menjadi klip vertikal 9:16 siap unggah ke TikTok, Reels, dan Shorts. Semua pemrosesan media dan AI berjalan **di perangkat pengguna**: tidak ada video yang diunggah, tidak ada biaya per menit. Pengguna dengan perangkat lemah dapat memakai API key milik sendiri (BYOK) untuk tahap AI.

## 2. Masalah
- Tool clipper populer (berbasis cloud) **mengunggah seluruh video** pengguna dan menagih **per menit/kredit**; kreator dengan arsip panjang membayar mahal dan menunggu antrean upload.
- Kreator Indonesia sering bekerja dengan **internet terbatas** dan file besar (1–3 jam, beberapa GB).
- Konten berbahasa **Indonesia campur Inggris** sering ditranskrip buruk oleh tool global.

**How Might We:** bagaimana kreator bisa mengubah video panjang menjadi klip vertikal siap viral tanpa mengunggah media dan tanpa biaya per menit?

## 3. Persona
| Persona | Konteks | Kebutuhan utama |
|---|---|---|
| **Raka — podcaster** | 2 episode/minggu, 60–120 mnt, laptop Windows 16 GB + iGPU | 5–10 klip/episode dengan caption, cepat, tanpa upload |
| **Sinta — streamer** | Siaran 3 jam, PC gaming NVIDIA | Temukan momen terbaik dari VOD panjang, export batch |
| **Dimas — editor lepas/agensi** | Memegang banyak klien, MacBook Apple Silicon | Kontrol kualitas: edit transkrip, crop manual, brand kit (v1.1) |
| **Ayu — kreator pemula** | Laptop 8 GB tanpa GPU | Hasil layak tanpa pengaturan teknis; bisa pakai BYOK |

## 4. Tujuan & Non-Tujuan
**Tujuan v1.0**
1. Dari impor hingga klip pertama ter-export tanpa bantuan, di semua profil hardware.
2. Media pengguna tidak pernah meninggalkan perangkat (kecuali audio/transkrip ke provider BYOK yang dipilih pengguna secara eksplisit).
3. Bisa dijual: akun, pembayaran QRIS/e-wallet/VA, lisensi 2 perangkat, update 1 tahun.

**Non-tujuan v1.0:** lihat §10.

## 5. Metrik Keberhasilan
| Metrik | Target 90 hari setelah rilis | Cara ukur |
|---|---|---|
| Aktivasi: pengguna berbayar yang meng-export ≥ 1 klip dalam 24 jam | ≥ 70% | Server: aktivasi perangkat + event export opt-in¹ |
| Waktu proses video 1 jam (transkrip + analisis) | GPU ≤ 10 mnt · CPU menengah ≤ 45 mnt · BYOK ≤ 10 mnt | Benchmark internal di matriks hardware |
| Klip AI yang dipakai (di-export) per video | ≥ 3 dari 10 saran | Uji internal + survei |
| Refund rate | ≤ 5% | Data pembayaran |
| Crash-free sessions (dari pengguna opt-in) | ≥ 99% | Endpoint `/crash` |

¹ Tidak ada telemetri default. Metrik yang membutuhkan data perangkat hanya dihitung dari pengguna yang opt-in atau dari survei; target tersebut bersifat indikatif.

## 6. Alur Pengguna Utama
```mermaid
flowchart TD
    A([Beli di situs<br/>QRIS / e-wallet / VA]) --> B[Unduh & instal app]
    B --> C[Login akun<br/>email+password / Google]
    C --> D{Perangkat ke-3?}
    D -- Ya --> D1[Pilih perangkat untuk dilepas] --> E
    D -- Tidak --> E[Sertifikat lisensi disimpan di keyring]
    E --> F{Onboarding selesai?}
    F -- Belum --> G[Langkah 1: System Check] --> H[Langkah 2: Pilih AI Engine<br/>Lokal: unduh paket · BYOK: key + Test] --> I[Langkah 3: Quick-Start]
    F -- Sudah --> J
    I --> J[Impor video MP4/MKV/MOV]
    J --> K[Proxy + ekstraksi audio]
    K --> L[Transkrip per kata]
    L --> M[AI menyarankan klip<br/>skor virality + alasan]
    M --> N[Pilih & sunting klip<br/>trim, edit transkrip, caption]
    N --> O[Auto-reframe 9:16]
    O --> P[Export MP4]
```

## 7. Kebutuhan Fungsional
Prioritas: **M** = Must (rilis tertahan bila tidak ada), **S** = Should, **C** = Could. Kolom modul merujuk ke [capability map](../SPEC.md).

### 7.1 Akun & Lisensi
| ID | Kebutuhan | Prio | Modul |
|---|---|---|---|
| FR-ACC-1 | Daftar & login dengan email+password; verifikasi email wajib sebelum aktivasi | M | license-server, licensing |
| FR-ACC-2 | Login dengan Google (OAuth, alur browser sistem + loopback) | M | license-server, licensing |
| FR-ACC-3 | Reset password via email | M | license-server |
| FR-LIC-1 | Pembelian lewat Xendit/Midtrans menerbitkan lisensi otomatis (webhook) | M | license-server |
| FR-LIC-2 | Lisensi berlaku untuk maks. 2 perangkat aktif; pengguna dapat melepas perangkat dari app & halaman akun | M | license-server, licensing |
| FR-LIC-3 | Sertifikat Ed25519 30 hari, di-refresh diam-diam saat online; app tetap berfungsi offline selama sertifikat berlaku | M | licensing |
| FR-LIC-4 | Sertifikat kedaluwarsa → mode terkunci: proyek bisa dibuka, proses & export dikunci | M | licensing |
| FR-LIC-5 | Masa update 1 tahun: versi yang dirilis setelah tanggal akhir menolak lisensi; versi lama tetap jalan | M | licensing, release |

### 7.2 Onboarding & Pengaturan AI
| ID | Kebutuhan | Prio | Modul |
|---|---|---|---|
| FR-ONB-1 | System Check menampilkan CPU, RAM, encoder video yang lolos uji, backend GPU AI, dan profil eksekusi | M | hardware-profiler, onboarding |
| FR-ONB-2 | Rekomendasi paket otomatis (Pro / Standar / BYOK) berdasarkan profil | M | hardware-profiler |
| FR-AI-1 | Unduh paket model (Standar / Pro) dengan progres MB/s, resume, dan verifikasi SHA256; opsi "Unduh nanti" | M | ai-setup |
| FR-AI-2 | Pilih provider per tahap: STT (Whisper lokal / Groq / OpenAI) dan LLM (lokal / Groq / OpenAI / Gemini) | M | ai-setup |
| FR-AI-3 | API key BYOK disimpan di OS keyring; tombol "Test Connection" | M | ai-setup |
| FR-ONB-3 | Quick-Start: impor video pertama atau coba video contoh bawaan | S | onboarding |

### 7.3 Pemrosesan
| ID | Kebutuhan | Prio | Modul |
|---|---|---|---|
| FR-MED-1 | Impor MP4, MKV, MOV hingga ≥ 4 jam / ≥ 10 GB tanpa memuat file ke RAM | M | media-engine |
| FR-MED-2 | Proxy preview H.264 otomatis untuk format yang tidak bisa diputar WebView | M | media-engine |
| FR-MED-3 | Antrean job dengan progres, ETA, batal; tugas GPU dijalankan berurutan | M | media-engine |
| FR-STT-1 | Transkrip dengan timestamp per kata, ID/EN campur | M | transcription |
| FR-CLP-1 | AI menyarankan klip (start, end, judul hook, skor 0–100, alasan) untuk video panjang via sliding window | M | clip-discovery |
| FR-CLP-2 | Output AI selalu JSON valid (GBNF untuk lokal, structured output untuk BYOK) | M | clip-discovery |
| FR-RFM-1 | Auto-reframe 9:16 mengikuti wajah terbesar dengan gerakan halus | M | auto-reframe |
| FR-RFM-2 | Override manual posisi crop per klip | S | auto-reframe, workspace-ui |
| FR-CAP-1 | 2–3 preset caption animasi (highlight kata aktif) dari timestamp kata | M | captions |
| FR-CAP-2 | Edit typo di transkrip memperbarui caption | M | captions |
| FR-EXP-1 | Export MP4 1080×1920 H.264 + AAC dengan encoder terbaik yang tersedia | M | export |
| FR-EXP-2 | Export beberapa klip dalam satu antrean | S | export |

### 7.4 Workspace
| ID | Kebutuhan | Prio | Modul |
|---|---|---|---|
| FR-WS-1 | Feed klip AI (urut skor) dengan badge skor, judul, durasi, alasan | M | workspace-ui |
| FR-WS-2 | Preview 9:16 dengan toggle SafeZoneMask (TikTok/Reels/Shorts) & kotak deteksi wajah | M | workspace-ui |
| FR-WS-3 | Editor transkrip: klik kata → lompat ke detik; virtual scroll | M | workspace-ui |
| FR-WS-4 | Timeline + waveform (canvas) dengan trim in/out klip | M | workspace-ui |
| FR-WS-5 | Shortcut keyboard untuk play/pause, scrub, in/out | S | workspace-ui |

### 7.5 Sistem
| ID | Kebutuhan | Prio | Modul |
|---|---|---|---|
| FR-SYS-1 | UI Bahasa Indonesia & Inggris | M | foundation |
| FR-SYS-2 | Crash report anonim opt-in + "Export log" | M | foundation |
| FR-SYS-3 | Auto-update bertanda tangan | M | release |
| FR-SYS-4 | Halaman Open Source Licenses | M | release |

## 8. Kebutuhan Non-Fungsional
| ID | Kategori | Kebutuhan |
|---|---|---|
| NFR-1 | Privasi | Tidak ada media, audio, atau transkrip yang dikirim ke server ClipForge. Data ke provider BYOK hanya bila pengguna memilihnya. |
| NFR-2 | Offline | Setelah aktivasi & unduh model, semua fitur (kecuali BYOK) berjalan tanpa internet hingga 30 hari. |
| NFR-3 | Performa | Lihat target waktu §5. UI tetap ≥ 60 FPS saat job berjalan (rayon dibatasi `max(cores−2, 1)`). |
| NFR-4 | Memori | Pemutaran file multi-GB tanpa memuat ke RAM (HTTP Range). Tidak ada OOM VRAM: job GPU berurutan, sidecar dimatikan setelah selesai. |
| NFR-5 | Platform | Windows 10 22H2+, macOS 12+ (Apple Silicon & Intel), Ubuntu 22.04+ / Fedora 40+. Jendela minimum 1024×640 (muat di laptop 1080p dengan skala 150%). |
| NFR-6 | Kepatuhan lisensi | Tanpa dependensi GPL/AGPL; FFmpeg LGPL sebagai sidecar; model AI berlisensi komersial (Apache-2.0/MIT). Dicek otomatis di CI. |
| NFR-7 | Keamanan | Secret (API key, sertifikat, token) hanya di OS keyring. CSP ketat. Tidak ada secret di log. |
| NFR-8 | Aksesibilitas | Kontras teks WCAG AA, navigasi keyboard penuh, fokus terlihat, `prefers-reduced-motion` dihormati. |
| NFR-9 | Ketahanan | Crash sidecar AI/FFmpeg tidak menutup aplikasi; job gagal bisa diulang; pekerjaan tersimpan otomatis. |
| NFR-10 | Distribusi | Installer ditandatangani (code signing) di ketiga OS sebelum rilis berbayar. |

## 9. Harga & Lisensi Komersial
- **Sekali bayar** (harga ditetapkan terpisah), termasuk **1 tahun update**; versi terakhir dalam masa update dapat dipakai selamanya.
- **2 perangkat aktif** per lisensi.
- Perpanjangan update dengan diskon untuk pemilik lama.
- Paket model (Standar/Pro) dan BYOK tidak memengaruhi harga lisensi.

## 10. Di Luar Cakupan v1.0
| Item | Alasan | Rencana |
|---|---|---|
| Active speaker & split-screen | YuNet tidak mendeteksi siapa yang bicara; perlu fusi audio-visual | v1.1 |
| Brand Kit | Bukan inti pembuktian nilai | v1.1 |
| Pengunduh YouTube/Twitch | Risiko ToS & payment gateway | Tidak direncanakan (maks. path biner milik pengguna) |
| Build CUDA | Vulkan/Metal cukup; ukuran besar | Evaluasi pasca-rilis |
| Upload langsung ke TikTok/YouTube | Butuh integrasi OAuth platform | Evaluasi pasca-rilis |
| Tema terang | Standar aplikasi editing adalah gelap | Tidak direncanakan |
| Mobile | Di luar strategi desktop | Tidak direncanakan |

## 11. Kriteria Rilis v1.0
- Semua kebutuhan **M** terpenuhi dan diverifikasi di matriks hardware (≥ 1 perangkat per kombinasi OS × profil eksekusi).
- Target waktu §5 tercapai pada perangkat referensi.
- Installer ketiga OS ditandatangani; auto-update teruji dari versi sebelumnya.
- Alur pembelian → aktivasi → export teruji end-to-end di produksi (Xendit/Midtrans mode live).
- Halaman Open Source Licenses & penawaran source FFmpeg (LGPL) tersedia.

## 12. Asumsi & Risiko
| Asumsi / Risiko | Dampak | Validasi / Mitigasi |
|---|---|---|
| Qwen3-4B memilih klip yang layak dari transkrip ID/EN | Tinggi | Uji 10 video nyata vs pilihan manusia sebelum `clip-discovery` dikunci |
| large-v3-turbo cukup cepat di CPU 8 GB | Tinggi | Benchmark di 3 laptop; ETA jujur; arahkan ke BYOK bila di bawah target |
| Vulkan stabil di iGPU Intel/AMD | Sedang | Uji 3 laptop; fallback CPU otomatis bila sidecar gagal |
| Pemutaran WebKitGTK (Linux) | Sedang | Spike awal di Ubuntu & Fedora; proxy H.264 baseline |
| Matriks 3 OS × encoder × profil (~15 jalur) | Tinggi | CI 3 OS sejak foundation; matriks uji manual per rilis |
| Kreator mau membayar untuk local-first | Tinggi | 5 wawancara + landing page sebelum rilis berbayar |
| Pendaftaran Apple Developer & signing Windows makan waktu | Sedang | Daftar akun lebih awal meski signing dikerjakan terakhir |
