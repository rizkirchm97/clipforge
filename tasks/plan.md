# Plan — `license-server`

Sumber: [SPEC-license-server.md](../SPEC-license-server.md). Kode di repo terpisah `rizkirchm97/clipforge-server` (lokal `C:\JAWA\hustle\clipforge-server`); plan & todo tetap di repo ini. Plan sebelumnya: [archive/](archive/).

## Ringkasan

11 task dalam 4 fase. Setiap task adalah irisan vertikal (migrasi + domain + endpoint + test integrasi) dan meninggalkan server yang bisa dijalankan. Test integrasi memakai `#[sqlx::test]` terhadap Postgres sungguhan (Podman lokal, service container di CI); layanan luar (Resend, Google, Xendit) ditiru dengan wiremock, jadi **tidak ada akun pihak ketiga yang dibutuhkan untuk build**. Staging sungguhan menunggu domain + VPS.

## Grafik dependensi

```mermaid
graph LR
    T1[1 Skeleton + CI] --> T2[2 Sertifikat CF1]
    T1 --> T3[3 Register + verifikasi email]
    T3 --> T4[4 Login + sesi]
    T4 --> T5[5 Reset password]
    T4 --> T6[6 Google OAuth]
    T4 --> T7[7 Order + Xendit]
    T2 --> T8[8 Perangkat + sertifikat]
    T7 --> T8
    T8 --> T9[9 Admin + TOTP + audit]
    T1 --> T10[10 Crash]
    T1 --> T11[11 Deploy kit]
```

## Fase

| Fase | Task | Hasil |
|---|---|---|
| 1 Fondasi | 1, 2 | Repo private + CI, `/healthz`, migrasi, format sertifikat + vektor kontrak |
| 2 Akun | 3, 4, 5, 6 | Daftar, verifikasi, login/refresh/logout (app & web), reset, Google |
| 3 Lisensi | 7, 8 | Beli → webhook → lisensi; aktivasi 2 perangkat, pelepasan, refresh sertifikat |
| 4 Admin & ops | 9, 10, 11 | Admin TOTP + audit, crash report, Docker/Caddy/backup/deploy |

## Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| Detail webhook Xendit Invoice (header token, payload, status) berbeda dari asumsi spec | Baca dokumentasi resmi di awal Task 7 sebelum menulis kode; konfirmasi status via `GET` invoice tetap wajib |
| sqlx `query!` butuh DB saat compile | `.sqlx/` di-commit (`cargo sqlx prepare`), CI memakai `SQLX_OFFLINE=true`; CI memeriksa `.sqlx` tidak basi |
| Podman di Windows berbeda perilaku dari Docker | Hanya untuk Postgres dev; CI & VPS memakai Docker. Bila `podman compose` bermasalah, `podman run` langsung |
| Race condition batas perangkat/pelepasan | `SELECT … FOR UPDATE` pada baris lisensi + test paralel (Task 8) |
| Kunci Ed25519 di `.env` | Hanya dibaca ke `SecretString`; test memastikan seed tidak muncul di log/`Debug`/error |
| Kuota Actions private | CI Linux saja, cache cargo, lewati docs-only (pola sama dengan repo aplikasi) |

## Checkpoint

- **A (setelah 1–2):** CI hijau, `main` terproteksi, vektor sertifikat final (dikunci sebelum `licensing` mulai).
- **B (setelah 3–6):** alur akun lengkap lewat HTTP; log bebas email/token.
- **C (setelah 7–8):** alur integrasi penuh spec (register → beli → aktivasi ×2 → `409` → lepas → refresh → cabut) hijau.
- **D (setelah 9–11):** semua success criteria spec kecuali staging; merge; status `SPEC.md`.
