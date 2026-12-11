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
| **Sotuv kanali** | Sayt, Instagram va Telegram bot [@UchqunStudio_bot](https://t.me/UchqunStudio_bot). |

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
bot/              — Telegram bot (Python)
assets/           — logotip, hero rasmi va boshqa rasmlar
```

## Telegram bot — @UchqunStudio_bot

Bot `bot/` papkasida (Python, Flask + requests). Imkoniyatlari:

- **/start** — salomlashish va menyu: Xizmatlar, Narxlar, Portfolio, Buyurtma berish, Aloqa;
- **Buyurtma berish** — 4 bosqich: xizmat turi → ism → telefon («📱 Raqamni yuborish» tugmasi) → tafsilotlar → tasdiqlash;
- har bir buyurtma studiya egasiga Telegram orqali darhol yuboriladi va SQLite bazaga yoziladi;
- **sayt formasi** mijozni tanlangan xizmat bilan botga yo‘naltiradi (server bo‘lsa, `/order` orqali to‘g‘ridan-to‘g‘ri yuboradi). Bot tokeni saytda yo‘q;
- **/stats** (faqat egasi uchun) — jami buyurtmalar, bot va sayt bo‘yicha, bugun / 7 kun, xizmatlar kesimida; **/oxirgi** — oxirgi 10 ta buyurtma;
- botga yozilgan oddiy savollar ham egaga yetkaziladi.

| Fayl | Vazifasi |
|---|---|
| `bot/uchqun_bot.py` | bot mantiqi, matnlar, SQLite baza |
| `bot/app.py` | webhook rejimi (hosting uchun) va sayt formasi uchun `/order` |
| `bot/polling.py`, `bot/start_bot.bat` | botni kompyuterda ishga tushirish |
| `bot/setup_pythonanywhere.sh` | PythonAnywhere'da bir buyruq bilan sozlash |
| `bot/tests/` | soxta Telegram server bilan avtomatik testlar |

### Xavfsizlik

Token faqat `bot/.env` faylida saqlanadi, u `.gitignore` orqali git'dan chiqarilgan. Webhook so‘rovlari maxfiy sarlavha bilan tekshiriladi, sayt formasi faqat sayt manzilidan qabul qilinadi va bitta IP'dan 10 daqiqada 5 tadan ortiq so‘rov rad etiladi.

### Botni ishga tushirish (Windows, Python 3.10–3.14)

1. GitHub'da **Code → Download ZIP** ni bosing va arxivni oching.
2. `bot` papkasidagi **`start_bot.bat`** faylini ikki marta bosing.
3. Birinchi marta token va o‘zingiz o‘ylab topgan maxfiy kod so‘raladi. Ular `bot/.env` fayliga saqlanadi va git'ga tushmaydi.
4. Telegram'da botga `/admin MAXFIY_KOD` yozing: endi buyurtmalar sizga keladi.

Bot kompyuter yoqiq va qora oyna ochiq turgan paytda ishlaydi. Buyurtmalar `bot/uchqun.db` faylida saqlanadi.

Sayt formasi: `js/main.js` dagi `orderEndpoint` bo‘sh bo‘lsa, forma mijozni tanlangan xizmat bilan botga yo‘naltiradi (`t.me/UchqunStudio_bot?start=svc_N`), buyurtma botda yakunlanadi. Bot doimiy serverga joylansa, `orderEndpoint` ga `https://SERVER/order` yoziladi va forma buyurtmani to‘g‘ridan-to‘g‘ri yuboradi (`bot/app.py`, PythonAnywhere uchun `bot/setup_pythonanywhere.sh`).

### Boshqa tizimlarda va testlar

```bash
cd bot
pip install -r requirements.txt
python polling.py                          # botni ishga tushirish
python -m unittest discover -s tests -v    # testlar
```

## Saytni kompyuterda ochish

`index.html` faylini brauzerda oching yoki:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

---

**Muallif:** Karimova Nargizaxon, Farg‘ona davlat universiteti, Kompyuter ilmlari va dasturlash texnologiyalari yo‘nalishi.
