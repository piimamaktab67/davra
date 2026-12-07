# Davra — V2 visual restoration + current platform features

> **Visual baseline:** The player app and admin panel intentionally use the original Davra V2 visual system: deep teal/ikat background, Lilita One + Manrope typography, gold active states, rounded social cards and the original centered UNO home screen. The V3/V4 sidebar workspace and slate/mint redesign are not used.
>
> **Feature layer:** This build keeps the current server-side features from the latest platform code, including room lifecycle controls, random matchmaking, tournaments, clubs, XP/progression, referral/challenges, cosmetics and Telegram Stars store. The store and random matchmaking pages are integrated into the restored V2 interface.

# DAVRA V4 — UNO Social Platform

Davra — Telegram ichida va oddiy brauzerda do‘stlar bilan UNO o‘ynash, musobaqalashish va natijalarni ulashish platformasi. V4’da xona hayotiy sikli, random matchmaking, kosmetika do‘koni va to‘lov xavfsizligi mustahkamlangan; desktop va mobil interfeys ham qayta tartiblangan; admin panel asosiy ilovaning bir xil rang, shrift, kartochka va tugma tizimidan foydalanadi. Turnir sig‘imi endi foydalanuvchi tanloviga va SQLite’dagi server holatiga bog‘langan. Joriy versiyada faqat UNO o‘yini mavjud; DOMINO moduli va unga tegishli ishga tushadigan kod olib tashlangan.

## V4 funksiyalari va ishlash siyosati
- Desktop: doimiy yon navigatsiya, yuqori kontekst paneli, keng kontent maydoni va 2 ustunli ijtimoiy sahifalar.
- Mobil: pastki navigatsiya, xavfsiz ekran chetlari, tor ekranlarda qayta oqimlanadigan formalar va bracket.
- Yagona dizayn tizimi: navy/petrol sirtlar, mint aksent, Manrope tipografik ierarxiyasi, izchil radius/border/focus holatlari. UNO kartalarining o‘ziga xos rangli ko‘rinishi saqlangan.
- Turnirlar: 4/8/16 sig‘im tanlovi, to‘lish indikatori, serverda sig‘im tekshiruvi, haqiqiy round bracket va aniq boshlash sharti.

## Platforma tarkibi

### UNO va xonalar
- 2–10 o‘yinchili xonalar, xona kodi, Telegram deep-link va qayta ulanish.
- Yakka mashg‘ulot uchun bot raqiblar. Botga qarshi o‘yinlar global raqobat reytingiga kiritilmaydi.
- Random matchmaking: ikki haqiqiy Telegram foydalanuvchisi reyting yaqinligiga ko‘ra juftlanadi. Navbat 3 daqiqada tugaydi; reyting farqi kutish davomida bosqichma-bosqich kengayadi. Faol navbatdagi foydalanuvchilar status tekshirayotgan paytda ham server mos juftliklarni qidirishda davom etadi. Match xonasi 90 soniyada ishga tushmasa bekor qilinadi; orphan match yozuvlari ham keyingi queue/status so‘rovida tozalanadi.
- Challenge xonalari faqat taklif qiluvchi va belgilangan raqib (yoki ochiq challenge’da birinchi qabul qiluvchi) uchun.
- Tomoshabin rejimi alohida ulanish turi: tomoshabin o‘yinchi o‘rnini egallamaydi, kartalar qo‘lini yoki sessiya tokenlarini olmaydi.
- Yangi, hech kim ulanmagan xona 5 daqiqada yopiladi. Barcha o‘yinchilar server tomonidan uzilgan deb aniqlangach, xona 10 soniyada yopiladi. Bitta o‘yinchi uzilib, boshqa o‘yinchi onlayn qolsa, uzilgan o‘yinchiga 30 soniya qayta ulanish vaqti beriladi; keyin u xonadan chiqariladi.
- Faol foydalanuvchilar xonani cheksiz ushlab turmasligi uchun harakatsizlik chegarasi bor: lobby 10 daqiqa, jonli o‘yin 20 daqiqa, natija oynasi 5 daqiqa. Har bir haqiqiy o‘yin/boshqaruv harakati tegishli muddatni yangilaydi; ping/pong heartbeat muddatni uzaytirmaydi.
- Toza WebSocket uzilishi darhol qayd etiladi. Aloqa uzilib, `close` hodisasi kelmagan holatlarda heartbeat 45 soniyagacha uzilishni aniqlaydi; shundan keyin 30 soniyalik qayta ulanish muddati boshlanadi. Shu sababli kutilmagan internet uzilishida chiqarish vaqti aniqlashdan keyin 30 soniya, odatda uzilish boshlanganidan taxminan 75 soniyagacha bo‘lishi mumkin.
- Tomoshabinlar xonaning faol o‘yinchisi hisoblanmaydi va o‘yinchilar yo‘qligida xonani ochiq ushlab turmaydi.

