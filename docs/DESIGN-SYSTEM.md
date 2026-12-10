# Design System — "Pro-Studio Dark"

| | |
|---|---|
| Status | Draf untuk review |
| Tanggal | 2026-12-10 |
| Dokumen terkait | [PRD](PRD.md) · [TD](TD.md) |
| Implementasi | `src/app.css` (`@theme`, Tailwind v4) · komponen di `src/lib/components/` |

Dokumen ini adalah **sumber kebenaran token**. `src/app.css` harus identik dengan §2; perubahan token diubah di sini dulu.

## 1. Prinsip
1. **Konten adalah bintangnya.** UI gelap dan tenang agar warna video dinilai akurat; warna kuat hanya untuk status dan aksi.
2. **Permukaan solid, bukan kaca.** Tanpa `backdrop-filter`, tanpa blur di atas `<video>`; kedalaman dibuat dari tingkat permukaan + border 1 px.
3. **Angka harus stabil.** Semua timecode, skor, persentase, dan kecepatan memakai `font-mono tabular-nums` agar tidak "bergoyang" saat berubah.
4. **Padat tapi terbaca.** Teks dasar 13 px seperti aplikasi editing profesional, kontras ≥ WCAG AA.
5. **Jujur.** Progres menampilkan ETA nyata; teks tidak menjanjikan hal yang tidak terjadi (mis. privasi saat BYOK aktif).

## 2. Token

### 2.1 Warna
```css
@theme {
  /* Permukaan (gelap → terang) */
  --color-canvas:   #09090b;  /* latar aplikasi, area stage */
  --color-panel:    #121215;  /* zona kiri/kanan/bawah, kartu auth */
  --color-elevated: #1c1c21;  /* kartu klip, input, popover */
  --color-subtle:   #27272a;  /* border, divider, track progress */

  /* Teks */
  --color-fg:    #fafafa;     /* teks utama */
  --color-muted: #a1a1aa;     /* teks sekunder, label */
  --color-faint: #71717a;     /* placeholder, teks nonaktif — bukan untuk info penting */

  /* Brand & aksi */
  --color-accent:        #6366f1; /* fokus, border aktif, isi progress, seleksi */
  --color-accent-strong: #4f46e5; /* latar tombol primer (teks putih) */
  --color-accent-fg:     #818cf8; /* teks/link/ikon beraksen */

  /* AI */
  --color-ai:    #a855f7;     /* aksen elemen hasil AI (border, ikon sparkle) */
  --color-ai-fg: #c084fc;     /* teks beraksen AI */

  /* Status */
  --color-status-gpu: #22c55e;  /* GPU aktif, sukses, skor tinggi */
  --color-status-cpu: #f59e0b;  /* fallback CPU, peringatan, skor sedang */
  --color-danger:        #ef4444; /* ikon/border error */
  --color-danger-strong: #dc2626; /* latar tombol destruktif (teks putih) */
  --color-danger-fg:     #f87171; /* teks error */
}
```

**Kontras terukur** (rasio WCAG, dihitung 2026-12-10). Batas: teks ≥ 4.5, elemen UI non-teks ≥ 3.0.

| Foreground | canvas | panel | elevated | subtle | Dipakai untuk |
|---|---|---|---|---|---|
| `fg` | 19.06 | 17.91 | 16.26 | 14.27 | Teks |
| `muted` | 7.76 | 7.30 | 6.62 | 5.81 | Teks |
| `faint` | 4.12 | 3.87 | 3.51 | 3.08 | Placeholder/nonaktif saja ⚠️ |
| `accent` | 4.45 | 4.19 | 3.80 | 3.33 | **Non-teks saja** |
| `accent-fg` | 6.67 | 6.27 | 5.69 | 4.99 | Teks |
| `ai` | 5.03 | 4.73 | 4.29 | 3.76 | Non-teks |
| `ai-fg` | 7.53 | 7.08 | 6.42 | 5.64 | Teks |
| `status-gpu` | 8.73 | 8.21 | 7.45 | 6.54 | Teks & non-teks |
| `status-cpu` | 9.26 | 8.71 | 7.90 | 6.94 | Teks & non-teks |
| `danger-fg` | 7.19 | 6.76 | 6.14 | 5.38 | Teks |

| Kombinasi tombol | Rasio |
|---|---|
| putih di atas `accent-strong` | 6.29 ✅ |
| putih di atas `danger-strong` | 4.83 ✅ |
| putih di atas `accent` / `danger` (dilarang) | 4.47 / 3.76 ❌ |

