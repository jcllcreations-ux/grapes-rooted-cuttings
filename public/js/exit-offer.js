// Last-chance pop-up: shown once per visit, only to someone actually leaving
// without ordering. Phones: the Back button. Desktop: the mouse leaving
// through the top of the window. (No idle timer: slow typists were getting
// the offer while they were still ordering.)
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
    try { window.gsTap && window.gsTap("exit:" + name.replace(/^Exit/, "")); } catch (e) {}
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
    "#xo .xb{max-height:94vh;overflow-y:auto}" +
    "#xo .xph{margin:14px 0 2px;padding-top:14px;border-top:1px solid #ddd}" +
    "#xo .xph p{font-size:18px;margin:0 0 10px}" +
    "#xo .xph input{width:100%;box-sizing:border-box;font-size:22px;padding:14px;border:2px solid #365C26;border-radius:12px;margin-bottom:10px;text-align:center}" +
    "#xo .xpb{display:block;width:100%;border:0;border-radius:12px;background:#f2b705;color:#263322;font-size:20px;font-weight:800;padding:16px 12px;cursor:pointer}" +
    "#xo .xerr{color:#b71c1c;font-size:16px;margin:6px 0 0;display:none}" +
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
      var n = document.getElementById("f-name");
      if (n && !n.value) setTimeout(function () { n.focus({ preventScroll: true }); }, 700);
    };
    o.querySelector(".xn").onclick = function () { close(); track("ExitOfferDeclined"); if (why === "back") history.back(); };
    // Started the form but no number yet: let them leave just a number for a call-back.
    if (window.grFormStarted && window.grFormStarted() && !(window.grHasPhone && window.grHasPhone())) {
      var ph = document.createElement("div");
      ph.className = "xph";
      ph.innerHTML = '<p><b>Busy ka ba ngayon?</b> Iwan lang ang number mo, kami na ang tatawag para tapusin ang order.</p>' +
        '<input type="tel" inputmode="numeric" maxlength="16" placeholder="09XX XXX XXXX" aria-label="Contact number">' +
        '<button type="button" class="xpb">📞 TAWAGAN AKO</button><p class="xerr">Paki-check ang number (11 digits, nagsisimula sa 09).</p>';
      o.querySelector(".xb").insertBefore(ph, o.querySelector(".xn"));
      ph.querySelector(".xpb").onclick = function () {
        var btn = this, v = ph.querySelector("input").value;
        btn.disabled = true;
        Promise.resolve(window.grLeavePhone(v)).then(function (ok) {
          btn.disabled = false;
          if (!ok) { ph.querySelector(".xerr").style.display = "block"; return; }
          o.querySelector(".xb").innerHTML = '<h3>Salamat po! 🙏</h3><p>Tatawagan ka namin sa lalong madaling panahon para ma-confirm ang order mo.</p><button type="button" class="xy">OK</button>';
          o.querySelector(".xy").onclick = close;
        });
      };
    }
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
    // Tapping an "Order Now" link (#order) also fires popstate: that is not
    // leaving. Only a Back that lands on the original page (no #hash, not our
    // own extra entry) counts.
    window.addEventListener("popstate", function (e) {
      if ((e.state && e.state.xo) || location.hash) return;
      if (!show("back")) history.back();
    });
  } catch (e) {}

  if (form) form.addEventListener("submit", function () { shown = true; }, true);

  // 2) Desktop: mouse leaves through the top (toward the tab bar / close).
  document.addEventListener("mouseout", function (e) {
    if (!e.relatedTarget && e.clientY <= 0 && window.innerWidth > 900) show("mouse");
  });
})();
