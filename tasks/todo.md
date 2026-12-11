# Todo — `license-server`

Plan: [plan.md](plan.md) · Spec: [SPEC-license-server.md](../SPEC-license-server.md) · Repo: `rizkirchm97/clipforge-server`

Setiap task: test dulu (RED) → kode → `cargo fmt --check` · `clippy -D warnings` · `cargo test` · `cargo deny check` → commit di branch `feat/license-server-*` → centang.

## Fase 1 — Fondasi

- [ ] **Task 1: Repo, skeleton, CI** · M
  - Acceptance:
    - [ ] Repo private `rizkirchm97/clipforge-server` (SHA-256), identitas commit noreply, proteksi `main` (wajib CI)
    - [ ] Crate `clipforge-server` (rust-version 1.94), clap `serve | migrate`, `config.rs` (env, secret → `SecretString`), `ApiError {code, message}`, log JSON
    - [ ] `scripts/dev-db.sh`: `podman run` (atau `docker run`) Postgres 18, container `clipforge-db`, port 5433, volume bernama (machine Podman `wegrowth`); migrasi awal = tabel ERD B + perubahan di spec
    - [ ] `GET /v1/healthz` (cek DB); body limit, timeout, trace tanpa header sensitif
    - [ ] CI Linux: Postgres service, fmt · clippy · test · deny · `SQLX_OFFLINE` + cek `.sqlx` · docker build; lewati docs-only; cache cargo
  - Verify: `cargo test` lokal (Podman) + CI hijau
  - Dependencies: —

- [ ] **Task 2: Sertifikat CF1 + kunci** · S
  - Acceptance:
    - [ ] `licensing/cert.rs`: sign & verify `CF1.<payload>.<sig>` persis spec (urutan kunci tetap, base64url-nopad)
    - [ ] `clipforge-server keygen` → seed (stdout sekali) + public key; `signing_keys` diisi saat `serve` dari env
    - [ ] `contract/cert-vectors.json`: valid, tanda tangan rusak, `kid` asing, kedaluwarsa, `dev` lain — dipakai test
    - [ ] `GET /v1/keys`; seed tidak muncul di `Debug`/log (test)
  - Verify: `cargo test cert`
  - Dependencies: 1

### Checkpoint A
- [ ] CI hijau, `main` terproteksi, vektor sertifikat dikunci

## Fase 2 — Akun

- [ ] **Task 3: Daftar + verifikasi email** · M
  - Acceptance:
    - [ ] Trait `Mailer` + `ResendMailer` (reqwest, wiremock test) + `FakeMailer` untuk test; template ID/EN tanpa kata ganti
    - [ ] `POST /auth/register` (argon2id, min 10 karakter, `409 email_taken`), `verify-email` (token 24 jam sekali pakai, hash), `resend-verification` (selalu 202)
    - [ ] Rate limit register 5/jam/IP
  - Verify: test integrasi register → email tertangkap → verifikasi → `email_verified`
  - Dependencies: 1

- [ ] **Task 4: Login, sesi, refresh, logout** · M
  - Acceptance:
    - [ ] `login` (`client: app|web`), `refresh` (rotasi, reuse → cabut sesi), `logout`, `GET /me`, extractor `User`
    - [ ] Web: refresh di cookie `cf_refresh` (HttpOnly, Secure, SameSite=Lax, Path=/v1/auth), cek `Origin`; CORS hanya `WEB_ORIGIN`
    - [ ] Rate limit login 10/15 menit per IP+email
    - [ ] Test: log tidak memuat email/token/Authorization/Cookie
  - Verify: `cargo test auth`
  - Dependencies: 3

- [ ] **Task 5: Lupa & reset password** · S
  - Acceptance:
    - [ ] `forgot-password` (selalu 202, token 1 jam), `reset-password` (mencabut semua sesi)
  - Verify: test reset → sesi lama `401`
  - Dependencies: 4

