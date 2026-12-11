#!/bin/bash
# UCHQUN botini PythonAnywhere'da sozlash (bir marta ishga tushiriladi).
# Avval Web bo'limida "Manual configuration" bilan web ilova yarating, keyin:
#   bash ~/uchqun-studio/bot/setup_pythonanywhere.sh
set -e

U="${USER,,}"
REPO="$HOME/uchqun-studio"
WSGI="/var/www/${U}_pythonanywhere_com_wsgi.py"

echo "== UCHQUN bot sozlamasi (foydalanuvchi: $U) =="

if [ -d "$REPO/.git" ]; then
  git -C "$REPO" pull --ff-only
else
  git clone https://github.com/Nargizaxon2601/uchqun-studio.git "$REPO"
fi
cd "$REPO/bot"

if [ -f .env ]; then
  echo ".env allaqachon bor, qayta yozilmaydi (o'zgartirish uchun: nano $REPO/bot/.env)"
else
  read -rsp "Bot tokenini qo'ying (ekranda ko'rinmaydi) va Enter bosing: " TOKEN; echo
  read -rp  "O'zingiz o'ylab topgan maxfiy kod (masalan: uchqun2026): " CODE
  umask 077
  cat > .env <<EOF
BOT_TOKEN=$TOKEN
ADMIN_CODE=$CODE
PUBLIC_URL=https://$U.pythonanywhere.com
EOF
  echo ".env yaratildi."
fi

python3 -m pip install --user -q -r requirements.txt 2>/dev/null || true

if [ ! -f "$WSGI" ]; then
  echo "XATO: $WSGI topilmadi. Avval Web bo'limida web ilova yarating (Manual configuration)."
  exit 1
fi
cat > "$WSGI" <<EOF
import sys
sys.path.insert(0, "$REPO/bot")
from app import app as application  # noqa
EOF
echo "WSGI fayli yozildi. Endi Web bo'limida yashil 'Reload' tugmasini bosing."
echo "Tekshirish: https://$U.pythonanywhere.com  (ok: true chiqishi kerak)"
