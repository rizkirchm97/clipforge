# Technical Design — ClipForge v1.0

| | |
|---|---|
| Status | Draf untuk review |
| Tanggal | 2026-12-10 |
| Dokumen terkait | [PRD](PRD.md) · [ERD](ERD.md) · [Design System](DESIGN-SYSTEM.md) · [Capability Map](../SPEC.md) |

## 1. Konteks Sistem

```mermaid
flowchart LR
    U((Pengguna))
    subgraph Device["Perangkat pengguna"]
        APP[ClipForge Desktop]
    end
    subgraph Ours["Infrastruktur ClipForge"]
        LS[license-server<br/>Axum + PostgreSQL]
        WEB[Situs + halaman akun]
    end
    PAY[Xendit / Midtrans]
    MAIL[Email transaksional]
    GOOG[Google OAuth]
    BYOK[Groq / OpenAI / Gemini]
    MODELS[Host model<br/>GGUF / Whisper / YuNet]
    CISCO[Cisco OpenH264<br/>Linux saja]

    U --> APP
    U --> WEB
    WEB --> PAY
    PAY -- webhook --> LS
    LS --> MAIL
    APP -- login, refresh sertifikat,<br/>lepas perangkat, crash opt-in --> LS
    APP -- OAuth via browser sistem --> GOOG
    APP -- audio/transkrip, hanya bila BYOK dipilih --> BYOK
    APP -- unduh model + SHA256 --> MODELS
    APP -- unduh biner resmi --> CISCO
```

**Batas privasi:** satu-satunya data pengguna yang dikirim ke infrastruktur ClipForge adalah identitas akun, `install_id`, nama & OS perangkat, versi app, dan crash report (opt-in). Media tidak pernah dikirim.

## 2. Arsitektur Proses Desktop

```mermaid
flowchart TB
    subgraph Main["Proses utama clipforge (Rust)"]
        direction TB
        WV[WebView<br/>SvelteKit SPA]
        IPC[Tauri IPC<br/>commands + events]
        CORE[Core modules<br/>licensing, profiler, media-engine,<br/>ai-setup, captions, export]
        Q[Job queue<br/>lane gpu / cpu / net]
        VIS[auto-reframe<br/>tract + YuNet]
        DB[(SQLite WAL)]
        KR[(OS keyring)]
        WV <--> IPC <--> CORE
        CORE --> Q
        Q --> VIS
        CORE --> DB
        CORE --> KR
    end
    FF[ffmpeg / ffprobe<br/>sidecar LGPL]
    STT[clipforge-stt<br/>whisper.cpp]
    LLM[clipforge-llm<br/>llama.cpp + GBNF]
    FS[(Filesystem<br/>media, proxy, model)]
    WV -. asset protocol + HTTP Range .-> FS
    Q -- spawn, -progress pipe:1 --> FF
    Q -- spawn, JSON lines stdio --> STT
    Q -- spawn, JSON lines stdio --> LLM
    FF --> FS
    STT --> FS
    LLM --> FS
```

| Proses | Alasan terpisah |
|---|---|
| `ffmpeg`/`ffprobe` | Kepatuhan LGPL (tidak di-link), dapat diganti pengguna |
| `clipforge-stt` | whisper.cpp & llama.cpp masing-masing mem-vendor `ggml` statis → simbol ganda bila di-link ke satu biner |
| `clipforge-llm` | Sama; plus VRAM pasti bebas saat proses berakhir; crash GPU tidak menutup UI |
| Vision di proses utama | `tract` pure Rust tanpa ggml, CPU cukup untuk YuNet ~5 fps |

## 3. Graf Modul

