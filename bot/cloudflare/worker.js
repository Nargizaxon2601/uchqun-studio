/**
 * UCHQUN — Raqamli ijod studiyasi Telegram boti.
 * Cloudflare Workers (bepul) + D1 (SQLite) bazasida 24/7 ishlaydi.
 *
 * Bu faylni Cloudflare panelidagi muharrirga to'liq nusxalab qo'yish kifoya.
 * Sozlamalar (Settings → Variables and Secrets):
 *   BOT_TOKEN  — BotFather bergan token (Secret)
 *   ADMIN_CODE — o'zingiz o'ylab topgan maxfiy kod (Secret)
 * Bog'lanish (Bindings): D1 baza, nomi DB.
 *
 * Manzillar:
 *   GET  /setup?code=KOD — webhook va bot profilini o'rnatadi (bir marta)
 *   POST /tg             — Telegram yangiliklari (maxfiy sarlavha bilan)
 *   POST /order          — saytdagi buyurtma formasi
 *   GET  /               — holat
 * Matnlar va buyurtma bosqichlari bot/uchqun_bot.py bilan bir xil.
 */

const SITE_URL = "https://nargizaxon2601.github.io/uchqun-studio/";
const BOT_USERNAME = "UchqunStudio_bot";

const SERVICES = [
  ["🎬", "Reels videolar", "Instagram uchun qisqa va jozibali videolar"],
  ["🎞", "Mini-seriallar", "Qisqa hikoyali seriallar (3–5 qism)"],
  ["🤖", "AI reklama roliklari", "Sun’iy intellekt yordamida kreativ reklamalar"],
  ["🎨", "Grafik dizayn", "Logotip, banner va reklama maketlari"],
  ["🧑‍🎤", "Virtual qahramonlar", "Brend uchun AI obrazlar va boshlovchilar"],
  ["🗓", "Kontent reja", "Instagram uchun haftalik va oylik kontent rejalar"],
];

const PACKAGES = [
  ["START", "300 000", ["1 ta Reels video", "2 ta reklama dizayni", "Oddiy kontent g‘oyasi"]],
  ["BUSINESS", "900 000", ["3 ta Reels video", "5 ta reklama dizayni", "1 ta reklama ssenariysi", "Kontent reja"]],
  ["PREMIUM", "1 500 000", ["5 ta Reels video", "1 ta 3 qismli mini-serial", "5 ta reklama dizayni", "Kontent strategiyasi"]],
];

// Saytdagi forma bilan bir xil nomlar (indeks sayt havolasida ishlatiladi: ?start=svc_N)
const ORDER_CHOICES = [
  "Reels video", "Mini-serial", "AI reklama roligi", "Grafik dizayn",
  "Virtual qahramon", "Kontent reja", "START paketi", "BUSINESS paketi", "PREMIUM paketi",
];

const BTN = {
  services: "🎬 Xizmatlar",
  prices: "💰 Narxlar",
  portfolio: "🖼 Portfolio",
  order: "📝 Buyurtma berish",
  contact: "📞 Aloqa",
  cancel: "❌ Bekor qilish",
  skip: "➡️ O‘tkazib yuborish",
  phone: "📱 Raqamni yuborish",
};
const MENU_BUTTONS = new Set([BTN.services, BTN.prices, BTN.portfolio, BTN.order, BTN.contact]);

