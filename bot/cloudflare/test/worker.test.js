// Worker'ni soxta D1 (node:sqlite) va soxta Telegram bilan sinash:  node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { webhookSecret, ORDER_CHOICES, BTN } from "../worker.js";

// --- D1 API'ning kichik o'xshashi
class FakeD1 {
  constructor() { this.db = new DatabaseSync(":memory:"); }
  prepare(sql) {
    const db = this.db;
    const stmt = { sql, args: [] };
    stmt.bind = (...a) => ({ ...stmt, args: a, bind: stmt.bind, first: stmt.first, all: stmt.all, run: stmt.run });
    stmt.first = function () { return Promise.resolve(db.prepare(this.sql).get(...this.args) ?? null); };
    stmt.all = function () { return Promise.resolve({ results: db.prepare(this.sql).all(...this.args) }); };
    stmt.run = function () {
      const r = db.prepare(this.sql).run(...this.args);
      return Promise.resolve({ meta: { last_row_id: Number(r.lastInsertRowid) } });
    };
    return stmt;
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

const env = { BOT_TOKEN: "123:TEST", ADMIN_CODE: "sirli-kod", DB: new FakeD1() };
const deps = { fetch: fakeFetch, apiBase: "http://tg.test" };
const BASE = "https://uchqun-bot.example.workers.dev";
const OWNER = { id: 111, first_name: "Nargiza", username: "owner" };
const CLIENT = { id: 222, first_name: "Aziz", username: "aziz_cafe" };
let n = 0;

const call = (path, init = {}) => worker.fetch(new Request(BASE + path, init), env, {}, deps);
async function tg(update) {
  calls.length = 0;
  const secret = await webhookSecret(env.BOT_TOKEN);
  const r = await call("/tg", { method: "POST", body: JSON.stringify(update),
    headers: { "X-Telegram-Bot-Api-Secret-Token": secret } });
  assert.equal(r.status, 200);
  return calls.filter(([m]) => m === "sendMessage").map(([, p]) => p);
}
const msg = (user, text, contact) => ({ update_id: ++n, message: {
  message_id: n, from: user, chat: { id: user.id, type: "private" }, ...(text != null ? { text } : {}),
  ...(contact ? { contact } : {}) } });
const cb = (user, data) => ({ update_id: ++n, callback_query: {
  id: String(n), from: user, data, message: { message_id: 5, chat: { id: user.id } } } });

test("setup: kod bilan webhook o'rnatiladi", async () => {
  let r = await call("/setup?code=xato");
  assert.equal(r.status, 403);
  calls.length = 0;
  r = await call("/setup?code=sirli-kod");
  assert.equal(r.status, 200);
  const hook = calls.find(([m]) => m === "setWebhook")[1];
  assert.equal(hook.url, BASE + "/tg");
  assert.equal(hook.secret_token, await webhookSecret(env.BOT_TOKEN));
  assert.ok(calls.some(([m]) => m === "setMyCommands"));
  assert.match(await r.text(), /Tayyor/);
});

test("maxfiy sarlavhasiz so'rov rad etiladi", async () => {
  const r = await call("/tg", { method: "POST", body: "{}" });
  assert.equal(r.status, 403);
});

test("admin va menyular", async () => {
  assert.match((await tg(msg(OWNER, "/admin xato")))[0].text, /noto‘g‘ri/);
  assert.match((await tg(msg(OWNER, "/admin sirli-kod")))[0].text, /egasi/);
  let out = await tg(msg(CLIENT, "/start"));
  assert.match(out[0].text, /Aziz/);
  assert.equal(out[0].reply_markup.keyboard[0][0].text, BTN.services);
  assert.match((await tg(msg(CLIENT, BTN.services)))[0].text, /Virtual qahramonlar/);
  out = await tg(msg(CLIENT, BTN.prices));
  assert.match(out[0].text, /1 500 000 so‘m/);
  assert.match(out[0].text, /shartli/);
  assert.match((await tg(msg(CLIENT, BTN.contact)))[0].text, /Farg‘ona/);
  assert.doesNotMatch((await tg(msg(CLIENT, "/stats")))[0].text, /statistikasi/);
});

test("to'liq buyurtma oqimi", async () => {
  let out = await tg(msg(CLIENT, BTN.order));
  const kb = out.at(-1).reply_markup.inline_keyboard.flat();
  assert.equal(kb.length, ORDER_CHOICES.length);
  out = await tg(cb(CLIENT, "svc:2"));
  assert.match(out.at(-1).text, /2\/4/);
  assert.match((await tg(msg(CLIENT, "A")))[0].text, /2–60/);
  out = await tg(msg(CLIENT, "Aziz Karimov <b>"));
  assert.equal(out[0].reply_markup.keyboard[0][0].request_contact, true);
  assert.match((await tg(msg(CLIENT, "salom")))[0].text, /noto‘g‘ri/);
  out = await tg(msg(CLIENT, null, { phone_number: "998901234567", user_id: 222 }));
  assert.match(out[0].text, /4\/4/);
  out = await tg(msg(CLIENT, "Kafe uchun 3 ta reels"));
  assert.match(out.at(-1).text, /Aziz Karimov &lt;b&gt;/);
  assert.match(out.at(-1).text, /\+998901234567/);
  out = await tg(cb(CLIENT, "confirm:yes"));
  assert.match(out.find((o) => o.chat_id === 222).text, /№1.*qabul qilindi/s);
  const owner = out.find((o) => o.chat_id === 111).text;
  assert.match(owner, /Yangi buyurtma №1/);
  assert.match(owner, /AI reklama roligi/);
});

test("saytdan kelgan havola va bekor qilish", async () => {
  await tg(msg(CLIENT, "/start svc_3"));
  const st = env.DB.db.prepare("SELECT state, data FROM states WHERE user_id=222").get();
  assert.equal(st.state, "name");
  assert.equal(JSON.parse(st.data).service, "Grafik dizayn");
  assert.match((await tg(msg(CLIENT, BTN.cancel)))[0].text, /bekor/);
  await tg(msg(CLIENT, "/buyurtma"));
  assert.match((await tg(msg(CLIENT, BTN.prices)))[0].text, /Xizmat paketlari/);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) n FROM states").get().n, 0);
});

test("sayt formasi /order", async () => {
  const site = { Origin: "https://nargizaxon2601.github.io", "Content-Type": "application/json" };
  calls.length = 0;
  let r = await call("/order", { method: "POST", headers: site, body: JSON.stringify({
    service: "BUSINESS paketi", name: "Dilnoza", phone: "+998 91 555 44 33", message: "Do‘kon" }) });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, id: 2 });
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), site.Origin);
  assert.match(calls.find(([m, p]) => m === "sendMessage" && p.chat_id === 111)[1].text, /Sayt formasi/);
  r = await call("/order", { method: "POST", headers: site, body: JSON.stringify({ name: "Ali", phone: "1" }) });
  assert.equal(r.status, 400);
  r = await call("/order", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" });
  assert.equal(r.status, 403);
  r = await call("/order", { method: "OPTIONS", headers: site });
  assert.equal(r.status, 204);
});

test("/stats va /oxirgi faqat egasi uchun", async () => {
  const text = (await tg(msg(OWNER, "/stats")))[0].text;
  assert.match(text, /Jami buyurtmalar: <b>2<\/b>/);
  assert.match(text, /Telegram bot orqali: 1/);
  assert.match(text, /Sayt formasi orqali: 1/);
  assert.match((await tg(msg(OWNER, "/oxirgi")))[0].text, /Dilnoza/);
});

test("spam cheklovi", async () => {
  const h = { Origin: "https://nargizaxon2601.github.io", "CF-Connecting-IP": "9.9.9.9" };
  let last;
  for (let i = 0; i < 7; i++) {
    last = await call("/order", { method: "POST", headers: h, body: JSON.stringify({ name: "Ali", phone: "1" }) });
  }
  assert.equal(last.status, 429);
});
