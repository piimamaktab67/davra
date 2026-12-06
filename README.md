# Davra — Telegram ichidagi do‘stlar uchun o‘yinlar

Davra — Telegram Bot + Mini App ko‘rinishidagi multiplayer platforma. Hozircha faqat **UNO** va **DOMINO** mavjud. Yangi o‘yinlar katalogga keyinroq qo‘shilishi mumkin, ammo bu buildga boshqa o‘yin qo‘shilmagan.

## Asosiy imkoniyatlar

### O‘yinchilar uchun
- UNO: oldingi `davra (2)` versiyasidagi karta mexanikasi, stol animatsiyalari, ovozlar, rang tanlash, maxsus kartalar, raund va match hisobi.
- DOMINO: 2–4 o‘yinchi, double-six (28 dona) to‘plam, xonalar, taklif havolasi, server tekshiradigan yurishlar, tortish/o‘tkazish, blok holatida ochko bo‘yicha g‘olib.
- Telegram deep-link orqali kerakli o‘yin xonasiga bir bosishda kirish.
- Xona kodi, taklif havolasi va natijani ulashish.
- DOMINO tezkor reaksiyalari.
- Telegram profilidagi ism, shaxsiy o‘yin statistikasi va takliflar hisoblagichi.
- Haftalik 5 ta o‘yin challenge’i va UNO/DOMINO bo‘yicha haftalik yoki umumiy reyting.
- Internet uzilganda WebSocket qayta ulanishi va o‘yinchi sessiyasini qayta tiklash.

### Bot buyruqlari
- `/start` — bosh menyu va Mini App’ni ochish.
- `/games` — UNO va DOMINO katalogi.
- `/uno` — UNO xonasini yaratish.
- `/domino` — DOMINO xonasini yaratish.
- `/profile` — o‘yin statistikasi va haftalik challenge.
- `/leaderboard` — haftalik reyting.
- `/help` — yordam.

Guruhga qo‘shilgach, botda `/uno` yoki `/domino` yuborish mumkin. Bot xona yaratib, Telegram deep-link taklifini beradi.

### Administrator imkoniyatlari
Admin saytga Mini App ichidan ko‘ringan **Admin panel** tugmasi orqali yoki botdagi `/admin` orqali kiradi. Admin panel faqat `ADMIN_IDS` ro‘yxatidagi Telegram ID'larga ochiladi; server Telegram `initData` imzosini tekshiradi.

- Umumiy ko‘rsatkichlar: foydalanuvchilar, faollik, o‘yinlar, guruhlar, faol xonalar.
- Foydalanuvchilarni qidirish va cheklash/cheklovni olib tashlash.
- UNO va DOMINO xonalarini ko‘rish va majburiy yopish.
- Oxirgi faol 300 tagacha foydalanuvchiga e’lon yuborish va yuborish holatini kuzatish.
- Texnik tanaffusni yoqish/o‘chirish va foydalanuvchilarga xabar belgilash.
- Admin amallari jurnalini ko‘rish.
- Haftalik eng faol g‘oliblarni ko‘rish.

Admin bot buyruqlari:
- `/admin` — admin panelni ochish.
- `/stat` yoki `/stats` — tezkor statistika.
- `/ban TELEGRAM_ID` va `/unban TELEGRAM_ID` — foydalanuvchini cheklash/ochish.
- `/announce xabar` — bot foydalanuvchilariga e’lon yuborish.
- `/maintenance on` yoki `/maintenance off [xabar]` — yangi xonalar ochilishini vaqtincha boshqarish.

## Deploy qilish

### 1. GitHub
1. ZIP ichidagi barcha fayllarni GitHub repository’ga joylang.
2. `src`, `public`, `test`, `wrangler.jsonc`, `package.json` va hujjat fayllari ham yuklanganini tekshiring.
3. `node_modules`, `.wrangler` va haqiqiy `.dev.vars` faylini repository’ga yuklamang.

### 2. Cloudflare
1. Workers & Pages ichida GitHub repository’ni `davra` Worker’iga ulang.
2. Build/deploy command: `npx wrangler deploy`.
3. Cloudflare → Worker → Settings → Variables and Secrets bo‘limida quyidagi qiymatlarni Secret sifatida kiriting:

