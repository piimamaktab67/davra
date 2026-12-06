# Davra Telegram Mini App — sozlash

1. `@BotFather` orqali bot yarating.
2. Cloudflare Worker’da `BOT_TOKEN`, `BOT_USERNAME`, `WEBHOOK_SECRET`, `ADMIN_IDS` Secretlarini belgilang.
3. `npx wrangler deploy` bilan deploy qiling.
4. `https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET` manzilini oching.
5. Javobdagi `webhook.ok`, `commands.ok`, `menu.ok` qiymatlarini tekshiring.
6. BotFather → `/mybots` → bot → Bot Settings → Configure Mini App / Enable Mini App orqali Worker URL’ini kiriting.
7. Botga `/start` yuboring. Guruhda `/uno` buyrug‘ini sinang.

## Oddiy foydalanuvchi buyruqlari

`/start`, `/games`, `/uno`, `/profile`, `/leaderboard`, `/help`.

## Admin buyruqlari

`/admin`, `/stats`, `/stat`, `/ban TELEGRAM_ID`, `/unban TELEGRAM_ID`, `/announce xabar`, `/maintenance on`, `/maintenance off [xabar]`.

Admin ruxsati `ADMIN_IDS` Secret orqali serverda tekshiriladi. Admin panelni botdagi `/admin` buyrug‘i orqali shaxsiy chatda oching. Oddiy brauzerda yoki Telegram tasdiqlashisiz admin API ishlamaydi.

## O‘yin

Davra hozir faqat UNO’ni qo‘llab-quvvatlaydi. Guruhda `/uno` yuborilganda bot xona yaratadi va do‘stlarga ulashish uchun Mini App deep-link beradi.

Har yangi deploydan so‘ng `/api/setup?key=WEBHOOK_SECRET` endpointini qayta chaqiring.

## Migratsiya

`wrangler.jsonc` dagi `v1`–`v4` tarixini saqlang. `v5` ishlatilmaydigan `DominoRoom` namespace’ini Cloudflare’dan o‘chiradi. Deploydan oldin bu namespace ichidagi kerakli tarixiy ma’lumotlar yo‘qligini tekshiring — o‘chirish qaytarilmaydi.
