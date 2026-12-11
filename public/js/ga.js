// Google Analytics 4: scroll depth, which sections people reach, form steps
// and purchases. Loaded after the page has finished loading, so it never
// slows the first screen. Set GA_ID to the Measurement ID (G-XXXXXXXXXX);
// while it is empty nothing is loaded. ?test=1 visits are not tracked.
(function () {
  var GA_ID = "G-VWWHNL6N36"; // property "Grapes LP - growerhubcollector.shop"
  window.gaEvent = function () {};
  if (!/^G-[A-Z0-9]+$/.test(GA_ID) || /[?&]test=1\b/.test(location.search)) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag("js", new Date());
  gtag("config", GA_ID);
  window.gaEvent = function (name, params) { gtag("event", name, params || {}); };

  function load() {
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(s);
  }
  var later = function () { (window.requestIdleCallback || setTimeout)(load, { timeout: 3000 }); };
  if (document.readyState === "complete") later(); else window.addEventListener("load", later);

  // Scroll depth: 25 / 50 / 75 / 100 % of the page, once each.
  var marks = [25, 50, 75, 100], sent = {};
  window.addEventListener("scroll", function () {
    var h = document.documentElement.scrollHeight - innerHeight;
    if (h <= 0) return;
    var p = (scrollY / h) * 100;
    marks.forEach(function (m) {
      if (p >= m - 1 && !sent[m]) { sent[m] = 1; gaEvent("scroll_depth", { percent: m }); }
    });
  }, { passive: true });

  // Which sections people actually see (drop-off by section), once each.
  if ("IntersectionObserver" in window) {
    var secs = document.querySelectorAll("main section, body > section, section");
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, i = Array.prototype.indexOf.call(secs, el) + 1;
        var h = el.querySelector("h1,h2,h3");
        var name = el.dataset.ga || (h ? h.textContent.replace(/\s+/g, " ").trim().slice(0, 60) : "section " + i);
        gaEvent("section_view", { section_name: name, section_index: i });
        io.unobserve(el);
      });
    }, { threshold: 0.3 });
    secs.forEach(function (s) { io.observe(s); });
  }
})();