> Token `accent-strong`, `accent-fg`, `ai-fg`, `danger*`, `fg`, `muted`, `faint` adalah tambahan atas brief awal — ditambahkan karena warna brief gagal AA untuk teks.

### 2.2 Tipografi
```css
@theme {
  --font-sans: "Plus Jakarta Sans Variable", system-ui, sans-serif;
  --font-mono: "JetBrains Mono Variable", ui-monospace, monospace;
}
```
| Token | Ukuran / line-height | Weight | Pemakaian |
|---|---|---|---|
| `text-display` | 24 / 32 | 700 | Judul langkah onboarding, judul kartu auth |
| `text-title` | 18 / 26 | 600 | Judul dialog, nama proyek |
| `text-heading` | 15 / 22 | 600 | Judul zona/panel, judul hook klip |
| `text-body` | 13 / 20 | 400 | **Default UI** |
| `text-small` | 12 / 16 | 400–500 | Metadata, helper text |
| `text-label` | 11 / 14 | 600, uppercase, tracking 0.04em | Label seksi |
| `mono-sm` | 12 / 16 | 500 | Timecode di timeline, MB/s, % |
| `mono-lg` | 20 / 28 | 600 | Timecode utama di stage, skor di detail klip |

Font di-self-host dari `@fontsource-variable/*` (OFL-1.1); tidak ada CDN.

### 2.3 Spasi, Radius, Garis, Bayangan, Lapisan
| Kategori | Nilai |
|---|---|
| Spasi (dasar 4 px) | 1=4 · 2=8 · 3=12 · 4=16 · 5=20 · 6=24 · 8=32 · 10=40 |
| Radius | `sm` 4 (badge, chip) · `md` 6 (tombol, input) · `lg` 10 (kartu) · `xl` 14 (kartu auth/wizard) · `full` (pill) |
| Border | 1 px `subtle`; aktif/terseleksi 1 px `accent`; hasil AI 1 px `ai` |
| Bayangan | Hanya overlay (popover, dialog, toast): `0 8px 24px rgb(0 0 0 / 0.5)` — tanpa blur latar |
| Z-index | base 0 · sticky 10 · dropdown 20 · overlay 30 · dialog 40 · toast 50 |

### 2.4 Layout
```css
@theme {
  --spacing-auth-card: 400px;
  --spacing-wizard-card: 640px;
  --spacing-topbar: 48px;
  --spacing-left-zone: 320px;
  --spacing-right-zone: 352px;
  --spacing-bottom-zone: 152px;
}
```
Jendela minimum 1024×640. Pada lebar ≥ 1280 keempat zona tampil (stage ≈ lebar − 320 − 352 ≥ 608 px); di bawah 1280 panel kiri (320) dan kanan (352) bisa dilipat sehingga stage tetap ≥ 600 px.

### 2.5 Gerak
| Token | Nilai | Pemakaian |
|---|---|---|
| `duration-fast` | 120 ms | Hover, toggle, tooltip |
| `duration-base` | 200 ms | Dialog, panel, perpindahan langkah wizard |
| `ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Semua transisi masuk |

`prefers-reduced-motion: reduce` → durasi 0 kecuali indikator progres. Animasi hanya `opacity` dan `transform` (komposit GPU), tidak pernah `width/height/top/left`.

### 2.6 Ikon
Lucide (`@lucide/svelte`, ISC), stroke 1.75. Ukuran 16 px (inline, tombol kecil) dan 20 px (tombol ikon, nav). Ikon tanpa teks wajib `aria-label` + tooltip.

## 3. Alur Layar

```mermaid
stateDiagram-v2
    [*] --> Bootstrap
    Bootstrap --> Login: belum login / logout
    Bootstrap --> Onboarding: lisensi aktif, onboarding belum selesai
    Bootstrap --> Workspace: lisensi aktif, onboarding selesai
    Login --> DeviceLimit: 409 device_limit
    DeviceLimit --> Login: perangkat dilepas, aktivasi ulang
    Login --> Onboarding: aktivasi berhasil (pertama kali)
    Login --> Workspace: aktivasi berhasil (sudah onboarding)
    state Onboarding {
        [*] --> SystemCheck
        SystemCheck --> ChooseEngine
        ChooseEngine --> QuickStart
    }
    Onboarding --> Workspace: impor video / video contoh
    Workspace --> Workspace: banner Locked / UpdateExpired (fitur proses dikunci)
