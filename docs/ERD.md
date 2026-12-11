# ERD — ClipForge

| | |
|---|---|
| Status | Draf untuk review |
| Tanggal | 2026-12-10 |
| Dokumen terkait | [PRD](PRD.md) · [TD](TD.md) |

Dua database terpisah, tanpa sinkronisasi data proyek:
- **A. SQLite lokal** (`clipforge.db` di app-data perangkat) — data proyek, transkrip, klip, job, model.
- **B. PostgreSQL server** (`clipforge-server`, repo terpisah) — akun, pembelian, lisensi, perangkat. **Tidak pernah** menyimpan media, transkrip, atau nama file pengguna.

Yang **tidak** disimpan di database mana pun: API key BYOK dan sertifikat lisensi (OS keyring), file media/proxy/model (filesystem).

## A. SQLite lokal

```mermaid
erDiagram
    projects ||--o| transcripts : "punya"
    transcripts ||--|{ transcript_words : "berisi"
    projects ||--o{ clips : "punya"
    projects ||--o{ face_detections : "cache deteksi"
    clips ||--o{ reframe_keyframes : "crop"
    clips ||--o{ exports : "dirender"
    projects ||--o{ jobs : "memicu"
    clips ||--o{ jobs : "memicu"

    settings {
        TEXT key PK
        TEXT value "JSON"
    }
    projects {
        TEXT id PK "UUID v4"
        TEXT name
        TEXT source_path "path absolut file asli"
        INTEGER source_size_bytes
        INTEGER source_mtime "deteksi file berubah/hilang"
        INTEGER duration_ms
        INTEGER width
        INTEGER height
        REAL fps
        TEXT proxy_path "NULL bila file asli bisa diputar"
        TEXT audio_path "WAV 16 kHz mono"
        TEXT waveform_path "peaks biner"
        INTEGER created_at "unix ms"
        INTEGER updated_at
    }
    transcripts {
        TEXT id PK
        TEXT project_id FK "UNIQUE"
        TEXT provider "whisper_local | groq | openai"
        TEXT model
        TEXT language "id | en | mixed"
        INTEGER created_at
    }
    transcript_words {
        INTEGER id PK
        TEXT transcript_id FK
        INTEGER seq "urutan kata"
        INTEGER start_ms
        INTEGER end_ms
        TEXT text "hasil edit pengguna"
        TEXT original_text "hasil STT asli"
        REAL confidence
    }
    clips {
        TEXT id PK
        TEXT project_id FK
        INTEGER start_ms
        INTEGER end_ms
        TEXT hook_title
        INTEGER virality_score "0-100, NULL bila manual"
        TEXT reasoning
        TEXT origin "ai | manual"
        TEXT ai_provider "NULL bila manual"
        TEXT caption_preset "id preset bawaan"
        TEXT caption_overrides "JSON"
        TEXT status "suggested | kept | dismissed"
        INTEGER created_at
        INTEGER updated_at
    }
    face_detections {
        TEXT project_id FK
        INTEGER t_ms
        REAL x "0-1 relatif frame"
        REAL y
        REAL w
        REAL h
        REAL score
    }
    reframe_keyframes {
        TEXT clip_id FK
        INTEGER t_ms "relatif terhadap clip.start_ms"
        REAL center_x "0-1, pusat crop 9:16"
        INTEGER manual "1 = override pengguna"
    }
    exports {
        TEXT id PK
        TEXT clip_id FK
        TEXT output_path
        TEXT encoder "h264_nvenc | h264_mf | ..."
        TEXT status "queued | running | done | failed | cancelled"
        TEXT error_code
        INTEGER started_at
        INTEGER finished_at
    }
    jobs {
        TEXT id PK
        TEXT kind "proxy | audio | transcribe | analyze | detect_faces | export | model_download"
        TEXT lane "gpu | cpu | net"
        TEXT project_id FK "nullable"
        TEXT clip_id FK "nullable"
        TEXT status "queued | running | done | failed | cancelled"
        REAL progress "0-1"
        INTEGER eta_ms
        TEXT error_code
        TEXT payload "JSON parameter job"
        INTEGER created_at
        INTEGER started_at
        INTEGER finished_at
    }
    models {
        TEXT id PK "mis. whisper-large-v3-turbo-q5_0"
        TEXT kind "stt | llm | vision"
        TEXT file_path
        INTEGER size_bytes
        TEXT sha256
        INTEGER downloaded_bytes "untuk resume"
        TEXT status "absent | downloading | ready | corrupt"
        INTEGER updated_at
    }
```

### Catatan desain SQLite
- **Kepemilikan tabel per modul:** `settings` (foundation), `projects`/`jobs` (media-engine), `models` (ai-setup), `transcripts`/`transcript_words` (transcription), `clips` (clip-discovery; kolom caption oleh captions), `face_detections`/`reframe_keyframes` (auto-reframe), `exports` (export). Setiap modul menambah migrasinya sendiri.
- **Waktu** disimpan sebagai integer milidetik (`*_ms`) — presisi kata & frame tanpa floating point; timestamp entitas dalam unix ms.
- **Koordinat** wajah & crop relatif 0–1 terhadap frame sumber, independen dari resolusi proxy.
- **`face_detections` & `transcript_words` tanpa PK UUID** — volume tinggi (puluhan ribu baris per jam video); indeks gabungan `(project_id, t_ms)` dan `(transcript_id, seq)`.
- **Hapus bertingkat:** `ON DELETE CASCADE` dari `projects` ke semua turunan; file turunan (proxy, audio, waveform) dihapus oleh media-engine.
- **`settings` kunci yang dikenal:** `locale`, `crash_report_opt_in`, `onboarding_done`, `ai.stt_provider`, `ai.llm_provider`, `hardware_profile` (cache JSON + versi app), `install_id`, `license.last_seen_at` (deteksi jam mundur).
- **Job saat startup:** status `running` yang tertinggal (app crash) diubah menjadi `failed` dengan `error_code = interrupted`.

