# SPEC — `license-server`

> Modul gelombang 1. Bergantung pada: — . Dipakai oleh: `licensing` (desktop), `clipforge-web` (beli, akun, admin), `release`.
> Repo: **`rizkirchm97/clipforge-server`** (private, terpisah), lokal `C:\JAWA\hustle\clipforge-server`.
> Dokumen produk: [PRD](docs/PRD.md) §7.1 & §9, [TD](docs/TD.md) §5.4–5.5 & §6.1–6.2, [ERD](docs/ERD.md) bagian B, keputusan di [SPEC.md](SPEC.md).
> Spec ini adalah **sumber kebenaran kontrak API dan format sertifikat**; TD/ERD merangkum, `licensing` dan `clipforge-web` mengikuti.

## Objective

Backend kecil yang membuat ClipForge **bisa dijual tanpa pernah menyentuh media pengguna**:

- akun (email+password dengan verifikasi email, login Google, reset password),
- pembelian sekali bayar lewat **Xendit** (QRIS, e-wallet, VA, kartu) yang menerbitkan lisensi otomatis lewat webhook, dan pembelian perpanjangan masa update,
- lisensi **2 perangkat aktif**, melepas perangkat (maks. 3 kali / 30 hari),
- **sertifikat Ed25519 30 hari** per perangkat, di-refresh diam-diam oleh app, sehingga app jalan offline,
- API admin (refund/cabut, lisensi manual, reset batas pelepasan) dengan peran admin + TOTP + audit,
- penerima crash report opt-in yang anonim.

Pengguna: pembeli ClipForge (lewat app desktop dan `clipforge-web`), dan pemilik produk sebagai admin. Data yang disimpan **hanya**: identitas akun, pesanan, lisensi, perangkat (`install_id`, nama, OS, versi app), dan crash report anonim. Tidak pernah media, transkrip, nama file, atau path.

## Keputusan yang sudah dikunci (SPEC.md, 2026-12-11)

| Topik | Keputusan |
|---|---|
| Stack | Rust + Axum + PostgreSQL + sqlx, repo terpisah private |
| Hosting | VPS Indonesia + Docker Compose (api, postgres, caddy, backup) |
| Deploy | Actions: image → GHCR private → job manual SSH: `migrate` lalu `docker compose pull && up -d` |
| Secret | `.env` di VPS (0600, di luar direktori repo); tidak pernah di repo, image, log, error, atau crash report |
| Pembayaran | Xendit Invoice dulu; Midtrans pasca-rilis di balik trait `PaymentProvider` |
| Email | Resend di balik trait `Mailer` |
| Web | `clipforge-web` repo terpisah (SvelteKit) di subdomain yang sama; cookie `SameSite=Lax`, CORS hanya origin web |
| Domain | Belum dipilih — semua URL dari konfigurasi (`PUBLIC_API_URL`, `WEB_ORIGIN`, `MAIL_FROM`) |
| Pelepasan perangkat | Maks. 3 / lisensi / 30 hari bergulir; admin bisa reset |
| Backup | `pg_dump` harian → age → object storage S3-compatible, retensi 30 hari, uji restore bulanan |
| Admin | Endpoint `/v1/admin/*` dipakai halaman admin `clipforge-web`; wajib peran admin + TOTP + audit log |

## Tech Stack

Rust stable, `rust-version = "1.94"` (minimum sqlx 0.9). Semua dependensi berlisensi permisif, dicek `cargo deny`.

