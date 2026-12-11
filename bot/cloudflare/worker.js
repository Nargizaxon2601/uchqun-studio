/**
 * UCHQUN — Raqamli ijod studiyasi: Telegram bot va sayt serveri.
 * Cloudflare Workers (bepul) + D1 (SQLite) bazasida 24/7 ishlaydi.
 *
 * Bu faylni Cloudflare panelidagi muharrirga to'liq nusxalab qo'yish kifoya.
 * Sozlamalar (Settings → Variables and Secrets):
 *   BOT_TOKEN  — BotFather bergan token (Secret)
 *   ADMIN_CODE — o'zingiz o'ylab topgan maxfiy kod (Secret)
 * Bog'lanish (Bindings): D1 baza, nomi DB.
 *
 * Manzillar:
 *   GET  /setup?code=KOD     — webhook va bot profilini o'rnatadi (kod yangilanganda qayta oching)
 *   POST /tg                 — Telegram yangiliklari (maxfiy sarlavha bilan)
 *   POST /order              — saytdagi buyurtma formasi
 *   GET  /status?id=N&phone=XXXX — buyurtma holati (telefonning oxirgi 4 raqami bilan)
 *   GET  /reviews            — tasdiqlangan mijoz fikrlari
 *   /admin/api/*             — admin panel (X-Admin-Code sarlavhasi bilan)
 *   GET  /                   — holat
 */

const SITE_URL = "https://nargizaxon2601.github.io/uchqun-studio/";
const BOT_USERNAME = "UchqunStudio_bot";
const LANGS = ["uz", "ru", "en"];

// Buyurtma uchun tanlovlar: bazada o'zbekcha nom saqlanadi (sayt formasi bilan bir xil)
const ORDER_CHOICES = [
  "Reels video", "Mini-serial", "AI reklama roligi", "Grafik dizayn",
  "Virtual qahramon", "Kontent reja", "START paketi", "BUSINESS paketi", "PREMIUM paketi",
];
const PACKAGE_PRICES = { "START paketi": 300000, "BUSINESS paketi": 900000, "PREMIUM paketi": 1500000 };
const STATUSES = ["new", "progress", "done", "cancelled"];
const MAX_PRICE = 100000000;

// ------------------------------------------------------------------ matnlar (3 til)
const CHOICE_NAMES = {
  uz: ORDER_CHOICES,
  ru: ["Reels-видео", "Мини-сериал", "AI-рекламный ролик", "Графический дизайн",
    "Виртуальный герой", "Контент-план", "Пакет START", "Пакет BUSINESS", "Пакет PREMIUM"],
  en: ["Reels video", "Mini-series", "AI ad video", "Graphic design",
    "Virtual character", "Content plan", "START package", "BUSINESS package", "PREMIUM package"],
};

const SERVICES = {
  uz: [
    ["🎬", "Reels videolar", "Instagram uchun qisqa va jozibali videolar"],
    ["🎞", "Mini-seriallar", "Qisqa hikoyali seriallar (3–5 qism)"],
    ["🤖", "AI reklama roliklari", "Sun’iy intellekt yordamida kreativ reklamalar"],
    ["🎨", "Grafik dizayn", "Logotip, banner va reklama maketlari"],
    ["🧑‍🎤", "Virtual qahramonlar", "Brend uchun AI obrazlar va boshlovchilar"],
    ["🗓", "Kontent reja", "Instagram uchun haftalik va oylik kontent rejalar"],
  ],
  ru: [
    ["🎬", "Reels-видео", "Короткие и яркие видео для Instagram"],
    ["🎞", "Мини-сериалы", "Короткие сериалы с сюжетом (3–5 серий)"],
    ["🤖", "AI-рекламные ролики", "Креативная реклама с помощью искусственного интеллекта"],
    ["🎨", "Графический дизайн", "Логотипы, баннеры и рекламные макеты"],
    ["🧑‍🎤", "Виртуальные герои", "AI-образы и ведущие для бренда"],
    ["🗓", "Контент-план", "Недельные и месячные контент-планы для Instagram"],
  ],
  en: [
    ["🎬", "Reels videos", "Short, eye-catching videos for Instagram"],
    ["🎞", "Mini-series", "Short story-driven series (3–5 episodes)"],
    ["🤖", "AI ad videos", "Creative ads made with artificial intelligence"],
    ["🎨", "Graphic design", "Logos, banners and ad layouts"],
    ["🧑‍🎤", "Virtual characters", "AI characters and presenters for your brand"],
    ["🗓", "Content plan", "Weekly and monthly content plans for Instagram"],
  ],
};

const PACKAGES = {
  uz: [
    ["START", "300 000 so‘m", ["1 ta Reels video", "2 ta reklama dizayni", "Oddiy kontent g‘oyasi"]],
    ["BUSINESS", "900 000 so‘m", ["3 ta Reels video", "5 ta reklama dizayni", "1 ta reklama ssenariysi", "Kontent reja"]],
    ["PREMIUM", "1 500 000 so‘m", ["5 ta Reels video", "1 ta 3 qismli mini-serial", "5 ta reklama dizayni", "Kontent strategiyasi"]],
  ],
  ru: [
    ["START", "300 000 сум", ["1 Reels-видео", "2 рекламных дизайна", "Простая контент-идея"]],
    ["BUSINESS", "900 000 сум", ["3 Reels-видео", "5 рекламных дизайнов", "1 рекламный сценарий", "Контент-план"]],
    ["PREMIUM", "1 500 000 сум", ["5 Reels-видео", "1 мини-сериал из 3 серий", "5 рекламных дизайнов", "Контент-стратегия"]],
  ],
  en: [
    ["START", "300,000 UZS", ["1 Reels video", "2 ad designs", "Basic content idea"]],
    ["BUSINESS", "900,000 UZS", ["3 Reels videos", "5 ad designs", "1 ad script", "Content plan"]],
    ["PREMIUM", "1,500,000 UZS", ["5 Reels videos", "1 three-episode mini-series", "5 ad designs", "Content strategy"]],
  ],
};