### Profil, progress va raqobat
- Maxfiy Telegram raqamli ID o‘rniga ommaviy **Davra ID** (`DV-XXXXXXXX`) va ulashiladigan profil.
- XP, daraja, Bronze–Legend ligalari, mavsumiy Elo reytingi.
- Haftalik va mavsumiy raqobat reytingi; Elo faqat rasmiy random matchmaking uchrashuvlarida o‘zgaradi. Do‘stlar xonasi, bot mashg‘uloti va oddiy challenge orqali reytingni sun’iy oshirib bo‘lmaydi. Barcha haqiqiy insonlararo o‘yinlar XP va referral faolligiga hissa qo‘shadi.
- Birinchi o‘yin, birinchi g‘alaba, ketma-ket faollik, do‘st taklifi, klub va turnir yutuqlari.
- Kunlik vazifalar, streak va XP bilan ochiladigan kosmetik ramka, stol va karta dizaynlari. Eski akkauntlarda avval yig‘ilgan XP bo‘yicha kosmetikalar profil yuklanganda ham orqaga qarab ochiladi.
- Do‘stlar bilan o‘zaro statistika (Rival System).

### Ijtimoiy va viral vositalar
- Bir martalik challenge yaratish va do‘stga havola yuborish.
- Taklif havolalari: referal faqat taklif qilingan foydalanuvchi insonlararo UNO o‘yinini yakunlaganda faollashadi.
- 3/5/10/25/50 tasdiqlangan taklif bosqichlari, XP va yutuqlar.
- Profilni ulashish, o‘yin natijasining Davra posterini yaratish, Telegram Story yoki tayyor xabar orqali ulashish. Telegram `shareMessage` (Mini App API 8.0+) va `shareToStory` (7.8+) qo‘llanmasa, oddiy Telegram ulashish havolasiga qaytadi.
- Bot inline rejimi: istalgan chatda `@BOT_USERNAME` orqali UNO xona, challenge yoki profil havolasini yuborish.

### Do‘kon va Telegram Stars
- Katalogda 16 ta kosmetika: profil ramkalari, UNO stollari va karta ko‘rinishlari. Bepul, XP bilan ochiladigan va Telegram Stars narxli turlar mavjud.
- Stars do‘koni xavfsizlik uchun default o‘chiq (`stars_shop_enabled=0`). Admin paneldan yoqilgandagina oddiy foydalanuvchi xarid qilishi mumkin.
- Xarid XTR invoice, `pre_checkout_query` tekshiruvi va `successful_payment` tasdig‘i orqali yakunlanadi. Buyurtma valyutasi, miqdori, muddati, foydalanuvchisi va Telegram charge ID tekshiriladi; takroriy charge ID qayta ishlatilmaydi.
- Telegram to‘lov yangilanishlari webhook ichida sinxron yakunlanadi; vaqtinchalik server xatosida webhook 500 qaytarib Telegram qayta yuborishiga imkon beradi. Xarid qilinmagan mahsulot hech qachon mijoz tomoni callback’i bilangina berilmaydi.
- Admin katalogdagi barcha kosmetikani o‘z hisobiga bepul olishi va mavjud foydalanuvchiga Telegram ID orqali bepul sovg‘a qilishi mumkin. Admin panel Stars savdosini yoqish/o‘chirish, buyurtmalarni ko‘rish va Telegram Stars to‘lovini qaytarishni ham qo‘llaydi.
- Xarid shartlarida voyaga yetmagan foydalanuvchining ota-ona yoki qonuniy vasiy roziligi talab etiladi. Rozilik avtomatik tekshirilmaydi; foydalanuvchi xarid oynasida tasdiqlaydi.

### Klublar va musobaqalar
- 30 nafargacha a’zoli klublar, taklif kodi, sardor, a’zoni chiqarish va klubni yopish.
- 4, 8 yoki 16 kishilik UNO turnirlari: ro‘yxatdan o‘tish, bosqichlar, uchrashuv xonalari va chempion. Sig‘im SQLite’da saqlanadi; turnir aynan shu miqdor to‘lgandagina boshlanadi.
- Turnir havolasi orqali kirish va o‘z uchrashuviga tez o‘tish.
- Platforma tadbirlari va vaqtli e’lonlar.

### Telegram bot
- `/start`, `/games`, `/uno`, `/random`, `/shop`, `/terms`, `/paysupport`, `/profile`, `/leaderboard`, `/tournaments`, `/club`, `/challenge`, `/events`, `/help`.
- Admin: `/admin`, `/stats`, `/stat`, `/ban`, `/unban`, `/announce`, `/maintenance`.
- Mini App menyu tugmasi, inline query, random raqib qidiruvi, do‘kon va to‘lov xabarnomalari.

### Admin panel
- DAU/WAU/MAU, ro‘yxatdan o‘tishlar, o‘yinlar, faol xonalar, klublar, turnirlar va referral konversiyasi.
- Foydalanuvchini qidirish va cheklash, xonalarni ko‘rish/yopish, texnik tanaffus.
- E’lonlar, platforma tadbirlari, admin amallari jurnali.
- Yangi UNO xonalari uchun bot qiyinligi (Oson/O‘rtacha/Qiyin) va standart qoidalarni boshqarish.
- Stars do‘koni uchun savdoni yoqish/o‘chirish, xaridlarni ko‘rish, to‘lovni qaytarish va istalgan mavjud foydalanuvchiga kosmetika sovg‘a qilish.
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
Node.js 20+ tavsiya qilinadi. Testlar `npm test` orqali bajariladi. Turnir sig‘imi uchun yangi `capacity` ustuni Hub ishga tushganda additive tarzda qo‘shiladi; oldingi turnirlar moslik uchun 16 o‘yinchilik deb belgilanadi.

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