```

## 4. Tata Letak Layar

### 4.1 Login (`auth-card` 400 px)
```
┌──────────────────────────── canvas + pola titik ────────────────────────────┐
│                       ┌──────────── panel, radius xl ────────────┐           │
│                       │  ◆ ClipForge   [v1.0 • Local Engine]      │           │
│                       │  Email          [______________________]  │           │
│                       │  Password       [__________________ 👁]  │           │
│                       │  [        Masuk (accent-strong)        ]  │           │
│                       │  ─────────────── atau ───────────────     │           │
│                       │  [   G  Masuk dengan Google (secondary) ] │           │
│                       │  Lupa password? · Buat akun               │           │
│                       │  🔒 trust micro-copy (text-small, muted)  │           │
│                       └───────────────────────────────────────────┘           │
└──────────────────────────────────────────────────────────────────────────────┘
```
Pola titik: `radial-gradient` 1 px `subtle` setiap 24 px di `canvas` — statis, tanpa animasi.

### 4.2 Onboarding (`wizard-card` 640 px)
Stepper 3 langkah di atas kartu (`1 System Check · 2 AI Engine · 3 Mulai`), tombol Kembali/Lanjut di footer kartu. Langkah 2: dua `RadioCard` berdampingan (Local AI / BYOK), masing-masing 300 px.

### 4.3 Workspace (4 zona)
```
┌─────────────────────────── TitleBar / TopBar 48 px ────────────────────────────┐
│ ●●● Nama proyek ▾        [GPU • Lokal]        [Batch Export]     ─  ☐  ✕      │
├──────────────┬─────────────────────────────────────────┬───────────────────────┤
│ Clip Feed    │               Stage (flex)              │ Transkrip | Caption   │
│ 320 px       │          preview 9:16 di canvas         │ 352 px                │
│ panel        │   SafeZoneMask (SVG) · kotak wajah      │ panel                 │
│ ClipCard×N   │   timecode mono-lg · kontrol play       │ virtual list kata     │
├──────────────┴─────────────────────────────────────────┴───────────────────────┤
│ Timeline 152 px — canvas: waveform, playhead, region klip, handle in/out       │
└────────────────────────────────────────────────────────────────────────────────┘
```

```mermaid
flowchart TB
    WS[Workspace]
    WS --> TB[TitleBar]
    TB --> PN[ProjectMenu]
    TB --> HSP[HardwareStatusPill]
    TB --> BE[BatchExportButton]
    TB --> WC[WindowControls<br/>Win/Linux saja]
    WS --> LZ[ClipFeed]
    LZ --> CC[ClipCard]
    CC --> VSB[ViralityScoreBadge]
    WS --> ST[Stage]
    ST --> VP[VideoPreview 9:16]
    ST --> SZ[SafeZoneMask]
    ST --> FB[FaceBoxOverlay]
    ST --> PC[PlaybackControls]
    WS --> RZ[InspectorTabs]
    RZ --> TE[TranscriptEditor<br/>virtual list]
    RZ --> CP[CaptionPresetPicker]
    WS --> BZ[Timeline]
    BZ --> WF[WaveformCanvas]
    BZ --> RG[ClipRegion + handle in/out]
