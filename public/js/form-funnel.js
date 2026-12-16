// Anonymous form drop-off tracking: which fields a visitor touched and filled,
// which errors they hit, and whether they pressed Finish order. Sends no names,
// numbers or addresses, only field names and true/false. One beacon per visit
// when the page is hidden or closed. Read the totals at /api/funnel.
(function () {
  var form = document.getElementById("order-form");
  if (!form || !navigator.sendBeacon) return;
  var FIELDS = ["packs", "name", "phone", "province_id", "district_id", "commune_id", "address"];
  var s = sessionStorage;
  var sid = s.getItem("gs_fsid") || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  s.setItem("gs_fsid", sid);
  var touched = [], errs = {}, submits = 0, started = false, sentKey = "";

  form.addEventListener("focusin", function (e) {
    var n = e.target && e.target.name;
    if (FIELDS.indexOf(n) < 0) return;
    started = true;
    if (touched.indexOf(n) < 0) touched.push(n);
  });
  form.addEventListener("submit", function () {
    started = true; submits++;
    setTimeout(function () {
      form.querySelectorAll('[aria-invalid="true"]').forEach(function (el) { errs[el.name] = (errs[el.name] || 0) + 1; });
    }, 80);
  });

  function send() {
    if (!started) return;
    var filled = {};
    FIELDS.forEach(function (n) {
      if (n === "packs") { filled[n] = !!form.querySelector('input[name="packs"]:checked'); return; }
      var el = form.elements[n];
      filled[n] = !!(el && String(el.value || "").trim());
    });
    var phone = form.elements.phone ? String(form.elements.phone.value).replace(/[\s-]/g, "") : "";
    var body = JSON.stringify({
      sid: sid, touched: touched, filled: filled, phone_ok: /^(?:63|0)?9\d{9}$/.test(phone),
      errors: errs, submits: submits, variant: (form.querySelector('input[name="packs"]:checked') || {}).value || "",
      campaign: s.getItem("utm_campaign") || "", w: window.innerWidth,
      addr: document.getElementById("addr-manual-box") && !document.getElementById("addr-manual-box").hidden ? "dropdowns" : (form.dataset.addr || "dropdowns"),
    });
    if (body === sentKey) return;
    sentKey = body;
    navigator.sendBeacon("/api/funnel", new Blob([body], { type: "application/json" }));
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") send(); });
  window.addEventListener("pagehide", send);
})();
