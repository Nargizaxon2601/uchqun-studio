"""Polling rejimi: botni o‘z kompyuteringizda sinash uchun.

    cd bot
    pip install -r requirements.txt
    python polling.py

Eslatma: polling ishga tushganda webhook o‘chiriladi. Hostingdagi botga
qaytish uchun hosting ilovasini qayta yuklang (Reload).
"""

import logging
import time

import uchqun_bot as ub

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


def main():
    if not ub.TOKEN:
        raise SystemExit("BOT_TOKEN topilmadi. bot/.env faylini yarating (.env.example'ga qarang).")
    bot = ub.UchqunBot()
    bot.api.call("deleteWebhook")
    bot.setup_profile()
    me = bot.api.call("getMe") or {}
    logging.info("Bot ishga tushdi: @%s (to‘xtatish: Ctrl+C)", me.get("username"))
    offset = None
    while True:
        updates = bot.api.call("getUpdates", _timeout=40, timeout=30, offset=offset,
                               allowed_updates=["message", "callback_query"])
        if updates is None:  # tarmoq xatosi: biroz kutib qayta urinamiz
            time.sleep(3)
            continue
        for upd in updates:
            offset = upd["update_id"] + 1
            bot.handle_update(upd)


if __name__ == "__main__":
    main()