```

## 5. Komponen
Primitive aksesibel dari **Bits UI**; styling hanya lewat token.

| Komponen | Dasar | Varian / status | Catatan |
|---|---|---|---|
| `Button` | `<button>` | primary (`accent-strong`), secondary (`elevated` + border), ghost, danger (`danger-strong`); ukuran sm 28 / md 32 / lg 40 px; loading, disabled | Loading menahan lebar & menampilkan spinner |
| `IconButton` | `<button>` | ghost, secondary | Area klik ≥ 32×32 px; wajib `aria-label` |
| `TextField` / `PasswordField` | `<input>` | default, fokus, error, disabled | Label selalu terlihat; error dengan `danger-fg` + ikon |
| `Select` | Bits Select | — | Pemilih provider STT/LLM |
| `Switch` | Bits Switch | on/off/disabled | SafeZone, crash report opt-in |
| `Tabs` | Bits Tabs | — | Zona kanan: Transkrip / Caption |
| `RadioCard` | Bits RadioGroup | default, hover, terpilih (border `accent`), disabled | Onboarding langkah 2 |
| `Stepper` | custom | selesai / aktif / berikut | Onboarding |
| `Progress` | Bits Progress | determinate, indeterminate | Isi `accent`, track `subtle`; label `mono-sm` (%, MB/s, ETA) |
| `StatusPill` / `HardwareStatusPill` | custom | GPU (`status-gpu`), CPU (`status-cpu`), BYOK (`accent-fg`) | Titik warna **+ teks** (tidak hanya warna) |
| `ViralityScoreBadge` | custom | ≥ 80 Tinggi (`status-gpu`) · 60–79 Sedang (`status-cpu`) · < 60 Rendah (`muted`) | Angka `mono` + label tingkat |
| `ClipCard` | custom | default, hover, terpilih, dismissed | Judul hook, durasi `mono`, alasan AI (2 baris, expand), border kiri `ai` untuk hasil AI |
| `Dialog` | Bits Dialog | — | Fokus terkunci, Esc menutup; dipakai untuk batas perangkat |
| `Tooltip` | Bits Tooltip | — | Delay 400 ms |
| `Toast` | custom, `aria-live="polite"` | info, sukses, error | Maks. 3 tampil; error tidak hilang otomatis |
| `Banner` | custom | warning (`status-cpu`), error (`danger`) | Lisensi Locked / UpdateExpired, di bawah TopBar |
| `TitleBar` | custom | macOS (traffic lights native) / Win-Linux (tombol sendiri) | `data-tauri-drag-region` |
| `SafeZoneMask` | SVG | TikTok / Reels / Shorts | Overlay non-interaktif; nilai batas diukur ulang dari UI terbaru di spec `workspace-ui` |
| `TranscriptEditor` | virtual list | kata aktif (latar `accent` 20%), kata diedit (garis bawah `ai`) | Klik kata → seek; render teks, bukan HTML |
| `WaveformCanvas` / `Timeline` | Canvas 2D | — | Gambar ulang hanya saat data/zoom berubah; playhead di layer terpisah |

## 6. Aksesibilitas
- Fokus terlihat di semua elemen interaktif: `outline: 2px solid var(--color-accent); outline-offset: 2px` (non-teks ≥ 3:1 ✅).
- Semua alur dapat diselesaikan dengan keyboard; urutan tab mengikuti zona kiri → tengah → kanan → bawah.
- Status tidak pernah hanya dengan warna (pill, badge, error selalu punya teks/ikon).
- Target klik ≥ 32×32 px (≥ 44×32 untuk tombol jendela).
- Canvas (waveform/timeline) punya padanan keyboard & `aria-label` deskriptif; nilai in/out juga bisa diketik.

### Shortcut workspace
| Tombol | Aksi |
|---|---|
| `Space` | Putar / jeda |
| `J` `K` `L` | Mundur / jeda / maju (tekan ulang = lebih cepat) |
| `←` `→` | Geser 1 detik · `Shift` = 5 detik |
| `I` / `O` | Set in / out klip terpilih |
| `↑` / `↓` | Klip sebelumnya / berikutnya di feed |
| `Ctrl/Cmd + E` | Export klip terpilih |
| `Ctrl/Cmd + F` | Cari di transkrip |

## 7. Aturan Performa UI
- **Dilarang `backdrop-filter`** di seluruh `src/` (dicek CI `lint:css`).
- Daftar panjang (transkrip, feed > 50 item) wajib virtual scroll.
- Waveform & timeline digambar di `<canvas>`; data peaks dihitung di Rust, bukan di JS.
- Update progres dari event dibatasi ≤ 10×/detik; tidak memicu re-render seluruh zona.
- Animasi hanya `opacity`/`transform`.

## 8. Suara & Microcopy
- **Tanpa kata ganti orang** (tidak memakai "Anda", "kamu", "dia") di teks Bahasa Indonesia. Gunakan kalimat perintah, bentuk pasif, atau frasa benda; kepemilikan ditulis "akun ini" / "perangkat ini". Contoh: "Lisensi berakhir dalam 5 hari", "Batas 2 perangkat tercapai. Pilih perangkat yang akan dilepas." Versi Inggris boleh memakai "you" bila lebih alami.
- Lugas, singkat, tanpa jargon bila ada padanan umum; istilah teknis yang memang dikenal kreator boleh (GPU, BYOK, 9:16).
- Error = apa yang terjadi + apa yang bisa dilakukan. Contoh: "Encoder GPU gagal dimulai. Klip diekspor dengan CPU — sedikit lebih lambat."
- Angka dengan satuan: `1,2 GB`, `38 MB/s`, `ETA 04:12` (format lokal ID memakai koma desimal).

**Trust micro-copy (halaman login)**
| ID | EN |
|---|---|
| Internet hanya dipakai untuk login dan verifikasi lisensi. Video dan AI diproses di perangkat ini — kecuali provider cloud (BYOK) dipilih secara manual. | Internet is only used for sign-in and license checks. Video and AI run on this device — unless you choose a cloud provider (BYOK) yourself. |

## 9. Keputusan
1. **Sapaan:** tanpa kata ganti orang (lihat §8).
2. **Logo & ikon aplikasi:** placeholder SVG sesuai token dibuat di `foundation` (sumber tunggal `src-tauri/icons/source.svg` → `tauri icon`); diganti aset final di `release`.