- [ ] **Task 6: Login Google** · M
  - Acceptance:
    - [ ] `google/start` (state cookie, app: port loopback + challenge; web: challenge), `callback` (tukar code, `userinfo`, buat/gabung akun bila `email_verified`), `exchange` (PKCE S256, login code 60 detik sekali pakai)
    - [ ] Base URL Google dari config (wiremock di test)
  - Verify: test app & web; verifier salah → ditolak; code dipakai 2× → ditolak
  - Dependencies: 4

### Checkpoint B
- [ ] Alur akun lengkap lewat HTTP; log bebas email/token

## Fase 3 — Lisensi

- [ ] **Task 7: Order + Xendit + lisensi** · M
  - Acceptance:
    - [ ] Baca dokumentasi resmi Xendit Invoice (buat invoice, callback, header token, status) **sebelum** kode; catat temuan di spec bila berbeda
    - [ ] Trait `PaymentProvider` + `XenditProvider`; `POST /orders` (`new`/`renewal`, butuh email terverifikasi), `GET /orders/{id}`, `GET /license`
    - [ ] `POST /webhooks/xendit`: token constant-time, konfirmasi `GET` invoice, idempoten (`webhook_events`), terbitkan/perpanjang lisensi dalam transaksi
  - Verify: test lunas → lisensi; duplikat → tanpa efek; token salah → `401`, tanpa lisensi; status tidak terkonfirmasi → tanpa lisensi
  - Dependencies: 4

- [ ] **Task 8: Perangkat & sertifikat** · M
  - Acceptance:
    - [ ] `devices/activate` (email terverifikasi, lisensi aktif, `install_id` aktif → idempoten, penuh → `409 device_limit {devices}`)
    - [ ] `devices/{id}/release` (`429 release_limit {next_allowed_at}` setelah 3 / 30 hari), `PATCH devices/{id}`, `certificates/refresh` (memperbarui `last_seen_at`)
    - [ ] Test paralel: 5 aktivasi bersamaan → tepat 2 aktif; 5 pelepasan bersamaan → maks. 3
  - Verify: alur integrasi penuh spec hijau
  - Dependencies: 2, 7

### Checkpoint C
- [ ] Alur penuh: register → beli → aktivasi ×2 → `409` → lepas → refresh → cabut → `403`

## Fase 4 — Admin & ops

- [ ] **Task 9: Admin + TOTP + audit** · M
  - Acceptance:
    - [ ] `clipforge-server admin grant-role <email>`; `me/totp/setup|confirm` (secret AES-256-GCM, `TOTP_ENC_KEY`); login admin → `403 mfa_required` → `auth/totp/verify`
    - [ ] Endpoint `/v1/admin/*` (users, licenses, revoke, reset-releases, device release, audit) — wajib admin + TOTP ≤ 12 jam; setiap aksi → `audit_log`
  - Verify: test admin tanpa TOTP ditolak; revoke → refresh `403 license_revoked`
  - Dependencies: 4, 8

- [ ] **Task 10: Crash report** · S
  - Acceptance:
    - [ ] `POST /v1/crash` tanpa auth, ≤ 64 KB, skema divalidasi, path ditolak `422`, 10/jam/IP, IP tidak disimpan
  - Verify: test
  - Dependencies: 1

- [ ] **Task 11: Deploy kit** · M
  - Acceptance:
    - [ ] `Dockerfile` (multi-stage, non-root), `compose.yml` (api, postgres, caddy, backup), `Caddyfile`, `.env.example` (semua variabel, tanpa nilai rahasia)
    - [ ] `backup.sh`: `pg_dump` → age → rclone; restore diuji lokal dengan Podman
    - [ ] `deploy.yml`: push `main` → image ke GHCR; `workflow_dispatch` → SSH `migrate` + `compose pull && up -d` (secret SSH di GitHub, belum diisi sampai VPS ada)
  - Verify: `podman build`; backup → restore ke DB kosong → data sama
  - Dependencies: 1

### Checkpoint D — Modul selesai
- [ ] Success criteria spec terpenuhi kecuali staging (menunggu domain + VPS); merge ke `main`; status `SPEC.md`