| Crate | Versi | Lisensi | Fungsi |
|---|---|---|---|
| axum | 0.8.9 | MIT | HTTP |
| tokio | 1.54.1 | MIT | runtime |
| tower-http | 0.7.1 | MIT | trace, CORS, body limit, timeout |
| tower_governor | 0.8.0 | MIT/Apache-2.0 | rate limit per IP |
| sqlx | 0.9.1 | MIT/Apache-2.0 | PostgreSQL, migrasi, `#[sqlx::test]` |
| ed25519-dalek | 3.0.0 | BSD-3-Clause | tanda tangan sertifikat |
| argon2 | 0.6.0 | MIT/Apache-2.0 | hash password (argon2id) |
| totp-rs | 6.0.0 | MIT | TOTP admin |
| aes-gcm | 0.11.1 | MIT/Apache-2.0 | enkripsi secret TOTP di DB |
| reqwest | 0.13.5 | MIT/Apache-2.0 | Xendit, Resend, Google (rustls) |
| serde / serde_json | 1.0.230 / 1.0.157 | MIT/Apache-2.0 | JSON |
| uuid | 1.29.3 | MIT/Apache-2.0 | ID (v4) |
| time | 0.3.55 | MIT/Apache-2.0 | waktu |
| rand | 0.10.5 | MIT/Apache-2.0 | token acak |
| sha2 / hmac / subtle | 0.11.3 / 0.13.0 / 2.6.1 | MIT/Apache-2.0, BSD-3 | hash token, perbandingan constant-time |
| base64 | 0.23.1 | MIT/Apache-2.0 | base64url sertifikat |
| secrecy | 0.10.3 | MIT/Apache-2.0 | secret di memori tidak ter-`Debug` |
| thiserror | 2.0.21 | MIT/Apache-2.0 | error |
| tracing / tracing-subscriber | 0.1.44 / 0.3.23 | MIT | log JSON |
| clap | 4.6.10 | MIT/Apache-2.0 | subcommand |
| dotenvy | 0.15.7 | MIT | `.env` lokal/dev |
| *dev:* wiremock | 0.6.5 | MIT/Apache-2.0 | tiruan Xendit, Resend, Google |

Infrastruktur: `postgres:18-bookworm`, Caddy 2.11 (TLS otomatis), rclone + age untuk backup. Google OAuth dikerjakan langsung dengan reqwest (tukar `code` ke token endpoint Google lalu `userinfo`; token diterima langsung dari Google lewat TLS, jadi tanpa verifikasi JWT/JWKS dan tanpa crate OIDC).

## Commands

```sh
scripts/dev-db.sh                                   # Postgres 18 lokal (podman/docker run, port 5433)
cargo run -- migrate                                # jalankan migrasi
cargo run -- serve                                  # API di :8080 (baca .env)
cargo run -- keygen                                 # buat kunci Ed25519 baru: seed (untuk .env) + public key
cargo run -- admin grant-role <email>               # bootstrap admin pertama (lewat SSH di VPS)
cargo fmt --all --check && cargo clippy --all-targets -- -D warnings && cargo test && cargo deny check
```

## Project Structure

```
clipforge-server/
  Cargo.toml                 # satu crate, satu biner `clipforge-server` (serve | migrate | keygen | admin)
  src/
    main.rs                  # clap
    config.rs                # semua env; secret dibungkus SecretString
    error.rs                 # ApiError → {code, message} + status
    state.rs                 # AppState: PgPool, Signer, Mailer, PaymentProvider, Config
    auth/                    # password, token sesi, google, totp, extractor `User` / `Admin`
    licensing/               # lisensi, perangkat, sertifikat (cert.rs = format CF1)
    billing/                 # orders, trait PaymentProvider, xendit.rs, webhook
    mail/                    # trait Mailer, resend.rs, template ID/EN
    admin.rs  crash.rs  health.rs  routes.rs
  migrations/                # sqlx, berurutan, tidak pernah diubah setelah di-merge
  tests/                     # integrasi HTTP + Postgres (#[sqlx::test]) + wiremock
  contract/
    cert-vectors.json        # vektor uji sertifikat (seed uji, payload, token) — disalin ke desktop `licensing`
  deploy/
    Dockerfile  compose.yml  Caddyfile  backup.sh  .env.example
  scripts/dev-db.sh
  .github/workflows/ci.yml  deploy.yml
```

## Kontrak API (`/v1`, JSON)

Semua error: `{"code": "snake_case", "message": "teks untuk log"}` + status HTTP; app/web menerjemahkan `code`, bukan `message`. Auth: `Authorization: Bearer <access>` (app) atau cookie `cf_refresh` + access token di memori (web).

