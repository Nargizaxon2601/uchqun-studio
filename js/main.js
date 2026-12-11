/* UCHQUN — sayt skriptlari */

/* ====== SOZLAMALAR ====== */
const CONFIG = {
  telegramBotUrl: "https://t.me/UchqunStudio_bot",
  // Bot serveri (Cloudflare Workers). Token bu yerda YO‘Q, u faqat serverda saqlanadi.
  // Bo‘sh bo‘lsa, forma mijozni tanlangan xizmat bilan Telegram botga yo‘naltiradi.
  apiBase: "https://uchqun-bot.nargizaxon592.workers.dev",
  phone: "",               // masalan: "+998 90 123 45 67"
  email: ""                // masalan: "info@uchqun.uz"
};

/* So‘rov: vaqt chegarasi bilan (internet sekin bo‘lsa, sahifa “osilib” qolmasin) */
async function api(path, options = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(CONFIG.apiBase + path, { ...options, signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

function openBot(payload) {
  const url = CONFIG.telegramBotUrl + "?start=" + payload;
  const win = window.open(url, "_blank");
  if (win) win.opener = null; else location.href = url;
}

const fmtDate = iso => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}` + (iso.length > 10 ? " " + iso.slice(11, 16) : "");
};

document.addEventListener("DOMContentLoaded", () => {
  /* Til */
  applyLang(initialLang());
  document.querySelectorAll(".lang__btn").forEach(b => b.addEventListener("click", () => applyLang(b.dataset.lang)));

  const header = document.getElementById("header");
  const nav = document.getElementById("nav");
  const burger = document.getElementById("burger");

  /* Header fon (scroll) */
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 10);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* Mobil menyu */
  const closeMenu = () => {
    nav.classList.remove("is-open");
    burger.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
  };
  burger.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    burger.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", String(open));
  });
  nav.querySelectorAll("a").forEach(a => a.addEventListener("click", closeMenu));

  /* Faol menyu bandi */
  const links = [...document.querySelectorAll(".nav__link")];
  const sections = links.map(l => document.querySelector(l.getAttribute("href"))).filter(Boolean);
  const setActive = () => {
    const y = window.scrollY + window.innerHeight * 0.35;
    let current = sections[0];
    sections.forEach(s => { if (s.offsetTop <= y) current = s; });
    links.forEach(l => l.classList.toggle("is-active", l.getAttribute("href") === "#" + current.id));
  };
  setActive();
  window.addEventListener("scroll", setActive, { passive: true });

  /* Telegram bot havolalari */
  document.querySelectorAll(".js-bot-link, [data-contact='telegram']").forEach(a => {
    a.href = CONFIG.telegramBotUrl + "?start=sayt";
    a.target = "_blank";
    a.rel = "noopener";
  });
  document.querySelectorAll(".js-bot-track").forEach(a => {
    a.href = CONFIG.telegramBotUrl + "?start=track";
    a.target = "_blank";
    a.rel = "noopener";
  });

  /* Kontaktlar */
  const phoneCard = document.querySelector("[data-contact='phone']");
  if (CONFIG.phone) {
    phoneCard.href = "tel:" + CONFIG.phone.replace(/\s/g, "");
    phoneCard.querySelector("small").textContent = CONFIG.phone;
  } else phoneCard.addEventListener("click", e => e.preventDefault());
  const mailCard = document.querySelector("[data-contact='email']");
  if (CONFIG.email) {
    mailCard.href = "mailto:" + CONFIG.email;
    mailCard.querySelector("small").textContent = CONFIG.email;
  } else mailCard.addEventListener("click", e => e.preventDefault());

  /* Portfolio filtri */
  const filters = document.querySelectorAll(".filter");
  const works = document.querySelectorAll(".work");
  const applyFilter = f => {
    filters.forEach(b => b.classList.toggle("is-active", b.dataset.filter === f));
    works.forEach(w => w.classList.toggle("is-hidden", f !== "all" && !w.dataset.cat.split(" ").includes(f)));
  };
  filters.forEach(btn => btn.addEventListener("click", () => applyFilter(btn.dataset.filter)));
  document.querySelectorAll(".js-show-serial").forEach(b => b.addEventListener("click", () => applyFilter("serial")));
  works.forEach(w => w.addEventListener("click", () => toast(t("Bu namunaviy ish. To‘liq videolar tez orada qo‘shiladi."))));

  /* Paket tanlash -> formaga */
  const form = document.getElementById("orderForm");
  const serviceSelect = document.getElementById("serviceSelect");
  document.querySelectorAll(".js-choose").forEach(btn => btn.addEventListener("click", () => {
    serviceSelect.value = btn.dataset.plan + " paketi";
    delete form.dataset.price;
  }));

  /* ====== Narx kalkulyatori (shartli hisob) ====== */
  const calc = {
    service: document.getElementById("calcService"),
    qty: document.getElementById("calcQty"),
    total: document.getElementById("calcTotal"),
    brk: document.getElementById("calcBreak"),
    hint: document.getElementById("calcHint"),
    unit: document.getElementById("calcUnit"),
    order: document.getElementById("calcOrder"),
  };
  const BUSINESS_PRICE = 900000;
  const calcState = () => {
    const opt = calc.service.selectedOptions[0];
    const qty = Math.min(20, Math.max(1, parseInt(calc.qty.value, 10) || 1));
    const speed = Number(document.querySelector("input[name=speed]:checked").value);
    const unitPrice = Number(opt.dataset.price);
    return { opt, qty, speed, unitPrice, total: Math.round(unitPrice * qty * speed / 1000) * 1000 };
  };
  const renderCalc = () => {
    const s = calcState();
    const speedName = s.speed > 1 ? t("tezkor (+30%)") : t("standart");
    calc.total.textContent = formatMoney(s.total);
    calc.brk.textContent = t("{qty} × {price}, {speed} muddat", { qty: s.qty, price: formatMoney(s.unitPrice), speed: speedName });
    calc.unit.textContent = t("Birlik narxi: {price} / {unit}", { price: formatMoney(s.unitPrice), unit: t(s.opt.dataset.unit) });
    const showHint = s.total > 300000 && s.opt.value !== "1";
    calc.hint.hidden = !showHint;
    if (showHint) calc.hint.textContent = t("Maslahat: bir nechta xizmat kerak bo‘lsa, paketlar foydaliroq. Masalan, BUSINESS paketi (3 Reels, 5 dizayn, ssenariy, kontent reja) — {price}.", { price: formatMoney(BUSINESS_PRICE) });
  };
  calc.service.addEventListener("change", renderCalc);
  calc.qty.addEventListener("input", renderCalc);
  calc.qty.addEventListener("change", () => { calc.qty.value = calcState().qty; renderCalc(); });
  document.querySelectorAll("input[name=speed]").forEach(r => r.addEventListener("change", renderCalc));
  document.querySelectorAll(".qty__btn").forEach(b => b.addEventListener("click", () => {
    calc.qty.value = Math.min(20, Math.max(1, calcState().qty + Number(b.dataset.step)));
    renderCalc();
  }));
  calc.order.addEventListener("click", () => {
    const s = calcState();
    const uzName = s.opt.dataset.uz || s.opt.textContent; // o‘zbekcha nom (forma qiymati)
    serviceSelect.value = uzName.trim();
    form.dataset.price = s.total;
    form.dataset.priceService = serviceSelect.value;
    form.message.value = t("Kalkulyator: {qty} × {service}, {speed} muddat. Taxminiy narx: {total} (shartli hisob).", {
      qty: s.qty, service: s.opt.textContent.trim(),
      speed: s.speed > 1 ? t("tezkor (+30%)") : t("standart"), total: formatMoney(s.total),
    });
  });
  renderCalc();

  /* ====== Buyurtma formasi ====== */
  const status = document.getElementById("formStatus");
  const setStatus = (el, text, type) => {
    el.textContent = text;
    el.className = "form__status is-" + type;
  };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const nameOk = data.name.trim().length >= 2;
    const phoneOk = /^\+?[\d\s()-]{9,}$/.test(data.phone.trim());
    form.name.classList.toggle("is-invalid", !nameOk);
    form.phone.classList.toggle("is-invalid", !phoneOk);
    if (!nameOk || !phoneOk) {
      setStatus(status, t("Iltimos, ism va telefon raqamni to‘g‘ri kiriting."), "err");
      return;
    }
    // Kalkulyator narxi faqat o‘sha xizmat tanlangan bo‘lsa yuboriladi
    if (form.dataset.price && form.dataset.priceService === data.service) data.price = form.dataset.price;
    data.lang = currentLang;

    if (!CONFIG.apiBase) {
      setStatus(status, t("Rahmat! Buyurtmani yakunlash uchun Telegram botimiz ochilmoqda..."), "ok");
      openBot(botPayload(data.service));
      return;
    }
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    setStatus(status, t("Yuborilmoqda..."), "ok");
    try {
      const { status: code, data: out } = await api("/order", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (code !== 200 || !out.ok) throw new Error(out.error || code);
      setStatus(status, t("Rahmat! Buyurtmangiz №{id} yuborildi. 24 soat ichida bog‘lanamiz. Holatini «Buyurtma holati» bo‘limida kuzatishingiz mumkin.", { id: out.id }), "ok");
      trackForm.id.value = out.id;
      trackForm.phone.value = data.phone.replace(/\D/g, "").slice(-4);
      form.reset();
      delete form.dataset.price;
    } catch {
      // Server javob bermasa, buyurtma Telegram botda yakunlanadi
      setStatus(status, t("Server bilan aloqa bo‘lmadi. Buyurtmani Telegram botda yakunlash uchun bot ochilmoqda..."), "err");
      openBot(botPayload(data.service));
    } finally {
      btn.disabled = false;
    }
  });
  function botPayload(service) {
    const idx = [...serviceSelect.options].findIndex(o => o.value === service);
    return idx >= 0 ? "svc_" + idx : "order";
  }

  /* ====== Buyurtma holatini kuzatish ====== */
  const trackForm = document.getElementById("trackForm");
  const trackStatus = document.getElementById("trackStatus");
  const trackResult = document.getElementById("trackResult");
  let lastTrack = null;
  const renderTrack = () => {
    if (!lastTrack) return;
    const o = lastTrack;
    const svcOpt = [...serviceSelect.options].find(x => x.value === o.service);
    document.getElementById("trackTitle").textContent =
      t("Buyurtma №{id} · {service}", { id: o.id, service: svcOpt ? svcOpt.textContent : o.service });
    const order = ["new", "progress", "done"];
    const idx = order.indexOf(o.status);
    document.querySelectorAll("#trackSteps li").forEach((li, i) => {
      li.classList.toggle("is-done", idx >= 0 && i <= idx);
      li.classList.toggle("is-current", i === idx);
    });
    trackResult.classList.toggle("is-cancelled", o.status === "cancelled");
    document.getElementById("trackMeta").textContent = (o.status === "cancelled" ? t("Bu buyurtma bekor qilingan.") + " " : "") +
      t("Qabul qilingan: {d1} · Oxirgi yangilanish: {d2}", { d1: fmtDate(o.created_at), d2: fmtDate(o.updated_at) });
    trackResult.hidden = false;
  };
  trackForm.addEventListener("submit", async e => {
    e.preventDefault();
    const id = trackForm.id.value.replace(/\D/g, "");
    const phone = trackForm.phone.value.replace(/\D/g, "");
    if (!id || phone.length !== 4) {
      setStatus(trackStatus, t("Iltimos, buyurtma raqami va telefonning oxirgi 4 raqamini kiriting."), "err");
      return;
    }
    setStatus(trackStatus, t("Tekshirilmoqda..."), "ok");
    try {
      const { status: code, data } = await api(`/status?id=${id}&phone=${phone}`);
      if (code === 429) return setStatus(trackStatus, t("Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring."), "err");
      if (code !== 200 || !data.ok) {
        trackResult.hidden = true;
        lastTrack = null;
        return setStatus(trackStatus, t("Buyurtma topilmadi. Raqamlarni tekshirib, qayta urinib ko‘ring."), "err");
      }
      setStatus(trackStatus, "", "ok");
      lastTrack = data;
      renderTrack();
    } catch {
      setStatus(trackStatus, t("Server bilan aloqa bo‘lmadi. Holatni Telegram botda tekshiring."), "err");
    }
  });

  /* ====== Mijozlar fikri (faqat tasdiqlangan haqiqiy fikrlar) ====== */
  const reviewsBox = document.getElementById("reviews");
  const reviewsEmpty = document.getElementById("reviewsEmpty");
  let reviews = [];
  const renderReviews = () => {
    reviewsBox.replaceChildren(...reviews.slice(0, 9).map(r => {
      const card = document.createElement("article");
      card.className = "card review";
      const stars = document.createElement("div");
      stars.className = "review__stars";
      stars.setAttribute("aria-label", t("Baho: {r} / 5", { r: r.rating }));
      stars.textContent = "★".repeat(r.rating);
      const rest = document.createElement("span");
      rest.textContent = "★".repeat(5 - r.rating);
      stars.append(rest);
      const text = document.createElement("p");
      text.className = "review__text";
      text.textContent = r.text ? "“" + r.text + "”" : "";
      const who = document.createElement("div");
      who.className = "review__who";
      const name = (r.name || t("Mijoz")).trim();
      who.innerHTML = '<span class="review__avatar"></span><span><b></b><small></small></span>';
      who.querySelector(".review__avatar").textContent = name.charAt(0).toUpperCase();
      who.querySelector("b").textContent = name;
      who.querySelector("small").textContent = fmtDate(r.date);
      card.append(stars, ...(r.text ? [text] : []), who);
      return card;
    }));
    reviewsEmpty.hidden = reviews.length > 0;
  };
  if (CONFIG.apiBase) {
    api("/reviews").then(({ data }) => {
      reviews = (data && data.reviews) || [];
      renderReviews();
    }).catch(() => { /* server yo‘q: bo‘sh holat ko‘rinadi */ });
  }

  /* Til o‘zgarganda dinamik matnlar */
  document.addEventListener("langchange", () => {
    renderCalc(); renderTrack(); renderReviews();
    [status, trackStatus].forEach(el => { el.textContent = ""; }); // eski tildagi xabarlar
  });

  /* Paydo bo‘lish animatsiyasi */
  const revealEls = document.querySelectorAll(".section__head, .service, .work, .price, .about-card, .contact-card, .split__text, .split__media, .map, .form, .calc, .reviews__empty, .track__result");
  if ("IntersectionObserver" in window && !location.search.includes("static")) {
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add("is-visible"); io.unobserve(en.target); }
    }), { threshold: 0.12 });
    revealEls.forEach(el => { el.classList.add("reveal"); io.observe(el); });
  }
});

/* Kichik xabar oynasi */
function toast(text) {
  let t = document.querySelector(".toast");
  if (!t) {
    t = document.createElement("div");
    t.className = "toast";
    t.setAttribute("role", "status");
    document.body.appendChild(t);
  }
  t.textContent = text;
  t.classList.add("is-show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("is-show"), 3200);
}
