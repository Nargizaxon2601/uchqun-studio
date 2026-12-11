"""UCHQUN — Raqamli ijod studiyasi Telegram boti (asosiy mantiq).

Kutubxonalar: faqat `requests` (Telegram Bot API) va standart sqlite3.
Bot ikki rejimda ishlaydi:
  * webhook  — app.py (Flask) orqali, PythonAnywhere kabi hostingda 24/7;
  * polling  — polling.py orqali, o‘z kompyuteringizda sinash uchun.

Token va boshqa maxfiy qiymatlar faqat muhit o‘zgaruvchilari yoki bot/.env
faylidan o‘qiladi. .env fayli git'ga qo‘shilmaydi (.gitignore).
"""

from __future__ import annotations

import hashlib
import html
import json
import logging
import os
import re
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

import requests

log = logging.getLogger("uchqun")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))


# ---------------------------------------------------------------- sozlamalar
def load_env(path: str = os.path.join(BASE_DIR, ".env")) -> None:
    """bot/.env faylidagi KALIT=qiymat qatorlarini o‘qiydi (python-dotenv'siz)."""
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env()

TOKEN = os.environ.get("BOT_TOKEN", "")
ADMIN_CODE = os.environ.get("ADMIN_CODE", "")
OWNER_ID_ENV = os.environ.get("OWNER_ID", "")
API_BASE = os.environ.get("TELEGRAM_API_BASE", "https://api.telegram.org").rstrip("/")
DB_PATH = os.environ.get("DB_PATH", os.path.join(BASE_DIR, "uchqun.db"))
SITE_URL = os.environ.get("SITE_URL", "https://nargizaxon2601.github.io/uchqun-studio/")
BOT_USERNAME = os.environ.get("BOT_USERNAME", "UchqunStudio_bot")
TZ = timezone(timedelta(hours=5))  # Toshkent vaqti (UTC+5)


def webhook_secret() -> str:
    """Telegram webhook so‘rovlarini tekshirish uchun tokendan hosil qilingan kalit."""
    return hashlib.sha256(("uchqun-webhook:" + TOKEN).encode()).hexdigest()[:48]


# ---------------------------------------------------------------- matnlar
SERVICES = [
    ("🎬", "Reels videolar", "Instagram uchun qisqa va jozibali videolar"),
    ("🎞", "Mini-seriallar", "Qisqa hikoyali seriallar (3–5 qism)"),
    ("🤖", "AI reklama roliklari", "Sun’iy intellekt yordamida kreativ reklamalar"),
    ("🎨", "Grafik dizayn", "Logotip, banner va reklama maketlari"),
    ("🧑‍🎤", "Virtual qahramonlar", "Brend uchun AI obrazlar va boshlovchilar"),
    ("🗓", "Kontent reja", "Instagram uchun haftalik va oylik kontent rejalar"),
]

PACKAGES = [
    ("START", "300 000", ["1 ta Reels video", "2 ta reklama dizayni", "Oddiy kontent g‘oyasi"]),
    ("BUSINESS", "900 000", ["3 ta Reels video", "5 ta reklama dizayni",
                             "1 ta reklama ssenariysi", "Kontent reja"]),
    ("PREMIUM", "1 500 000", ["5 ta Reels video", "1 ta 3 qismli mini-serial",
                              "5 ta reklama dizayni", "Kontent strategiyasi"]),
]

# Buyurtma uchun tanlovlar (saytdagi forma bilan bir xil nomlar)
ORDER_CHOICES = [
    "Reels video", "Mini-serial", "AI reklama roligi", "Grafik dizayn",
    "Virtual qahramon", "Kontent reja", "START paketi", "BUSINESS paketi", "PREMIUM paketi",
]