### Auth & akun
| Endpoint | Body → Respons | Catatan / error |
|---|---|---|
| `POST /auth/register` | `{email, password, locale}` → `201 {}` | kirim email verifikasi. `409 email_taken`, `422 weak_password` (< 10 karakter) |
| `POST /auth/verify-email` | `{token}` → `200 {}` | token 24 jam, sekali pakai. `400 invalid_token` |
| `POST /auth/resend-verification` | `{email}` → `202 {}` | selalu 202 (tidak membocorkan akun) |
| `POST /auth/login` | `{email, password, client: "app"\|"web"}` → `200 Tokens` | `401 invalid_credentials`; `403 mfa_required {mfa_token}` bila admin ber-TOTP |
| `POST /auth/totp/verify` | `{mfa_token, code}` → `200 Tokens` | `401 invalid_code` |
| `POST /auth/refresh` | `{refresh_token}` (app) / cookie (web) → `200 Tokens` | rotasi; refresh lama dipakai ulang → seluruh sesi dicabut, `401 session_revoked` |
| `POST /auth/logout` | → `204` | cabut sesi ini |
| `POST /auth/forgot-password` | `{email}` → `202 {}` | selalu 202; token 1 jam |
| `POST /auth/reset-password` | `{token, password}` → `204` | cabut **semua** sesi user |
| `GET /auth/google/start` | `?client=app&port=<loopback>&challenge=<S256>` atau `?client=web&challenge=` → `302` ke Google | `state` acak (cookie host-only 10 menit) |
| `GET /auth/google/callback` | dari Google → `302` ke `http://127.0.0.1:<port>/callback?code=` (app) atau `WEB_ORIGIN/auth/callback?code=` (web) | `code` = login code sekali pakai, 60 detik |
| `POST /auth/google/exchange` | `{code, verifier}` → `200 Tokens` | PKCE S256: tanpa `verifier` yang cocok, code tak berguna |
| `GET /me` | → `{id, email, email_verified, locale, role, has_totp}` | |
| `POST /me/totp/setup` · `POST /me/totp/confirm` | → `{otpauth_uri}` · `{code}` → `204` | hanya `role=admin` |

`Tokens = {access_token, access_expires_in: 900, refresh_token}` (web: `refresh_token` tidak di body, dikirim sebagai cookie `cf_refresh`, `HttpOnly; Secure; SameSite=Lax; Path=/v1/auth`). Access token 15 menit, refresh 60 hari bergulir. Keduanya token acak 32 byte; DB hanya menyimpan SHA-256-nya.

### Lisensi & perangkat
| Endpoint | Body → Respons | Catatan / error |
|---|---|---|
| `GET /license` | → `{id, status, updates_until, max_devices, devices: [Device]}` atau `404 no_license` | |
| `POST /devices/activate` | `{install_id, name, os, app_version}` → `200 {certificate, device}` | butuh email terverifikasi (`403 email_unverified`), lisensi aktif (`403 license_revoked`/`404 no_license`). `install_id` yang sudah aktif → sertifikat baru (idempoten). Penuh → `409 device_limit {devices}` |
| `POST /devices/{id}/release` | → `204` | `429 release_limit {next_allowed_at}` setelah 3 pelepasan dalam 30 hari |
| `PATCH /devices/{id}` | `{name}` → `200 Device` | ganti nama |
| `POST /certificates/refresh` | `{install_id, app_version}` → `200 {certificate}` | perangkat aktif & lisensi aktif saja; `403 device_released` / `license_revoked`. Memperbarui `last_seen_at` |
| `GET /keys` | → `{keys: [{kid, public_key, status}]}` | publik, untuk app & audit |

`Device = {id, name, os, app_version, activated_at, last_seen_at, current: bool}`.

### Pembelian
| Endpoint | Body → Respons | Catatan |
|---|---|---|
| `POST /orders` | `{}` → `201 {order_id, checkout_url}` | `kind` ditentukan server: `new` bila belum punya lisensi, selain itu `renewal`. Harga dari `PRICE_IDR` / `RENEWAL_PRICE_IDR`. Butuh email terverifikasi |
| `GET /orders/{id}` | → `{status, kind, amount, paid_at}` | untuk halaman "menunggu pembayaran" |
| `POST /webhooks/xendit` | callback Invoice | header `x-callback-token` dibandingkan constant-time; status `PAID` dikonfirmasi ulang dengan `GET` invoice ke Xendit; idempoten lewat `webhook_events` |

Lunas `new` → lisensi `active`, `updates_until = tanggal bayar + 1 tahun`. Lunas `renewal` → `updates_until = max(updates_until, hari ini) + 1 tahun`.

### Admin (`role=admin` + sesi lolos TOTP ≤ 12 jam)
| Endpoint | Fungsi |
|---|---|
| `GET /admin/users?email=` | cari user + lisensi + pesanan + perangkat |
| `POST /admin/licenses` `{user_id, updates_until}` | lisensi manual |
| `POST /admin/licenses/{id}/revoke` `{reason: refund\|chargeback\|abuse}` | cabut; order terkait → `refunded`/`chargeback` |
| `POST /admin/licenses/{id}/reset-releases` | reset jendela batas pelepasan |
| `POST /admin/devices/{id}/release` | lepas tanpa dihitung ke batas user |
| `GET /admin/audit?limit=` | log aksi admin |