const T = {
  uz: {
    b_services: "🎬 Xizmatlar", b_prices: "💰 Narxlar", b_portfolio: "🖼 Portfolio",
    b_order: "📝 Buyurtma berish", b_track: "📦 Buyurtma holati", b_contact: "📞 Aloqa", b_lang: "🌐 Til",
    b_cancel: "❌ Bekor qilish", b_skip: "➡️ O‘tkazib yuborish", b_phone: "📱 Raqamni yuborish",
    placeholder: "Bo‘limni tanlang",
    welcome: (n) => `Assalomu alaykum, <b>${n || "hurmatli mijoz"}</b>! 👋\n\n<b>UCHQUN — raqamli ijod studiyasi</b> botiga xush kelibsiz.\nBiz kichik bizneslar uchun sun’iy intellekt yordamida Reels videolar, mini-seriallar, reklama roliklari va dizaynlar tayyorlaymiz.\n\nQuyidagi menyudan kerakli bo‘limni tanlang 👇`,
    services_title: "Bizning xizmatlarimiz", services_hint: "Buyurtma berish uchun «📝 Buyurtma berish» tugmasini bosing.",
    prices_title: "Xizmat paketlari", popular: "⭐ Ommabop",
    prices_note: "* Narxlar shartli hisob asosidagi namunaviy narxlar. Yakuniy narx loyiha hajmiga qarab kelishiladi.",
    choose: (p) => `${p} tanlash`,
    portfolio: "<b>Portfolio</b>\n\nReels, mini-serial, reklama va dizayn bo‘yicha namunaviy ishlarimiz saytimizda 👇",
    portfolio_btn: "🖼 Portfolioni ko‘rish", serial_btn: "🎞 Mini-seriallar", site_btn: "🌐 Saytga o‘tish",
    contact: `<b>Biz bilan bog‘laning</b>\n\n💬 Telegram: @${BOT_USERNAME}\n🌐 Sayt: ${SITE_URL}\n📍 Manzil: Farg‘ona shahri\n⏱ Javob muddati: 24 soat ichida\n\nSavolingizni shu yerga yozib qoldirishingiz mumkin, yoki «📝 Buyurtma berish» orqali ariza yuboring.`,
    order_title: "📝 <b>Buyurtma berish</b>", order_intro: "Istalgan paytda «❌ Bekor qilish» tugmasi bilan to‘xtatishingiz mumkin.",
    service_label: "🎯 Xizmat", q_service: "<b>1/4.</b> Qaysi xizmat kerak?", q_service_again: "Iltimos, yuqoridagi tugmalardan xizmat turini tanlang 👆",
    q_name: "<b>2/4.</b> Ism va familiyangizni yozing:", bad_name: "Ism 2–60 belgidan iborat bo‘lsin. Qaytadan yozing:",
    q_phone: "<b>3/4.</b> Telefon raqamingizni yuboring.\nPastdagi «📱 Raqamni yuborish» tugmasini bosing yoki raqamni yozing (masalan: +998 90 123 45 67).",
    own_phone: "Iltimos, o‘zingizning raqamingizni yuboring.", bad_phone: "Raqam noto‘g‘ri ko‘rinadi. Masalan: +998 90 123 45 67",
    q_details: "<b>4/4.</b> Buyurtma tafsilotlarini yozing: video mavzusi, g‘oya yoki qo‘shimcha talablar.\nXohlasangiz, bu qadamni o‘tkazib yuborishingiz mumkin.",
    details_text: "Iltimos, tafsilotlarni matn ko‘rinishida yozing.", almost: "Deyarli tayyor!",
    summary: (d) => `<b>Buyurtmangizni tekshiring:</b>\n\n🎯 Xizmat: <b>${d.service}</b>\n👤 Ism: ${d.name}\n📱 Telefon: ${d.phone}\n📝 Tafsilotlar: ${d.details}\n\nHammasi to‘g‘rimi?`,
    confirm: "✅ Tasdiqlash", redo: "✏️ Qaytadan", confirmed: "✅ Tasdiqlandi", redoing: "✏️ Buyurtma qaytadan to‘ldirilmoqda",
    cancelled_order: "❌ Buyurtma bekor qilindi", please_confirm: "Iltimos, buyurtmani tasdiqlang yoki bekor qiling 👆",
    accepted: (id) => `🎉 Rahmat! Buyurtmangiz <b>№${id}</b> qabul qilindi.\nMutaxassisimiz 24 soat ichida siz bilan bog‘lanadi.\n\nHolatini «📦 Buyurtma holati» tugmasi yoki saytdagi «Buyurtma holati» bo‘limi orqali kuzatishingiz mumkin.`,
    cancel_done: "Amal bekor qilindi. Bosh menyu 👇", menu_hint: "Menyudan kerakli bo‘limni tanlang 👇",
    no_cmd: "Bunday buyruq yo‘q. Menyudan kerakli bo‘limni tanlang 👇", stale: "Bu tugma eskirgan. Menyudan qaytadan tanlang 👇",
    question_sent: "Rahmat! Xabaringiz studiyaga yetkazildi, tez orada javob beramiz.\nBuyurtma berish uchun «📝 Buyurtma berish» tugmasini bosing.",
    track_title: "📦 <b>Buyurtmalaringiz</b>", track_none: "Sizda hali buyurtma yo‘q. «📝 Buyurtma berish» tugmasini bosing.",
    track_not_found: "Bunday raqamli buyurtmangiz topilmadi.",
    st_new: "🟡 Qabul qilindi", st_progress: "🔵 Ishlanmoqda", st_done: "🟢 Tayyor", st_cancelled: "⚪ Bekor qilindi",
    status_changed: (id, s) => `🔔 Buyurtmangiz <b>№${id}</b> holati o‘zgardi: <b>${s}</b>`,
    review_ask: (id) => `Buyurtma <b>№${id}</b> bo‘yicha ishimizni baholang. Fikringiz biz uchun muhim! ⭐`,
    review_text: (r) => `Bahoyingiz: ${"⭐".repeat(r)}\n\nEndi qisqacha fikringizni yozing (yoki «➡️ O‘tkazib yuborish» tugmasini bosing):`,
    review_thanks: "Rahmat! Fikringiz qabul qilindi. Tekshiruvdan so‘ng saytimizda e’lon qilinadi. 🙏",
    review_done_already: "Bu buyurtma uchun fikr allaqachon qoldirilgan. Rahmat!",
    lang_choose: "Tilni tanlang / Выберите язык / Choose language:", lang_set: "✅ Til o‘zgartirildi: O‘zbekcha",
    admin_ok: "✅ Siz bot egasi sifatida belgilandingiz.\nEndi barcha buyurtmalar shu chatga keladi.\n\nBuyruqlar: /stats — statistika, /oxirgi — oxirgi buyurtmalar.\nBuyurtma xabaridagi tugmalar orqali holatni o‘zgartirishingiz mumkin.",
    admin_bad: "Kod noto‘g‘ri.", your_id: (id) => `Sizning Telegram ID raqamingiz: <code>${id}</code>`,
  },
  ru: {
    b_services: "🎬 Услуги", b_prices: "💰 Цены", b_portfolio: "🖼 Портфолио",
    b_order: "📝 Оформить заказ", b_track: "📦 Статус заказа", b_contact: "📞 Контакты", b_lang: "🌐 Язык",
    b_cancel: "❌ Отмена", b_skip: "➡️ Пропустить", b_phone: "📱 Отправить номер",
    placeholder: "Выберите раздел",
    welcome: (n) => `Здравствуйте, <b>${n || "уважаемый клиент"}</b>! 👋\n\nДобро пожаловать в бот <b>UCHQUN — студии цифрового творчества</b>.\nМы создаём для малого бизнеса Reels-видео, мини-сериалы, рекламные ролики и дизайн с помощью искусственного интеллекта.\n\nВыберите нужный раздел в меню ниже 👇`,
    services_title: "Наши услуги", services_hint: "Чтобы оформить заказ, нажмите «📝 Оформить заказ».",
    prices_title: "Пакеты услуг", popular: "⭐ Популярный",
    prices_note: "* Цены примерные, рассчитаны условно. Итоговая стоимость согласуется в зависимости от объёма проекта.",
    choose: (p) => `Выбрать ${p}`,
    portfolio: "<b>Портфолио</b>\n\nПримеры наших работ — Reels, мини-сериалы, реклама и дизайн — на нашем сайте 👇",
    portfolio_btn: "🖼 Смотреть портфолио", serial_btn: "🎞 Мини-сериалы", site_btn: "🌐 Перейти на сайт",
    contact: `<b>Свяжитесь с нами</b>\n\n💬 Telegram: @${BOT_USERNAME}\n🌐 Сайт: ${SITE_URL}\n📍 Адрес: г. Фергана\n⏱ Ответим в течение 24 часов\n\nВы можете написать свой вопрос прямо сюда или оставить заявку через «📝 Оформить заказ».`,
    order_title: "📝 <b>Оформление заказа</b>", order_intro: "Остановить можно в любой момент кнопкой «❌ Отмена».",
    service_label: "🎯 Услуга", q_service: "<b>1/4.</b> Какая услуга вам нужна?", q_service_again: "Пожалуйста, выберите услугу кнопками выше 👆",
    q_name: "<b>2/4.</b> Напишите ваше имя и фамилию:", bad_name: "Имя должно содержать 2–60 символов. Напишите ещё раз:",
    q_phone: "<b>3/4.</b> Отправьте номер телефона.\nНажмите кнопку «📱 Отправить номер» ниже или напишите номер (например: +998 90 123 45 67).",
    own_phone: "Пожалуйста, отправьте свой номер.", bad_phone: "Номер выглядит неверно. Например: +998 90 123 45 67",
    q_details: "<b>4/4.</b> Опишите заказ: тема видео, идея или дополнительные пожелания.\nЭтот шаг можно пропустить.",
    details_text: "Пожалуйста, опишите заказ текстом.", almost: "Почти готово!",
    summary: (d) => `<b>Проверьте заказ:</b>\n\n🎯 Услуга: <b>${d.service}</b>\n👤 Имя: ${d.name}\n📱 Телефон: ${d.phone}\n📝 Детали: ${d.details}\n\nВсё верно?`,
    confirm: "✅ Подтвердить", redo: "✏️ Заново", confirmed: "✅ Подтверждено", redoing: "✏️ Заполняем заказ заново",
    cancelled_order: "❌ Заказ отменён", please_confirm: "Пожалуйста, подтвердите или отмените заказ 👆",
    accepted: (id) => `🎉 Спасибо! Ваш заказ <b>№${id}</b> принят.\nНаш специалист свяжется с вами в течение 24 часов.\n\nСледить за статусом можно кнопкой «📦 Статус заказа» или в разделе «Статус заказа» на сайте.`,
    cancel_done: "Действие отменено. Главное меню 👇", menu_hint: "Выберите нужный раздел в меню 👇",
    no_cmd: "Такой команды нет. Выберите раздел в меню 👇", stale: "Эта кнопка устарела. Выберите раздел в меню заново 👇",
    question_sent: "Спасибо! Ваше сообщение передано студии, скоро ответим.\nЧтобы оформить заказ, нажмите «📝 Оформить заказ».",
    track_title: "📦 <b>Ваши заказы</b>", track_none: "У вас пока нет заказов. Нажмите «📝 Оформить заказ».",
    track_not_found: "Заказ с таким номером не найден.",
    st_new: "🟡 Принят", st_progress: "🔵 В работе", st_done: "🟢 Готов", st_cancelled: "⚪ Отменён",
    status_changed: (id, s) => `🔔 Статус вашего заказа <b>№${id}</b> изменился: <b>${s}</b>`,
    review_ask: (id) => `Оцените, пожалуйста, нашу работу по заказу <b>№${id}</b>. Нам важно ваше мнение! ⭐`,
    review_text: (r) => `Ваша оценка: ${"⭐".repeat(r)}\n\nТеперь коротко напишите отзыв (или нажмите «➡️ Пропустить»):`,
    review_thanks: "Спасибо! Ваш отзыв принят. После проверки он появится на нашем сайте. 🙏",
    review_done_already: "Отзыв по этому заказу уже оставлен. Спасибо!",
    lang_choose: "Tilni tanlang / Выберите язык / Choose language:", lang_set: "✅ Язык изменён: Русский",
    admin_ok: "✅ Вы назначены владельцем бота.", admin_bad: "Неверный код.",
    your_id: (id) => `Ваш Telegram ID: <code>${id}</code>`,
  },
  en: {
    b_services: "🎬 Services", b_prices: "💰 Prices", b_portfolio: "🖼 Portfolio",
    b_order: "📝 Place an order", b_track: "📦 Order status", b_contact: "📞 Contact", b_lang: "🌐 Language",
    b_cancel: "❌ Cancel", b_skip: "➡️ Skip", b_phone: "📱 Share my number",
    placeholder: "Choose a section",
    welcome: (n) => `Hello, <b>${n || "dear customer"}</b>! 👋\n\nWelcome to the <b>UCHQUN digital creative studio</b> bot.\nWe make Reels videos, mini-series, ad videos and designs for small businesses with the help of artificial intelligence.\n\nChoose a section from the menu below 👇`,
    services_title: "Our services", services_hint: "To place an order, tap «📝 Place an order».",
    prices_title: "Service packages", popular: "⭐ Popular",
    prices_note: "* Sample prices based on an estimate. The final price depends on the project scope.",
    choose: (p) => `Choose ${p}`,
    portfolio: "<b>Portfolio</b>\n\nSample Reels, mini-series, ads and designs are on our website 👇",
    portfolio_btn: "🖼 View portfolio", serial_btn: "🎞 Mini-series", site_btn: "🌐 Open website",
    contact: `<b>Contact us</b>\n\n💬 Telegram: @${BOT_USERNAME}\n🌐 Website: ${SITE_URL}\n📍 Location: Fergana city\n⏱ We reply within 24 hours\n\nYou can write your question right here or send a request via «📝 Place an order».`,
    order_title: "📝 <b>New order</b>", order_intro: "You can stop at any time with the «❌ Cancel» button.",
    service_label: "🎯 Service", q_service: "<b>1/4.</b> Which service do you need?", q_service_again: "Please choose a service with the buttons above 👆",
    q_name: "<b>2/4.</b> Type your full name:", bad_name: "The name should be 2–60 characters. Please try again:",
    q_phone: "<b>3/4.</b> Send your phone number.\nTap «📱 Share my number» below or type it (e.g. +998 90 123 45 67).",
    own_phone: "Please send your own number.", bad_phone: "That number doesn’t look right. Example: +998 90 123 45 67",
    q_details: "<b>4/4.</b> Describe the order: video topic, idea or extra requirements.\nYou can skip this step.",
    details_text: "Please describe the order as text.", almost: "Almost done!",
    summary: (d) => `<b>Please check your order:</b>\n\n🎯 Service: <b>${d.service}</b>\n👤 Name: ${d.name}\n📱 Phone: ${d.phone}\n📝 Details: ${d.details}\n\nIs everything correct?`,
    confirm: "✅ Confirm", redo: "✏️ Start over", confirmed: "✅ Confirmed", redoing: "✏️ Filling in the order again",
    cancelled_order: "❌ Order cancelled", please_confirm: "Please confirm or cancel the order 👆",
    accepted: (id) => `🎉 Thank you! Your order <b>#${id}</b> has been received.\nOur specialist will contact you within 24 hours.\n\nTrack its status with «📦 Order status» or in the “Order status” section of our website.`,
    cancel_done: "Cancelled. Main menu 👇", menu_hint: "Choose a section from the menu 👇",
    no_cmd: "Unknown command. Choose a section from the menu 👇", stale: "This button is out of date. Please choose again from the menu 👇",
    question_sent: "Thank you! Your message has been passed to the studio, we’ll reply soon.\nTo place an order, tap «📝 Place an order».",
    track_title: "📦 <b>Your orders</b>", track_none: "You have no orders yet. Tap «📝 Place an order».",
    track_not_found: "No order with that number was found.",
    st_new: "🟡 Received", st_progress: "🔵 In progress", st_done: "🟢 Ready", st_cancelled: "⚪ Cancelled",
    status_changed: (id, s) => `🔔 The status of your order <b>#${id}</b> has changed: <b>${s}</b>`,
    review_ask: (id) => `Please rate our work on order <b>#${id}</b>. Your feedback matters to us! ⭐`,
    review_text: (r) => `Your rating: ${"⭐".repeat(r)}\n\nNow write a short review (or tap «➡️ Skip»):`,
    review_thanks: "Thank you! Your review has been received and will appear on our website after moderation. 🙏",
    review_done_already: "A review for this order has already been left. Thank you!",
    lang_choose: "Tilni tanlang / Выберите язык / Choose language:", lang_set: "✅ Language changed: English",
    admin_ok: "✅ You are now the bot owner.", admin_bad: "Wrong code.",
    your_id: (id) => `Your Telegram ID: <code>${id}</code>`,
  },
};

