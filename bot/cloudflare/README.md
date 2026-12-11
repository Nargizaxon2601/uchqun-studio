# UCHQUN bot — Cloudflare Workers (bepul, 24/7, karta talab qilinmaydi)

`worker.js` — botning to‘liq kodi bitta faylda (JavaScript). Ma’lumotlar Cloudflare D1 (SQLite) bazasida saqlanadi.
Bepul tarif: kuniga 100 000 so‘rov, D1 da kuniga 5 mln o‘qish va 100 000 yozish. Bizning bot uchun bu yetarli.

## Joylash (faqat brauzer orqali, dastur o‘rnatish shart emas)

1. **Akkaunt:** https://dash.cloudflare.com/sign-up — email va parol, keyin emailni tasdiqlang.
2. **Baza:** chap menyu → **Storage & databases → D1 SQL database → Create** → nomi `uchqun` → **Create**.
3. **Worker:** chap menyu → **Compute → Workers & Pages → Create** → **Start with Hello World** → nomi `uchqun-bot` → **Deploy**.
4. **Kod:** **Edit code** → muharrirdagi hamma narsani o‘chiring → [worker.js](https://raw.githubusercontent.com/Nargizaxon2601/uchqun-studio/main/bot/cloudflare/worker.js) sahifasidagi matnni to‘liq nusxalab qo‘ying → **Deploy**.
5. **Bazani ulash:** worker sahifasi → **Settings → Bindings → Add → D1 database** → Variable name: `DB`, database: `uchqun` → **Add/Deploy**.
6. **Maxfiy qiymatlar:** **Settings → Variables and Secrets → Add**:
   - Type **Secret**, name `BOT_TOKEN`, value — BotFather bergan token;
   - Type **Secret**, name `ADMIN_CODE`, value — o‘zingiz o‘ylab topgan kod.
   Saqlang (**Deploy**).
7. **Botni ulash:** brauzerda oching: `https://uchqun-bot.<SIZNING-SUBDOMEN>.workers.dev/setup?code=KOD`
   (manzilni worker sahifasining yuqorisidan oling). «✅ Tayyor!» yozuvi chiqadi.
8. Telegram'da botga `/admin KOD` yozing: endi buyurtmalar sizga keladi.

Sayt formasi to‘g‘ridan-to‘g‘ri yuborishi uchun `js/main.js` dagi `orderEndpoint` ga
`https://uchqun-bot.<SUBDOMEN>.workers.dev/order` yoziladi.

## Xavfsizlik

Token faqat Cloudflare'dagi Secret'da saqlanadi: kodda ham, saytda ham yo‘q. Telegram so‘rovlari
tokendan hosil qilingan maxfiy sarlavha bilan tekshiriladi. `/setup` faqat to‘g‘ri kod bilan ishlaydi.
Sayt formasi faqat sayt manzilidan qabul qilinadi, bitta IP'dan 10 daqiqada 5 tadan ortiq so‘rov rad etiladi.

## Testlar

```bash
cd bot/cloudflare
node --test test/worker.test.js   # Node 22+, soxta D1 va soxta Telegram bilan
```