```mermaid
flowchart BT
    hardware_profiler["hardware-profiler"]
    clip_discovery["clip-discovery"]
    license_server["license-server"]
    media_engine["media-engine"]
    auto_reframe["auto-reframe"]
    ffmpeg_build["ffmpeg-build"]
    workspace_ui["workspace-ui"]
    ai_setup["ai-setup"]
    foundation
    ffmpeg_build
    license_server
    licensing --> foundation
    licensing --> license_server
    hardware_profiler --> foundation
    hardware_profiler --> ffmpeg_build
    ai_setup --> foundation
    media_engine --> foundation
    media_engine --> hardware_profiler
    transcription --> media_engine
    transcription --> ai_setup
    clip_discovery --> transcription
    clip_discovery --> ai_setup
    auto_reframe --> media_engine
    captions --> transcription
    export --> media_engine
    export --> auto_reframe
    export --> captions
    onboarding --> licensing
    onboarding --> hardware_profiler
    onboarding --> ai_setup
    workspace_ui --> clip_discovery
    workspace_ui --> auto_reframe
    workspace_ui --> captions
    workspace_ui --> export
    release --> workspace_ui
    release --> onboarding
```

## 4. Struktur Repo (desktop)
```
clipforge/
├── SPEC.md, SPEC-<module-id>.md, docs/
├── Cargo.toml                 → workspace
├── src/                       → SvelteKit SPA (routes: login, onboarding, workspace)
├── src-tauri/src/<module>/    → modul Rust di proses utama
├── crates/
│   ├── protocol/              → kontrak stdio shell ↔ worker (serde)
│   ├── stt-worker/            → biner clipforge-stt
│   └── llm-worker/            → biner clipforge-llm
├── ffmpeg/                    → skrip & konfigurasi build FFmpeg LGPL (ffmpeg-build)
└── .github/workflows/         → ci.yml, ffmpeg.yml, release.yml
```

## 5. Kontrak Antarmuka

### 5.1 IPC Tauri (WebView ↔ Rust)
- **Command:** `snake_case` berawalan modul, mis. `licensing_login`, `media_import`, `clips_list`. Selalu `Result<T, AppError>`; error diserialisasi `{ code, message }`, `code` dipetakan ke teks i18n `error_<code>`.
- **Event:** `<modul>://<peristiwa>`, mis. `jobs://progress`, `models://download-progress`, `licensing://state-changed`. Payload camelCase. Progres dikirim maks. 10×/detik per job.
- **Akses file:** frontend tidak membaca file langsung. `media-engine` menambahkan path ke scope asset protocol saat impor; video diputar via `convertFileSrc()`.

### 5.2 Protokol sidecar AI (`crates/protocol`)
JSON Lines di stdin/stdout; stderr hanya untuk log.
```jsonc
// shell → worker (satu request per proses)
{"type":"transcribe","model":"/path/whisper.gguf","audio":"/path/audio.wav","language":"auto","gpu":true}
{"type":"analyze","model":"/path/qwen3-4b.gguf","chunks":[{"startMs":0,"endMs":900000,"text":"..."}],"maxClips":10,"gpu":true}
// worker → shell
{"type":"progress","fraction":0.42,"etaMs":81000}
{"type":"words","items":[{"startMs":1200,"endMs":1480,"text":"halo","confidence":0.93}]}   // streaming
{"type":"clips","items":[{"startMs":61000,"endMs":118000,"hookTitle":"...","viralityScore":87,"reasoning":"..."}]}
{"type":"done"}
{"type":"error","code":"gpu_init_failed","message":"..."}
```
- Pembatalan: shell menutup stdin lalu mengirim kill setelah 3 detik (`kill_on_drop`).
- `gpu_init_failed` → shell mengulang job sekali dengan `"gpu": false` dan mencatat fallback di profil.
- Worker menolak protokol berbeda versi: setiap request membawa `"v": 1`.

### 5.3 GBNF & sliding window (`clip-discovery`)
- Transkrip dipotong jendela 12 menit dengan overlap 1 menit; tiap jendela → maks. N kandidat.
- Grammar GBNF memaksa array objek `{startMs, endMs, hookTitle, viralityScore (0–100), reasoning}`; BYOK memakai JSON Schema / structured output provider dengan skema yang sama.
- Validasi pasca-AI di Rust: `startMs < endMs`, durasi 15–90 detik, di dalam rentang jendela; kandidat dari overlap yang beririsan > 50% digabung (skor tertinggi menang).

