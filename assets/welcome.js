/* SECoE welcome overlay. Shown above the existing homepage on a visitor's first visit; it never changes the page underneath.
   Show it again with ?welcome=1 on the address, or with window.SECoEWelcome.show(). */
(function () {
  "use strict";
  var KEY = "secoeWelcomeSeen", root = document.documentElement, el = null, lastFocus = null, hidden = [];
  function store() { try { var s = window.localStorage; s.setItem("__w", "1"); s.removeItem("__w"); return s; } catch (e) { try { return window.sessionStorage; } catch (e2) { return null; } } }
  function seen() { var s = store(); try { return !!(s && s.getItem(KEY)); } catch (e) { return false; } }
  function mark() { var s = store(); try { if (s) s.setItem(KEY, "1"); } catch (e) {} }
  function forced() { return /[?&]welcome(=|&|$)/.test(location.search); }
  function onLanding() { var h = location.hash.replace(/^#\/?/, ""); return h === "" || h === "home"; }
  function motion() { return !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function focusables() { return Array.prototype.slice.call(el.querySelectorAll("button, a[href]")); }

  function build() {
    var d = document.createElement("div");
    d.id = "welcome"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "wl-h"); d.setAttribute("aria-describedby", "wl-d");
    d.innerHTML =
      '<div class="wl-panel">' +
      '<button type="button" class="wl-x" aria-label="Close the welcome screen"><span aria-hidden="true">×</span></button>' +
      '<div class="wl-id"><img src="assets/logo.png" alt="Addis Ababa Science and Technology University – University for Industry" width="64" height="68"><div><b>Sustainable Energy Center of Excellence</b><span>Addis Ababa Science and Technology University (AASTU)</span></div></div>' +
      '<h2 id="wl-h">Welcome to the Sustainable Energy Center of Excellence</h2>' +
      '<div id="wl-d"><p class="wl-lead">Advancing sustainable energy research, engineering innovation, and technological development through multidisciplinary collaboration and applied scientific research.</p>' +
      '<p>Explore our research, discover our projects, and connect with our researchers as we contribute to a sustainable energy future.</p></div>' +
      '<div class="wl-act"><button type="button" class="wl-btn gold" data-go="home">Explore Website <span aria-hidden="true">→</span></button><button type="button" class="wl-btn navy" data-go="about">Learn About the Center <span aria-hidden="true">→</span></button></div>' +
      '</div>';
    return d;
  }
  function show() {
    if (el) return;
    lastFocus = document.activeElement; el = build();
    // keep the page behind the overlay out of reach of keyboards and screen readers while it is open
    hidden = Array.prototype.slice.call(document.body.children).filter(function (n) { return n !== el && n.tagName !== "SCRIPT" && n.tagName !== "NOSCRIPT"; });
    hidden.forEach(function (n) { n.setAttribute("aria-hidden", "true"); if ("inert" in n) n.inert = true; });
    document.body.appendChild(el); root.classList.add("welcome-open");
    el.querySelector(".wl-x").onclick = function () { close(); };
    Array.prototype.forEach.call(el.querySelectorAll("[data-go]"), function (b) { b.onclick = function () { close(b.getAttribute("data-go")); }; });
    document.addEventListener("keydown", key, true);
    if (motion()) requestAnimationFrame(function () { requestAnimationFrame(function () { if (el) el.classList.add("on"); }); }); else el.classList.add("on");
    var first = el.querySelector(".wl-btn.gold"); if (first) first.focus();
  }
  function key(e) {
    if (!el) return;
    if (e.key === "Escape" || e.key === "Esc") { e.preventDefault(); close(); return; }
    if (e.key === "Tab") {
      var f = focusables(); if (!f.length) return;
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
    }
  }
  function close(go) {
    if (!el) return;
    var node = el; el = null; mark();
    document.removeEventListener("keydown", key, true);
    if (forced() && window.history && history.replaceState) { try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {} }
    hidden.forEach(function (n) { n.removeAttribute("aria-hidden"); if ("inert" in n) n.inert = false; }); hidden = [];
    root.classList.remove("welcome-open");
    function done() { if (node.parentNode) node.parentNode.removeChild(node); }
    if (motion()) { node.classList.remove("on"); setTimeout(done, 300); } else done();
    if (go === "about") location.hash = "#about";
    var m = document.getElementById("app"); if (m && m.focus) { try { m.focus({ preventScroll: true }); } catch (e) { m.focus(); } } else if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  window.SECoEWelcome = { show: show, close: close, reset: function () { var s = store(); try { if (s) s.removeItem(KEY); } catch (e) {} } };
  if (forced() || (!seen() && onLanding())) show();
})();
