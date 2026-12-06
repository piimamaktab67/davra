# DAVRA 2.0 — Telegram Mini App va UNO multiplayer

Davra — Telegram ichida va oddiy brauzerda do‘stlar bilan UNO o‘ynash, musobaqalashish va natijalarni ulashish platformasi. Joriy versiyada faqat UNO o‘yini mavjud; DOMINO moduli va unga tegishli ishga tushadigan kod olib tashlangan.

## Platforma tarkibi

### UNO va xonalar
- 2–10 o‘yinchili xonalar, xona kodi, Telegram deep-link va qayta ulanish.
- Yakka mashg‘ulot uchun bot raqiblar. Botga qarshi o‘yinlar global raqobat reytingiga kiritilmaydi.
- Challenge xonalari faqat taklif qiluvchi va belgilangan raqib (yoki ochiq challenge’da birinchi qabul qiluvchi) uchun.
- Tomoshabin rejimi alohida ulanish turi: tomoshabin o‘yinchi o‘rnini egallamaydi, kartalar qo‘lini yoki sessiya tokenlarini olmaydi.
- Yangi, hech kim kirmagan xona 5 daqiqada tozalanadi. Oxirgi o‘yinchi chiqqach, qayta ulanish uchun 10 soniya beriladi.

### Profil, progress va raqobat
- Maxfiy Telegram raqamli ID o‘rniga ommaviy **Davra ID** (`DV-XXXXXXXX`) va ulashiladigan profil.
- XP, daraja, Bronze–Legend ligalari, mavsumiy Elo reytingi.
- Haftalik va umumiy reyting; faqat server tasdiqlagan insonlararo o‘yinlar raqobat reytingiga ta’sir qiladi.
- Birinchi o‘yin, birinchi g‘alaba, ketma-ket faollik, do‘st taklifi, klub va turnir yutuqlari.
- Kunlik vazifalar, streak va XP bilan ochiladigan kosmetik ramka, stol va karta dizaynlari.
- Do‘stlar bilan o‘zaro statistika (Rival System).

### Ijtimoiy va viral vositalar
- Bir martalik challenge yaratish va do‘stga havola yuborish.
- Taklif havolalari: referal faqat taklif qilingan foydalanuvchi insonlararo UNO o‘yinini yakunlaganda faollashadi.
- 3/5/10/25/50 tasdiqlangan taklif bosqichlari, XP va yutuqlar.
- Profilni ulashish, o‘yin natijasining Davra posterini yaratish, Telegram Story yoki tayyor xabar orqali ulashish. Telegram `shareMessage` (Mini App API 8.0+) va `shareToStory` (7.8+) qo‘llanmasa, oddiy Telegram ulashish havolasiga qaytadi.
- Bot inline rejimi: istalgan chatda `@BOT_USERNAME` orqali UNO xona, challenge yoki profil havolasini yuborish.

### Klublar va musobaqalar
- 30 nafargacha a’zoli klublar, taklif kodi, sardor, a’zoni chiqarish va klubni yopish.
- 4, 8 yoki 16 kishilik UNO turnirlari: ro‘yxatdan o‘tish, bosqichlar, uchrashuv xonalari va chempion.
- Turnir havolasi orqali kirish va o‘z uchrashuviga tez o‘tish.
- Platforma tadbirlari va vaqtli e’lonlar.

### Telegram bot
- `/start`, `/games`, `/uno`, `/profile`, `/leaderboard`, `/tournaments`, `/club`, `/challenge`, `/events`, `/help`.
- Admin: `/admin`, `/stats`, `/stat`, `/ban`, `/unban`, `/announce`, `/maintenance`.
- Mini App menyu tugmasi, inline query va o‘yin xabarnomalari.

### Admin panel
- DAU/WAU/MAU, ro‘yxatdan o‘tishlar, o‘yinlar, faol xonalar, klublar, turnirlar va referral konversiyasi.
- Foydalanuvchini qidirish va cheklash, xonalarni ko‘rish/yopish, texnik tanaffus.
- E’lonlar, platforma tadbirlari, admin amallari jurnali.
- Yangi UNO xonalari uchun bot qiyinligi (Oson/O‘rtacha/Qiyin) va standart qoidalarni boshqarish.
- Admin interfeysi asosiy Davra dizayn tizimi bilan bir xil.

## Texnik arxitektura
- Cloudflare Workers — HTTP API, Telegram webhook va statik Mini App.
- Durable Objects (`RoomSQLite`) — real vaqt UNO xonalari va WebSocket sessiyalari.
- Durable Object (`Hub`) — SQLite asosidagi foydalanuvchi, progress, reyting, klub, challenge, turnir, tadbir va admin ma’lumotlari.
- Telegram `initData` serverda bot tokeni bilan tekshiriladi. Brauzer yuborgan profil/ID admin ruxsatini bermaydi.
- Yangi Hub jadvallari va maydonlari additive tarzda yaratiladi; mavjud foydalanuvchi yozuvlari saqlanadi.

