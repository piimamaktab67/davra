# Davra Telegram Mini App — sozlash

1. `@BotFather` orqali bot yarating: **DavramizBot**.
2. Cloudflare Worker `davra` ichida `BOT_TOKEN`, `BOT_USERNAME`, `WEBHOOK_SECRET`, `ADMIN_IDS` Secretlarini belgilang.
3. `npx wrangler deploy` bilan deploy qiling.
4. Quyidagi manzilni oching:

```text
https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET
```

5. Javobdagi `webhook.ok`, `commands.ok`, `menu.ok` maydonlari `true` ekanini tekshiring.
6. BotFather → `/mybots` → `DavramizBot` → Bot Settings → Configure Mini App / Enable Mini App orqali Worker URL’ini kiriting.
7. Botga `/start` yuboring. Guruhga qo‘shib `/uno` va `/domino` buyruqlarini sinang.

## Oddiy foydalanuvchi buyruqlari

`/start`, `/games`, `/uno`, `/domino`, `/profile`, `/leaderboard`, `/help`.

## Admin buyruqlari

`/admin`, `/stats`, `/stat`, `/ban TELEGRAM_ID`, `/unban TELEGRAM_ID`, `/announce xabar`, `/maintenance on`, `/maintenance off [xabar]`.

Admin ruxsati `ADMIN_IDS` Secret orqali serverda tekshiriladi. Admin panelni botdagi `/admin` buyrug‘i orqali shaxsiy chatda oching. Oddiy brauzerda yoki Telegram tasdiqlashisiz admin API ishlamaydi.

## O‘yinlar

Hozircha faqat UNO va DOMINO mavjud. Guruhda `/uno` yoki `/domino` yuborilganda bot xona yaratadi va do‘stlarga ulashish uchun Telegram Mini App deep-link beradi.

Har yangi deploydan so‘ng `/api/setup?key=WEBHOOK_SECRET` endpointini qayta chaqiring. Bu webhook, slash-buyruqlar va bot menyu tugmasini yangilaydi.

## Migratsiya

`wrangler.jsonc` dagi `v1`, `v2`, `v3` teglarini saqlang. `v4` yangi `DominoRoom` SQLite namespace’ini qo‘shadi. Mavjud remote migratsiya tarixini tekshirmasdan eski teglarni o‘zgartirmang.
