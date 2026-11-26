# 🎰 KASINO JUNA — FULLSTACK

Upgrade dari versi HTML satu-file (localStorage) menjadi **aplikasi fullstack beneran**:

| | Versi lama (HTML) | Versi ini (FULLSTACK) |
|---|---|---|
| Database | localStorage / IndexedDB (per-browser, tidak global) | **Server-side: Supabase (Postgres cloud) / SQLite / JSON** |
| Logika game | Di browser (bisa dibongkar via console) | **Server-authoritative** (RNG, rig, koin, XP — semua di server) |
| Panel Owner | ❌ BUG: bandar bisa lihat panel owner | ✅ **FIX: server 403 untuk semua endpoint owner/** — bandar mustahil masuk walau edit JavaScript |
| Multi-pemain | Tidak (data lokal masing-masing) | ✅ Satu database bersama + live feed realtime (SSE) |
| Password | Plaintext di localStorage | ✅ **Hash scrypt + salt** di server |
| Rig mode | Terlihat di response browser | ✅ Tidak pernah dikirim ke pemain (hanya bandar) |

## Akun default

| Username | Password | Role |
|---|---|---|
| `ad4m` | `0101` | 👑 OWNER |
| `juna` | `juna-razor` | 🕶️ BANDAR (ADMIN) |

Pemain baru daftar sendiri dan dapat 10.000 koin.

## Struktur

```
kasino-juna-fullstack/
├── server/
│   ├── server.js          # entry (zero-dependency — hanya Node built-ins)
│   ├── lib/
│   │   ├── api.js         # semua endpoint /api/* (termasuk guard owner 403)
│   │   ├── games.js       # RNG 5 meja: slot, dadu, roulette, crash, mines
│   │   ├── meta.js        # XP, level, VIP, achievement, misi, bonus, jackpot
│   │   ├── store.js       # lapisan domain: register/login/admin ops
│   │   ├── db.js          # adapter database: Supabase / SQLite / JSON
│   │   └── sse.js         # live feed global + engine bot
│   └── public/index.html  # client (hasil build)
├── client/                # sumber client (c0..c7 + css) — build.sh menggabungkan
├── supabase/schema.sql    # skema Postgres (jalankan sekali di Supabase)
├── test/
│   ├── run.sh + smoke.py  # 47 test API otomatis
│   └── visual.py          # 21 test UI (playwright) — termasuk bukti fix bug owner
└── .env.example
```

## Cara jalan (lokal — SQLite, tanpa setup)

```bash
node server/server.js          # atau: npm start
# buka http://localhost:3000
```

Butuh **Node 22+** (untuk `node:sqlite`). Tanpa `npm install` — tidak ada dependency.

## Cara pakai Supabase (database GLOBAL)

1. Buat project gratis di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** → paste seluruh isi `supabase/schema.sql` → Run.
3. Ambil **Project URL** dan **service_role key** (Settings → API).
4. Jalankan server:

```bash
export DB=supabase
export SUPABASE_URL=https://NAMA-PROJECT.supabase.co
export SUPABASE_SERVICE_KEY=eyJ...
node server/server.js
```

Deploy ke Railway / Render / VPS apa pun dengan 3 env var itu — semua pemain
dunia berbagi database yang sama. ⚠️ service_role key hanya di server,
jangan pernah ditulis di HTML/browser.

## Frontend di Netlify / Vercel? ("HTTP 404" saat Masuk)

Netlify/Vercel hanya meng-host file statis — endpoint `/api/*` **tidak ada** di sana,
jadi login bisa 404. Dua solusi:

1. **Tanpa Netlify/Vercel** (paling gampang): jalankan `node server/server.js` dan buka
   situs dari server itu — client sudah ikut disajikan server di `/`.
2. **Split deploy**: frontend di Netlify/Vercel + backend di Render/Railway/VPS.
   Edit `server/public/config.js` (atau `client/config.js` lalu rebuild):
   `window.KASINO_API_BASE = 'https://backend-kamu.onrender.com';`
   Server sudah mendukung CORS (preflight OPTIONS + header `Access-Control-Allow-*`).
   Panduan lengkap: `kasino-juna-netlify/BACA-DULU-DEPLOY.md` dan
   `kasino-juna-vercel/VERCEL-DEPLOY.md` (paket siap-upload: `index.html` + `config.js`
   di posisi paling atas ZIP, sekali upload langsung jadi halaman utama).
   Catatan: backend app ini butuh proses Node jalan terus (sesi, SSE, bot) —
   jangan ditaruh di Vercel Functions (serverless); pakai Render/VPS.

## Perintah

```bash
npm start        # jalankan server (alias node server/server.js)
npm run build    # gabung client/c*.js + css → server/public/index.html
npm test         # reset DB lokal → 47 smoke test API
python3 test/visual.py   # 21 test UI (server harus jalan di :3999)
```

## API singkat

| Endpoint | Akses | Fungsi |
|---|---|---|
| `POST /api/auth/login` / `register` | publik | masuk / daftar (balas token) |
| `GET /api/me` | login | profil + misi + VIP + status bonus |
| `POST /api/play/slot|dadu|roulette` | login | putaran instan (server hitung) |
| `POST /api/play/crash/start|cashout|finish` | login | crash multi-langkah |
| `POST /api/play/mines/start|click|cashout` | login | mines multi-langkah |
| `GET /api/feed`, `/api/leaderboard` | login | live feed & papan |
| `GET/POST /api/bandar/*` | **ADMIN/OWNER** | rig, koin, ban, bot |
| `GET/POST /api/owner/*` | **OWNER SAJA** | marquee, ekonomi, jabatan, reset |
| `GET /api/stream` | login | SSE: feed realtime, settings, force-refresh |

## Detail fix bug "bandar bisa lihat panel owner"

Dulu di client (`allowedViews()`): tab secret dibuka untuk `ADMIN || OWNER`,
jadi bandar masuk panel owner. Sekarang ada **3 lapis**:

1. **Nav** — tab Owner hanya dirender untuk role OWNER.
2. **Router client** — `go('owner')` ditolak untuk non-owner.
3. **Server (benteng utama)** — semua route `/api/owner/*` membalas
   **403 Khusus owner. 👑** untuk ADMIN. Ditambah verifikasi otomatis:
   bandar mem-fetch `/api/owner/state` langsung dari console → tetap 403
   (dibuktikan di `test/visual.py`).

## Catatan

- Ini proyek permainan/mainan — koin virtual, bukan uang nyata.
- Sesi login disimpan in-memory di server (token 7 hari); restart server
  membuat semua logout (data tetap aman di database).
