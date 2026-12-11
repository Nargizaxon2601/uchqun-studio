"""Botni o‘z kompyuteringizda ishga tushirish (polling rejimi).

Windows: start_bot.bat faylini ikki marta bosing.
Boshqa tizimlar:
    cd bot
    pip install -r requirements.txt
    python polling.py

Birinchi ishga tushishda token va maxfiy kod so‘raladi va bot/.env fayliga
yoziladi (bu fayl git'ga qo‘shilmaydi). Bot kompyuter yoqiq va dastur ochiq
turgan paytda ishlaydi. To‘xtatish: Ctrl+C yoki oynani yopish.
"""

import logging
import os
import re
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(BASE_DIR, ".env")


def first_run_setup():
    """.env bo‘lmasa, token va kodni so‘rab, faylni yaratadi."""
    if os.path.exists(ENV_PATH) or os.environ.get("BOT_TOKEN"):
        return
    print("=== UCHQUN bot: birinchi sozlash ===")
    print("BotFather bergan tokenni qo‘ying (Ctrl+V yoki sichqonchaning o‘ng tugmasi), keyin Enter bosing.")
    while True:
        token = input("Token: ").strip()
        if re.fullmatch(r"\d+:[\w-]{30,}", token):
            break
        print("Token noto‘g‘ri ko‘rinadi, qaytadan qo‘ying.")
    code = ""
    while len(code) < 4:
        code = input("O‘zingiz o‘ylab topgan maxfiy kod (kamida 4 belgi): ").strip()
    with open(ENV_PATH, "w", encoding="utf-8") as f:
        f.write(f"BOT_TOKEN={token}\nADMIN_CODE={code}\n")
    print(f"Saqlandi: {ENV_PATH}\n")


def main():
    first_run_setup()
    import uchqun_bot as ub  # .env yaratilgandan keyin yuklanadi

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    if not ub.TOKEN:
        raise SystemExit("BOT_TOKEN topilmadi. bot/.env faylini o‘chirib, qaytadan ishga tushiring.")
    bot = ub.UchqunBot()
    me = bot.api.call("getMe")
    if not me:
        raise SystemExit("Telegram'ga ulanib bo‘lmadi yoki token noto‘g‘ri. Internetni tekshiring; "
                         "token o‘zgargan bo‘lsa, bot/.env faylini o‘chirib, qaytadan ishga tushiring.")
    bot.api.call("deleteWebhook")
    bot.setup_profile()
    print(f"\nBot ishlayapti: https://t.me/{me.get('username')}")
    if bot.owner_id() is None:
        print(f"Buyurtmalar sizga kelishi uchun botga yozing:  /admin {ub.ADMIN_CODE}")
    print("To‘xtatish: Ctrl+C yoki oynani yoping.\n")

    offset = None
    while True:
        updates = bot.api.call("getUpdates", _timeout=40, timeout=30, offset=offset,
                               allowed_updates=["message", "callback_query"])
        if updates is None:  # tarmoq xatosi: biroz kutib qayta urinamiz
            time.sleep(3)
            continue
        for upd in updates:
            offset = upd["update_id"] + 1
            user = (upd.get("message") or upd.get("callback_query") or {}).get("from", {})
            logging.info("Yangi xabar: %s", user.get("first_name", "?"))
            bot.handle_update(upd)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nBot to‘xtatildi.")
