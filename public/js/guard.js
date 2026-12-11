// 1) Leave warning: only after the visitor has started the order form and
//    before the order is sent. Browsers show their own "Leave site?" box;
//    no site can fully stop someone from closing a tab.
// 2) Copy deterrents: no right-click, text selection, image dragging or the
//    common inspect / view-source shortcuts. Form fields keep working normally.
//    This only stops casual copying: the page's code still reaches the browser.
(function () {
  var form = document.getElementById("order-form");
  var armed = false;
  if (form) {
    form.addEventListener("input", function () { armed = true; });
    form.addEventListener("change", function () { armed = true; });
    form.addEventListener("submit", function () { armed = false; }, true);
  }
  // order-form.js calls this right before it goes to the thank-you page.
  window.grLeaveOK = function () { armed = false; window.__grLeaving = true; };
  window.addEventListener("beforeunload", function (e) {
    if (!armed || window.__grLeaving) return;
    e.preventDefault();
    e.returnValue = "";
    return "";
  });

  var isField = function (el) {
    return el && el.closest && el.closest("input, textarea, select, [contenteditable]");
  };
  document.addEventListener("contextmenu", function (e) { if (!isField(e.target)) e.preventDefault(); });
  document.addEventListener("selectstart", function (e) { if (!isField(e.target)) e.preventDefault(); });
  document.addEventListener("copy", function (e) { if (!isField(e.target)) e.preventDefault(); });
  document.addEventListener("dragstart", function (e) { if (e.target.closest && e.target.closest("img, video, a")) e.preventDefault(); });
  document.addEventListener("keydown", function (e) {
    var k = (e.key || "").toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (e.key === "F12" ||
        (mod && e.shiftKey && (k === "i" || k === "j" || k === "c")) ||
        (mod && e.altKey && (k === "i" || k === "j" || k === "c" || k === "u")) ||
        (mod && !e.shiftKey && (k === "u" || k === "s"))) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  var css = document.createElement("style");
  css.textContent =
    "body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}" +
    "input,textarea,select{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}" +
    "img,video{-webkit-user-drag:none;user-drag:none}";
  document.head.appendChild(css);
})();
