# Davra — do'stlar bilan onlayn UNO

Do'stlaringiz bilan telefon yoki kompyuterdan birga o'ynaydigan karta o'yini. Qoidalari rasmiy UNO'ga mos.
Ro'yxatdan o'tish yo'q: xona ochasiz, havolani yuborasiz, o'ynaysiz. **Butunlay bepul** joylashtiriladi.

## Nimalar kerak
- GitHub akkaunti (bepul): github.com
- Cloudflare akkaunti (bepul): dash.cloudflare.com

Dastur yozish yoki biror narsani o'rnatish shart emas.

## Internetga chiqarish (taxminan 10 daqiqa)
1. Bu zip faylni oching (Extract / Papkaga chiqarish). Ichida `src`, `public`, `wrangler.jsonc` va boshqa fayllar bo'ladi.
2. GitHub'da **New repository** bosing, nomi `davra`, **Create repository**.
3. Ochilgan sahifada **uploading an existing file** havolasini bosing. Zipdan chiqqan **hamma narsani** (`src`, `public` va `test` papkalari bilan) oynaga sudrab tashlang, pastda **Commit changes** bosing.
4. Cloudflare'ga kiring: **Workers & Pages** > **Create** > **Import a repository** (Git). GitHub'ni ulang, `davra` repozitoriyasini tanlang va davom eting. Hech narsani o'zgartirmang, **Deploy** bosing.
5. 1–2 daqiqadan keyin sizga `davra....workers.dev` ko'rinishidagi manzil beriladi. Mana shu sizning saytingiz.
6. Sinab ko'rish: saytda **Botlar bilan o'ynash** tugmasini bosing, bitta o'zingiz o'ynashingiz mumkin. Do'stlar bilan o'ynash uchun **Xona ochish** va **Ulashish** dan foydalaning.

> Eski versiyadan yangilayotgan bo'lsangiz: fayllarni almashtiring, Cloudflare o'zi yangilaydi. Eski xonalar yangi qoidalarga mos kelmaydi, yangi xona oching.

## O'ynash
1. Ismingizni yozing, rasmingizni tanlang, **Xona ochish** bosing.
2. **Ulashish** tugmasi bilan havolani do'stlarga yuboring (Telegram'da ham bo'ladi). 2 dan 10 kishigacha. Yetmasa, **+ Bot qo'shish** bosing.
3. Xona egasi (👑) **Boshlash** ni bosadi.
4. Kartani bosing, u stolga uchib boradi. Mos kelmasa, **Tortish** bosing.
5. Bitta oynada ikkita o'yinchini sinash uchun ikkinchi oynani ham ochish mumkin: har bir oyna alohida o'yinchi hisoblanadi.

## Qoidalar (rasmiy UNO)
- Har kimga 7 ta karta. Tashlanadigan karta rangi yoki raqami (belgisi) stoldagi karta bilan bir xil bo'lishi kerak. Rang tanlash kartasi doim tashlanadi.
- ⊘ — keyingi o'yinchi o'tkazib yuboriladi. ⇄ — yo'nalish almashadi (ikki kishida ⊘ kabi ishlaydi). +2 — keyingi o'yinchi 2 karta oladi va navbatdan o'tadi.
- **+4.** Keyingi o'yinchi 4 karta oladi. Uni faqat joriy rangdagi kartangiz bo'lmaganda tashlash to'g'ri. Ishonmagan o'yinchi **E'tiroz bildirish** mumkin: aldagan bo'lsa u 4 ta oladi, halol bo'lsa e'tiroz bildirgan 6 ta oladi.
- Tashlay oladigan kartangiz bo'lmasa **Tortish** bosing. Tortilgan karta mos kelsa, uni tashlashingiz yoki **Qoldirish** mumkin.
- **UNO!** — 2 ta karta qolganda UNO tugmasini bosib, keyin kartani tashlang. Unutsangiz, keyingi o'yinchi yurishidan oldin kimdir **Ushla!** bossa, 2 ta karta olasiz. Kech bo'lmasa, o'zingiz ham UNO deb qutulishingiz mumkin.
- **Ochko.** Kartalarini birinchi tugatgan raundni yutadi va boshqalarning qo'lidagi kartalar ochkosini oladi: raqam — o'zi, ⊘ ⇄ +2 — 20, rang tanlash va +4 — 50. Birinchi bo'lib 500 ochkoga yetgan o'yinni yutadi.

Xona ochilganda (yoki xona egasi kutish oynasida) sozlash mumkin:
- **500 ochkogacha o'ynash** — o'chirilsa, ochkolar shunchaki hisoblanadi.
- **+4 ga e'tiroz** — rasmiy qoida, yoqilgan.
- **+2 / +4 ustiga qo'yish** — rasmiy qoidada yo'q, ko'pchilik o'ynaydigan variant. Yoqilsa, e'tiroz o'chadi.

## Tez-tez uchraydigan savollar
- **"Bunday xona topilmadi"** — kod xato yozilgan yoki xona uzoq vaqt bo'sh turib o'chib ketgan.
- **O'yin ketayotganda kirsam-chi?** — tomoshabin bo'lasiz va keyingi raundda o'yinga qo'shilasiz.
- **Kimdir internetdan uzilib qoldi** — xona egasida "O'tkazib yuborish" tugmasi chiqadi. Xona egasining o'zi uzilsa, boshqa o'yinchi "Xona egasi bo'lish" ni bosadi.
- **Sahifa yangilansa** — o'yinchi o'z o'rniga avtomatik qaytadi.
- **Personajlar** — har bir o'yinchi tanlagan personaji (12 tadan) bilan stolda o'tiradi. Kartalar tashlanganda ular sevinadi, jazo olganda silkinadi, yutgan o'yinchi tojli holda markazga chiqadi.
- **Animatsiyalar** — telefoningizdagi "animatsiyani kamaytirish" sozlamasidan qat'i nazar doim ishlaydi.
- **Ovoz** — tepadagi dinamik tugmasi bilan o'chiriladi. Rang ko'rolmaydigan o'yinchilar uchun qoidalar oynasida (? tugmasi) shakl belgilarini yoqish mumkin.
- **Nimadir o'zgartirmoqchiman** — GitHub'da faylni yangisiga almashtiring, Cloudflare saytni o'zi yangilaydi.
- **Bepul limit** — kuniga 100 000 so'rov; do'stlar o'yini uchun juda yetarli.

## Kompyuterda sinash (ixtiyoriy)
```
npm install
npm test        # qoidalar testi: 600 ta to'liq o'yin va aniq vaziyatlar
npm run dev     # http://localhost:8787
```

## Fayllar
- `public/index.html` — sahifa tuzilmasi
- `public/style.css` — ko'rinish, stol, kartalar, effektlar
- `public/cards.js` — kartalar (SVG)
- `public/app.js` — o'yin ekrani, animatsiyalar, ovoz
- `public/fonts/` — shriftlar (internetga bog'liq emas)
- `src/game.js` — o'yin qoidalari va botlar (serverda ishlaydi, aldab bo'lmaydi)
- `src/worker.js` — xonalar va onlayn aloqa
- `test/game.test.js` — qoidalar testi
- `wrangler.jsonc` — Cloudflare sozlamasi (tegmang)