const STATUS_UZ = { new: "Qabul qilindi", progress: "Ishlanmoqda", done: "Tayyor", cancelled: "Bekor qilindi" };

const BOT_COMMANDS = {
  uz: [["start", "Bosh menyu"], ["buyurtma", "Buyurtma berish"], ["holat", "Buyurtma holati"], ["narxlar", "Xizmat paketlari"], ["til", "Tilni o‘zgartirish"], ["bekor", "Joriy amalni bekor qilish"]],
  ru: [["start", "Главное меню"], ["buyurtma", "Оформить заказ"], ["holat", "Статус заказа"], ["narxlar", "Пакеты услуг"], ["til", "Сменить язык"], ["bekor", "Отменить действие"]],
  en: [["start", "Main menu"], ["buyurtma", "Place an order"], ["holat", "Order status"], ["narxlar", "Service packages"], ["til", "Change language"], ["bekor", "Cancel current action"]],
};
const BOT_DESCRIPTION =
  "UCHQUN — raqamli ijod studiyasi.\nKichik bizneslar uchun Reels videolar, mini-seriallar, AI reklama roliklari, grafik dizayn va kontent rejalar.\n\n" +
  "UCHQUN — студия цифрового творчества. UCHQUN — a digital creative studio.";
const BOT_SHORT_DESCRIPTION = "Reels, mini-serial, AI reklama va dizayn. Buyurtma va holatini kuzatish shu yerda.";

