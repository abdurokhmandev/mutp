# Ustozxona

Ustozlar o'z onlayn maktabini ochib, kurs sotadigan platforma. Next.js 16, PostgreSQL, Drizzle.

## Lokal ishga tushirish

Node 22.18 yoki yangiroq kerak. PostgreSQL o'rnatish shart emas.

    npm install
    npm run db:migrate
    npm run db:seed     # ixtiyoriy: namuna maktab va kurslar
    npm run dev         # http://localhost:3000

Namuna hisoblar va parol `scripts/seed.ts` ichida. Lokal baza bitta jarayonda ishlaydi: `db:migrate`, `db:seed` va `admin` buyruqlaridan oldin `npm run dev` ni to'xtating.

## Tekshirish

    npm test
    npm run typecheck
    npm run build

## Serverga qo'yish

1. `.env.example` dagi o'zgaruvchilarni kiriting. `DATABASE_URL` majburiy.
2. `UPLOAD_DIR` ni doimiy diskka yo'naltiring, aks holda har joylashda cheklar va videolar yo'qoladi.
3. Yig'ish: `npm run build`. Ishga tushirish: `npm start` (bazani o'zi yangilaydi).
4. Saytda ro'yxatdan o'ting va `npm run admin -- 901234567` bilan o'zingizni admin qiling. Yangi maktablar `/admin` sahifasida tasdiqlanadi.
5. Telegram bot uchun webhook'ni `https://<domen>/api/telegram` ga, `secret_token` ni `TELEGRAM_WEBHOOK_SECRET` ga teng qilib o'rnating.

## Tuzilishi

- `lib/core` asosiy qoidalar: sotuv, o'qish, hisob. Testlar shu yerni tekshiradi.
- `lib/adras.ts` nomdan adras naqshini to'qiydi.
- `app/actions.ts`, `app/ustoz/actions.ts` forma amallari.
- `app/ustoz` ustoz kabineti, `app/oqish` o'quvchi tomoni.
