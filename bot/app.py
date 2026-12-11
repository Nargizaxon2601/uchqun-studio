"""Webhook rejimi: Flask ilovasi (PythonAnywhere yoki boshqa hosting uchun).

Manzillar:
  POST /tg/webhook  — Telegram yangiliklari (maxfiy sarlavha bilan tekshiriladi)
  POST /order       — saytdagi buyurtma formasi (token saytga chiqmaydi)
  GET  /            — holatni tekshirish
"""

import hmac
import logging
import os

from flask import Flask, jsonify, request

import uchqun_bot as ub

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

app = Flask(__name__)
bot = ub.UchqunBot()

PUBLIC_URL = os.environ.get("PUBLIC_URL", "").rstrip("/")
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in os.environ.get(
    "ALLOWED_ORIGINS",
    "https://nargizaxon2601.github.io,http://localhost:8000,http://127.0.0.1:8000",
).split(",") if o.strip()}


def setup_webhook():
    """Ilova ishga tushganda webhook va bot profilini o‘rnatadi."""
    if not (ub.TOKEN and PUBLIC_URL):
        logging.warning("BOT_TOKEN yoki PUBLIC_URL berilmagan: webhook o‘rnatilmadi.")
        return
    url = PUBLIC_URL + "/tg/webhook"
    info = bot.api.call("getWebhookInfo") or {}
    if info.get("url") != url:
        bot.api.call("setWebhook", url=url, secret_token=ub.webhook_secret(),
                     allowed_updates=["message", "callback_query"], drop_pending_updates=False)
        bot.setup_profile()
        logging.info("Webhook o‘rnatildi: %s", url)


setup_webhook()


@app.get("/")
def health():
    return jsonify(ok=True, bot=ub.BOT_USERNAME, owner_set=bot.owner_id() is not None)


@app.post("/tg/webhook")
def telegram_webhook():
    got = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    if not hmac.compare_digest(got, ub.webhook_secret()):
        return "forbidden", 403
    update = request.get_json(silent=True) or {}
    bot.handle_update(update)
    return "ok"


def _cors(resp):
    origin = request.headers.get("Origin", "").rstrip("/")
    if origin in ALLOWED_ORIGINS:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"
        resp.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return resp


@app.route("/order", methods=["POST", "OPTIONS"])
def web_order():
    if request.method == "OPTIONS":
        return _cors(app.make_response(("", 204)))
    origin = request.headers.get("Origin", "").rstrip("/")
    if origin and origin not in ALLOWED_ORIGINS:
        return _cors(jsonify(ok=False, error="origin")), 403
    ip = (request.headers.get("X-Real-IP") or request.headers.get("X-Forwarded-For", "")
          .split(",")[0].strip() or request.remote_addr or "?")
    if not bot.db.allow_web_hit(ip):
        return _cors(jsonify(ok=False, error="Juda ko‘p so‘rov. Birozdan so‘ng urinib ko‘ring.")), 429
    payload = request.get_json(silent=True) or {}
    ok, msg, order_id = bot.handle_web_order(payload)
    if not ok:
        return _cors(jsonify(ok=False, error=msg)), 400
    return _cors(jsonify(ok=True, id=order_id))