const MAIN_MENU = {
  keyboard: [
    [{ text: BTN.services }, { text: BTN.prices }],
    [{ text: BTN.portfolio }, { text: BTN.order }],
    [{ text: BTN.contact }],
  ],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "Bo‘limni tanlang",
};
const CANCEL_KB = { keyboard: [[{ text: BTN.cancel }]], resize_keyboard: true };
const PHONE_KB = {
  keyboard: [[{ text: BTN.phone, request_contact: true }], [{ text: BTN.cancel }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};
const DETAILS_KB = { keyboard: [[{ text: BTN.skip }], [{ text: BTN.cancel }]], resize_keyboard: true };

const PHONE_RE = /^\+?[\d\s()-]{9,20}$/;

const BOT_DESCRIPTION =
  "UCHQUN — raqamli ijod studiyasi.\n" +
  "Kichik bizneslar uchun Reels videolar, mini-seriallar, AI reklama roliklari, " +
  "grafik dizayn va kontent rejalar.\n\n" +
  "Bot orqali xizmatlar va narxlar bilan tanishing hamda buyurtma qoldiring.";
const BOT_SHORT_DESCRIPTION = "Reels, mini-serial, AI reklama va dizayn. Buyurtmani shu yerda qoldiring.";
const BOT_COMMANDS = [
  { command: "start", description: "Bosh menyu" },
  { command: "buyurtma", description: "Buyurtma berish" },
  { command: "narxlar", description: "Xizmat paketlari" },
  { command: "bekor", description: "Joriy amalni bekor qilish" },
];

const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Toshkent vaqti (UTC+5)
const nowLocal = () => new Date(Date.now() + 5 * 3600 * 1000);
const isoLocal = (d = nowLocal()) => d.toISOString().slice(0, 19);

async function webhookSecret(token) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("uchqun-webhook:" + token));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

// ------------------------------------------------------------------ matnlar
function welcomeText(firstName) {
  return (
    `Assalomu alaykum, <b>${esc(firstName) || "hurmatli mijoz"}</b>! 👋\n\n` +
    "<b>UCHQUN — raqamli ijod studiyasi</b> botiga xush kelibsiz.\n" +
    "Biz kichik bizneslar uchun sun’iy intellekt yordamida Reels videolar, " +
    "mini-seriallar, reklama roliklari va dizaynlar tayyorlaymiz.\n\n" +
    "Quyidagi menyudan kerakli bo‘limni tanlang 👇"
  );
}

function servicesText() {
  const lines = ["<b>Bizning xizmatlarimiz</b>\n"];
  for (const [icon, name, desc] of SERVICES) lines.push(`${icon} <b>${name}</b>\n${desc}\n`);
  lines.push("Buyurtma berish uchun «📝 Buyurtma berish» tugmasini bosing.");
  return lines.join("\n");
}

function pricesText() {
  const lines = ["<b>Xizmat paketlari</b>\n"];
  for (const [name, price, items] of PACKAGES) {
    lines.push(`<b>${name}</b> — ${price} so‘m${name === "BUSINESS" ? " ⭐ Ommabop" : ""}`);
    for (const it of items) lines.push(`  ✓ ${it}`);
    lines.push("");
  }
  lines.push("<i>* Narxlar shartli hisob asosidagi namunaviy narxlar. " +
    "Yakuniy narx loyiha hajmiga qarab kelishiladi.</i>");
  return lines.join("\n");
}

function contactText() {
  return (
    "<b>Biz bilan bog‘laning</b>\n\n" +
    `💬 Telegram: @${BOT_USERNAME}\n` +
    `🌐 Sayt: ${SITE_URL}\n` +
    "📍 Manzil: Farg‘ona shahri\n" +
    "⏱ Javob muddati: 24 soat ichida\n\n" +
    "Savolingizni shu yerga yozib qoldirishingiz mumkin, " +
    "yoki «📝 Buyurtma berish» orqali ariza yuboring."
  );
}

function orderSummary(d) {
  return (
    "<b>Buyurtmangizni tekshiring:</b>\n\n" +
    `🎯 Xizmat: <b>${esc(d.service)}</b>\n` +
    `👤 Ism: ${esc(d.name)}\n` +
    `📱 Telefon: ${esc(d.phone)}\n` +
    `📝 Tafsilotlar: ${esc(d.details || "—")}\n\n` +
    "Hammasi to‘g‘rimi?"
  );
}

// ------------------------------------------------------------------ Telegram API
function telegramApi(token, base = "https://api.telegram.org", fetchFn = fetch) {
  const url = `${base}/bot${token}/`;
  const call = async (method, params = {}) => {
    try {
      const r = await fetchFn(url + method, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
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
  const send = (chatId, text, markup) =>
    call("sendMessage", {
      chat_id: chatId, text, parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(markup ? { reply_markup: markup } : {}),
    });
  return { call, send };
}

// ------------------------------------------------------------------ bot
class UchqunBot {
  /** @param {{api: object, store: object, adminCode: string}} opts */
  constructor({ api, store, adminCode }) {
    this.api = api;
    this.db = store;
    this.adminCode = adminCode || "";
  }

  async ownerId() {
    const v = await this.db.getSetting("owner_id");
    return v ? Number(v) : null;
  }

  async isOwner(uid) {
    const o = await this.ownerId();
    return o !== null && o === uid;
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
    await this.db.touchUser(user);
    const text = (msg.text || "").trim();

    if (text.startsWith("/")) {
      const sp = text.indexOf(" ");
      const cmd = (sp < 0 ? text : text.slice(0, sp)).split("@")[0].toLowerCase();
      const arg = sp < 0 ? "" : text.slice(sp + 1).trim();
      if (!(await this.onCommand(uid, user, cmd, arg))) {
        await this.api.send(uid, "Bunday buyruq yo‘q. Menyudan kerakli bo‘limni tanlang 👇", MAIN_MENU);
      }
      return;
    }

    if (text === BTN.cancel) return this.cancel(uid);

    let { state, data } = await this.db.getState(uid);
    if (state && MENU_BUTTONS.has(text)) {
      await this.db.clearState(uid);
      state = null;
    }
    if (state) return this.onOrderStep(uid, user, state, data, msg, text);

    switch (text) {
      case BTN.services:
        return this.api.send(uid, servicesText(),
          { inline_keyboard: [[{ text: "📝 Buyurtma berish", callback_data: "order" }]] });
      case BTN.prices:
        return this.showPrices(uid);
      case BTN.portfolio:
        return this.api.send(uid,
          "<b>Portfolio</b>\n\nReels, mini-serial, reklama va dizayn bo‘yicha namunaviy ishlarimiz saytimizda 👇",
          { inline_keyboard: [
            [{ text: "🖼 Portfolioni ko‘rish", url: SITE_URL + "#portfolio" }],
            [{ text: "🎞 Mini-seriallar", url: SITE_URL + "#mini-seriallar" }],
          ] });
      case BTN.order:
        return this.startOrder(uid);
      case BTN.contact:
        return this.api.send(uid, contactText(), { inline_keyboard: [[{ text: "🌐 Saytga o‘tish", url: SITE_URL }]] });
    }

    // Boshqa matn: savol sifatida egaga yuboriladi
    if (text && !(await this.isOwner(uid))) {
      await this.notifyOwner(`💬 <b>Yangi savol</b>\n\n👤 ${userLink(user)}\n📝 ${esc(text.slice(0, 1500))}`);
      return this.api.send(uid,
        "Rahmat! Xabaringiz studiyaga yetkazildi, tez orada javob beramiz.\n" +
        "Buyurtma berish uchun «📝 Buyurtma berish» tugmasini bosing.", MAIN_MENU);
    }
    return this.api.send(uid, "Menyudan kerakli bo‘limni tanlang 👇", MAIN_MENU);
  }

  async onCommand(uid, user, cmd, arg) {
    if (cmd === "/start") {
      await this.db.clearState(uid);
      await this.api.send(uid, welcomeText(user.first_name || ""), MAIN_MENU);
      if (arg === "order") await this.startOrder(uid);
      else if (/^svc_\d+$/.test(arg) && Number(arg.slice(4)) < ORDER_CHOICES.length) {
        await this.startOrder(uid, ORDER_CHOICES[Number(arg.slice(4))]);
      } else if (arg.startsWith("plan_")) {
        const plan = arg.slice(5).toUpperCase();
        if (PACKAGES.some((p) => p[0] === plan)) await this.startOrder(uid, `${plan} paketi`);
      }
      return true;
    }
    if (cmd === "/buyurtma" || cmd === "/order") {
      await this.db.clearState(uid);
      await this.startOrder(uid);
      return true;
    }
    if (cmd === "/narxlar" || cmd === "/prices") {
      await this.showPrices(uid);
      return true;
    }
    if (cmd === "/bekor" || cmd === "/cancel") {
      await this.cancel(uid);
      return true;
    }
    if (cmd === "/admin") {
      if (this.adminCode && arg && arg === this.adminCode) {
        await this.db.setSetting("owner_id", String(uid));
        await this.api.send(uid,
          "✅ Siz bot egasi sifatida belgilandingiz.\nEndi barcha buyurtmalar shu chatga keladi.\n\n" +
          "Buyruqlar: /stats — statistika, /oxirgi — oxirgi buyurtmalar.", MAIN_MENU);
      } else {
        await this.api.send(uid, "Kod noto‘g‘ri.");
      }
      return true;
    }
    if (cmd === "/stats") {
      if (!(await this.isOwner(uid))) return false;
      await this.api.send(uid, await this.statsText());
      return true;
    }
    if (cmd === "/oxirgi" || cmd === "/orders") {
      if (!(await this.isOwner(uid))) return false;
      await this.api.send(uid, await this.lastOrdersText());
      return true;
    }
    if (cmd === "/id") {
      await this.api.send(uid, `Sizning Telegram ID raqamingiz: <code>${uid}</code>`);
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
    const { state, data: sdata } = await this.db.getState(uid);

    if (data === "order") {
      await this.db.clearState(uid);
      return this.startOrder(uid);
    }
    if (data.startsWith("plan:")) {
      await this.db.clearState(uid);
      return this.startOrder(uid, `${data.slice(5)} paketi`);
    }
    if (data.startsWith("svc:") && state === "service") {
      const idx = Number(data.slice(4));
      if (Number.isInteger(idx) && idx >= 0 && idx < ORDER_CHOICES.length) {
        sdata.service = ORDER_CHOICES[idx];
        await this.editDone(cq, `🎯 Xizmat: <b>${esc(sdata.service)}</b>`);
        return this.askName(uid, sdata);
      }
    }
    if (state === "confirm") {
      if (data === "confirm:yes") {
        await this.editDone(cq, orderSummary(sdata).replace("Hammasi to‘g‘rimi?", "✅ Tasdiqlandi"));
        return this.finishOrder(uid, user, sdata);
      }
      if (data === "confirm:edit") {
        await this.editDone(cq, "✏️ Buyurtma qaytadan to‘ldirilmoqda");
        await this.db.clearState(uid);
        return this.startOrder(uid);
      }
      if (data === "confirm:no") {
        await this.editDone(cq, "❌ Buyurtma bekor qilindi");
        return this.cancel(uid);
      }
    }
    return this.api.send(uid, "Bu tugma eskirgan. Menyudan qaytadan tanlang 👇", MAIN_MENU);
  }

  async editDone(cq, text) {
    const m = cq.message;
    if (m) {
      await this.api.call("editMessageText",
        { chat_id: m.chat.id, message_id: m.message_id, text, parse_mode: "HTML" });
    }
  }

  showPrices(uid) {
    return this.api.send(uid, pricesText(), {
      inline_keyboard: PACKAGES.map((p) => [{ text: `${p[0]} tanlash`, callback_data: `plan:${p[0]}` }]),
    });
  }

  async startOrder(uid, preset) {
    if (preset) {
      await this.api.send(uid, `📝 <b>Buyurtma berish</b>\n\n🎯 Xizmat: <b>${esc(preset)}</b>`, CANCEL_KB);
      return this.askName(uid, { service: preset });
    }
    await this.db.setState(uid, "service", {});
    await this.api.send(uid,
      "📝 <b>Buyurtma berish</b>\n\nIstalgan paytda «❌ Bekor qilish» tugmasi bilan to‘xtatishingiz mumkin.",
      CANCEL_KB);
    const rows = [];
    for (let i = 0; i < ORDER_CHOICES.length; i += 2) {
      rows.push(ORDER_CHOICES.slice(i, i + 2).map((name, j) => ({ text: name, callback_data: `svc:${i + j}` })));
    }
    return this.api.send(uid, "<b>1/4.</b> Qaysi xizmat kerak?", { inline_keyboard: rows });
  }

  async askName(uid, data) {
    await this.db.setState(uid, "name", data);
    return this.api.send(uid, "<b>2/4.</b> Ism va familiyangizni yozing:", CANCEL_KB);
  }

  async onOrderStep(uid, user, state, data, msg, text) {
    if (state === "service") {
      const match = ORDER_CHOICES.find((c) => c.toLowerCase() === text.toLowerCase());
      if (match) {
        data.service = match;
        return this.askName(uid, data);
      }
      return this.api.send(uid, "Iltimos, yuqoridagi tugmalardan xizmat turini tanlang 👆");
    }

    if (state === "name") {
      if (text.length < 2 || text.length > 60) {
        return this.api.send(uid, "Ism 2–60 belgidan iborat bo‘lsin. Qaytadan yozing:");
      }
      data.name = text;
      await this.db.setState(uid, "phone", data);
      return this.api.send(uid,
        "<b>3/4.</b> Telefon raqamingizni yuboring.\nPastdagi «📱 Raqamni yuborish» tugmasini bosing yoki " +
        "raqamni yozing (masalan: +998 90 123 45 67).", PHONE_KB);
    }

    if (state === "phone") {
      let phone = text;
      if (msg.contact) {
        if (msg.contact.user_id && msg.contact.user_id !== uid) {
          return this.api.send(uid, "Iltimos, o‘zingizning raqamingizni yuboring.", PHONE_KB);
        }
        phone = msg.contact.phone_number || "";
      }
      if (!PHONE_RE.test(phone)) {
        return this.api.send(uid, "Raqam noto‘g‘ri ko‘rinadi. Masalan: +998 90 123 45 67", PHONE_KB);
      }
      data.phone = phone.startsWith("+") || !/^\d+$/.test(phone) ? phone : "+" + phone;
      await this.db.setState(uid, "details", data);
      return this.api.send(uid,
        "<b>4/4.</b> Buyurtma tafsilotlarini yozing: video mavzusi, g‘oya yoki qo‘shimcha talablar.\n" +
        "Xohlasangiz, bu qadamni o‘tkazib yuborishingiz mumkin.", DETAILS_KB);
    }

    if (state === "details") {
      if (!text) return this.api.send(uid, "Iltimos, tafsilotlarni matn ko‘rinishida yozing.", DETAILS_KB);
      data.details = text === BTN.skip ? "" : text.slice(0, 1500);
      await this.db.setState(uid, "confirm", data);
      await this.api.send(uid, "Deyarli tayyor!", { remove_keyboard: true });
      return this.api.send(uid, orderSummary(data), {
        inline_keyboard: [
          [{ text: "✅ Tasdiqlash", callback_data: "confirm:yes" }],
          [{ text: "✏️ Qaytadan", callback_data: "confirm:edit" },
            { text: "❌ Bekor qilish", callback_data: "confirm:no" }],
        ],
      });
    }

    if (state === "confirm") {
      return this.api.send(uid, "Iltimos, buyurtmani tasdiqlang yoki bekor qiling 👆");
    }

    await this.db.clearState(uid);
    return this.api.send(uid, "Menyudan kerakli bo‘limni tanlang 👇", MAIN_MENU);
  }

  async finishOrder(uid, user, data) {
    await this.db.clearState(uid);
    const id = await this.db.addOrder({
      source: "bot", service: data.service, name: data.name, phone: data.phone,
      details: data.details || "", user_id: uid, username: user.username || null,
    });
    await this.api.send(uid,
      `🎉 Rahmat! Buyurtmangiz <b>№${id}</b> qabul qilindi.\nMutaxassisimiz 24 soat ichida siz bilan bog‘lanadi.`,
      MAIN_MENU);
    await this.notifyNewOrder(id, "bot", data, user);
  }

  async cancel(uid) {
    await this.db.clearState(uid);
    return this.api.send(uid, "Amal bekor qilindi. Bosh menyu 👇", MAIN_MENU);
  }

  async notifyOwner(text) {
    const owner = await this.ownerId();
    if (owner === null) {
      console.warn("Egasi belgilanmagan: xabar faqat bazaga yozildi. /admin KOD yuboring.");
      return null;
    }
    return this.api.send(owner, text);
  }

  notifyNewOrder(id, source, d, user) {
    const lines = [
      `🔔 <b>Yangi buyurtma №${id}</b> (${source === "bot" ? "Telegram bot" : "Sayt formasi"})\n`,
      `🎯 Xizmat: <b>${esc(d.service)}</b>`,
      `👤 Ism: ${esc(d.name)}`,
      `📱 Telefon: ${esc(d.phone)}`,
      `📝 Tafsilotlar: ${esc(d.details || "—")}`,
    ];
    if (user) lines.push(`💬 Telegram: ${userLink(user)}`);
    const t = nowLocal().toISOString();
    lines.push(`🕒 ${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}`);
    return this.notifyOwner(lines.join("\n"));
  }

  async statsText() {
    const s = await this.db.stats();
    const lines = [
      "📊 <b>UCHQUN statistikasi</b>\n",
      `Jami buyurtmalar: <b>${s.total}</b>`,
      `  • Telegram bot orqali: ${s.bot}`,
      `  • Sayt formasi orqali: ${s.sayt}`,
      `Bugun: ${s.today}   |   Oxirgi 7 kun: ${s.week}`,
      `Botdan foydalanuvchilar: <b>${s.users}</b>`,
    ];
    if (s.byService.length) {
      lines.push("\n<b>Xizmatlar bo‘yicha:</b>");
      for (const [name, n] of s.byService) lines.push(`  • ${esc(name)} — ${n}`);
    }
    return lines.join("\n");
  }

  async lastOrdersText() {
    const rows = await this.db.lastOrders(10);
    if (!rows.length) return "Hozircha buyurtmalar yo‘q.";
    const out = ["🗂 <b>Oxirgi buyurtmalar</b>\n"];
    for (const r of rows) {
      out.push(`№${r.id} · ${String(r.created_at).slice(0, 16).replace("T", " ")} · ${r.source === "bot" ? "bot" : "sayt"}\n` +
        `${esc(r.service)} — ${esc(r.name)}, ${esc(r.phone)}`);
    }
    return out.join("\n\n");
  }

  /** Saytdagi formadan kelgan buyurtma. Natija: {ok, error?, id?} */
  async handleWebOrder(p = {}) {
    if (p.website) return { ok: true }; // honeypot: botlar to'ldiradi
    let service = String(p.service || "").trim().slice(0, 60);
    const name = String(p.name || "").trim().slice(0, 60);
    const phone = String(p.phone || "").trim().slice(0, 25);
    const details = String(p.message || "").trim().slice(0, 1500);
    if (!ORDER_CHOICES.includes(service)) service = service || "Ko‘rsatilmagan";
    if (name.length < 2) return { ok: false, error: "Ism noto‘g‘ri" };
    if (!PHONE_RE.test(phone)) return { ok: false, error: "Telefon raqam noto‘g‘ri" };
    const d = { service, name, phone, details };
    const id = await this.db.addOrder({ source: "sayt", ...d, user_id: null, username: null });
    await this.notifyNewOrder(id, "sayt", d);
    return { ok: true, id };
  }

  async setupProfile() {
    await this.api.call("setMyCommands", { commands: BOT_COMMANDS });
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
];
let schemaReady = false;

class D1Store {
  constructor(db) {
    this.db = db;
  }
  async init() {
    if (schemaReady) return;
    await this.db.batch(SCHEMA.map((s) => this.db.prepare(s)));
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
    await this.q("INSERT OR REPLACE INTO states(user_id, state, data) VALUES(?, ?, ?)",
      uid, state, JSON.stringify(data)).run();
  }
  async clearState(uid) {
    await this.q("DELETE FROM states WHERE user_id=?", uid).run();
  }
  async touchUser(u) {
    const ts = isoLocal();
    await this.q(`INSERT INTO users(user_id, first_name, username, first_seen, last_seen) VALUES(?, ?, ?, ?, ?)
                  ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,
                  username=excluded.username, last_seen=excluded.last_seen`,
    u.id, u.first_name || null, u.username || null, ts, ts).run();
  }
  async addOrder(o) {
    const r = await this.q(`INSERT INTO orders(created_at, source, service, name, phone, details, user_id, username)
                            VALUES(?, ?, ?, ?, ?, ?, ?, ?)`,
    isoLocal(), o.source, o.service, o.name, o.phone, o.details || "", o.user_id ?? null, o.username ?? null).run();
    return r.meta.last_row_id;
  }
  async stats() {
    const n = async (sql, ...a) => (await this.q(sql, ...a).first()).n;
    const weekAgo = isoLocal(new Date(nowLocal().getTime() - 7 * 86400 * 1000));
    const today = isoLocal().slice(0, 10);
    const by = await this.q("SELECT service, COUNT(*) n FROM orders GROUP BY service ORDER BY n DESC").all();
    return {
      total: await n("SELECT COUNT(*) n FROM orders"),
      bot: await n("SELECT COUNT(*) n FROM orders WHERE source='bot'"),
      sayt: await n("SELECT COUNT(*) n FROM orders WHERE source='sayt'"),
      today: await n("SELECT COUNT(*) n FROM orders WHERE substr(created_at,1,10)=?", today),
      week: await n("SELECT COUNT(*) n FROM orders WHERE created_at>=?", weekAgo),
      users: await n("SELECT COUNT(*) n FROM users"),
      byService: by.results.map((r) => [r.service, r.n]),
    };
  }
  async lastOrders(limit = 10) {
    return (await this.q("SELECT * FROM orders ORDER BY id DESC LIMIT ?", limit).all()).results;
  }
  /** Sayt formasi uchun spam cheklovi: bitta IP'dan 10 daqiqada 5 ta so'rov */
  async allowWebHit(ip, limit = 5, windowSec = 600) {
    const now = Math.floor(Date.now() / 1000);
    await this.q("DELETE FROM web_hits WHERE ts<?", now - windowSec).run();
    const c = (await this.q("SELECT COUNT(*) n FROM web_hits WHERE ip=?", ip).first()).n;
    if (c >= limit) return false;
    await this.q("INSERT INTO web_hits(ip, ts) VALUES(?, ?)", ip, now).run();
    return true;
  }
}

// ------------------------------------------------------------------ HTTP
const ALLOWED_ORIGINS = new Set([
  "https://nargizaxon2601.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

function json(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

function corsHeaders(req) {
  const origin = req.headers.get("Origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

const page = (text, status = 200) =>
  new Response(`<!doctype html><meta charset="utf-8"><body style="font:18px sans-serif;padding:24px">${text}</body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

export default {
  async fetch(req, env, ctx, deps = {}) {
    const url = new URL(req.url);
    if (!env.BOT_TOKEN || !env.DB) {
      return page("❌ Sozlama to‘liq emas: BOT_TOKEN (Secret) va DB (D1 baza) bog‘lanmagan.", 500);
    }
    const store = new D1Store(env.DB);
    await store.init();
    const api = telegramApi(env.BOT_TOKEN, deps.apiBase || env.TELEGRAM_API_BASE, deps.fetch);
    const bot = new UchqunBot({ api, store, adminCode: env.ADMIN_CODE });

    if (url.pathname === "/tg" && req.method === "POST") {
      const got = req.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
      if (got !== (await webhookSecret(env.BOT_TOKEN))) return new Response("forbidden", { status: 403 });
      const update = await req.json().catch(() => ({}));
      await bot.handleUpdate(update);
      return new Response("ok");
    }

    if (url.pathname === "/order") {
      const cors = corsHeaders(req);
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (req.method !== "POST") return json({ ok: false }, 405, cors);
      const origin = req.headers.get("Origin");
      if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, error: "origin" }, 403);
      const ip = req.headers.get("CF-Connecting-IP") || "?";
      if (!(await store.allowWebHit(ip))) {
        return json({ ok: false, error: "Juda ko‘p so‘rov. Birozdan so‘ng urinib ko‘ring." }, 429, cors);
      }
      const res = await bot.handleWebOrder(await req.json().catch(() => ({})));
      return json(res, res.ok ? 200 : 400, cors);
    }

    if (url.pathname === "/setup") {
      if (!env.ADMIN_CODE || url.searchParams.get("code") !== env.ADMIN_CODE) {
        return page("❌ Kod noto‘g‘ri. Manzil oxiriga ?code=MAXFIY_KOD qo‘shing.", 403);
      }
      const hook = `${url.origin}/tg`;
      const ok = await api.call("setWebhook", {
        url: hook, secret_token: await webhookSecret(env.BOT_TOKEN),
        allowed_updates: ["message", "callback_query"],
      });
      await bot.setupProfile();
      const me = await api.call("getMe");
      return ok
        ? page(`✅ Tayyor! Bot ulandi: <a href="https://t.me/${me?.username}">@${me?.username}</a><br><br>` +
            `Endi Telegram'da botga <b>/admin MAXFIY_KOD</b> deb yozing.<br><br>` +
            `Sayt formasi uchun manzil: <code>${url.origin}/order</code>`)
        : page("❌ Telegram webhookni qabul qilmadi. BOT_TOKEN to‘g‘riligini tekshiring.", 500);
    }

    return json({ ok: true, bot: BOT_USERNAME, owner_set: (await bot.ownerId()) !== null });
  },
};

// Testlar uchun
export { UchqunBot, D1Store, webhookSecret, ORDER_CHOICES, BTN };