const PHONE_RE = /^\+?[\d\s()-]{9,20}$/;
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const nowLocal = () => new Date(Date.now() + 5 * 3600 * 1000); // Toshkent vaqti (UTC+5)
const isoLocal = (d = nowLocal()) => d.toISOString().slice(0, 19);
const fmtDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)} ${iso.slice(11, 16)}`;
const money = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const digits = (s) => String(s || "").replace(/\D/g, "");

// Har qanday tildagi menyu tugmasi -> amal
const BUTTON_ACTIONS = {};
for (const lang of LANGS) {
  for (const k of ["services", "prices", "portfolio", "order", "track", "contact", "lang"]) BUTTON_ACTIONS[T[lang]["b_" + k]] = k;
}
const isCancel = (text) => LANGS.some((l) => T[l].b_cancel === text);
const isSkip = (text) => LANGS.some((l) => T[l].b_skip === text);

function mainMenu(lang) {
  const t = T[lang];
  return {
    keyboard: [
      [{ text: t.b_services }, { text: t.b_prices }],
      [{ text: t.b_portfolio }, { text: t.b_order }],
      [{ text: t.b_track }, { text: t.b_contact }],
      [{ text: t.b_lang }],
    ],
    resize_keyboard: true, is_persistent: true, input_field_placeholder: t.placeholder,
  };
}
const cancelKb = (lang) => ({ keyboard: [[{ text: T[lang].b_cancel }]], resize_keyboard: true });
const phoneKb = (lang) => ({
  keyboard: [[{ text: T[lang].b_phone, request_contact: true }], [{ text: T[lang].b_cancel }]],
  resize_keyboard: true, one_time_keyboard: true,
});
const skipKb = (lang) => ({ keyboard: [[{ text: T[lang].b_skip }], [{ text: T[lang].b_cancel }]], resize_keyboard: true });
const LANG_KB = { inline_keyboard: [[
  { text: "🇺🇿 O‘zbekcha", callback_data: "lang:uz" },
  { text: "🇷🇺 Русский", callback_data: "lang:ru" },
  { text: "🇬🇧 English", callback_data: "lang:en" },
]] };

const choiceName = (service, lang) => {
  const i = ORDER_CHOICES.indexOf(service);
  return i >= 0 ? CHOICE_NAMES[lang][i] : service;
};
const statusLabel = (st, lang) => T[lang]["st_" + st] || st;

async function webhookSecret(token) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("uchqun-webhook:" + token));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

function safeEqual(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || !b || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// ------------------------------------------------------------------ Telegram API
function telegramApi(token, base = "https://api.telegram.org", fetchFn = fetch) {
  const url = `${base}/bot${token}/`;
  const call = async (method, params = {}) => {
    try {
      const r = await fetchFn(url + method, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params),
      });
      const data = await r.json();
      if (!data.ok) {
        console.error(`Telegram ${method} rad etdi: ${data.description}`);
        return null;
      }
      return data.result;
    } catch (e) {
      console.error(`Telegram ${method} xatosi: ${e.name}`);
      return null;
    }
  };
  const send = (chatId, text, markup) => call("sendMessage", {
    chat_id: chatId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true },
    ...(markup ? { reply_markup: markup } : {}),
  });
  return { call, send };
}

// ------------------------------------------------------------------ bot
class UchqunBot {
  constructor({ api, store, adminCode }) {
    this.api = api;
    this.db = store;
    this.adminCode = adminCode || "";
  }

  async ownerId() {
    const v = await this.db.getSetting("owner_id");
    return v ? Number(v) : null;
  }

  async handleUpdate(update) {
    try {
      if (update.message) await this.onMessage(update.message);
      else if (update.callback_query) await this.onCallback(update.callback_query);
    } catch (e) {
      console.error("Update'ni qayta ishlashda xato", e);
    }
  }

  async onMessage(msg) {
    const user = msg.from;
    if (!user || msg.chat?.type !== "private") return;
    const uid = user.id;
    const lang = await this.db.touchUser(user);
    const t = T[lang];
    const text = (msg.text || "").trim();

    if (text.startsWith("/")) {
      const sp = text.indexOf(" ");
      const cmd = (sp < 0 ? text : text.slice(0, sp)).split("@")[0].toLowerCase();
      const arg = sp < 0 ? "" : text.slice(sp + 1).trim();
      if (!(await this.onCommand(uid, user, lang, cmd, arg))) await this.api.send(uid, t.no_cmd, mainMenu(lang));
      return;
    }
    if (isCancel(text)) return this.cancel(uid, lang);

    let { state, data } = await this.db.getState(uid);
    const action = BUTTON_ACTIONS[text];
    if (state && action) {
      await this.db.clearState(uid);
      state = null;
    }
    if (state) return this.onStep(uid, user, lang, state, data, msg, text);

    switch (action) {
      case "services": {
        const lines = [`<b>${t.services_title}</b>\n`];
        for (const [icon, name, desc] of SERVICES[lang]) lines.push(`${icon} <b>${name}</b>\n${desc}\n`);
        lines.push(t.services_hint);
        return this.api.send(uid, lines.join("\n"), { inline_keyboard: [[{ text: t.b_order, callback_data: "order" }]] });
      }
      case "prices": return this.showPrices(uid, lang);
      case "portfolio":
        return this.api.send(uid, t.portfolio, { inline_keyboard: [
          [{ text: t.portfolio_btn, url: SITE_URL + "#portfolio" }],
          [{ text: t.serial_btn, url: SITE_URL + "#mini-seriallar" }],
        ] });
      case "order": return this.startOrder(uid, lang);
      case "track": return this.showOrders(uid, lang);
      case "contact": return this.api.send(uid, t.contact, { inline_keyboard: [[{ text: t.site_btn, url: SITE_URL }]] });
      case "lang": return this.api.send(uid, t.lang_choose, LANG_KB);
    }

    // Boshqa matn: savol sifatida egaga yuboriladi
    const owner = await this.ownerId();
    if (text && uid !== owner) {
      await this.notifyOwner(`💬 <b>Yangi savol</b>\n\n👤 ${userLink(user)}\n📝 ${esc(text.slice(0, 1500))}`);
      return this.api.send(uid, t.question_sent, mainMenu(lang));
    }
    return this.api.send(uid, t.menu_hint, mainMenu(lang));
  }

  async onCommand(uid, user, lang, cmd, arg) {
    const t = T[lang];
    if (cmd === "/start") {
      await this.db.clearState(uid);
      await this.api.send(uid, t.welcome(esc(user.first_name)), mainMenu(lang));
      if (arg === "order") await this.startOrder(uid, lang);
      else if (arg === "track") await this.showOrders(uid, lang);
      else if (/^svc_\d+$/.test(arg) && Number(arg.slice(4)) < ORDER_CHOICES.length) {
        await this.startOrder(uid, lang, ORDER_CHOICES[Number(arg.slice(4))]);
      } else if (arg.startsWith("plan_")) {
        const plan = arg.slice(5).toUpperCase() + " paketi";
        if (PACKAGE_PRICES[plan]) await this.startOrder(uid, lang, plan);
      }
      return true;
    }
    if (cmd === "/buyurtma" || cmd === "/order") {
      await this.db.clearState(uid);
      await this.startOrder(uid, lang);
      return true;
    }
    if (cmd === "/holat" || cmd === "/status") {
      if (/^\d+$/.test(arg)) {
        const o = await this.db.getOrder(Number(arg));
        if (!o || o.user_id !== uid) await this.api.send(uid, t.track_not_found);
        else await this.api.send(uid, this.orderLine(o, lang));
      } else await this.showOrders(uid, lang);
      return true;
    }
    if (cmd === "/narxlar" || cmd === "/prices") {
      await this.showPrices(uid, lang);
      return true;
    }
    if (cmd === "/til" || cmd === "/lang" || cmd === "/language") {
      await this.api.send(uid, t.lang_choose, LANG_KB);
      return true;
    }
    if (cmd === "/bekor" || cmd === "/cancel") {
      await this.cancel(uid, lang);
      return true;
    }
    if (cmd === "/admin") {
      if (this.adminCode && safeEqual(arg, this.adminCode)) {
        await this.db.setSetting("owner_id", String(uid));
        await this.api.send(uid, T.uz.admin_ok, mainMenu(lang));
      } else await this.api.send(uid, t.admin_bad);
      return true;
    }
    const isOwner = uid === (await this.ownerId());
    if (cmd === "/stats" && isOwner) {
      await this.api.send(uid, await this.statsText());
      return true;
    }
    if ((cmd === "/oxirgi" || cmd === "/orders") && isOwner) {
      await this.api.send(uid, await this.lastOrdersText());
      return true;
    }
    if (cmd === "/id") {
      await this.api.send(uid, t.your_id(uid));
      return true;
    }
    return false;
  }

  async onCallback(cq) {
    const user = cq.from || {};
    const uid = user.id;
    const data = cq.data || "";
    await this.api.call("answerCallbackQuery", { callback_query_id: cq.id });
    if (!uid) return;
    let lang = await this.db.getLang(uid);
    const { state, data: sdata } = await this.db.getState(uid);

    if (data.startsWith("lang:") && LANGS.includes(data.slice(5))) {
      lang = data.slice(5);
      await this.db.setLang(uid, lang);
      await this.editDone(cq, T[lang].lang_set);
      return this.api.send(uid, T[lang].menu_hint, mainMenu(lang));
    }
    if (data === "order") {
      await this.db.clearState(uid);
      return this.startOrder(uid, lang);
    }
    if (data.startsWith("plan:")) {
      await this.db.clearState(uid);
      return this.startOrder(uid, lang, `${data.slice(5)} paketi`);
    }
    if (data.startsWith("svc:") && state === "service") {
      const idx = Number(data.slice(4));
      if (Number.isInteger(idx) && idx >= 0 && idx < ORDER_CHOICES.length) {
        sdata.service = ORDER_CHOICES[idx];
        await this.editDone(cq, `${T[lang].service_label}: <b>${esc(choiceName(sdata.service, lang))}</b>`);
        return this.askName(uid, lang, sdata);
      }
    }
    if (state === "confirm" && data.startsWith("confirm:")) {
      const t = T[lang];
      if (data === "confirm:yes") {
        await this.editDone(cq, this.summary(sdata, lang).split("\n\n").slice(0, 2).join("\n\n") + "\n\n" + t.confirmed);
        return this.finishOrder(uid, user, lang, sdata);
      }
      if (data === "confirm:edit") {
        await this.editDone(cq, t.redoing);
        await this.db.clearState(uid);
        return this.startOrder(uid, lang);
      }
      if (data === "confirm:no") {
        await this.editDone(cq, t.cancelled_order);
        return this.cancel(uid, lang);
      }
    }
    // Egasi: holatni o'zgartirish  st:ID:holat
    const st = /^st:(\d+):(\w+)$/.exec(data);
    if (st && uid === (await this.ownerId())) {
      const o = await this.setOrderStatus(Number(st[1]), st[2]);
      if (o) await this.editOwnerOrder(cq, o);
      return;
    }
    // Egasi: fikrni tasdiqlash  rv:ID:approved|rejected
    const rv = /^rv:(\d+):(approved|rejected)$/.exec(data);
    if (rv && uid === (await this.ownerId())) {
      await this.db.setReviewStatus(Number(rv[1]), rv[2]);
      await this.editDone(cq, `⭐ Fikr №${rv[1]}: <b>${rv[2] === "approved" ? "saytda e’lon qilindi ✅" : "rad etildi ❌"}</b>`);
      return;
    }
    // Mijoz: baho  rate:ORDER:1..5
    const rate = /^rate:(\d+):([1-5])$/.exec(data);
    if (rate) {
      const o = await this.db.getOrder(Number(rate[1]));
      if (o && o.user_id === uid && o.status === "done") {
        if (await this.db.hasReview(o.id)) return this.api.send(uid, T[lang].review_done_already);
        const r = Number(rate[2]);
        await this.editDone(cq, `${"⭐".repeat(r)}`);
        await this.db.setState(uid, "review", { order_id: o.id, rating: r });
        return this.api.send(uid, T[lang].review_text(r), skipKb(lang));
      }
    }
    return this.api.send(uid, T[lang].stale, mainMenu(lang));
  }

  async editDone(cq, text, markup) {
    const m = cq.message;
    if (m) {
      await this.api.call("editMessageText", {
        chat_id: m.chat.id, message_id: m.message_id, text, parse_mode: "HTML",
        ...(markup ? { reply_markup: markup } : {}),
      });
    }
  }

  showPrices(uid, lang) {
    const t = T[lang];
    const lines = [`<b>${t.prices_title}</b>\n`];
    for (const [name, price, items] of PACKAGES[lang]) {
      lines.push(`<b>${name}</b> — ${price}${name === "BUSINESS" ? " " + t.popular : ""}`);
      for (const it of items) lines.push(`  ✓ ${it}`);
      lines.push("");
    }
    lines.push(`<i>${t.prices_note}</i>`);
    return this.api.send(uid, lines.join("\n"), {
      inline_keyboard: PACKAGES.uz.map((p) => [{ text: t.choose(p[0]), callback_data: `plan:${p[0]}` }]),
    });
  }

  orderLine(o, lang) {
    return `№${o.id} · ${esc(choiceName(o.service, lang))}\n${statusLabel(o.status, lang)} · ${fmtDate(o.created_at)}`;
  }

  async showOrders(uid, lang) {
    const t = T[lang];
    const rows = await this.db.ordersByUser(uid, 5);
    if (!rows.length) return this.api.send(uid, t.track_none, mainMenu(lang));
    return this.api.send(uid, [t.track_title, ...rows.map((o) => this.orderLine(o, lang))].join("\n\n"), mainMenu(lang));
  }

  async startOrder(uid, lang, preset) {
    const t = T[lang];
    if (preset) {
      await this.api.send(uid, `${t.order_title}\n\n${t.service_label}: <b>${esc(choiceName(preset, lang))}</b>`, cancelKb(lang));
      return this.askName(uid, lang, { service: preset });
    }
    await this.db.setState(uid, "service", {});
    await this.api.send(uid, `${t.order_title}\n\n${t.order_intro}`, cancelKb(lang));
    const rows = [];
    for (let i = 0; i < ORDER_CHOICES.length; i += 2) {
      rows.push([i, i + 1].filter((j) => j < ORDER_CHOICES.length)
        .map((j) => ({ text: CHOICE_NAMES[lang][j], callback_data: `svc:${j}` })));
    }
    return this.api.send(uid, t.q_service, { inline_keyboard: rows });
  }

  async askName(uid, lang, data) {
    await this.db.setState(uid, "name", data);
    return this.api.send(uid, T[lang].q_name, cancelKb(lang));
  }

  summary(d, lang) {
    return T[lang].summary({
      service: esc(choiceName(d.service, lang)), name: esc(d.name), phone: esc(d.phone), details: esc(d.details || "—"),
    });
  }

  async onStep(uid, user, lang, state, data, msg, text) {
    const t = T[lang];
    if (state === "service") {
      const i = CHOICE_NAMES[lang].findIndex((c) => c.toLowerCase() === text.toLowerCase());
      if (i >= 0) {
        data.service = ORDER_CHOICES[i];
        return this.askName(uid, lang, data);
      }
      return this.api.send(uid, t.q_service_again);
    }
    if (state === "name") {
      if (text.length < 2 || text.length > 60) return this.api.send(uid, t.bad_name);
      data.name = text;
      await this.db.setState(uid, "phone", data);
      return this.api.send(uid, t.q_phone, phoneKb(lang));
    }
    if (state === "phone") {
      let phone = text;
      if (msg.contact) {
        if (msg.contact.user_id && msg.contact.user_id !== uid) return this.api.send(uid, t.own_phone, phoneKb(lang));
        phone = msg.contact.phone_number || "";
      }
      if (!PHONE_RE.test(phone)) return this.api.send(uid, t.bad_phone, phoneKb(lang));
      data.phone = phone.startsWith("+") || !/^\d+$/.test(phone) ? phone : "+" + phone;
      await this.db.setState(uid, "details", data);
      return this.api.send(uid, t.q_details, skipKb(lang));
    }
    if (state === "details") {
      if (!text) return this.api.send(uid, t.details_text, skipKb(lang));
      data.details = isSkip(text) ? "" : text.slice(0, 1500);
      await this.db.setState(uid, "confirm", data);
      await this.api.send(uid, t.almost, { remove_keyboard: true });
      return this.api.send(uid, this.summary(data, lang), { inline_keyboard: [
        [{ text: t.confirm, callback_data: "confirm:yes" }],
        [{ text: t.redo, callback_data: "confirm:edit" }, { text: t.b_cancel, callback_data: "confirm:no" }],
      ] });
    }
    if (state === "confirm") return this.api.send(uid, t.please_confirm);
    if (state === "review") {
      if (!text && !isSkip(text)) return this.api.send(uid, t.details_text, skipKb(lang));
      await this.db.clearState(uid);
      const o = await this.db.getOrder(data.order_id);
      if (!o || (await this.db.hasReview(o.id))) return this.api.send(uid, t.review_done_already, mainMenu(lang));
      const rid = await this.db.addReview({
        order_id: o.id, user_id: uid, name: String(user.first_name || o.name || "").slice(0, 40),
        rating: data.rating, text: isSkip(text) ? "" : text.slice(0, 600), lang,
      });
      await this.api.send(uid, t.review_thanks, mainMenu(lang));
      await this.notifyOwner(
        `⭐ <b>Yangi fikr №${rid}</b> (buyurtma №${o.id})\n\n${"⭐".repeat(data.rating)}\n👤 ${userLink(user)}\n📝 ${esc(isSkip(text) ? "—" : text.slice(0, 600))}`,
        { inline_keyboard: [[
          { text: "✅ Saytda e’lon qilish", callback_data: `rv:${rid}:approved` },
          { text: "❌ Rad etish", callback_data: `rv:${rid}:rejected` },
        ]] });
      return;
    }
    await this.db.clearState(uid);
    return this.api.send(uid, t.menu_hint, mainMenu(lang));
  }

  async finishOrder(uid, user, lang, data) {
    await this.db.clearState(uid);
    const id = await this.db.addOrder({
      source: "bot", service: data.service, name: data.name, phone: data.phone, details: data.details || "",
      user_id: uid, username: user.username || null, price: PACKAGE_PRICES[data.service] || null, lang,
    });
    await this.api.send(uid, T[lang].accepted(id), mainMenu(lang));
    await this.notifyNewOrder(await this.db.getOrder(id), user);
  }

  async cancel(uid, lang) {
    await this.db.clearState(uid);
    return this.api.send(uid, T[lang].cancel_done, mainMenu(lang));
  }

  async notifyOwner(text, markup) {
    const owner = await this.ownerId();
    if (owner === null) {
      console.warn("Egasi belgilanmagan: xabar faqat bazaga yozildi. /admin KOD yuboring.");
      return null;
    }
    return this.api.send(owner, text, markup);
  }

  ownerOrderText(o, user) {
    const lines = [
      `🔔 <b>Buyurtma №${o.id}</b> (${o.source === "bot" ? "Telegram bot" : "Sayt formasi"})\n`,
      `🎯 Xizmat: <b>${esc(o.service)}</b>`,
      `👤 Ism: ${esc(o.name)}`,
      `📱 Telefon: ${esc(o.phone)}`,
      `📝 Tafsilotlar: ${esc(o.details || "—")}`,
    ];
    if (o.price) lines.push(`💰 Narx: ${money(o.price)} so‘m (shartli hisob)`);
    if (user) lines.push(`💬 Telegram: ${userLink(user)}`);
    else if (o.user_id) lines.push(`💬 Telegram: <a href="tg://user?id=${o.user_id}">profil</a>`);
    lines.push(`🕒 ${fmtDate(o.created_at)}`);
    lines.push(`\nHolat: <b>${STATUS_UZ[o.status] || o.status}</b>`);
    return lines.join("\n");
  }

  ownerOrderKb(o) {
    const btn = (st, label) => ({ text: (o.status === st ? "• " : "") + label, callback_data: `st:${o.id}:${st}` });
    return { inline_keyboard: [
      [btn("progress", "🔵 Ishlanmoqda"), btn("done", "🟢 Tayyor")],
      [btn("new", "🟡 Qabul qilindi"), btn("cancelled", "⚪ Bekor")],
    ] };
  }

  notifyNewOrder(o, user) {
    return this.notifyOwner(this.ownerOrderText(o, user), this.ownerOrderKb(o));
  }

  editOwnerOrder(cq, o) {
    return this.editDone(cq, this.ownerOrderText(o), this.ownerOrderKb(o));
  }

  /** Holatni o'zgartiradi va mijozga (Telegram bo'lsa) xabar beradi. */
  async setOrderStatus(id, status, price) {
    if (!STATUSES.includes(status) && price === undefined) return null;
    const before = await this.db.getOrder(id);
    if (!before) return null;
    await this.db.updateOrder(id, { status: STATUSES.includes(status) ? status : undefined, price });
    const o = await this.db.getOrder(id);
    if (o.user_id && o.status !== before.status) {
      const lang = LANGS.includes(o.lang) ? o.lang : "uz";
      await this.api.send(o.user_id, T[lang].status_changed(o.id, statusLabel(o.status, lang)));
      if (o.status === "done" && !(await this.db.hasReview(o.id))) {
        await this.api.send(o.user_id, T[lang].review_ask(o.id), { inline_keyboard: [
          [1, 2, 3, 4, 5].map((r) => ({ text: `${r} ⭐`, callback_data: `rate:${o.id}:${r}` })),
        ] });
      }
    }
    return o;
  }

  async statsText() {
    const s = await this.db.summary();
    const lines = [
      "📊 <b>UCHQUN statistikasi</b>\n",
      `Jami buyurtmalar: <b>${s.total}</b>`,
      `  • Telegram bot orqali: ${s.bot}`,
      `  • Sayt formasi orqali: ${s.sayt}`,
      `Bugun: ${s.today}   |   Oxirgi 7 kun: ${s.week}`,
      `Holat: 🟡 ${s.byStatus.new} · 🔵 ${s.byStatus.progress} · 🟢 ${s.byStatus.done} · ⚪ ${s.byStatus.cancelled}`,
      `Tushum (tayyor buyurtmalar, shartli hisob): <b>${money(s.revenue)} so‘m</b>`,
      `Botdan foydalanuvchilar: <b>${s.users}</b>`,
      `Fikrlar: ${s.reviews.approved} ta e’lon qilingan, ${s.reviews.pending} ta kutilmoqda`,
    ];
    if (s.byService.length) {
      lines.push("\n<b>Xizmatlar bo‘yicha:</b>");
      for (const [name, n] of s.byService) lines.push(`  • ${esc(name)} — ${n}`);
    }
    return lines.join("\n");
  }

  async lastOrdersText() {
    const rows = await this.db.listOrders(10);
    if (!rows.length) return "Hozircha buyurtmalar yo‘q.";
    return ["🗂 <b>Oxirgi buyurtmalar</b>", ...rows.map((r) =>
      `№${r.id} · ${fmtDate(r.created_at)} · ${r.source} · ${STATUS_UZ[r.status] || r.status}\n` +
      `${esc(r.service)} — ${esc(r.name)}, ${esc(r.phone)}`)].join("\n\n");
  }

  /** Saytdagi formadan kelgan buyurtma. Natija: {ok, error?, id?} */
  async handleWebOrder(p = {}) {
    if (p.website) return { ok: true }; // honeypot: botlar to'ldiradi
    let service = String(p.service || "").trim().slice(0, 60);
    const name = String(p.name || "").trim().slice(0, 60);
    const phone = String(p.phone || "").trim().slice(0, 25);
    const details = String(p.message || "").trim().slice(0, 1500);
    if (!service) service = "Ko‘rsatilmagan";
    if (name.length < 2) return { ok: false, error: "name" };
    if (!PHONE_RE.test(phone)) return { ok: false, error: "phone" };
    let price = Number.parseInt(p.price, 10);
    if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE) price = PACKAGE_PRICES[service] || null;
    const lang = LANGS.includes(p.lang) ? p.lang : "uz";
    const id = await this.db.addOrder({ source: "sayt", service, name, phone, details, user_id: null, username: null, price, lang });
    await this.notifyNewOrder(await this.db.getOrder(id));
    return { ok: true, id };
  }

  async setupProfile() {
    for (const lang of LANGS) {
      await this.api.call("setMyCommands", {
        commands: BOT_COMMANDS[lang].map(([command, description]) => ({ command, description })),
        ...(lang === "uz" ? {} : { language_code: lang }),
      });
    }
    await this.api.call("setMyDescription", { description: BOT_DESCRIPTION });
    await this.api.call("setMyShortDescription", { short_description: BOT_SHORT_DESCRIPTION });
  }
}

function userLink(user) {
  let link = `<a href="tg://user?id=${user.id}">${esc(user.first_name || "Mijoz")}</a>`;
  if (user.username) link += ` (@${esc(user.username)})`;
  return link;
}

// ------------------------------------------------------------------ D1 baza
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS orders (
     id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, source TEXT NOT NULL,
     service TEXT, name TEXT, phone TEXT, details TEXT, user_id INTEGER, username TEXT)`,
  `CREATE TABLE IF NOT EXISTS users (
     user_id INTEGER PRIMARY KEY, first_name TEXT, username TEXT, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS states (user_id INTEGER PRIMARY KEY, state TEXT, data TEXT)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS web_hits (ip TEXT, ts INTEGER)`,
  `CREATE TABLE IF NOT EXISTS reviews (
     id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, order_id INTEGER UNIQUE,
     user_id INTEGER, name TEXT, rating INTEGER, text TEXT, lang TEXT, status TEXT NOT NULL DEFAULT 'pending')`,
];
// Oldingi versiyadagi jadvallarga yangi ustunlar (bir marta qo'shiladi)
const MIGRATIONS = [
  "ALTER TABLE orders ADD COLUMN status TEXT NOT NULL DEFAULT 'new'",
  "ALTER TABLE orders ADD COLUMN price INTEGER",
  "ALTER TABLE orders ADD COLUMN lang TEXT",
  "ALTER TABLE orders ADD COLUMN updated_at TEXT",
  "ALTER TABLE users ADD COLUMN lang TEXT",
];
let schemaReady = false;

