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


---

## Telegram Mini App va bot bilan ishlatish

Bu birlashtirilgan versiyada o'yin interfeysi va mexanikasi `davra (2).zip` dagi versiyadan olinadi. Telegram bot, imzolangan Mini App identifikatsiyasi, guruhdagi `/uno` buyrug'i, referral hisoblagichi va admin statistikasi `davra-telegram.zip` dagi backend asosida ulangan.

### 1. Bot tokeni va sozlamalar

1. Telegram'da `@BotFather` orqali `Davra` botini yarating va username sifatida `DavramizBot` ni ishlating.
2. Cloudflare Workers'da `davra` loyihasini oching: **Settings → Variables and Secrets**.
3. Quyidagi qiymatlarni **Secret** sifatida qo'shing:

| Nomi | Qiymati |
|---|---|
| `BOT_TOKEN` | BotFather bergan token |
| `BOT_USERNAME` | `DavramizBot` (`@` belgisiz) |
| `WEBHOOK_SECRET` | O'zingiz yaratgan maxfiy harf-raqamli kalit |
| `ADMIN_IDS` | Admin Telegram ID raqamlari, vergul bilan ajratiladi |

`BOT_TOKEN` va `WEBHOOK_SECRET` ni hech qayerga ommaviy joylamang.

### 2. Deploy va Mini App

1. ZIP ichidagi barcha fayllarni GitHub repository'ga yuklang.
2. Cloudflare Worker nomi `davra` bo'lib qolishiga e'tibor bering.
3. Deploy muvaffaqiyatli tugagach, Worker manzilini oching: `https://SIZNING-WORKER-MANZILINGIZ/api/setup?key=WEBHOOK_SECRET`.
4. Natijada `webhook`, `commands` va `menu` javoblarida `ok: true` ko'rinishi kerak.
5. `@BotFather` → `/mybots` → `DavramizBot` → **Bot Settings → Configure Mini App / Enable Mini App** bo'limida Worker URL'ini asosiy Mini App manzili sifatida kiriting.
6. Botga `/start` yozib sinang. Guruhga qo'shib `/uno` buyrug'ini yuboring.

### 3. Qo'llab-quvvatlanadigan bot buyruqlari

- `/start` — botni ishga tushirish va Mini App'ni ochish.
- `/uno` — yangi UNO xonasi yaratish (guruhda ham ishlaydi).
- `/play` — `/uno` bilan bir xil.
- `/help` — yordam.
- `/stat` — faqat `ADMIN_IDS` dagi adminlar uchun statistika.

### 4. Mini App ichida

Telegram ichida ochilganda foydalanuvchining ismi Telegram'dan olinadi; server `initData` imzosini tekshiradi. Xona havolalari `startapp` parametri orqali kerakli xonani ochadi. Oddiy brauzerda ham ism tanlab o'ynash mumkin.

Maxfiylik sahifasi: `/privacy.html`.

---

## Muhim: mavjud Cloudflare Durable Object migratsiyasi

`wrangler.jsonc` dagi migratsiya teglarini almashtirmang va `Room` klassini o'chirmang. Ushbu paket `Room` ni mavjud klass sifatida `v1` da saqlaydi, `Hub` uchun esa `v2` SQLite migratsiyasini belgilaydi. Bu tanlov siz yuborgan deploy logidagi `Cannot apply new-sqlite-class migration to class 'Room' that is already depended on by existing Durable Objects` xatosini hisobga olib qilingan.

Cloudflare Durable Object saqlash turi yaratilgandan keyin o'zgarmaydi. Agar `Room` dastlabki muvaffaqiyatli deployda `new_sqlite_classes` bilan yaratilgan bo'lsa, `v1` dagi `new_classes` ni asl migratsiya bilan moslab `new_sqlite_classes` qilib tiklash kerak. Agar dastlab `new_classes` bilan yaratilgan bo'lsa, hozirgi sozlama mos keladi. Eski `wrangler.jsonc`/`wrangler.toml` nusxasi mavjud bo'lsa, deploydan oldin solishtiring. Storage turini almashtirish yoki namespace'ni o'chirish xona ma'lumotlariga zarar yetkazishi mumkin.

`Room` va `Hub` migratsiyalarini farqlash muhim: `Hub` SQL jadvallaridan foydalanadi va yangi SQLite Durable Object sifatida yaratiladi; `Room` esa o'yin xonalarining mavjud saqlash namespace'ini davom ettiradi.
