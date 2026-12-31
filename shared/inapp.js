// A link tapped inside KakaoTalk opens in KakaoTalk's own mini browser, where the
// camera often does not turn on. This hands the page over to the phone's real
// browser (Safari on iPhone, Chrome on a Samsung phone) and leaves a note behind.
(function () {
  if (!/KAKAOTALK/i.test(navigator.userAgent)) return;
  window.__inApp = true;
  location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href);
  document.addEventListener("DOMContentLoaded", function () {
    var n = document.getElementById("inapp");
    if (n) n.hidden = false;
  });
})();