BTN_SERVICES = "🎬 Xizmatlar"
BTN_PRICES = "💰 Narxlar"
BTN_PORTFOLIO = "🖼 Portfolio"
BTN_ORDER = "📝 Buyurtma berish"
BTN_CONTACT = "📞 Aloqa"
BTN_CANCEL = "❌ Bekor qilish"
BTN_SKIP = "➡️ O‘tkazib yuborish"
BTN_SEND_PHONE = "📱 Raqamni yuborish"

MAIN_MENU = {
    "keyboard": [
        [{"text": BTN_SERVICES}, {"text": BTN_PRICES}],
        [{"text": BTN_PORTFOLIO}, {"text": BTN_ORDER}],
        [{"text": BTN_CONTACT}],
    ],
    "resize_keyboard": True,
    "is_persistent": True,
    "input_field_placeholder": "Bo‘limni tanlang",
}

MENU_BUTTONS = {BTN_SERVICES, BTN_PRICES, BTN_PORTFOLIO, BTN_ORDER, BTN_CONTACT}

CANCEL_KB = {"keyboard": [[{"text": BTN_CANCEL}]], "resize_keyboard": True}

PHONE_KB = {
    "keyboard": [[{"text": BTN_SEND_PHONE, "request_contact": True}], [{"text": BTN_CANCEL}]],
    "resize_keyboard": True,
    "one_time_keyboard": True,
}

DETAILS_KB = {"keyboard": [[{"text": BTN_SKIP}], [{"text": BTN_CANCEL}]], "resize_keyboard": True}

PHONE_RE = re.compile(r"^\+?[\d\s()\-]{9,20}$")

BOT_DESCRIPTION = (
    "UCHQUN — raqamli ijod studiyasi.\n"
    "Kichik bizneslar uchun Reels videolar, mini-seriallar, AI reklama roliklari, "
    "grafik dizayn va kontent rejalar.\n\n"
    "Bot orqali xizmatlar va narxlar bilan tanishing hamda buyurtma qoldiring."
)
BOT_SHORT_DESCRIPTION = "Reels, mini-serial, AI reklama va dizayn. Buyurtmani shu yerda qoldiring."
BOT_COMMANDS = [
    {"command": "start", "description": "Bosh menyu"},
    {"command": "buyurtma", "description": "Buyurtma berish"},
    {"command": "narxlar", "description": "Xizmat paketlari"},
    {"command": "bekor", "description": "Joriy amalni bekor qilish"},
]


def esc(text) -> str:
    return html.escape(str(text or ""), quote=False)


def now_local() -> datetime:
    return datetime.now(TZ)


def welcome_text(first_name: str) -> str:
    return (
        f"Assalomu alaykum, <b>{esc(first_name) or 'hurmatli mijoz'}</b>! 👋\n\n"
        "<b>UCHQUN — raqamli ijod studiyasi</b> botiga xush kelibsiz.\n"
        "Biz kichik bizneslar uchun sun’iy intellekt yordamida Reels videolar, "
        "mini-seriallar, reklama roliklari va dizaynlar tayyorlaymiz.\n\n"
        "Quyidagi menyudan kerakli bo‘limni tanlang 👇"
    )


def services_text() -> str:
    lines = ["<b>Bizning xizmatlarimiz</b>\n"]
    for i, (icon, name, desc) in enumerate(SERVICES, 1):
        lines.append(f"{icon} <b>{name}</b>\n{desc}\n")
    lines.append("Buyurtma berish uchun «📝 Buyurtma berish» tugmasini bosing.")
    return "\n".join(lines)


def prices_text() -> str:
    lines = ["<b>Xizmat paketlari</b>\n"]
    for name, price, items in PACKAGES:
        star = " ⭐ Ommabop" if name == "BUSINESS" else ""
        lines.append(f"<b>{name}</b> — {price} so‘m{star}")
        lines.extend(f"  ✓ {it}" for it in items)
        lines.append("")
    lines.append("<i>* Narxlar shartli hisob asosidagi namunaviy narxlar. "
                 "Yakuniy narx loyiha hajmiga qarab kelishiladi.</i>")
    return "\n".join(lines)