## O‘rnatish va deploy

1. ZIP ichidagi fayllarni GitHub repository’ning ildiziga joylang.
2. Cloudflare Worker’ni `wrangler.jsonc` bilan ulang. `ROOM` va `HUB` Durable Object binding’lari saqlangan bo‘lishi kerak.
3. Cloudflare dashboard yoki Wrangler orqali quyidagi Worker Secrets/vars’larni kiriting:
   - `BOT_TOKEN` — BotFather bergan token.
   - `BOT_USERNAME` — `@` belgisiz bot username.
   - `WEBHOOK_SECRET` — uzun, tasodifiy maxfiy kalit.
   - `ADMIN_IDS` — vergul bilan ajratilgan admin Telegram ID’lari.
4. Deploy qiling:

   ```bash
   npm install
   npx wrangler deploy
   ```

5. Quyidagi URL’ni brauzerda bir marta oching:

   ```text
   https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET
   ```

   Javobdagi `webhook.ok`, `commands.ok` va `menu.ok` muvaffaqiyatli bo‘lishi kerak.

6. BotFather’da `/mybots` → bot → **Bot Settings** → **Menu Button** yoki **Configure Mini App** orqali Worker URL’ini Mini App sifatida belgilang. BotFather versiyasida Main Mini App sozlamasi mavjud bo‘lsa, uni ham shu URL’ga yo‘naltiring.
7. Inline va Mini App’ning tayyor xabar ulashish funksiyalari uchun BotFather’ga `/setinline` yuboring, botni tanlang va placeholder matnini kiriting. Webhook `inline_query` yangilanishlarini qabul qiladi; `/api/setup` webhook konfiguratsiyasiga uni qo‘shadi.
8. Botga `/start` yuborib, Mini App’ni telefonda va Telegram Desktop’da oching. Xona, WebSocket, invite, inline, Story va admin funksiyalarini real Telegram muhitida tekshiring. `shareMessage` Telegram Mini App API 8.0+, `shareToStory` 7.8+ bo‘lgan klientlarda ishlaydi; qo‘llanmasa Davra oddiy ulashish havolasini taklif qiladi.

**Secret’larni hech qachon GitHub repository, ZIP ichidagi `.dev.vars` yoki ommaviy chatga joylamang.** `.dev.vars.example` faqat namuna.

## Admin panel
Admin panel Mini App ichidagi Profil bo‘limidan yoki botdagi `/admin` buyrug‘idan ochiladi. Admin ruxsati serverda `ADMIN_IDS` va imzolangan Telegram `initData` asosida tekshiriladi. Admin ID’lari faqat ishonchli egalar uchun belgilanadi.

Bot buyruqlari: `/admin`, `/stats`, `/stat`, `/ban TELEGRAM_ID`, `/unban TELEGRAM_ID`, `/announce xabar`, `/maintenance on`, `/maintenance off [xabar]`.

## Migratsiya — MUHIM

`wrangler.jsonc` dagi migratsiyalar tarixiy tartibda saqlanishi shart:
- `v1` — dastlabki `Room` Durable Object.
- `v2` — `Hub` Durable Object.
- `v3` — `Room` → `RoomSQLite` rename.
- `v4` — eski `DominoRoom` namespace.
- `v5` — foydalanilmayotgan `DominoRoom` namespace’ini o‘chirish.

`v1`–`v4` taglarini o‘zgartirmang, qayta nomlamang yoki o‘chirmang. `v5` Cloudflare deploy qilinganda eski Domino Durable Object ma’lumotlarini qaytarib bo‘lmaydigan tarzda o‘chiradi. Hub ichidagi yangi jadvallar/maydonlar mavjud ma’lumotlarni saqlagan holda avtomatik qo‘shiladi.

## Test va lokal ishga tushirish
Node.js 20+ tavsiya qilinadi.

```bash
npm install
npm test
npm run dev
```

Deploydan oldin `npm test` testlarining barchasi o‘tganini tekshiring. Mini App’ning Telegram autentifikatsiyasi va Telegram native UI imkoniyatlari faqat haqiqiy bot/Web App kontekstida to‘liq tekshiriladi.

## Muhim fayllar
- `public/index.html`, `public/style.css`, `public/app.js` — Mini App interfeysi va UNO.
- `public/admin.html`, `public/admin.css`, `public/admin.js` — admin panel.
- `public/davra-story.png`, `src/story.js` — brend natija posteri va dinamik SVG.
- `src/game.js` — UNO qoidalari, sozlanadigan bot qiyinligi va tomoshabin ko‘rinishi.
- `src/hub.js` — foydalanuvchi, XP, reyting, referral, klub, challenge, turnir va tadbirlar.
- `src/bot.js` — Telegram bot, buyruqlar va inline rejim.
- `src/tg.js` — Telegram `initData` imzosini tekshirish.
- `src/worker.js` — API, webhook, admin endpointlari va Room Durable Object.
- `wrangler.jsonc` — Cloudflare bindings va migratsiya tarixi.