### 5.4 Sertifikat lisensi
```
CF1.<base64url(payload JSON)>.<base64url(signature Ed25519 atas "CF1.<payload>")>
```
| Field payload | Arti |
|---|---|
| `v` | Versi format (1) |
| `kid` | ID key penanda tangan |
| `lic` | ID lisensi |
| `sub` | ID pengguna |
| `dev` | `install_id` perangkat |
| `iat` / `exp` | Diterbitkan / kedaluwarsa (unix detik, `exp = iat + 30 hari`) |
| `upd` | Tanggal akhir masa update (`YYYY-MM-DD`) |

App menyematkan public key `active` dan `next`. Verifikasi: tanda tangan valid untuk `kid` yang dikenal → `dev` = `install_id` lokal → waktu → `upd` ≥ tanggal build app.

### 5.5 API license-server (ringkas; detail di `SPEC-license-server.md`)
| Endpoint | Fungsi |
|---|---|
| `POST /v1/auth/register` · `POST /v1/auth/login` · `POST /v1/auth/refresh` · `POST /v1/auth/logout` | Akun & sesi |
| `GET /v1/auth/google/start` · `GET /v1/auth/google/callback` | OAuth Google (loopback ke app) |
| `POST /v1/auth/verify-email` · `POST /v1/auth/forgot-password` · `POST /v1/auth/reset-password` | Email |
| `POST /v1/devices/activate` | Aktivasi `install_id` → sertifikat; `409 device_limit` berisi daftar perangkat |
| `POST /v1/devices/{id}/release` · `GET /v1/devices` | Kelola perangkat |
| `POST /v1/certificates/refresh` | Sertifikat baru untuk perangkat aktif |
| `POST /v1/webhooks/xendit` | Pembayaran (token callback + konfirmasi ulang ke Xendit, idempoten; Midtrans pasca-rilis) |
| `POST /v1/crash` | Crash report anonim (rate-limited) |
| `POST /v1/auth/google/exchange` · `POST /v1/orders` · `GET /v1/keys` · `/v1/admin/*` | Login code Google + PKCE, checkout Xendit, public key, admin (TOTP + audit) |

## 6. Alur Utama

### 6.1 Login & aktivasi
```mermaid
sequenceDiagram
    autonumber
    actor U as Pengguna
    participant A as App (licensing)
    participant K as OS keyring
    participant S as license-server
    U->>A: email + password
    A->>S: POST /auth/login
    S-->>A: access + refresh token
    A->>K: simpan refresh token
    A->>S: POST /devices/activate {install_id, name, os, version}
    alt slot tersedia
        S->>S: transaksi: cek < 2 perangkat aktif, tandatangani sertifikat
        S-->>A: sertifikat CF1
        A->>A: verifikasi tanda tangan, dev, exp, upd
        A->>K: simpan sertifikat
        A-->>U: lanjut ke onboarding / workspace
    else sudah 2 perangkat
        S-->>A: 409 device_limit + daftar perangkat
        U->>A: pilih perangkat untuk dilepas
        A->>S: POST /devices/{id}/release
        A->>S: POST /devices/activate (ulang)
    end
```

### 6.2 Status lisensi di perangkat
```mermaid
stateDiagram-v2
    [*] --> LoggedOut
    LoggedOut --> Active: login + aktivasi berhasil
    Active --> Active: refresh diam-diam (online, sertifikat > 24 jam)
    Active --> ExpiringSoon: sisa < 7 hari
    ExpiringSoon --> Active: refresh berhasil
    ExpiringSoon --> Locked: exp terlewati
    Active --> Locked: jam sistem mundur > 24 jam dari last_seen
    Locked --> Active: online + refresh berhasil
    Active --> Revoked: refresh ditolak (refund / chargeback)
    Revoked --> LoggedOut
    Active --> UpdateExpired: tanggal build app > upd
    UpdateExpired --> Active: perpanjang update / pakai versi lama
    Active --> LoggedOut: logout / lepas perangkat ini
```
`Locked` dan `UpdateExpired`: proyek dapat dibuka & dilihat; impor, proses AI, dan export dinonaktifkan dengan banner penjelasan.

