// Worker'ni soxta D1 (node:sqlite) va soxta Telegram bilan sinash:  node --test test/worker.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { webhookSecret, ORDER_CHOICES, T } from "../worker.js";

// --- D1 API'ning kichik o'xshashi
class FakeD1 {
  constructor() { this.db = new DatabaseSync(":memory:"); }
  prepare(sql) {
    const db = this.db;
    const make = (args) => ({
      bind: (...a) => make(a),
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => ({ meta: { last_row_id: Number(db.prepare(sql).run(...args).lastInsertRowid) } }),
    });
    return make([]);
  }
  async batch(stmts) { for (const s of stmts) await s.run(); }
}

const calls = [];
const fakeFetch = async (url, init) => {
  const method = url.split("/").pop();
  const params = JSON.parse(init.body);
  calls.push([method, params]);
  let result = true;
  if (method === "sendMessage") result = { message_id: calls.length };
  if (method === "getMe") result = { id: 1, username: "UchqunStudio_bot" };
  return new Response(JSON.stringify({ ok: true, result }));
};

// Eski (1-versiya) baza: migratsiya sinovi uchun
const d1 = new FakeD1();
d1.db.exec(`CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, source TEXT NOT NULL,
  service TEXT, name TEXT, phone TEXT, details TEXT, user_id INTEGER, username TEXT);
  CREATE TABLE users (user_id INTEGER PRIMARY KEY, first_name TEXT, username TEXT, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
  INSERT INTO orders(created_at, source, service, name, phone, details) VALUES('2026-12-11T20:00:00','sayt','Reels video','Eski','+998901110000','');`);

const env = { BOT_TOKEN: "123:TEST", ADMIN_CODE: "sirli-kod", DB: d1 };
const deps = { fetch: fakeFetch, apiBase: "http://tg.test" };
const BASE = "https://uchqun-bot.example.workers.dev";
const SITE = "https://nargizaxon2601.github.io";
const OWNER = { id: 111, first_name: "Nargiza", username: "owner" };
const CLIENT = { id: 222, first_name: "Aziz", username: "aziz_cafe", language_code: "ru" };
let n = 0;

const call = (path, init = {}) => worker.fetch(new Request(BASE + path, init), env, {}, deps);
const sent = () => calls.filter(([m]) => m === "sendMessage").map(([, p]) => p);
async function tg(update) {
  calls.length = 0;
  const r = await call("/tg", { method: "POST", body: JSON.stringify(update),
    headers: { "X-Telegram-Bot-Api-Secret-Token": await webhookSecret(env.BOT_TOKEN) } });
  assert.equal(r.status, 200);
  return sent();
}
const msg = (user, text, contact) => ({ update_id: ++n, message: {
  message_id: n, from: user, chat: { id: user.id, type: "private" }, ...(text != null ? { text } : {}),
  ...(contact ? { contact } : {}) } });
const cb = (user, data) => ({ update_id: ++n, callback_query: {
  id: String(n), from: user, data, message: { message_id: 5, chat: { id: user.id } } } });
const admin = (route, body) => call("/admin/api/" + route, {
  method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
  headers: { Origin: SITE, "X-Admin-Code": "sirli-kod", "Content-Type": "application/json" } });

test("setup va eski bazani yangilash (migratsiya)", async () => {
  assert.equal((await call("/setup?code=xato")).status, 403);
  calls.length = 0;
  const r = await call("/setup?code=sirli-kod");
  assert.equal(r.status, 200);
  const hook = calls.find(([m]) => m === "setWebhook")[1];
  assert.equal(hook.url, BASE + "/tg");
  assert.equal(calls.filter(([m]) => m === "setMyCommands").length, 3); // 3 til
  const old = d1.db.prepare("SELECT * FROM orders WHERE id=1").get();
  assert.equal(old.status, "new"); // eski buyurtma saqlandi va holat oldi
  assert.equal((await call("/tg", { method: "POST", body: "{}" })).status, 403);
});