def contact_text() -> str:
    return (
        "<b>Biz bilan bog‘laning</b>\n\n"
        f"💬 Telegram: @{BOT_USERNAME}\n"
        f"🌐 Sayt: {SITE_URL}\n"
        "📍 Manzil: Farg‘ona shahri\n"
        "⏱ Javob muddati: 24 soat ichida\n\n"
        "Savolingizni shu yerga yozib qoldirishingiz mumkin, "
        "yoki «📝 Buyurtma berish» orqali ariza yuboring."
    )


def order_summary(data: dict) -> str:
    return (
        "<b>Buyurtmangizni tekshiring:</b>\n\n"
        f"🎯 Xizmat: <b>{esc(data.get('service'))}</b>\n"
        f"👤 Ism: {esc(data.get('name'))}\n"
        f"📱 Telefon: {esc(data.get('phone'))}\n"
        f"📝 Tafsilotlar: {esc(data.get('details') or '—')}\n\n"
        "Hammasi to‘g‘rimi?"
    )


# ---------------------------------------------------------------- ma'lumotlar bazasi
class Storage:
    """SQLite: buyurtmalar, foydalanuvchilar, suhbat holati va sozlamalar."""

    def __init__(self, path: str = DB_PATH):
        self.path = path
        self.lock = threading.Lock()
        with self._conn() as c:
            c.executescript(
                """
                CREATE TABLE IF NOT EXISTS orders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    source TEXT NOT NULL,          -- 'bot' yoki 'sayt'
                    service TEXT, name TEXT, phone TEXT, details TEXT,
                    user_id INTEGER, username TEXT
                );
                CREATE TABLE IF NOT EXISTS users (
                    user_id INTEGER PRIMARY KEY,
                    first_name TEXT, username TEXT,
                    first_seen TEXT NOT NULL, last_seen TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS states (
                    user_id INTEGER PRIMARY KEY, state TEXT, data TEXT
                );
                CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
                CREATE TABLE IF NOT EXISTS web_hits (ip TEXT, ts REAL);
                """
            )

    @contextmanager
    def _conn(self):
        conn = sqlite3.connect(self.path, timeout=10)
        conn.row_factory = sqlite3.Row
        try:
            with conn:  # commit / rollback
                yield conn
        finally:
            conn.close()

    def _exec(self, sql, args=(), fetch=None):
        with self.lock, self._conn() as c:
            cur = c.execute(sql, args)
            if fetch == "one":
                return cur.fetchone()
            if fetch == "all":
                return cur.fetchall()
            return cur.lastrowid

    # sozlamalar
    def get_setting(self, key):
        row = self._exec("SELECT value FROM settings WHERE key=?", (key,), "one")
        return row["value"] if row else None

    def set_setting(self, key, value):
        self._exec("INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)", (key, str(value)))

    # holat (FSM)
    def get_state(self, user_id):
        row = self._exec("SELECT state, data FROM states WHERE user_id=?", (user_id,), "one")
        if not row:
            return None, {}
        return row["state"], json.loads(row["data"] or "{}")

    def set_state(self, user_id, state, data):
        self._exec("INSERT OR REPLACE INTO states(user_id, state, data) VALUES(?, ?, ?)",
                   (user_id, state, json.dumps(data, ensure_ascii=False)))

    def clear_state(self, user_id):
        self._exec("DELETE FROM states WHERE user_id=?", (user_id,))

    # foydalanuvchilar
    def touch_user(self, user: dict):
        ts = now_local().isoformat(timespec="seconds")
        self._exec(
            """INSERT INTO users(user_id, first_name, username, first_seen, last_seen)
               VALUES(?, ?, ?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,
                   username=excluded.username, last_seen=excluded.last_seen""",
            (user["id"], user.get("first_name"), user.get("username"), ts, ts),
        )

    # buyurtmalar
    def add_order(self, source, service, name, phone, details, user_id=None, username=None) -> int:
        return self._exec(
            """INSERT INTO orders(created_at, source, service, name, phone, details, user_id, username)
               VALUES(?, ?, ?, ?, ?, ?, ?, ?)""",
            (now_local().isoformat(timespec="seconds"), source, service, name, phone,
             details, user_id, username),
        )

    def stats(self) -> dict:
        week_ago = (now_local() - timedelta(days=7)).isoformat(timespec="seconds")
        today = now_local().date().isoformat()
        q = lambda sql, a=(): self._exec(sql, a, "one")[0]  # noqa: E731
        return {
            "total": q("SELECT COUNT(*) FROM orders"),
            "bot": q("SELECT COUNT(*) FROM orders WHERE source='bot'"),
            "sayt": q("SELECT COUNT(*) FROM orders WHERE source='sayt'"),
            "today": q("SELECT COUNT(*) FROM orders WHERE substr(created_at,1,10)=?", (today,)),
            "week": q("SELECT COUNT(*) FROM orders WHERE created_at>=?", (week_ago,)),
            "users": q("SELECT COUNT(*) FROM users"),
            "by_service": [tuple(r) for r in self._exec(
                "SELECT service, COUNT(*) n FROM orders GROUP BY service ORDER BY n DESC", (), "all")],
        }

    def last_orders(self, limit=10):
        return self._exec("SELECT * FROM orders ORDER BY id DESC LIMIT ?", (limit,), "all")

    # sayt formasi uchun oddiy cheklov (spamdan himoya)
    def allow_web_hit(self, ip, limit=5, window=600) -> bool:
        now = time.time()
        with self.lock, self._conn() as c:
            c.execute("DELETE FROM web_hits WHERE ts<?", (now - window,))
            n = c.execute("SELECT COUNT(*) FROM web_hits WHERE ip=?", (ip,)).fetchone()[0]
            if n >= limit:
                return False
            c.execute("INSERT INTO web_hits(ip, ts) VALUES(?, ?)", (ip, now))
            return True


