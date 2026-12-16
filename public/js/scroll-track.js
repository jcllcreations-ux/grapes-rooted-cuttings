// Anonymous scroll tracking: which page sections a visitor saw, how long they
// stayed, and which order buttons they tapped. No names, numbers or addresses.
// One beacon per visit when the page is hidden or closed. ?test=1 is skipped.
// Read the totals at /api/scroll?days=N.
(function () {
  if (!navigator.sendBeacon || !window.IntersectionObserver || /[?&]test=1\b/.test(location.search)) return;
  var secs = [].slice.call(document.querySelectorAll("[data-sec]"));
  if (!secs.length) return;
  var s = sessionStorage;
  var sid = s.getItem("gs_fsid") || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  s.setItem("gs_fsid", sid);
  var t0 = Date.now(), seen = {}, deepest = 0, clicks = {}, sentKey = "";
  var camp = (location.search.match(/[?&]utm_campaign=(\d+)/) || [])[1] || s.getItem("utm_campaign") || "";

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var k = e.target.getAttribute("data-sec");
      seen[k] = 1;
      deepest = Math.max(deepest, secs.indexOf(e.target));
    });
  }, { threshold: 0, rootMargin: "0px 0px -40% 0px" });
  secs.forEach(function (el) { io.observe(el); });

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a.btn, a.link, a[href=\"#order\"], .sticky a, #topbar a, button.xy, button.xpb");
    if (!a) return;
    var sec = a.closest("[data-sec]");
    var k = (a.closest(".sticky") ? "sticky" : sec ? sec.getAttribute("data-sec") : "top") + (a.dataset.pick ? ":" + a.dataset.pick : "");
    clicks[k] = (clicks[k] || 0) + 1;
  }, true);

  // Other scripts (exit-intent.js) can count a tap: window.gsTap("exit:shown").
  window.gsTap = function (k) { k = String(k).replace(/[^\w:-]/g, "").slice(0, 40); if (k) clicks[k] = (clicks[k] || 0) + 1; };

  function send() {
    var body = JSON.stringify({
      sid: sid, seen: Object.keys(seen), deepest: secs[deepest] ? secs[deepest].getAttribute("data-sec") : "",
      sec: Math.round((Date.now() - t0) / 1000), clicks: clicks, campaign: camp, w: window.innerWidth,
    });
    if (body === sentKey) return;
    sentKey = body;
    navigator.sendBeacon("/api/scroll", new Blob([body], { type: "application/json" }));
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") send(); });
  window.addEventListener("pagehide", send);

  // Live traffic: a tiny "still here" ping (visit id and campaign only) on
  // load and once a minute while the page is in view, for up to 30 minutes.
  // Read the totals at /api/traffic or /live.html.
  function ping() {
    if (document.visibilityState !== "visible" || Date.now() - t0 > 30 * 60e3) return;
    navigator.sendBeacon("/api/live", new Blob([JSON.stringify({ sid: sid, campaign: camp })], { type: "application/json" }));
  }
  ping();
  setInterval(ping, 60e3);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") ping(); });
})();