test("til: Telegram tilidan aniqlanadi va o'zgartiriladi", async () => {
  await tg(msg(OWNER, "/admin sirli-kod"));
  let out = await tg(msg(CLIENT, "/start"));
  assert.match(out[0].text, /Здравствуйте/);
  assert.equal(out[0].reply_markup.keyboard[0][0].text, T.ru.b_services);
  out = await tg(msg(CLIENT, T.ru.b_lang));
  assert.equal(out[0].reply_markup.inline_keyboard[0].length, 3);
  out = await tg(cb(CLIENT, "lang:en"));
  assert.equal(out.at(-1).reply_markup.keyboard[0][0].text, T.en.b_services);
  assert.match((await tg(msg(CLIENT, T.en.b_prices)))[0].text, /1,500,000 UZS/);
  // o'zbekcha tugma ham ishlaydi
  assert.match((await tg(msg(CLIENT, T.uz.b_contact)))[0].text, /Fergana/);
});

test("buyurtma, holat o'zgarishi, mijozga xabar va fikr", async () => {
  let out = await tg(msg(CLIENT, T.en.b_order));
  assert.equal(out.at(-1).reply_markup.inline_keyboard.flat().length, ORDER_CHOICES.length);
  await tg(cb(CLIENT, "svc:7")); // BUSINESS paketi
  await tg(msg(CLIENT, "Aziz Karimov"));
  await tg(msg(CLIENT, null, { phone_number: "998901234567", user_id: 222 }));
  out = await tg(msg(CLIENT, T.en.b_skip));
  assert.match(out.at(-1).text, /BUSINESS package/);
  out = await tg(cb(CLIENT, "confirm:yes"));
  assert.match(out.find((o) => o.chat_id === 222).text, /#2/);
  const ownerMsg = out.find((o) => o.chat_id === 111);
  assert.match(ownerMsg.text, /Buyurtma №2/);
  assert.match(ownerMsg.text, /900 000 so‘m/);
  assert.ok(ownerMsg.reply_markup.inline_keyboard.flat().some((b) => b.callback_data === "st:2:done"));

  // Mijoz o'z buyurtmalarini ko'radi
  assert.match((await tg(msg(CLIENT, T.en.b_track)))[0].text, /#?№2.*\n.*Received/s);
  // Begona odam egasi tugmasini bosolmaydi
  await tg(cb(CLIENT, "st:2:done"));
  assert.equal(d1.db.prepare("SELECT status FROM orders WHERE id=2").get().status, "new");
  // Egasi "Ishlanmoqda" -> mijozga xabar
  await tg(cb(OWNER, "st:2:progress"));
  let toClient = sent().filter((o) => o.chat_id === 222);
  assert.match(toClient[0].text, /In progress/);
  // "Tayyor" -> xabar + baho so'rovi
  await tg(cb(OWNER, "st:2:done"));
  toClient = sent().filter((o) => o.chat_id === 222);
  assert.match(toClient[0].text, /Ready/);
  assert.equal(toClient[1].reply_markup.inline_keyboard[0].length, 5);
  // Baho va fikr
  await tg(cb(CLIENT, "rate:2:5"));
  out = await tg(msg(CLIENT, "Juda zo‘r <b>ish</b>!"));
  assert.match(out.find((o) => o.chat_id === 222).text, /review has been received/);
  const ownerRv = out.find((o) => o.chat_id === 111);
  assert.match(ownerRv.text, /Juda zo‘r &lt;b&gt;ish/);
  // tasdiqlanmaguncha saytda ko'rinmaydi
  let rv = await (await call("/reviews", { headers: { Origin: SITE } })).json();
  assert.equal(rv.reviews.length, 0);
  await tg(cb(OWNER, "rv:1:approved"));
  rv = await (await call("/reviews", { headers: { Origin: SITE } })).json();
  assert.equal(rv.reviews.length, 1);
  assert.equal(rv.reviews[0].rating, 5);
  assert.equal(rv.reviews[0].name, "Aziz");
  assert.equal(rv.reviews[0].phone, undefined);
  // ikkinchi marta fikr qoldirib bo'lmaydi
  assert.match((await tg(cb(CLIENT, "rate:2:1")))[0].text, /already/);
});

test("sayt: buyurtma, narx, holatni kuzatish", async () => {
  const h = { Origin: SITE, "Content-Type": "application/json", "CF-Connecting-IP": "1.1.1.1" };
  calls.length = 0;
  let r = await call("/order", { method: "POST", headers: h, body: JSON.stringify({
    service: "Reels video", name: "Dilnoza", phone: "+998 91 555 44 33", message: "3 ta", price: "360000", lang: "ru" }) });
  assert.equal(r.status, 200);
  const { id } = await r.json();
  assert.equal(id, 3);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.match(sent().find((p) => p.chat_id === 111).text, /360 000 so‘m/);

  r = await call(`/status?id=${id}&phone=4433`, { headers: h });
  let s = await r.json();
  assert.equal(s.status, "new");
  assert.equal(s.name, undefined); // shaxsiy ma'lumot qaytmaydi
  assert.equal((await call(`/status?id=${id}&phone=0000`, { headers: h })).status, 404);
  assert.equal((await call(`/status?id=999&phone=4433`, { headers: h })).status, 404);

  assert.equal((await call("/order", { method: "POST", headers: h,
    body: JSON.stringify({ name: "Ali", phone: "1" }) })).status, 400);
  assert.equal((await call("/order", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" })).status, 403);
  assert.equal((await call("/order", { method: "OPTIONS", headers: { Origin: SITE } })).status, 204);
});

test("admin API: kod, ro'yxat, holat va narxni o'zgartirish", async () => {
  assert.equal((await call("/admin/api/summary", { headers: { Origin: SITE, "X-Admin-Code": "xato" } })).status, 401);
  let r = await admin("summary");
  assert.equal(r.status, 200);
  let s = await r.json();
  assert.equal(s.total, 3);
  assert.equal(s.byStatus.done, 1);
  assert.equal(s.revenue, 900000);
  assert.equal(s.days.length, 14);
  assert.equal(s.reviews.approved, 1);

  const orders = (await (await admin("orders")).json()).orders;
  assert.equal(orders.length, 3);
  r = await admin("order", { id: 3, status: "done", price: 400000 });
  assert.equal(r.status, 200);
  s = await (await admin("summary")).json();
  assert.equal(s.revenue, 1300000);
  assert.equal((await admin("order", { id: 3, status: "xato" })).status, 400);
  assert.equal((await admin("order", { id: 3, price: -5 })).status, 400);

  const rvs = (await (await admin("reviews")).json()).reviews;
  assert.equal(rvs.length, 1);
  await admin("review", { id: 1, status: "rejected" });
  assert.equal((await (await call("/reviews", { headers: { Origin: SITE } })).json()).reviews.length, 0);

  // /stats botda
  const text = (await tg(msg(OWNER, "/stats")))[0].text;
  assert.match(text, /Jami buyurtmalar: <b>3<\/b>/);
  assert.match(text, /Tushum.*1 300 000/);
});

test("admin kodini taxmin qilish bloklanadi", async () => {
  const h = { Origin: SITE, "X-Admin-Code": "xato", "CF-Connecting-IP": "6.6.6.6" };
  let last;
  for (let i = 0; i < 12; i++) last = await call("/admin/api/summary", { headers: h });
  assert.equal(last.status, 429);
  const ok = await call("/admin/api/summary", { headers: { ...h, "X-Admin-Code": "sirli-kod" } });
  assert.equal(ok.status, 429); // to'g'ri kod bilan ham vaqtincha bloklangan
});

test("spam cheklovi (sayt formasi)", async () => {
  const h = { Origin: SITE, "CF-Connecting-IP": "9.9.9.9" };
  let last;
  for (let i = 0; i < 7; i++) last = await call("/order", { method: "POST", headers: h, body: JSON.stringify({ name: "Ali", phone: "1" }) });
  assert.equal(last.status, 429);
});
