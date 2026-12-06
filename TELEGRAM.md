# Davra'ni Telegram botga ulash (taxminan 15 daqiqa)

Avval `README.md` bo'yicha sayt Cloudflare'da ishlab turgan bo'lishi kerak. Sayt manzili quyida `SAYT` deb yoziladi (masalan, `https://davra.nomingiz.workers.dev`).

## 1. Bot yaratish
1. Telegram'da **@BotFather** ni oching, `/newbot` yozing.
2. Bot nomi: `Davra`. Username: oxiri `bot` bilan tugaydigan bo'sh nom (masalan, `DavraOyinBot`).
3. BotFather sizga **token** beradi (uzun matn). Uni hech kimga bermang.
4. O'zingizning Telegram ID raqamingizni bilish uchun **@userinfobot** ga `/start` yozing. U raqam yuboradi.

## 2. Cloudflare'ga 4 ta maxfiy qiymat kiritish
Cloudflare > **Workers & Pages** > `davra` > **Settings** > **Variables and Secrets** > **Add**. Turi: **Secret**.

| Nomi | Qiymati |
|---|---|
| `BOT_TOKEN` | BotFather bergan token |
| `BOT_USERNAME` | botning username'i, `@` belgisiz |
| `WEBHOOK_SECRET` | o'zingiz o'ylab topgan parol, faqat harf va raqam (masalan, `davra2026maxfiy`) |
| `ADMIN_IDS` | sizning Telegram ID raqamingiz (bir nechta bo'lsa, vergul bilan) |

Saqlagach **Deploy** (yoki Save and deploy) tugmasini bosing.

## 3. Botni saytga ulash (bir marta)
Brauzerda shu manzilni oching (`PAROL` o'rniga `WEBHOOK_SECRET` qiymatini yozing):

`SAYT/api/setup?key=PAROL`

Javobda ikki joyda `"ok":true` ko'rinsa, tayyor.

## 4. Mini App'ni yoqish
1. **@BotFather** > `/mybots` > botingiz > **Bot Settings** > **Configure Mini App** > **Enable Mini App**.
2. URL so'ralganda `SAYT` manzilini yuboring. Bu bot ichidagi asosiy ilova bo'ladi va botning profilida "Open App" tugmasi chiqadi.
3. Xohlasangiz, rasm va video (skrinshot) ham yuklang. Telegram ilovalar katalogiga tushishda yordam beradi.

## 5. Sinab ko'rish
- Botga `/start` yozing > **O'ynash** tugmasini bosing. Ismingiz o'zi chiqadi.
- Botni guruhga qo'shing va `/uno` yozing. Guruhdagi hamma **Qo'shilish** tugmasi bilan bir bosishda kiradi. Mana shu eng kuchli tarqalish yo'li.
- Ilovada xona oching > **Ulashish**. Do'stlar Telegram ichida bevosita xonaga tushadi.
- Bosh sahifadagi **Do'stlarni chaqirish** tugmasi shaxsiy havola beradi. Kim sizning havolangiz orqali kirsa, hisobingizga yoziladi ("Siz taklif qilganlar").
- Botga `/stat` yozing (faqat siz): foydalanuvchilar, yangi va faol odamlar, taklif orqali kelganlar, o'yinlar, guruhlar va eng yaxshi taklif qiluvchilar chiqadi.
- `SAYT/api/stats?key=PAROL` manzili ham shu raqamlarni ko'rsatadi.

## Eslatmalar
- **Maxfiylik siyosati** sahifasi tayyor: `SAYT/privacy.html`. Telegram talabiga ko'ra bot tavsifiga shu havolani qo'ying (BotFather > Edit Bot > Edit Description).
- Hozircha taklif qilganlar soni ko'rinadi, mukofotlar (karta orqasi, stol matosi) keyingi bosqichda qo'shiladi.
- Raqamli narsalarni (kosmetika) keyinchalik sotsangiz, Telegram qoidasiga ko'ra faqat Stars bilan sotiladi.
