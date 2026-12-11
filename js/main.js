/* UCHQUN — sayt skriptlari */

/* ====== SOZLAMALAR ======
   Telegram bot tayyor bo‘lganda shu yerni to‘ldiring. */
const CONFIG = {
  telegramBotUrl: "https://t.me/UchqunStudio_bot",
  // Bot serveri manzili (masalan "https://.../order"). Token bu yerda YO‘Q.
  // Bo‘sh bo‘lsa, forma mijozni tanlangan xizmat bilan Telegram botga yo‘naltiradi.
  orderEndpoint: "https://uchqun-bot.nargizaxon592.workers.dev/order",
  phone: "",               // masalan: "+998 90 123 45 67"
  email: ""                // masalan: "info@uchqun.uz"
};

document.addEventListener("DOMContentLoaded", () => {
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
    if (document.getElementById("buyurtma").offsetTop <= y) current = document.getElementById("aloqa");
    links.forEach(l => l.classList.toggle("is-active", l.getAttribute("href") === "#" + current.id));
  };
  setActive();
  window.addEventListener("scroll", setActive, { passive: true });

  /* Telegram bot havolasi */
  document.querySelectorAll(".js-bot-link, [data-contact='telegram']").forEach(a => {
    if (CONFIG.telegramBotUrl) {
      a.href = CONFIG.telegramBotUrl + "?start=sayt";
      a.target = "_blank";
      a.rel = "noopener";
    } else {
      a.addEventListener("click", e => {
        e.preventDefault();
        toast("Telegram bot tez orada ishga tushadi. Hozircha saytdagi forma orqali buyurtma qoldiring.");
      });
    }
  });

  /* Kontaktlar */
  const tgValue = document.querySelector("[data-value='telegram']");
  if (CONFIG.telegramBotUrl && tgValue) tgValue.textContent = "@" + CONFIG.telegramBotUrl.split("/").pop().split("?")[0];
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
  works.forEach(w => w.addEventListener("click", () =>
    toast("Bu namunaviy ish. To‘liq videolar tez orada qo‘shiladi.")));

  /* Paket tanlash -> formaga */
  const serviceSelect = document.getElementById("serviceSelect");
  document.querySelectorAll(".js-choose").forEach(btn => btn.addEventListener("click", () => {
    serviceSelect.value = btn.dataset.plan + " paketi";
  }));

  /* Buyurtma formasi */
  const form = document.getElementById("orderForm");
  const status = document.getElementById("formStatus");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const nameOk = data.name.trim().length >= 2;
    const phoneOk = /^\+?[\d\s()-]{9,}$/.test(data.phone.trim());
    form.name.classList.toggle("is-invalid", !nameOk);
    form.phone.classList.toggle("is-invalid", !phoneOk);
    if (!nameOk || !phoneOk) {
      setStatus("Iltimos, ism va telefon raqamni to‘g‘ri kiriting.", "err");
      return;
    }

    const order = { ...data, sana: new Date().toLocaleString("uz-UZ") };

    if (CONFIG.orderEndpoint) {
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      setStatus("Yuborilmoqda...", "ok");
      try {
        const res = await fetch(CONFIG.orderEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(order)
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok || !out.ok) throw new Error(out.error || res.status);
        setStatus("Rahmat! Buyurtmangiz" + (out.id ? " №" + out.id : "") + " yuborildi. 24 soat ichida bog‘lanamiz.", "ok");
        form.reset();
      } catch {
        // Server javob bermasa, buyurtma Telegram botda yakunlanadi
        setStatus("Server bilan aloqa bo‘lmadi. Buyurtmani Telegram botda yakunlash uchun bot ochilmoqda...", "err");
        openBot(data.service);
      } finally {
        btn.disabled = false;
      }
    } else if (CONFIG.telegramBotUrl) {
      setStatus("Rahmat! Buyurtmani yakunlash uchun Telegram botimiz ochilmoqda...", "ok");
      openBot(data.service);
    }
  });
  // Tanlangan xizmat bilan botni ochish (?start=svc_N)
  function openBot(service) {
    const idx = [...serviceSelect.options].findIndex(o => o.value === service);
    const url = CONFIG.telegramBotUrl + "?start=" + (idx >= 0 ? "svc_" + idx : "order");
    const win = window.open(url, "_blank");
    if (win) win.opener = null; else location.href = url;
  }
  function setStatus(text, type) {
    status.textContent = text;
    status.className = "form__status is-" + type;
  }

  /* Paydo bo‘lish animatsiyasi */
  const revealEls = document.querySelectorAll(".section__head, .service, .work, .price, .about-card, .contact-card, .split__text, .split__media, .map, .form");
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