### 6.3 Pipeline impor → klip
```mermaid
sequenceDiagram
    autonumber
    participant UI as Workspace UI
    participant M as media-engine
    participant Q as Job queue
    participant F as ffmpeg
    participant T as transcription
    participant C as clip-discovery
    participant R as auto-reframe
    UI->>M: media_import(path)
    M->>F: ffprobe → durasi, codec, resolusi
    M->>Q: job audio (cpu) + proxy bila perlu (gpu)
    Q->>F: ekstrak WAV 16 kHz mono + peaks waveform
    Q->>F: proxy H.264 720p (encoder terbaik)
    Q-->>UI: jobs://progress
    Q->>T: job transcribe (gpu lane, setelah proxy)
    T-->>UI: kata streaming → editor transkrip terisi bertahap
    Q->>C: job analyze (gpu lane, setelah transcribe)
    C-->>UI: kandidat klip + skor
    Q->>R: job detect_faces (cpu lane, paralel dengan transcribe)
    R-->>UI: kotak wajah + keyframe crop per klip
```

### 6.4 Job queue
```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Running: lane bebas & dependensi selesai
    Running --> Done
    Running --> Failed: error / sidecar crash
    Running --> Cancelled: pengguna batal
    Queued --> Cancelled
    Failed --> Queued: coba lagi
    Done --> [*]
```
| Lane | Konkurensi | Isi |
|---|---|---|
| `gpu` | **1** | proxy, transcribe, analyze, export (encoder GPU atau model GPU) |
| `cpu` | `max(cores−2, 1)` thread rayon, 1 job aktif | audio, waveform, detect_faces, export via encoder CPU |
| `net` | 2 | model_download, BYOK request |

Job BYOK (transcribe/analyze lewat API) berjalan di lane `net`, bukan `gpu`.

### 6.5 Unduh model
```mermaid
sequenceDiagram
    autonumber
    participant UI
    participant A as ai-setup
    participant H as Host model
    UI->>A: models_download(pack)
    loop setiap file di manifest
        A->>H: GET (Range: bytes=downloaded-)
        H-->>A: stream
        A-->>UI: models://download-progress (bytes, MB/s, ETA)
        A->>A: SHA256 inkremental
    end
    alt hash cocok
        A->>A: rename .part → final, status ready
    else tidak cocok
        A->>A: hapus file, status corrupt, tawarkan ulang
    end
```
Manifest paket (URL, ukuran, SHA256, lisensi) disematkan di app per versi — bukan diambil dari server — agar tidak bisa disisipi model lain.

### 6.6 Pembelian
```mermaid
sequenceDiagram
    autonumber
    actor U as Pembeli
    participant W as Situs
    participant P as Xendit/Midtrans
    participant S as license-server
    participant E as Email
    U->>W: beli (login/daftar akun)
    W->>S: buat order pending
    S->>P: buat invoice
    P-->>U: QRIS / e-wallet / VA
    U->>P: bayar
    P->>S: webhook paid (signature)
    S->>S: idempoten via event_id → order paid → lisensi dibuat / updates_until diperpanjang
    S->>E: kirim email "lisensi aktif" + tautan unduh
```

## 7. Manajemen Sumber Daya
- **Profiler** (startup, cache per versi app): core logis, RAM, encoder lolos uji encode nyata, backend GPU AI, profil eksekusi (`GpuAccelerated` / `BalancedCpu` / `LowSpecFallback`).
- **Encoder:** urutan prioritas `h264_nvenc` → `h264_videotoolbox` → `h264_amf` → `h264_qsv` → `h264_mf` (Windows) → `libopenh264` (Linux, biner Cisco diunduh saat runtime).
- **GPU AI:** Vulkan (Windows/Linux), Metal (macOS). Build CUDA tidak ada di v1.
- **Memori:** video tidak pernah dimuat utuh; frame untuk YuNet dibaca dari pipe `rawvideo` FFmpeg 320 px, ~5 fps.

## 8. Penanganan Error
- Tiap modul punya enum `thiserror`; konversi ke `AppError` di batas IPC. `anyhow` hanya di setup aplikasi.
- Tidak ada `unwrap()` di kode non-test (clippy `deny`).
- Error yang bisa dipulihkan dikembalikan dengan `code` stabil; UI menampilkan teks i18n + tindakan (Coba lagi, Buka pengaturan).
- Sidecar crash → job `Failed` dengan `error_code`, log stderr terakhir disimpan untuk "Export log".