## B. PostgreSQL server

```mermaid
erDiagram
    users ||--o{ email_tokens : "verifikasi/reset"
    users ||--o{ sessions : "login"
    users ||--o{ orders : "membeli"
    orders ||--o| licenses : "menerbitkan"
    users ||--o{ licenses : "memiliki"
    licenses ||--o{ devices : "diaktifkan di"
    devices ||--o{ certificates : "menerima"
    signing_keys ||--o{ certificates : "menandatangani"
    devices ||--o{ sessions : "terikat"

    users {
        UUID id PK
        CITEXT email "UNIQUE"
        TEXT password_hash "argon2id, NULL bila hanya Google"
        TEXT google_sub "UNIQUE, nullable"
        TIMESTAMPTZ email_verified_at
        TEXT locale
        TIMESTAMPTZ created_at
    }
    email_tokens {
        UUID id PK
        UUID user_id FK
        TEXT purpose "verify | reset"
        BYTEA token_hash "SHA-256, token asli hanya di email"
        TIMESTAMPTZ expires_at
        TIMESTAMPTZ used_at
    }
    sessions {
        UUID id PK
        UUID user_id FK
        UUID device_id FK "nullable sebelum aktivasi"
        BYTEA refresh_token_hash
        TIMESTAMPTZ expires_at
        TIMESTAMPTZ revoked_at
        TIMESTAMPTZ created_at
    }
    orders {
        UUID id PK
        UUID user_id FK
        TEXT provider "xendit | midtrans"
        TEXT provider_ref "UNIQUE"
        BIGINT amount "rupiah"
        TEXT currency "IDR"
        TEXT kind "new | renewal"
        TEXT status "pending | paid | refunded | chargeback | expired"
        TIMESTAMPTZ paid_at
        TIMESTAMPTZ created_at
    }
    licenses {
        UUID id PK
        UUID user_id FK
        UUID order_id FK "order pertama"
        DATE updates_until "diperpanjang oleh order renewal"
        SMALLINT max_devices "default 2"
        TEXT status "active | revoked"
        TEXT revoke_reason "refund | chargeback | abuse"
        TIMESTAMPTZ created_at
    }
    devices {
        UUID id PK
        UUID license_id FK
        UUID install_id "UNIQUE per lisensi, dibuat app"
        TEXT name "nama host, bisa diubah pengguna"
        TEXT os
        TEXT app_version
        TIMESTAMPTZ activated_at
        TIMESTAMPTZ last_seen_at
        TIMESTAMPTZ released_at "NULL = aktif"
    }
    certificates {
        UUID id PK
        UUID device_id FK
        TEXT kid FK
        TIMESTAMPTZ issued_at
        TIMESTAMPTZ expires_at
    }
    signing_keys {
        TEXT kid PK
        BYTEA public_key "32 byte Ed25519"
        TEXT status "active | next | retired"
        TIMESTAMPTZ created_at
    }
    webhook_events {
        TEXT provider PK
        TEXT event_id PK "idempotensi"
        UUID order_id FK
        TIMESTAMPTZ received_at
        TIMESTAMPTZ processed_at
    }
    crash_reports {
        UUID id PK
        TEXT app_version
        TEXT os
        JSONB report "tanpa path/isi media, tanpa user id"
        TIMESTAMPTZ received_at
    }
```

### Catatan desain PostgreSQL
- **Kolom & tabel tambahan** (`users.role/totp_*`, `sessions.client/access_token_hash/prev_refresh_hash/mfa_verified_at`, `login_codes`, `licenses.release_window_reset_at`, `devices.released_by`, `audit_log`, `orders.checkout_url/expires_at`) didefinisikan di [SPEC-license-server.md](../SPEC-license-server.md#perubahan-data-dari-erd-bagian-b).
- **Private key tidak pernah di DB.** `signing_keys` hanya menyimpan public key + status; private key di `.env` VPS (lihat SPEC.md).
- **Batas 2 perangkat** ditegakkan dalam transaksi: `count(devices WHERE license_id = $1 AND released_at IS NULL) < max_devices` dengan `SELECT ... FOR UPDATE` pada baris lisensi.
- **Idempotensi webhook:** PK `(provider, event_id)` di `webhook_events`; event duplikat diabaikan.
- **Refund/chargeback** → `licenses.status = revoked`; refresh sertifikat berikutnya ditolak, sertifikat yang beredar habis paling lambat 30 hari.
- **`crash_reports` anonim** — tidak berelasi dengan `users`; dibatasi rate limit per IP.
- **Token** (email, refresh) disimpan sebagai hash; nilai asli tidak bisa dipulihkan dari DB.
