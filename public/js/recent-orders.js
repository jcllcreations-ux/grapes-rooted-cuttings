// "Kaka-order lang" pop-up and today's order count, both from REAL Pancake
// orders (/api/recent-orders). Shows nothing when there are no real orders.
(function () {
  var FIRST_DELAY = 7000, SHOW = 6500, GAP = 14000, MAX_SHOWS = 6;

  function ago(iso) {
    var m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 5) return "ngayon lang";
    if (m < 60) return m + " minuto ang nakaraan";
    var h = Math.round(m / 60);
    if (h < 24) return h + " oras ang nakaraan";
    return "kahapon";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var css = document.createElement("style");
  css.textContent =
    ".rp-pop{position:fixed;left:10px;bottom:96px;z-index:60;display:grid;grid-template-columns:48px 1fr 18px;gap:10px;align-items:center;" +
    "max-width:300px;background:#fff;color:#263322;border-radius:14px;padding:9px 11px;box-shadow:0 10px 30px rgba(0,0,0,.25);" +
    "border-left:5px solid #365C26;font:15px/1.35 Outfit,system-ui,sans-serif;transform:translateY(16px);opacity:0;" +
    "transition:opacity .35s,transform .35s;pointer-events:none}" +
    ".rp-pop.on{opacity:.96;transform:none;pointer-events:auto}" +
    ".rp-pop img{width:48px;height:48px;object-fit:cover;border-radius:10px}" +
    ".rp-pop b{font-weight:700}.rp-pop small{display:block;color:#3c4935;font-size:13px;margin-top:2px}" +
    ".rp-pop small i{font-style:normal;color:#2e7d32;font-weight:700}" +
    ".rp-pop button{border:0;background:none;color:#7a8670;font-size:20px;line-height:1;padding:0;cursor:pointer;align-self:start}" +
    "@media (min-width:700px){.rp-pop{bottom:24px}}";
  document.head.appendChild(css);

  fetch("/api/recent-orders", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (d) {
      d = d || {};
      // Real count of today's orders in the red bar at the top.
      var n = Number(d.today) || 0, slot = document.getElementById("today-count");
      var txt = "";
      if (n >= 5) txt += "<b>" + n + "</b> na ang umorder ngayong araw. ";
      if (d.stock_left > 0) txt += "<b>" + Number(d.stock_left).toLocaleString("en-PH") + " " + (d.stock_unit === "bundles" ? "bundles" : "pcs") + "</b> na lang ang natitira sa batch na ito. ";
      if (slot && txt) { slot.innerHTML = txt; slot.hidden = false; }
      // Real sold count next to the timer: today's orders, or this batch's sales early in the day.
      var sb = document.getElementById("sold-box");
      if (sb) {
        var sold = Number(d.sold_batch) || 0;
        if (n >= 3) { document.getElementById("sold-num").textContent = n; sb.hidden = false; }
        else if (sold >= 10) {
          document.getElementById("sold-lbl").textContent = "🔥 Nabenta sa batch na ito";
          document.getElementById("sold-num").textContent = sold.toLocaleString("en-PH") + " " + (d.stock_unit === "bundles" ? "bundles" : "pcs");
          sb.hidden = false;
        }
      }
      // Short text for the sticky top bar; "malapit nang maubos" only when stock is really low.
      var top = document.getElementById("topbar-txt"), left = Number(d.stock_left) || 0;
      if (top && left > 0) {
        var unit = d.stock_unit === "bundles" ? "bundles" : "pcs", num = left.toLocaleString("en-PH");
        top.innerHTML = d.stock_low
          ? "<b>Malapit nang maubos!</b> " + num + " " + unit + " na lang"
          : "<b>" + num + " " + unit + " na lang</b> sa batch na ito";
      }

      var items = d.items || [];
      if (!items.length || sessionStorage.getItem("rp_pop_off")) return;
      var box = document.createElement("div");
      box.className = "rp-pop"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite");
      document.body.appendChild(box);
      var i = 0, shown = 0, timer;
      // No pop-ups while the visitor is at the order form: they must not cover the fields.
      var atForm = false, formSec = document.getElementById("order");
      if (formSec && "IntersectionObserver" in window) {
        new IntersectionObserver(function (es) {
          atForm = es[0].isIntersecting;
          if (atForm) box.classList.remove("on");
        }, { rootMargin: "120px 0px 120px 0px" }).observe(formSec);
      }
      document.addEventListener("focusin", function (e) {
        if (e.target.closest && e.target.closest("form")) { atForm = true; box.classList.remove("on"); }
      });
      function next() {
        if (shown >= MAX_SHOWS) return;
        if (atForm) { timer = setTimeout(next, 4000); return; }
        var o = items[i++ % items.length]; shown++;
        box.innerHTML =
          '<img src="/media/rev2.webp" alt="">' +
          "<div><b>" + esc(o.name) + "</b> mula " + esc(o.place) + "<br>nag-order ng <b>" + esc(o.pack) + "</b>" +
          "<small><i>✓ COD</i> · " + esc(ago(o.at)) + "</small></div>" +
          '<button type="button" aria-label="Isara">×</button>';
        box.querySelector("button").onclick = function () {
          box.classList.remove("on"); clearTimeout(timer); sessionStorage.setItem("rp_pop_off", "1");
        };
        box.classList.add("on");
        timer = setTimeout(function () {
          box.classList.remove("on");
          if (shown < MAX_SHOWS && items.length > 1) timer = setTimeout(next, GAP);
        }, SHOW);
      }
      timer = setTimeout(next, FIRST_DELAY);
    })
    .catch(function () {});
})();
