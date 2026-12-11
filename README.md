# UCHQUN — Raqamli ijod studiyasi

**UCHQUN** — kichik bizneslar uchun sun’iy intellekt yordamida Reels videolar, Instagram mini-seriallar, AI reklama roliklari, grafik dizayn, virtual qahramonlar va kontent rejalar tayyorlaydigan raqamli ijod studiyasi loyihasi.

Ushbu sayt **“Tadbirkorlik asoslari”** fanidan **3-mustaqil ish (MT3) — biznes loyiha** doirasida tayyorlandi.

🔗 **Sayt:** https://nargizaxon2601.github.io/uchqun-studio/

---

## Loyiha g‘oyasi

| | |
|---|---|
| **Muammo** | Kichik do‘kon, kafe va salonlarda professional videograf yoki dizayner yollashga mablag‘ yetmaydi, ijtimoiy tarmoqlardagi kontent esa sotuvga bevosita ta’sir qiladi. |
| **Yechim** | AI vositalari va zamonaviy montaj yordamida sifatli kontentni qisqa muddatda va hamyonbop narxda tayyorlash. |
| **Mijozlar** | Farg‘ona shahridagi kichik biznes egalari, yakka tartibdagi tadbirkorlar, onlayn do‘konlar. |
| **Sotuv kanali** | Sayt, Instagram va Telegram bot (ishlab chiqilmoqda). |

## Xizmatlar

1. Reels videolar — Instagram uchun qisqa va jozibali videolar
2. Mini-seriallar — 3–5 qismli qisqa hikoyali seriallar
3. AI reklama roliklari — sun’iy intellekt yordamida kreativ reklamalar
4. Grafik dizayn — logotip, banner va reklama maketlari
5. Virtual qahramonlar — brend uchun AI obrazlar va boshlovchilar
6. Kontent reja — haftalik va oylik kontent rejalar

## Xizmat paketlari (shartli hisob)

| Paket | Narx | Tarkibi |
|---|---|---|
| START | 300 000 so‘m | 1 ta Reels, 2 ta reklama dizayni, kontent g‘oyasi |
| BUSINESS | 900 000 so‘m | 3 ta Reels, 5 ta dizayn, 1 ta reklama ssenariysi, kontent reja |
| PREMIUM | 1 500 000 so‘m | 5 ta Reels, 3 qismli mini-serial, 5 ta dizayn, kontent strategiyasi |

> Narxlar shartli hisob asosidagi namunaviy narxlar. Portfolio bo‘limidagi ishlar studiya imkoniyatini ko‘rsatish uchun tayyorlangan namunaviy ishlar. “Biz haqimizda” bo‘limidagi jamoa rasmi AI yordamida yaratilgan illyustratsiya.

## Sayt bo‘limlari

- Bosh sahifa (hero)
- Xizmatlar
- Portfolio (filtr bilan)
- Mini-seriallar
- Xizmat paketlari (narxlar)
- Biz haqimizda
- Aloqa
- Buyurtma formasi

Sayt mobil qurilmalarga moslashgan (responsive).

## Texnologiyalar

- HTML5, CSS3, JavaScript (kutubxonasiz)
- Google Fonts: Poppins, Nunito Sans
- GitHub Pages orqali joylashtirilgan

## Fayllar tuzilmasi

```
index.html        — asosiy sahifa
css/style.css     — dizayn va mobil versiya
js/main.js        — menyu, filtr, buyurtma formasi
assets/           — logotip, hero rasmi va boshqa rasmlar
```

## Telegram botni ulash

Bot tayyor bo‘lgach `js/main.js` faylining boshidagi `CONFIG` qismini to‘ldirish kifoya:

```js
const CONFIG = {
  telegramBotUrl: "https://t.me/BOT_NOMI",   // "Telegram botga o‘tish" tugmasi
  orderEndpoint: "https://.../order",         // buyurtma formasi JSON yuboradigan manzil
  phone: "+998 .. ... .. ..",
  email: "..."
};
```

Hozircha buyurtma formasi sinov rejimida ishlaydi (ma’lumot brauzerda saqlanadi).

## Saytni kompyuterda ochish

`index.html` faylini brauzerda oching yoki:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

---

**Muallif:** Karimova Nargizaxon, Farg‘ona davlat universiteti, Kompyuter ilmlari va dasturlash texnologiyalari yo‘nalishi.