class D1Store {
  constructor(db) {
    this.db = db;
  }
  async init() {
    if (schemaReady) return;
    await this.db.batch(SCHEMA.map((s) => this.db.prepare(s)));
    const ver = Number((await this.getSetting("schema_version")) || 1);
    if (ver < 2) {
      for (const m of MIGRATIONS) {
        try { await this.db.prepare(m).run(); } catch { /* ustun allaqachon bor */ }
      }
      await this.setSetting("schema_version", "2");
    }
    schemaReady = true;
  }
  q(sql, ...args) {
    return this.db.prepare(sql).bind(...args);
  }
  async getSetting(key) {
    const r = await this.q("SELECT value FROM settings WHERE key=?", key).first();
    return r ? r.value : null;
  }
  async setSetting(key, value) {
    await this.q("INSERT OR REPLACE INTO settings(key, value) VALUES(?, ?)", key, String(value)).run();
  }
  async getState(uid) {
    const r = await this.q("SELECT state, data FROM states WHERE user_id=?", uid).first();
    return r ? { state: r.state, data: JSON.parse(r.data || "{}") } : { state: null, data: {} };
  }
  async setState(uid, state, data) {
    await this.q("INSERT OR REPLACE INTO states(user_id, state, data) VALUES(?, ?, ?)", uid, state, JSON.stringify(data)).run();
  }
  async clearState(uid) {
    await this.q("DELETE FROM states WHERE user_id=?", uid).run();
  }
  /** Foydalanuvchini yozadi va uning tilini qaytaradi (birinchi marta Telegram tilidan olinadi). */
  async touchUser(u) {
    const ts = isoLocal();
    const guess = /^ru|^uk|^be|^kk/.test(u.language_code || "") ? "ru" : /^en/.test(u.language_code || "") ? "en" : "uz";
    await this.q(`INSERT INTO users(user_id, first_name, username, first_seen, last_seen, lang) VALUES(?, ?, ?, ?, ?, ?)
                  ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,
                  username=excluded.username, last_seen=excluded.last_seen`,
    u.id, u.first_name || null, u.username || null, ts, ts, guess).run();
    return this.getLang(u.id);
  }
  async getLang(uid) {
    const r = await this.q("SELECT lang FROM users WHERE user_id=?", uid).first();
    return r && LANGS.includes(r.lang) ? r.lang : "uz";
  }
  async setLang(uid, lang) {
    await this.q("UPDATE users SET lang=? WHERE user_id=?", lang, uid).run();
  }
  async addOrder(o) {
    const ts = isoLocal();
    const r = await this.q(`INSERT INTO orders(created_at, updated_at, source, service, name, phone, details, user_id, username, status, price, lang)
                            VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
    ts, ts, o.source, o.service, o.name, o.phone, o.details || "", o.user_id ?? null, o.username ?? null,
    o.price ?? null, o.lang || "uz").run();
    return r.meta.last_row_id;
  }
  getOrder(id) {
    return this.q("SELECT * FROM orders WHERE id=?", id).first();
  }
  async updateOrder(id, { status, price }) {
    if (status) await this.q("UPDATE orders SET status=?, updated_at=? WHERE id=?", status, isoLocal(), id).run();
    if (price !== undefined) await this.q("UPDATE orders SET price=?, updated_at=? WHERE id=?", price, isoLocal(), id).run();
  }
  async ordersByUser(uid, limit = 5) {
    return (await this.q("SELECT * FROM orders WHERE user_id=? ORDER BY id DESC LIMIT ?", uid, limit).all()).results;
  }
  async listOrders(limit = 100) {
    return (await this.q("SELECT * FROM orders ORDER BY id DESC LIMIT ?", limit).all()).results;
  }
  async summary() {
    const n = async (sql, ...a) => (await this.q(sql, ...a).first()).n ?? 0;
    const weekAgo = isoLocal(new Date(nowLocal().getTime() - 7 * 86400 * 1000));
    const today = isoLocal().slice(0, 10);
    const byStatus = { new: 0, progress: 0, done: 0, cancelled: 0 };
    for (const r of (await this.q("SELECT status, COUNT(*) n FROM orders GROUP BY status").all()).results) {
      byStatus[r.status || "new"] = r.n;
    }
    const since = isoLocal(new Date(nowLocal().getTime() - 13 * 86400 * 1000)).slice(0, 10);
    const dayRows = (await this.q(`SELECT substr(created_at,1,10) d, COUNT(*) n,
        SUM(CASE WHEN status='done' THEN COALESCE(price,0) ELSE 0 END) rev
        FROM orders WHERE substr(created_at,1,10)>=? GROUP BY d`, since).all()).results;
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = isoLocal(new Date(nowLocal().getTime() - i * 86400 * 1000)).slice(0, 10);
      const r = dayRows.find((x) => x.d === d);
      days.push({ date: d, orders: r ? r.n : 0, revenue: r ? r.rev || 0 : 0 });
    }
    return {
      total: await n("SELECT COUNT(*) n FROM orders"),
      bot: await n("SELECT COUNT(*) n FROM orders WHERE source='bot'"),
      sayt: await n("SELECT COUNT(*) n FROM orders WHERE source='sayt'"),
      today: await n("SELECT COUNT(*) n FROM orders WHERE substr(created_at,1,10)=?", today),
      week: await n("SELECT COUNT(*) n FROM orders WHERE created_at>=?", weekAgo),
      users: await n("SELECT COUNT(*) n FROM users"),
      revenue: await n("SELECT COALESCE(SUM(price),0) n FROM orders WHERE status='done'"),
      pipeline: await n("SELECT COALESCE(SUM(price),0) n FROM orders WHERE status IN ('new','progress')"),
      byStatus,
      byService: (await this.q("SELECT service, COUNT(*) n FROM orders GROUP BY service ORDER BY n DESC").all())
        .results.map((r) => [r.service, r.n]),
      days,
      reviews: {
        approved: await n("SELECT COUNT(*) n FROM reviews WHERE status='approved'"),
        pending: await n("SELECT COUNT(*) n FROM reviews WHERE status='pending'"),
      },
    };
  }
  async addReview(r) {
    const res = await this.q(`INSERT INTO reviews(created_at, order_id, user_id, name, rating, text, lang, status)
                              VALUES(?, ?, ?, ?, ?, ?, ?, 'pending')`,
    isoLocal(), r.order_id, r.user_id, r.name, r.rating, r.text, r.lang).run();
    return res.meta.last_row_id;
  }
  async hasReview(orderId) {
    return !!(await this.q("SELECT id FROM reviews WHERE order_id=?", orderId).first());
  }
  async setReviewStatus(id, status) {
    await this.q("UPDATE reviews SET status=? WHERE id=?", status, id).run();
  }
  async listReviews(status) {
    const sql = status ? "SELECT * FROM reviews WHERE status=? ORDER BY id DESC LIMIT 50"
      : "SELECT * FROM reviews ORDER BY id DESC LIMIT 100";
    return (await (status ? this.q(sql, status) : this.q(sql)).all()).results;
  }
  async hits(key, windowSec) {
    const now = Math.floor(Date.now() / 1000);
    return (await this.q("SELECT COUNT(*) n FROM web_hits WHERE ip=? AND ts>=?", key, now - windowSec).first()).n;
  }
  /** Oddiy cheklov: kalit bo'yicha oynada limit ta so'rov */
  async allowHit(key, limit = 5, windowSec = 600) {
    const now = Math.floor(Date.now() / 1000);
    await this.q("DELETE FROM web_hits WHERE ts<?", now - 3600).run();
    const c = (await this.q("SELECT COUNT(*) n FROM web_hits WHERE ip=? AND ts>=?", key, now - windowSec).first()).n;
    if (c >= limit) return false;
    await this.q("INSERT INTO web_hits(ip, ts) VALUES(?, ?)", key, now).run();
    return true;
  }
}

// ------------------------------------------------------------------ HTTP
const ALLOWED_ORIGINS = new Set(["https://nargizaxon2601.github.io", "http://localhost:8000", "http://127.0.0.1:8000"]);

function corsHeaders(req) {
  const origin = req.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Code",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
const json = (obj, status = 200, headers = {}) => new Response(JSON.stringify(obj), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
});
const page = (text, status = 200) =>
  new Response(`<!doctype html><meta charset="utf-8"><body style="font:18px sans-serif;padding:24px">${text}</body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

export default {
  async fetch(req, env, ctx, deps = {}) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (!env.BOT_TOKEN || !env.DB) {
      return page("❌ Sozlama to‘liq emas: BOT_TOKEN (Secret) va DB (D1 baza) bog‘lanmagan.", 500);
    }
    const store = new D1Store(env.DB);
    await store.init();
    const api = telegramApi(env.BOT_TOKEN, deps.apiBase || env.TELEGRAM_API_BASE, deps.fetch);
    const bot = new UchqunBot({ api, store, adminCode: env.ADMIN_CODE });
    const cors = corsHeaders(req);
    const ip = req.headers.get("CF-Connecting-IP") || "?";

    if (path === "/tg" && req.method === "POST") {
      const got = req.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (!safeEqual(got, await webhookSecret(env.BOT_TOKEN))) return new Response("forbidden", { status: 403 });
      await bot.handleUpdate(await req.json().catch(() => ({})));
      return new Response("ok");
    }

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const origin = req.headers.get("Origin");
    if (origin && !ALLOWED_ORIGINS.has(origin) && path !== "/setup") return json({ ok: false, error: "origin" }, 403);

    if (path === "/order" && req.method === "POST") {
      if (!(await store.allowHit("order:" + ip))) return json({ ok: false, error: "rate" }, 429, cors);
      const res = await bot.handleWebOrder(await req.json().catch(() => ({})));
      return json(res, res.ok ? 200 : 400, cors);
    }

    if (path === "/status" && req.method === "GET") {
      if (!(await store.allowHit("status:" + ip, 20))) return json({ ok: false, error: "rate" }, 429, cors);
      const id = Number(url.searchParams.get("id"));
      const last4 = digits(url.searchParams.get("phone")).slice(-4);
      const o = Number.isInteger(id) && id > 0 ? await store.getOrder(id) : null;
      if (!o || last4.length !== 4 || !digits(o.phone).endsWith(last4)) return json({ ok: false, error: "not_found" }, 404, cors);
      return json({ ok: true, id: o.id, status: o.status, service: o.service, created_at: o.created_at,
        updated_at: o.updated_at || o.created_at }, 200, cors);
    }

    if (path === "/reviews" && req.method === "GET") {
      const rows = await store.listReviews("approved");
      return json({ ok: true, reviews: rows.map((r) => ({
        name: r.name, rating: r.rating, text: r.text, date: r.created_at.slice(0, 10), lang: r.lang,
      })) }, 200, { ...cors, "Cache-Control": "public, max-age=120" });
    }

    if (path.startsWith("/admin/api/")) {
      // Kodni taxmin qilishdan himoya: 10 daqiqada 10 ta xato urinishdan keyin bloklanadi
      if ((await store.hits("adminfail:" + ip, 600)) >= 10) return json({ ok: false, error: "rate" }, 429, cors);
      if (!env.ADMIN_CODE || !safeEqual(req.headers.get("X-Admin-Code"), env.ADMIN_CODE)) {
        await store.allowHit("adminfail:" + ip, 1000, 600);
        return json({ ok: false, error: "auth" }, 401, cors);
      }
      const route = path.slice("/admin/api/".length);
      if (route === "summary") return json({ ok: true, ...(await store.summary()) }, 200, cors);
      if (route === "orders") return json({ ok: true, orders: await store.listOrders(200) }, 200, cors);
      if (route === "reviews") return json({ ok: true, reviews: await store.listReviews() }, 200, cors);
      if (route === "order" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        let price;
        if (b.price !== undefined) {
          price = b.price === null || b.price === "" ? null : Number.parseInt(b.price, 10);
          if (price !== null && (!Number.isFinite(price) || price < 0 || price > MAX_PRICE)) return json({ ok: false, error: "price" }, 400, cors);
        }
        if (b.status !== undefined && !STATUSES.includes(b.status)) return json({ ok: false, error: "status" }, 400, cors);
        const o = await bot.setOrderStatus(Number(b.id), b.status, price);
        return o ? json({ ok: true, order: o }, 200, cors) : json({ ok: false, error: "not_found" }, 404, cors);
      }
      if (route === "review" && req.method === "POST") {
        const b = await req.json().catch(() => ({}));
        if (!["approved", "rejected", "pending"].includes(b.status)) return json({ ok: false, error: "status" }, 400, cors);
        await store.setReviewStatus(Number(b.id), b.status);
        return json({ ok: true }, 200, cors);
      }
      return json({ ok: false, error: "not_found" }, 404, cors);
    }

    if (path === "/setup") {
      if (!env.ADMIN_CODE || !safeEqual(url.searchParams.get("code"), env.ADMIN_CODE)) {
        return page("❌ Kod noto‘g‘ri. Manzil oxiriga ?code=MAXFIY_KOD qo‘shing.", 403);
      }
      const ok = await api.call("setWebhook", {
        url: `${url.origin}/tg`, secret_token: await webhookSecret(env.BOT_TOKEN),
        allowed_updates: ["message", "callback_query"],
      });
      await bot.setupProfile();
      const me = await api.call("getMe");
      return ok
        ? page(`✅ Tayyor! Bot ulandi: <a href="https://t.me/${me?.username}">@${me?.username}</a><br><br>` +
            "Telegram'da botga <b>/admin MAXFIY_KOD</b> deb yozing (bir marta yetarli).<br><br>" +
            `Sayt formasi uchun manzil: <code>${url.origin}/order</code>`)
        : page("❌ Telegram webhookni qabul qilmadi. BOT_TOKEN to‘g‘riligini tekshiring.", 500);
    }

    return json({ ok: true, bot: BOT_USERNAME, version: 2, owner_set: (await bot.ownerId()) !== null }, 200, cors);
  },
};

// Testlar uchun
export { UchqunBot, D1Store, webhookSecret, ORDER_CHOICES, T };
