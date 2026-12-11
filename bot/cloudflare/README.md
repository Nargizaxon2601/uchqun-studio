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

## Kodni yangilash (yangi versiya chiqqanda)

1. Cloudflare → **Workers & Pages → uchqun-bot → Edit code**.
2. Muharrirdagi hamma kodni o‘chirib, [worker.js](https://raw.githubusercontent.com/Nargizaxon2601/uchqun-studio/main/bot/cloudflare/worker.js) ning yangi matnini qo‘ying → **Deploy**.
3. Brauzerda `https://uchqun-bot.<SUBDOMEN>.workers.dev/setup?code=KOD` ni bir marta oching (bot buyruqlari yangilanadi).

Baza (D1), token va kod o‘zgarmaydi, eski buyurtmalar saqlanib qoladi: yangi ustunlar avtomatik qo‘shiladi.

## Imkoniyatlar (2-versiya)

- **3 til:** bot foydalanuvchi Telegram tilidan (o‘zbek, rus, ingliz) tilni aniqlaydi, «🌐 Til» tugmasi bilan almashtiriladi.
- **Buyurtma holati:** Qabul qilindi → Ishlanmoqda → Tayyor (yoki Bekor). Egasi buyurtma xabaridagi tugmalar yoki admin panel orqali o‘zgartiradi, mijozga bot xabar yuboradi. Mijoz «📦 Buyurtma holati» tugmasi yoki saytdagi bo‘lim orqali ko‘radi (sayt: buyurtma raqami + telefonning oxirgi 4 raqami).
- **Mijozlar fikri:** buyurtma «Tayyor» bo‘lganda bot mijozdan 1–5 baho va fikr so‘raydi. Fikr egasi tasdiqlagandan keyingina saytda chiqadi. Soxta fikr qo‘shib bo‘lmaydi.
- **Admin panel:** `https://nargizaxon2601.github.io/uchqun-studio/admin.html` — ADMIN_CODE bilan kiriladi: ko‘rsatkichlar, 14 kunlik grafiklar, buyurtmalar jadvali (holat va narxni o‘zgartirish), fikrlarni tasdiqlash. 10 daqiqada 10 marta noto‘g‘ri kod kiritilsa, vaqtincha bloklanadi.

## Xavfsizlik

Token faqat Cloudflare'dagi Secret'da saqlanadi: kodda ham, saytda ham yo‘q. Telegram so‘rovlari
tokendan hosil qilingan maxfiy sarlavha bilan tekshiriladi. `/setup` faqat to‘g‘ri kod bilan ishlaydi.
Sayt formasi faqat sayt manzilidan qabul qilinadi, bitta IP'dan 10 daqiqada 5 tadan ortiq so‘rov rad etiladi.

## Testlar

```bash
cd bot/cloudflare
node --test test/worker.test.js   # Node 22+, soxta D1 va soxta Telegram bilan
```
