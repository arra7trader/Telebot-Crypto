# Crypto Telegram Desk

Standalone Next.js app untuk bot Telegram crypto dengan:

- landing, pricing, dan payment confirmation manual
- admin login + approval membership
- futures desk execution-ready
- spot desk context-only
- data source Binance
- penyimpanan membership, payment, profile, dan tracking signal di Turso/libSQL

## Menjalankan project

1. Copy `.env.example` menjadi `.env.local`
2. Isi minimal:
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_WEBHOOK_SECRET`
3. Jalankan:

```bash
npm install
npm run dev
```

## Route penting

- `/`
- `/pricing`
- `/payment`
- `/admin/login`
- `/admin`
- `POST /api/telegram/webhook`

## Catatan database

Secara default project memakai file lokal:

```txt
TURSO_DATABASE_URL=file:./local.db
```

Jika Anda punya Turso remote, ganti `TURSO_DATABASE_URL` dan isi `TURSO_AUTH_TOKEN`.
