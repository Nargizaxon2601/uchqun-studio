"""Botni soxta Telegram API serveri bilan boshidan oxirigacha sinash.

    cd bot && python -m unittest discover -s tests -v
"""

import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CALLS = []


class FakeTelegram(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)) or 0)
        method = self.path.rsplit("/", 1)[-1]
        params = json.loads(body or b"{}")
        CALLS.append((method, params))
        result = True
        if method == "sendMessage":
            result = {"message_id": len(CALLS), "chat": {"id": params["chat_id"]}, "text": params["text"]}
        elif method == "getWebhookInfo":
            result = {"url": ""}
        elif method == "getMe":
            result = {"id": 1, "username": "UchqunStudio_bot"}
        out = json.dumps({"ok": True, "result": result}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *a):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), FakeTelegram)
threading.Thread(target=server.serve_forever, daemon=True).start()

TMP = tempfile.mkdtemp()
os.environ.update({
    "BOT_TOKEN": "123:TEST",
    "ADMIN_CODE": "sirli-kod",
    "PUBLIC_URL": "https://example.pythonanywhere.com",
    "TELEGRAM_API_BASE": f"http://127.0.0.1:{server.server_port}",
    "DB_PATH": os.path.join(TMP, "test.db"),
})
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import app as webapp  # noqa: E402
import uchqun_bot as ub  # noqa: E402

OWNER = {"id": 111, "first_name": "Nargiza", "username": "owner"}
CLIENT = {"id": 222, "first_name": "Aziz", "username": "aziz_cafe"}
_uid = [0]


def msg(user, text=None, contact=None):
    _uid[0] += 1
    m = {"message_id": _uid[0], "from": user, "chat": {"id": user["id"], "type": "private"}}
    if text is not None:
        m["text"] = text
    if contact:
        m["contact"] = contact
    return {"update_id": _uid[0], "message": m}


def cb(user, data):
    _uid[0] += 1
    return {"update_id": _uid[0], "callback_query": {
        "id": str(_uid[0]), "from": user, "data": data,
        "message": {"message_id": 5, "chat": {"id": user["id"]}}}}


class BotFlowTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = webapp.app.test_client()
        cls.headers = {"X-Telegram-Bot-Api-Secret-Token": ub.webhook_secret()}

    def send(self, update):
        CALLS.clear()
        r = self.client.post("/tg/webhook", json=update, headers=self.headers)
        self.assertEqual(r.status_code, 200)
        return [p for m, p in CALLS if m == "sendMessage"]

    def test_0_webhook_registered_on_start(self):
        # setup_webhook() import paytida chaqirilgan bo'lishi kerak (CALLS keyin tozalangan
        # bo'lishi mumkin), shuning uchun qayta chaqirib tekshiramiz
        CALLS.clear()
        webapp.setup_webhook()
        methods = [m for m, _ in CALLS]
        self.assertIn("setWebhook", methods)
        hook = dict(CALLS)["setWebhook"]
        self.assertEqual(hook["url"], "https://example.pythonanywhere.com/tg/webhook")
        self.assertEqual(hook["secret_token"], ub.webhook_secret())
        self.assertIn("setMyCommands", methods)

    def test_1_rejects_without_secret(self):
        r = self.client.post("/tg/webhook", json=msg(CLIENT, "/start"))
        self.assertEqual(r.status_code, 403)

    def test_2_admin_and_menus(self):
        out = self.send(msg(OWNER, "/admin notogri"))
        self.assertIn("noto‘g‘ri", out[0]["text"])
        out = self.send(msg(OWNER, "/admin sirli-kod"))
        self.assertIn("egasi", out[0]["text"])
        self.assertEqual(webapp.bot.owner_id(), 111)

        out = self.send(msg(CLIENT, "/start"))
        self.assertIn("Aziz", out[0]["text"])
        self.assertEqual(out[0]["reply_markup"]["keyboard"][0][0]["text"], ub.BTN_SERVICES)
        out = self.send(msg(CLIENT, ub.BTN_SERVICES))
        for _, name, _ in ub.SERVICES:
            self.assertIn(name, out[0]["text"])
        out = self.send(msg(CLIENT, ub.BTN_PRICES))
        self.assertIn("1 500 000 so‘m", out[0]["text"])
        self.assertIn("shartli", out[0]["text"])
        out = self.send(msg(CLIENT, ub.BTN_PORTFOLIO))
        self.assertTrue(out[0]["reply_markup"]["inline_keyboard"][0][0]["url"].endswith("#portfolio"))
        out = self.send(msg(CLIENT, ub.BTN_CONTACT))
        self.assertIn("Farg‘ona", out[0]["text"])
        # oddiy foydalanuvchi /stats ko'ra olmaydi
        out = self.send(msg(CLIENT, "/stats"))
        self.assertNotIn("statistikasi", out[0]["text"])

    def test_3_full_order_flow(self):
        out = self.send(msg(CLIENT, ub.BTN_ORDER))
        kb = out[-1]["reply_markup"]["inline_keyboard"]
        self.assertEqual(sum(len(r) for r in kb), len(ub.ORDER_CHOICES))
        out = self.send(cb(CLIENT, "svc:2"))  # AI reklama roligi
        self.assertIn("2/4", out[-1]["text"])
        out = self.send(msg(CLIENT, "A"))  # juda qisqa ism
        self.assertIn("2–60", out[0]["text"])
        out = self.send(msg(CLIENT, "Aziz Karimov <b>"))
        self.assertTrue(out[0]["reply_markup"]["keyboard"][0][0]["request_contact"])
        out = self.send(msg(CLIENT, "salom"))  # noto'g'ri raqam
        self.assertIn("noto‘g‘ri", out[0]["text"])
        out = self.send(msg(CLIENT, contact={"phone_number": "998901234567", "user_id": 222}))
        self.assertIn("4/4", out[0]["text"])
        out = self.send(msg(CLIENT, "Kafe uchun 3 ta reels"))
        self.assertIn("Aziz Karimov &lt;b&gt;", out[-1]["text"])  # HTML xavfsiz
        self.assertIn("+998901234567", out[-1]["text"])
        out = self.send(cb(CLIENT, "confirm:yes"))
        to_client = [o for o in out if o["chat_id"] == 222]
        to_owner = [o for o in out if o["chat_id"] == 111]
        self.assertIn("qabul qilindi", to_client[0]["text"])
        self.assertIn("Yangi buyurtma", to_owner[0]["text"])
        self.assertIn("AI reklama roligi", to_owner[0]["text"])
        self.assertIn("Telegram bot", to_owner[0]["text"])
        self.assertEqual(ub.Storage(os.environ["DB_PATH"]).stats()["bot"], 1)

    def test_4_package_shortcut_and_cancel(self):
        self.send(msg(CLIENT, "/start plan_premium"))
        st, data = webapp.bot.db.get_state(222)
        self.assertEqual((st, data["service"]), ("name", "PREMIUM paketi"))
        self.send(msg(CLIENT, "/start svc_3"))  # saytdan: Grafik dizayn
        self.assertEqual(webapp.bot.db.get_state(222)[1]["service"], "Grafik dizayn")
        out = self.send(msg(CLIENT, ub.BTN_CANCEL))
        self.assertIn("bekor", out[0]["text"])
        self.assertIsNone(webapp.bot.db.get_state(222)[0])
        # buyurtma paytida menyu tugmasi bosilsa, holat tozalanadi
        self.send(msg(CLIENT, "/buyurtma"))
        out = self.send(msg(CLIENT, ub.BTN_PRICES))
        self.assertIn("Xizmat paketlari", out[0]["text"])
        self.assertIsNone(webapp.bot.db.get_state(222)[0])

    def test_5_site_form(self):
        site = {"Origin": "https://nargizaxon2601.github.io"}
        CALLS.clear()
        r = self.client.post("/order", headers=site, json={
            "service": "BUSINESS paketi", "name": "Dilnoza", "phone": "+998 91 555 44 33",
            "message": "Do‘kon uchun kontent"})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.get_json()["ok"])
        self.assertEqual(r.headers["Access-Control-Allow-Origin"], site["Origin"])
        owner_msgs = [p for m, p in CALLS if m == "sendMessage" and p["chat_id"] == 111]
        self.assertIn("Sayt formasi", owner_msgs[0]["text"])
        self.assertIn("Dilnoza", owner_msgs[0]["text"])
        # noto'g'ri telefon
        r = self.client.post("/order", headers=site, json={"name": "Ali", "phone": "123"})
        self.assertEqual(r.status_code, 400)
        # begona sayt
        r = self.client.post("/order", headers={"Origin": "https://evil.example"},
                             json={"name": "Ali", "phone": "+998901112233"})
        self.assertEqual(r.status_code, 403)
        # preflight
        r = self.client.open("/order", method="OPTIONS", headers=site)
        self.assertEqual(r.status_code, 204)

    def test_6_stats_for_owner(self):
        out = self.send(msg(OWNER, "/stats"))
        text = out[0]["text"]
        self.assertIn("Jami buyurtmalar: <b>2</b>", text)
        self.assertIn("Telegram bot orqali: 1", text)
        self.assertIn("Sayt formasi orqali: 1", text)
        out = self.send(msg(OWNER, "/oxirgi"))
        self.assertIn("Dilnoza", out[0]["text"])

    def test_7_rate_limit(self):
        site = {"Origin": "https://nargizaxon2601.github.io", "X-Real-IP": "9.9.9.9"}
        codes = [self.client.post("/order", headers=site, json={"name": "Ali", "phone": "1"}).status_code
                 for _ in range(7)]
        self.assertEqual(codes[-1], 429)


if __name__ == "__main__":
    unittest.main()