### Lain-lain
`POST /crash` (tanpa auth, ≤ 64 KB, skema divalidasi, 10/jam/IP; IP tidak disimpan) · `GET /healthz` (cek DB).

## Format Sertifikat (kontrak dengan `licensing`)

```
CF1.<base64url-nopad(payload)>.<base64url-nopad(sig)>
sig = Ed25519(private_key[kid], ASCII bytes of "CF1.<base64url-nopad(payload)>")
payload = JSON UTF-8, kunci urut tetap: {"v":1,"kid","lic","sub","dev","iat","exp","upd"}
```
`lic`/`sub`/`dev` = UUID string huruf kecil; `iat`/`exp` = unix detik, `exp = iat + 2_592_000`; `upd` = `YYYY-MM-DD` (UTC). Verifikator **tidak** mem-parse ulang dan menyusun JSON; tanda tangan dicek atas byte apa adanya. `contract/cert-vectors.json` memuat seed uji, payload, token yang diharapkan, dan kasus gagal (tanda tangan rusak, `kid` asing, kedaluwarsa); test server dan test `licensing` sama-sama memakainya.

Kunci: server menandatangani dengan kunci `active` (`SIGNING_KEY_ID` + `SIGNING_KEY_SEED` base64 32 byte di `.env`). App menyematkan public key `active` dan `next`; rotasi = `next` jadi `active`, kunci baru jadi `next`, rilis app dulu, baru server berganti.

## Perubahan Data (dari ERD bagian B)

Ditambahkan; ERD diperbarui bersama spec ini:
- `users`: `role` (`user`\|`admin`), `totp_secret_enc` (BYTEA, AES-256-GCM dengan `TOTP_ENC_KEY`), `totp_enabled_at`.
- `sessions`: `client` (`app`\|`web`), `access_token_hash`, `access_expires_at`, `prev_refresh_hash` (deteksi pemakaian ulang), `mfa_verified_at`, `last_used_at`.
- `login_codes` (Google): `code_hash`, `user_id`, `challenge`, `client`, `expires_at`, `used_at`.
- `licenses`: `release_window_reset_at`.
- `devices`: `released_by` (`user`\|`admin`).
- `audit_log`: `id`, `actor_id`, `action`, `target_type`, `target_id`, `detail` JSONB, `created_at`.
- `orders`: `checkout_url`, `expires_at`.

Batas pelepasan = jumlah `devices` dengan `released_by='user'` dan `released_at > max(now() - 30 hari, release_window_reset_at)`, dihitung dalam transaksi yang sama dengan pelepasan (`SELECT … FOR UPDATE` pada lisensi).

## Perilaku

1. **Email wajib terverifikasi** sebelum `POST /orders` dan `POST /devices/activate`. Login Google = terverifikasi bila Google menyatakan `email_verified`.
2. **Akun Google dan password digabung** hanya bila email Google terverifikasi dan sama dengan akun yang ada.
3. **Tidak membocorkan keberadaan akun:** register mengembalikan `409 email_taken` (perlu untuk UX), tapi forgot-password/resend selalu `202`.
4. **Rate limit:** login 10 / 15 menit per IP+email; register & forgot 5 / jam per IP; refresh sertifikat 30 / jam per perangkat; crash 10 / jam per IP.
5. **Password:** argon2id (m=19 MiB, t=2, p=1), min. 10 karakter. Reset password mencabut semua sesi.
6. **Webhook idempoten & diverifikasi:** event duplikat → `200` tanpa efek; token callback salah → `401` + log peringatan; status lunas selalu dikonfirmasi ke API Xendit sebelum lisensi terbit.
7. **Batas 2 perangkat** ditegakkan dalam transaksi (`FOR UPDATE` pada lisensi); dua aktivasi bersamaan tidak bisa menghasilkan 3 perangkat aktif.
8. **Cabut lisensi** → refresh berikutnya `403 license_revoked`; sertifikat yang beredar habis ≤ 30 hari (diterima, dicatat di PRD).
9. **Email** dalam bahasa `users.locale` (`id`/`en`), tanpa kata ganti (mengikuti Design System), berisi tautan ke `WEB_ORIGIN`.
10. **Log** JSON ke stdout dengan `user_id`/`order_id`, **tanpa** email, password, token, secret, header `Authorization`/`Cookie`, atau body request.
11. **Crash report** disimpan apa adanya setelah validasi skema; field yang tampak seperti path ditolak (`422`).
12. **Admin:** setiap endpoint `/admin/*` menulis `audit_log`; tanpa TOTP aktif, admin tidak bisa memakai endpoint admin.

