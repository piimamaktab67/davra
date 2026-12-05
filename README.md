# Davra — do'stlar bilan onlayn karta o'yini

Do'stlaringiz bilan telefon yoki kompyuterdan birga o'ynaydigan karta o'yini (UNO qoidalariga o'xshash).
Ro'yxatdan o'tish yo'q: xona ochasiz, havolani yuborasiz, o'ynaysiz. **Butunlay bepul** joylashtiriladi.

## Nimalar kerak
- GitHub akkaunti (bepul): github.com
- Cloudflare akkaunti (bepul): dash.cloudflare.com

Dastur yozish yoki biror narsani o'rnatish shart emas.

## Internetga chiqarish (taxminan 10 daqiqa)
1. Bu zip faylni oching (Extract / Papkaga chiqarish). Ichida `src`, `public`, `wrangler.jsonc` va boshqa fayllar bo'ladi.
2. GitHub'da **New repository** bosing, nomi `davra`, **Create repository**.
3. Ochilgan sahifada **uploading an existing file** havolasini bosing. Zipdan chiqqan **hamma narsani** (`src` va `public` papkalari bilan) oynaga sudrab tashlang, pastda **Commit changes** bosing.
4. Cloudflare'ga kiring: **Workers & Pages** > **Create** > **Import a repository** (Git). GitHub'ni ulang, `davra` repozitoriyasini tanlang va davom eting. Hech narsani o'zgartirmang, **Deploy** bosing.
5. 1–2 daqiqadan keyin sizga `davra....workers.dev` ko'rinishidagi manzil beriladi. Mana shu sizning saytingiz.
6. Sinab ko'rish: saytni ikkita oynada (yoki telefon va kompyuterda) oching, birida xona oching, ikkinchisida kodni yozing.

## O'ynash
1. Ismingizni yozing, rasmingizni tanlang, **Xona ochish** bosing.
2. **Ulashish** tugmasi bilan havolani do'stlarga yuboring (Telegram'da ham bo'ladi). 2 dan 10 kishigacha.
3. Xona egasi (👑) **Boshlash** ni bosadi.
4. Kartani bosing, u stolga uchib boradi. Mos kelmasa, **Tortish** bosing.

## Qoidalar
- Har kimga 7 ta karta. Tashlanadigan karta rangi yoki raqami (belgisi) bir xil bo'lishi kerak. ★ kartalar (rang tanlash va +4) har doim tashlanadi.
- ⊘ — keyingi o'yinchi o'tkazib yuboriladi. ⇄ — yo'nalish almashadi. +2 va +4 — keyingi o'yinchi karta oladi.
- Tashlay oladigan kartangiz bo'lmasa **Tortish** bosing. Tortilgan karta mos kelsa, uni tashlashingiz yoki **Qoldirish** mumkin.
- **UNO!** — 2 ta karta qolganda tugmani bosib, keyin kartani tashlang. Unutsangiz, +2 karta olasiz.
- +2 / +4 ustiga qo'yish: xona ochilganda yoqib-o'chiriladi (+2 ustiga +2, +4 ustiga +4). O'chiq bo'lsa, keyingi o'yinchi darhol oladi.
- Kartalarini birinchi tugatgan yutadi. **Yana o'ynaymiz** bilan yangi raund boshlanadi, g'alabalar hisobi saqlanadi.

## Tez-tez uchraydigan savollar
- **"Bunday xona topilmadi"** — kod xato yozilgan yoki xona uzoq vaqt bo'sh turib o'chib ketgan.
- **O'yin ketayotganda kirib bo'lmaydi** — yangi o'yinchi raund tugashini kutadi.
- **Kimdir internetdan uzilib qoldi** — xona egasida "O'tkazib yuborish" tugmasi chiqadi.
- **Sahifa yangilansa** — o'yinchi o'z o'rniga avtomatik qaytadi.
- **Nimadir o'zgartirmoqchiman** — GitHub'da faylni yangisiga almashtiring, Cloudflare saytni o'zi yangilaydi.
- **Bepul limit** — kuniga 100 000 so'rov; do'stlar o'yini uchun juda yetarli.

## Fayllar
- `public/index.html` — saytning ko'rinishi va o'yin ekrani
- `src/game.js` — o'yin qoidalari
- `src/worker.js` — xonalar va onlayn aloqa
- `wrangler.jsonc` — Cloudflare sozlamasi (tegmang)
