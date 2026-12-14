// Last-chance pop-up: shown once per visit to someone about to leave without
// ordering. Phone triggers: the Back button, or 40 s idle after starting the
// form. Desktop: mouse leaving through the top of the window.
// The offer itself is set in OFFER; the order carries exit_offer so the
// warehouse sees it in the Pancake note.
(function () {
  var OFFER = {
    id: "bonus3",
    title: "Sandali lang po! 🍇",
    big: "+3 LIBRENG CUTTINGS",
    text: "Kapag nag-order ka ngayon, dadagdagan namin ng 3 rooted cuttings ang order mo. Libre. Cash on Delivery pa rin, babayaran mo pagdating.",
    yes: "OO, KUNIN KO ANG ALOK",
    no: "Hindi na, salamat",
    badge: "✅ May dagdag na 3 LIBRENG cuttings ang order mo",
  };
  var KEY = "gr_exit_shown";
  var ss = window.sessionStorage;
  var shown = false;
  try { shown = ss.getItem(KEY) === "1"; } catch (e) {}
  try { if (localStorage.getItem("gr_ordered")) shown = true; } catch (e) {}
  if (/[?&]exit=1/.test(location.search)) shown = false; // for testing

  var form = document.getElementById("order-form");
  var orderSec = document.getElementById("order");

  function track(name) {
    try { window.fbq && window.fbq("trackCustom", name, { offer: OFFER.id }); } catch (e) {}
    try { window.gtag && window.gtag("event", name.toLowerCase(), { offer: OFFER.id }); } catch (e) {}
  }

  var css = "#xo{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:18px}" +
    "#xo .xb{background:#fff;color:#1d2a17;border-radius:18px;max-width:420px;width:100%;padding:26px 22px 20px;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.35);font-family:inherit}" +
    "#xo h3{font-size:24px;margin:0 0 10px;font-weight:800}" +
    "#xo .xbig{display:block;background:#fff4c2;border:3px dashed #d4a20b;color:#7a1d1d;font-size:28px;font-weight:900;line-height:1.15;padding:14px 10px;border-radius:12px;margin:6px 0 14px}" +
    "#xo p{font-size:19px;line-height:1.45;margin:0 0 18px}" +
    "#xo .xy{display:block;width:100%;border:0;border-radius:12px;background:#2e7d32;color:#fff;font-size:21px;font-weight:800;padding:18px 12px;cursor:pointer}" +
    "#xo .xn{display:block;width:100%;border:0;background:none;color:#555;font-size:17px;text-decoration:underline;padding:14px 8px 4px;cursor:pointer}" +
    ".xo-badge{background:#e8f5e9;border:2px solid #2e7d32;color:#1b5e20;font-size:18px;font-weight:800;border-radius:12px;padding:12px;margin:0 0 14px;text-align:center}";

  function addBadge() {
    if (!form || document.querySelector(".xo-badge")) return;
    var b = document.createElement("div");
    b.className = "xo-badge";
    b.textContent = OFFER.badge;
    form.insertBefore(b, form.firstChild);
  }

  function close() { var o = document.getElementById("xo"); if (o) o.remove(); }

  function show(why) {
    if (shown || window.__grLeaving) return false;
    shown = true;
    try { ss.setItem(KEY, "1"); } catch (e) {}
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    var o = document.createElement("div");
    o.id = "xo";
    o.setAttribute("role", "dialog");
    o.setAttribute("aria-modal", "true");
    o.innerHTML = '<div class="xb"><h3></h3><span class="xbig"></span><p></p>' +
      '<button type="button" class="xy"></button><button type="button" class="xn"></button></div>';
    o.querySelector("h3").textContent = OFFER.title;
    o.querySelector(".xbig").textContent = OFFER.big;
    o.querySelector("p").textContent = OFFER.text;
    o.querySelector(".xy").textContent = OFFER.yes;
    o.querySelector(".xn").textContent = OFFER.no;
    o.querySelector(".xy").onclick = function () {
      window.grExitOffer = OFFER.id;
      try { ss.setItem("gr_exit_offer", OFFER.id); } catch (e) {}
      close(); addBadge(); track("ExitOfferAccepted");
      if (orderSec) orderSec.scrollIntoView({ behavior: "smooth", block: "start" });
      var n = document.getElementById("name");
      if (n && !n.value) setTimeout(function () { n.focus({ preventScroll: true }); }, 700);
    };
    o.querySelector(".xn").onclick = function () { close(); track("ExitOfferDeclined"); if (why === "back") history.back(); };
    o.addEventListener("click", function (e) { if (e.target === o) close(); });
    document.body.appendChild(o);
    track("ExitOfferShown");
    return true;
  }

  // Already accepted earlier in this visit (e.g. page reload): keep the badge.
  try { if (ss.getItem("gr_exit_offer") === OFFER.id) { window.grExitOffer = OFFER.id; addBadge(); } } catch (e) {}
  if (shown) return;
  // Preview link (?exit=1): open the pop-up after 2 s so the owner can see it.
  if (/[?&]exit=1/.test(location.search)) setTimeout(function () { show("preview"); }, 2000);

  // 1) Back button (phones): one extra history entry catches the first Back.
  try {
    history.pushState({ xo: 1 }, "", location.href);
    window.addEventListener("popstate", function () {
      if (!show("back")) history.back();
    });
  } catch (e) {}

  // 2) Started the form, then stopped for 40 s without sending.
  var started = false, idle;
  function poke() {
    if (!started) return;
    clearTimeout(idle);
    idle = setTimeout(function () { show("idle"); }, 40000);
  }
  if (form) {
    form.addEventListener("input", function () { started = true; poke(); });
    form.addEventListener("submit", function () { shown = true; clearTimeout(idle); }, true);
  }
  ["scroll", "touchstart", "keydown"].forEach(function (ev) { window.addEventListener(ev, poke, { passive: true }); });

  // 3) Desktop: mouse leaves through the top (toward the tab bar / close).
  document.addEventListener("mouseout", function (e) {
    if (!e.relatedTarget && e.clientY <= 0 && window.innerWidth > 900) show("mouse");
  });
})();