## Code Style

Mengikuti `foundation`: `thiserror` + satu `ApiError` dengan `code` stabil; tanpa `unwrap()`/`expect()` di kode non-test (`clippy::unwrap_used = deny`); query sqlx tervalidasi saat compile (`query!`, `SQLX_OFFLINE` + `.sqlx/` di-commit); handler tipis, logika di modul domain.

```rust
pub async fn release_device(user: User, State(s): State<AppState>, Path(id): Path<Uuid>)
    -> Result<StatusCode, ApiError> {
    licensing::release(&s.db, user.id, id, ReleasedBy::User).await?;
    Ok(StatusCode::NO_CONTENT)
}
```

## Testing Strategy

- **Unit:** format sertifikat terhadap `contract/cert-vectors.json`; hash/verifikasi token; hitungan batas pelepasan; perhitungan `updates_until`; parsing webhook.
- **Integrasi (`tests/`, `#[sqlx::test]` dengan DB baru per test):** alur lengkap lewat HTTP — register → verifikasi (email ditangkap `Mailer` palsu) → order → webhook Xendit (wiremock) → aktivasi ×2 → `409` ke-3 → lepas → aktivasi → refresh → cabut → `403`; refresh token reuse; Google login (wiremock token+userinfo); admin tanpa TOTP ditolak; dua aktivasi paralel tidak melewati batas.
- **Keamanan:** test bahwa log tidak memuat email/token (subscriber penangkap), body > batas ditolak, CORS hanya `WEB_ORIGIN`.
- **CI** (`ci.yml`, Linux saja, hemat kuota): service container Postgres 18, `fmt` · `clippy -D warnings` · `test` · `deny` · `docker build`. Lewati bila hanya `*.md` berubah; cancel run lama.
- **Staging manual** (setelah domain ada): Xendit mode test end-to-end, email Resend sungguhan, OAuth Google sungguhan, restore backup.

## Boundaries

- **Always:** semua secret dari env lewat `SecretString`; token hanya disimpan sebagai hash; webhook diverifikasi + dikonfirmasi ulang; transaksi DB untuk aktivasi, pelepasan, dan penerbitan lisensi; migrasi baru (tidak mengubah yang lama); Conventional Commits; branch + PR ke `main` (proteksi: wajib lolos CI).
- **Ask first:** dependensi baru; perubahan kontrak API atau format sertifikat (memengaruhi app yang sudah beredar); perubahan skema di luar daftar di atas; perubahan harga/batas lisensi; perubahan CI/deploy; menyentuh VPS produksi atau data produksi; rotasi kunci.
- **Never:** commit `.env`, kunci, atau token; mencetak secret ke log/error/crash; menyimpan media, transkrip, nama file, path, atau IP; dependensi GPL/AGPL/SSPL; endpoint admin tanpa TOTP + audit; `unwrap()` di kode non-test; menerbitkan lisensi tanpa konfirmasi status pembayaran dari Xendit.

## Success Criteria

- [ ] Repo `rizkirchm97/clipforge-server` (private) dengan CI hijau dan `main` terproteksi.
- [ ] Alur integrasi lengkap (lihat Testing) lolos di CI terhadap Postgres sungguhan.
- [ ] Sertifikat dari server lolos verifikasi dengan `contract/cert-vectors.json`; vektor yang sama siap dipakai `licensing`.
- [ ] Batas 2 perangkat dan 3 pelepasan / 30 hari bertahan terhadap request paralel (test).
- [ ] Webhook duplikat atau token salah tidak menerbitkan lisensi (test).
- [ ] Log tidak memuat email, token, atau secret (test).
- [ ] Image Docker terbangun di CI; `deploy/compose.yml` + `Caddyfile` + `backup.sh` + `.env.example` lengkap; `backup.sh` + restore teruji lokal.
- [ ] (Setelah domain & VPS ada) staging: beli dengan Xendit test → aktivasi dari app → refresh → admin cabut → app ditolak saat refresh.

## Pertanyaan Terbuka

1. **Harga** `PRICE_IDR` dan `RENEWAL_PRICE_IDR` — hanya konfigurasi; tidak menghalangi build.
2. **Domain** — menghalangi staging (OAuth Google, DKIM Resend, cookie lintas subdomain), tidak menghalangi build & test lokal.
3. **Provider VPS & object storage** — dibutuhkan saat deploy pertama (Task deploy), bukan untuk build.