| Nomi | Qiymati |
|---|---|
| `BOT_TOKEN` | BotFather bergan maxfiy token |
| `BOT_USERNAME` | `DavramizBot` (`@` belgisisiz) |
| `WEBHOOK_SECRET` | O‘zingiz yaratgan uzun tasodifiy maxfiy kalit |
| `ADMIN_IDS` | Administrator Telegram ID raqamlari, vergul bilan ajratilgan |

`BOT_TOKEN` va `WEBHOOK_SECRET`ni chat, GitHub yoki skrinshotlarda oshkor qilmang.

### 3. Telegram webhook va buyruqlarni qayta sozlash
Deploy muvaffaqiyatli tugagach, brauzerda quyidagi URL’ni oching:

```text
https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET
```

`WEBHOOK_SECRET` o‘rniga o‘zingizning haqiqiy secret qiymatingizni yozing. Javobda `webhook.ok`, `commands.ok`, `menu.ok` qiymatlari `true` bo‘lishi kerak. Har bir yangi deploydan keyin bu endpointni bir marta qayta chaqirish tavsiya etiladi — Telegram bot buyruqlari va menyu tugmasi yangilanadi.

So‘ng BotFather → `/mybots` → `DavramizBot` → Bot Settings → Configure Mini App / Enable Mini App orqali Worker URL’ini Mini App manzili sifatida belgilang.

### 4. Adminni belgilash
`ADMIN_IDS` ga o‘zingizning Telegram numeric ID’ingizni yozing. Bir nechta admin bo‘lsa, vergul bilan ajrating. Keyin Worker’ni qayta deploy qiling. Admin bot bilan shaxsiy chatda `/admin` yuboradi.

## Durable Objects migratsiyasi — MUHIM

`wrangler.jsonc` dagi migratsiya tarixini o‘zgartirmang va eski teglarni o‘chirmang:

- `v1` — avvalgi `Room` SQLite klassi.
- `v2` — `Hub` SQLite klassi.
- `v3` — `Room` → `RoomSQLite` rename migratsiyasi.
- `v4` — yangi `DominoRoom` SQLite klassi.

Bu loyiha avval muvaffaqiyatli deploy qilingan `v1`–`v3` tarixiga tayanadi. Yangi `v4` faqat DOMINO uchun yangi namespace qo‘shadi. `v1`–`v3` ni qayta yozish, tartibini almashtirish yoki `new_classes` bilan almashtirish Cloudflare deploy xatosi va ma’lumot yo‘qolishiga olib kelishi mumkin. Agar remote Worker migratsiya tarixi bu ro‘yxatga mos kelmasa, deployni davom ettirmasdan avval tarixni tekshiring.

## Lokal test

Node.js 20+ tavsiya qilinadi.

```bash
npm install
npm test
npm run dev
```

Testlar UNO qoidalarini 600 ta to‘liq avtomatik o‘yin bilan, DOMINO esa aniq qoidalar va 250 ta tasodifiy to‘liq davra bilan tekshiradi.

## Muhim fayllar

- `public/index.html`, `public/style.css`, `public/app.js` — UNO Mini App va bosh sahifa.
- `public/domino.html`, `public/domino.css`, `public/domino.js` — DOMINO Mini App.
- `public/admin.html`, `public/admin.css`, `public/admin.js` — admin panel.
- `src/game.js` — UNO o‘yin qoidalari.
- `src/domino.js` — DOMINO qoidalari.
- `src/domino-room.js` — DOMINO Durable Object va WebSocket boshqaruvi.
- `src/hub.js` — foydalanuvchilar, statistika, reyting, xonalar va admin jurnali.
- `src/bot.js` — Telegram bot buyruqlari va callbacklar.
- `src/tg.js` — Telegram Mini App `initData` imzosini tekshirish.
- `src/worker.js` — API, webhook va Durable Object marshrutlari.
- `wrangler.jsonc` — Cloudflare bindings va migratsiyalar.
