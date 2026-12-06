# Davra — Telegram Mini App va UNO multiplayer

Davra — do‘stlar bilan Telegram ichida yoki brauzerda UNO o‘ynash uchun platforma. Asosiy tajriba UNO xonalari, botlarga qarshi yakka o‘yin, profil, haftalik reyting va administrator boshqaruvidan iborat.

## O‘yinchilar uchun
- 2–10 o‘yinchili UNO xonalari, xona kodi va taklif havolasi.
- Botlarga qarshi yakka o‘yin.
- Xona ichida qayta ulanish va sessiyani tiklash.
- Profil statistikasi, takliflar va haftalik challenge.
- Haftalik va umumiy UNO reytingi — Telegram profili bo‘lmasa ham ochiq.
- Bo‘sh qolgan xonalar yopiladi: yangi xona 5 daqiqa ichida hech kim kirmasa yopiladi; oxirgi o‘yinchi uzilgach 10 soniyalik qayta ulanish oynasidan so‘ng yopiladi.

## Ushbu yangilanishdagi tuzatishlar
- DOMINO sahifasi, UI, bot buyrug‘i, server endpointlari va o‘yin moduli olib tashlandi; faqat UNO qoladi.
- Xona bo‘sh qolsa 10 soniyalik qayta ulanish imkoniyatidan keyin yopiladi. Yangi ochilgan, ammo hech kim kirmagan xona 5 daqiqada yopiladi.
- Reyting Telegram profilidan mustaqil yuklanadi; g‘oliblar statistikasi ham to‘g‘ri qayd etiladi.
- WebSocket manzili bir xil origin’dan tuziladi va `Upgrade` sarlavhasi harf registriga bog‘liq bo‘lmagan tarzda tekshiriladi.
- Admin panel asosiy ilovaning ranglari va shriftlariga moslashtirildi; foydalanuvchilar, xonalar, e’lonlar, texnik tanaffus va jurnal bo‘limlari mavjud.

## Bot buyruqlari
- `/start` — bosh menyu.
- `/games` — UNO haqida.
- `/uno` — yangi UNO xonasi.
- `/profile` — profil va statistika.
- `/leaderboard` — haftalik reyting.
- `/help` — yordam.

Guruhga botni qo‘shgach `/uno` yuborish mumkin.

## Administrator paneli
Admin panel Mini App ichidagi Profil bo‘limidan yoki botdagi `/admin` orqali ochiladi. Server `ADMIN_IDS` dagi Telegram ID’ni va imzolangan `initData`ni tekshiradi.

- Umumiy statistika, faol foydalanuvchilar va faol xonalar.
- Foydalanuvchini ism, username yoki Telegram ID orqali qidirish; cheklash/ochish.
- Faol UNO xonalarini ko‘rish va majburiy yopish.
- Oxirgi 300 ta faol foydalanuvchiga e’lon yuborish va holatini tekshirish.
- Texnik tanaffusni yoqish/o‘chirish.
- Administrator amallari jurnali.

Bot admin buyruqlari: `/admin`, `/stats`, `/stat`, `/ban TELEGRAM_ID`, `/unban TELEGRAM_ID`, `/announce xabar`, `/maintenance on`, `/maintenance off [xabar]`.

## Deploy
1. ZIP ichidagi fayllarni GitHub repository’ga joylang.
2. Cloudflare Worker uchun deploy command: `npx wrangler deploy`.
3. Worker Secrets sifatida `BOT_TOKEN`, `BOT_USERNAME`, `WEBHOOK_SECRET`, `ADMIN_IDS` kiriting.
4. Deploydan so‘ng `https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET` manzilini oching. `webhook.ok`, `commands.ok` va `menu.ok` muvaffaqiyatli bo‘lishi kerak.
5. BotFather orqali Mini App URL sifatida Worker URL’ini belgilang.

`ADMIN_IDS` — vergul bilan ajratilgan Telegram numeric ID’lari. `BOT_TOKEN` va `WEBHOOK_SECRET`ni GitHub yoki chatga joylamang.

## Durable Objects migratsiyasi — MUHIM
Mavjud migratsiyalar tarixi o‘zgartirilmagan. `v1`–`v3` — avvalgi UNO/Hub klasslari va rename tarixi; `v4` avvalgi DOMINO klassini qo‘shgan; `v5` endi ishlatilmaydigan `DominoRoom` namespace’ini o‘chiradi. `v1`–`v4` teglarini qayta nomlamang, o‘chirmang yoki tartibini almashtirmang. `v5` deploy qilinishi DOMINO Durable Object ma’lumotlarini butunlay o‘chiradi.

## Lokal test
Node.js 20+ tavsiya qilinadi.

```bash
npm install
npm test
npm run dev
```

## Muhim fayllar
- `public/index.html`, `public/style.css`, `public/app.js` — Mini App interfeysi va UNO o‘yini.
- `public/admin.html`, `public/admin.css`, `public/admin.js` — administrator paneli.
- `src/game.js` — UNO qoidalari.
- `src/hub.js` — foydalanuvchilar, reyting, xonalar va admin jurnali.
- `src/bot.js` — Telegram bot buyruqlari.
- `src/tg.js` — Telegram `initData` imzosini tekshirish.
- `src/worker.js` — API, webhook va UNO Durable Object.
- `wrangler.jsonc` — Cloudflare bindings va migratsiyalar.