# ---------------------------------------------------------------- Telegram API
class TelegramAPI:
    def __init__(self, token: str = TOKEN, base: str = API_BASE):
        self.url = f"{base}/bot{token}/"
        self.session = requests.Session()

    def call(self, method: str, _timeout: float = 15, **params):
        params = {k: v for k, v in params.items() if v is not None}
        try:
            r = self.session.post(self.url + method, json=params, timeout=_timeout)
            data = r.json()
        except (requests.RequestException, ValueError) as e:
            log.error("Telegram %s xatosi: %s", method, type(e).__name__)
            return None
        if not data.get("ok"):
            log.error("Telegram %s rad etdi: %s", method, data.get("description"))
            return None
        return data.get("result")

    def send(self, chat_id, text, markup=None, **kw):
        return self.call("sendMessage", chat_id=chat_id, text=text, parse_mode="HTML",
                         reply_markup=markup, link_preview_options={"is_disabled": True}, **kw)


# ---------------------------------------------------------------- bot mantiqi
class UchqunBot:
    def __init__(self, api: TelegramAPI | None = None, db: Storage | None = None):
        self.api = api or TelegramAPI()
        self.db = db or Storage()

    # --- egasi (buyurtmalar boradigan chat)
    def owner_id(self):
        value = self.db.get_setting("owner_id") or OWNER_ID_ENV
        return int(value) if value and value.lstrip("-").isdigit() else None

    def is_owner(self, user_id) -> bool:
        return self.owner_id() is not None and user_id == self.owner_id()

    # --- kirish nuqtasi
    def handle_update(self, update: dict) -> None:
        try:
            if "message" in update:
                self.on_message(update["message"])
            elif "callback_query" in update:
                self.on_callback(update["callback_query"])
        except Exception:  # bitta xato butun botni to‘xtatmasin
            log.exception("Update'ni qayta ishlashda xato")

    # --- oddiy xabarlar
    def on_message(self, msg: dict) -> None:
        chat = msg.get("chat", {})
        user = msg.get("from") or {}
        if chat.get("type") != "private" or not user:
            return
        uid = user["id"]
        self.db.touch_user(user)
        text = (msg.get("text") or "").strip()

        if text.startswith("/"):
            cmd, _, arg = text.partition(" ")
            cmd = cmd.split("@")[0].lower()
            if not self.on_command(uid, user, cmd, arg.strip()):
                self.api.send(uid, "Bunday buyruq yo‘q. Menyudan kerakli bo‘limni tanlang 👇", MAIN_MENU)
            return

        if text == BTN_CANCEL:
            return self.cancel(uid)

        state, data = self.db.get_state(uid)
        if state and text in MENU_BUTTONS:  # buyurtma paytida menyu bosilsa
            self.db.clear_state(uid)
            state = None
        if state:
            return self.on_order_step(uid, user, state, data, msg, text)

        if text == BTN_SERVICES:
            kb = {"inline_keyboard": [[{"text": "📝 Buyurtma berish", "callback_data": "order"}]]}
            return self.api.send(uid, services_text(), kb)
        if text == BTN_PRICES:
            return self.show_prices(uid)
        if text == BTN_PORTFOLIO:
            kb = {"inline_keyboard": [[{"text": "🖼 Portfolioni ko‘rish", "url": SITE_URL + "#portfolio"}],
                                      [{"text": "🎞 Mini-seriallar", "url": SITE_URL + "#mini-seriallar"}]]}
            return self.api.send(uid, "<b>Portfolio</b>\n\nReels, mini-serial, reklama va dizayn "
                                      "bo‘yicha namunaviy ishlarimiz saytimizda 👇", kb)
        if text == BTN_ORDER:
            return self.start_order(uid)
        if text == BTN_CONTACT:
            kb = {"inline_keyboard": [[{"text": "🌐 Saytga o‘tish", "url": SITE_URL}]]}
            return self.api.send(uid, contact_text(), kb)

        # Boshqa matn: savol sifatida egaga yuboriladi
        if text and not self.is_owner(uid):
            self.notify_owner(
                "💬 <b>Yangi savol</b>\n\n"
                f"👤 {self.user_link(user)}\n"
                f"📝 {esc(text[:1500])}")
            return self.api.send(uid, "Rahmat! Xabaringiz studiyaga yetkazildi, tez orada javob beramiz.\n"
                                      "Buyurtma berish uchun «📝 Buyurtma berish» tugmasini bosing.",
                                 MAIN_MENU)
        return self.api.send(uid, "Menyudan kerakli bo‘limni tanlang 👇", MAIN_MENU)

    def on_command(self, uid, user, cmd, arg) -> bool:
        if cmd == "/start":
            self.db.clear_state(uid)
            self.api.send(uid, welcome_text(user.get("first_name", "")), MAIN_MENU)
            if arg == "order":
                self.start_order(uid)
            elif arg.startswith("svc_") and arg[4:].isdigit() and int(arg[4:]) < len(ORDER_CHOICES):
                self.start_order(uid, preset=ORDER_CHOICES[int(arg[4:])])
            elif arg.startswith("plan_"):
                plan = arg[5:].upper()
                if plan in {p[0] for p in PACKAGES}:
                    self.start_order(uid, preset=f"{plan} paketi")
            return True
        if cmd in ("/buyurtma", "/order"):
            self.db.clear_state(uid)
            self.start_order(uid)
            return True
        if cmd in ("/narxlar", "/prices"):
            self.show_prices(uid)
            return True
        if cmd in ("/bekor", "/cancel"):
            self.cancel(uid)
            return True
        if cmd == "/admin":
            if ADMIN_CODE and arg and arg == ADMIN_CODE:
                self.db.set_setting("owner_id", uid)
                self.api.send(uid, "✅ Siz bot egasi sifatida belgilandingiz.\n"
                                   "Endi barcha buyurtmalar shu chatga keladi.\n\n"
                                   "Buyruqlar: /stats — statistika, /oxirgi — oxirgi buyurtmalar.",
                              MAIN_MENU)
            else:
                self.api.send(uid, "Kod noto‘g‘ri.")
            return True
        if cmd == "/stats":
            if self.is_owner(uid):
                self.api.send(uid, self.stats_text())
                return True
            return False  # oddiy foydalanuvchi uchun noma'lum buyruq
        if cmd in ("/oxirgi", "/orders"):
            if self.is_owner(uid):
                self.api.send(uid, self.last_orders_text())
                return True
            return False
        if cmd == "/id":
            self.api.send(uid, f"Sizning Telegram ID raqamingiz: <code>{uid}</code>")
            return True
        return False

    # --- callback tugmalar
    def on_callback(self, cq: dict) -> None:
        user = cq.get("from") or {}
        uid = user.get("id")
        data = cq.get("data") or ""
        self.api.call("answerCallbackQuery", callback_query_id=cq["id"])
        if not uid:
            return
        state, sdata = self.db.get_state(uid)

        if data == "order":
            self.db.clear_state(uid)
            return self.start_order(uid)
        if data.startswith("plan:"):
            self.db.clear_state(uid)
            return self.start_order(uid, preset=f"{data[5:]} paketi")
        if data.startswith("svc:") and state == "service":
            idx = int(data[4:]) if data[4:].isdigit() else -1
            if 0 <= idx < len(ORDER_CHOICES):
                sdata["service"] = ORDER_CHOICES[idx]
                self._edit_done(cq, f"🎯 Xizmat: <b>{esc(sdata['service'])}</b>")
                return self.ask_name(uid, sdata)
        if state == "confirm":
            if data == "confirm:yes":
                self._edit_done(cq, order_summary(sdata).replace("Hammasi to‘g‘rimi?", "✅ Tasdiqlandi"))
                return self.finish_order(uid, user, sdata)
            if data == "confirm:edit":
                self._edit_done(cq, "✏️ Buyurtma qaytadan to‘ldirilmoqda")
                self.db.clear_state(uid)
                return self.start_order(uid)
            if data == "confirm:no":
                self._edit_done(cq, "❌ Buyurtma bekor qilindi")
                return self.cancel(uid)
        # eskirgan tugma
        self.api.send(uid, "Bu tugma eskirgan. Menyudan qaytadan tanlang 👇", MAIN_MENU)

    def _edit_done(self, cq, text):
        m = cq.get("message")
        if m:
            self.api.call("editMessageText", chat_id=m["chat"]["id"], message_id=m["message_id"],
                          text=text, parse_mode="HTML")

    # --- buyurtma bosqichlari
    def show_prices(self, uid):
        kb = {"inline_keyboard": [[{"text": f"{p[0]} tanlash", "callback_data": f"plan:{p[0]}"}]
                                  for p in PACKAGES]}
        self.api.send(uid, prices_text(), kb)

    def start_order(self, uid, preset: str | None = None):
        if preset:
            data = {"service": preset}
            self.api.send(uid, f"📝 <b>Buyurtma berish</b>\n\n🎯 Xizmat: <b>{esc(preset)}</b>", CANCEL_KB)
            return self.ask_name(uid, data)
        self.db.set_state(uid, "service", {})
        self.api.send(uid, "📝 <b>Buyurtma berish</b>\n\nIstalgan paytda «❌ Bekor qilish» "
                           "tugmasi bilan to‘xtatishingiz mumkin.", CANCEL_KB)
        rows, row = [], []
        for i, name in enumerate(ORDER_CHOICES):
            row.append({"text": name, "callback_data": f"svc:{i}"})
            if len(row) == 2 or i == 5:
                rows.append(row)
                row = []
        if row:
            rows.append(row)
        self.api.send(uid, "<b>1/4.</b> Qaysi xizmat kerak?", {"inline_keyboard": rows})

    def ask_name(self, uid, data):
        self.db.set_state(uid, "name", data)
        self.api.send(uid, "<b>2/4.</b> Ism va familiyangizni yozing:", CANCEL_KB)

    def on_order_step(self, uid, user, state, data, msg, text):
        if state == "service":
            # Matn bilan ham tanlash mumkin
            match = next((c for c in ORDER_CHOICES if c.lower() == text.lower()), None)
            if match:
                data["service"] = match
                return self.ask_name(uid, data)
            return self.api.send(uid, "Iltimos, yuqoridagi tugmalardan xizmat turini tanlang 👆")

        if state == "name":
            if not (2 <= len(text) <= 60) or text.startswith("/"):
                return self.api.send(uid, "Ism 2–60 belgidan iborat bo‘lsin. Qaytadan yozing:")
            data["name"] = text
            self.db.set_state(uid, "phone", data)
            return self.api.send(uid, "<b>3/4.</b> Telefon raqamingizni yuboring.\n"
                                      "Pastdagi «📱 Raqamni yuborish» tugmasini bosing yoki "
                                      "raqamni yozing (masalan: +998 90 123 45 67).", PHONE_KB)

        if state == "phone":
            contact = msg.get("contact")
            if contact:
                phone = contact.get("phone_number", "")
                if contact.get("user_id") not in (None, uid):
                    return self.api.send(uid, "Iltimos, o‘zingizning raqamingizni yuboring.", PHONE_KB)
            else:
                phone = text
            if not PHONE_RE.match(phone):
                return self.api.send(uid, "Raqam noto‘g‘ri ko‘rinadi. Masalan: +998 90 123 45 67", PHONE_KB)
            data["phone"] = phone if phone.startswith("+") else ("+" + phone if phone.isdigit() else phone)
            self.db.set_state(uid, "details", data)
            return self.api.send(uid, "<b>4/4.</b> Buyurtma tafsilotlarini yozing: video mavzusi, "
                                      "g‘oya yoki qo‘shimcha talablar.\nXohlasangiz, bu qadamni "
                                      "o‘tkazib yuborishingiz mumkin.", DETAILS_KB)

        if state == "details":
            if not text:
                return self.api.send(uid, "Iltimos, tafsilotlarni matn ko‘rinishida yozing.", DETAILS_KB)
            data["details"] = "" if text == BTN_SKIP else text[:1500]
            self.db.set_state(uid, "confirm", data)
            self.api.send(uid, "Deyarli tayyor!", {"remove_keyboard": True})
            kb = {"inline_keyboard": [
                [{"text": "✅ Tasdiqlash", "callback_data": "confirm:yes"}],
                [{"text": "✏️ Qaytadan", "callback_data": "confirm:edit"},
                 {"text": "❌ Bekor qilish", "callback_data": "confirm:no"}],
            ]}
            return self.api.send(uid, order_summary(data), kb)

        if state == "confirm":
            return self.api.send(uid, "Iltimos, buyurtmani tasdiqlang yoki bekor qiling 👆")

        self.db.clear_state(uid)
        return self.api.send(uid, "Menyudan kerakli bo‘limni tanlang 👇", MAIN_MENU)

    def finish_order(self, uid, user, data):
        self.db.clear_state(uid)
        order_id = self.db.add_order("bot", data.get("service"), data.get("name"), data.get("phone"),
                                     data.get("details"), uid, user.get("username"))
        self.api.send(uid, f"🎉 Rahmat! Buyurtmangiz <b>№{order_id}</b> qabul qilindi.\n"
                           "Mutaxassisimiz 24 soat ichida siz bilan bog‘lanadi.", MAIN_MENU)
        self.notify_new_order(order_id, "bot", data, user)

    def cancel(self, uid):
        self.db.clear_state(uid)
        self.api.send(uid, "Amal bekor qilindi. Bosh menyu 👇", MAIN_MENU)

    # --- egaga xabarlar
    @staticmethod
    def user_link(user: dict) -> str:
        name = esc(user.get("first_name") or "Mijoz")
        link = f'<a href="tg://user?id={user["id"]}">{name}</a>'
        if user.get("username"):
            link += f" (@{esc(user['username'])})"
        return link

    def notify_owner(self, text):
        owner = self.owner_id()
        if owner is None:
            log.warning("Egasi belgilanmagan: xabar faqat bazaga yozildi. /admin KOD yuboring.")
            return None
        return self.api.send(owner, text)

    def notify_new_order(self, order_id, source, data, user=None):
        src = "Telegram bot" if source == "bot" else "Sayt formasi"
        lines = [f"🔔 <b>Yangi buyurtma №{order_id}</b> ({src})\n",
                 f"🎯 Xizmat: <b>{esc(data.get('service'))}</b>",
                 f"👤 Ism: {esc(data.get('name'))}",
                 f"📱 Telefon: {esc(data.get('phone'))}",
                 f"📝 Tafsilotlar: {esc(data.get('details') or '—')}"]
        if user:
            lines.append(f"💬 Telegram: {self.user_link(user)}")
        lines.append(f"🕒 {now_local().strftime('%d.%m.%Y %H:%M')}")
        return self.notify_owner("\n".join(lines))

    def stats_text(self) -> str:
        s = self.db.stats()
        lines = ["📊 <b>UCHQUN statistikasi</b>\n",
                 f"Jami buyurtmalar: <b>{s['total']}</b>",
                 f"  • Telegram bot orqali: {s['bot']}",
                 f"  • Sayt formasi orqali: {s['sayt']}",
                 f"Bugun: {s['today']}   |   Oxirgi 7 kun: {s['week']}",
                 f"Botdan foydalanuvchilar: <b>{s['users']}</b>"]
        if s["by_service"]:
            lines.append("\n<b>Xizmatlar bo‘yicha:</b>")
            lines.extend(f"  • {esc(name)} — {n}" for name, n in s["by_service"])
        return "\n".join(lines)

    def last_orders_text(self) -> str:
        rows = self.db.last_orders(10)
        if not rows:
            return "Hozircha buyurtmalar yo‘q."
        out = ["🗂 <b>Oxirgi buyurtmalar</b>\n"]
        for r in rows:
            src = "bot" if r["source"] == "bot" else "sayt"
            out.append(f"№{r['id']} · {r['created_at'][:16].replace('T', ' ')} · {src}\n"
                       f"{esc(r['service'])} — {esc(r['name'])}, {esc(r['phone'])}")
        return "\n\n".join(out)

    # --- sayt formasidan kelgan buyurtma
    def handle_web_order(self, payload: dict) -> tuple[bool, str, int | None]:
        if payload.get("website"):  # honeypot: botlar to‘ldiradi
            return True, "ok", None
        service = str(payload.get("service") or "").strip()[:60]
        name = str(payload.get("name") or "").strip()[:60]
        phone = str(payload.get("phone") or "").strip()[:25]
        details = str(payload.get("message") or "").strip()[:1500]
        if service not in ORDER_CHOICES:
            service = service or "Ko‘rsatilmagan"
        if len(name) < 2:
            return False, "Ism noto‘g‘ri", None
        if not PHONE_RE.match(phone):
            return False, "Telefon raqam noto‘g‘ri", None
        data = {"service": service, "name": name, "phone": phone, "details": details}
        order_id = self.db.add_order("sayt", service, name, phone, details)
        self.notify_new_order(order_id, "sayt", data)
        return True, "ok", order_id

    # --- bir martalik sozlash (buyruqlar ro‘yxati, tavsif)
    def setup_profile(self):
        self.api.call("setMyCommands", commands=BOT_COMMANDS)
        self.api.call("setMyDescription", description=BOT_DESCRIPTION)
        self.api.call("setMyShortDescription", short_description=BOT_SHORT_DESCRIPTION)
