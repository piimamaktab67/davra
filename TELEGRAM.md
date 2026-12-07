# Davra V4 — Telegram ulanishi

## 1. Bot yaratish
1. Telegram’da `@BotFather` orqali bot yarating.
2. Bot username’ni va tokenni saqlang.
3. Cloudflare Worker Secrets’ga `BOT_TOKEN`, `BOT_USERNAME`, `WEBHOOK_SECRET`, `ADMIN_IDS` kiriting.

## 2. Mini App va webhook
1. `npx wrangler deploy` bilan Worker’ni joylang.
2. `https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET` manzilini bir marta chaqiring.
3. Natijada `webhook.ok`, `commands.ok` va `menu.ok` qiymatlari `true` bo‘lishini tekshiring.
4. BotFather → `/mybots` → bot → Bot Settings → Menu Button / Configure Mini App bo‘limida Worker URL’ini belgilang.
5. Mavjud bo‘lsa, Main Mini App URL’ini ham Worker URL’iga o‘rnating.

## 3. Inline rejimni yoqish
BotFather’ga `/setinline` yuboring, botni tanlang va inline placeholder matnini kiriting. Shundan keyin istalgan Telegram chatida `@BOT_USERNAME` deb yozilganda Davra’ning xona, challenge va profil ulashish takliflari chiqishi kerak.

`/api/setup` webhook uchun `inline_query` update’ini ham yoqadi. Lekin BotFather’dagi `/setinline` alohida bajarilishi shart.

## 4. Foydalanuvchi buyruqlari
- `/start` — bosh menyu.
- `/games` — UNO haqida.
- `/uno` — yangi xona.
- `/random` — reytingga yaqin tasodifiy raqib qidirish.
- `/shop` — kosmetika do‘koni.
- `/terms` — xarid shartlari.
- `/paysupport` — Stars xaridi bo‘yicha yordam.
- `/profile` — profil, XP va statistika.
- `/leaderboard` — haftalik reyting.
- `/tournaments` — turnirlar.
- `/club` — klublar.
- `/challenge` — do‘st bilan duel.
- `/events` — tadbirlar.
- `/help` — yordam.

Guruhda botga kerakli huquqlar berilgach `/uno` yuborish mumkin. O‘yin xonasi Mini App deep-link orqali ochiladi.

## 5. Admin buyruqlari
- `/admin` — admin panel.
- `/stats` yoki `/stat` — statistika.
- `/ban TELEGRAM_ID`, `/unban TELEGRAM_ID` — foydalanuvchini cheklash/bekor qilish.
- `/announce xabar` — e’lon.
- `/maintenance on`, `/maintenance off [xabar]` — texnik tanaffus.

Admin ruxsati `ADMIN_IDS` Secret bilan tekshiriladi. Admin panel oddiy brauzer sessiyasidan ruxsat olmaydi; Telegram imzolangan `initData` talab etiladi.

## 6. Stars do‘koni
1. Bot tokeni sozlangan bo‘lishi, foydalanuvchi Telegram Mini App ichidan kirishi kerak.
2. Stars do‘koni default o‘chiq. Admin panel → Sozlamalar → Telegram Stars do‘konidan savdoni yoqing.
3. Foydalanuvchi xarid shartlarini va voyaga yetmagan bo‘lsa ota-ona/vasiy roziligi borligini tasdiqlaydi.
4. Telegram `XTR` invoice ochiladi. Mahsulot faqat `pre_checkout_query` tasdiqlanib, webhook orqali `successful_payment` kelgach profilga beriladi.
5. Admin panelda bepul sovg‘a, buyurtmalar ro‘yxati va Telegram Stars refund amali mavjud. Admin o‘z akkauntiga butun katalogni bepul ochishi mumkin.

## 7. Telegram imkoniyatlari
- Profil, xona, challenge, klub va turnirlar `startapp` deep-link orqali ochiladi.
- O‘yin natijasi Davra posteriga aylanadi va Telegram Story yoki tayyor xabar sifatida ulashiladi. `shareToStory` uchun Mini App API 7.8+, `shareMessage` uchun 8.0+ kerak; eski klientlarda oddiy `t.me/share/url` havolasi ishlatiladi.
- Tayyor xabar ulashish uchun botning inline rejimi BotFather’da `/setinline` bilan yoqilgan bo‘lishi lozim.
- Foydalanuvchi botdan bildirishnomalarni alohida yoqishi/o‘chirishi mumkin.
- Mini App’da to‘liq ekran va bosh ekranga qo‘shish tugmalari Telegram versiyasi qo‘llasa ishlaydi.
- Inline query orqali foydalanuvchi istalgan chatga Davra havolasini ulashishi mumkin.

## 8. Xavfsizlik va test
- Tokenlar, `WEBHOOK_SECRET` va haqiqiy `.dev.vars` faylini GitHub’ga yuklamang.
- Admin ro‘yxatiga faqat ishonchli Telegram ID’larni qo‘shing.
- Challenge, xona va turnirga kirish serverda tekshiriladi. Stars buyurtmasi, foydalanuvchi, `XTR` valyutasi, aniq miqdor va `telegram_payment_charge_id` serverda tekshiriladi.
- Tomoshabin sessiyasi o‘yinchi qo‘llarini va sessiya tokenlarini olmasligi kerak.
- Bot, inline, Story, Mini App va WebSocket’ni haqiqiy Telegram Android/iOS/Desktop’da alohida sinang.

## 9. Migratsiya
`wrangler.jsonc` dagi `v1`–`v4` migratsiyalarini saqlang. `v5` eski `DominoRoom` Durable Object namespace’ini o‘chiradi; bu amal qaytarilmaydi. Deploydan oldin tarixiy Domino ma’lumotlari kerak emasligiga ishonch hosil qiling.
