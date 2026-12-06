# Davra Telegram Mini App — tezkor sozlash

1. BotFather orqali `Davra` botini yarating (`DavramizBot`).
2. Cloudflare Worker `davra` ichida Secret'larni belgilang: `BOT_TOKEN`, `BOT_USERNAME` (`DavramizBot`), `WEBHOOK_SECRET`, `ADMIN_IDS`.
3. Deploy qiling.
4. `https://SIZNING-WORKER-URL/api/setup?key=WEBHOOK_SECRET` manzilini oching. `webhook`, `commands`, `menu` javoblarida `ok: true` bo'lishi kerak.
5. BotFather → `/mybots` → bot → Bot Settings → Configure Mini App / Enable Mini App orqali `https://SIZNING-WORKER-URL` ni kiriting.
6. Botda `/start`, guruhda `/uno` bilan tekshiring.

Buyruqlar: `/start`, `/uno`, `/play`, `/help`, `/stat` (faqat admin).

**Muhim:** `wrangler.jsonc` ichidagi `v1` va `v2` migratsiya teglarini o'zgartirmang. Mavjud `Room` Durable Object storage turini deploy tarixingizga mos saqlang. Bu loyiha README'sidagi Durable Object migratsiya eslatmasini o'qing.
