// Meta Pixel (same pixel as the Webcake grapes page). Loads after the page so it never slows the
// first paint. Usage: <script src="/js/pixel.js" data-view-content="498" defer></script>
(function () {
  const PIXEL_ID = "1508683817645325";
  /* eslint-disable */
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable */
  window.fbq("init", PIXEL_ID);
  window.fbq("track", "PageView");

  const me = document.currentScript;
  const price = me && me.dataset.viewContent;
  if (price) {
    window.fbq("track", "ViewContent", { currency: "PHP", value: Number(price), content_type: "product" });
  }
})();