## 9. Keamanan
| Ancaman | Kontrol |
|---|---|
| Pencurian API key / token | OS keyring; tidak pernah di SQLite, log, atau crash report |
| Pemalsuan lisensi | Ed25519, private key di secret manager, rotasi via `kid` |
| Pemakaian di banyak perangkat | `install_id` terikat sertifikat; batas 2 perangkat di server |
| Mundurkan jam sistem | `license.last_seen_at`; mundur > 24 jam → Locked sampai online |
| XSS di WebView | CSP ketat, tanpa HTML dari luar, transkrip dirender sebagai teks |
| Akses file sembarang | Scope asset protocol hanya file yang diimpor; capability Tauri minimal |
| Model berbahaya / tertukar | Manifest tersemat + SHA256 |
| Webhook palsu | Verifikasi signature/token callback provider + idempotensi |
| Biner sidecar ditukar | Path sidecar dari direktori instalasi; code signing installer (release) |

## 10. Observability
- Log harian berotasi (7 hari) di direktori log OS; level via `CLIPFORGE_LOG`. Log tanpa path pengguna penuh, key, token, atau isi transkrip.
- Crash: panic hook → file lokal; kirim ke `/v1/crash` hanya bila opt-in.
- "Export log" membuat ZIP log + profil hardware untuk tiket support.

## 11. Build, CI & Rilis
```mermaid
flowchart LR
    PR[Pull request] --> CI{ci.yml<br/>Win · macOS · Linux}
    CI --> L[fmt · clippy · test<br/>cargo deny · license npm<br/>svelte-check · vitest · lint:css]
    L --> M[merge ke main<br/>terproteksi]
    FFB[ffmpeg.yml<br/>build LGPL 3 OS] --> ART[(Artefak ffmpeg<br/>+ source tarball)]
    M --> TAG[tag vX.Y.Z]
    TAG --> REL[release.yml<br/>build worker + app 3 OS<br/>bundle ffmpeg]
    ART --> REL
    REL --> SIGN[code signing<br/>+ notarization]
    SIGN --> UPD[Tauri updater<br/>manifest bertanda tangan]
```
- Feature GPU worker per platform di release: Windows/Linux `gpu-vulkan`, macOS `gpu-metal`.
- Trunk-based: branch pendek → PR ke `main`; Conventional Commits dengan scope module id.

## 12. Ringkasan Keputusan Arsitektur (ADR)
| # | Keputusan | Alternatif ditolak | Alasan |
|---|---|---|---|
| 1 | Dua sidecar AI Rust (stt, llm) | Satu biner; Python sidecar | Simbol `ggml` ganda; isolasi VRAM & crash |
| 2 | YuNet via `tract` | `ort` (onnxruntime) | Tanpa DLL native tambahan; model kecil |
| 3 | Qwen3-4B (Standar) | Qwen2.5-3B | 2.5-3B berlisensi non-komersial |
| 4 | Whisper large-v3-turbo di kedua paket | Small/Medium | Akurasi ID-EN campur |
| 5 | Fallback CPU `h264_mf` / VideoToolbox / OpenH264-Cisco | `libx264`; OpenH264 build sendiri | GPL; paten H.264 |
| 6 | Asset protocol Tauri + proxy H.264 | Protokol byte-range kustom | Range sudah didukung; masalah sebenarnya codec |
| 7 | Login akun + sertifikat Ed25519 30 hari | Offline key murni | Kontrol perangkat & pencabutan, tetap bisa offline |
| 8 | FFmpeg dibangun sendiri via CI | Build pihak ketiga | Asal-usul & kewajiban LGPL jelas |
| 9 | SQLite lokal, tanpa sinkronisasi cloud | Cloud sync | Janji local-first; menghindari biaya server |
| 10 | Trunk-based + tag semver | Git-flow | Integrasi kecil & sering; cocok dengan updater |
