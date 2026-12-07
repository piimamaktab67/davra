# Changelog

## V2 visual restoration (2026-12-07)
- Restored the original V2 `public/index.html`, `public/style.css`, and `public/admin.css` visual foundation.
- Removed the later V3/V4 sidebar workspace and slate/mint design overrides from the player app.
- Kept the current application controller and backend features, while making the optional V3 topbar references safe when the V2 layout is active.
- Integrated the random-matchmaking entry and progress panel into the original UNO home card.
- Added the Stars cosmetic shop as a V2-style page and navigation item.
- Added the 4/8/16 tournament capacity selector to the original tournament creation card.
- Kept the Stars admin controls and purchase terms page.
- Added matching V2 teal/gold styles for the shop, matchmaking status and bracket details.

# Davra V4 — changelog

## Product UI
- Desktop ilova tor, markazda qoladigan maketdan keng workspace va doimiy yon navigatsiyaga o‘tkazildi.
- Mobil navigatsiya pastki panelga moslashtirildi; sahifalar tor ekranlarga qayta oqimlanadi.
- Main app va admin panel bir xil navy/mint ranglar, tipografiya, panel, input, tugma va focus tizimidan foydalanadi.
- Turnirlar bo‘limi uchun bo‘sh holat, yuklanish, progress va bracket komponentlari qo‘shildi.

## Tournament correctness
- Turnir yaratishda 4, 8 yoki 16 o‘yinchi sig‘imini tanlash mumkin.
- Sig‘im SQLite’da saqlanadi; server sig‘imdan oshishga yo‘l qo‘ymaydi.
- Tashkilotchi turnirni faqat tanlangan sig‘im to‘lganda boshlay oladi.
- Turnir tafsilotida o‘yinchilar va round bracket ko‘rsatiladi.
- Eski turnirlar uchun additive migratsiya `capacity=16` default qiymatini beradi.

## Validation
- `npm test`: 42/42 test.
- UNO engine: 600 botli to‘liq simulyatsiya testdan o‘tdi.
- Hub SQLite integration: turnir sig‘imi, XP kosmetikalarini orqaga qarab ochish, Stars to‘lovining idempotent yakunlanishi, admin sovg‘asi, matchmaking juftlashuvi va orphan match tozalash tekshirildi.
- JavaScript syntax, CSS syntax, HTML duplicate ID va statik asset/selector auditlari o‘tdi.
- Cloudflare production deploy va Telegram Android/iOS/Desktop live testlari ushbu build jarayonida bajarilmadi.

## Room lifecycle, matchmaking and store hardening
- New empty rooms expire after 5 minutes; all-player-off rooms close 10 seconds after the last disconnection is detected.
- Connected but inactive lobbies close after 10 minutes, live games after 20 minutes without a game action, and result screens after 5 minutes. Heartbeats do not extend these idle windows.
- A single disconnected player has a 30-second reconnect grace while other players remain online. Dead sockets are detected via a 45-second heartbeat timeout.
- Orphan random-match records without a room code expire after the 90-second room setup window. Queue status polling also pumps pair creation, so a widening Elo window can match already-waiting players without requiring a new arrival.
- Matchmaking setup alarms are removed as soon as a room leaves the lobby, avoiding repeated one-second Durable Object alarms during a long match.
- Existing users’ XP-based cosmetics are backfilled on profile load.
- Stars payment-critical webhook updates run synchronously; transient fulfilment failures return HTTP 500 so Telegram can retry. Re-delivered payment updates repair a partial fulfilment for the same charge/order but cannot reuse a charge across users or orders.
- Elo and competitive leaderboard results now come only from random matchmaking; private friend rooms, bot practice and casual challenges cannot be used to inflate competitive rating. Genuine human-vs-human games still count for XP and referral activation.
- Removed whole-board CSS filters that unintentionally changed avatars and player areas; cosmetics now target the actual table/card elements.
