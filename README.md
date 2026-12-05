# Davra — do‘stlar bilan onlayn UNO

Davra — telefon va kompyuterda ishlaydigan, 2–10 kishi bilan o‘ynaladigan onlayn UNO uslubidagi karta o‘yini. Xona ochasiz, kod yoki havolani do‘stlaringizga yuborasiz va birga o‘ynaysiz. Ro‘yxatdan o‘tish talab qilinmaydi.

## Nimalar yaxshilandi

- **Yangi premium stol ko‘rinishi:** yumshoq yorug‘lik, chuqur ranglar, kartalarning aniqroq ko‘rinishi, stol va o‘yinchi effektlari.
- **Moslashuvchan qo‘l kartalari:** kichik telefon ekranlarida ham ko‘p karta ekrandan chiqib ketmasligi uchun joylashuv qayta hisoblanadi.
- **Server tekshiradigan qoidalar:** navbat, karta mosligi, UNO jarimasi va +4 e’tirozi mijoz tomonidagi xabarga ishonmasdan serverda tekshiriladi.
- **UNO chaqiruvi:** qo‘lda 2 ta karta qolganda UNO tugmasini bosib, so‘ng kartani tashlash kerak. Unutilsa, keyingi o‘yinchi yurishni boshlashidan oldin raqiblar uni ushlab qolib, +2 jarima oldirishi mumkin.
- **+4 e’tirozi:** keyingi o‘yinchi +4 ni qabul qilishi yoki e’tiroz bildirishi mumkin. E’tiroz to‘g‘ri bo‘lsa, +4 tashlagan o‘yinchi 4 ta; noto‘g‘ri bo‘lsa, e’tiroz bildirgan o‘yinchi 6 ta karta oladi. Oxirgi karta +4 bo‘lsa ham raund bu javob hal bo‘lmaguncha yakunlanmaydi.
- **Klassik qoida standart:** +2/+4 ustma-ust qo‘yish odatda o‘chiq. Xona egasi xohlasa, lobbida uy qoidasini yoqishi mumkin; bunda faqat bir xil turdagi tortish kartalari ustma-ust qo‘yiladi.
- **Barqarorroq xona boshqaruvi:** qayta ulanish, eski xona holatini yangilash va xona egasi chiqib ketsa boshqaruvni boshqa onlayn o‘yinchiga berish.
- **Sinovlar:** o‘yin qoidalarining muhim holatlari uchun avtomatik testlar qo‘shildi.

## Ishga tushirish

### Kerak bo‘ladi
- GitHub akkaunti
- Cloudflare akkaunti
- Node.js (faqat kompyuterda mahalliy sinash uchun)

### Cloudflare'ga joylash
1. ZIP faylni oching.
2. GitHub'da yangi `davra` repozitoriyasini yarating va ZIP ichidagi fayllarni (`src`, `public`, `test`, `wrangler.jsonc`, `package.json` va boshqalar) yuklang.
3. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository** orqali GitHub repozitoriyasini ulang.
4. Build bosqichida maxsus build command kerak emas. `wrangler.jsonc` sozlamalari bilan deploy qiling.
5. Cloudflare sizga `workers.dev` manzilini beradi. Uni ochib, ikki xil brauzer/telefon orqali sinab ko‘ring.

CLI orqali joylash uchun loyiha papkasida `npm install`, `npx wrangler login` va `npm run deploy` buyruqlarini bajaring. Git integratsiyasida deploy buyrug‘i sifatida `npm run deploy` ni belgilang.

### Mahalliy sinash

```bash
npm install
npm test
npm run dev
```

`npm test` 13 ta qoidalar testini ishga tushiradi. `npm run dev` Cloudflare Wrangler orqali mahalliy serverni ko‘taradi.

## O‘ynash

1. Ismingiz va avataringizni tanlang, **Xona ochish** tugmasini bosing.
2. Xona kodini yoki havolasini 1–9 nafar do‘stingizga yuboring.
3. Kamida ikki o‘yinchi onlayn bo‘lgach, xona egasi **Boshlash** tugmasini bosadi.
4. Rang yoki belgi mos keladigan kartani tashlang. Mos karta bo‘lmasa, **Karta olish** tugmasini bosing. Tortilgan karta mos kelsa, uni tashlash yoki navbatni qoldirish mumkin.
5. Qo‘lda 2 ta karta qolganida **UNO!** tugmasini bosing, keyin kartani tashlang.
6. +4 sizga tashlansa, uni qabul qilishingiz yoki **+4 ga e’tiroz** bildirishingiz mumkin.

## Qoidalar haqida

Davra standart 108 kartali UNO kolodasidan foydalanadi: har bir rangda 0–9 raqamlari va maxsus kartalar, qo‘shimcha 4 ta Wild hamda 4 ta Wild Draw Four. Har bir o‘yinchi 7 ta kartadan boshlaydi. Skip navbatni o‘tkazadi, Reverse yo‘nalishni o‘zgartiradi, +2 keyingi o‘yinchiga ikki karta oldiradi. Ikki o‘yinchili holatda Reverse ham raqib navbatini o‘tkazadi.

Boshlang‘ich ochiq karta raqamli karta qilib tanlanadi. Bu boshlanishdagi maxsus karta bo‘yicha turli talqinlarni chetlab o‘tadigan soddalashtirilgan tanlovdir; qolgan asosiy raund qoidalari serverda tekshiriladi.

UNO chaqiruvi ilovada karta tashlashdan oldin bosiladi. Chaqirilmagan UNO keyingi faol yurish boshlanguncha ushlab qolinishi mumkin. +4 e’tirozi standart qoida bo‘yicha ishlaydi. +2/+4 ustma-ust qo‘yish esa rasmiy klassik qoida emas, alohida uy qoidasi sifatida taklif qilinadi.

## Fayllar

- `public/index.html` — interfeys, animatsiyalar va brauzer mantiqi
- `src/game.js` — server tomondagi UNO qoidalari
- `src/worker.js` — Cloudflare Worker va Durable Object xonalari
- `test/game.test.js` — o‘yin qoidalari uchun avtomatik testlar
- `wrangler.jsonc` — Cloudflare joylash sozlamasi
