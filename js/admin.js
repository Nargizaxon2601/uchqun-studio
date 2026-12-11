/* UCHQUN — admin panel. Ma'lumotlar bot serveridan (Cloudflare Worker) olinadi.
   Maxfiy kod faqat sessionStorage'da saqlanadi va har so'rovda X-Admin-Code sarlavhasida yuboriladi. */
const API = "https://uchqun-bot.nargizaxon592.workers.dev";
const KEY = "uchqun_admin_code";
const STATUS = { new: "Qabul qilindi", progress: "Ishlanmoqda", done: "Tayyor", cancelled: "Bekor qilindi" };
const $ = id => document.getElementById(id);
const money = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const fmtDate = iso => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)} ${iso.slice(11, 16)}`.trim();
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

let code = sessionStorage.getItem(KEY) || "";
let orders = [];
let filter = "all";

async function api(path, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(API + "/admin/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { "X-Admin-Code": code, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw Object.assign(new Error("auth"), { code: 401 });
    if (res.status === 429) throw Object.assign(new Error("rate"), { code: 429 });
    if (!res.ok || !data.ok) throw new Error(data.error || res.status);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function setStatus(text, type) {
  const s = $("loginStatus");
  s.textContent = text;
  s.className = "form__status is-" + type;
}

function showDash(on) {
  $("login").hidden = on;
  $("dash").hidden = !on;
  $("topActions").hidden = !on;
}

async function load() {
  try {
    const [sum, ord, rev] = await Promise.all([api("summary"), api("orders"), api("reviews")]);
    orders = ord.orders;
    renderKpis(sum);
    renderCharts(sum);
    renderOrders();
    renderReviews(rev.reviews);
    $("updated").textContent = "Yangilandi: " + new Date().toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" });
    showDash(true);
    return true;
  } catch (e) {
    if (e.code === 401) {
      sessionStorage.removeItem(KEY);
      code = "";
      showDash(false);
      setStatus("Kod noto‘g‘ri.", "err");
    } else if (e.code === 429) {
      showDash(false);
      setStatus("Juda ko‘p noto‘g‘ri urinish. 10 daqiqadan so‘ng qayta urinib ko‘ring.", "err");
    } else {
      setStatus("Server bilan aloqa bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.", "err");
      if (!$("dash").hidden) toast("Yangilab bo‘lmadi: server bilan aloqa yo‘q.");
    }
    return false;
  }
}

/* ---------- ko'rsatkichlar ---------- */
function renderKpis(s) {
  $("kTotal").textContent = s.total;
  $("kSource").textContent = `bot: ${s.bot} · sayt: ${s.sayt}`;
  $("kOpen").textContent = s.byStatus.new + s.byStatus.progress;
  $("kOpenSub").textContent = `yangi: ${s.byStatus.new} · ishlanmoqda: ${s.byStatus.progress}`;
  $("kDone").textContent = s.byStatus.done;
  $("kWeek").textContent = `bugun: ${s.today} · 7 kun: ${s.week} ta yangi`;
  $("kRevenue").textContent = money(s.revenue);
  $("kPipeline").textContent = `so‘m · jarayonda: ${money(s.pipeline)} so‘m`;
  $("kUsers").textContent = s.users;
  $("kReviews").textContent = `fikrlar: ${s.reviews.approved} e’lon · ${s.reviews.pending} kutilmoqda`;
}

/* ---------- grafiklar (SVG, kutubxonasiz) ---------- */
const tip = $("tip");
function showTip(evt, text) {
  tip.textContent = text;
  tip.hidden = false;
  const r = evt.currentTarget.getBoundingClientRect();
  tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + "px";
  tip.style.top = (r.top + window.scrollY - tip.offsetHeight - 8) + "px";
}
const hideTip = () => { tip.hidden = true; };

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= v);
}

function barChart(box, days, field, fmt, integer = false) {
  const W = 560, H = 220, L = 44, R = 8, T = 12, B = 30;
  const raw = Math.max(...days.map(d => d[field]));
  const max = integer ? Math.max(4, Math.ceil(raw / 4) * 4) : niceMax(raw); // butun sonlar uchun 4 ga karrali
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");
  const total = days.reduce((a, d) => a + d[field], 0);
  svg.setAttribute("aria-label", `Oxirgi 14 kunda jami: ${fmt(total)}`);
  const y = v => T + (H - T - B) * (1 - v / max);
  for (let i = 0; i <= 4; i++) {           // yordamchi chiziqlar
    const v = (max / 4) * i;
    const line = document.createElementNS(ns, "line");
    Object.entries({ x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" + (i === 0 ? " base" : "") }).forEach(([k, val]) => line.setAttribute(k, val));
    svg.append(line);
    const t = document.createElementNS(ns, "text");
    Object.entries({ x: L - 6, y: y(v) + 4, class: "tick", "text-anchor": "end" }).forEach(([k, val]) => t.setAttribute(k, val));
    t.textContent = fmt(v, true);
    svg.append(t);
  }
  const slot = (W - L - R) / days.length;
  const bw = Math.min(22, slot - 6);
  days.forEach((d, i) => {
    const x = L + slot * i + (slot - bw) / 2;
    const h = (H - T - B) * (d[field] / max);
    const g = document.createElementNS(ns, "g");
    g.setAttribute("class", "bar");
    g.setAttribute("tabindex", "0");
    const label = `${d.date.slice(8, 10)}.${d.date.slice(5, 7)}: ${fmt(d[field])}`;
    g.setAttribute("aria-label", label);
    const hit = document.createElementNS(ns, "rect");   // kattaroq sichqoncha maydoni
    Object.entries({ x: L + slot * i, y: T, width: slot, height: H - T - B, class: "hit" }).forEach(([k, val]) => hit.setAttribute(k, val));
    g.append(hit);
    if (h > 0) {
      const r = Math.min(4, h / 2, bw / 2);
      const p = document.createElementNS(ns, "path");     // yuqori burchaklari yumaloq ustun
      const top = y(d[field]), bot = y(0);
      p.setAttribute("d", `M${x},${bot} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${bot} Z`);
      p.setAttribute("class", "mark");
      g.append(p);
    }
    if (i % 2 === 1 || days.length <= 7) {
      const t = document.createElementNS(ns, "text");
      Object.entries({ x: x + bw / 2, y: H - 10, class: "tick", "text-anchor": "middle" }).forEach(([k, val]) => t.setAttribute(k, val));
      t.textContent = `${d.date.slice(8, 10)}.${d.date.slice(5, 7)}`;
      g.append(t);
    }
    g.addEventListener("mouseenter", e => showTip(e, label));
    g.addEventListener("focus", e => showTip(e, label));
    g.addEventListener("mouseleave", hideTip);
    g.addEventListener("blur", hideTip);
    svg.append(g);
  });
  box.replaceChildren(svg);
}

function hbars(box, rows) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  box.replaceChildren(...rows.map(([name, n]) => {
    const row = el("div", "hbar");
    row.append(el("span", "hbar__name", name));
    const track = el("span", "hbar__track");
    const fill = el("span", "hbar__fill");
    fill.style.width = (n / max) * 100 + "%";
    track.append(fill);
    row.append(track, el("b", "hbar__val", String(n)));
    return row;
  }));
}

function renderCharts(s) {
  const short = (v, axis) => axis && v >= 1000000 ? (v / 1000000).toLocaleString("ru-RU") + " mln" :
    axis && v >= 1000 ? Math.round(v / 1000) + " ming" : money(v) + (axis ? "" : " so‘m");
  barChart($("chOrders"), s.days, "orders", (v, axis) => axis ? String(v) : `${v} ta buyurtma`, true);
  barChart($("chRevenue"), s.days, "revenue", short);
  hbars($("chStatus"), Object.keys(STATUS).map(k => [STATUS[k], s.byStatus[k] || 0]));
  hbars($("chService"), s.byService.length ? s.byService.map(([name, n]) => [name || "—", n]) : [["Hozircha buyurtma yo‘q", 0]]);
}

/* ---------- buyurtmalar jadvali ---------- */
function renderOrders() {
  const list = filter === "all" ? orders : orders.filter(o => o.status === filter);
  $("ordersEmpty").hidden = list.length > 0;
  $("ordersBody").replaceChildren(...list.map(o => {
    const tr = el("tr");
    tr.append(el("td", "num", String(o.id)), el("td", "nowrap", fmtDate(o.created_at)),
      el("td", "", o.source === "bot" ? "Telegram" : "Sayt"), el("td", "", o.service || "—"));
    const who = el("td");
    who.append(el("b", "", o.name || "—"), el("br"));
    const tel = el("a", "link", o.phone || "");
    tel.href = "tel:" + (o.phone || "").replace(/[^\d+]/g, "");
    who.append(tel);
    if (o.username) {
      who.append(el("br"));
      const tg = el("a", "link", "@" + o.username);
      tg.href = "https://t.me/" + o.username;
      tg.target = "_blank";
      tg.rel = "noopener";
      who.append(tg);
    }
    const det = el("td", "details", o.details || "—");
    const priceTd = el("td");
    const price = el("input", "admin-input");
    price.type = "number"; price.min = "0"; price.step = "1000"; price.inputMode = "numeric";
    price.value = o.price ?? "";
    price.placeholder = "—";
    price.setAttribute("aria-label", `Buyurtma №${o.id} narxi`);
    price.addEventListener("change", () => save(o, { price: price.value === "" ? null : Number(price.value) }, price));
    priceTd.append(price);
    const stTd = el("td");
    const sel = el("select", "admin-input st-" + o.status);
    sel.setAttribute("aria-label", `Buyurtma №${o.id} holati`);
    Object.entries(STATUS).forEach(([k, v]) => {
      const op = el("option", "", v);
      op.value = k;
      op.selected = k === o.status;
      sel.append(op);
    });
    sel.addEventListener("change", () => save(o, { status: sel.value }, sel));
    stTd.append(sel);
    tr.append(who, det, priceTd, stTd);
    return tr;
  }));
}

async function save(o, patch, input) {
  input.disabled = true;
  try {
    const res = await api("order", { id: o.id, ...patch });
    Object.assign(o, res.order);
    toast(`№${o.id} saqlandi` + (patch.status && o.source === "bot" ? " · mijozga xabar yuborildi" : ""));
    const sum = await api("summary");
    renderKpis(sum);
    renderCharts(sum);
    renderOrders();
  } catch {
    toast("Saqlab bo‘lmadi. Qayta urinib ko‘ring.");
    renderOrders();
  } finally {
    input.disabled = false;
  }
}

/* ---------- fikrlar ---------- */
function renderReviews(list) {
  $("reviewsEmpty").hidden = list.length > 0;
  const label = { pending: "Kutilmoqda", approved: "Saytda", rejected: "Rad etilgan" };
  $("reviewsList").replaceChildren(...list.map(r => {
    const c = el("article", "admin-review is-" + r.status);
    c.append(el("div", "admin-review__stars", "★".repeat(r.rating) + "☆".repeat(5 - r.rating)));
    c.append(el("p", "", r.text || "(matnsiz baho)"));
    c.append(el("small", "", `${r.name || "Mijoz"} · buyurtma №${r.order_id} · ${fmtDate(r.created_at)} · ${label[r.status]}`));
    const act = el("div", "admin-review__act");
    [["approved", "Saytda e’lon qilish"], ["rejected", "Rad etish"]].forEach(([st, txt]) => {
      if (r.status === st) return;
      const b = el("button", "btn btn--outline admin-btn", txt);
      b.type = "button";
      b.addEventListener("click", async () => {
        b.disabled = true;
        try {
          await api("review", { id: r.id, status: st });
          r.status = st;
          renderReviews(list);
          toast(st === "approved" ? "Fikr saytda e’lon qilindi" : "Fikr rad etildi");
        } catch { toast("Saqlab bo‘lmadi."); b.disabled = false; }
      });
      act.append(b);
    });
    c.append(act);
    return c;
  }));
}

/* ---------- boshqaruv ---------- */
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  code = e.target.code.value.trim();
  if (!code) return setStatus("Kodni kiriting.", "err");
  setStatus("Tekshirilmoqda...", "ok");
  if (await load()) {
    sessionStorage.setItem(KEY, code);
    setStatus("", "ok");
  }
});
$("refresh").addEventListener("click", load);
$("logout").addEventListener("click", () => {
  sessionStorage.removeItem(KEY);
  code = "";
  showDash(false);
});
document.querySelectorAll(".admin-tab").forEach(b => b.addEventListener("click", () => {
  filter = b.dataset.f;
  document.querySelectorAll(".admin-tab").forEach(x => x.classList.toggle("is-active", x === b));
  renderOrders();
}));
if (code) load();

function toast(text) {
  let t = document.querySelector(".toast");
  if (!t) {
    t = el("div", "toast");
    t.setAttribute("role", "status");
    document.body.append(t);
  }
  t.textContent = text;
  t.classList.add("is-show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("is-show"), 2600);
}
